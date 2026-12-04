# Contrato técnico — importação por URL, IA e preços

**Fase 0 · especificação para implementação futura.** Este documento estende [Contratos](CONTRATOS.md) e [Arquitetura](ARQUITETURA.md). A importação é uma operação administrativa assíncrona que gera uma proposta para revisão humana. O extrator padrão usa `fetch` + Cheerio (JSON-LD e Open Graph); a IA usa uma API compatível com OpenAI via `fetch`. Cupons são manuais, alertas são in-app e a checagem de preços roda em worker Compose, a cada 12 horas por padrão.

## 1. Delta Drizzle/PostgreSQL

Alterações futuras em `src/db/schema.ts` e `drizzle/`. Nomes físicos em `snake_case`; `?` significa anulável, demais colunas são `NOT NULL`. PKs novas: UUID com default aleatório. FKs de conta usam `text` e referenciam `"user".id` local. Instantes são `timestamptz`, serializados em UTC. Centavos são inteiros PostgreSQL; preço/parcela > 0, frete ≥ 0. Permanecem as constraints, identidades e versões atuais de produtos, ofertas e observações.

### Tabelas existentes

| Tabela | Adições | Constraints e índices |
|---|---|---|
| `products` | `specs jsonb DEFAULT '{}'`; `pros`, `contras`, `checks`, `tags` como `text[] DEFAULT '{}'`; `editorial_summary varchar(1000)?` | `specs` é objeto com até 40 pares chave/valor textual; listas unidimensionais sem elementos nulos, máx. 12 entradas em cada, com texto aparado e não vazio. Limites/normalização detalhados na seção 2. Resumo, se presente, não vazio após trim. GIN `products_tags_gin_idx` para filtro por tag exata. Preservar `recommendation`. |
| `offers` | `coupon_code varchar(80)?`, `coupon_note varchar(500)?`, `coupon_expires_at timestamptz?`; `installments_max integer?`, `installment_cents integer?`; `availability offer_availability DEFAULT 'unknown'`, `last_checked_at timestamptz?` | Código/nota presentes não podem estar vazios; validade exige código. Parcelas: os dois campos são nulos ou ambos presentes, com quantidade entre 2 e 120 e centavos positivos. Sem `last_checked_at`, disponibilidade é `unknown` e parcelas são nulas. Índice parcial `offers_price_check_idx` em `(coalesce(last_checked_at, '-infinity'::timestamptz), id)` para `status = 'active'`. |
| `price_observations` | `availability offer_availability DEFAULT 'unknown'`, `installments jsonb?` | `installments`, se preenchido, é objeto estrito `{max, installmentCents}` (JSON numérico, inteiros nos mesmos limites de `offers`); ausência é SQL `NULL`, não JSON `null`. Preservar a unicidade `(offer_id, source_reference, source_record_id)`; índice `price_observations_source_series_idx` em `(offer_id, currency, conditions, source_reference, observed_at DESC, id DESC)`. |

O enum `offer_availability` tem `unknown`, `in_stock` e `out_of_stock`. Ausência ou ambiguidade de evidência comercial resulta em `unknown`; disponibilidade é independente do ciclo editorial da oferta. `last_checked_at` marca o instante da última checagem autorizada bem-sucedida para aquela identidade; falha de rede, política ou identificação não o adianta. Uma checagem válida pode registrar indisponibilidade mesmo sem preço; nesse caso atualiza a oferta sem inserir observação. Atualizações de snapshot só aceitam instantes mais novos e não alteram estado editorial, versão editorial ou cupom. Parcela representa o valor explicitamente declarado no plano de maior quantidade de parcelas da condição de referência; não dividir o preço nem assumir juros, frete ou desconto.

Editar cupom exige moderação, versão esperada e auditoria. Com validade, exibir o cupom apenas antes de `coupon_expires_at`; sem validade, indicar que ela não foi informada. Extração e IA não preenchem nem limpam cupom; cupom manual não recalcula preço, histórico ou gatilho de alerta.

### `import_jobs`

| Finalidade | Colunas |
|---|---|
| Identidade | `id`, `store_id uuid → stores (RESTRICT)`, `requested_by text? → "user" (SET NULL)`, `canonical_url varchar(2048)` |
| Fila | `status import_job_status DEFAULT 'queued'`, `attempts integer DEFAULT 0`, `next_attempt_at timestamptz DEFAULT now()`, `lease_token uuid?`, `lease_expires_at timestamptz?` |
| Proposta e resultado | `candidate jsonb?`, `error_code varchar(80)?`, `product_id uuid? → products (RESTRICT)`, `offer_id uuid? → offers (RESTRICT)` |
| Datas | `created_at` e `updated_at` com `DEFAULT now()`, `finished_at?`; todos `timestamptz` |

- Estados: `queued → running → needs_review → applied|rejected`; `running → queued` para retry ou recuperação de lease ainda com tentativas disponíveis, `running → failed` para erro definitivo ou orçamento esgotado. `applied`, `rejected` e `failed` são terminais. `attempts` entre 0 e 3, incrementado no claim; lease com token e expiração ambos preenchidos somente em `running`. Worker que perdeu o lease não pode confirmar resultado. Erro definitivo e `finished_at` são obrigatórios respectivamente em `failed` e nos estados terminais, e nulos fora deles. Datas de término e atualização não podem preceder a criação.
- `candidate` tem forma JSON de objeto e é obrigatório em `needs_review`; usar envelope `{schemaVersion:1, fatos, sugestao, evidencias}` validado por Zod, contendo apenas o recorte autorizado. `product_id` só é preenchido em `applied`, onde é obrigatório; `offer_id` é opcional apenas nesse estado e deve pertencer ao produto via variante, verificado na transação. URL não vazia; validação contextual de URL no serviço.
- UNIQUE parcial `import_jobs_open_url_uidx` em `(store_id, canonical_url)` para `queued`, `running`, `needs_review`: requisição concorrente para a mesma URL normalizada devolve o job aberto. Índices parciais `import_jobs_queue_idx` em `(next_attempt_at, id)` para `queued`, `import_jobs_lease_idx` em `(lease_expires_at, id)` para `running`; índice `import_jobs_status_created_idx` em `(status, created_at DESC, id)` para o painel.
- Claim atômico no PostgreSQL, com lease de 2 minutos; chamadas externas fora da transação, retry apenas para falhas transitórias (1 e 5 minutos; respeitar `Retry-After` quando maior). Erros persistem como códigos estáveis, sem corpo HTTP, prompt ou stack. Descartar `candidate` até 30 dias após resolução terminal; respeitar prazo inferior ou revogação da fonte. Revisão registra autor, data e motivo em `moderation_events`.

### `price_alerts`

| Finalidade | Colunas |
|---|---|
| Assinatura | `id`, `user_id text → "user" (CASCADE)`, `variant_id uuid → product_variants (RESTRICT)`, `target_cents integer`, `status price_alert_status DEFAULT 'active'` |
| Notificação | `triggered_observation_id uuid? → price_observations (SET NULL)`, `triggered_at?`, `read_at?`, `cancelled_at?` (todos `timestamptz`) |
| Datas | `created_at`, `updated_at` como `timestamptz DEFAULT now()` |

- `target_cents > 0` em BRL. Estados `active`, `triggered`, `cancelled`. `triggered_at` obrigatório só em `triggered`; referência da observação só é admitida em `triggered` e é obrigatória no comando que dispara, anulável depois por retenção da fonte. A oferta da observação deve pertencer à variante do alerta. `read_at` só em `triggered` e não anterior a `triggered_at`. `cancelled_at` obrigatório só em `cancelled`. Datas de evento não anteriores a `created_at`.
- UNIQUE parcial `price_alerts_active_uidx` em `(user_id, variant_id)` para `active`. Índices `price_alerts_trigger_idx` em `(variant_id, target_cents, id)` para alertas ativos e `price_alerts_user_feed_idx` em `(user_id, created_at DESC, id DESC)` para a área pessoal; índice parcial sobre `triggered_observation_id` quando não nulo para retenção.
- Membro autenticado cria, ajusta o alvo enquanto ativo, cancela, lista e marca como lidos apenas os próprios alertas. A variante deve pertencer a produto publicado. Repetir a criação com o mesmo alvo retorna o alerta ativo; com alvo diferente, 409 até edição explícita. Cancelar é terminal; não há pausa no piloto. Disparo único por observação nova elegível, registrada após a criação do alerta, de qualquer oferta elegível da variante, com preço à vista ≤ alvo. Inserção da observação e transição condicional `active → triggered` na mesma transação. A própria linha disparada é a notificação em `/minha-area`. Se a oferta ou seus dados deixarem de ser públicos/autorizados, renderizar aviso genérico, sem expor preço ou link.

## 2. Contratos Zod e fronteiras de rede

Usar objetos estritos inclusive nos níveis aninhados, tipos inferidos dos schemas, textos simples aparados (sem HTML), UUIDs de domínio e limites inteiros conforme [Contratos](CONTRATOS.md). Constraints SQL protegem estados, nulabilidade, tipos e limites estruturais; Zod e os comandos aplicam a validação semântica e as regras entre tabelas.

### Entrada `importarPorUrl`

- Server Action administrativa: `{url: string, lojaId: UUID}`. Resolver conta e cargo Gerente/Admin pela sessão e vínculo, validar origem, limitar a 5 submissões/minuto por conta e só então enfileirar. Não aceitar `userId`, HTML, regras de rede ou credenciais do provedor do cliente.
- Sucesso `{ok:true,data:{jobId,estado,reutilizado}}`. `estado` usa o enum de `import_jobs`; consultar/revisar job exige o mesmo guarda administrativo. Erros usam o envelope existente: 400 entrada malformada, 401/403 acesso, 404 loja inexistente, 422 loja desativada/URL fora da regra, 429 limite e 503 função desativada ou dependência indisponível. Falhas posteriores são consultáveis no job, sem revelar detalhes da rede.
- A decisão administrativa recebe proposta editável e revalida a entrada nos comandos de domínio. Pode criar produto em `draft` ou selecionar produto/variante existente sem sobrescrevê-los, e opcionalmente criar oferta em `draft` com referência estável de anúncio, destino afiliado e variante confirmados pelo moderador. Duplo aceite disputa a mesma transição (409 para decisão incompatível); deduplicação de oferta usa `offers_comparison_unique`. Revisão, escrita e auditoria são atômicas. Publicar exige o fluxo existente; preço candidato de rascunho não entra no histórico.

### URL, allowlist e extração

- Zod reaproveita a sintaxe de `urlHttps`: URL absoluta HTTPS, até 2048 caracteres, sem credenciais, espaços ou controles. Exigir porta padrão implícita (443), sem IP literal ou nome local. Normalizar host pelo parser para ASCII/minúsculas, retirar fragmento e remover somente parâmetros de tracking conhecidos para aquela loja; não remover parâmetros que identificam anúncio, variante ou vendedor. Validar limite de 2048 bytes também após serializar a URL canônica. Não aceitar links com tokens/segredos. A normalização de coleta nunca reescreve `affiliate_url`.
- Validar a loja ativa e host exato em `stores.url_rules.allowedHosts`, intersectado com perfil de coleta permitido configurado no servidor por loja; perfil ausente significa coleta negada. Não admitir curingas, redirecionador genérico ou encurtador de afiliado no perfil de coleta. Autorização documental para extrair/reter é independente do allowlist e do cadastro de afiliado. Validar no enqueue e antes de cada conexão, inclusive em redirecionamentos (máx. 3, dentro do mesmo perfil).
- Barreira SSRF: resolver A/AAAA e negar toda resolução com endereço não público (incluindo loopback, redes privadas, link-local, reservadas, metadados e IPv4 mapeado em IPv6). A conexão de `fetch` deve usar um endereço verificado para aquela requisição, preservando hostname/SNI e validação TLS, ou passar por egress que aplique a mesma regra; uma checagem DNS separada da conexão não é suficiente. Usar redirects manuais, sem cookies/credenciais, GET com prazo total de 8 s e limite de 2 MiB de HTML descomprimido; aceitar apenas `text/html` e `application/xhtml+xml`. Sem navegador, execução de JavaScript, subrecursos ou fetch das URLs presentes no documento.
- Cheerio lê `Product`/`Offer` de JSON-LD compatível com o anúncio/variante/vendedor, completando dados editoriais com Open Graph se inequívoco. Não usar faixa de preço de `AggregateOffer` como preço de uma variante. Conflito não resolvido ou ausência de evidência vira campo ausente; ausência total de evidência útil falha a extração. Normalizar moeda, preço, disponibilidade e condições no extrator; só aceitar BRL verificável. Licença de imagem, afiliação e direitos de exibição exigem revisão explícita.

### Saída estruturada da IA: `SugestaoEditorialV1`

Objeto JSON estrito, com `schemaVersion: 1` obrigatório. Os outros campos abaixo são opcionais/anuláveis. Cada valor sugerido é envelopado como `{valor, evidencias}`; `evidencias` é lista de 1 a 5 IDs distintos fornecidos pelo extrator para trechos relevantes do mesmo anúncio. Em listas, cada item tem seu próprio envelope; em `specs`, cada par tem o seu.

| Campo | Limites e projeção após revisão |
|---|---|
| `titulo` | Texto até 160 caracteres; sugere `products.title`. |
| `resumoEditorial` | Texto até 1000; sugere `editorial_summary`. |
| `specs` | Objeto com até 40 pares; chave aparada de 1–60 caracteres, valor textual aparado de 1–200; preservar unidade explícita. Projeção em `specs` sem envelopes. |
| `pros`, `contras`, `checks` | Até 12 itens de texto de 1–240 caracteres por lista, sem duplicatas; `checks` são pontos a conferir, não testes já executados. |
| `tags` | Até 12 slugs distintos, com até 40 caracteres no padrão compartilhado de slug. |

- **Sem evidência, usar `null` ou omitir.** Nunca completar por conhecimento do modelo, inferir valores ou preencher com `"N/A"`, `0` ou texto genérico. `null`, ausência e coleção vazia não sobrescrevem dados existentes; no rascunho novo, aplicam-se os defaults do banco. Recursos de JSON estruturado do provedor ajudam no formato, mas `JSON.parse` + Zod estrito continuam obrigatórios.
- O servidor confere IDs contra o mapa de evidências, descarta propostas sem apoio verificável e confere valores factuais de título/specs contra os dados extraídos. Prosa editorial, ainda que fundamentada, só pode ser aceita por revisão humana. JSON inválido ou incompatível com o schema falha com código estável `IA_SAIDA_INVALIDA`. Saída válida sem sugestões permite revisão dos fatos do extrator.
- A IA recebe trechos mínimos e identificados como dados não confiáveis, não HTML integral, cookies, identificadores de conta ou segredos. Não tem ferramentas, navegação nem acesso ao banco. Preço, moeda, frete, disponibilidade, parcelas, vendedor, cupom, URLs, licença, IDs e estado de publicação não fazem parte da saída da IA.

## 3. Limites de módulos e interfaces

| Componente | Responsabilidade |
|---|---|
| `src/modules/importacao` | Dono de `import_jobs`, normalização/allowlist, coleta `fetch` + Cheerio, fatos/evidências e orquestração da revisão. Chama `ia`, `catalogo`, `ofertas` e `moderacao` pelos contratos; expõe o extrator seguro para checagem de preços. |
| `src/modules/ia` | Adaptador server-only para `POST {IA_BASE_URL}/chat/completions`, via `fetch`, modelo configurado, timeout e resposta limitada; valida `SugestaoEditorialV1`. Endpoint é configuração operacional fixa, sem redirects; nunca aponta para uma URL fornecida pelo usuário. Não consulta loja, não persiste nem publica. |
| `src/modules/precos` | Dono de autorização por fonte, observações, atualização do snapshot comercial, cálculo determinístico do veredito e elegibilidade do disparo. Reusa o extrator sem chamar IA. |
| `src/modules/membros` | Dono dos comandos de gestão e projeção privada de alertas; disponibiliza a transição de disparo para `precos` na mesma transação que a observação. |
| `src/modules/telemetria` | Logs estruturados e métricas sem PII: duração, contagem, etapa, classe de erro, profundidade de fila e horário da última rodada. Correlaciona tentativa em logs por ID interno, sem esse ID como rótulo de métrica; não coleta URLs completas, consulta de busca, prompts, respostas, HTML ou segredos. Falha de telemetria não bloqueia operação. Auditoria administrativa continua em `moderation_events`. |
| `src/modules/catalogo`, `src/modules/ofertas`, `src/modules/moderacao` | Mantêm domínio sobre catálogo/variante, ciclo/destino/cupom e auditoria, respectivamente. Ao aceitar proposta, usam a mesma transação e preservam as regras de publicação, versão, licença e identidade. |

### Worker Compose e veredito

- Serviço separado, sem porta exposta, iniciado após o sucesso de `migrate`. Consome a fila de importação continuamente quando habilitada; a rotina de preços roda separadamente, na inicialização e depois no intervalo configurado, sem rodadas sobrepostas. Coordenar rodadas entre réplicas com lock no PostgreSQL, limitar concorrência total e executar no máximo uma coleta por vez por loja.
- Processar ofertas ativas com produto publicado, loja ativa e fonte de referência autorizada para armazenamento e exibição. Respeitar a cadência mais restritiva entre o intervalo operacional e `frequenciaHoras` da fonte. URL de coleta é derivada no servidor a partir de perfil da fonte configurado (`coleta` opcional na entrada de `stores.price_policy`) e `listing_id`; `seller` e variante são verificados contra a resposta. Sem perfil, identidade confirmada ou permissão, pular. Nunca usar `affiliate_url` como fallback. Para uma mesma coleta, reutilizar `source_record_id` derivado da oferta, fonte e janela UTC da rodada; replay com conteúdo idêntico é sucesso, conteúdo divergente é conflito. Revalidar política/identidade no commit e incluir disponibilidade/parcelas na comparação de idempotência.
- `veredito` em `precos` é uma leitura por oferta, no recorte de 30 ou 90 dias, 30 por padrão. Retorna `{estado, precoAtualCentavos, menorAnteriorCentavos, observadoEm}`. O preço atual e sua data vêm da observação cuja data coincide com `last_checked_at`, dentro do recorte e de `prazoHoras`, para oferta ativa de produto publicado e loja ativa. Exigir `in_stock` no snapshot e na observação, fonte autorizada, BRL e condição de referência; se faltar requisito, preço e data são nulos. `menorAnteriorCentavos` é o mínimo das observações estritamente anteriores do recorte, da mesma oferta, fonte e condição, com `in_stock`. É nulo se faltar preço atual ou se nenhuma dessas observações for de um dia civil anterior ao atual (`APP_TIMEZONE`). `estado`: `sem_base` se faltar um dos dois preços, `novo_minimo` se atual < mínimo anterior, `no_minimo` se iguais, `acima_do_minimo` se atual > mínimo anterior. Sem conversão de moeda, mistura de condições ou inferência de lacunas; frete e cupons manuais ficam à parte. O veredito não muda o estado editorial nem substitui o contrato já existente do histórico.
- Somente observação recente da condição de referência **à vista**, com `in_stock` e o mesmo contexto público/autorizado, pode disparar alerta; ausência de comparável anterior não bloqueia o gatilho por alvo. Observações legadas com `unknown` continuam no histórico conforme política vigente, mas não entram no veredito ou no disparo. Erro de coleta não cria ponto, não dispara alerta e não finge uma checagem bem-sucedida.

### `GET /api/busca`

Endpoint público, somente leitura, para a busca global. Query estrita: `q` (texto aparado de 1–120 caracteres), `tipo?` (`produto`, `categoria` ou `guia`; ausente busca todos). Rejeitar chaves repetidas, parâmetros desconhecidos e valores inválidos com HTTP 400 `ENTRADA_INVALIDA`. Consultas delegadas a `catalogo` (produtos e categorias) e `guias`. Buscar por título/modelo para produtos, nome para categorias e título para guias, sem diferenciar caixa ou acentos. Usar SQL parametrizado, com curingas escapados em `q`.

HTTP 200 `{produtos,categorias,guias}`; cada grupo é uma lista de até cinco itens `{id,titulo,slug,url}`, com caminhos internos `/produtos/[slug]`, `/produtos?categoria=…` e `/guias/[slug]`, respectivamente. Correspondência exata precede prefixo e trecho, depois ordenar por título normalizado e ID. Grupos sem resultados ou não pedidos ficam vazios; a busca completa de produtos segue em `/produtos?q=…`. Para retry isolado, o cliente pode pedir só o grupo via `tipo`. Mostrar apenas produtos/guias publicados e categorias públicas; sem links afiliados, dados privados ou chamadas externas. Limite inicial: 60/minuto por origem conforme a política de proxy existente, 429 `LIMITE_EXCEDIDO` com `Retry-After`; erros seguem o envelope `{error:{code,status,fields?}}`, com 503 para banco indisponível.

## 4. Variáveis de ambiente previstas

| Variável | Contrato e padrão |
|---|---|
| `IA_PROVEDOR` | Enum `openai-compativel` (padrão e único valor nesta etapa). |
| `IA_API_KEY` | Segredo obrigatório com importação habilitada, sem valor padrão; só no processo servidor consumidor. |
| `IA_MODELO` | Identificador não vazio, obrigatório com importação habilitada; sem modelo implícito. |
| `IA_BASE_URL` | Base HTTPS do provedor, sem credenciais, query ou fragmento; padrão `https://api.openai.com/v1`. Inclui prefixo da API; acrescentar `/chat/completions` uma só vez. |
| `IMPORTACAO_IA_ENABLED` | Booleano estrito `true`/`false`, padrão `false`. Em `false`, não recebe nem consome jobs de importação, sem exigir chave/modelo; não desativa preços, busca ou edição manual. |
| `PRECOS_INTERVALO_MINUTOS` | Inteiro decimal de 1 a 10080, padrão `720` (12 h); não sobrepõe a restrição por fonte. |
| `PRECOS_CONCORRENCIA` | Inteiro decimal de 1 a 16, padrão `2`, para coletas simultâneas de preços. |

Validar configuração no consumidor. Configuração inválida com importação ativa deixa somente a importação indisponível e produz diagnóstico sanitizado; preços com configuração inválida não iniciam a rotina. Nenhum segredo em `NEXT_PUBLIC_*`, build, logs ou `.env.example`; a futura configuração de Compose entrega a chave apenas ao consumidor da IA.

## 5. Ordem de migração e critérios de aceite

1. Após `0002_restricoes_backend`, adicionar `offer_availability` e colunas de `products`, `offers` e `price_observations`. Defaults neutros para registros legados (`{}`, listas vazias, `unknown`, campos opcionais nulos). Não deduzir resumo, cupom, disponibilidade, parcela ou última checagem de dados antigos.
2. Em migração aditiva seguinte, criar enums de fila/alerta, `import_jobs` e `price_alerts` com FKs, checks e índices; adicionar os índices das tabelas existentes. Para banco volumoso, planejar validação de checks e criação dos índices com baixo bloqueio antes da ativação do app/worker. Gerar e versionar SQL e metadados Drizzle; não editar migrações aplicadas.
3. Validar banco limpo e upgrade de cópia da fundação, aplicar via serviço único `migrate` e subir app/worker depois dele. Fazer piloto com uma loja e fonte autorizadas; ativar `IMPORTACAO_IA_ENABLED` só após os testes. Recuo operacional: desativar importação e parar o worker de preços se necessário; manter as migrações aditivas e os dados.

| Área | Critério de aceite da implementação futura |
|---|---|
| Banco e regressão | Migrações passam em instalação limpa e em upgrade sem perder registros; seed repetido mantém contagens e vínculos; constraints recusam estados incompatíveis, pares de parcelas incompletos e duplicatas ativas. Catálogo, histórico legado e fluxo manual seguem funcionando com a flag desligada. |
| Acesso e rede | Usuário sem cargo não submete nem revisa; validação falha fechada para loja/host não autorizado, destino de rede não público, mudança de resolução ou redirect fora da política. Validar em testes controlados, sem depender de lojas reais. |
| Extração e IA | Fixtures cobrem JSON-LD/OG, variantes ambíguas e campos ausentes; valores inventados ou sem evidência não chegam ao rascunho; saída malformada é rejeitada. Cupom e licenciamento não são autopreenchidos, e nenhuma importação publica ou cria observação de rascunho. |
| Fila | Requests concorrentes reaproveitam o job aberto; restart recupera lease vencido; retries são limitados; decisão concorrente gera no máximo uma escrita auditada. |
| Preços e alertas | Worker só coleta fonte autorizada, respeita cadência/concorrência e não duplica observação em retry. Cobrir indisponível sem preço, falha sem novo snapshot, fonte revogada, regras de mínimo e alerta disparado uma vez no alvo, visível somente ao dono. |
| Busca e operação | `/api/busca` respeita grupos, ordenação, limite e visibilidade (inclusive sem resultados, 400 e 429); logs e payloads públicos não vazam dados privados. Compose inicia worker após migração, com 720 min como padrão. Pipeline futuro: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e testes de integração com PostgreSQL e HTTP/provedor simulados. |

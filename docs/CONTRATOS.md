# Contratos de integração — fundação

Referência normativa para as próximas implementações, não inventário de endpoints já implantados. Páginas são leituras de servidor; nomes em camelCase são funções locais, não URLs. A [arquitetura](ARQUITETURA.md) define os donos dessas operações.

## Convenções e acesso

- Validar no servidor com schemas estritos (ex.: Zod): IDs de domínio UUID; slug `^[a-z0-9]+(-[a-z0-9]+)*$` até 120 caracteres; texto obrigatório aparado e não vazio. Títulos até 160, textos curtos/motivos até 2000, corpo editorial até 50000. Não aceitar HTML executável. URLs absolutas HTTPS até 2048, sem credenciais. Datas de entrada ISO 8601 com offset explícito; saída em UTC (`Z`).
- P = público, M = membro, A = moderador. P inclui pessoas deslogadas e contas fora da guilda; A inclui M. Em toda leitura privada e Action, obter o usuário da sessão Better Auth. Para M exigir vínculo positivo não expirado na guilda configurada; para A exigir também interseção de cargos confirmados com os permitidos. Nunca aceitar `authorId`, cargo ou decisão de vínculo do cliente. Filtrar consultas pessoais pelo ID local. Não compartilhar cache de sessão/painel.
- Revalidar no servidor via Discord ao entrar ou vencer o TTL; ausência de membro/cargo confirmado → 403; falha do provedor sem confirmação válida → 503, sem prorrogar privilégio. Cookies de sessão HttpOnly, Secure em produção; validar origem das mutações e estado OAuth. Usar somente escopos necessários para identificação, campos de conta requeridos pelo adaptador e consulta de membro (`guilds.members.read`).
- Leituras retornam a projeção indicada abaixo. Action: `{ok:true,data}` ou `{ok:false,error:{code,status,fields?}}`; `status` é semântico e não altera o transporte do Next. Handlers usam HTTP real. Catálogo de falhas comum a todas as linhas: 400 `ENTRADA_INVALIDA` (campo/formato), 401 `LOGIN_NECESSARIO`, 403 `SEM_PERMISSAO`, 404 `NAO_ENCONTRADO` (inclusive recurso não público), 409 `CONFLITO` (unicidade, versão ou transição), 422 `REGRA_INVALIDA` (combinação, destino ou fonte inválidos), 503 `INDISPONIVEL` (dependência temporária), 500 `ERRO_INTERNO` (sem detalhes sensíveis). Páginas apresentam a falha equivalente; para 401 podem redirecionar a `/entrar`. Listas vazias são sucesso, não 404.

## Telas (GET)

Listas paginadas aceitam `pagina` inteiro ≥1, padrão 1, 24 itens por página e ordenação estável com ID como desempate. Resposta de lista: `{itens,pagina,total}`. Parâmetros explícitos inválidos não devem trocar silenciosamente o objeto escolhido.

| Página | Acesso e entrada | Saída / regra específica |
|---|---|---|
| `/` | P, sem entrada | Guia publicado em destaque ou nulo, categorias e produtos publicados recentes. |
| `/produtos` | P, `q?` até 120, `categoria?` e `loja?` slugs, `pagina?` | Lista de produtos publicados, busca por título/modelo; loja filtra por existência de oferta ativa da loja. Sem correspondência: lista vazia. |
| `/produtos/[slug]` | P, slug, `variante?`, `oferta?` UUID, `periodo?` 30 ou 90 | Produto, imagem, recomendação, variantes, ofertas visíveis, seleção e histórico abaixo. Sem seleção: primeira variante por nome/ID e primeira oferta ativa por ID (na falta, primeira visível); oferta explícita sem variante determina a variante. IDs visíveis incompatíveis: 422; inexistente/privado: 404. Produto sem oferta permanece 200, sem CTA. |
| `/guias` | P, `pagina?` | Lista de resumos publicados. |
| `/guias/[slug]` | P, slug | Guia publicado, produtos publicados por posição e suas URLs; slug privado/ausente: 404. |
| `/entrar` | P, retorno local opcional | Iniciar Discord ou informar vínculo confirmado, fora da comunidade (convite opcional) ou indisponibilidade; retorno externo inválido: 400. |
| `/privacidade` | P, sem entrada | Aviso da instalação, retenção, contato e procedimento de correção/exclusão. |
| `/minha-area` | M, sessão | Resumo da própria conta e contagens pessoais. |
| `/minha-area/favoritos` | M, `pagina?` | Produtos publicados salvos pelo próprio usuário. |
| `/minha-area/sugestoes` | M, `pagina?` | Formulário e lista própria com estado da revisão. |
| `/admin` | A, sem entrada | Contagens de pendências e ofertas em revisão. |
| `/admin/produtos` | A, `pagina?` | Lista inclusive rascunhos. |
| `/admin/produtos/novo` | A, sem entrada | Formulário vazio e categorias válidas. |
| `/admin/produtos/[id]` | A, UUID | Produto, categoria, imagem, variantes e versão para edição. |
| `/admin/ofertas` | A, `pagina?`, estado opcional do ciclo | Lista e formulário de rascunho com lojas/variantes. |
| `/admin/ofertas/[id]` | A, UUID | Oferta, versão, estado, ações possíveis, observações e fontes permitidas. |
| `/admin/guias` | A, `pagina?`, `id?` UUID | Lista e editor do guia indicado ou formulário novo; produtos e posições. |
| `/admin/revisao` | A, `pagina?`, `tipo?` sugestao/aviso | Pendências com identificadores e motivos; agrupar avisos pela oferta, mantendo IDs individuais. |

Leituras por ID inexistente retornam 404 após o guarda de acesso. Prever carregamento e erro temporário com nova tentativa; slugs publicados são estáveis, mesmo após encerramento de uma oferta.

## Comandos de formulário (Server Actions)

Os campos abaixo são entradas permitidas, além da sessão implícita. Em edições concorrentes de produto, oferta ou guia, `id` exige `versao` inteira positiva esperada; atualizar condicionalmente e incrementar na transação, conflito → 409. Escritas administrativas gravam `moderation_events` na mesma transação. A tabela usa os códigos comuns acima.

| Action / origem | Acesso e entrada | Resultado e validação de negócio |
|---|---|---|
| `definirFavorito` / produto ou favoritos | M: `produtoId,salvo:boolean` | `{produtoId,salvo}`; produto publicado; inserir sem duplicar ou remover somente o próprio vínculo. Repetição é sucesso. |
| `sugerirProduto` / sugestões | M: `descricao,url?` | `{id,estado:pendente}`; URL sugerida não vira destino oficial. |
| `avisarOfertaEncerrada` / produto | M: `ofertaId,motivo` | `{id,estado:pendente}`; só ativa/em revisão visível; reutilizar aviso aberto do mesmo autor e oferta. Não muda o estado da oferta. |
| `salvarProduto` / novo ou editor | A: `id?,versao?,categoriaId,titulo,slug,recomendacao,imagemUrl?,licencaImagem?,estado,variantes[]` (id opcional, nome, atributos) | `{id,versao,estado}`; estado rascunho/publicado. Categoria existente; imagem exige referência de autorização; para publicar exigir variante. Não remover variante usada nem mudar slug publicado (409). |
| `salvarOferta` / lista ou editor | A: `id?,versao?,varianteId,lojaId,anuncioRef,vendedorRef?,urlAfiliada,rotuloAfiliado` | `{id,versao,estado}`; criar sempre rascunho. Conferir FK e destino; em edição manter identidade da comparação. Encerrada não admite edição. |
| `transicionarOferta` / editor | A: `id,versao,destino,motivo,checagem?` | `{id,versao,estado}`; checagem de publicação e arestas abaixo; estado esperado divergente: 409. |
| `registrarPreco` / editor de oferta | A: `ofertaId,varianteId,fonteRef,origemId,centavos,moeda,observadoEm,condicao,freteCentavos?` | `{id,criado:boolean}`; oferta publicada, variante correspondente, fonte autorizada e observação não futura. Mesma chave e conteúdo é sucesso; mesma chave com outro conteúdo: 409. |
| `salvarGuia` / guias admin | A: `id?,versao?,titulo,slug,resumo,conteudo,estado,destaque,itens[{produtoId,posicao,nota?}]` | `{id,versao,estado}`; IDs existentes, posições inteiras ≥1 e únicas, produto não repetido; destaque só publicado, no máximo um. Slug publicado imutável. |
| `decidirRevisao` / fila | A: `tipo,ids[],decisao,motivo` | `{ids,estado}`; decisão aprovada/rejeitada sobre pendentes, IDs distintos e existentes; para sugestão um ID, para avisos todos da mesma oferta. Atualizar autor da decisão e horário atomicamente; já decidido: 409. Decidir não publica produto nem encerra oferta implicitamente. |

### Ciclo de oferta

| Origem | Destino permitido | Efeito |
|---|---|---|
| criação | `rascunho` | Privado. |
| `rascunho` | `ativa` | Publicação inicial; registrar primeira data de publicação. |
| `ativa` | `em_revisao` ou `encerrada` | Suspender imediatamente a compra; registrar motivo. |
| `em_revisao` | `ativa` ou `encerrada` | Revalidar antes de reativar; ao encerrar registrar data. |
| `encerrada` | nenhum | Terminal; preservar auditoria e apenas histórico ainda autorizado. |

Outras arestas, inclusive voltar a rascunho, são 409. Em toda entrada em `ativa`, a moderação confirma destino, correspondência de anúncio/vendedor/variante, elegibilidade e identificação de afiliado. Servidor exige produto publicado, loja ativa, rótulo e host HTTPS em lista exata da loja (incluindo encurtador próprio autorizado); rejeitar porta não padrão, credenciais e redirecionador genérico. Na troca do link ativo exigir a mesma conferência, passando antes por revisão. Mudou anúncio, vendedor, loja ou variante: criar outra oferta. `em_revisao` é visível sinalizada sem compra; `encerrada` só é visível com histórico cuja exibição é permitida. Nunca expor URL de compra para oferta não ativa.

## Histórico: consulta de servidor `consultarHistorico`

Entrada: `{produtoId,varianteId,ofertaId,periodo:30|90}` (30 por padrão). Verificar visibilidade e cadeia de FKs antes da consulta. A política por fonte/loja contém referência documental, cobertura, permissão de armazenar/exibir, frequência esperada e prazo de atualização positivo. Sem permissão documentada não importar; revogação interrompe a exibição e aciona a retenção aplicável. No piloto selecionar uma fonte e uma condição de referência por série; não misturar condições, lojas ou fontes para preencher lacunas. Condição normalizada discrimina pagamento, cupom, assinatura e frete/CEP quando relevantes; sem base comparável, não incluir no mínimo.

Fixar `agora` no servidor. Selecionar observações autorizadas da oferta (variante derivada e imutável), moeda BRL e condição comparável, em `[agora − periodo × 24h, agora]`, ordem `observadoEm,id`. Saída: `{ofertaId,varianteId,periodo,moeda,condicao,estado,pontos:[{observadoEm,centavos,freteCentavos}],menorCentavos,ultimaVerificacao,lacunas}`. O mínimo é o menor preço do item no recorte, frete discriminado à parte. Última verificação é a última observação do recorte. Não interpolar dias sem registro; marcar intervalos maiores que a frequência da fonte.

| Condição, avaliada nesta ordem | Estado | Apresentação |
|---|---|---|
| Zero pontos na janela | `sem_dados` | Mínimo e última verificação nulos; orientar a consultar a loja se ativa. |
| Último ponto mais antigo que o prazo da fonte | `desatualizado` | Manter pontos, mínimo e data, com aviso; não afirmar que é preço atual. |
| Um ponto recente | `unico` | Valor, condição e data; sem curva. |
| Dois ou mais recentes na janela (último dentro do prazo) | `serie` | Série observada com lacunas e alternativa textual. |

Na última linha basta que o **último** ponto seja recente. Trocar seleção substitui também mínimo, última data e rótulos; fora da janela não conta nem como ponto antigo.

## Route Handlers

| Método e caminho | Entrada/guarda | Resposta |
|---|---|---|
| `GET/POST /api/auth/[...all]` | Delegar ao Better Auth. Em `/entrar`, sign-in social via POST com `provider:discord` e `callbackURL` local da instalação; callback GET `/api/auth/callback/discord` recebe `code,state` ou erro do provedor. Sign-out via POST com sessão/origem. | Início retorna destino OAuth pelo adaptador; callback válido estabelece cookie e redireciona para confirmação/retorno local; saída invalida sessão. Erro/recusa não concede vínculo. Mapear estado inválido a entrada inválida, recusa a acesso negado e falha do provedor a indisponibilidade na tela; protocolo e redirects do adaptador são preservados. |
| `GET /api/saude` | P, sem parâmetros, teste curto de prontidão de banco/esquema; não consultar Discord. | 200 `{status:"ok"}` ou 503 `{status:"indisponivel"}`; sem segredos, sem cache. |
| `GET /api/ofertas/[id]/saida` | P, UUID, nenhum destino recebido. Resolver oferta ativa, produto publicado, loja ativa e host permitido no momento da saída. Usar navegação explícita sem prefetch. | 302 para URL oficial preservada, `Cache-Control: no-store`; 404 privada/ausente, 409 compra suspensa, 422 destino inválido. Se medição ativa, incrementar contador atômico oferta/dia; falha isolada de métrica não bloqueia destino já validado. Sem conta, cookie de medição ou IP no contador. |

O limite de requisições retorna `429 LIMITE_EXCEDIDO` com `Retry-After` no início/fim de sessão e na saída para a loja. Nas Actions de sugestão e aviso, `429` é semântico no resultado da Action.

## Esquema relacional confirmado para a primeira migração

Nomes físicos em inglês; PK `id` UUID salvo indicação. FK `user_id`, `author_id`, `reviewer_id` e `actor_id` apontam para a PK **local** do usuário Better Auth, com o tipo gerado pelo adaptador. FK de domínio com tipo da PK de destino. `?` = anulável. Datas de instantes `timestamptz` UTC; `created_at,updated_at` automáticos nas entidades editáveis. `version` inteiro ≥1. Preços e frete em centavos inteiros (`integer`, preço >0, frete ≥0); moeda `BRL`; apresentação `pt-BR`, fuso IANA `America/Sao_Paulo`. Sem floats e sem data local como instante.

| Tabela | Colunas e relações | Unicidade e índices de acesso |
|---|---|---|
| `categories` | id, name, slug, sort_order | UNIQUE slug; índice (sort_order,id). |
| `products` | id, category_id→categories, title, slug, recommendation, image_url?, image_license?, status, published_at?, version, created_at, updated_at | UNIQUE slug; índices (status,published_at,id), (category_id,status). |
| `product_variants` | id, product_id→products, name, attributes JSONB | UNIQUE(product_id,name); atributos identificadores imutáveis após uso em oferta. |
| `stores` | id, name, slug, active, allowed_hosts (lista exata), price_policy JSONB (fontes, termos, condição, cadência, prazo e permissões) | UNIQUE slug; política vazia desabilita preços reais. |
| `offers` | id, variant_id→product_variants, store_id→stores, listing_ref, seller_ref?, affiliate_url, affiliate_label, status, published_at?, closed_at?, version, created_at, updated_at | UNIQUE(store_id,listing_ref,variant_id,coalesce(seller_ref,'')); seller_ref vazio proibido. Sem ID externo, curadoria define referência estável de anúncio, não o tracking. Índices (variant_id,status),(store_id,status). |
| `price_observations` | id, offer_id→offers, cents, currency, observed_at, source_ref, source_record_id, condition_key, shipping_cents?, created_at | UNIQUE(offer_id,source_ref,source_record_id); se manual, gerar ID estável por submissão e reutilizar no retry. Índice (offer_id,currency,condition_key,observed_at). Variante via oferta. |
| `guides` | id, title, slug, summary, content, status, featured, published_at?, version, created_at, updated_at | UNIQUE slug; UNIQUE parcial featured onde true; índice (status,published_at,id). |
| `guide_products` | guide_id→guides, product_id→products, position, note? | PK(guide_id,product_id), UNIQUE(guide_id,position), índice product_id. |
| `favorites` | user_id, product_id→products, created_at | PK(user_id,product_id); índice (user_id,created_at). |
| `product_suggestions` | id, author_id, description, suggested_url?, status, reviewer_id?, decision_reason?, reviewed_at?, created_at | Índices (author_id,created_at),(status,created_at). |
| `offer_reports` | id, author_id, offer_id→offers, reason, status, reviewer_id?, decision_reason?, reviewed_at?, created_at | UNIQUE parcial (author_id,offer_id) onde pendente; índice (status,offer_id,created_at). |
| `moderation_events` | id, actor_id, entity_type, entity_id, action, reason?, occurred_at | Índice (entity_type,entity_id,occurred_at); somente inserção, referência polimórfica verificada no comando. |
| `offer_click_counts` | offer_id→offers, day (data civil da instalação), total bigint ≥0 | PK(offer_id,day); índice day para totais do período. |

Esquema de autenticação é gerado pela versão fixada do Better Auth (`user`, `account`, `session`, `verification`); revisar unicidade de sessão/token e de `(providerId,accountId)` e índices por usuário. Cache de confirmação opcional no servidor, chave (usuário,guilda), contendo vínculo, cargos e expiração; sem cache, consultar a cada operação. Sessão válida isolada não é confirmação.

Restringir estados por enum/CHECK: produtos/guias `rascunho|publicado`, ofertas conforme ciclo, fila `pendente|aprovada|rejeitada`. Em itens decididos exigir responsável, data e motivo; pendentes sem decisão. `closed_at` somente e obrigatoriamente na encerrada; `published_at` de oferta não nulo desde a primeira ativação. Publicar produto e validar existência de variante na mesma transação, inclusive na edição da última variante. Usar FKs restritivas onde exclusão perderia base histórica ou auditoria; remoção de favoritos da própria conta é permitida. Encerrar é atualização, não exclusão. Retenção e anonimização de conta devem respeitar o aviso da instalação.

## Chaves previstas de `.env.example` (nomes, sem credenciais)

| Chave | Contrato |
|---|---|
| `DATABASE_URL` | DSN PostgreSQL do servidor, obrigatório. |
| `BETTER_AUTH_URL` | Origem pública canônica do aplicativo; callback derivado em `/api/auth/callback/discord`. HTTPS em produção, exceto loopback local (`localhost`/`127.0.0.1`). |
| `BETTER_AUTH_SECRET` | Segredo forte de sessão por ambiente; obrigatório para login. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Credenciais do aplicativo OAuth; ausentes no demo desabilitam login. |
| `DISCORD_GUILD_ID` | Snowflake da comunidade Buteco dos Devs; base do vínculo de membros e da moderação. |
| `DISCORD_MANAGER_ROLE_IDS`, `DISCORD_ADMIN_ROLE_IDS` | Listas separadas por vírgulas de IDs dos cargos Gerente e Admin; qualquer um deles libera o `/admin` com as mesmas permissões. Manter como strings decimais; lista vazia não autoriza moderador. |
| `DISCORD_MOD_ROLE_IDS` | Legado opcional; unido aos cargos acima, com as mesmas permissões. |
| `DISCORD_INVITE_URL` | Convite HTTPS opcional. |
| `MEMBERSHIP_TTL_SECONDS` | Inteiro positivo, padrão 300; prazo comum de vínculo/cargos. |
| `APP_TIMEZONE` | Fuso IANA da instalação; padrão `America/Sao_Paulo`. |
| `ENABLE_CLICK_METRICS` | Booleano, falso por padrão. |
| `DEMO_SEED_ENABLED` | Booleano opt-in local; seed deve recusar ambiente de produção. |

Validar configuração ao iniciar o módulo consumidor. Catálogo não exige Discord. Configuração parcial de identidade nunca libera acesso; tornar a falha diagnosticável sem logar tokens ou DSN. Nenhum segredo em `NEXT_PUBLIC_*`.

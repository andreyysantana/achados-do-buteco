# Revisao de Seguranca - Fase 5

**Escopo:** importacao por URL, IA, precos, busca, alertas de membros e worker Compose.
**Metodo:** revisao estatica defensiva, comparacao com `docs/SEGURANCA-IMPORTACAO-IA.md` e
`docs/PLANO-IMPORTACAO-IA.md`, execucao de typecheck/lint/testes/audit de dependencias.
**Restricao:** nenhum arquivo de codigo foi alterado; este documento e somente o relatorio.

## Veredito executivo

Nao foram encontrados bypass materiais de SSRF, prompt injection, XSS ou quebra de autorizacao
nos fluxos revisados. Os controles centrais estao presentes e, em varios pontos, acima da media:
allowlist exata, validacao de todos os IPs resolvidos com fixacao no lookup, redirects manuais
revalidados, limite de tamanho/tempo, conteudo externo tratado como dado, Zod estrito e projecao
com verificacao de evidencias, origem canonica nas Server Actions e auditoria transacional.

Foram encontrados **4 achados medios** (F-01, F-02, F-03 e F-08) e **5 achados baixos**
(F-04 a F-07 e F-09), incluindo **advisories de dependencia** (2 high e 3 moderate no
`pnpm audit --prod`; ver F-08/F-09, com exposicao atual limitada). Nenhum achado critico ou alto
exploravel pelo fluxo atual foi confirmado.

## Sumario por severidade

| ID | Severidade | Achado | Local principal |
|---|---|---|---|
| F-01 | Medio | Rate limit da busca usa balde global quando nao ha proxy confiavel, permitindo indisponibilidade da busca publica | `src/modules/seguranca/rate-limit.ts:30-38`, `src/app/api/busca/route.ts:10`, `compose.yaml:66` |
| F-02 | Medio | IA sem teto global/diario, sem circuit breaker e sem cache de custo; apenas 5 importacoes/min por conta | `src/modules/importacao/actions.ts:17`, `src/modules/ia/cliente.ts:38-53`, `src/modules/ia/config.ts:9-15` |
| F-03 | Medio | `import_jobs` nunca sai de `needs_review`; `candidate` e URL ficam retidos sem prazo e bloqueiam nova importacao da mesma URL | `src/modules/importacao/comandos.ts:22,68-71,114-115`, `src/db/schema.ts:369,383-397` |
| F-04 | Baixo | Filtro de parametros sensiveis nao cobre camelCase/segredos em path; URL canonica e persistida | `src/modules/importacao/url.ts:15,31-38`, `src/db/schema.ts:369` |
| F-05 | Baixo | Auditoria de importacao nao registra host de origem, modelo/versao da IA nem sucesso de extracao; falha inicial usa ID aleatorio | `src/modules/importacao/comandos.ts:26-27,42,53,83,133-134,144` |
| F-06 | Baixo | Falhas de coleta do worker sao apenas contadas, sem codigo, host ou telemetria/auditoria | `src/modules/precos/coleta.ts:116-126`, `scripts/coletar-precos.ts:19-25` |
| F-07 | Baixo | CSP mantem `unsafe-inline` e `img-src https:` amplo; aceitavel hoje, mas residual | `next.config.ts:7,9`, `src/app/layout.tsx:37` |
| F-08 | Medio | `next` 15.5.29 carrega `postcss` 8.4.31 com advisories high de path traversal/file read | `package.json:35`; `pnpm audit --prod` |
| F-09 | Baixo | `esbuild` 0.18.20 via `better-auth > drizzle-kit` com advisory de CORS no dev server | `package.json:30`; `pnpm audit --prod` |

## Achados detalhados

### F-01 - Rate limit da busca compartilhado por todos (Medio)

**Evidencia**

- `chaveRequisicao` retorna `"compartilhada"` quando `RATE_LIMIT_TRUST_PROXY` nao e `"true"` ou
  quando o header encaminhado esta ausente/invalido (`src/modules/seguranca/rate-limit.ts:30-38`).
- `/api/busca` aplica `limitar.busca(chaveRequisicao(request.headers))` antes de qualquer outra
  coisa (`src/app/api/busca/route.ts:10`), com janela de 60/min (`src/modules/seguranca/rate-limit.ts:51`).
- O Compose usa `RATE_LIMIT_TRUST_PROXY=false` por padrao (`compose.yaml:66`).

**Impacto**

A busca e publica e nao autenticada. Sem um proxy que sobrescreva `X-Forwarded-For` e com a
configuracao padrao, todos os clientes usam a mesma chave. Um unico cliente pode enviar 60
requisicoes e fazer todos os demais receberem `429`, alem de gerar carga desnecessaria no banco.
O mesmo padrao de chave global afeta a saida de oferta (`src/app/api/ofertas/[id]/saida/route.ts:19`),
embora esse endpoint seja menos critico.

**Correcao recomendada**

1. Em producao, colocar a aplicacao atras de ingress/proxy que **sobrescreva** `X-Forwarded-For`
   com o IP real e somente entao habilitar `RATE_LIMIT_TRUST_PROXY=true`.
2. Combinar limite por IP com um teto global para o endpoint publico; para usuarios autenticados,
   combinar tambem por conta.
3. Manter o limitador em memoria apenas como defesa local; para multiplas replicas, usar store
   compartilhado ou limitar no ingress, como ja documentado no proprio modulo.
4. Considerar cache curto para consultas repetidas e um `statement_timeout` no banco para a busca.

### F-02 - Custo de IA sem orcamento global nem disjuntor (Medio)

**Evidencia**

- A action aplica somente `limitar.importar(ator.id)` (5/min por conta) antes de iniciar a coleta
  e a chamada de IA (`src/modules/importacao/actions.ts:17`, `src/modules/seguranca/rate-limit.ts:48`).
- A IA tem timeout de 12s, `max_completion_tokens: 2048` e resposta limitada a 64 KiB
  (`src/modules/ia/cliente.ts:38-53`), mas nao ha teto diario/global, concorrencia maxima,
  circuit breaker nem cache de resultado por URL.
- A idempotencia de `import_jobs` cobre apenas URLs com job aberto (`src/modules/importacao/comandos.ts:22,40-61`);
  apos falha, uma nova submissao executa a IA novamente.
- A configuracao (`src/modules/ia/config.ts:9-15`) nao possui orcamento, quota diaria ou limite global.

**Impacto**

Uma conta de moderador comprometida, um script autorizado ou varios moderadores conseguem gerar
custo continuo de provedor. Nao ha alerta de gasto nem desligamento automatico, e a falha/retry
nao tem disjuntor. O impacto e financeiro e de disponibilidade (cota do provedor), nao de
confidencialidade.

**Correcao recomendada**

1. Adicionar orcamento diario/mensal por instalacao e por conta, com alerta e desligamento
   automatico ao atingir o teto.
2. Limitar concorrencia global e criar circuit breaker por provedor/modelo.
3. Cachear resultado por URL canonica + versao do schema por janela curta, inclusive falhas
   transitorias; reutilizar rascunho existente em vez de nova chamada.
4. Registrar metrica de custo/tokens por job sem armazenar prompt ou resposta integral.
5. Manter o 503 seguro quando a feature estiver desligada ou sem credencial, como ja ocorre.

### F-03 - Ciclo de vida e retencao de `import_jobs` (Medio)

**Evidencia**

- `needs_review` faz parte do conjunto `aberto` usado na unicidade parcial
  (`src/modules/importacao/comandos.ts:22`, `src/db/schema.ts:383`).
- O fluxo grava `needs_review` e limpa o lease (`src/modules/importacao/comandos.ts:114-115`),
  mas nao existe transicao para `applied`/`rejected` nem rotina de limpeza.
- `resultadoJob` devolve `productId = jobId` quando `needs_review`
  (`src/modules/importacao/comandos.ts:68-71`), enquanto `import_jobs.product_id` e
  `offer_id` permanecem nulos.
- O `candidate` contem fatos/evidencias derivados da pagina externa
  (`src/db/schema.ts:369,375,395-396`); nao foi encontrado `delete`/purge de `importJobs`.

**Impacto**

1. O mesmo `(store_id, canonical_url)` fica bloqueado indefinidamente, impedindo reimportacao
   ou atualizacao legitima.
2. Texto extraido de pagina externa (potencialmente com dados pessoais) e URL ficam retidos sem
   prazo, contrariando a recomendacao de descarte do `candidate` (30 dias) do plano da fase.
3. O job nunca representa o estado real do rascunho (`product_id` nulo), prejudicando auditoria
   e futuras decisoes de revisao.

**Correcao recomendada**

1. Criar acao de revisao/trancamento que grave `product_id`/`offer_id` e transicione o job para
   `applied` ou `rejected` na mesma transacao, com auditoria.
2. Limpar `candidate` ao sair de `needs_review` e agendar purge de jobs terminais/candidatos
   antigos (ex.: 30 dias), respeitando prazo menor da fonte.
3. Liberar a unicidade apos estado terminal; manter idempotencia para jobs abertos.
4. Documentar o comportamento no painel para evitar rascunhos orfaos.

### F-04 - Filtro de parametros sensiveis incompleto (Baixo)

**Evidencia**

- `paramSensivel` usa limites `(?:^|[_-])` e `(?:$|[_-])`
  (`src/modules/importacao/url.ts:15`). Chaves como `accessToken`, `clientSecret`, `sessionId`,
  `passwordHash` e afins nao casam com esses limites.
- O filtro so analisa nomes de parametros em `url.search` (`src/modules/importacao/url.ts:31-38`);
  segredo no path ou valor de parametro nao e detectado.
- A URL canonica e persistida em `import_jobs.canonical_url` (`src/db/schema.ts:369`).

**Impacto**

Um segredo pode ser mantido no banco e enviado ao host permitido. Nao ha log explicito da URL,
e o destino ainda passa pela allowlist, por isso a severidade e baixa; o risco cresce com backup,
dump ou acesso ao banco.

**Correcao recomendada**

- Rejeitar parametros cujo nome normalizado contenha substrings sensiveis (`token`, `secret`,
  `password`, `passwd`, `senha`, `credential`, `authorization`, `signature`, `session`, `api_key`,
  `access_token`, `accessToken`, `clientSecret`, `id_token`, etc.), sem depender de separadores.
- Considerar remover a query inteira do armazenamento canonico quando nao for necessaria para a
  identidade do anuncio, mantendo apenas os parametros explicitamente permitidos pelo perfil.
- Rejeitar tambem segmentos de path que parecam tokens/credenciais.

### F-05 - Auditoria de importacao parcial (Baixo)

**Evidencia**

- `auditar` grava apenas `entityType`, `entityId`, `action` e `reason`
  (`src/modules/importacao/comandos.ts:26-27`).
- O sucesso registra apenas `"RASCUNHO_V1"` (`src/modules/importacao/comandos.ts:134`); a falha
  registra o codigo (`src/modules/importacao/comandos.ts:144`).
- A falha de validacao inicial usa um token aleatorio, nao o ID do job
  (`src/modules/importacao/comandos.ts:83`).
- Nao ha evento de sucesso `ia:extrair`; ha apenas `ia:rejeitada`
  (`src/modules/importacao/comandos.ts:133`).

**Impacto**

A trilha permite saber que houve importacao/falha, mas nao correlaciona facilmente com host,
modelo/versao do provedor, versao do schema do candidato ou resultado da IA. Isso reduz resposta
a incidente e deteccao de abuso. Nao ha vazamento de conteudo, prompt ou token.

**Correcao recomendada**

- Incluir no `reason` (ou em campos/metadata seguros) o host de origem (sem query), modelo e
  versao do schema, alem de `ia:extrair:sucesso`/`ia:extrair:falha`.
- Usar o `jobId` real na auditoria de falha inicial quando o job existir; para falha antes do job,
  usar um ID de correlacao documentado.
- Nunca gravar HTML, prompt, resposta integral, token ou dado pessoal.

### F-06 - Falhas de coleta do worker sem telemetria (Baixo)

**Evidencia**

- O worker captura erro por oferta e apenas incrementa `totais.falha`
  (`src/modules/precos/coleta.ts:122-123`).
- O script registra somente o resultado agregado da rodada, sem codigo da falha ou loja
  (`scripts/coletar-precos.ts:19-25`).
- As tentativas de SSRF/redirect/MIME falham dentro de `coletarHtml`
  (`src/modules/importacao/coleta.ts:62-91`) e chegam ao contador sem detalhe.

**Impacto**

Falhas repetidas de rede, allowlist ou redirect nao sao visiveis para operacao e nao geram
auditoria. O risco e baixo porque as URLs do worker sao configuradas no servidor, mas a deteccao
de erro de configuracao e de tentativa de exploracao fica limitada.

**Correcao recomendada**

- Emitir telemetria estruturada por falha: `evento`, `codigo`, `loja`/`fonteRef` e horario,
  **sem URL completa, prompt, HTML ou token**.
- Agregar contadores e alertar quando a taxa de falha de uma loja passar de um limiar.
- Opcionalmente auditar tentativas de SSRF bloqueadas com codigo estavel.

### F-07 - CSP com residuos de `unsafe-inline` e `img-src` amplo (Baixo)

**Evidencia**

- `script-src` inclui `'unsafe-inline'` em producao e `'unsafe-eval'` em desenvolvimento
  (`next.config.ts:7`).
- `img-src` permite `'self' data: https:` (`next.config.ts:9`), o que autoriza qualquer imagem
  HTTPS definida por admin.
- O unico `dangerouslySetInnerHTML` e o script estatico de tema (`src/app/layout.tsx:35-38`),
  sem dado externo.

**Impacto**

O controle atende ao requisito da fase (`img-src https:`) e nao ha HTML externo renderizado.
O residual e que, se surgir uma falha de XSS em algum campo futuro, `unsafe-inline` reduz a
protecao da CSP; `img-src https:` permite carregamento de imagem de terceiros e rastreamento
se um admin cadastrar URL externa.

**Correcao recomendada**

- Migrar o script inline de tema para nonce/hash e remover `'unsafe-inline'` quando viavel.
- Restringir imagens a hosts de lojas ativas ou proxiar/otimizar com allowlist; manter
  `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'` e `form-action 'self'`.
- Manter a regra de nunca renderizar HTML de loja/IA com `dangerouslySetInnerHTML`.

### F-08 - `postcss` 8.4.31 via Next (Medio - dependencia)

**Evidencia**

- `next` 15.5.29 (`package.json:35`) resolve `postcss` 8.4.31.
- `pnpm audit --prod` reportou advisories high de path traversal/leitura de arquivo em PostCSS
  (GHSA-r28c-9q8g-f849 e GHSA-6g55-p6wh-862q) e advisories moderados relacionados.

**Exposicao atual**

O app nao processa CSS enviado por usuario; a importacao nao alimenta PostCSS. O uso e de build
com CSS proprio/confiavel. Portanto nao foi demonstrado caminho remoto de exploracao pela
importacao, mas a dependencia deve ser corrigida por higiene e para nao deixar divida de seguranca.

**Correcao recomendada**

- Atualizar Next/postcss para versao corrigida compativel ou aplicar override de `postcss`
  >= 8.5.23, validando `pnpm build`, typecheck e testes.
- Repetir `pnpm audit --prod` e manter a verificacao no CI.

### F-09 - `esbuild` 0.18.20 via `drizzle-kit` (Baixo - dependencia)

**Evidencia**

- `better-auth` 1.7.29 (`package.json:30`) resolve `drizzle-kit` e, por ele,
  `@esbuild-kit/core-utils > esbuild` 0.18.20.
- `pnpm audit --prod` reporta GHSA-67mh-4wv8-2f99 (CORS amplo no servidor de desenvolvimento
  do esbuild).

**Exposicao atual**

O advisory afeta o servidor de desenvolvimento do esbuild, nao o runtime do app nem o worker
(`tsx` usa esbuild 0.28.2). Ainda assim, ferramentas de desenvolvimento/migracao devem ser
atualizadas.

**Correcao recomendada**

- Atualizar `drizzle-kit`/cadeia ou usar override para esbuild >= 0.25.0; repetir audit.
- Nao executar o CLI de desenvolvimento em ambiente exposto.

## Controles verificados sem achado material

### SSRF, allowlist, DNS, redirects e limites

- Allowlist exata de host e interseccao com perfil de coleta
  (`src/modules/importacao/url.ts:17-42`), com HTTPS obrigatorio, sem credenciais, sem porta,
  sem IP literal, sem host local e sem encurtador generico.
- Resolucao A/AAAA com rejeicao de **todos** os IPs nao publicos e fixacao do IP no lookup da
  conexao (`src/modules/importacao/coleta.ts:16-55`). Cobre IPv4 privado, CGNAT, loopback,
  link-local, metadata, multicast/reservado, IPv6 ULA/link-local/loopback e IPv4 mapeado.
- Redirects manuais, no maximo 3, com nova resolucao e nova validacao por salto
  (`src/modules/importacao/coleta.ts:62-75`, `src/modules/importacao/url.ts:44-49`).
- Timeout total de 8s, connect timeout de 5s, `Content-Type` restrito, `accept-encoding: identity`,
  corpo maximo de 2 MiB e limite de header (`src/modules/importacao/coleta.ts:10,57-86`).
- Testes cobrem hosts fora da allowlist, IPs privados, IPv4 mapeado, rebinding simulado,
  redirects, MIME e tamanho (`tests/importacao.coleta.test.ts`).

Nao foi encontrado bypass de SSRF no fluxo atual. A superficie de egresso e composta por
`coletarHtml` (protegido), endpoint fixo de IA (configuracao do servidor) e Discord (host fixo).

### Prompt injection e anti-alucinacao

- Conteudo externo delimitado como "DADOS NAO CONFIAVEIS", com instrucao explicita para ignorar
  comandos, sem ferramentas, navegacao ou acesso a banco (`src/modules/ia/cliente.ts:9-17,40-47`).
- Saida obrigatoriamente em JSON estrito, validada por Zod estrito, com limites de campos e
  enums (`src/modules/ia/contratos.ts:11-27`, `src/modules/importacao/contratos.ts:12-35`).
- Evidencias sao IDs do extrator; propostas sem evidencia sao descartadas e titulo/specs sao
  conferidos contra o texto extraido (`src/modules/ia/contratos.ts:38-55`).
- A projecao para o produto so aceita texto literalmente verificavel; prosa parafraseada fica no
  candidato privado, e a publicacao exige revisao humana (`src/modules/importacao/projecao.ts:6-31`,
  `src/modules/catalogo/comandos.ts:32-35`).
- O modelo nao define preco, moeda, disponibilidade, URL, vendedor, cupom, licenca ou estado de
  publicacao; esses campos vem do extrator ou da configuracao do servidor.
- Testes cobrem campo extra (`publicar`), HTML/URL no titulo, evidencia inexistente, JSON
  invalido e ausencia de ferramentas (`tests/ia.cliente.test.ts`).

**Residual:** o texto da pagina continua sendo hostil e pode conter frase maliciosa que o modelo
repita como sugestao; a defesa final e a evidencia literal + revisao humana. O fallback de
`editorialSummary` para `fatos.descricao` tambem pode levar texto de marketing da loja ao rascunho.
Nao e vulnerabilidade direta, mas reforca que publicacao deve ser sempre humana e que o revisor
deve tratar o rascunho como conteudo externo. Nao foi encontrado auto-publicacao.

### Segredos e logs

- Chaves de IA e perfis ficam em variaveis de servidor (`src/modules/ia/config.ts:9-15`,
  `src/modules/importacao/perfis.ts:27-33`), fora de `NEXT_PUBLIC_*`.
- `.env*` e ignorado; apenas `.env.example` com nomes/valores inofensivos esta versionado
  (`.gitignore:8`, `.env.example`).
- Erros de transporte e de provedor sao convertidos em codigos genericos
  (`src/modules/ia/cliente.ts:49-57`, `src/modules/importacao/coleta.ts:88-91`).
- Nao ha log de payload, prompt, token, DSN ou `Authorization` nos modulos revisados. O worker
  registra somente codigo/evento e o OAuth nao registra payload (`src/modules/identidade/auth.ts:82`).
- Varredura local nao encontrou chave, token, chave privada ou webhook versionado.

**Residual:** segredo em URL de importacao (F-04) pode persistir no banco; corrigir o filtro e
evitar armazenar query desnecessaria.

### Validacao de origem nas Server Actions

- `importarPorUrl` valida `Origin` canonico e, quando presente, `Sec-Fetch-Site: same-origin`
  antes de autenticar/coletar (`src/modules/importacao/actions.ts:13-15`).
- Acoes de alertas validam origem e sessao, inclusive a listagem, e aplicam rate limit por membro
  (`src/modules/membros/actions.ts:20-55`).
- `validarOrigemMutacao` compara a origem exata configurada
  (`src/modules/identidade/index.ts:79-82`).
- Autorizacao e sessao sao resolvidas no servidor; o cliente nao envia `authorId`, papel,
  `storeId` de confianca nem resultado de IA como autoridade.
- Nao ha mutacao por GET nos fluxos novos; a busca e somente leitura.

Nao foi encontrado bypass de origem/CSRF nos fluxos revisados.

### Worker, lock e idempotencia de precos

- O worker usa `pg_try_advisory_lock` em conexao dedicada e libera a sessao no `finally`
  (`src/modules/precos/coleta.ts:101-104,136-143`), evitando rodadas sobrepostas.
- A coleta por oferta revalida politica, produto, loja, variante e identidade no commit
  (`src/modules/precos/coleta.ts:30-82`).
- `source_record_id` e derivado de oferta/fonte/janela e protegido por unicidade; replay igual e
  sucesso e conteudo divergente e conflito (`src/modules/precos/coleta.ts:44-48`,
  `src/modules/precos/comandos.ts` e schema).
- Falha de coleta nao cria ponto, nao dispara alerta e nao finge checagem bem-sucedida
  (`src/modules/precos/coleta.ts:84-98`).
- Compose inicia o worker sem porta exposta, sem `IA_API_KEY` e com `init: true`
  (`compose.yaml:78-92`).

**Ressalva:** a idempotencia de importacao cobre apenas jobs abertos; o ciclo de vida e a
retencao estao no achado F-03.

### Alertas de membros

- Criacao/edicao/cancelamento/leitura exigem membro, origem e limitacao; consultas filtram pelo
  usuario (`src/modules/membros/actions.ts:20-55`).
- Alteracao usa `where` com ID do alerta **e** ID do usuario; nao ha IDOR evidente
  (`src/modules/membros/alertas.ts:47-59`).
- Disparo e condicionado a observacao nova, `in_stock`, condicao a vista, preco alvo, criacao
  anterior a observacao, e ocorre na mesma transacao da observacao
  (`src/modules/precos/coleta.ts:68-78`, `src/modules/membros/alertas.ts:62-66`).
- A projecao privada esconde preco/link quando produto/oferta/loja/fonte deixam de ser publicos
  ou autorizados (`src/modules/membros/alertas.ts:76-92`), e a rota de saida revalida destino e
  loja no clique (`src/app/api/ofertas/[id]/saida/route.ts:22-35`).

Nao foi encontrado vazamento entre usuarios ou exposicao de alerta alheio.

## Verificacao executada

| Comando | Resultado |
|---|---|
| `pnpm typecheck` | Passou sem erros |
| `pnpm lint` | Passou; 1 warning preexistente de `<img>` em `src/components/cabecalho-publico.tsx:32` |
| `pnpm test` | 65 testes passaram; 10 marcados como skip (integracao dependente de banco/provedor) |
| `pnpm audit --prod` | 2 high (PostCSS), 3 moderate (PostCSS/esbuild); ver F-08/F-09 |
| Varredura de segredos | Sem chave/token/chave privada/webhook versionado encontrado |

Observacao de ambiente: `pnpm` alertou que o Node local e v26.13.1, enquanto o projeto exige
`>=22 <25`. Nao altera os achados de seguranca, mas o pipeline deve rodar na versao suportada.
Os testes de integracao nao foram executados por falta de `IMPORTACAO_TEST_DATABASE_URL`; para o
fechamento da fase, rodar tambem com PostgreSQL descartavel.

## Checklist de aceite da fase

| Item | Status | Observacao |
|---|---|---|
| Allowlist exata por loja, HTTPS, sem credenciais/porta/IP literal | OK | `url.ts:17-42` |
| Bloqueio de IP privado/link-local/metadata e IPv4 mapeado | OK | `coleta.ts:16-25`; testes |
| Anti-DNS rebinding com fixacao no lookup | OK | `coleta.ts:45-55` |
| Redirects manuais, maximo 3, revalidados por salto | OK | `coleta.ts:62-75` |
| Timeout, limite de corpo, MIME e compressao | OK | `coleta.ts:10,57-86` |
| Conteudo externo como dado; sem ferramentas/acoes | OK | `ia/cliente.ts:9-17` |
| Saida Zod estrita e verificacao de evidencias | OK | `ia/contratos.ts:11-56` |
| Rascunho sujeito a revisao; sem auto-publicacao | OK | `catalogo/comandos.ts:32-35` |
| Segredos apenas no servidor; logs sem payload/token | OK | config/env e erros genericos |
| Rate limit de importacao | Parcial | 5/min por conta; falta global/diario (F-02) |
| Rate limit de busca | Parcial | 60/min, mas chave global por padrao (F-01) |
| Validacao de origem nas Server Actions | OK | importacao e alertas |
| CSP `img-src https:` e sem HTML externo | Parcial | atende; residuos em F-07 |
| Auditoria em `moderation_events` | Parcial | falta host/modelo/ia sucesso (F-05) |
| Worker com lock e idempotencia | OK | advisory lock e unicidade |
| Ciclo de vida/retencao de `import_jobs` | Pendente | F-03 |
| Alertas com autorizacao e privacidade | OK | acoes e projecao privada |
| Dependencias sem advisories high | Pendente | F-08/F-09 |

## Correcoes recomendadas por prioridade

1. **Antes de expor busca/importacao em producao:** corrigir F-01 (limite por IP confiavel e
   teto global) e F-02 (orcamento/disjuntor de IA).
2. **Antes do piloto de importacao:** corrigir F-03 (ciclo de vida/retencao) e F-04 (segredos em
   URL), alem de complementar F-05/F-06 para operacao.
3. **Higiene obrigatoria do pipeline:** F-08/F-09, com upgrade/override e `pnpm audit` no CI.
4. **Endurecimento continuo:** F-07 (nonce/hash e allowlist de imagem) e teste de integracao com
   PostgreSQL descartavel.

Encaminhamento sugerido ao Orquestrador (**king**): backend para F-01/F-02/F-03/F-04/F-05/F-06;
frontend/infra para F-07; ambos para F-08/F-09. Manter este relatorio como criterio de aceite da
Fase 5.

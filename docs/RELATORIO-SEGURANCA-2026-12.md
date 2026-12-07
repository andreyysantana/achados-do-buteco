# Relatório de Pentest Defensivo — Achados do Buteco (2026-12)

- **Data:** 2026-12-07
- **Alvo:** aplicação local em `http://localhost:4173` (Docker: app + worker + db), código-fonte em `C:/Users/Gabriel/achados-do-buteco`.
- **Stack:** Next.js 15.5.29 (App Router), better-auth (Discord), PostgreSQL 16, Drizzle ORM.
- **Escopo executado:** (1) headers; (2) `/api/ofertas/{id}/saida`; (3) autorização/rate-limit; (4) SSRF/redirect no lookup ML e importação; (5) injeção/validação; (6) exposição de dados; (7) rate limits e Origin; (8) `pnpm audit --prod`.
- **Método:** requisições HTTP `GET`/`POST`/`PUT`/`OPTIONS` com limites baixos, inspeção de HTML/RSC, leitura de código. Nenhum dado foi alterado e nenhum código foi modificado. O build servido em `4173` é anterior ao `/montagem`; o `/montagem` e o fix de `404` uniforme foram validados no build atual via servidor local porta `3100` (mesmo `.env`/DB). O repositório está no commit `d39b6b7` (git tree limpo no início dos testes).

## Veredito

**APROVADO COM RESSALVAS.** Nenhuma falha crítica; nenhum vazamento de segredo, token ou DSN; nenhum XSS/SQLi refletido; SSRF e redirect protegidos; saída de ofertas uniformizada em 404. Há **1 achado médio** (limites por cliente inoperantes sem proxy confiável, permitindo lockout/abuso global), **2 baixos** (anti-framing ausente em páginas públicas; advisories de dependências) e **3 informativos** (hardening).

## Achados por severidade

### MÉDIA

#### M-01 — Rate limit por cliente inoperante sem proxy confiável (chave global "compartilhada")
- **Arquivos:** `src/modules/seguranca/rate-limit.ts:48-49` (fallback `"compartilhada"`), `:52-60` (busca exige proxy para limitar por IP), `:63-78` (limites); `compose.yaml` (`RATE_LIMIT_TRUST_PROXY=false`, `BUSCA_EXIGIR_PROXY=false` por padrão).
- **Descrição:** sem `RATE_LIMIT_TRUST_PROXY=true` e sem IP do peer, `chaveRequisicao()` retorna `"compartilhada"` para todos os clientes. Assim, o limite de login (10/min) e de saída (60/min) vira **um bucket único por processo**: qualquer cliente consegue esgotá-lo e bloquear todos. Na busca, com `BUSCA_EXIGIR_PROXY=false`, `limitar.busca(ip)` é pulado e sobra apenas o teto global de 600/min por instalação.
- **Evidência:**
  - 12 POSTs sequenciais em `/api/auth/sign-in/social` (Origin correto): `400,400,400,400,400,400,400,400,400,400,429,429` (limite de 10 aplicado — porém global).
  - 62 GETs consecutivos em `/api/busca?q=ssd`: **62×200**, sem 429 (limite por IP de 60/min não é aplicado); `X-Forwarded-For: 1.2.3.4` ignorado (não confiável) → 200.
- **Correção recomendada:** definir `RATE_LIMIT_TRUST_PROXY=true` e garantir que o ingress sobrescreva `X-Forwarded-For` com o IP real; em produção pública, `BUSCA_EXIGIR_PROXY=true`. Alternativa: store de rate limit compartilhado (Redis) com chave por IP/usuário. Não implementado (fora do escopo).

### BAIXA

#### B-01 — Páginas públicas sem proteção anti-framing
- **Arquivo:** `next.config.ts:28-43` — `frame-ancestors 'none'` + `X-Frame-Options: DENY` só são aplicados em `/admin/:path*` e `/minha-area/:path*`; o bloco global (`/:path*`) traz `frame-src 'none'` (filhos), mas **não** `frame-ancestors`.
- **Evidência:** `/`, `/produtos`, `/entrar` não retornam `X-Frame-Options` nem `frame-ancestors`; `/admin` e `/minha-area` retornam ambos.
- **Risco:** clickjacking/UI redressing em páginas públicas (ex.: induzir clique em "Ver oferta" de afiliado ou no fluxo de login).
- **Correção:** adicionar `frame-ancestors 'none'` ao CSP global (e/ou `X-Frame-Options: DENY` em `/:path*`), preservando eventuais embeds futuros via allowlist explícita. Não implementado.

#### B-02 — Dependências de produção com advisories (2 high, 3 moderate)
- **Arquivos:** `package.json` / `pnpm-lock.yaml` (grafo `next > postcss` e `better-auth > drizzle-kit > @esbuild-kit/* > esbuild`).
- **`pnpm audit --prod`:** `5 vulnerabilities (2 high, 3 moderate)`:
  - `high` postcss — Path Traversal em auto-load de source map / leitura arbitrária de `.map` (`GHSA-r28c-9q8g-f849`, correção `>=8.5.18`).
  - `high` postcss — leitura arbitrária de arquivo via `sourceMappingURL` (`GHSA-...`; correção `>=8.5.23`).
  - `moderate` postcss — XSS em `</style>` na stringify (`>=8.5.10`) e fix incompleto de source map (`>=8.5.23`).
  - `moderate` esbuild `0.18.20` — dev server exposto (`<=0.24.2`; correção `>=0.25.0`).
- **Versões instaladas:** `postcss@8.4.31` (vulnerável, via Next) e `postcss@8.5.34`; `esbuild@0.18.20` (cadeia de tooling) e `esbuild@0.25.12/0.28.2`.
- **Contexto:** são dependências de **build/tooling** (postcss processa CSS no build; esbuild é dev server), não expostas diretamente no runtime. Risco prático baixo, mas o advisory é *high*.
- **Correção:** `pnpm.overrides` para `postcss >=8.5.23` e `esbuild >=0.25.0`; atualizar Next quando houver release que repine o postcss. Não implementado.

### INFORMATIVO

#### I-01 — `/admin` e `/minha-area` respondem 200 com tela de login em vez de 401/403/redirect
- **Arquivos:** `src/app/admin/layout.tsx:19-24`, `src/app/admin/page.tsx:29-40`.
- **Evidência:** sem sessão, `/admin`, `/admin/ofertas`, `/admin/revisao`, `/admin/produtos`, `/admin/importar` → **200** com "Entre"/EstadoAcesso; **nenhum** dado sensível (sem contagens, ofertas, ids ou tokens). As ações de dados lançam `LOGIN_NECESSARIO` via `requererAcesso`.
- **Observação:** não há vazamento; é decisão de UX. Endurecimento: retornar 401/redirect no edge/middleware para rotas `/admin/*`.

#### I-02 — CSP usa `'unsafe-inline'` para script/style
- **Arquivo:** `next.config.ts:5-16`.
- **Descrição:** necessário para o bootstrap de tema e scripts inline do App Router; enfraquece mitigação de XSS. Não foi encontrado XSS; os payloads foram escapados.
- **Endurecimento:** adotar nonce/hash para scripts inline quando viável.

#### I-03 — Redirects OAuth usam a origem interna da requisição
- **Arquivos:** `src/app/admin/mercadolivre/conectar/route.ts:24`, `src/app/api/mercadolivre/callback/route.ts:10-11,23,42,46`.
- **Evidência:** `GET /admin/mercadolivre/conectar` → `303 location: http://0.0.0.0:4173/entrar?retorno=/admin` (host interno, não `APP_URL`).
- **Risco:** não é open redirect (caminho fixo `/entrar`/`/admin`); é incorreção de host atrás de proxy. **Correção:** montar a URL a partir de `APP_URL`/origem confiável.

## Evidências por item de escopo

### (1) Headers de segurança
| Rota | X-Content-Type-Options | Referrer-Policy | Permissions-Policy | CSP | HSTS | X-Frame-Options / frame-ancestors |
|---|---|---|---|---|---|---|
| `/` | nosniff | strict-origin-when-cross-origin | presente | presente (sem `frame-ancestors`) | max-age=31536000 | **ausente** |
| `/admin` | nosniff | presente | presente | presente + `frame-ancestors 'none'` | presente | DENY |
| `/minha-area` | nosniff | presente | presente | presente + `frame-ancestors 'none'` | presente | DENY |

`X-Powered-By` ausente (`poweredByHeader:false`). HSTS presente porque `NODE_ENV=production` no container.

### (2) `/api/ofertas/{id}/saida`
- Oferta ativa: `302` com `Location: https://example.com/...` e `Cache-Control: no-store`.
- Oferta `ended`: `404 NAO_ENCONTRADO` (uniforme com inexistente). **Fix no commit `d39b6b7`**: `src/app/api/ofertas/[id]/saida/route.ts:24-28` retorna `NAO_ENCONTRADO` para inexistente, não visível, inativa ou sem link válido.
- UUID inexistente: `404`; UUID inválido: `400 ENTRADA_INVALIDA`.
- Query string (`?next=https://evil.example`): `400` — URL de saída não aceita parâmetros (`route.ts:21`).
- CRLF no id (`%0d%0a...`): `400` (schema UUID rejeita).
- Métodos: `GET/HEAD/OPTIONS` permitidos (`OPTIONS: Allow GET, HEAD, OPTIONS`); `POST`/`PUT` → `405`.
- Host: `podeComprar`/`destinoPermitido` exigem HTTPS, sem porta, sem userinfo, host **exato** em `allowedHosts` e bloqueiam encurtadores genéricos (`src/modules/ofertas/regras.ts:21-25,54-58`; `urlHttps` valida esquema/credenciais). Não foi possível forçar host malicioso sem alterar dados; validação também é reaplicada no redirect final.

### (3) Autorização e rate limit
- `/api/mercadolivre/lookup` sem Origin → `403 SEM_PERMISSAO`; Origin errada → `403`; Origin correta sem sessão → `401 LOGIN_NECESSARIO` (`route.ts:12-14`).
- `/admin/mercadolivre/conectar` sem sessão → `303` para `/entrar?retorno=/admin`.
- `/admin/mercadolivre/desconectar` POST sem Origin → `403`; com Origin e sem sessão → `401`.
- `/api/busca` respeita teto global e `no-store`; por-IP depende de proxy (ver M-01).
- Login: `429` a partir da 11ª tentativa em 60s (`src/app/api/auth/[...all]/route.ts:17-20`; `limitar.entrar` = 10/min).
- `/api/auth/*` fora da allowlist → `404`; POST sem Origin → `403` (`route.ts:13-17`).

### (4) SSRF / redirect (lookup ML e importação)
- Lookup exige **Origin válido + moderador** antes de qualquer rede (`lookup/route.ts:12-14`).
- `urlMlValida` só aceita HTTPS, host no domínio ML, sem porta/userinfo (`src/modules/mercadolivre/hosts.ts:26-36`); URL externa é descartada antes do fetch.
- Coleta SSRF-safe: DNS resolvido e fixado no dispatcher, rejeição de IP não público (loopback/privado/metadata), redirect revalidado a cada salto (máx. 3), sem repassar headers do usuário, corpo ≤ 2 MB, timeout 8 s (`src/modules/importacao/coleta.ts:16-91`; `url.ts:17-42`).
- Erros retornam apenas código de contrato (`INDISPONIVEL`/`REGRA_INVALIDA`/`ENTRADA_INVALIDA`), sem stack/detalhe do provedor.

### (5) Injeção / validação
- `/api/busca`:
  - `<script>alert(1)</script>` → `200` com resultado vazio, **sem reflexão**;
  - `' OR 1=1--`, `UNION SELECT ...` → `200` vazio;
  - `abc%00def` → `400 ENTRADA_INVALIDA`;
  - `q` com 1000 chars → `400`; `POST` → `405`.
- `/produtos`: XSS/SQLi/traversal/`%00` → todos `200`, sem erro; HTML reflete payload **escapado** (`&lt;script&gt;` no atributo/texto e `\u003cscript\u003e` no JSON RSC) — `raw <script>alert` = 0, `onerror` = 0.
- `/montagem`: mesmos payloads → `200`; UUID inválido é descartado sem erro; HTML sem `<script>alert` bruto.
- `pagina=-1` e `categoria=<script>` → `200` (tratados como estado vazio/validação de UI), sem efeito.

### (6) Exposição de dados no HTML
- `/`, `/admin`, `/minha-area`, `/produtos`, `/montagem`: **0** ocorrências de `DATABASE_URL`, `postgres://`, `BETTER_AUTH_SECRET`, `client_secret`, `DISCORD_CLIENT_SECRET`, `ML_CLIENT_SECRET`, `access_token`, `Bearer`, `password`.
- `/admin/*` sem sessão: **0** contagens/ofertas/ids; apenas CTA de login.
- Ofertas inelegíveis: `/produtos` não expõe a oferta `ended` (id/URL = 0). No `/montagem` (build atual), as 8 ofertas referenciadas em `melhorOferta` foram conferidas no banco: **8/8 `active`**, loja `demo-montagem` com `allowedHosts` = `example.com`.
- `/api/saude` → apenas `{"status":"ok"}` (sem versão/DSN).

### (7) Rate limits e Origin em POST
- Login: `429` na 11ª tentativa (10/min). Origem: POST em `/api/auth/*` sem/errada Origin → `403`.
- Busca: teto global ativo (`no-store`); limite por IP não aplicado no deployment atual (ver M-01).
- Saída: `limitar.saidaOferta` = 60/min por chave (global no deployment atual).
- Servidor actions de membros/importação aplicam `validarOrigemMutacao()` antes da lógica (`src/modules/membros/actions.ts`, `src/modules/moderacao/actions.ts`, `src/modules/importacao/actions.ts`).

### (8) `pnpm audit --prod`
- Resultado: **5 vulnerabilidades — 3 moderate, 2 high, 0 critical** (detalhe em B-02).
- Cadeia principal: `next > postcss` e `better-auth > drizzle-kit > @esbuild-kit/* > esbuild`.

## Recomendações priorizadas

1. **M-01 (Média):** configurar proxy confiável (`RATE_LIMIT_TRUST_PROXY=true` + IP atestado pelo ingress) e/ou store compartilhado de rate limit; ativar `BUSCA_EXIGIR_PROXY=true` em produção pública.
2. **B-01 (Baixa):** adicionar `frame-ancestors 'none'` ao CSP global ou `X-Frame-Options: DENY` em `/:path*`.
3. **B-02 (Baixa):** `pnpm.overrides` para `postcss >=8.5.23` e `esbuild >=0.25.0`; atualizar Next quando repinar o postcss.
4. **I-01:** considerar 401/redirect no middleware para `/admin/*` (defesa em profundidade).
5. **I-02/I-03:** CSP com nonce; redirects OAuth usando `APP_URL` confiável.

## Observações de ambiente

- O container em `4173` está com build anterior ao `/montagem` (`GET /montagem` → 404). As verificações de `/montagem` e do fix de `404` uniforme foram feitas no build atual (servidor local `3100`, mesmo `.env`/DB). Recomenda-se **rebuild/redeploy** do container `app` para alinhar com o commit `d39b6b7`.
- O container `4173` já apresentou `404` uniforme para oferta inativa; o `/montagem` atualizado validado na `3100` usa o mesmo código de saída.
- Nenhuma alteração de código ou dados foi realizada; apenas leitura e requisições de teste.

## Comandos de reprodutibilidade (amostra)

```bash
# Headers
curl -sD - -o /dev/null http://localhost:4173/
curl -sD - -o /dev/null http://localhost:4173/admin
curl -sD - -o /dev/null http://localhost:4173/minha-area

# Saída de oferta
curl -s -D - -o /dev/null http://localhost:4173/api/ofertas/<id-ativo>/saida
curl -s -w '%{http_code}\n' http://localhost:4173/api/ofertas/<id-ended>/saida        # 404
curl -s -w '%{http_code}\n' 'http://localhost:4173/api/ofertas/<id-ativo>/saida?next=https://evil.example'  # 400
curl -s -D - -o /dev/null -X POST http://localhost:4173/api/ofertas/<id-ativo>/saida  # 405

# Autorização
curl -s -w '%{http_code}\n' -X POST http://localhost:4173/api/mercadolivre/lookup -H 'Origin: https://evil.example' -H 'Content-Type: application/json' -d '{"url":"https://produto.mercadolivre.com.br/MLB-1-x"}'
curl -s -w '%{http_code}\n' -X POST http://localhost:4173/api/mercadolivre/lookup -H 'Origin: http://localhost:4173' -H 'Content-Type: application/json' -d '{"url":"https://produto.mercadolivre.com.br/MLB-1-x"}'

# Injeção
curl -s 'http://localhost:4173/api/busca?q=%3Cscript%3Ealert(1)%3C/script%3E'
curl -s 'http://localhost:4173/api/busca?q=%27%20OR%201%3D1--'

# Dependências
pnpm audit --prod
```

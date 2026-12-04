# Achados do Buteco

Catalogo publico de recomendacoes de compra do Buteco dos Devs. Esta fase entrega a
fundacao reproduzivel: aplicacao Next.js (App Router, React, TypeScript), PostgreSQL
com Drizzle, migracoes versionadas, dados de demonstracao, Compose, verificacao de
saude e integracao continua.

Os contratos e as decisões de arquitetura estão em `docs/`.

## Requisitos

- Node.js 22 (LTS) - veja `.nvmrc`
- pnpm 10.15.1 (`corepack enable` ou `npm install -g pnpm@10.15.1`)
- Docker e Docker Compose (caminho padrao local)

## Clonar e configurar

```bash
git clone <url-do-repositorio> achados-do-buteco
cd achados-do-buteco
cp .env.example .env
```

Preencha `POSTGRES_PASSWORD` no `.env` antes de usar Compose. Gere uma senha
exclusiva, aleatória e segura para a URL (por exemplo, `openssl rand -hex 32`).
O Compose usa essa senha também no `DATABASE_URL` interno. Nunca versione o `.env`.

## Subir com Docker Compose

```bash
docker compose up --build
```

O Compose:

1. inicia o PostgreSQL com healthcheck, volume próprio e **sem publicar porta** (acesso só pela rede interna);
2. espera o banco ficar saudável;
3. executa `pnpm db:migrate` no serviço de execução única `migrate`;
4. inicia o servidor Next standalone sem privilégios de root, publicado apenas em loopback (`127.0.0.1:${APP_PORT:-4173}`).

O app repassa as variáveis `DISCORD_*` (incluindo `DISCORD_MANAGER_ROLE_IDS` e
`DISCORD_ADMIN_ROLE_IDS`) e `DEMO_SEED_ENABLED`. Sem credenciais do Discord o login
fica desabilitado e o catálogo segue público. No Compose, a origem é fixada em
`http://localhost:${APP_PORT:-4173}` (independente do `APP_URL` do `.env` de dev);
registre o callback dessa origem no Discord. Para um domínio público, use um
override de Compose que ajuste `APP_URL`/`BETTER_AUTH_URL`.

Para acessar o PostgreSQL com ferramentas **no mesmo host**, acrescente o override
de loopback: `docker compose -f compose.yaml -f compose.host-db.yaml up --build`.
Ele publica apenas `127.0.0.1:${POSTGRES_PORT}` (padrão `55432`). Configure o
`DATABASE_URL` do host com esse endereço e a senha gerada. Se já existir um volume
com uma senha anterior, altere a senha da role pelo PostgreSQL (por exemplo,
com `\password` no `psql`) antes de recriar o stack; mudar apenas o `.env` não
atualiza a senha gravada no volume. Recrie o serviço `db` para retirar a publicação
antiga da porta.

Depois de a aplicação subir, carregue os dados fictícios (inclui as imagens de
demonstração dos produtos) usando o PostgreSQL do Compose:

```bash
docker compose run --rm -e NODE_ENV=development -e DEMO_SEED_ENABLED=true migrate pnpm db:seed
```

A carga é idempotente: rodar `pnpm db:seed` novamente não duplica registros, preserva
imagens já cadastradas e imprime as contagens por tabela.

Verificação de saúde: <http://localhost:${APP_PORT:-4173}/api/saude> (responde 200
quando a aplicação e o banco estão de pé).

### Instalação limpa e porta alternativa

Para validar sem tocar no ambiente/volume existente, use um nome de projeto
(volume próprio) e uma porta alternativa:

```bash
# POSTGRES_PASSWORD=<senha-aleatoria> e APP_PORT no ambiente (ou em um .env de teste)
APP_PORT=44173 docker compose -p achados-teste up --build
```

O `-p achados-teste` cria o volume `achados-teste_db-data`, isolado do volume
original, e `APP_PORT` muda a porta publicada em loopback. Para remover somente
esse ambiente de teste: `docker compose -p achados-teste down -v` (apaga o volume
do projeto de teste, nunca o original).

## Rodar sem Docker

Com um PostgreSQL local e `DATABASE_URL` apontando para ele:

```bash
pnpm install --frozen-lockfile
pnpm db:migrate
DEMO_SEED_ENABLED=true pnpm db:seed
pnpm dev
```

A aplicação sobe em <http://localhost:3000> (`pnpm dev`/`pnpm start`; defina `PORT`
para outra porta). Ajuste `APP_URL`/`BETTER_AUTH_URL` para essa origem local
(`http://localhost:3000`) e registre `<BETTER_AUTH_URL>/api/auth/callback/discord`
no Discord. O build também exige `DATABASE_URL`. No container, a execução usa
`node server.js` a partir do pacote standalone na porta `4173`.

## Migracoes e seed

```bash
pnpm db:generate   # gera nova migracao a partir de src/db/schema.ts
pnpm db:migrate    # aplica as migracoes de drizzle/
DEMO_SEED_ENABLED=true pnpm db:seed  # somente em banco local, fora de produção
```

Todo o modelo de dados do documento de estrutura esta em `src/db/schema.ts`
(categorias, produtos, variantes, lojas, ofertas, observacoes de preco, guias,
relacoes guia-produto, favoritos, sugestoes, avisos, eventos de moderacao, contagem
de cliques) alem das tabelas do Better Auth.

## Coleta de preços

O Compose inicia `worker` após `migrate`, sem porta publicada. Ele coleta na inicialização e espera `PRECOS_INTERVALO_MINUTOS` (padrão `720`) após cada rodada; `PRECOS_CONCORRENCIA` (padrão `2`) limita o total, com uma coleta por loja por vez. Para operar: `docker compose up -d --build worker`, `docker compose logs -f worker`, `docker compose stop worker`. Uma rodada avulsa usa `pnpm precos:coletar` com `DATABASE_URL` apontando para o banco migrado.

Habilite só fontes autorizadas a coletar, armazenar e exibir. Em `stores.price_policy.fontes`, acrescente à fonte de referência, por exemplo, `"coleta":{"hosts":["loja.example"],"urlTemplate":"https://loja.example/p/{listing_id}"}`. O host também precisa constar em `url_rules.allowedHosts`; cadência e frescor seguem a política da fonte. Cadastre o SKU confirmado em `product_variants.attributes.sku`, o ID do anúncio em `offers.listing_id` e o vendedor conforme evidência da página. A coleta exige URL canônica correspondente no `Product` ou `Offer` e condição explícita para registrar preço. Não usa link afiliado nem IA.

Para JSON-LD do piloto, a condição à vista é comprovada por `priceSpecification` com `name` `Pix`, `Boleto`, `Cash`, `CashPayment` ou `À vista`, moeda `BRL` e preço igual ao do `Offer`. Parcelas exigem outro item na lista com `name` `Parcela <condição>`, `numberOfInstallments`, `price` por parcela e `priceCurrency: "BRL"`; só o maior plano inequívoco é usado. Sem evidência, parcelas ficam nulas.

## Testes e verificacoes

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

O workflow `.github/workflows/ci.yml` instala pelo lockfile, aplica as migracoes em um
banco limpo, roda typecheck, lint, testes e o build.

Para rodar os testes de integração, aponte `DATABASE_URL` para um banco de teste
migrado e habilite `DEMO_SEED_ENABLED=true`. Os testes carregam dados fictícios.
O catálogo funciona sem Discord. Para habilitar login, configure a origem canônica
(`BETTER_AUTH_URL`, HTTPS em produção e HTTP apenas em loopback local), um segredo próprio,
as credenciais Discord e o `DISCORD_GUILD_ID` da comunidade. Para acesso ao `/admin`,
defina `DISCORD_MANAGER_ROLE_IDS` e/ou `DISCORD_ADMIN_ROLE_IDS` (cargos Gerente e Admin,
com as mesmas permissões; `DISCORD_MOD_ROLE_IDS` segue aceito como legado). Registre a URL
`<BETTER_AUTH_URL>/api/auth/callback/discord` no aplicativo Discord.

## Rate limiting e proxy

As janelas fixas são de um minuto: login 10, logout 20, saída para a loja 60
por origem; sugestões 5 e avisos 10 por conta local autenticada. Excesso gera
`429 LIMITE_EXCEDIDO`; os endpoints HTTP incluem `Retry-After`. Nas Server Actions,
`429` é o status semântico no resultado, conforme o contrato de transporte do Next.

Por padrão, cabeçalhos encaminhados são ignorados e cada operação HTTP tem uma
cota compartilhada. Em produção, use `RATE_LIMIT_TRUST_PROXY=true` somente se
todo acesso passar por um proxy confiável e não houver acesso direto ao app.
Configure o proxy mais próximo para sobrescrever `X-Forwarded-For` com o IP real ou
anexá-lo como o último item da cadeia; o app usa apenas esse último IP. Se houver
vários proxies, normalize a cadeia no ingresso. As cotas ficam em memória por
processo e reiniciam com ele. Para mais de uma instância, use um store compartilhado
com incremento e expiração atômicos, ou aplique a limitação no ingresso.

## Estrutura

```
src/
  app/          rotas do App Router (publico, minha-area, admin, api)
  modules/      catalogo, guias, ofertas, precos, identidade, membros, moderacao
  db/           cliente Drizzle e schema
  components/   componentes compartilhados
  styles/       CSS global e tokens iniciais
scripts/        seed-demo.ts
drizzle/        migracoes versionadas
tests/          testes automatizados
```

## Variaveis de ambiente

Veja `.env.example`. Principais chaves: `DATABASE_URL`, `APP_URL`, `BETTER_AUTH_URL`,
`BETTER_AUTH_SECRET`, credenciais do Discord, `DISCORD_GUILD_ID`,
`DISCORD_MANAGER_ROLE_IDS`/`DISCORD_ADMIN_ROLE_IDS`, `DEMO_SEED_ENABLED` e as
configuracoes do PostgreSQL/Compose. O app e o banco sao publicados apenas em
loopback (`127.0.0.1`) por padrao; o banco nao abre porta sem o override
`compose.host-db.yaml`.

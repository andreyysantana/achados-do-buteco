# Achados do Buteco

[![License: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2ea44f.svg)](LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black.svg)](https://nextjs.org)
[![Node 22](https://img.shields.io/badge/node-22-339933.svg)](.nvmrc)
[![pnpm 10](https://img.shields.io/badge/pnpm-10.15.1-f69220.svg)](package.json)
[![CI](https://github.com/andreyysantana/achados-do-buteco/actions/workflows/ci.yml/badge.svg)](https://github.com/andreyysantana/achados-do-buteco/actions/workflows/ci.yml)

Catálogo público de recomendações de compra do Buteco dos Devs. Aplicação Next.js
(App Router, React, TypeScript), PostgreSQL com Drizzle, migrações versionadas,
dados de demonstração, Compose (app + worker de preços + banco), verificação de
saúde e integração contínua.

**Comece pelo [`docs/INDICE.md`](docs/INDICE.md)**: visão do produto, stack, como
rodar, mapa de toda a documentação e status das features. Os contratos e as
decisões normativas estão em `docs/` ([Contratos](docs/CONTRATOS.md),
[Arquitetura](docs/ARQUITETURA.md)). Quer contribuir? Veja
[`CONTRIBUTING.md`](CONTRIBUTING.md).

## Telas

| Home (claro) | Montagem de PC |
| --- | --- |
| ![Home](docs/assets/screenshots/home-light.png) | ![Montagem](docs/assets/screenshots/montagem-light.png) |

| Produto | Catálogo (escuro) |
| --- | --- |
| ![Produto](docs/assets/screenshots/produto-dark.png) | ![Produtos](docs/assets/screenshots/produtos-dark.png) |

## Roteiro rápido


```bash
cp .env.example .env                 # preencha POSTGRES_PASSWORD
docker compose up --build            # db -> migrate -> app (+ worker)
docker compose run --rm -e NODE_ENV=development -e DEMO_SEED_ENABLED=true migrate pnpm db:seed
```

Abra <http://localhost:4173> (ou `APP_PORT`). O catálogo é público e funciona sem
Discord; a saúde fica em `/api/saude`. Sem Docker, use PostgreSQL local e
`pnpm dev` (veja abaixo).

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
(volume próprio), uma porta alternativa e um env temporário sem segredos reais:

```bash
# senha descartável só deste teste; não reutilize a do ambiente principal
printf 'POSTGRES_PASSWORD=%s\nAPP_PORT=44173\n' "$(openssl rand -hex 32)" > .env.teste
docker compose --env-file .env.teste -p achados-teste up --build -d
docker compose --env-file .env.teste -p achados-teste run --rm \
  -e NODE_ENV=development -e DEMO_SEED_ENABLED=true migrate pnpm db:seed
curl -fsS http://localhost:44173/api/saude
docker compose --env-file .env.teste -p achados-teste logs --tail=50 worker
```

O `-p achados-teste` cria o volume `achados-teste_db-data`, isolado do volume
original, e `APP_PORT` muda a porta publicada em loopback. O worker sobe após a
migração e faz uma rodada de coleta na inicialização (`precos:rodada` no log).
Para remover somente esse ambiente de teste:
`docker compose --env-file .env.teste -p achados-teste down -v` (apaga apenas o
volume do projeto de teste, nunca o original). Apague também o `.env.teste`.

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

Todo o modelo de dados está em `src/db/schema.ts` (categorias, produtos, variantes,
lojas, ofertas, observações de preço, guias, relações guia-produto, favoritos,
sugestões, avisos, eventos de moderação, contagem de cliques, `import_jobs`,
`price_alerts`, `ia_guard` e `ml_credenciais`) além das tabelas do Better Auth.

## Importar por URL (assistido por IA)

A tela `/admin/importar` (sessão Gerente/Admin) recebe a URL de um anúncio e a
loja ativa, e cria um **rascunho** de produto com os fatos verificáveis da página.
A importação só é executada quando `IMPORTACAO_IA_ENABLED=true`; sem a flag, ou
sem `IA_API_KEY`/`IA_MODELO`, a ação responde `INDISPONIVEL` e nada é criado.
O servidor usa `IA_PROVEDOR=openai-compativel`, `IA_BASE_URL` (a base HTTPS inclui
o prefixo da API; `/chat/completions` é anexado) e `IA_MODELO`.

O orçamento de IA é compartilhado por banco entre réplicas: `IA_MAX_REQ_HORA`,
`IA_MAX_REQ_DIA` e `IA_MAX_UNIDADES_HORA` (estimativa conservadora, não valor
faturado). Após três falhas o disjuntor pausa chamadas por 60 segundos antes de
liberar uma única tentativa de recuperação. Se não puder chamar a IA, a
importação ainda pode salvar um rascunho com os fatos verificados.

Cada loja apta a importar precisa de um perfil em `IMPORTACAO_PERFIS_JSON`, um
JSON por UUID da loja cadastrado **somente no servidor**. O perfil informa os
`hosts` (que cruzam com `stores.url_rules.allowedHosts`), o `categoriaSlug`
existente no catálogo, a `autorizacaoRef` documentada e, opcionalmente, `anuncios`
para validar oferta/afiliado. O produto permanece `draft`: a recomendação
editorial fica pendente de revisão e a IA não projeta texto na ficha pública.
A ação respeita o limite de submissões por conta e reutiliza um job em andamento
para a mesma URL. Nenhuma importação gera observação de preço, cupom ou licença
automaticamente. O formato completo do JSON e o comportamento do piloto estão em
[`docs/IMPORTACAO-FASE-1B.md`](docs/IMPORTACAO-FASE-1B.md).

O worker expira jobs antigos a cada 15 minutos, inclusive `needs_review`, e
remove candidatos e URLs vencidos. O padrão de 30 dias pode ser reduzido com
`retencaoDias` (1–30) no perfil da loja. A rotina não apaga os rascunhos do catálogo.
Limpeza avulsa: `pnpm precos:coletar --limpar-importacoes`.

## Cupom e alertas de preço

- **Cupom:** é um dado da oferta, editável no `/admin` (código, nota e validade).
  A validade exige um código; cupom expirado deixa de ser exibido. Cupom não
  altera o preço comparado e não comprova promoção — aparece como informação
  adicional na página do produto.
- **Alertas:** o membro cria um alerta por variante na página do produto,
  informando o preço desejado. O worker de preços dispara o alerta quando registra
  uma observação nova de preço **à vista** verificada, igual ou abaixo do alvo e
  dentro do prazo da fonte. O membro acompanha, edita, marca como lido e cancela
  em `/minha-area/alertas`. Alertas e favoritos exigem sessão de membro; o
  catálogo continua público.
- Nenhum dos dois usa variáveis de ambiente próprias.

## Coleta de preços

O Compose inicia `worker` após `migrate`, sem porta publicada. Ele coleta na inicialização e espera `PRECOS_INTERVALO_MINUTOS` (padrão `720`) após cada rodada; `PRECOS_CONCORRENCIA` (padrão `2`) limita o total, com uma coleta por loja por vez. Para operar: `docker compose up -d --build worker`, `docker compose logs -f worker`, `docker compose stop worker`. Uma rodada avulsa usa `pnpm precos:coletar` com `DATABASE_URL` apontando para o banco migrado.

A coleta é configurada **por loja no banco**, sem variável de ambiente própria.
Habilite só fontes autorizadas a coletar, armazenar e exibir. Em `stores.price_policy.fontes`, acrescente à fonte de referência, por exemplo, `"coleta":{"hosts":["loja.example"],"urlTemplate":"https://loja.example/p/{listing_id}"}`. O host também precisa constar em `url_rules.allowedHosts`; cadência e frescor seguem a política da fonte. Cadastre o SKU confirmado em `product_variants.attributes.sku`, o ID do anúncio em `offers.listing_id` e o vendedor conforme evidência da página. A coleta exige URL canônica correspondente no `Product` ou `Offer` e condição explícita para registrar preço. Não usa link afiliado nem IA.

Para JSON-LD do piloto, a condição à vista é comprovada por `priceSpecification` com `name` `Pix`, `Boleto`, `Cash`, `CashPayment` ou `À vista`, moeda `BRL` e preço igual ao do `Offer`. Parcelas exigem outro item na lista com `name` `Parcela <condição>`, `numberOfInstallments`, `price` por parcela e `priceCurrency: "BRL"`; só o maior plano inequívoco é usado. Sem evidência, parcelas ficam nulas.

## Montagem de PC

A página pública `/montagem` ("Monte seu PC") funciona como um carrinho de build:
o usuário escolhe uma peça por slot (CPU, placa-mãe, memória, placa de vídeo, SSD,
fonte, gabinete e, opcionalmente, cooler) entre os produtos publicados de cada
categoria, vê o melhor preço conferido de cada uma e o total somado na hora. A
seleção fica na URL (`/montagem?cpu=…&ssd=…`), pronta para compartilhar, e IDs
inválidos são ignorados. É somente leitura, não exige login e não cria tabelas:
reusa os cards do catálogo e o fluxo de saída `/api/ofertas/{id}/saida`. O `seed`
cria categorias e peças de demonstração; sem produtos, os slots aparecem vazios e
nada quebra. Detalhes em [`docs/MONTAGEM-PC.md`](docs/MONTAGEM-PC.md).

## Mercado Livre (opcional)

A integração com o Mercado Livre fica atrás de `ML_ENABLED`. Com ela ligada, o
formulário de oferta no `/admin` tem um campo para colar o link do ML e pré-preencher
id do anúncio e URL de afiliado (o afiliado é sempre informado manualmente; a
integração não gera link). O backend tem três camadas: API oficial/OAuth, página
pública (JSON-LD/OG) e entrada manual. Hoje, para esta conta, as camadas de API e de
página estão bloqueadas pelo próprio Mercado Livre (falta liberação do OpenPlatform e
o servidor recebe anti-bot); a camada manual funciona. Rotas: `GET
/admin/mercadolivre/conectar`, `GET /api/mercadolivre/callback`, `POST
/api/mercadolivre/lookup` e `POST /admin/mercadolivre/desconectar`. Variáveis:
`ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI`, `ML_TOKEN_KEY` (≥32 chars),
`ML_SITE_ID`, `ML_CACHE_TTL_S`. Passo a passo e bloqueio em
[`docs/MERCADOLIVRE-INTEGRACAO.md`](docs/MERCADOLIVRE-INTEGRACAO.md).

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

Na busca pública, configure `BUSCA_EXIGIR_PROXY=true` e
`RATE_LIMIT_TRUST_PROXY=true`, bloqueie acesso direto ao app e faça o ingress
sobrescrever `X-Forwarded-For` com o IP real. A busca admite 60/min por origem
confiável e um teto de 600/min por processo. Sem IP confiável no modo exigido,
responde 503. O Compose local em loopback usa apenas o teto agregado por padrão;
não confia em IP enviado pelo cliente. Em múltiplas réplicas, limite também no ingress.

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
  modules/      catalogo, busca, guias, ofertas, precos, identidade, membros,
                moderacao, importacao, ia, montagem, mercadolivre, seguranca
  db/           cliente Drizzle, schema e seed de demonstração
  components/   componentes compartilhados (inclui montagem/)
  styles/       CSS global e tokens iniciais
scripts/        seed-demo.ts, coletar-precos.ts
drizzle/        migracoes versionadas
tests/          testes automatizados
```

## Variaveis de ambiente

Veja `.env.example`. Principais chaves: `DATABASE_URL`, `APP_URL`, `BETTER_AUTH_URL`,
`BETTER_AUTH_SECRET`, credenciais do Discord, `DISCORD_GUILD_ID`,
`DISCORD_MANAGER_ROLE_IDS`/`DISCORD_ADMIN_ROLE_IDS`, `DEMO_SEED_ENABLED`,
`RATE_LIMIT_TRUST_PROXY`/`BUSCA_EXIGIR_PROXY`, importação por IA
(`IMPORTACAO_IA_ENABLED`, `IA_PROVEDOR`, `IA_BASE_URL`, `IA_API_KEY`, `IA_MODELO`,
`IA_MAX_REQ_*`, `IA_MAX_UNIDADES_HORA`, `IMPORTACAO_PERFIS_JSON`), Mercado Livre
(`ML_ENABLED`, `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI`, `ML_TOKEN_KEY`,
`ML_SITE_ID`, `ML_CACHE_TTL_S`), worker de preços (`PRECOS_INTERVALO_MINUTOS`,
`PRECOS_CONCORRENCIA`) e as configurações do PostgreSQL/Compose. Coleta por loja,
cupom e alertas são configurados no banco/UI, não por variáveis de ambiente. O app
e o banco sao publicados apenas em loopback (`127.0.0.1`) por padrao; o banco nao
abre porta sem o override `compose.host-db.yaml`.

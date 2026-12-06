# Integração Mercado Livre

Documento operacional da integração do **Achados do Buteco** com o Mercado Livre.
Não contém segredos: credenciais ficam apenas no `.env` do servidor.

## 1. Visão geral (3 camadas)

O serviço é modular (`src/modules/mercadolivre`) e orquestra três camadas, sempre
sem gerar link de afiliado (o afiliado é informado manualmente por você):

| Camada | Fonte | Depende de OAuth? |
|---|---|---|
| **1. Catálogo** | API oficial `api.mercadolibre.com` (`/products/{id}`, `/products/search`) | **Sim** (Client ID/Secret + conta conectada) |
| **2. Página pública** | JSON-LD / Open Graph da página do anúncio | Não |
| **3. Manual** | Campos editáveis no formulário | Não |

Ordem de execução: **1 → 2 → 3**. Falhas de uma camada **não** são fatais; o
serviço devolve o que conseguiu e o restante fica editável. Sem OAuth
configurado, a Camada 1 é pulada automaticamente e o fluxo usa 2 + 3.

### Estado atual do código (pronto)
- Módulo: `src/modules/mercadolivre/` (`config`, `tokens`, `cliente-api`,
  `extrair-publico`, `oauth`, `estado`, `desconto`, `servico`, `tipos`).
- Rotas:
  - `GET  /admin/mercadolivre/conectar` — inicia o OAuth (moderador).
  - `GET  /api/mercadolivre/callback` — troca `code` por tokens (salva cifrado).
  - `POST /api/mercadolivre/lookup` — recebe URL e devolve `DadosML`.
  - `POST /admin/mercadolivre/desconectar` — remove a credencial.
- Banco: migração `drizzle/0006_talented_aqueduct.sql`
  (`ml_credenciais` + `offers.external_provider` / `offers.external_product_id`).
- Tokens: cifrados com **AES-256-GCM** (chave derivada de `ML_TOKEN_KEY`),
  **refresh rotativo** (cada refresh gera novo `refresh_token`, persistido na
  mesma transação) e **single-flight** para evitar refreshes concorrentes.
- Testes: `tests/mercadolivre.*.test.ts` (desconto, extração pública, redirect
  `sec/`, state, refresh rotativo, fallback sem erro fatal, 401→refresh→retry).

## 2. Variáveis de ambiente

| Variável | Obrigatória p/ | Descrição |
|---|---|---|
| `ML_ENABLED` | Ligar a feature | `true` habilita a integração. Sem OAuth, opera só nas camadas 2/3. |
| `ML_CLIENT_ID` | Camada 1 (OAuth) | Client ID do app no DevCenter. |
| `ML_CLIENT_SECRET` | Camada 1 (OAuth) | Client Secret (só no servidor). |
| `ML_REDIRECT_URI` | Camada 1 (OAuth) | Igual ao cadastrado no DevCenter: `<origem>/api/mercadolivre/callback`. |
| `ML_SITE_ID` | — | Site do ML; padrão `MLB`. |
| `ML_TOKEN_KEY` | Camada 1 (OAuth) | Segredo **≥ 32 chars** para cifrar os tokens. |
| `ML_CACHE_TTL_S` | — | TTL do cache da página pública, em segundos (padrão `3600`). |

Gerar a chave de cifra:

```bash
openssl rand -base64 48
```

> Nunca versione o `.env`. O `.env.example` traz apenas placeholders.

## 3. Criar o app no DevCenter e conectar

1. Acesse o **DevCenter** do Mercado Livre com a conta que terá o app.
2. **Criar aplicação** com nome, por exemplo, “Achados do Buteco”.
3. Em **Redirect URIs**, cadastre **exatamente**:
   `https://<SEU_DOMINIO>/api/mercadolivre/callback`
   (em desenvolvimento use um túnel HTTPS; o ML exige HTTPS).
4. Em **Scopes/Permissões**, habilite **`read`** e **`offline_access`**
   (`offline_access` é necessário para o refresh automático).
5. Copie `client_id` e `client_secret` para o `.env` (o secret nunca no chat).
6. Suba o app e, como moderador, acesse `GET /admin/mercadolivre/conectar`.
   Você será levado ao consentimento do ML; ao voltar, a conta fica **Conectada
   como X**.
7. **Trocar conta** = repetir o passo 6 (sobrescreve a credencial atomicamente).
   **Desconectar** = `POST /admin/mercadolivre/desconectar`.

## 4. Bloqueio atual conhecido (2026-06)

Encontrado ao tentar configurar a integração nesta máquina:

- **Sem permissão de OpenPlatform.** Ao criar aplicação, o DevCenter responde:
  > “No tenés permiso para crear aplicaciones. Contactá al equipo de OpenPlatform.”

  Ou seja, a conta **não tem liberação** para criar apps → sem Client ID/Secret
  → Camada 1 inativa.

- **Anti-bot na página pública.** Requisições de servidor (mesmo com User-Agent
  de navegador) recebem a página `suspicious-traffic / account-verification`,
  **sem** JSON-LD/OpenGraph. Portanto a **Camada 2 não funciona** para o
  backend hoje.

Consequência: para esta conta, hoje funcionam apenas a **Camada 3 (manual)** e a
importação por IA de outras fontes. As camadas 1 e 2 do ML estão bloqueadas
**pelo próprio Mercado Livre**.

Opções para destravar:
1. **Solicitar liberação do OpenPlatform** ao time do ML (ver seção 5).
2. **Usar uma conta ML com permissão de developer** (tokens ficam ligados à conta).
3. **Integrar uma fonte com API oficial** (ex.: Amazon PA-API) como alternativa
   robusta. Não tentar burlar o anti-bot: é frágil e pode violar os termos do ML.

## 5. Pedido de liberação ao OpenPlatform

Abrir um ticket/contato com o suporte do Mercado Livre Developers informando que
a conta precisa de permissão para criar aplicações. Texto pronto abaixo.

### PT-BR

> Olá, equipe do Mercado Livre Developers / OpenPlatform.
>
> Ao tentar criar minha primeira aplicação no DevCenter, recebo a mensagem
> “Você não tem permissão para criar aplicações. Contate a equipe do
> OpenPlatform”. Gostaria de solicitar a liberação de acesso para desenvolvedor
> na minha conta.
>
> **Contexto de uso:** mantenho um catálogo comunitário de recomendações de
> compra (Achados do Buteco). Pretendo usar apenas a **API de Catálogo**
> (`/products/search` e `/products/{id}`) para exibir título, imagens,
> atributos e descrição de produtos, com os escopos `read` e `offline_access`
> (para renovação de token). O **link de afiliado é informado manualmente** por
> mim e não é gerado pela API. **Não faço scraping** das páginas.
>
> Poderiam me orientar sobre os requisitos e o processo para liberar a criação
> de aplicações na minha conta? Fico à disposição para enviar os detalhes do
> projeto.
>
> Obrigado.

### ES (a tela apareceu em espanhol)

> Hola, equipo de Mercado Libre Developers / OpenPlatform.
>
> Al intentar crear mi primera aplicación en el DevCenter, recibo el mensaje
> “No tenés permiso para crear aplicaciones. Contactá al equipo de OpenPlatform”.
> Quisiera solicitar la habilitación de acceso para desarrollador en mi cuenta.
>
> **Contexto de uso:** mantengo un catálogo comunitario de recomendaciones de
> compra (Achados do Buteco). Planeo usar únicamente la **API de Catálogo**
> (`/products/search` y `/products/{id}`) para mostrar título, imágenes,
> atributos y descripción de productos, con los scopes `read` y `offline_access`
> (para renovación de token). El **link de afiliado lo ingreso manualmente** y
> no lo genera la API. **No hago scraping** de las páginas.
>
> ¿Podrían orientarme sobre los requisitos y el proceso para habilitar la
> creación de aplicaciones en mi cuenta? Quedo a disposición para enviar los
> detalles del proyecto.
>
> Gracias.

## 6. Testar localmente

- **Callback OAuth (Camada 1):** o ML exige HTTPS no `redirect_uri`. Em
  desenvolvimento, use um túnel HTTPS apontando para o app local, por exemplo
  `cloudflared tunnel --url http://localhost:4173`, e cadastre
  `https://<tunel>/api/mercadolivre/callback` como `ML_REDIRECT_URI` e no DevCenter.
- **Camada 2/3 (sem OAuth):** com `ML_ENABLED=true` e sem credenciais, o
  `POST /api/mercadolivre/lookup` devolve o que a página pública/entrada manual
  fornecer. Como o ML bloqueia o backend hoje (seção 4), na prática valide o
  fluxo de formulário e a Camada 3.

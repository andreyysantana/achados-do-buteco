# Contribuindo com o Achados do Buteco

Obrigado pelo interesse! Este guia deixa você rodando o projeto e enviando
contribuições com segurança.

## Antes de começar

- **Node.js 22** (veja `.nvmrc`; o `engines` exige `>=22 <25`). Use `nvm use`.
- **pnpm 10.15.1** (`corepack enable` ou `npm i -g pnpm@10.15.1`).
- **Docker + Docker Compose** (opcional, para o caminho com banco em container).
- **PostgreSQL 16** (se rodar sem Docker).

## Rodando localmente

```bash
git clone https://github.com/andreyysantana/achados-do-buteco.git
cd achados-do-buteco
cp .env.example .env      # preencha o necessário (veja abaixo)
pnpm install --frozen-lockfile
pnpm db:migrate
DEMO_SEED_ENABLED=true pnpm db:seed   # dados fictícios (só fora de produção)
pnpm dev                  # http://localhost:3000
```

### Variáveis essenciais (.env)

Veja `.env.example` para a lista completa. Mínimo para o catálogo funcionar:
`DATABASE_URL`. Login/moderacão exigem `BETTER_AUTH_*` e `DISCORD_*` (opcionais
no demo). Nenhum segredo deve ser commitado.

### Com Docker

```bash
docker compose -p achados-dev -f compose.yaml -f compose.host-db.yaml up --build
# app em http://localhost:4173
```

## Padrão do projeto

- **Módulos** em `src/modules/<domínio>` com camadas: `contratos` (Zod),
  `comandos` (escrita) e `projeção` (leitura/projeção). Rotas em
  `src/app/**/route.ts` e telas em `src/app/(publico)` / `src/app/admin`.
- **Acesso**: toda ação administrativa usa `exigirModerador()` +
  `validarOrigemMutacao()` + rate limit. Ações expostas ao público usam apenas
  leitura e nunca vazam estado interno.
- **Validação**: sempre Zod (`strictObject`), sem confiar em entrada do cliente.
- **UI**: tokens de `src/styles` (sem cor hardcoded), acessibilidade
  (foco visível, `aria`, teclado), tema claro/escuro.
- **Tipos**: `pnpm typecheck` precisa passar.

## Antes de abrir um PR

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

- Rode a suíte completa; integração usa Postgres. Não deixe testes pulados sem
  motivo.
- Atualize a documentação em `docs/` quando mudar contratos, arquitetura ou
  comportamento.
- Commits claros e focados; um assunto por PR.
- Descreva o "porquê" no PR.

## Reportando bugs e ideias

Abra uma issue com: o que esperava, o que aconteceu, passos para reproduzir e
ambiente (Node/Docker/versão). Para segurança, veja `SECURITY.md`.

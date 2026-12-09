# Índice da documentação — Achados do Buteco

Porta de entrada dos documentos do projeto. Leia esta página primeiro e siga o
link do assunto que precisa. Os documentos normativos continuam sendo
[Contratos](CONTRATOS.md) e [Arquitetura](ARQUITETURA.md); este índice só organiza
o mapa.

> **Aceite (commit `0b88b9c`):** projeto **pronto para colaboração** e
> documentado. Licença MIT (titular Andrey Santana), repositório público por
> decisão do Gabriel. Validações: typecheck, lint, 121 testes, build e
> `pnpm audit --prod` verdes; Docker com `/`, `/produtos`, `/montagem`, `/admin` e
> `/api/busca` em 200. Veja [CONTRIBUTING.md](../CONTRIBUTING.md) e
> [SECURITY.md](../SECURITY.md).

## Visão do produto

Catálogo público de recomendações de compra do **Buteco dos Devs**. Cada
instalação representa uma comunidade Discord: o catálogo é público (sem login) e
membros com vínculo na guilda ganham favoritos, sugestões e alertas de preço;
Gerente/Admin acessam a moderação. Preço, condição à vista e veredito vêm de
observações verificadas por fonte autorizada; a IA ajuda a criar **rascunhos**,
nunca publica sozinha. O link de afiliado é informado manualmente pela curadoria.

## Stack

- **Next.js 15** (App Router, React 19, TypeScript) com Server Components, Server
  Actions e Route Handlers; build standalone no Docker.
- **PostgreSQL 16 + Drizzle ORM** com migrações versionadas em `drizzle/`.
- **better-auth** (OAuth Discord) para sessão, vínculo de guilda e cargos.
- **Docker Compose** (app + worker de preços + banco), **Vitest**, **ESLint**.
- **pnpm 10.15.1**, **Node 22–24** (`.nvmrc`).

## Como rodar

### Docker (caminho padrão)

```bash
cp .env.example .env          # preencha POSTGRES_PASSWORD
docker compose up --build     # db -> migrate -> app (+ worker)
docker compose run --rm -e NODE_ENV=development -e DEMO_SEED_ENABLED=true migrate pnpm db:seed
```

- App em <http://localhost:4173> (ou `APP_PORT`); saúde em `/api/saude`.
- O worker de preços inicia após a migração e roda uma coleta na inicialização.
- Para acessar o banco pelo host, use `compose.host-db.yaml` (loopback `55432`).

### Desenvolvimento local

```bash
pnpm install --frozen-lockfile
pnpm db:migrate
DEMO_SEED_ENABLED=true pnpm db:seed
pnpm dev            # http://localhost:3000
```

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
O catálogo funciona sem Discord; login exige as variáveis `DISCORD_*` e
`BETTER_AUTH_SECRET`.

## Mapa da documentação

### Arquitetura e contratos

| Documento | Do que trata |
|---|---|
| [ARQUITETURA.md](ARQUITETURA.md) | Caminho de uma requisição, responsabilidades por módulo, migrações/seed/operação. |
| [CONTRATOS.md](CONTRATOS.md) | Referência normativa: telas, Server Actions, Route Handlers, esquema relacional e variáveis de ambiente. |
| [FASE-4-BACKEND.md](FASE-4-BACKEND.md) | Contratos de integração entregues (busca, cards, detalhe, alertas) e como testá-los. |

### Importação por URL e IA

| Documento | Do que trata |
|---|---|
| [PLANO-IMPORTACAO-IA.md](PLANO-IMPORTACAO-IA.md) | Contrato técnico (fase 0) da importação, IA, preços e cupons; delta de schema e critérios de aceite. |
| [IMPORTACAO-FASE-1B.md](IMPORTACAO-FASE-1B.md) | Implementação entregue da importação síncrona: ação, perfis de loja, teste do piloto. |
| [DESIGN-IMPORTACAO-IA.md](DESIGN-IMPORTACAO-IA.md) | Especificação de UI/estados públicos para ofertas comparáveis e importação assistida. |
| [SEGURANCA-IMPORTACAO-IA.md](SEGURANCA-IMPORTACAO-IA.md) | Ameaças e controles de SSRF, prompt injection, segredos e abuso de IA. |

### Funcionalidades

| Documento | Do que trata |
|---|---|
| [MONTAGEM-PC.md](MONTAGEM-PC.md) | Página pública `/montagem` ("Monte seu PC"): slots, módulo, componentes e regras. |
| [MERCADOLIVRE-INTEGRACAO.md](MERCADOLIVRE-INTEGRACAO.md) | Integração Mercado Livre em 3 camadas, OAuth, variáveis e bloqueio atual do ML. |

### Design

| Documento | Do que trata |
|---|---|
| [DESIGN.md](DESIGN.md) | Especificação de UI: shell, grid, componentes, estados e telas. |
| [DESIGN-TOKENS.md](DESIGN-TOKENS.md) | Tokens de cor, tipografia, espaçamento, raio e foco. |

### Revisões e segurança

| Documento | Do que trata |
|---|---|
| [REVISAO-TECNICA.md](REVISAO-TECNICA.md) | Pente fino técnico do código: achados por severidade e recomendações. |
| [REVISAO-FRONTEND.md](REVISAO-FRONTEND.md) | Revisão de front-end: imagens, client/server, acessibilidade, consistência e correções. |
| [REVISAO-SEGURANCA-FASE5.md](REVISAO-SEGURANCA-FASE5.md) | Revisão estática de segurança da fase 5 (importação, IA, preços, busca, alertas, worker). |
| [RELATORIO-SEGURANCA-2026-12.md](RELATORIO-SEGURANCA-2026-12.md) | Relatório de pentest defensivo da instância local (dez/2026). |

### Equipe (Orca)

| Documento | Do que trata |
|---|---|
| [equipe-orca/README.md](equipe-orca/README.md) | Mapa dos papéis e worktrees da equipe no Orca. |
| [equipe-orca/king-orquestrador.md](equipe-orca/king-orquestrador.md) | Papel do King (orquestrador). |
| [equipe-orca/bussola-consultor.md](equipe-orca/bussola-consultor.md) | Papel do Bússola (consultor de projeto). |
| [equipe-orca/vetor-tech-lead.md](equipe-orca/vetor-tech-lead.md) | Papel do Vetor (tech lead). |
| [equipe-orca/iris-design.md](equipe-orca/iris-design.md) | Papel da Íris (design). |
| [equipe-orca/pixel-frontend.md](equipe-orca/pixel-frontend.md) | Papel do Pixel (dev front-end). |
| [equipe-orca/nucleo-backend.md](equipe-orca/nucleo-backend.md) | Papel do Núcleo (dev back-end). |
| [equipe-orca/sentinela-seguranca.md](equipe-orca/sentinela-seguranca.md) | Papel da Sentinela (segurança). |
| [equipe-orca/forja-develop.md](equipe-orca/forja-develop.md) | Papel do Forja (develop/DevOps). |

### Notas

| Documento | Do que trata |
|---|---|
| [notas/Plano Achados do Buteco.md](<notas/Plano Achados do Buteco.md>) | Plano de entregas, estado do ambiente e pendências conhecidas. |
| [notas/Design — Arte Buteco (header-footer-favicon).md](<notas/Design — Arte Buteco (header-footer-favicon).md>) | Uso da arte da marca (header, rodapé, favicon) e paleta. |

## Telas

Capturas reais da aplicação (tema claro e escuro), em `docs/assets/screenshots`:

| Tela | Claro | Escuro |
| --- | --- | --- |
| Home | ![home claro](assets/screenshots/home-light.png) | ![home escuro](assets/screenshots/home-dark.png) |
| Montagem de PC | ![montagem claro](assets/screenshots/montagem-light.png) | ![montagem escuro](assets/screenshots/montagem-dark.png) |
| Produto | — | ![produto escuro](assets/screenshots/produto-dark.png) |
| Catálogo | — | ![catálogo escuro](assets/screenshots/produtos-dark.png) |
| Guias | — | ![guias escuro](assets/screenshots/guias-dark.png) |
## Status das features

| Feature | Estado | Onde ver |
|---|---|---|
| Catálogo (categorias, produtos, variantes, guias) | Entregue; público sem login | `/`, `/produtos`, `/guias`; `src/modules/catalogo`, `src/modules/guias` |
| Busca (produtos, categorias, guias) | Entregue; `GET /api/busca`, busca global e filtros; rate limit por IP com proxy confiável | `src/modules/busca`, `src/app/api/busca` |
| Preços, veredito e histórico | Entregue; observações por fonte autorizada, veredito 30/90 dias e coletor (`worker`/`pnpm precos:coletar`) | `src/modules/precos`, `scripts/coletar-precos.ts` |
| Cupom e alertas de preço | Entregue; cupom editado no admin, alertas por variante em `/minha-area/alertas` | `src/modules/membros`, `/admin` |
| Importação por URL + IA | Entregue (Fase 1B) atrás das flags `IMPORTACAO_IA_ENABLED` + credenciais/perfis; gera rascunho para revisão | `/admin/importar`, `src/modules/importacao`, `src/modules/ia` |
| Montagem de PC | Entregue; `/montagem` lê peças por categoria e calcula total, estado na URL | `src/modules/montagem`, `src/components/montagem` |
| Mercado Livre | Backend pronto atrás de `ML_ENABLED`; preview no formulário de oferta. Camadas 1 (API/OAuth) e 2 (página) bloqueadas pelo ML para esta conta; Camada 3 (manual) funciona | `/admin/ofertas`, `src/modules/mercadolivre` |
| Segurança | Revisões 3/5 e pentest concluídos; ressalva de rate limit por processo (exige proxy/store compartilhado em múltiplas réplicas) | `src/modules/seguranca`, `next.config.ts`, docs de revisão |

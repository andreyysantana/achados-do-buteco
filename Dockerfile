FROM node:22-alpine AS base
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable && corepack prepare pnpm@10.15.1 --activate && chown -R node:node "$COREPACK_HOME"
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Apenas para carregar os módulos na compilação; as leituras são feitas em runtime.
RUN DATABASE_URL=postgresql://build.invalid/unused pnpm build

FROM deps AS tools
COPY --chown=node:node drizzle.config.ts tsconfig.json ./
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node src/db ./src/db
COPY --chown=node:node scripts/seed-demo.ts ./scripts/seed-demo.ts
USER node
CMD ["pnpm", "db:migrate"]

FROM deps AS worker
COPY --chown=node:node tsconfig.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node scripts/coletar-precos.ts ./scripts/coletar-precos.ts
USER node
CMD ["node", "--conditions=react-server", "--import", "tsx", "scripts/coletar-precos.ts", "--continuo"]

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=4173
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 4173
CMD ["node", "server.js"]

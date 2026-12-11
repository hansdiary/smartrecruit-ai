# syntax=docker/dockerfile:1
# Contexte de build : racine du monorepo (docker build -f apps/api/Dockerfile .)

FROM node:20-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
# Valeur factice : `prisma generate` lit le schéma mais ne se connecte pas.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/api/prisma apps/api/prisma
COPY apps/web/package.json apps/web/package.json
RUN npm ci -w apps/api --include-workspace-root=false
COPY apps/api apps/api
RUN npm run build -w apps/api && mkdir -p apps/api/node_modules

FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /app
# node_modules complet : prisma (migrations) et tsx (seed) sont nécessaires au démarrage.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/src/rbac ./apps/api/src/rbac
COPY --from=build /app/apps/api/dist ./apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Applique les migrations en attente puis démarre l'API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]

# Contexte de build : racine du monorepo (voir docker-compose.yml)
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace apps/backend --include-workspace-root
COPY apps/backend apps/backend
RUN npm --workspace apps/backend run prisma:generate && npm --workspace apps/backend run build

FROM node:22-alpine AS runtime
WORKDIR /repo
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace apps/backend --include-workspace-root --omit=dev
COPY --from=build /repo/apps/backend/dist apps/backend/dist
COPY --from=build /repo/apps/backend/prisma apps/backend/prisma
COPY --from=build /repo/node_modules/.prisma node_modules/.prisma
WORKDIR /repo/apps/backend
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]

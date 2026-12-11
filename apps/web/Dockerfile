# syntax=docker/dockerfile:1
# Contexte de build : racine du monorepo (docker build -f apps/web/Dockerfile .)

FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
RUN npm ci -w apps/web --include-workspace-root=false
COPY apps/web apps/web
# Même origine que l'API derrière Nginx : aucune URL ni secret embarqué dans le bundle.
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w apps/web

FROM nginx:1.27-alpine AS runtime
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80

# SmartRecruit AI

Plateforme SaaS multi-entreprises de gestion du recrutement, avec analyse de CV assistée par IA.

> **État d'avancement** — livré : fondations du monorepo + **Module A (authentification & utilisateurs)**.
> Les modules B à J ne sont pas encore implémentés ; aucun écran ne les simule.

| Étape | Contenu | État |
|---|---|---|
| Fondations | Monorepo, Docker, Nginx, CI, Prisma, RBAC, audit, logs, erreurs | ✅ |
| Module A | Inscription entreprise / candidat, email, JWT + refresh rotatif, sessions, historique | ✅ |
| Modules B → J | Entreprises, offres, candidatures, IA, entretiens, stats, notifications, admin | à venir |

## Démarrage rapide (développement)

Prérequis : Node 20, Docker.

```bash
cp .env.example .env                       # puis remplacer les secrets (openssl rand -base64 48)
npm install
docker compose up -d postgres redis mailpit

cd apps/api
npm run prisma:migrate -- --name init      # 1re fois : crée prisma/migrations (à commiter)
npm run prisma:seed                        # rôles, permissions, forfaits, super admin
cd ../..

npm run dev:api                            # http://localhost:3000/api — Swagger : /api/docs
npm run dev:web                            # http://localhost:5173 (Vite relaie /api vers l'API sur :3000)
```

Les emails (confirmation, mot de passe oublié) arrivent dans **Mailpit** : http://localhost:8025.

### Tout dans Docker

```bash
docker compose up -d --build               # http://localhost:8080 (Nginx → web + /api)
docker compose exec api npx prisma db seed
```

> Le conteneur API exécute `prisma migrate deploy` au démarrage : générez et commitez la migration
> initiale (`prisma:migrate` ci-dessus) avant le premier build.

## Commandes

| Commande (racine) | Rôle |
|---|---|
| `npm run typecheck` | Vérification TypeScript des deux apps |
| `npm run lint` | ESLint |
| `npm test` | Tests unitaires (Jest côté API, Vitest côté web) |
| `npm run test:e2e -w apps/api` | Tests E2E (PostgreSQL migré + seedé et Redis requis) |
| `npm run build` | Build de production |

## Structure

```
smartrecruit-ai/
├── apps/
│   ├── api/                  NestJS + Prisma
│   │   ├── prisma/           schema.prisma, seed.ts (migrations générées ici)
│   │   ├── src/
│   │   │   ├── auth/         Module A : contrôleur, services (auth, sessions, jetons, mots de passe)
│   │   │   ├── users/        Profil
│   │   │   ├── rbac/         Catalogue des permissions + cache Redis
│   │   │   ├── common/       Guards (JWT, permissions), décorateurs, filtre d'erreurs
│   │   │   ├── audit/ mail/ prisma/ redis/ health/ config/
│   │   └── test/             Tests E2E
│   └── web/                  React + Vite + Tailwind + shadcn/ui
│       └── src/
│           ├── features/auth/      Pages, AuthProvider, guards de routes, schémas Zod
│           ├── features/account/   Profil, sécurité (sessions, mot de passe, historique)
│           ├── features/spaces/    Accueil des 4 espaces
│           ├── components/         ui/ (shadcn) et layout/
│           └── lib/                Client API (refresh automatique), types
├── infra/nginx/              Reverse proxy + SPA
├── docs/                     Architecture et décisions
├── docker-compose.yml
└── .github/workflows/ci.yml
```

Le service IA (Python / FastAPI) sera ajouté dans `apps/ai` à l'étape 7.

Voir [docs/architecture.md](docs/architecture.md) pour les choix techniques et [docs/api-auth.md](docs/api-auth.md) pour les routes.

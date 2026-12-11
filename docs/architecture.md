# Architecture — fondations et Module A

## Vue d'ensemble

```
Navigateur ──► Nginx (:80) ──┬─► /          SPA React (fichiers statiques)
                             └─► /api/*     API NestJS (:3000) ──┬─► PostgreSQL 16 + pgvector
                                                                 ├─► Redis 7
                                                                 ├─► SMTP (Mailpit en dev)
                                                                 └─► Service IA FastAPI (étape 7)
```

Une seule origine en production : le cookie de refresh est `SameSite=Strict` et aucun CORS n'est nécessaire.
Le frontend ne contient aucun secret ; les clés LLM resteront dans le service IA.

## Multi-tenant

- **Isolation logique par `organization_id`** (base partagée). Chaque session est liée à une organisation active,
  reprise dans le JWT (`org`). Les modules métier filtreront systématiquement sur `user.organizationId`
  issu du jeton — jamais sur une valeur envoyée par le client.
- Rôles à deux portées :
  - **PLATFORM** : `SUPER_ADMIN`, `CANDIDATE` → `users.platform_role_id`, pas d'organisation ;
  - **ORGANIZATION** : `COMPANY_ADMIN`, `RECRUITER`, `HIRING_MANAGER` → `organization_members.role_id`.
  Un même utilisateur peut appartenir à plusieurs organisations (changement d'organisation : Module B).
- Organisation suspendue → connexion et refresh refusés.

## RBAC

- Catalogue unique dans `src/rbac/permissions.ts` (format `ressource:action`), utilisé par le seed **et** par
  `@RequirePermissions(...)`. Les permissions des modules futurs sont déjà déclarées.
- Le JWT ne contient que le rôle ; les permissions sont lues en base et mises en cache Redis 5 min
  (`RbacService.invalidateRole` après modification).
- Guards globaux : `ThrottlerGuard` → `JwtAuthGuard` (tout est privé sauf `@Public()`) → `PermissionsGuard`.

## Authentification

| Élément | Choix | Raison |
|---|---|---|
| Mots de passe | Argon2id (19 MiB, t=2) | Recommandation OWASP |
| Jeton d'accès | JWT HS256, 15 min, iss/aud vérifiés | Stocké en mémoire côté client (pas de localStorage) |
| Refresh token | Opaque `sessionId.secret`, cookie httpOnly `path=/api/auth` | Seul le SHA-256 du secret est stocké |
| Rotation | Nouveau secret à chaque refresh | Rejeu d'un ancien jeton ⇒ session révoquée + audit |
| Délai de grâce | 30 s sur le jeton précédent | Évite les faux positifs (onglets multiples, requêtes concurrentes) |
| Révocation immédiate | Clé Redis `auth:revoked-session:<id>` (TTL = durée du JWT) | Une session fermée rejette aussi ses jetons d'accès encore valides |
| Jetons email | 32 octets aléatoires, stockés hachés, usage unique (24 h / 1 h) | Fuite de la base ≠ fuite des liens |
| Anti-énumération | Vérification Argon2 factice, réponses identiques pour email inconnu | |
| Rate limiting | 120 req/min global, 5 req/min sur les routes sensibles, + `limit_req` Nginx | |

Un changement ou une réinitialisation de mot de passe révoque les sessions et envoie un email d'alerte.

## Schéma (périmètre actuel)

`users`, `organizations`, `organization_members`, `roles`, `permissions`, `role_permissions`, `plans`,
`subscriptions`, `sessions`, `email_verification_tokens`, `password_reset_tokens`, `login_histories`, `audit_logs`.
Les tables des modules suivants (`invitations`, `job_offers`, `resumes`…) arriveront par migrations successives.

Tous les identifiants sont des UUID ; les tables et colonnes sont en `snake_case` (`@@map`/`@map`).

## Limites connues (à traiter dans les étapes suivantes)

- Le stockage du rate limiting NestJS est en mémoire : à passer sur Redis si l'API tourne sur plusieurs instances.
- L'image Docker de l'API embarque `node_modules` complet (prisma + tsx nécessaires au démarrage) ; à affiner.
- La migration initiale doit être générée par vous (`prisma migrate dev --name init`) puis commitée.

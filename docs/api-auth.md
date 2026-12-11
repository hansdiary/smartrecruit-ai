# API — Module A

Préfixe : `/api`. Documentation interactive : `/api/docs` (hors production).

| Méthode | Route | Accès | Description |
|---|---|---|---|
| POST | `/auth/register/company` | public | Crée utilisateur + organisation + adhésion COMPANY_ADMIN + abonnement d'essai |
| POST | `/auth/register/candidate` | public | Crée un compte candidat |
| POST | `/auth/verify-email` | public | `{ token }` |
| POST | `/auth/resend-verification` | public | Réponse identique que l'email existe ou non |
| POST | `/auth/login` | public | Renvoie `accessToken`, `user` ; pose le cookie `sr_refresh` |
| POST | `/auth/refresh` | cookie | Rotation du refresh token |
| POST | `/auth/logout` | connecté | Révoque la session courante |
| POST | `/auth/logout-all` | `sessions:manage` | Révoque toutes les sessions |
| GET | `/auth/me` | connecté | Profil, rôle, organisation, permissions |
| POST | `/auth/forgot-password` | public | Envoie un lien valable 1 h |
| POST | `/auth/reset-password` | public | `{ token, password }` ; révoque les sessions |
| POST | `/auth/change-password` | `profile:update` | Révoque les autres sessions |
| GET | `/auth/sessions` | `sessions:manage` | Sessions actives (`current` signale la session courante) |
| DELETE | `/auth/sessions/:id` | `sessions:manage` | Révoque une de ses sessions |
| GET | `/auth/login-history` | `profile:read` | Paginé (`page`, `pageSize` ≤ 100) |
| PATCH | `/users/me` | `profile:update` | Prénom, nom |
| GET | `/health` | public | Vérifie PostgreSQL et Redis |

Format d'erreur unique :

```json
{ "statusCode": 403, "code": "EMAIL_NOT_VERIFIED", "message": "…", "path": "/api/auth/login", "timestamp": "…", "requestId": "…" }
```

Codes métier : `INVALID_CREDENTIALS`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `ORGANIZATION_SUSPENDED`,
`NO_ACCESS`, `EMAIL_TAKEN`, `TOKEN_INVALID`, `SESSION_INVALID`, `SESSION_REVOKED`, `TOKEN_REUSE`, `FORBIDDEN`,
`VALIDATION_ERROR`.

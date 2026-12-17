# API Books (Express + TypeORM + PostgreSQL)

API REST de gestion de livres, support de l'atelier **Déploiement, CI/CD et tests de pénétration**.

L'API est déployée sur un VPS. La documentation associée se trouve dans `docs/` :

- [Configuration du VPS](docs/01-runbook-vps.md)
- [Déploiement de l'application](docs/02-runbook-deploiement.md)
- [Déploiement automatique](docs/03-runbook-cicd.md)

## Lancer en local

    cp .env.example .env        # puis adapte les valeurs
    docker compose up --build

Au démarrage, le container `api` joue les **migrations** puis le **seed** (idempotent), puis démarre l'API.
L'application est exposée sur http://localhost:7700 (via Nginx).

Les données sont conservées dans le volume `pgdata`. Pour repartir de zéro :

    docker compose down -v

## Comptes de test (créés par le seed)

| Email               | Rôle  | Mot de passe                |
| ------------------- | ----- | --------------------------- |
| `admin@example.com` | admin | `SEED_ADMIN_PASSWORD` du `.env` |
| `user@example.com`  | user  | `SEED_USER_PASSWORD` du `.env`  |

## Essayer

    # Connexion -> récupère un jeton JWT
    curl -s -X POST localhost:7700/auth/login -H "Content-Type: application/json" \
      -d '{"email":"user@example.com","password":"<SEED_USER_PASSWORD>"}'

    # Catégories : publiques
    curl -s localhost:7700/categories

    # Livres : jeton obligatoire
    curl -s localhost:7700/books -H "Authorization: Bearer <token>"

## Voir les données

    docker compose exec db psql -U postgres -d app -c "SELECT email, is_admin FROM users;"

Adminer est disponible sur http://localhost:8080 (serveur `db`, utilisateur `postgres`, base `app`).

# Runbook : déploiement de l'application

Ce document décrit le déploiement manuel de l'API Books sur le VPS, son exploitation et son dépannage. Le serveur est configuré selon le [runbook du VPS](01-runbook-vps.md).

Le dépôt étant public, l'adresse de l'API est remplacée par `<URL_PUBLIQUE>` (forme `http://hote:port`). Elle est transmise séparément, comme les mots de passe.

## Architecture

```
Internet
   │  port public de l'hébergeur
   ▼
Nginx du VPS (port 80)            point d'entrée unique, en-têtes de sécurité
   │  127.0.0.1:7700
   ▼
Nginx en conteneur                routes autorisées, limite de débit sur /auth
   │  réseau Docker
   ▼
API Express (port 3000)           migrations et données initiales au démarrage
   │  réseau Docker
   ▼
PostgreSQL 16 (port 5432)         données dans le volume pgdata
```

| Fichier | Rôle |
| --- | --- |
| `docker-compose.yml` | Définition des conteneurs |
| `default.conf` | Configuration du Nginx en conteneur |
| `deploy/nginx-vps.conf` | Configuration du Nginx du VPS |
| `.env` | Secrets, générés sur chaque machine et jamais commités |

## Choix techniques

- **Exposition minimale :** ni l'API ni la base ne sont joignables directement depuis Internet. Adminer, prévu pour le développement, n'est pas démarré sur le VPS.
- **Limite de débit par visiteur :** le Nginx du VPS transmet l'adresse réelle du client. Sans cela, tous les visiteurs partageraient la même limite.
- **Secrets générés sur le serveur :** ils ne passent ni par Git, ni par un poste de développement.
- **Redémarrage automatique :** les conteneurs utilisent `restart: unless-stopped` et reviennent seuls après un redémarrage du VPS.

## Procédure de déploiement

### 1. Récupération du code

Avec le compte `deploy` (`sudo -iu deploy` depuis `ubuntu`) :

```bash
git clone https://github.com/Khadija-diop/Based-repo-for-deploiement-on-vps.git ~/app
cd ~/app
```

### 2. Création des secrets

Cette opération est réservée à la première installation. La commande ne remplace pas un fichier `.env` existant.

```bash
test -e .env && echo ".env existe déjà" || (
umask 077
cat > .env <<ENV
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SEED_ADMIN_PASSWORD=$(openssl rand -hex 16)
SEED_USER_PASSWORD=$(openssl rand -hex 16)
ENV
)
```

Le fichier n'est lisible que par `deploy` (droits `600`).

`DB_PASSWORD` et les mots de passe `SEED_*` sont pris en compte à la création de la base. Les modifier ensuite dans `.env` ne change pas les valeurs déjà enregistrées.

### 3. Démarrage des conteneurs

```bash
docker compose up -d --build db api nginx
docker compose logs --tail=20 api
curl -i http://127.0.0.1:7700/categories
```

Les logs affichent `Seed terminé` puis `API démarrée`, et la requête renvoie `200` avec quatre catégories.

### 4. Configuration du Nginx du VPS

Avec le compte `ubuntu` :

```bash
sudo apt install -y nginx
sudo cp /home/deploy/app/deploy/nginx-vps.conf /etc/nginx/sites-available/books
sudo ln -sf /etc/nginx/sites-available/books /etc/nginx/sites-enabled/books
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

## Validation

Contrôles réalisés depuis Internet le 16 décembre 2026, avant et après un redémarrage complet du VPS.

| Requête | Code obtenu | Signification |
| --- | --- | --- |
| `GET <URL_PUBLIQUE>/auth` | `200` | L'API est démarrée |
| `GET <URL_PUBLIQUE>/categories` | `200` | La route publique et la base répondent |
| `GET <URL_PUBLIQUE>/books` | `401` | L'accès sans jeton est refusé |
| `GET <URL_PUBLIQUE>/` | `404` | Les routes non prévues ne sont pas exposées |

Après le redémarrage, les conteneurs `db`, `api` et `nginx` sont revenus sans intervention.

## Exploitation

Avec le compte `deploy`, dans `~/app` :

| Besoin | Commande |
| --- | --- |
| État des conteneurs | `docker compose ps` |
| Logs de l'API | `docker compose logs -f --tail=100 api` |
| Redémarrage | `docker compose restart api nginx` |
| Mise à jour | `bash deploy.sh` (voir le [déploiement automatique](03-runbook-cicd.md)) |
| Sauvegarde de la base | `(umask 077; docker compose exec -T db pg_dump -U postgres app > ~/backup-$(date +%F-%H%M).sql)` |

Après une reconstruction manuelle, le conteneur Nginx doit être redémarré, car il conserve l'ancienne adresse du conteneur `api`.

> **Attention :** `docker compose down -v` supprime définitivement la base de données.

### Retour à une version précédente

Après une sauvegarde de la base :

```bash
git log --oneline -5
git checkout <COMMIT>
docker compose up -d --build db api nginx && docker compose restart nginx
```

`git checkout main`, suivi de la même commande Docker, rétablit la version courante. Les migrations déjà appliquées ne sont pas annulées.

## Limite connue

L'API est servie en HTTP : les identifiants et les jetons circulent en clair. Seuls des comptes de test doivent être utilisés tant que HTTPS n'est pas en place, ce qui nécessite un nom de domaine.

## Dépannage

| Symptôme | Action |
| --- | --- |
| `502 Bad Gateway` | Contrôler `docker compose ps` et les logs de `api`, puis redémarrer le conteneur `nginx` |
| `api` redémarre en boucle | Lire ses logs : une variable manque souvent dans `.env` |
| `password authentication failed` | `DB_PASSWORD` a changé après la création de la base : remettre la valeur d'origine |
| Page « Welcome to nginx » | Supprimer `/etc/nginx/sites-enabled/default`, puis recharger Nginx |
| Aucune réponse depuis Internet | Contrôler `sudo ufw status`, `systemctl status nginx` et la redirection de port de l'hébergeur |

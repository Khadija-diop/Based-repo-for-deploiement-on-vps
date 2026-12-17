# Runbook : déploiement automatique

Ce document décrit la mise à jour automatique du VPS à chaque push sur `main`, sa mise en place et son dépannage. Il complète les runbooks du [VPS](01-runbook-vps.md) et du [déploiement manuel](02-runbook-deploiement.md).

Le dépôt étant public, l'adresse et le port sont remplacés par `<HOTE>` et `<PORT_SSH>`.

## Fonctionnement

```
push sur main (ou lancement manuel)
   ▼
GitHub Actions : .github/workflows/deploy.yml
   │  connexion SSH avec le compte deploy
   ▼
VPS : deploy.sh
   1. contrôles : .env présent, branche main, aucun fichier modifié
   2. mise à jour du code
   3. construction de l'image, pendant que l'ancienne version tourne
   4. redémarrage des conteneurs du projet
   5. contrôle de /categories
```

| Situation | Version en ligne | Workflow |
| --- | --- | --- |
| Tout fonctionne | Nouvelle | Vert |
| La construction échoue | Ancienne, sans coupure | Rouge |
| L'API ne répond pas | Ancienne, remise en place par le script | Rouge |

## Choix techniques

### Script `deploy.sh`

| Choix | Raison |
| --- | --- |
| `set -euo pipefail` | Arrêt à la première erreur, y compris une variable absente ou un échec dans un enchaînement de commandes |
| `git merge --ff-only` | Refuse la mise à jour au lieu d'écraser un travail local |
| Construction séparée du redémarrage | Une erreur dans le `Dockerfile` n'interrompt pas le service |
| Redémarrage du conteneur Nginx | Docker ne détecte pas les modifications de `default.conf`, monté en volume |
| Aucun `docker compose down` | Les autres conteneurs ne sont pas arrêtés. Avec `-v`, la base serait supprimée à chaque déploiement |
| `docker image prune` | Supprime les images orphelines, jamais les volumes |
| Code placé dans `main()` | Bash lit toute la fonction avant de l'exécuter : le script peut être modifié par sa propre mise à jour sans risque. La nouvelle version s'applique au déploiement suivant |

### Workflow `deploy.yml`

| Choix | Raison |
| --- | --- |
| Action figée sur un commit | `@master` peut changer à tout moment, et un code modifié aurait accès à la clé SSH |
| `concurrency` | Deux pushs rapprochés ne déploient pas en parallèle |
| Clé SSH dédiée, avec l'option `restrict` | Révocable sans toucher aux accès des administrateurs, sans tunnel ni terminal interactif |
| Empreinte du serveur vérifiée | Le workflow refuse de se connecter à un autre serveur. Elle est calculée à partir de `SSH_KNOWN_HOSTS`, car `ssh-action` ne lit pas ce format |

## Mise en place

Les commandes s'exécutent sur le poste de l'administrateur, à la racine du projet.

### 1. Clé de déploiement

La clé n'a pas de passphrase, car le workflow s'exécute sans intervention humaine.

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/pixelforge_deploy -C "github-actions"
(printf 'restrict '; cat ~/.ssh/pixelforge_deploy.pub) | ssh pixelforge 'sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh && sudo tee -a /home/deploy/.ssh/authorized_keys > /dev/null && sudo chown deploy:deploy /home/deploy/.ssh/authorized_keys && sudo chmod 600 /home/deploy/.ssh/authorized_keys'
```

Contrôle de l'accès, qui doit renvoyer `deploy` puis les conteneurs :

```bash
ssh -i ~/.ssh/pixelforge_deploy -o IdentitiesOnly=yes -p <PORT_SSH> deploy@<HOTE> 'whoami; docker ps --format "{{.Names}}"'
```

### 2. Secrets GitHub

| Secret | Contenu |
| --- | --- |
| `SSH_HOST` | Adresse du VPS |
| `SSH_PORT` | Port SSH public |
| `SSH_USER` | `deploy` |
| `SSH_PRIVATE_KEY` | Clé privée de déploiement |
| `SSH_KNOWN_HOSTS` | Clés publiques du serveur, dont la clé ECDSA |
| `APP_DIR` | `/home/deploy/app` |

Ils se créent dans **Settings → Secrets and variables → Actions**, ou en ligne de commande :

```bash
gh secret set SSH_HOST --body "<HOTE>"
gh secret set SSH_PORT --body "<PORT_SSH>"
gh secret set SSH_USER --body "deploy"
MSYS_NO_PATHCONV=1 gh secret set APP_DIR --body "/home/deploy/app"
gh secret set SSH_PRIVATE_KEY < ~/.ssh/pixelforge_deploy
ssh-keygen -F "[<HOTE>]:<PORT_SSH>" | grep -v '^#' | gh secret set SSH_KNOWN_HOSTS
```

`MSYS_NO_PATHCONV=1` empêche Git Bash de transformer le chemin en chemin Windows.

## Validation

Tests réalisés le 17 décembre 2026 avec des pushs sur `main`.

| Test | Workflow | Résultat |
| --- | --- | --- |
| Ajout d'un livre dans les données initiales | Vert | Le livre « 1984 » est renvoyé par `/books` |
| `Dockerfile` volontairement cassé | Rouge | `construction impossible, l'ancienne version reste en ligne` |
| Annulation de l'erreur avec `git revert` | Vert | L'application répond de nouveau avec le code de `main` |

Captures : [déploiement réussi](screenshots/green.png) et [déploiement bloqué](screenshots/red.png).

## Exploitation

| Besoin | Action |
| --- | --- |
| Déployer | Fusionner une branche dans `main` |
| Relancer un déploiement | Onglet **Actions** → **Run workflow**, ou `gh workflow run deploy.yml` |
| Déployer sans GitHub Actions | Sur le VPS, avec `deploy` : `bash ~/app/deploy.sh` |
| Connaître la version en ligne | Sur le VPS : `sudo -iu deploy git -C app log --oneline -1` |
| Annuler un changement | `git revert <COMMIT>`, puis `git push` |

Relancer un ancien workflow déploie toujours le dernier commit de `main`, et non le commit d'origine de ce workflow.

Le retour à l'ancienne version n'annule pas les migrations de base de données déjà appliquées.

Deux éléments restent gérés à la main sur le VPS :

- **`.env` :** après modification, un déploiement doit être relancé.
- **`deploy/nginx-vps.conf` :** sa copie demande les droits `sudo`, que `deploy` n'a pas (étape 4 du [déploiement manuel](02-runbook-deploiement.md)).

## Compromission de la clé de déploiement

1. Supprimer la ligne `github-actions` de `/home/deploy/.ssh/authorized_keys`.
2. Générer une nouvelle clé et mettre à jour `SSH_PRIVATE_KEY`.
3. Traiter le VPS comme compromis : `deploy` utilise Docker, ce qui donne accès à toute la machine et aux secrets.

## Dépannage

| Message | Action |
| --- | --- |
| `SSH_KNOWN_HOSTS ne contient pas la clé ECDSA` | Réenregistrer ce secret avec toutes les clés du serveur |
| `host key fingerprint mismatch` | La clé du serveur a changé : en vérifier la raison avant de mettre à jour `SSH_KNOWN_HOSTS` |
| `unable to authenticate` | Contrôler l'accès de la clé, puis réenregistrer `SSH_PRIVATE_KEY` |
| `i/o timeout` | Vérifier `SSH_HOST`, `SSH_PORT` et UFW |
| `des fichiers ont été modifiés sur le serveur` | Examiner `git status` et `git diff` sur le VPS, puis reporter le changement dans le dépôt |
| `construction impossible` | Corriger l'erreur Docker affichée dans le workflow ; l'ancienne version est en ligne |
| `déploiement annulé` | Lire les logs de l'API dans le workflow ; l'ancienne version est en ligne |
| `le retour arrière a échoué` | Se connecter au VPS et suivre le dépannage du déploiement manuel |

#!/usr/bin/env bash
#
# Met à jour l'application depuis la branche main et vérifie qu'elle répond.
# En cas d'échec, l'ancienne version reste ou est remise en ligne.


# -e : arrêt à la première erreur
# -u : erreur si une variable n'est pas définie
# pipefail : une erreur au milieu d'un "a | b" n'est pas ignorée
set -euo pipefail

# Dossier du script : il fonctionne donc quel que soit l'endroit d'où on le lance
cd "$(dirname "${BASH_SOURCE[0]}")"

# /categories interroge la base : on contrôle à la fois Nginx, l'API et PostgreSQL
HEALTH_URL="http://127.0.0.1:7700/categories"
HEALTH_TRIES="${HEALTH_TRIES:-30}"
HEALTH_DELAY="${HEALTH_DELAY:-2}"

log() { echo "[deploy] $*"; }
fail() { echo "[deploy] ERREUR : $*" >&2; exit 1; }

# Ne touche qu'aux containers de ce projet (pas de "docker compose down").
# Nginx est redémarré pour relire default.conf et retrouver l'adresse de l'API.
start_app() {
  docker compose up -d db api nginx && docker compose restart nginx
}

wait_healthy() {
  local i
  for ((i = 1; i <= HEALTH_TRIES; i++)); do
    curl -fsS -o /dev/null --max-time 5 "$HEALTH_URL" 2> /dev/null && return 0
    sleep "$HEALTH_DELAY"
  done
  return 1
}

main() {
  # 1. Contrôles avant de toucher à quoi que ce soit
  [[ -f .env ]] || fail "fichier .env absent de $PWD"
  [[ "$(git branch --show-current)" == "main" ]] || fail "le dépôt n'est pas sur la branche main"
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] \
    || fail "des fichiers ont été modifiés sur le serveur (voir git status)"

  # 2. Mise à jour du code, refusée si l'historique local a divergé
  local previous target="${1:-origin/main}"
  previous="$(git rev-parse HEAD)"
  git fetch --quiet origin main
  git merge-base --is-ancestor "$target" origin/main || fail "$target n'est pas sur origin/main"
  git merge --quiet --ff-only "$target" || fail "main a divergé de origin/main"
  log "Version : $(git log -1 --format='%h %s')"

  # 3. Construction : les containers en ligne tournent encore pendant ce temps
  if ! docker compose build api; then
    git reset --quiet --keep "$previous"
    fail "construction impossible, l'ancienne version reste en ligne"
  fi

  # 4. Lancement et vérification
  if start_app && wait_healthy; then
    # Images orphelines uniquement : les volumes, donc la base, sont conservés
    docker image prune -f > /dev/null
    log "Succès : l'application répond"
    return 0
  fi

  # 5. Échec : logs utiles, puis retour à l'ancienne version
  log "L'application ne répond pas :"
  docker compose ps || true
  docker compose logs --tail=40 api nginx || true
  log "Retour à la version ${previous:0:7}"
  git reset --quiet --keep "$previous"
  if docker compose build api && start_app && wait_healthy; then
    fail "déploiement annulé, l'ancienne version est de nouveau en ligne"
  fi
  fail "le retour arrière a échoué : intervention manuelle nécessaire"
}

# Tout est dans main() 
main "$@"
exit

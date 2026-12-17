# Runbook : configuration du VPS

Ce document décrit la configuration du serveur qui héberge l'API Books de Maison Lefèvre et permet de la reproduire sur un VPS neuf. Le déploiement de l'application fait l'objet d'un [second runbook](02-runbook-deploiement.md).

## Serveur

| Élément | Valeur |
| --- | --- |
| Système | Ubuntu 24.04 LTS |
| Ressources | 2 vCPU, 1,9 Go de RAM, 2 Go de swap, 30 Go de disque |
| Réseau | Adresse publique partagée : l'hébergeur redirige un port public vers le port 22 (SSH) et un autre vers le port 80 (HTTP) |
| Services | OpenSSH, UFW, fail2ban, Docker, Nginx |

Le dépôt étant public, l'adresse et les ports sont remplacés par `<HOTE>` et `<PORT_SSH>`. Ces valeurs sont transmises séparément.

## Comptes

| Compte | Usage | Droits |
| --- | --- | --- |
| `ubuntu` | Administration du serveur | `sudo` |
| `deploy` | Exécution de l'application | Groupe `docker`, sans `sudo` |

L'appartenance au groupe `docker` équivaut en pratique à un accès root. L'accès au compte `deploy` doit donc être protégé comme un accès administrateur.

## Mesures de sécurité

| Mesure | Justification |
| --- | --- |
| Connexion SSH par clé uniquement | Rend inefficaces les attaques par mot de passe |
| Connexion root interdite | Les actions d'administration passent par `ubuntu` et `sudo`, qui les journalise |
| Pare-feu fermé par défaut | Seuls les ports 22, 80 et 443 sont joignables |
| fail2ban sur SSH | Bloque pendant 1 heure une adresse après 5 échecs en 10 minutes |
| Mises à jour de sécurité automatiques | Corrige les failles connues sans intervention |
| Compte `deploy` distinct | Sépare l'exploitation de l'application de l'administration |

## Procédure d'installation

### 1. Mise à jour du système

```bash
sudo apt update && sudo apt full-upgrade -y
sudo reboot
```

### 2. Mémoire d'échange

Le swap évite l'interruption d'un build Docker par manque de mémoire.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 3. Accès par clé SSH


```bash
ssh-keygen -t ed25519 -f ~/.ssh/pixelforge_admin -C "admin-vps"
ssh-copy-id -i ~/.ssh/pixelforge_admin.pub -p <PORT_SSH> ubuntu@<HOTE>
```

La clé privée est protégée par une passphrase. Le raccourci `ssh pixelforge` est défini dans `~/.ssh/config` :

```
Host pixelforge
    HostName <HOTE>
    Port <PORT_SSH>
    User ubuntu
    IdentityFile ~/.ssh/pixelforge_admin
    IdentitiesOnly yes
```

La connexion par clé doit être validée avant de désactiver les mots de passe :

```bash
ssh -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no pixelforge
```

### 4. Durcissement de SSH

```bash
sudo tee /etc/ssh/sshd_config.d/00-hardening.conf > /dev/null <<'CONF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
X11Forwarding no
CONF
sudo sshd -t && sudo systemctl restart ssh
```

SSH retient la première valeur lue : le préfixe `00-` rend ce fichier prioritaire sur celui de cloud-init.

Une session reste ouverte pendant l'opération, le temps de valider une nouvelle connexion. En cas d'échec, la suppression du fichier et le redémarrage du service `ssh` rétablissent la configuration d'origine.

### 5. Pare-feu

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 80/tcp comment 'HTTP'
sudo ufw allow 443/tcp comment 'HTTPS'
sudo ufw enable
```

Les règles portent sur les ports internes du VPS, et non sur les ports publics de l'hébergeur. Le port 443 est ouvert en prévision du passage en HTTPS.

Docker contourne UFW pour les ports qu'il publie. Ceux de `docker-compose.yml` sont donc liés à `127.0.0.1`.

### 6. fail2ban

```bash
sudo apt install -y fail2ban python3-systemd
sudo tee /etc/fail2ban/jail.local > /dev/null <<'CONF'
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
CONF
sudo systemctl enable fail2ban
sudo systemctl restart fail2ban
```

Ce réglage suppose que le VPS voit l'adresse réelle des visiteurs, ce qui est le cas ici. Derrière une passerelle qui masque les adresses, un seul blocage couperait l'accès à tous.

### 7. Mises à jour de sécurité automatiques

```bash
sudo apt install -y unattended-upgrades
sudo tee /etc/apt/apt.conf.d/20auto-upgrades > /dev/null <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF
sudo unattended-upgrade --dry-run
```

### 8. Docker

Installation depuis le dépôt officiel :

```bash
sudo apt install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Les logs sont limités à 30 Mo par conteneur pour préserver le disque :

```bash
sudo tee /etc/docker/daemon.json > /dev/null <<'CONF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
CONF
sudo systemctl restart docker
```

### 9. Compte de déploiement

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy
```

## Validation

Contrôles réalisés le 16 décembre 2026, dont les services, le pare-feu et le swap après un redémarrage complet.

| Contrôle | Commande | Résultat |
| --- | --- | --- |
| Accès root et mots de passe | `sudo sshd -T \| grep -E '^(permitrootlogin\|passwordauthentication\|kbdinteractiveauthentication) '` | `no` pour les trois |
| Pare-feu | `sudo ufw status verbose` | Actif, ports 22, 80 et 443 |
| fail2ban | `sudo fail2ban-client status sshd` | Surveillance SSH active |
| Services | `systemctl is-active nginx docker fail2ban` | `active` pour les trois |
| Swap | `free -h` | 2 Go |
| Droits de `deploy` | `sudo -iu deploy docker ps` | Accès à Docker sans `sudo` |

## Exploitation

| Besoin | Commande |
| --- | --- |
| Se connecter | `ssh pixelforge` |
| Autoriser un nouvel administrateur | Ajouter sa clé publique dans `/home/ubuntu/.ssh/authorized_keys` |
| Révoquer un accès | Supprimer la ligne correspondante dans ce même fichier |
| Voir les tentatives SSH | `sudo journalctl -u ssh --since today` |
| Débloquer une adresse | `sudo fail2ban-client set sshd unbanip <IP>` |
| Vérifier le disque | `df -h /` et `sudo docker system df` |

## Dépannage

| Symptôme | Action |
| --- | --- |
| `Permission denied (publickey)` | Vérifier `IdentityFile` sur le poste, puis les droits de `~/.ssh` (`700`) et `authorized_keys` (`600`) sur le VPS |
| `Connection timed out` | Vérifier l'adresse, le port, la règle UFW du port 22 et un éventuel blocage fail2ban |
| Accès SSH perdu | Passer par la console ou le support de l'hébergeur |
| `permission denied` avec Docker | Vérifier que `id deploy` mentionne `docker`, puis rouvrir la session |

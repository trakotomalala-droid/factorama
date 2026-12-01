#!/bin/bash
# FACTORAMA : installation, démarrage, arrêt et mise à jour du serveur du bureau (Mac).
# Lancé par les fichiers .command du dossier « Pour Mac » : personne n'a besoin d'ouvrir ce fichier.
ACTION="${1:-start}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
PORT=$(node -p "try{require('./factorama.config.json').port||8080}catch{8080}" 2>/dev/null || echo 8080)
DATA="$ROOT/data"
LOG="$DATA/factorama.log"
PLIST="$HOME/Library/LaunchAgents/fr.facto.factorama.plist"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

say() { printf '  %s\n' "$*"; }
title() { printf '\n  \033[31m%s\033[0m\n\n' "$*"; }
node_ok() { command -v node >/dev/null 2>&1 && node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)'; }
running() { curl -fs -m 3 "http://127.0.0.1:$PORT/api/setup" >/dev/null 2>&1; }
office_url() { echo "http://$(scutil --get LocalHostName 2>/dev/null | tr 'A-Z' 'a-z').local:$PORT"; }
ips() { for i in en0 en1 en2; do a=$(ipconfig getifaddr $i 2>/dev/null) && echo "http://$a:$PORT"; done; }

wait_up() { for _ in $(seq 1 30); do running && return 0; sleep 0.5; done
  say "FACTORAMA n'a pas démarré. Dernières lignes du journal :"; tail -n 12 "$LOG" 2>/dev/null; return 1; }

start_server() {
  running && { say "FACTORAMA tourne déjà."; return 0; }
  node_ok || { say "Node.js n'est pas installé : lancez d'abord INSTALLER-FACTORAMA."; return 1; }
  mkdir -p "$DATA"
  if [ -f "$PLIST" ]; then launchctl load -w "$PLIST" 2>/dev/null; launchctl start fr.facto.factorama 2>/dev/null
  else nohup node --no-warnings server/start.js >>"$LOG" 2>&1 & fi
  wait_up
}

stop_server() {
  [ -f "$PLIST" ] && launchctl unload "$PLIST" 2>/dev/null
  for p in $(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null); do ps -p "$p" -o comm= | grep -q node && kill "$p"; done
  rm -f "$DATA/factorama.pid"
  for _ in $(seq 1 20); do running || return 0; sleep 0.25; done
}

install() {
  title "Installation de FACTORAMA sur ce Mac"
  # Une seule autorisation macOS suffit : on retire la « quarantaine » des autres fichiers du dossier.
  xattr -dr com.apple.quarantine "$ROOT" 2>/dev/null
  chmod +x "$ROOT"/outils/*.sh "$ROOT"/"Pour Mac"/*.command "$ROOT"/*.sh 2>/dev/null
  say "1/4  Node.js (le moteur de FACTORAMA)..."
  if ! node_ok; then
    say "Node.js n'est pas encore installé. La page de téléchargement va s'ouvrir :"
    say "cliquez sur « macOS Installer (.pkg) », installez-le, puis relancez INSTALLER-FACTORAMA."
    open "https://nodejs.org/fr/download"; return 1
  fi
  say "     OK (version $(node -v))"
  say "2/4  Vérification de FACTORAMA..."
  node --no-warnings server/start.js --check || return 1
  say "3/4  Démarrage automatique (et pas de mise en veille sur secteur : le Mac demande votre mot de passe)..."
  mkdir -p "$DATA" "$HOME/Library/LaunchAgents"
  stop_server
  cat >"$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>fr.facto.factorama</string>
  <key>ProgramArguments</key><array><string>$(command -v node)</string><string>--no-warnings</string><string>$ROOT/server/start.js</string></array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
PL
  osascript -e 'do shell script "pmset -c sleep 0" with administrator privileges' >/dev/null 2>&1 \
    && say "     Mise en veille désactivée sur secteur." || say "     (Veille non modifiée : réglez-la dans Réglages Système > Économie d'énergie.)"
  URL=$(office_url)
  printf '[InternetShortcut]\nURL=%s\n' "$URL" > "$ROOT/FACTORAMA (pour les postes du bureau).url"
  { echo "FACTORAMA : adresse à ouvrir sur chaque ordinateur du bureau"; echo; echo "   $URL"; echo
    echo "Si cette adresse ne s'ouvre pas sur un poste, utilisez :"; ips | sed 's/^/   /'; echo
    echo "Astuce : ouvrez l'adresse dans Chrome, Safari ou Edge, puis ajoutez-la aux favoris."; } > "$ROOT/ADRESSE-FACTORAMA.txt"
  printf '[InternetShortcut]\nURL=http://localhost:%s\n' "$PORT" > "$HOME/Desktop/FACTORAMA.url" 2>/dev/null
  say "4/4  Démarrage... (si le Mac demande d'accepter les connexions entrantes pour « node », cliquez Autoriser)"
  start_server || return 1
  title "C'est prêt !"
  say "Sur ce Mac :               http://localhost:$PORT"
  say "Sur les postes du bureau : $URL"
  ips | while read -r u; do say "                           $u  (si le nom ne marche pas)"; done
  echo; say "Ces adresses sont aussi dans ADRESSE-FACTORAMA.txt, et dans FACTORAMA > Comptes."
  open "http://localhost:$PORT"
}

update() {
  title "Mise à jour de FACTORAMA"
  REPO=$(head -n1 "$ROOT/outils/depot.txt" | tr -d '\r ')
  TMP=$(mktemp -d)
  say "1/4  Téléchargement de la dernière version ($REPO)..."
  curl -fsSL "${FACTORAMA_MAJ_URL:-https://codeload.github.com/$REPO/zip/refs/heads/main}" -o "$TMP/maj.zip" || { say "Téléchargement impossible (Internet coupé ?). Rien n'a été modifié."; return 1; }
  unzip -q "$TMP/maj.zip" -d "$TMP/x"
  SRC=$(find "$TMP/x" -mindepth 1 -maxdepth 1 -type d | head -n1)
  [ -f "$SRC/dist/index.html" ] && [ -f "$SRC/server/start.js" ] || { say "La version téléchargée est incomplète. Rien n'a été modifié."; return 1; }
  say "     Version actuelle $(node -p "require('./package.json').version"), nouvelle version $(node -p "require('$SRC/package.json').version")"
  say "2/4  Arrêt de FACTORAMA et sauvegarde de la base..."
  stop_server
  BK="$DATA/sauvegardes/avant-mise-a-jour-$(date +%Y-%m-%d_%H-%M)"; mkdir -p "$BK"; cp "$DATA"/factorama.db* "$BK"/ 2>/dev/null
  say "     Sauvegarde : $BK"
  say "3/4  Remplacement du programme (vos données ne sont pas touchées)..."
  for d in dist server public src docs outils "Pour Mac"; do [ -d "$SRC/$d" ] && rsync -a --delete "$SRC/$d/" "$ROOT/$d/"; done
  find "$SRC" -mindepth 1 -maxdepth 1 -type f -exec cp {} "$ROOT"/ \;
  chmod +x "$ROOT"/outils/*.sh "$ROOT"/"Pour Mac"/*.command "$ROOT"/*.sh 2>/dev/null
  rm -rf "$TMP"
  say "4/4  Redémarrage..."
  start_server && { title "FACTORAMA est à jour."; open "http://localhost:$PORT"; }
}

case "$ACTION" in
  install) install ;;
  update) update ;;
  stop) stop_server; title "FACTORAMA est arrêté."; say "Pour le relancer : Demarrer-FACTORAMA." ;;
  demo) node_ok || { say "Lancez d'abord INSTALLER-FACTORAMA."; exit 1; }
        (sleep 5; open "http://localhost:8081") & exec node --no-warnings server/seed.js ;;
  *) start_server && { title "FACTORAMA est lancé."; say "Sur les postes du bureau : $(office_url)"; open "http://localhost:$PORT"; } ;;
esac; exit $?  # sur la même ligne : la mise à jour peut remplacer ce fichier pendant qu'il tourne

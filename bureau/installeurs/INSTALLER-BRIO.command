#!/bin/bash
# Installe Brio sur ce Mac : copie dans Applications, autorisation, lancement.
# Double-clic (la première fois : clic droit > Ouvrir).
cd "$(dirname "$0")/fichiers" 2>/dev/null || cd "$(dirname "$0")"
echo ""
echo "  Installation de Brio, le compagnon de FACTORAMA"
echo "  ------------------------------------------------"
if [ ! -d "Brio.app" ]; then echo "  Brio.app est introuvable à côté de ce fichier. Dézippez d'abord le dossier en entier."; read -n 1 -s -r -p "  Appuyez sur une touche pour fermer."; exit 1; fi
ARCH_APP=$(file "Brio.app/Contents/MacOS/Brio" | grep -q arm64 && echo arm64 || echo x86_64)
ARCH_MAC=$(uname -m)
if [ "$ARCH_APP" = "arm64" ] && [ "$ARCH_MAC" != "arm64" ]; then
  echo "  Ce Mac a un processeur Intel : prenez plutôt le dossier « Brio-Mac-Intel »."; read -n 1 -s -r -p "  Appuyez sur une touche pour fermer."; exit 1
fi
osascript -e 'quit app "Brio"' >/dev/null 2>&1; sleep 1
rm -rf "/Applications/Brio.app"
ditto "Brio.app" "/Applications/Brio.app" || { echo "  Impossible de copier dans Applications."; read -n 1 -s -r -p "  Appuyez sur une touche pour fermer."; exit 1; }
# L'application n'est pas signée par Apple : on la marque comme sûre sur ce Mac seulement.
xattr -cr "/Applications/Brio.app"
codesign --force --deep --sign - "/Applications/Brio.app" >/dev/null 2>&1
echo "  Brio est installé dans Applications. Je le lance !"
echo "  Au premier lancement, tapez l'adresse de FACTORAMA (par exemple http://factorama:8080)."
open "/Applications/Brio.app"
sleep 2
echo ""; echo "  C'est terminé, vous pouvez fermer cette fenêtre."

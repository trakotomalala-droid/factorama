# Installer FACTORAMA sur le serveur du bureau

FACTORAMA tourne **uniquement sur le réseau de Facto**. Les comptes, les briefs, le chat, les temps et les fichiers
restent sur l'ordinateur serveur du bureau. Rien ne passe par Internet.

## 1. Ce qu'il faut

- Un ordinateur toujours allumé au bureau (Windows, Mac ou Linux) : c'est « le serveur ».
- **Node.js 22 LTS** (version 22.13 ou plus récente) : <https://nodejs.org> → bouton « LTS ». Installation par défaut.
- Aucun autre logiciel, aucun abonnement.

## 2. Installer

1. Copiez le dossier `factorama` sur le serveur, par exemple dans `C:\FACTORAMA` (le zip contient déjà l'application construite).
2. Double-cliquez sur **`Lancer-FACTORAMA.bat`** (Windows) ou lancez `./lancer-factorama.sh` (Mac / Linux).
3. La fenêtre affiche les adresses, par exemple :

   ```
   FACTORAMA est lancé.
   Sur ce poste :        http://localhost:8080
   Sur le réseau Facto : http://192.168.1.20:8080
   ```

4. Sur chaque poste du bureau, ouvrez **l'adresse « réseau Facto »** dans Chrome, Edge ou Firefox (ajoutez-la aux favoris).

> Windows peut demander d'autoriser Node.js dans le pare-feu : cochez **Réseaux privés** uniquement et validez.

## 3. Premier lancement

- La première personne qui ouvre FACTORAMA crée le compte du **directeur de création** (administrateur).
- Il crée ensuite le compte de chacun dans **Comptes** : un mot de passe provisoire est affiché, à donner à la personne.
  Elle choisit son propre mot de passe à sa première connexion. Personne ne peut créer de compte seul.

## 4. Démonstration (présentation)

Pour montrer FACTORAMA avec une agence fictive déjà remplie (briefs, chat, temps, absences) :

```
npm run demo
```

- Comptes : `mika@facto.demo` (DC), `hanta@facto.demo`, `fanja@facto.demo` (commerciales), `rivo@facto.demo`, `lalaina@facto.demo`, `andry@facto.demo` (créas). Mot de passe : **demo1234**.
- La démo vit dans un dossier à part (`data-demo`) : vos vraies données ne sont jamais touchées.
- Elle repart à neuf, datée du jour, à chaque lancement. Pour garder ce qui a été fait pendant la présentation : `npm run demo -- --keep`.
- Arrêtez la démo (Ctrl+C) avant de lancer la vraie version : les deux utilisent le même port.

## 5. Réglages (facultatif)

Créez un fichier `factorama.config.json` à la racine du dossier :

```json
{
  "port": 8080,
  "projectsDir": "D:/Projets Facto",
  "maxUploadMb": 4096
}
```

- `projectsDir` : où sont créés les dossiers projet `AAAA-MM_CLIENT_Projet/JPEG, MONTAGE, SOURCE` (un disque ou un NAS du bureau).
- `dataDir` : où sont la base et les sauvegardes (par défaut `data`).
- `port` : à changer si 8080 est déjà pris.

## 6. Démarrage automatique (Windows)

`Win + R` → `shell:startup` → placez-y un raccourci vers `Lancer-FACTORAMA.bat`. FACTORAMA démarre avec la session.

## 7. Sauvegardes

- Chaque jour, FACTORAMA copie sa base dans `data/sauvegardes/` (30 jours gardés).
- Les fichiers supprimés dans l'app ne sont jamais détruits : ils partent dans `data/corbeille/`.
- Pour une vraie sécurité, copiez régulièrement les dossiers `data` et `projectsDir` sur un disque externe ou le NAS.

## 8. Sécurité

- Accessible seulement depuis le réseau du bureau. **N'ouvrez pas le port 8080 sur la box Internet.**
- Mots de passe chiffrés (scrypt), sessions personnelles, verrouillage après 8 essais ratés, protection contre les requêtes forgées.
- Aucune ressource externe chargée (polices, GIF, images : tout est local).

## 9. Mettre à jour

Arrêtez FACTORAMA (fermez la fenêtre), remplacez le dossier par la nouvelle version **en gardant `data` et `factorama.config.json`**, relancez.

## 10. En cas de souci

| Symptôme | Solution |
| --- | --- |
| « Node.js 22.13 ou plus récent » | Installez Node.js LTS depuis nodejs.org |
| La page ne s'ouvre pas depuis un autre poste | Vérifiez le pare-feu (réseau privé autorisé) et l'adresse IP affichée |
| « address already in use » | Une autre instance tourne déjà, ou changez `port` |
| Mot de passe oublié | Le DC en donne un provisoire depuis **Comptes** |

Vérification rapide : `npm run check`.

---

Pour les développeurs : `npm install`, puis `npm start` (serveur) et `npm run dev` (interface avec rechargement), `npm run build` pour reconstruire `dist/`.

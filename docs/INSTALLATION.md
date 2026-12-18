# Installer FACTORAMA au bureau (guide pas à pas)

**Le principe.** Un seul ordinateur du bureau fait tourner FACTORAMA : c'est « le serveur ». Les comptes, briefs,
messages, temps et fichiers restent dessus, rien ne part sur Internet. Tous les autres ouvrent simplement
FACTORAMA **dans leur navigateur** (Chrome, Edge, Safari, Firefox), avec une adresse à mettre en favori.
Rien à installer sur leurs ordinateurs.

Comptez 15 minutes. Aucune connaissance technique nécessaire : tout se fait en double-cliquant.

---

## Étape 1. Choisir l'ordinateur serveur

- Un ordinateur qui **reste allumé** pendant les heures de bureau (un PC fixe de préférence, branché au réseau par câble si possible).
- Windows 10 ou 11 (ou un Mac, voir l'étape 8).
- La session doit rester ouverte : vous pouvez verrouiller l'écran (touches `Windows + L`), mais ne vous déconnectez pas.
- Inutile qu'il soit puissant : FACTORAMA est très léger.

## Étape 2 (conseillé). Donner un nom simple à l'ordinateur

Pour que l'adresse soit facile à retenir (`http://factorama:8080` plutôt qu'une suite de chiffres) :

1. Menu Démarrer → **Paramètres** → **Système** → **Informations système** (tout en bas).
2. Cliquez sur **Renommer ce PC**, tapez `factorama`, validez.
3. Redémarrez l'ordinateur quand Windows le propose.

## Étape 3. Copier FACTORAMA sur le serveur

1. Copiez le fichier `factorama-v1.8.zip` sur le serveur (clé USB, e-mail…).
2. **Clic droit sur le zip → Propriétés**. En bas, cochez **Débloquer** si la case existe, puis OK.
   (Ça évite les messages d'avertissement de Windows à l'étape suivante.)
3. Clic droit sur le zip → **Extraire tout…** → tapez `C:\` comme destination → **Extraire**.
4. Vous obtenez le dossier `C:\FACTORAMA` (gardez-le là : pas sur le Bureau, pas dans OneDrive).

## Étape 4. Installer (un double-clic)

1. Ouvrez `C:\FACTORAMA` et double-cliquez sur **`INSTALLER-FACTORAMA`**.
2. Une fenêtre noire s'ouvre et fait tout toute seule, en 5 étapes :
   1. installe **Node.js** (le moteur de FACTORAMA) s'il manque, en 1 à 2 minutes ;
   2. vérifie que tout est en ordre ;
   3. ouvre FACTORAMA **au réseau du bureau uniquement** et empêche la mise en veille sur secteur ;
   4. règle le **démarrage automatique** (sans fenêtre) et crée un raccourci **FACTORAMA** sur le Bureau ;
   5. démarre FACTORAMA et l'ouvre dans le navigateur.
3. Windows demande une ou deux fois **« Voulez-vous autoriser cette application à apporter des modifications ? »** :
   répondez **Oui** à chaque fois.
4. À la fin, la fenêtre affiche **l'adresse à donner à l'équipe**, par exemple `http://factorama:8080`.
   Elle est aussi écrite dans le fichier `C:\FACTORAMA\ADRESSE-FACTORAMA.txt`.

> Si Windows affiche « Windows a protégé votre ordinateur » : cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.

## Étape 5. Créer le compte de Mika (directeur de création)

1. Dans la page qui s'est ouverte, FACTORAMA demande de créer le **premier compte** : c'est celui de Mika, l'administrateur.
2. Mika crée ensuite le compte de chaque personne dans **Comptes** → **Nouveau compte**.
   Un mot de passe provisoire s'affiche (bouton **Copier**) : donnez-le à la personne, elle choisira le sien à sa première connexion.
3. Toujours dans **Comptes**, la carte **« Adresse à donner à l'équipe »** rappelle l'adresse, avec un bouton **Copier**.

## Étape 6. Sur chaque ordinateur du bureau

1. Ouvrez le navigateur (Chrome, Edge, Safari ou Firefox).
2. Tapez l'adresse **en entier**, avec `http://` au début, par exemple `http://factorama:8080`.
3. Ajoutez-la aux favoris : `Ctrl + D` (Windows) ou `Cmd + D` (Mac). C'est tout.

Plus rapide : copiez le raccourci `FACTORAMA (pour les postes du bureau)` du dossier `C:\FACTORAMA` sur le Bureau de chacun.

> Si le nom ne marche pas sur un poste (souvent un Mac ou un téléphone), utilisez l'adresse en chiffres affichée juste
> en dessous (par exemple `http://192.168.1.20:8080`). Pour qu'elle ne change jamais, demandez à la personne qui gère la
> box Internet de « réserver l'adresse IP » du serveur : c'est un réglage de 2 minutes dans la box.

### Brio sur le bureau (conseillé pour les créas)

Brio peut rester en permanence en bas à gauche de l'écran, par-dessus Illustrator, InDesign ou Photoshop :
il annonce les nouveaux briefs, les messages et les notifications, et un clic ouvre FACTORAMA au bon endroit.

1. Prenez le bon dossier : `Brio-Mac-AppleSilicon` (Mac avec puce M1, M2, M3…), `Brio-Mac-Intel` (Mac avec
   processeur Intel) ou `Brio-Windows`. Pour savoir sur Mac : menu Pomme > À propos de ce Mac.
2. Windows : double-cliquez sur `INSTALLER-BRIO.bat`. Mac : ouvrez le Terminal, tapez `bash ` puis glissez
   `INSTALLER-BRIO.command` dans la fenêtre et appuyez sur Entrée (ne pas ouvrir `Brio.app` directement).
3. Tapez l'adresse de FACTORAMA (la même que dans le navigateur), puis connectez-vous.

Brio se lance ensuite tout seul au démarrage. Clic droit sur lui pour le menu (le ramener en bas à gauche, le cacher,
quitter). Les applications se fabriquent avec `npm install` puis `npm run paquets` dans le dossier `bureau/`.

## Étape 7. Au quotidien : rien à faire

FACTORAMA démarre tout seul avec l'ordinateur serveur. Dans `C:\FACTORAMA`, quatre boutons si besoin :

| Fichier | Quand l'utiliser |
| --- | --- |
| **Demarrer-FACTORAMA** | FACTORAMA ne répond plus, ou après l'avoir arrêté |
| **Arreter-FACTORAMA** | Avant d'éteindre le serveur pour une maintenance (facultatif) |
| **Mettre-a-jour-FACTORAMA** | Quand une nouvelle version est annoncée (voir étape 9) |
| **Lancer-DEMO** | Pour présenter FACTORAMA avec une agence fictive déjà remplie |

**La démo** s'ouvre sur `http://localhost:8081` (comptes `mika@facto.demo`, `hanta@facto.demo`, `rivo@facto.demo`…,
mot de passe `demo1234`). Elle est complètement séparée des vraies données et peut tourner en même temps.
Fermez sa fenêtre pour l'arrêter.

## Étape 8. Si le serveur est un Mac

Même principe, avec les fichiers du dossier **`Pour Mac`** :

1. Décompressez le zip dans votre dossier personnel (par exemple `/Users/vous/FACTORAMA`), pas dans Téléchargements.
2. Dans `Pour Mac`, double-cliquez sur **`INSTALLER-FACTORAMA.command`**.
3. La première fois, macOS affiche **« Apple n'a pas pu confirmer que… ne contenait pas de logiciel malveillant »**.
   C'est normal : FACTORAMA est fait maison, il n'est pas enregistré auprès d'Apple. Cliquez sur **Terminé** (surtout pas « Placer dans la corbeille »), puis :
   1. Menu Pomme  → **Réglages Système** → **Confidentialité et sécurité**.
   2. Descendez jusqu'à la rubrique **Sécurité** : une ligne indique que « INSTALLER-FACTORAMA.command » a été bloqué.
      Cliquez sur **Ouvrir quand même**, puis tapez votre mot de passe du Mac (ou Touch ID).
   3. Double-cliquez de nouveau sur `INSTALLER-FACTORAMA.command` et choisissez **Ouvrir quand même** dans la fenêtre qui apparaît.
4. **C'est la seule fois.** L'installateur débloque lui-même tous les autres fichiers du dossier (Démarrer, Arrêter, Mettre à jour, Démo) :
   ils s'ouvriront ensuite d'un simple double-clic.
5. Si Node.js manque, la page de téléchargement s'ouvre : prenez **« macOS Installer (.pkg) »**, installez-le, puis relancez l'installateur.
6. Le Mac peut demander votre mot de passe (pour la mise en veille) et d'**autoriser les connexions entrantes** pour « node » : acceptez.
7. L'adresse pour l'équipe ressemble à `http://nom-du-mac.local:8080`.

## Étape 9. Les mises à jour

Le programme de FACTORAMA est conservé sur GitHub. Quand une amélioration est prête :

1. Double-cliquez sur **`Mettre-a-jour-FACTORAMA`** sur le serveur.
2. Il télécharge la dernière version, **sauvegarde la base**, remplace le programme, puis redémarre. Une minute environ.

Vos données (`data`, dossiers projet, réglages) ne sont **jamais** modifiées ni envoyées : la mise à jour ne fait que
télécharger le programme. Une copie de la base est faite avant chaque mise à jour dans `data\sauvegardes`.

## Étape 10. Sauvegardes

- Chaque jour, FACTORAMA copie sa base dans `C:\FACTORAMA\data\sauvegardes` (30 jours gardés).
- Les fichiers supprimés dans l'application partent dans `data\corbeille`, jamais détruits.
- Pour être tranquille, copiez une fois par semaine le dossier `C:\FACTORAMA\data` sur un disque externe ou le NAS.

## En cas de souci

| Ce que vous voyez | Ce qu'il faut faire |
| --- | --- |
| « Le serveur FACTORAMA ne répond pas » sur un poste | Vérifiez que le serveur est allumé, puis double-cliquez sur **Demarrer-FACTORAMA** sur le serveur |
| La page ne s'ouvre que sur le serveur, pas sur les autres postes | Relancez **INSTALLER-FACTORAMA** et répondez **Oui** aux autorisations. Essayez l'adresse en chiffres |
| L'adresse avec le nom ne marche pas | Utilisez l'adresse en chiffres (dans `ADRESSE-FACTORAMA.txt` ou dans **Comptes**) |
| Mot de passe oublié | Mika en donne un provisoire depuis **Comptes** (icône clé) |
| Autre chose | Le journal est dans `C:\FACTORAMA\data\factorama.log` : envoyez-le, il dit ce qui s'est passé |

## Sécurité, en bref

- FACTORAMA n'est joignable **que depuis le réseau du bureau**. N'ouvrez jamais le port 8080 sur la box Internet.
- Un compte par personne ; seul Mika crée les comptes. Mots de passe chiffrés, verrouillage après 8 essais ratés.
- Aucune ressource externe : polices, images, GIF, tout est sur le serveur.
- Seule sortie vers Internet : le serveur **lit** le flux public de Creapills une fois par heure (actu créa). Il ne fait que télécharger, rien n'est envoyé. On peut la couper dans **Comptes > L'actu créa automatique**.

## Réglages avancés (facultatif)

Créez `C:\FACTORAMA\factorama.config.json` pour changer le port ou l'emplacement des dossiers projet (par exemple sur le NAS) :

```json
{ "port": 8080, "projectsDir": "D:/Projets Facto", "maxUploadMb": 4096 }
```

Puis **Arreter-FACTORAMA** et **Demarrer-FACTORAMA**. Si vous changez le port, relancez **INSTALLER-FACTORAMA** pour mettre à jour le pare-feu.

---

Pour les développeurs : `npm install`, `npm start` (serveur), `npm run dev` (interface avec rechargement), `npm run build`
pour reconstruire `dist/` (le dossier `dist/` est versionné : le serveur du bureau n'a besoin que de Node.js).

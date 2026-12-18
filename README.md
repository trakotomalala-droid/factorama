# FACTORAMA

Application interne de **briefs créatifs** de l'agence Facto, hébergée sur le **serveur local du bureau** (aucune donnée sur Internet).

- **Commerciaux** : Speed brief (une page), brief tactique, stratégique, campagne (TV, radio, KV, digital, event, goodies…) ou sur mesure ; choix des créas avec leur charge et un calendrier ; **brief oral obligatoire** (date, heure, lieu) avec rappel ; carnet clients (logos, contacts).
- **Créas** : tableau et planning personnels, dossier projet créé sur le serveur (`JPEG / MONTAGE / SOURCE`), tâches avec bouton **Terminé**, chrono en pause / reprise par projet.
- **Direction** (directeur de création et comptes Direction) : pilotage du studio, contrôle de tous les briefs, comptes, rapport mensuel (CSV / PDF), **rapport de fin de projet en PDF**.
- **Équipe** : chat avec emoji, autocollants Brio et GIF locaux, statuts de présence, congés, **rapport de temps quotidien à 17 h** à copier dans Furious.
- **À la une** : actus de l'agence, actu créa automatique (flux Creapills lu toutes les heures par le serveur, bouton « En savoir plus »), événements, Secret Santa, anniversaires, badges du mois.
- **Brio**, la mascotte animée : réagit aux événements, grossit et compte les nouveautés, fait la sieste, et son grand écran (clic droit) propose des raccourcis et un **Pong** contre lui ou entre collègues. Sons générés dans le navigateur.

**Nouveautés v2.5 (Brio)** : nouvelle voix douce « Bulle » et interrupteur « Voix de Brio » séparé des sons des notifications ; niveau d'animation (Discret, Normal, Animé) et « Ne pas déranger quand je travaille » ; accessoires en 3D (tasse de café, multiprise et recharge affichée sur son écran, table et assiette, casque et notes de musique) ; vol aux réacteurs bleus avec fumée ; promenade ; un Brio à soi (petit nom, caractère, humeur de la journée, carnet de souvenirs, manies, accessoires gagnés tous les 25 briefs livrés).

**Nouveautés v2.0** : une carte = un projet. Cartes vivantes qui changent de couleur à l'approche de la deadline, urgences en grand et en haut, lignes colorées par catégorie, carte ouverte avec chrono par tâche (pause automatique à la fermeture), dossier de livraison sur le serveur, validation et modifs par tâche avec historique, chat du projet, boucle de personnes par projet, nouveau rôle « Responsable trafic » avec son tableau d'attribution, chrono de la journée et alertes d'horaires pour la direction, tournages comptés automatiquement, Brio plus malin (pause de midi, reprise à 13 h 30, conseils, tenues de saison, petits numéros).

**Nouveautés v1.9** : cartes projet épurées, recherche éclair (Ctrl + K), glisser-déposer dans « Mon tableau », alertes de Brio qui ne cachent plus l'écran, visite guidée, raccourcis clavier (touche ?), chrono flottant, chiffres animés avec tendance, planning groupé par jour.

**Installation au bureau : double-cliquez sur `INSTALLER-FACTORAMA` (Windows) ou `Pour Mac/INSTALLER-FACTORAMA.command`.** Guide pas à pas : [docs/INSTALLATION.md](docs/INSTALLATION.md). Démo : `Lancer-DEMO` (http://localhost:8081).

Stack : Node.js 22 (http + SQLite intégrés, aucune dépendance serveur), React 19 + Vite. Licence MIT.

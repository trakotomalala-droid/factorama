# FACTORAMA

Application interne et open source de **création de briefs** pour l'agence Facto.
Les commerciaux rédigent des briefs clairs et complets, les créas les reçoivent dans leur propre tableau,
créent le dossier projet en un clic et livrent leur travail.

## Ce que fait FACTORAMA

**Côté commercial**
- Un brief guidé en 5 étapes : projet et client, type de demande (visuel digital, print, script vidéo, script radio),
  détails techniques qui s'adaptent au type, message et contexte, puis créas destinataires et deadline.
- Une jauge de complétude : le brief ne part pas tant qu'il manque une information indispensable.
- La charte graphique du client : en fichier joint ou en lien (site, Drive, chemin sur le serveur).
- Le choix du ou des créas qui vont travailler sur le brief.
- Une alerte immédiate quand un créa demande un **brief oral**.
- La validation des livraisons, ou une demande de retouche (V2, V3…).

**Côté créa**
- Un tableau personnel : chaque créa ne voit que les briefs qui lui sont adressés.
- **Démarrer le projet** crée le dossier `AAAA-MM_CLIENT_Projet/` avec `JPEG`, `MONTAGE` et `SOURCE`.
  Les fichiers du client, la charte et le brief y sont rangés d'office.
- Dépôt par glisser-déposer, ou par lien pour les gros fichiers.
- Le bouton **Brief oral** sur chaque projet prévient la commerciale tout de suite.
- **Livrer** envoie le contenu de `JPEG` en validation.

**Pour tout le monde** : un fil de discussion par brief, des notifications, et une mascotte qui donne des astuces
et fête les bonnes nouvelles (son design définitif arrive bientôt).

## Essayer

L'application en ligne fonctionne tout de suite en **mode démo** : on choisit une personne fictive
(commerciale ou créa) et on clique partout. Les données restent dans le navigateur.

Pour travailler à plusieurs, branchez une base Supabase gratuite : suivez [docs/SUPABASE.md](docs/SUPABASE.md).

## Hébergement 100 % gratuit

| Brique | Service | Coût |
| --- | --- | --- |
| Site web | GitHub Pages | Gratuit |
| Comptes, base de données, fichiers, temps réel | Supabase, offre Free | Gratuit |
| Code | GitHub | Gratuit |

## Développer en local

```bash
npm install
npm run dev          # http://localhost:5173, en mode démo
```

Pour utiliser Supabase en local, copiez `.env.example` en `.env.local` et remplissez les deux valeurs.

## Organisation du code

```
src/
  lib/constants.js   types de demande, formats, statuts : on ajoute un format ici
  lib/actions.js     les gestes métier (envoyer, démarrer, livrer, brief oral…)
  lib/demo.js        mode démo (stockage navigateur)
  lib/supabase.js    mode partagé (Supabase)
  views/             écrans : tableau commercial, nouveau brief, clients, tableau créa, dossiers
  components/        fiche brief, dossier projet, notifications, mascotte
supabase/schema.sql  tables, sécurité, stockage et temps réel
```

Stack : React 19, Vite, Supabase. Licence MIT.

## Feuille de route

- Design définitif de la mascotte et logo FACTORAMA
- Téléchargement d'un dossier projet complet en .zip
- Export PDF du brief
- Tableau de charge pour la direction
- Modèles de brief par client

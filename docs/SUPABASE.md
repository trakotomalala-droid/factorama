# Brancher FACTORAMA sur Supabase (gratuit, environ 10 minutes)

Sans Supabase, FACTORAMA tourne en **mode démo** : chacun voit ses propres données dans son navigateur.
Pour que les commerciaux et les créas travaillent **ensemble** (comptes, briefs partagés, fichiers, notifications),
on branche une base Supabase. L'offre gratuite suffit largement pour tester avec l'équipe.

## 1. Créer le projet Supabase

1. Allez sur <https://supabase.com> et créez un compte gratuit (connexion avec GitHub possible).
2. Cliquez sur **New project**.
   - Nom : `factorama`
   - Mot de passe de la base : générez-le et gardez-le de côté.
   - Région : **West EU (Paris)** ou la plus proche.
   - Offre : **Free**.
3. Attendez une minute que le projet soit prêt.

## 2. Créer les tables

1. Dans le menu de gauche : **SQL Editor** → **New query**.
2. Copiez tout le contenu du fichier [`supabase/schema.sql`](../supabase/schema.sql) et collez-le.
3. Cliquez sur **Run**. Le message « Success. No rows returned » indique que tout est en place.

## 3. Régler la connexion

Dans **Authentication** → **URL Configuration** :

- **Site URL** : l'adresse de l'application, par exemple `https://VOTRE-COMPTE.github.io/factorama/`
- **Redirect URLs** : ajoutez la même adresse.

Pour une phase de test, vous pouvez simplifier l'inscription : **Authentication** → **Sign In / Providers** → **Email**,
et décochez **Confirm email**. Sinon, chaque personne reçoit un e-mail de confirmation à l'inscription
(l'offre gratuite limite le nombre d'e-mails envoyés par heure).

## 4. Donner les clés à l'application

1. Dans Supabase : **Project Settings** → **API** (ou **Data API**). Copiez :
   - **Project URL** (ex. `https://abcdxyz.supabase.co`)
   - la clé **anon public** (ou **publishable**). Elle est faite pour être visible dans un site web : la sécurité
     est assurée par les règles d'accès créées à l'étape 2.
2. Sur GitHub, dans le dépôt `factorama` : **Settings** → **Secrets and variables** → **Actions** → onglet **Variables** →
   **New repository variable**, deux fois :
   - `SUPABASE_URL` = l'adresse du projet
   - `SUPABASE_ANON_KEY` = la clé anon
3. Onglet **Actions** du dépôt → **Mise en ligne (GitHub Pages)** → **Run workflow**.
   Deux minutes plus tard, l'application en ligne utilise Supabase.

## 5. Inviter l'équipe

Chaque personne ouvre l'application, clique sur **Créer un compte**, indique son nom et choisit
**Je suis commercial(e)** ou **Je suis créa**.

Une fois toute l'équipe inscrite, fermez les inscriptions pour que personne d'autre ne puisse créer de compte :
**Authentication** → **Sign In / Providers** → désactivez **Allow new users to sign up**.
Pour ajouter quelqu'un plus tard : **Authentication** → **Users** → **Invite user**.

Pour changer le rôle de quelqu'un : **Table Editor** → table `profiles` → colonne `role`
(`commercial`, `crea` ou `admin`).

## Limites de l'offre gratuite (à connaître)

| Limite | Valeur | Ce que ça change |
| --- | --- | --- |
| Stockage de fichiers | 1 Go au total | Suffisant pour les JPEG et les fichiers clients. Pour les gros fichiers de montage, utilisez le bouton **Lien** (serveur, Drive, WeTransfer). |
| Taille d'un fichier | 50 Mo | Même conseil : un lien pour les PSD ou vidéos lourds. |
| Base de données | 500 Mo | Des milliers de briefs. |
| Mise en pause | après 7 jours sans aucune activité | Il suffit de rouvrir le projet dans Supabase pour le relancer. |

Les valeurs exactes peuvent évoluer : voir <https://supabase.com/pricing>.
Si la direction décide d'investir plus tard, il suffit de passer le projet Supabase en offre payante :
rien ne change dans l'application.

# Triply — phase 1 (fondations)

Application de voyage IA + sociale. Mobile (iPhone, Android) et web à partir d'un seul code.

```
app/        Application Expo (React Native + TypeScript, expo-router)
supabase/   Base de données Postgres : schéma, règles de confidentialité, tests, fonctions serveur
```

## Ce qui fonctionne (phase 1)

| Parcours | État |
|---|---|
| Inscription, connexion, mot de passe oublié, déconnexion | ✅ code prêt |
| 5 onglets : Accueil, Explorer, Créer, Mes voyages, Profil | ✅ |
| Profil : nom, identifiant, bio, profil privé | ✅ |
| Photo de profil : galerie/fichiers, appareil photo, recadrage carré (zoom/déplacement), aperçu circulaire, compression JPEG, suppression, initiales par défaut | ✅ |
| Créer un voyage (brouillon), une ou plusieurs étapes, dates → journées, visibilité | ✅ (le questionnaire IA arrive en phase 2) |
| Mes voyages : à venir / en cours / passés / brouillons | ✅ |
| Recherche de voyageurs, demandes d'amis, abonnements, blocage, signalement | ✅ |
| Enregistrer le voyage d'un autre (♡) + classement automatique par continent | ✅ |
| Suppression du compte (RGPD) et de toutes ses données | ✅ fonction serveur |
| Règles de confidentialité dans la base (public / amis / privé, profil privé, blocages, tableaux) | ✅ **27 tests automatisés** |

**Ce qui a été testé :** les 27 tests des règles de confidentialité sur une vraie base Postgres 16, la vérification TypeScript, la compilation complète de l'app, et l'affichage des écrans de connexion et d'inscription au format iPhone (navigateur).
**Pas encore testé :** les écrans après connexion avec un vrai projet Supabase, et les vrais téléphones. Cela demande la mise en ligne ci-dessous.

## Mise en route (une seule fois)

1. **Supabase** (offre gratuite) : créer un projet sur supabase.com.
2. Dans *SQL Editor*, exécuter dans l'ordre les fichiers de `supabase/migrations/`.
   Ou, avec la CLI : `supabase link` puis `supabase db push`.
3. Déployer la fonction de suppression de compte : `supabase functions deploy delete-account`.
4. Dans `app/`, copier `.env.example` en `.env`, puis renseigner l'URL du projet et la clé **anon** (publique).
   Ne jamais mettre la clé `service_role` dans l'app.
5. `cd app && npm install && npx expo start`, puis scanner le QR code avec l'app **Expo Go** (iPhone ou Android).

## Tests

```
npm install
npm run test:db          # nécessite un Postgres local (PGHOST, PGUSER)
cd app && npm run typecheck
```

## Règle centrale de confidentialité

`can_see_owner_content(lecteur, propriétaire, visibilité)` (dans `supabase/migrations/…_privacy.sql`) :

- le propriétaire voit toujours son contenu ;
- un blocage, dans un sens ou dans l'autre, masque tout ;
- `private` : visible par personne d'autre ; `friends` : amis acceptés uniquement ;
- `public` : tout le monde, sauf si le profil est privé : dans ce cas, seulement les amis et les abonnés acceptés.

Cette règle est appliquée par la base à chaque lecture : fil, recherche, favoris, tableaux et (en phase 2) données envoyées à l'IA.
Un tableau public ne rend jamais visible un voyage privé ou réservé aux amis.

## Points restant ouverts

- Rédiger les textes des **CGU et de la politique de confidentialité** (la case à cocher existe, mais pas encore les documents).
- Les sélecteurs de date sont pour l'instant des champs texte (AAAA-MM-JJ). Un vrai calendrier arrive en phase 2.
- Les couvertures photo des voyages viendront en phase 3 (pour l'instant, un bandeau de couleur).

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Local Supabase development

Docker Desktop must be running. Install project dependencies and start the local
Supabase stack:

```bash
npm install
npm run supabase:start
npm run dev
```

The local Supabase Studio is at <http://127.0.0.1:54323>; the app runs at
<http://localhost:3000>. Local credentials are stored in the ignored
`.env.local`, including `NEXT_PUBLIC_APP_URL` and the local Supabase API
settings; the hosted project values in `.env` are left untouched. The local
database is separate from the hosted project.

Run `npm run supabase:seed` to add synthetic local development data. It always
seeds scout levels and, when an active Responsable exists, adds six demo
members, sample activities, attendance, and finance entries. The command is
idempotent and only targets the local Supabase database. It creates no Auth
users. Demo members are assigned to the Responsable; the seed never assigns
members to an Admin. Without an active Responsable, it removes only its
deterministic demo fixtures and keeps the sections and levels.

Create a local user in Studio under **Authentication → Users**. New users
automatically receive a `responsable` profile. To make your local user an admin,
run this in Studio's SQL Editor with that user's email:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and u.email = 'admin@example.com';
```

Use `npm run supabase:status` to inspect services and `npm run supabase:stop` to
stop the stack. **Do not run `npm run supabase:reset` unless you intend to delete
local database data.** The original migration files are missing from this
workspace, so a reset cannot recreate the full application schema and Supabase
blocks normal migration pushes while those applied versions have no local
files. The current roster change is saved as a forward-only migration and was
applied to the existing local database without resetting it. Restore the
original migration history before resetting or applying future schema changes
through the migration CLI, including deployment to another database. Local
password-reset and invitation emails can be inspected in Mailpit at
<http://127.0.0.1:54324>.

The hosted project remains available through the ignored `.env` when
`.env.local` is absent. For hosted password-reset links, add
`http://localhost:3000/auth/callback` under **Authentication → URL
Configuration → Redirect URLs**.

Responsable invitations use `SUPABASE_SERVICE_ROLE_KEY` from the ignored,
server-only `.env.local`. For local development, copy the local `SERVICE_ROLE_KEY`
reported by `npm run supabase:status` to that variable. Never prefix this key
with `NEXT_PUBLIC_` or expose it in browser code. Configure a separate server-only
key for hosted deployments.

## Gestion des membres

Après connexion, ouvrez **Membres** pour rechercher et filtrer les fiches,
ajouter ou modifier une fiche, et archiver ou restaurer une personne. Les
administrateurs ajoutent les Responsables et peuvent promouvoir un membre
existant sans perdre son historique; chaque Responsable reçoit un compte par
invitation et un niveau d’encadrement. Les Responsables ajoutent uniquement des
membres simples dans leurs niveaux autorisés. Le type de personne dans le
groupe est distinct du compte et de ses droits de connexion.

## Sections, niveaux et responsables

La page **Sections & niveaux** permet aux administrateurs de créer et modifier les
sections et niveaux, puis d’attribuer plusieurs niveaux à chaque compte
Responsable actif. Les niveaux utilisés par des membres ou des activités ne
peuvent pas être supprimés. Les responsables peuvent consulter leurs niveaux
attribués, mais seules les règles Supabase autorisent les modifications.

## Activités et présences

La page **Activités** permet de planifier une activité avec ses dates, lieu,
description, participation éventuelle et public ciblé. Les administrateurs
peuvent la proposer à tous les niveaux ou à une sélection; les responsables
créent des activités uniquement pour leurs niveaux attribués. La liste peut être
recherchée et filtrée par période. Dans le détail d’une activité, les personnes
autorisées peuvent marquer chaque membre actif présent ou absent. Les accès aux
activités et aux présences restent contrôlés par les politiques RLS Supabase.

## Comptes et journal d’audit

La page **Paramètres** permet aux administrateurs de modifier les noms affichés,
les rôles et l’accès des profils existants, et de parcourir le journal des
modifications. Le rôle d’un profil lié à une fiche Responsable reste Responsable
tant que ce lien existe. La création du premier compte administrateur reste une
opération de démarrage dans Supabase Studio. Un administrateur ne peut pas
désactiver ou rétrograder son propre compte depuis l’application.

## Gestion des finances

La page **Finances** permet d’enregistrer, modifier et supprimer des crédits ou
débits, avec une catégorie, une date et un lien facultatif vers un membre. Elle
présente le total des crédits, des débits et le solde; le registre peut être
filtré et parcouru par pages. Les administrateurs voient les écritures du groupe
et peuvent choisir le responsable; les responsables gèrent uniquement leurs
propres écritures selon les règles RLS.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Run Supabase Server
npm.cmd run supabase:start
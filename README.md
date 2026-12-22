# IML DIGITAL

Plateforme de gestion et de suivi des porteurs de projets de l'Incubateur Multisectoriel de Libreville.

## Stack
- Frontend : React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod
- Backend : Node.js, Express, TypeScript, Zod, Prisma
- Base : PostgreSQL (hébergé par Supabase en développement ; sans Docker)

## Installation (développement)

### Option A : base locale légère (sans Docker, sans compte)
```
cd backend
npm install
npm run dev:db            # terminal 1 : PostgreSQL local sur le port 5433 (laisser ouvert)
```
Créer `backend/.env` à partir de `.env.example` avec `DATABASE_URL` et `DIRECT_URL` =
`postgresql://iml_dev:iml_dev_local@localhost:5433/iml_digital?schema=public`
(base de développement uniquement, jamais en production), puis :
```
npx prisma migrate dev
npm run prisma:seed
$env:ADMIN_EMAIL="vous@exemple.ga"; $env:ADMIN_PASSWORD="<mot de passe fort>"; npm run create-admin
npm run dev               # terminal 2 : API sur :4000
```
Puis `cd frontend && npm install && npm run dev` (terminal 3) et ouvrir http://localhost:5173.

### Option B : Supabase (cloud)
1. Créer un projet sur supabase.com et récupérer les chaînes de connexion
   (Project Settings > Database).
2. `copy .env.example backend\.env` puis renseigner `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`.
3. Backend :
   ```
   cd backend
   npm install
   npx prisma migrate dev --name init
   npm run prisma:seed
   npm run dev
   ```
4. Frontend (autre terminal) :
   ```
   cd frontend
   npm install
   npm run dev
   ```
5. Ouvrir http://localhost:5173 : la page affiche l'état réel de l'API et de la base.

## Vérifications
- `cd backend && npm run typecheck && npm test`
- `cd frontend && npm run build`

## Analyse IA des candidatures
L’analyse utilise Gemini depuis le backend uniquement. Le backend requiert Node.js 22 ou plus récent. Configurez `GEMINI_API_KEY` comme variable secrète du serveur (par exemple dans les variables d’environnement Render), jamais dans le frontend. `GEMINI_MODEL` est facultative et vaut par défaut `gemini-3.5-flash-lite`.

L’analyse externe ne s’exécute que si le candidat coche l’accord facultatif du formulaire. Sans accord, la candidature est conservée pour examen par l’équipe. L’offre gratuite de Google peut utiliser les contenus transmis pour améliorer ses services; les candidats en sont informés avant de consentir.

## Sécurité
Ne jamais committer `.env`. Le seed ne crée que les rôles : aucune donnée ni compte de démonstration.

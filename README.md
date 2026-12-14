# Forever in Frames

A private, mobile-first romantic photo storytelling experience built with React, TypeScript, Vite, Framer Motion, and Firebase.

## Run locally

```powershell
npm install
copy .env.example .env
npm run dev
```

The app works in preview/local-draft mode before Firebase is configured. Upload previews and saved drafts use browser storage; they are not yet shared across devices.

## Configure Firebase

1. Open Firebase Console → Create project.
2. Enable Authentication → Sign-in method → Email/Password.
3. Create an Email/Password user for the creator.
4. Create a Firestore database.
5. Enable Firebase Storage.
6. In Project settings → Your apps → Web app, copy the web configuration values.
7. Put them in `.env` using `.env.example` as the template.
8. Deploy `firestore.rules` and `storage.rules` with Firebase CLI:

```powershell
npm install -g firebase-tools
firebase login
firebase init
firebase deploy --only firestore:rules,storage
```

## Security notes

- Firebase API keys are public configuration identifiers, not private admin credentials.
- Never add a Firebase service-account key or Admin SDK credential to this repository.
- Publishing, recipient reads, and storage writes must be constrained by Firebase rules.
- The recipient response saving implementation must be completed with a server-side or Firestore rule-backed write design before production use.
- The sketch reveal is explicitly browser-side image processing, not AI-generated artwork.

## Deploy to Vercel

1. Push the repository to GitHub.
2. Import it in Vercel.
3. Set the `VITE_FIREBASE_*` variables in Project → Settings → Environment Variables.
4. Deploy; `vercel.json` provides SPA route rewrites.

## Supabase Storage migration

1. In Supabase, create a private bucket named `love-memories`. Do not enable public access.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel and local `.env`. `VITE_SUPABASE_ANON_KEY` may be the `sb_publishable_...` browser publishable key.
3. Set server-only Vercel variables:
   - `SUPABASE_URL` (or `VITE_SUPABASE_URL` for local fallback)
   - `SUPABASE_SERVICE_ROLE_KEY` (or Supabase dashboard's `SUPABASE_SECRET_KEY` name if available)
   - `FIREBASE_SERVICE_ACCOUNT_JSON` as one-line JSON
4. Never expose the Supabase service-role key or Firebase service-account JSON through `VITE_*` variables or source control.

The `/api/media` Vercel function verifies Firebase Authentication for creator uploads/deletes. Recipient downloads require a published Firestore experience and matching unique share token.

Recommended limits: 12 MB per photograph and 20 MB per audio file. Configure equivalent limits and a project quota in Supabase Storage settings.

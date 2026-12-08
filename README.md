# FarmLink

FarmLink is an agricultural B2B marketplace connecting farmers and Farmer Producer Organizations (FPOs) with bulk buyers and logistics providers. Farmers publish available produce, buyers discover inventory and negotiate quotations, and accepted quotations can be converted into confirmed orders.

## Product workflows

- Farmer and buyer registration, email verification, sign-in, password reset, and role-aware workspaces.
- Farmer produce listing creation, editing, activation, pausing, sold status, and deletion.
- Buyer marketplace with crop, location, maximum price, and minimum quantity filters.
- Buyer quotation requests and farmer accept/reject decisions.
- Buyer confirmation of accepted quotations with a delivery location; order creation is performed through a database transaction to avoid duplicate orders.
- Buyer/farmer notification feed and order summaries.
- Supabase-backed persistence with row-level security policies and SQL migrations.
- A planned independent voice transcription service boundary for Kannada, Hindi, English, and Telugu.

## Current scope and limitations

The implemented end-to-end path is farmer listing → buyer discovery → quotation → farmer decision → buyer order confirmation. Dedicated logistics-provider assignment, dispatch updates, delivery proof, admin operations, buyer requirement posting/matching, and production voice transcription are not yet complete. Do not treat those workflows as available until implemented and tested.

## Tech stack

- Next.js App Router, React, TypeScript
- Supabase Auth, PostgreSQL, and Row Level Security
- Tailwind CSS
- Optional planned FastAPI + faster-whisper service for speech transcription

## Local setup

1. Install Node.js 22 or another version supported by the installed Next.js release.
2. Install dependencies:

   ```bash
   npm ci
   ```

3. Create `.env.local` in the project root with the Supabase project URL and publishable key:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
   ```

   The legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is accepted as a compatibility fallback. Never expose a Supabase `service_role` key in browser code or a `NEXT_PUBLIC_` variable.

4. Apply the SQL migrations in `supabase/migrations/` to the Supabase project, in filename order. The migrations are part of the application setup; running only the first migration is not sufficient for the current buyer/order workflows.
5. In Supabase Auth URL Configuration, set the Site URL to your application origin and add `<APP_ORIGIN>/auth/callback` to Redirect URLs.
6. Start the development server:

   ```bash
   npm run dev
   ```

7. Open `http://localhost:3000`.

## Validation

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Email verification and password-reset delivery must be enabled in the Supabase Auth provider settings. The app does not require a service-role key.

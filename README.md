# My Wallet

Bangla-first personal accounts app. Type or speak ("বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা"),
Claude turns it into category-wise entries, and you confirm before saving.

Stack: Next.js (App Router), TypeScript, Tailwind, Supabase (Postgres + Google auth), Claude API.

## Local setup

1. `npm install`
2. Create a Supabase project and apply the database migrations (see "Database migrations" below).
3. Supabase > Authentication > Providers > Google: enable it with a Google OAuth client
   (redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`).
4. `cp .env.example .env.local` and fill in the values.
5. `npm run dev`, open http://localhost:3000

Environment variables:

| Name | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API | public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page | public; data is protected by row-level security |
| `ANTHROPIC_API_KEY` | console.anthropic.com | **server only** |
| `ALLOWED_EMAILS`, `ALLOWED_PHONE` | optional | comma-separated emails / mobile numbers that alone may sign in. Unset, anyone may open an account (each account's AI use is capped per hour and day). |
| `ANTHROPIC_MODEL` | optional | default `claude-opus-5-5`; `claude-haiku-5-5` is much cheaper |

## Database migrations

Schema changes live in `supabase/migrations/`, one timestamped SQL file per change. To apply new ones:

1. Once: add `SUPABASE_DB_URL` to `.env.local`
   (Supabase Dashboard > Connect > Transaction pooler > URI, with your database password).
2. `npm run db:migrate` applies the files the database has not seen yet, each in a transaction of its own
   (`npm run db:migrate -- --dry` only lists them; add `-- --yes` to skip the question).

A database first set up by hand in the SQL Editor (from the old `schema.sql` and `chat_history.sql`)
needs `npm run db:baseline` once before the first `db:migrate`, so those two are not run again.

To change the schema, add a new file such as `supabase/migrations/20270115090000_add_x.sql`; never edit one
that has already been applied.

## Deploy to Vercel

1. Push this repo to GitHub, then Vercel > Add New > Project > import it.
   (Or from the CLI: `npx vercel login`, `npx vercel link`, `npx vercel --prod`.)
2. Add the five environment variables above under Project Settings > Environment Variables
   (Production, and Preview if you use previews). Without `ALLOWED_EMAILS` / `ALLOWED_PHONE`
   the app is open to anyone; set them to keep it to the accounts you name.
3. Deploy. Functions run in Singapore (`sin1`, see `vercel.json`). If your Supabase project is
   in another region, pick the Vercel region closest to it.
4. Supabase > Authentication > URL Configuration:
   - Site URL: `https://<your-app>.vercel.app`
   - Redirect URLs: add `https://<your-app>.vercel.app/auth/callback`
     (keep `http://localhost:3000/auth/callback` for local dev)
5. Open the deployed URL and sign in with an allowed Google account.

The Google OAuth client does not need to change: Google redirects to Supabase, and Supabase
redirects to your app.

## Notes

- Voice input uses the browser Web Speech API (`bn-BD`): Chrome or Edge, needs internet and
  HTTPS (Vercel provides it).
- Next.js is configured with `cacheComponents`, so request-time data must be read inside `<Suspense>`.

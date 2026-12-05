# WalletBot

Bangla-first personal accounts app. Type or speak ("বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা"),
Claude turns it into category-wise entries, and you confirm before saving.

Stack: Next.js (App Router), TypeScript, Tailwind, Supabase (Postgres + Google auth), Claude API.

## Local setup

1. `npm install`
2. Create a Supabase project, then run in the SQL Editor, in order:
   - `supabase/schema.sql`
   - `supabase/chat_history.sql`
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
| `ALLOWED_EMAILS` | you | comma-separated Google emails that may sign in. **Set it in production.** |
| `ANTHROPIC_MODEL` | optional | default `claude-opus-5-5`; `claude-haiku-5-5` is much cheaper |

## Deploy to Vercel

1. Push this repo to GitHub, then Vercel > Add New > Project > import it.
   (Or from the CLI: `npx vercel login`, `npx vercel link`, `npx vercel --prod`.)
2. Add the five environment variables above under Project Settings > Environment Variables
   (Production, and Preview if you use previews). Set `ALLOWED_EMAILS` first: without it,
   any Google account can sign in and spend your Anthropic budget.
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

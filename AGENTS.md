<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# My Wallet: project guide for AI agents

Read this once and you should know what the app is, where everything lives, and the rules the
code follows. Code comments are thorough: when this guide and a file disagree, the file wins.
`README.md` is partly out of date (it mentions only Google login and Claude, and the `sin1`
region; see the sections below for what is true now).

## What it is

A Bangla-first personal money app (package name `walletbot`, version in `package.json`). Users in
Bangladesh type or speak ("বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা"), forward a bKash/Nagad/bank SMS, or
photograph a receipt; an LLM turns it into entries, and the user confirms them before they are saved.
It is an installable PWA that works offline, shown full screen on phones and inside a phone frame
on wide screens. It is a personal app: an allowlist decides who may sign in.

Features (route → what it does):

| Route | Feature |
| --- | --- |
| `/` | Home: month's entries grouped by category, wallet balances, dues reminders, unusual spending, the week's advice (`InsightCard`: a few lines on how the week went, worked out by `lib/insights.ts` and worded by the AI, `lib/insight-make.ts`; asked of `/api/insights` once a week when none is kept, made on Friday night by the cron with a push), quick actions, add-entry sheet (`/?add=expense` / `/?add=income`) |
| `/chat`, `/voice` | AI chat (type, voice, receipt photo, shared SMS via `share_target`); voice-only screen |
| `/dashboard`, `/calendar`, `/year` | Analytics, a calendar of spending, the year at a glance |
| `/review` | The year as a story: a few cards (spent, saved, top categories, the heaviest month and day, the biggest expense, days without spending, against the year before; `lib/year-review.ts`), the last one sent as a picture drawn on a canvas (`shareFile`). The year: this one in December, else the last (`?y=` for another); Home offers it from 15 December to 15 January (`YearStoryCard`) |
| `/budget`, `/events` | Monthly and category budgets; budgets for occasions (Eid, a wedding, a trip) |
| `/balance` | Wallets (cash, bKash, Nagad, bank), transfers between them, low-balance alerts. Home's wallet card also counts the cash in hand note by note against the cash wallet (`CashCountSheet`, `lib/cash-count.ts`): a gap is written as an entry (`copyEntry`) or the count becomes the balance |
| `/dues` | Money lent and borrowed (ধার), pay-back dates, settling into a wallet; as a list, or by person in two parts, who owes me and whom I owe, each with its total (someone with both is in both, with where the two leave them, and "কাটাকাটি" sets the two sides off against each other without a wallet moving, `offsetDues`; split bills' shares included; a person's dues open under them as a line of steps, open ones first, with edit and delete behind each step's three dots); a due pressed and held, or its three dots in the list, opens a sheet with its details, one main button and edit and delete (`DueSheet`); part of a due can be settled, the rest staying open as a due of its own (`settleDebtPart`); money still to come can be asked for with a ready message, and a person's account sent to them as a note (`statementText`, `shareText`: each side's dues with day and what for, totals, one taken from the other, where that leaves them, and what was settled lately and when); the two totals at the top filter the list; older settled dues come with `?old=1` |
| `/emi` | Installments (কিস্তি); `/emi/compare` sets loan offers side by side (up to 3, nothing saved): each, given as a flat rate, a reducing rate or its installment, monthly or weekly, with fees at the start, turned into the rate a bank would quote (`lib/loan.ts`), the cheapest marked |
| `/split` | Split a bill: your share as an expense, the others' shares as dues. Who paid: the user, someone else or several (each's part typed), and who pays whom worked out (`settle`); only the payments to or from the user are written, as dues with the wallet. Shared equally, by typed parts, by ratio or item by item (each item ticked for who had it, VAT and service as percents, tip and discount shared in proportion; the items can be read off a bill's photo, `/api/bill-items`); On top a card with the total, the category and what it was for, then three tiles (how it is shared, who, who paid) each opening its sheet; who paid is one person or several ticked with what each paid. Saved groups of names (`split_groups`); a message per person with the user's bKash/Nagad number (`user_settings.pay_note`); each split saved in `splits` (no longer listed on the screen). "কথা বলে ভাগ" asks for the bill, the people and who paid one at a time, typed or said, read on the phone without AI (`SplitTalk`, `lib/split-talk.ts`), and fills the form. Opened from an expense on Home (`?tx=`: that expense becomes the user's part) or from the chat ("১২০০ টাকা, ৪ জনে ভাগ": `ParsedEntry.split`, `split_names`; `?total=&n=&names=&title=`) (`lib/split-bill.ts`) |
| `/bills` | What is coming in the next 30 days in one list: repeating expenses, installments and dues with a pay-back date, late ones first, with what to keep ready (`lib/upcoming.ts`; read-only, rows open the screen they belong to). On top, what will be left at the month's end (`ForecastCard`, `lib/forecast.ts`): the wallets' real balances (or this month's income less spending when none is set), less a usual day (the last 60 days, the heaviest tenth left out) and the items with a day, plus the salary and repeating income to come; money owed to you told apart; a warning on the day it runs short; behind "আয় গোপন". At the bottom, the year's bills as a calendar file for the phone's calendar (`/api/calendar`, `lib/bill-calendar.ts`: all-day events, a reminder at 9 pm the day before, the same UID each time so a newer file updates rather than doubles) |
| `/recurring` | Repeating entries; auto salary (`AutoSalary`, `lib/salary.ts`); on top, spending that seems to come every month and no repeating entry covers (`RepeatFinder`, `lib/repeats.ts`: the same category and note at about the same amount, once a month, 3 months or more, seen in the last 45 days), made repeating in one tap (`paidThisMonth` starts it next month when this month's is written already) or put away (`walletbot:repeats-hidden`) |
| `/goals` | Savings goals |
| `/worth` | Net worth: wallets, assets written down (savings, gold, property), savings schemes at today's value, and dues. Gold and silver can be written by weight (vori, ana, rati) and metal (22, 21, 18 karat, traditional, silver), valued at today's price per vori, set by hand once for the account (`MetalRates`, `metal_rates`, `lib/gold.ts`; a week old, it asks for today's) |
| `/deposits` | Savings schemes: DPS, FDR and sanchayapatra, with what is in, what each is worth now, the next installment, profit payment or end, and what it comes to (`lib/deposits.ts`, estimates; tax at source taken off). Their days go in `/bills` (`save`, `mature`) and the night before in a `deposit` notification |
| `/challenges` | Days without spending (the streak, the longest in a year, the last 30 days; a day with no expense written down counts, days before the first entry don't) and challenges: so many no-spend days, a category kept under a sum, or a weekly saving that grows by a step each week, its weeks marked by hand (`lib/challenges.ts`). Home shows the streak once it is 2 days or more |
| `/remittance` | Remittances and foreign money: each one with its currency, amount, the rate received at and the 2.5% incentive, written by `saveRemittance` as an income entry in taka under রেমিট্যান্স (through `saveEntry`, with the id made on the phone; changing or deleting the remittance changes or deletes it); this year's in all, by currency (average rate) and by sender; a converter whose result opens the add-entry sheet (`copyEntry`), its rates kept on the phone (`walletbot:fx-rates`) (`lib/remittance.ts`) |
| `/family` | The family's shared ledger, the one thing shared between accounts: household costs a few members (at most 6; 5 ledgers each) write in one list, the month's total, what each paid, the equal share and who pays whom (`lib/ledger.ts`); a cost can be written in one's own entries too. Made with `create_ledger`, joined with an 8-letter invite code from the owner (`ledger_invite`, 48 hours, once; `join_ledger` allows 10 tries an hour), all security definer functions; members see each other only by the name they chose. Only the writer deletes an entry; the owner removes members or deletes the ledger |
| `/warranty` | The warranty book: things bought with a warranty, when, for how long and where from, ending soonest first with the days left; a notice a month before and the night before (`warranty`, by the cron; `lib/warranty.ts`). An expense's menu on Home keeps one from it (`/warranty?name=…&on=…&amount=…&tx=…` opens the add sheet filled in; `tx` links back to the entry and its receipt photo) |
| `/wishlist` | The wish list: something wanted written with its price and left to wait (3 to 30 days, longer the dearer, `suggestWait`); when the wait is over it asks "still want it?": not needed (counted as money kept this year), bought (the add-entry sheet opens filled in, `copyEntry`), saved up for (made a goal) or a week more. A `wish` notification on the night the wait ends, by the cron (`lib/wishlist.ts`) |
| `/power` | The electricity bill: meter readings written now and then (`meter_readings`, one a day) give the units a day and the month's likely units and bill; a calculator from units to taka and from a prepaid recharge to units; what was written under Bills → Electricity in each of the last 12 months. The residential (LT-A) tariff of the June 2026 bill (`TARIFF`, taken from calculators online, not BERC's order: lifeline at 50 units or fewer, else each step at its rate, demand charge by sanctioned load, 5% VAT); the load, rent and rates can be changed, kept on the phone (`walletbot:power`) (`lib/power.ts`) |
| `/trip` | Travel mode: one trip on at a time (name, first day, a budget, the people who went with what each paid themselves). While it is on, a new expense from its first day gets the trip's `#tag`, added on the phone where it is seen (the add-entry sheet shows it, with a cross to leave it off; the chat and voice saves add it, `tagForTrip`), from the running trip the phone keeps (`lib/running-trip.ts`, `walletbot:trip`, kept as the server has it by Home and this screen). It shows what was spent, a day's average, the budget, by category and the trip's entries (`tripRows`: the tag, on its days); the cost per head and who pays whom (`tripSplit`, `evenOut` from `lib/ledger.ts`); once ended, the payments that are the user's written as dues with no wallet (`writeTripDues`, once: `dues_on`), since the money left as expenses already (`lib/trip.ts`). Home shows a trip that is on |
| `/zakat` | Zakat calculator; gold and silver start from the weighed assets at the rates set on `/worth` (`zakatMetals`) |
| `/tax` | Income tax estimate for this income year (July to June) or the last: the income written down by category (salary with its tax-free third; gifts, refunds and bank profit left out at first, each switchable), carried to the whole year at the same pace, the slabs, the investment rebate (the savings schemes' DPS and sanchayapatra counted), the minimum tax and what was paid already (`lib/tax.ts`; the Finance Act 2026 rules in `RULES`, one per income year: add the next year's there). Who pays, income not written here and tax paid are kept on the phone only (`walletbot:tax`). Behind "আয় গোপন" |
| `/prices` | The price book: what a kilo, a litre or a hali of each thing cost each time it was bought, and the change since the time before; filled from entries the chat reads a quantity from ("চাল ৫ কেজি ৪২০": `ParsedEntry.item`, `qty`, `unit`; `lib/prices.ts`) |
| `/shopping` | The shopping list: things written as said ("চাল ৫ কেজি", `parseItem`), each with what it should cost from the price book (`estimate`), things bought before offered as one-tap additions, the list sent as text; ticked off with what was paid it becomes an expense in বাজার, noted in the price book (`EntryInput.item`, `qty`, `unit`), or is just ticked (`lib/shopping.ts`). On top, "শীঘ্রই লাগবে": things bought again and again at about the same gap (a gas cylinder, rice, medicine; 3 times or more in a year, 7 to 120 days apart), due within 5 days or past, put on the list in one tap, with a `restock` notification the night before (`lib/restock.ts`, `restockData`) |
| `/shops` | Spending by shop: an expense may carry the shop or place it was bought at (`transactions.shop`: the add-entry sheet's field, offering the shops used lately, `lib/recent-shops.ts`; or the AI, `ParsedEntry.shop`, from what was said or a receipt). This month, 3 months or a year: each shop's total, visits, average and main category, and what has no shop; a shop's entries in a sheet; where the same thing from the price book cost less, each shop's latest price (`cheaperAt`, `lib/shops.ts`). An edit that doesn't send a shop keeps the saved one (`EntryInput.shop` left out) |
| `/habits` | Spending habits: which weekday and which part of the month (1–10, 11–20, 21 on) the money goes, each as an average a day (a weekday's spending over how many of it there were), the weekend (Friday, Saturday) against the other days, each day of the month, and categories that keep to a weekday or a part of the month; a few plain sentences on what stands out on top. The last 3, 6 or 12 months, from the first entry, today left out; big one-off buys (8 times the median entry, at least ৳2,000) left out unless switched on (`lib/habits.ts`; worked out on the phone from the year's expenses, `habitsData`) |
| `/business` | The business book, apart from the household's entries (no wallet, budget or category is touched): sales, costs, a customer paying back (`got`) and a supplier paid back (`paid`); a sale or cost may be on credit with the party's name. The month's profit (sales less costs, credit ones included), the cash that came and went, 6 months side by side; the credit book: what customers owe and suppliers are owed (one name however spelled), a party's lines, "আদায় লিখুন" / "শোধ লিখুন" filled in, and a reminder to send (`shareText`). Holds the last 12 months' lines; older ones come only as what each party still owed (`carry`, worked out by `businessData`) (`lib/business.ts`; `runOrKeep`, `applyBusiness`) |
| `/categories`, `/categories/[slug]` | Built-in and user-made categories with sub-types, hiding, details |
| `/search` | Search and filters (text, kind, wallet, category, amount, dates, `#tags`), kept in the URL |
| `/import` | CSV import from other apps or bank statements |
| `/account` | Profile, language, theme, app lock (PIN + fingerprint), passkeys, push reminder, recovery email, the phones signed in (`#devices`, sign out every other one), how fast the AI chat answers (`AiSpeed`), backup/restore, export, install, version |
| `/report` | Printable monthly report (outside the `(app)` shell) |
| `/login`, `/reset-password` | Google, email + password, phone + password, passkey |
| `/entries/edit`, `/entries/debt-edit` | Edit an entry or a due (the dues screen opens the same due form, `EditDebtForm`, in a sheet over the list); an entry can keep a photo of its receipt (`ReceiptPhoto`, `/api/receipt-photo`) |

## Stack

- Next.js 16.5 (App Router, `cacheComponents: true`, `partialPrefetching`, `experimental.useOffline`),
  React 19.3, TypeScript, Tailwind CSS 4 (via the `@tailwindcss/turbopack` loader in `next.config.ts`).
- Supabase: Postgres with row-level security, Auth. `@supabase/ssr` for cookies.
- LLMs via `lib/parse.ts`, tried in order, first configured one that answers wins: Groq
  (`GROQ_API_KEY`, default `openai/gpt-oss-120b`), Gemini (`GEMINI_API_KEY`), Claude
  (`ANTHROPIC_API_KEY`, default `claude-haiku-5-5`, override with `ANTHROPIC_MODEL`). 9 s per provider.
  The chat's Groq call asks `reasoning_effort: "low"` (gpt-oss only): about a second sooner, as right
  when tried; a message about a loan or a due (`DUE_WORDS`) asks "medium", since "low" read who owes
  whom the wrong way round. Each message sends some 3,000 tokens (the rules; the category list names sub-types by their English ids, with a few words in `SUB_HINTS` where an id alone misleads), and Groq's free plan allows
  only a few a minute and 200,000 tokens a day: past that the next provider answers, slower. A provider that
  answers 429 rests for as long as it asked (`retry-after`, or Groq's "try again in 14m5s"; at most 30 min) and
  is asked last meanwhile (`resting`, `inTurn`; in the server's memory only). Every answer's times are kept
  (`AiTiming`, from `firstThatAnswers`; the `ai_timings` table) and shown on the account page as "AI-র গতি".
- `web-push` for the nightly reminder; a small hand-written SMTP client (`lib/smtp.ts`) for recovery mail.
- Icons: `lucide-react`. Fonts: Hind Siliguri (Bangla) and Plus Jakarta Sans.
- Speed on real phones: Vercel Speed Insights (`components/Vitals.tsx`, in `[lang]/layout.tsx`; the URL is sent
  without its query, so search words stay on the phone; `public/sw.js` ignores its `/_vercel/` reports).
- Hosted on Vercel (`vercel.json`: region `syd1`, cron `/api/cron/reminder` at 16:00 UTC = 22:00 Dhaka).
- Tests: `npm test` runs `tests/*.test.ts` with Node's own runner (`node:test`, no packages; `tests/setup.mjs`
  resolves `@/` and extensionless imports). They cover the money math kept in `lib/` for it: paybacks and
  set-offs (`paybacks.ts`), bill splits (`split-bill.ts`, and the talk's answers, `split-talk.ts`), the dues by person and the account note
  (`dues-account.ts`), the AI speed report (`ai-timing.ts`), the price book (`prices.ts`), savings schemes (`deposits.ts`), the week's advice (`insights.ts`), challenges (`challenges.ts`), the shopping list (`shopping.ts`), income tax (`tax.ts`), remittances (`remittance.ts`), the shared ledger (`ledger.ts`), the year's story (`year-review.ts`), the month-end forecast (`forecast.ts`), bills found to repeat (`repeats.ts`), loan offers (`loan.ts`), warranties (`warranty.ts`), the wish list (`wishlist.ts`), counting cash (`cash-count.ts`), things needed again (`restock.ts`), the electricity bill (`power.ts`), gold weights and rates (`gold.ts`), stale-version errors (`new-version.ts`) trips (`trip.ts`), the bills' calendar file (`bill-calendar.ts`) spending by shop (`shops.ts`), spending habits (`habits.ts`), the business book (`business.ts`) and whether the phone's copy says what the server did (`same-rows.ts`). Money math new or changed goes in `lib/`, pure, with a test. Check all work with
  `npm test`, `npm run lint` and `npm run build` (type-checks too).

## Layout

```
src/
  proxy.ts                    Next 16 "proxy" (formerly middleware): auth, allowlist, language rewrite
  app/
    manifest.ts               PWA manifest: shortcuts, share_target → /chat
    globals.css               Tailwind, theme variables, the dark-mode overrides, skeleton animation
    api/                      Route handlers (not language-prefixed)
      parse/  receipt/        text / photo → entries to confirm (AI, guarded)
      bill-items/             a bill's photo → its items, VAT, service, tip and discount, for splitting (AI, guarded)
      receipt-photo/          keep or remove the photo of an entry's receipt (private `receipts` bucket)
      entries/                bulk insert of confirmed entries
      import/ export/ backup/ CSV import, CSV export, JSON backup and restore
      push/                   save or remove this phone's push subscription
      cron/reminder/          nightly push (nothing written today; repeating expenses due tomorrow; the month's summary on its last night); needs CRON_SECRET, uses the service role
      version/                deployed build, for the quiet update (SilentUpdate)
      calendar/               the year's bills as an .ics file (lib/bill-calendar)
      insights/               this week's advice, made once and kept (AI through `guardAi`, else the figures alone)
      warm/                   the main screens' figures, handed over once after login (WarmScreens)
      offline-sync/           entries saved offline, sent by the service worker (Background Sync)
    auth/                     callback (OAuth), confirm (email links), signout
    [lang]/                   every page, built once per language (bn, en)
      layout.tsx              html/body, fonts, theme + lock scripts in <head>, LangProvider
      login/ reset-password/ report/
      (app)/                  the signed-in app shell (header, bottom nav, sheets, lock)
        layout.tsx
        page.tsx + HomeClient.tsx
        <feature>/page.tsx, <Feature>Client.tsx, actions.ts
        *-actions.ts          shared Server Actions: entry, transfer, wallet, salary, chat, notification
  components/                 shared client UI (see below)
  lib/                        domain logic and data access (see below)
supabase/migrations/          timestamped SQL, applied with `npm run db:migrate`
scripts/migrate.mjs           applies new migrations to SUPABASE_DB_URL with `pg` (one transaction per file)
scripts/make-icons.mjs        draws the app icons into public/icons
public/sw.js                  service worker (hand-written, not generated)
```

Key `lib/` modules:

- `queries.ts`: reads and writes for transactions, debts, transfers, budgets, wallet totals, chat
  history. Tolerates columns whose migration has not run yet (`missingColumn`, `OPTIONAL_COLS`).
- `parse.ts`: the LLM prompt and provider chain; `ParsedEntry` is the shape cards and saves use.
- `categories.ts`: the built-in catalog (groups → categories → sub-types). **Category names are
  stored in the database, so renaming one orphans rows; sub-type ids are stored, so never change an id.**
  `custom-categories.ts` merges the user's own (`getCatalog`), and `CatalogProvider` shares it with clients.
- `wallets.ts`: `cash | bkash | nagad | bank`. `format.ts`: money, Bangla digits, dates in Dhaka time
  (`todayDhaka`, `currentMonth`, `monthRange`). Always use these, never `new Date()` for "today".
- `offline-queue.ts` + `components/OfflineSync.tsx`: entries saved offline, sent later with
  client-made UUIDs so a resend saves once. The list lives in localStorage; a copy goes to
  IndexedDB (`idb-kv.ts`) for the service worker, which sends it through `/api/offline-sync` on a
  Background Sync when the app is closed, and notes the ids it sent for the app to take off. On an installed
  app it also asks for a daily Periodic Background Sync (`askForDailyWarm`, `lib/offline-pages.ts`)
  that keeps the main pages fresh offline.
- `local-db.ts` (RxDB over IndexedDB, loaded on demand) + `use-local-entries.ts`: the account's
  entries and categories kept on the phone. Home, the calendar, the year, a category's page,
  the dashboard and search show from that copy when it is as new as the server's (opened offline or on the
  kept page: at once; else once it has synced): `useLocalEntries(month, rows)` for a month,
  `useLocalRange(from, to, fromServer)` for any range (null while the server's should show; the
  dashboard works its figures out again with `summarizeRows`, `lib/dashboard-summary.ts`, the same
  code the server uses; a copy holding just the server's rows keeps the server's, `sameRows`, so the
  screen isn't drawn again, and a sync writes only rows that changed). Over that, `usePendingRows` (`components/use-pending-rows.ts`,
  `lib/pending-rows.ts`) lays what waits offline to be sent: new entries, edits and deletes, so
  every screen shows the phone's latest; `useRowActions` edits or deletes such a row the right way.
  A new screen of entries uses these. It is a
  copy only: writes still go through the Server Actions, then `syncLocal` fetches rows changed
  since (`updated_at`, kept by a trigger) and rows deleted since (`deleted_rows`, written by a
  trigger, cleared after `TOMBSTONE_DAYS` by the cron). While the app is open, a change made elsewhere
  is heard through Supabase Realtime (`live-changes.ts`, one channel for the app; the tables are in
  the `supabase_realtime` publication) and fetched at once; `components/LiveRefresh.tsx` asks the
  server for the screen again too, so wallets, dues and budgets follow. Inserts and updates are
  heard filtered to the account; a delete only through its note in `deleted_rows` (a delete can't
  be filtered), so a table heard live also gets the `note_deleted_row` trigger. Raise `VERSION` when a collection's shape
  changes: the old copy is dropped and fetched again. Logging out and the login page delete every
  copy (`local-db-wipe.ts`); opening deletes other accounts' copies.
- `devices.ts` + `components/DeviceCheck.tsx` + `device-actions.ts`: each browser keeps a random key
  (`walletbot:device`); on every app open it notes itself (`seenDevice`). A key the account had
  not seen, within `NEW_LOGIN_MS` of signing in (the JWT's `amr` time), while other phones were
  in use, is a new login: a push to the other phones and a `login` notification in the bell.
  `signOutOtherDevices` ends every other session (`signOut({ scope: "others" })`). The phone's
  name is worked out on the server from the user agent, never taken from the client.
- `supabase/session.ts`: the session cookie lasts 30 days from the last use (`SESSION_DAYS`);
  `@supabase/ssr` would make it 400, so every client passes its cookies through `sessionCookie`.
  `lib/supabase/proxy.ts` lets a request through when the token could not be refreshed for a
  network reason (`isAuthRetryableFetchError`), so a slow network never signs anyone out.
- `ai-guard.ts`: per-account hourly and daily AI caps (`claim_ai_use` in the database).
  `allowlist.ts`: `ALLOWED_EMAILS` / `ALLOWED_PHONE`.
- `phone.ts`: phone login maps a number to an internal email address. `recovery.ts`: recovery email codes.
- `app-lock.ts`, `theme.ts`: browser-only settings, with inline scripts that run before first paint.
- `private-income.ts` + `components/PrivateIncome.tsx`: "আয় গোপন" (account page, this browser only). While on, income
  amounts are dots or a locked panel on every screen (`useIncomeHidden`, `IncomeAmount`, `IncomeLocked`, `IncomeGate`) until
  asked for, through the app lock when one is set; they hide again when the app is left. Home's balance card never shows
  income. A new place that shows income uses these. `safe-spend.ts`: what can still be spent today within the month's budget (Home).
- `notifications.ts`, `budget-alert.ts`, `low-balance.ts`, `dues.ts`, `unusual.ts`, `month-summary.ts` (the month just ended, on Home in a new month's first days), `charges.ts` (the usual cash-out charge, offered in the transfer form): the warnings
  and the bell's notifications. `recurring.ts`, `salary.ts`, `installments.ts`, `events.ts`, `tags.ts`,
  `csv-import.ts`, `backup.ts`: the features their names say.
- `supabase/server.ts` (per request, with cookies), `client.ts` (browser), `admin.ts`
  (service role, bypasses RLS: only after the code has checked who may do what), `proxy.ts`.
- Android feel: `use-back-close.ts` (`useBackClose`: the back button closes what is open, through
  the browser's CloseWatcher), `haptic.ts` (`haptic("tap" | "hold" | "success" | "delete" | "error")`),
  `status-bar.ts` (the status bar's colour per screen: `BARS`, `PATH_BARS`, `addScrim`), `share.ts`
  (share sheet for text and files, copy or download where there is none), `badge.ts` (count on the
  app icon), `use-wake-lock.ts` (screen stays on while the mic listens, used by `useSpeech`).

Key components: `AppUI.tsx` (toasts with undo, the add-entry sheet, wallet picker; `useAppUI()`),
`Sheet.tsx` (bottom sheet with focus trapping), `CategoryPicker.tsx`, `CategoryForm.tsx`,
`AiScreen.tsx` (chat and voice frame), `HeaderBar.tsx`/`AppHeader.tsx` (header and notifications bell),
`BottomNav.tsx`, `PageSkeleton.tsx` (one loading shape per screen), `ErrorScreen.tsx`,
`SilentUpdate.tsx`, `InstallPrompt.tsx`, `AppLock.tsx`, `AppSplash.tsx` (the installed app opens on its icon with a ring turning round it), `ViewportFit.tsx` (keyboard on iPhone).
`Sheet.tsx` also holds `Modal` and `FloatCard`; all three close on back, darken the status bar,
and `Sheet`/`FloatCard` close when pulled down. A `Sheet` with more in it than it shows also grows to
full screen when pulled up by its top bar. Mounted once for the whole app and working on
their own: `TouchRipple.tsx` (ripple on anything pressable), `KeyboardHints.tsx` (Enter key says
Next / Done / Search and Next moves on), `StatusBarColor.tsx`, `PullToRefresh.tsx` (on `<main data-pull>`),
`ScrollMemory.tsx` (a screen comes back scrolled where it was left), `PrivacyBlur.tsx` (the app is
blurred while away, so recent apps shows no balances). `BottomNav` moves between tabs
with `replace`, so back from any tab goes to Home and back from Home leaves the app; tapping the
open tab scrolls it to the top. The tapped button lights and breathes while its screen is on the way (`NavPending`, `useLinkStatus`),
and `WarmScreens` prefetches every main screen's shell (`AHEAD`) a moment after the app opens, so a tap switches at
once even on a slow network: a new main screen goes in that list. Next drops those frames after every save (a Server Action's `revalidatePath`) and after a few minutes, so the bottom bar fetches its tabs' again after a save (`SAVED_EVENT`, said by `OfflineSync`), on every move, when the app is back in view and every minute (`useTabsReady` in `BottomNav`; a frame still kept is not asked for again).
Used per screen: `PageTransition.tsx` (fade through between screens), `SwipeRow.tsx` (push a row
sideways to edit or delete; `onLongPress` opens the row's menu on press and hold or right-click), `FileLink.tsx` (a CSV link that opens the share sheet on a phone),
`ContactButton.tsx` (names from the phone's contacts). The calendar and the year page turn their period by a sideways swipe
(`usePeriodSwipe`, `lib/use-period-swipe.ts`), replacing the address so back still goes Home.
Toasts can be pushed off sideways (`SwipeAway` in `AppUI.tsx`).

## Data model (Supabase, all tables RLS "own rows only", but the shared ledger's)

- `transactions`: kind `expense|income`, amount (> 0), note (may hold `#tags`), `occurred_on`
  (date), `category_id`, `subcategory` (type id), `wallet`, `source` (`text|voice`), `raw_text`,
  `shop` (an expense's shop, optional; in the phone's copy since its `VERSION` 2).
- `categories`: per user, `name` unique per user, kind, color, `monthly_budget`, plus `custom`,
  `icon`, `group_id`, `subs` (jsonb), `hidden`.
- `debts`: person, direction `lent|borrowed`, amount, `settled`, `due_on`, `wallet`,
  `settled_wallet`, `settled_at`, `part_of` (shared by the pieces of a due paid back in parts: the id of the due they were cut from; a key, not a reference).
- `transfers` (between wallets, with an optional charge saved as an expense), `wallet_balances`
  (set amounts + `low_at`) and the `wallet_totals()` function.
- `splits` (a split saved: `title`, `note` (the user's own, also put in the expense's and the dues' notes), `total`, `occurred_on`, `people` jsonb with each one's part and what they paid, `dues` jsonb with the dues it wrote, `transfers` between others, `items` and `extras` when split by item (who had what; each one's things also go in their due's and the expense's note), `tx` its expense: not a reference) and `split_groups` (`name`, `people` jsonb).
- `deposits` (savings schemes: `kind` dps, fdr or sanchay, `amount` (a DPS's monthly installment, else the sum),
  `rate`, `start_on`, `months`, `every` (sanchayapatra's months between profit payments, 0 at the end), `tax`, `closed`).
- `user_settings` (monthly budget, salary, `pay_note`), `recurring`, `goals`, `assets` (what is owned besides wallet money, for `/worth`; a gold or silver one may keep `vori` and `metal`), `metal_rates` (one per account: `rates` jsonb, taka a vori by metal, and `set_on`), `installments`, `event_budgets`.
- `price_notes` (one per entry that is one thing bought with a quantity: `item`, `qty` and `unit` in a base unit,
  kg, l or pc; the price is the entry's amount over `qty`, read with the entry, so it follows edits and goes with deletes).
- The shared ledger: `ledgers` (`owner`, `name`), `ledger_members` (`ledger_id`, `user_id`, `name`), `ledger_invites` (`code`, `expires_at`, `used_by`), `ledger_entries` (`user_id`, `amount`, `category`, `note`, `occurred_on`), `ledger_join_tries`. RLS through `is_ledger_member` / `is_ledger_owner` (security definer): members read their ledgers; nobody inserts a ledger, a member or an invite but the functions; updates are granted on the columns meant to change only (`name`; an entry's amount, category, note and day), so no update moves anyone into another ledger.
- `remittances` (`sender`, `currency`, `fx_amount`, `rate`, `incentive` as a share, `received_on`, `wallet`, and `tx`, the income entry written for it: not a reference).
- `biz_entries` (the business book: `kind` sale, cost, got or paid, `amount`, `party`, `credit` (a sale or cost on credit: needs a party; got and paid always do), `note`, `occurred_on`).
- `meter_readings` (`read_on`, unique per account and day, `reading` in kWh).
- `trips` (`name`, `tag`, `start_on`, `end_on` null while on: one such per account, `trips_one_running`; `budget`, `people` jsonb `[{name, paid}]`, `dues_on`).
- `wishes` (the wish list: `name`, `amount`, `note`, `since`, `until` (the wait's end), `state` waiting, bought, skipped or saving, `decided_on`).
- `warranties` (`name`, `bought_on`, `months`, `seller`, `amount`, `note`, and `tx`, the expense it was bought with: not a reference).
- `shopping_items` (the shopping list: `name`, `qty` and `unit` as written, `done`, and once bought `amount` and `tx`, the expense written for it: not a reference, since the tick may be sent before its entry).
- `challenges` (`kind` nospend, cap or save; `start_on`, `end_on`, a year at most; `target` (days, or the most to spend), `category` (cap), `step` (save: week n puts aside n × step), `ticks` (the weeks marked)).
- `insights` (the week's advice: one per account per week, `week` its Saturday; `lines`, the figures it was made from in `facts`, `by_ai`).
- `transactions.receipt_path`: where the receipt's photo is in the private storage bucket `receipts` (`<user id>/<entry id>.jpg`; own folder only).
- `deleted_rows` (notes of deleted `transactions` and `categories`, for the phone's copy; read only).
  `transactions.updated_at` and `categories.updated_at` are kept by triggers, never set by the app.
- `devices` (phones signed in: `device_key`, `label`, `session_id`, `last_seen_at`).
- `chat_messages` (chat history and pending entry cards), `notifications` (bell), `push_subscriptions`
  (`claim_push_subscription()`; endpoints limited to known push hosts, `lib/push-hosts.ts`).
- `ai_timings` (each chat, voice or photo answer: the whole wait on the server, the AI's part, the provider
  that answered, each one tried with its time and why it failed; written in `after()` by `/api/parse` and
  `/api/receipt` through `lib/ai-timing.ts`, cleared after `AI_TIMING_DAYS` by the cron; shown on the
  account page, "AI-র গতি", `account/AiSpeed.tsx`).
- `ai_usage` (`claim_ai_use()`), `account_recovery`, `reset_lookups` (`claim_reset_lookup()`).

Schema changes: add a new file `supabase/migrations/YYYYMMDDHHMMSS_name.sql`; never edit one that
has been applied. Enable RLS with an own-rows policy and grant to `authenticated` on every new
table (new Supabase projects do not grant automatically). The service role gets every table
by default privileges (`20261223175000_service_role_grants.sql`): without it the cron could not read them. Code should keep working before the
migration has run, as `queries.ts` does for optional columns.

## How a request flows

1. `src/proxy.ts` → `lib/supabase/proxy.ts`: refreshes the session (`getClaims`), signs out accounts
   not on the allowlist, sends signed-out users to `/login` (public: `/login`, `/auth`, `/api/cron/`,
   `/api/version`), and rewrites `/budget` to `/bn/budget` or `/en/budget` by the `lang` cookie.
   URLs never show the language; `/en/x` sets the cookie and redirects to `/x`.
2. A page (`page.tsx`) is a Server Component that renders `<PageTransition>` around a `<Suspense fallback={<PageSkeleton variant=… />}>`
   and inside it an async component that calls `await createClient()` first (that marks the rest as
   request-time work under Cache Components; read the clock only after it), loads data in parallel
   with `Promise.all`, and passes plain props to a `"use client"` `<Feature>Client.tsx`.
3. Changes go through Server Actions (`actions.ts`, `*-actions.ts`) that return
   `ActionResult { ok, message, warning?, retry? }` (`entry-actions.ts`), with the message already
   in the user's language, then call `revalidatePath("/[lang]", "layout")` so every screen refreshes.
   Validate every input on the server again; never trust the client's category, wallet or date.
4. AI: client → `/api/parse` or `/api/receipt` → `guardAi` + allowlist → `parseEntries` → cards in
   the chat → the user confirms → `/api/entries` saves them all in one statement (a card with no money paid back shows as saved at once and is sent with `keepalive`; one with a payback waits for the answer, as it may be turned away).
   Money paid back (`debt_back`, `debt_repaid`, `lib/entry-types.ts`) makes no row: it settles the
   person's open dues, oldest first, part of the last one if the money runs out (`lib/paybacks.ts`,
   worked out before anything is saved; no such due, or more than is open, answers 422 with the
   reason). The AI is sent the open dues (`openDuesText`) so it writes the name as they have it.
   The dues it settled come back in `ids.settled`, so the voice screen's "ফেরান" (`undoSaved`) opens them
   again, a due paid in part joined back into one.

## Conventions (follow these)

- **Two languages, written in place, Bangla first:** `t("আজ", "Today")`. Client: `useT()` /
  `useLang()` from `components/LangProvider`; Server Components: `getT()` (`lib/i18n-server`);
  Server Actions and Route Handlers: `actionT()` / `actionLang()` (`lib/i18n-action`). Every
  user-visible string, aria-label included, needs both. Numbers and dates via `lib/format.ts`
  (Bangla digits in `bn`).
- **Dark mode has no `dark:` classes.** Screens use light utilities (`bg-white`, `text-slate-900`,
  `bg-emerald-100`, ...); `globals.css` turns the slate scale around and maps white and light tints
  to dark ones under `.dark`. A new light tint or arbitrary colour (`bg-[#...]`) needs a matching
  `.dark` rule there, or it stays light in dark mode.
- Mobile first: the shell is fixed to the visual viewport; screens scroll inside `<main>`. Mind the
  bottom nav, the keyboard (`data-hide-nav`, `data-composer`) and safe areas.
- Accessibility is taken seriously: real buttons and links, `aria-*`, focus handling in sheets,
  `radioKeys` for button radio groups.
- Every page has a loading skeleton in its own shape (`PageSkeleton`); failures show `ErrorScreen` through the `error.tsx` boundaries in `[lang]/` and `(app)/`.
- **It should feel like an Android app.** For new screens and controls:
  - A new page goes inside `<PageTransition>` (in `page.tsx`, not a layout). Leave out a page whose
    address changes as you type, as `/search` does.
  - Use `Sheet`, `Modal` or `FloatCard` for anything that opens over the screen. Anything else that
    opens over it (a menu, a full-screen editor) calls `useBackClose(close, open)`. Its own Esc
    handler calls `e.preventDefault()`, so one key press doesn't close it twice.
  - `haptic()` only where it matters (saved, deleted, failed, a tab, a long press), never on every tap:
    the ripple already answers those.
  - A screen whose top isn't the header needs its colour in `PATH_BARS` (`lib/status-bar.ts`).
    So does a changed header colour, in `BARS`, or the status bar and the screen stop matching.
    The header turns tinted once the screen under it is scrolled (`header[data-scrolled]` in
    `globals.css`, `BARS.raised`): change both together.
  - Only `HeaderBar` and `BottomNav` carry the view-transition names `app-header` and `app-nav`.
    A second element with either name stops every page transition.
  - Leave things out with `data-no-ripple`, `data-no-pull` or `data-no-swipe`. Set `enterKeyHint` on a
    field whose Enter does something special (the chat box: `"send"`); `KeyboardHints` leaves those alone.
  - Delete by swipe still asks first (`useDeleteEntry` for an entry). A list of entries, dues and the
    like uses `SwipeRow`; a card's rounded corners and shadow go in its `outerClassName`, and a list
    card around rows gets `overflow-hidden`. A file to send uses `FileLink`; text uses `shareText`.
  - A link that moves between tabs as the bottom nav does takes `replace`, or back stops going
    straight to Home. `copyEntry(tx)` (`useAppUI`) opens a new entry filled in from an old one.
  - Home picks many entries at once (a row's menu → "বাছাই করুন"): a bar under the header counts them
    and deletes them or moves them to a category in one go (`deleteEntries`, `moveEntries` in
    `entry-actions.ts`, at most 200, one kind per move). Entries still waiting offline stay out of it.
  - A one-line field is `<LineInput>` (`components/LineInput.tsx`), not `<input>`: Chrome on Android puts its autofill strip (key, card, pin) over the keyboard on every one-line input when it has a password, an address or a card to offer, whatever `autocomplete` says, and never on a box of several lines; `LineInput` is such a box, one row high, that behaves as an input (Enter moves on or sends the form, pasted line breaks become spaces, the text centred in a taller field). It takes an input's props; names used before go in `<Suggest>` chips under it, not a `<datalist>`. Only login's email and password, search boxes (`type="search"`, which Chrome leaves alone), the one-time code, dates, checkboxes and files stay `<input>`. A new `<form>` still gets `autoComplete="off"`, and `KeyboardHints` gives every field its own `autocomplete="off"` too.

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# My Wallet: project guide for AI agents

Read this once and you should know what the app is, where everything lives, and the rules the
code follows. Code comments are thorough: when this guide and a file disagree, the file wins.
`README.md` is partly out of date (it mentions only Google login and Claude, and the `sin1`
region; see the sections below for what is true now).

## What it is

A Bangla-first personal money app (package name `walletbot`, version in `package.json`). Users in
Bangladesh type or speak ("বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা"), forward a bKash/Nagad/bank SMS, or
photograph a receipt; an LLM turns it into entries, and the user confirms them before they are saved.
It is an installable PWA that works offline, shown full screen on phones and inside a phone frame
on wide screens. It is a personal app: an allowlist decides who may sign in.

Features (route → what it does):

| Route | Feature |
| --- | --- |
| `/` | Home: month's entries grouped by category, wallet balances, dues reminders, unusual spending, the week's advice (`InsightCard`: a few lines on how the week went, worked out by `lib/insights.ts` and worded by the AI, `lib/insight-make.ts`; asked of `/api/insights` once a week when none is kept, made on Friday night by the cron with a push), quick actions, add-entry sheet (`/?add=expense` / `/?add=income`) |
| `/chat`, `/voice` | AI chat (type, voice, receipt photo, shared SMS via `share_target`); voice-only screen |
| `/dashboard`, `/calendar`, `/year` | Analytics, a calendar of spending, the year at a glance |
| `/review` | The year as a story: a few cards (spent, saved, top categories, the heaviest month and day, the biggest expense, days without spending, against the year before; `lib/year-review.ts`), the last one sent as a picture drawn on a canvas (`shareFile`). The year: this one in December, else the last (`?y=` for another); Home offers it from 15 December to 15 January (`YearStoryCard`) |
| `/budget`, `/events` | Monthly and category budgets; budgets for occasions (Eid, a wedding, a trip) |
| `/balance` | Wallets (cash, bKash, Nagad, bank), transfers between them, low-balance alerts. Home's wallet card also counts the cash in hand note by note against the cash wallet (`CashCountSheet`, `lib/cash-count.ts`): a gap is written as an entry (`copyEntry`) or the count becomes the balance |
| `/dues` | Money lent and borrowed (ধার), pay-back dates, settling into a wallet; as a list, or by person in two parts, who owes me and whom I owe, each with its total (someone with both is in both, with where the two leave them, and "কাটাকাটি" sets the two sides off against each other without a wallet moving, `offsetDues`; split bills' shares included; a person's dues open under them as a line of steps, open ones first, with edit and delete behind each step's three dots); a due pressed and held, or its three dots in the list, opens a sheet with its details, one main button and edit and delete (`DueSheet`); part of a due can be settled, the rest staying open as a due of its own (`settleDebtPart`); money still to come can be asked for with a ready message, and a person's account sent to them as a note (`statementText`, `shareText`: each side's dues with day and what for, totals, one taken from the other, where that leaves them, and what was settled lately and when); the two totals at the top filter the list; older settled dues come with `?old=1` |
| `/emi` | Installments (কিস্তি); `/emi/compare` sets loan offers side by side (up to 3, nothing saved): each, given as a flat rate, a reducing rate or its installment, monthly or weekly, with fees at the start, turned into the rate a bank would quote (`lib/loan.ts`), the cheapest marked |
| `/split` | Split a bill: your share as an expense, the others' shares as dues. Who paid: the user, someone else or several (each's part typed), and who pays whom worked out (`settle`); only the payments to or from the user are written, as dues with the wallet. Shared equally, by typed parts, by ratio or item by item (each item ticked for who had it, VAT and service as percents, tip and discount shared in proportion; the items can be read off a bill's photo, `/api/bill-items`); On top a card with the total, the category and what it was for, then three tiles (how it is shared, who, who paid) each opening its sheet; who paid is one person or several ticked with what each paid. Saved groups of names (`split_groups`); a message per person with the user's bKash/Nagad number (`user_settings.pay_note`); each split saved in `splits` (no longer listed on the screen). "কথা বলে ভাগ" asks for the bill, the people and who paid one at a time, typed or said, read on the phone without AI (`SplitTalk`, `lib/split-talk.ts`), and fills the form. Opened from an expense on Home (`?tx=`: that expense becomes the user's part) or from the chat ("১২০০ টাকা, ৪ জনে ভাগ": `ParsedEntry.split`, `split_names`; `?total=&n=&names=&title=`) (`lib/split-bill.ts`) |
| `/bills` | What is coming in the next 30 days in one list: repeating expenses, installments and dues with a pay-back date, late ones first, with what to keep ready (`lib/upcoming.ts`; read-only, rows open the screen they belong to). On top, what will be left at the month's end (`ForecastCard`, `lib/forecast.ts`): the wallets' real balances (or this month's income less spending when none is set), less a usual day (the last 60 days, the heaviest tenth left out) and the items with a day, plus the salary and repeating income to come; money owed to you told apart; a warning on the day it runs short; behind "আয় গোপন". At the bottom, the year's bills as a calendar file for the phone's calendar (`/api/calendar`, `lib/bill-calendar.ts`: all-day events, a reminder at 9 pm the day before, the same UID each time so a newer file updates rather than doubles) |
| `/recurring` | Repeating entries; auto salary (`AutoSalary`, `lib/salary.ts`); on top, spending that seems to come every month and no repeating entry covers (`RepeatFinder`, `lib/repeats.ts`: the same category and note at about the same amount, once a month, 3 months or more, seen in the last 45 days), made repeating in one tap (`paidThisMonth` starts it next month when this month's is written already) or put away (`walletbot:repeats-hidden`) |
| `/goals` | Savings goals |
| `/worth` | Net worth: wallets, assets written down (savings, gold, property), savings schemes at today's value, and dues. Gold and silver can be written by weight (vori, ana, rati) and metal (22, 21, 18 karat, traditional, silver), valued at today's price per vori, set by hand once for the account (`MetalRates`, `metal_rates`, `lib/gold.ts`; a week old, it asks for today's) |
| `/deposits` | Savings schemes: DPS, FDR and sanchayapatra, with what is in, what each is worth now, the next installment, profit payment or end, and what it comes to (`lib/deposits.ts`, estimates; tax at source taken off). Their days go in `/bills` (`save`, `mature`) and the night before in a `deposit` notification |
| `/challenges` | Days without spending (the streak, the longest in a year, the last 30 days; a day with no expense written down counts, days before the first entry don't) and challenges: so many no-spend days, a category kept under a sum, or a weekly saving that grows by a step each week, its weeks marked by hand (`lib/challenges.ts`). Home shows the streak once it is 2 days or more |
| `/remittance` | Remittances and foreign money: each one with its currency, amount, the rate received at and the 2.5% incentive, written by `saveRemittance` as an income entry in taka under রেমিট্যান্স (through `saveEntry`, with the id made on the phone; changing or deleting the remittance changes or deletes it); this year's in all, by currency (average rate) and by sender; a converter whose result opens the add-entry sheet (`copyEntry`), its rates kept on the phone (`walletbot:fx-rates`) (`lib/remittance.ts`) |
| `/family` | The family's shared ledger, the one thing shared between accounts: household costs a few members (at most 6; 5 ledgers each) write in one list, the month's total, what each paid, the equal share and who pays whom (`lib/ledger.ts`); a cost can be written in one's own entries too. Made with `create_ledger`, joined with an 8-letter invite code from the owner (`ledger_invite`, 48 hours, once; `join_ledger` allows 10 tries an hour), all security definer functions; members see each other only by the name they chose. Only the writer deletes an entry; the owner removes members or deletes the ledger |
| `/warranty` | The warranty book: things bought with a warranty, when, for how long and where from, ending soonest first with the days left; a notice a month before and the night before (`warranty`, by the cron; `lib/warranty.ts`). An expense's menu on Home keeps one from it (`/warranty?name=…&on=…&amount=…&tx=…` opens the add sheet filled in; `tx` links back to the entry and its receipt photo) |
| `/wishlist` | The wish list: something wanted written with its price and left to wait (3 to 30 days, longer the dearer, `suggestWait`); when the wait is over it asks "still want it?": not needed (counted as money kept this year), bought (the add-entry sheet opens filled in, `copyEntry`), saved up for (made a goal) or a week more. A `wish` notification on the night the wait ends, by the cron (`lib/wishlist.ts`) |
| `/power` | The electricity bill: meter readings written now and then (`meter_readings`, one a day) give the units a day and the month's likely units and bill; a calculator from units to taka and from a prepaid recharge to units; what was written under Bills → Electricity in each of the last 12 months. The residential (LT-A) tariff of the June 2026 bill (`TARIFF`, taken from calculators online, not BERC's order: lifeline at 50 units or fewer, else each step at its rate, demand charge by sanctioned load, 5% VAT); the load, rent and rates can be changed, kept on the phone (`walletbot:power`) (`lib/power.ts`) |
| `/trip` | Travel mode: one trip on at a time (name, first day, a budget, the people who went with what each paid themselves). While it is on, a new expense from its first day gets the trip's `#tag`, added on the phone where it is seen (the add-entry sheet shows it, with a cross to leave it off; the chat and voice saves add it, `tagForTrip`), from the running trip the phone keeps (`lib/running-trip.ts`, `walletbot:trip`, kept as the server has it by Home and this screen). It shows what was spent, a day's average, the budget, by category and the trip's entries (`tripRows`: the tag, on its days); the cost per head and who pays whom (`tripSplit`, `evenOut` from `lib/ledger.ts`); once ended, the payments that are the user's written as dues with no wallet (`writeTripDues`, once: `dues_on`), since the money left as expenses already (`lib/trip.ts`). Home shows a trip that is on |
| `/zakat` | Zakat calculator; gold and silver start from the weighed assets at the rates set on `/worth` (`zakatMetals`) |
| `/tax` | Income tax estimate for this income year (July to June) or the last: the income written down by category (salary with its tax-free third; gifts, refunds and bank profit left out at first, each switchable), carried to the whole year at the same pace, the slabs, the investment rebate (the savings schemes' DPS and sanchayapatra counted), the minimum tax and what was paid already (`lib/tax.ts`; the Finance Act 2026 rules in `RULES`, one per income year: add the next year's there). Who pays, income not written here and tax paid are kept on the phone only (`walletbot:tax`). Behind "আয় গোপন" |
| `/prices` | The price book: what a kilo, a litre or a hali of each thing cost each time it was bought, and the change since the time before; filled from entries the chat reads a quantity from ("চাল ৫ কেজি ৪২০": `ParsedEntry.item`, `qty`, `unit`; `lib/prices.ts`) |
| `/shopping` | The shopping list: things written as said ("চাল ৫ কেজি", `parseItem`), each with what it should cost from the price book (`estimate`), things bought before offered as one-tap additions, the list sent as text; ticked off with what was paid it becomes an expense in বাজার, noted in the price book (`EntryInput.item`, `qty`, `unit`), or is just ticked (`lib/shopping.ts`). On top, "শীঘ্রই লাগবে": things bought again and again at about the same gap (a gas cylinder, rice, medicine; 3 times or more in a year, 7 to 120 days apart), due within 5 days or past, put on the list in one tap, with a `restock` notification the night before (`lib/restock.ts`, `restockData`) |
| `/shops` | Spending by shop: an expense may carry the shop or place it was bought at (`transactions.shop`: the add-entry sheet's field, offering the shops used lately, `lib/recent-shops.ts`; or the AI, `ParsedEntry.shop`, from what was said or a receipt). This month, 3 months or a year: each shop's total, visits, average and main category, and what has no shop; a shop's entries in a sheet; where the same thing from the price book cost less, each shop's latest price (`cheaperAt`, `lib/shops.ts`). An edit that doesn't send a shop keeps the saved one (`EntryInput.shop` left out) |
| `/habits` | Spending habits: which weekday and which part of the month (1–10, 11–20, 21 on) the money goes, each as an average a day (a weekday's spending over how many of it there were), the weekend (Friday, Saturday) against the other days, each day of the month, and categories that keep to a weekday or a part of the month; a few plain sentences on what stands out on top. The last 3, 6 or 12 months, from the first entry, today left out; big one-off buys (8 times the median entry, at least ৳2,000) left out unless switched on (`lib/habits.ts`; worked out on the phone from the year's expenses, `habitsData`) |
| `/business` | The business book, apart from the household's entries (no wallet, budget or category is touched): sales, costs, a customer paying back (`got`) and a supplier paid back (`paid`); a sale or cost may be on credit with the party's name. The month's profit (sales less costs, credit ones included), the cash that came and went, 6 months side by side; the credit book: what customers owe and suppliers are owed (one name however spelled), a party's lines, "আদায় লিখুন" / "শোধ লিখুন" filled in, and a reminder to send (`shareText`). Holds the last 12 months' lines; older ones come only as what each party still owed (`carry`, worked out by `businessData`) (`lib/business.ts`; `runOrKeep`, `applyBusiness`) |
| `/categories`, `/categories/[slug]` | Built-in and user-made categories with sub-types, hiding, details |
| `/search` | Search and filters (text, kind, wallet, category, amount, dates, `#tags`), kept in the URL |
| `/import` | CSV import from other apps or bank statements |
| `/account` | Profile, language, theme, app lock (PIN + fingerprint), passkeys, push reminder, recovery email, the phones signed in (`#devices`, sign out every other one), how fast the AI chat answers (`AiSpeed`), backup/restore, export, install, version |
| `/report` | Printable monthly report (outside the `(app)` shell) |
| `/login`, `/reset-password` | Google, email + password, phone + password, passkey |
| `/entries/edit`, `/entries/debt-edit` | Edit an entry or a due (the dues screen opens the same due form, `EditDebtForm`, in a sheet over the list); an entry can keep a photo of its receipt (`ReceiptPhoto`, `/api/receipt-photo`) |

## Stack

- Next.js 16.5 (App Router, `cacheComponents: true`, `partialPrefetching`, `experimental.useOffline`),
  React 19.3, TypeScript, Tailwind CSS 4 (via the `@tailwindcss/turbopack` loader in `next.config.ts`).
- Supabase: Postgres with row-level security, Auth. `@supabase/ssr` for cookies.
- LLMs via `lib/parse.ts`, tried in order, first configured one that answers wins: Groq
  (`GROQ_API_KEY`, default `openai/gpt-oss-120b`), Gemini (`GEMINI_API_KEY`), Claude
  (`ANTHROPIC_API_KEY`, default `claude-haiku-5-5`, override with `ANTHROPIC_MODEL`). 9 s per provider.
  The chat's Groq call asks `reasoning_effort: "low"` (gpt-oss only): about a second sooner, as right
  when tried; a message about a loan or a due (`DUE_WORDS`) asks "medium", since "low" read who owes
  whom the wrong way round. Each message sends some 3,000 tokens (the rules; the category list names sub-types by their English ids, with a few words in `SUB_HINTS` where an id alone misleads), and Groq's free plan allows
  only a few a minute and 200,000 tokens a day: past that the next provider answers, slower. A provider that
  answers 429 rests for as long as it asked (`retry-after`, or Groq's "try again in 14m5s"; at most 30 min) and
  is asked last meanwhile (`resting`, `inTurn`; in the server's memory only). Every answer's times are kept
  (`AiTiming`, from `firstThatAnswers`; the `ai_timings` table) and shown on the account page as "AI-র গতি".
- `web-push` for the nightly reminder; a small hand-written SMTP client (`lib/smtp.ts`) for recovery mail.
- Icons: `lucide-react`. Fonts: Hind Siliguri (Bangla) and Plus Jakarta Sans.
- Speed on real phones: Vercel Speed Insights (`components/Vitals.tsx`, in `[lang]/layout.tsx`; the URL is sent
  without its query, so search words stay on the phone; `public/sw.js` ignores its `/_vercel/` reports).
- Hosted on Vercel (`vercel.json`: region `syd1`, cron `/api/cron/reminder` at 16:00 UTC = 22:00 Dhaka).
- Tests: `npm test` runs `tests/*.test.ts` with Node's own runner (`node:test`, no packages; `tests/setup.mjs`
  resolves `@/` and extensionless imports). They cover the money math kept in `lib/` for it: paybacks and
  set-offs (`paybacks.ts`), bill splits (`split-bill.ts`, and the talk's answers, `split-talk.ts`), the dues by person and the account note
  (`dues-account.ts`), the AI speed report (`ai-timing.ts`), the price book (`prices.ts`), savings schemes (`deposits.ts`), the week's advice (`insights.ts`), challenges (`challenges.ts`), the shopping list (`shopping.ts`), income tax (`tax.ts`), remittances (`remittance.ts`), the shared ledger (`ledger.ts`), the year's story (`year-review.ts`), the month-end forecast (`forecast.ts`), bills found to repeat (`repeats.ts`), loan offers (`loan.ts`), warranties (`warranty.ts`), the wish list (`wishlist.ts`), counting cash (`cash-count.ts`), things needed again (`restock.ts`), the electricity bill (`power.ts`), gold weights and rates (`gold.ts`), stale-version errors (`new-version.ts`) trips (`trip.ts`), the bills' calendar file (`bill-calendar.ts`) spending by shop (`shops.ts`), spending habits (`habits.ts`), the business book (`business.ts`) and whether the phone's copy says what the server did (`same-rows.ts`). Money math new or changed goes in `lib/`, pure, with a test. Check all work with
  `npm test`, `npm run lint` and `npm run build` (type-checks too).

## Layout

```
src/
  proxy.ts                    Next 16 "proxy" (formerly middleware): auth, allowlist, language rewrite
  app/
    manifest.ts               PWA manifest: shortcuts, share_target → /chat
    globals.css               Tailwind, theme variables, the dark-mode overrides, skeleton animation
    api/                      Route handlers (not language-prefixed)
      parse/  receipt/        text / photo → entries to confirm (AI, guarded)
      bill-items/             a bill's photo → its items, VAT, service, tip and discount, for splitting (AI, guarded)
      receipt-photo/          keep or remove the photo of an entry's receipt (private `receipts` bucket)
      entries/                bulk insert of confirmed entries
      import/ export/ backup/ CSV import, CSV export, JSON backup and restore
      push/                   save or remove this phone's push subscription
      cron/reminder/          nightly push (nothing written today; repeating expenses due tomorrow; the month's summary on its last night); needs CRON_SECRET, uses the service role
      version/                deployed build, for the quiet update (SilentUpdate)
      calendar/               the year's bills as an .ics file (lib/bill-calendar)
      insights/               this week's advice, made once and kept (AI through `guardAi`, else the figures alone)
      warm/                   the main screens' figures, handed over once after login (WarmScreens)
      offline-sync/           entries saved offline, sent by the service worker (Background Sync)
    auth/                     callback (OAuth), confirm (email links), signout
    [lang]/                   every page, built once per language (bn, en)
      layout.tsx              html/body, fonts, theme + lock scripts in <head>, LangProvider
      login/ reset-password/ report/
      (app)/                  the signed-in app shell (header, bottom nav, sheets, lock)
        layout.tsx
        page.tsx + HomeClient.tsx
        <feature>/page.tsx, <Feature>Client.tsx, actions.ts
        *-actions.ts          shared Server Actions: entry, transfer, wallet, salary, chat, notification
  components/                 shared client UI (see below)
  lib/                        domain logic and data access (see below)
supabase/migrations/          timestamped SQL, applied with `npm run db:migrate`
scripts/migrate.mjs           applies new migrations to SUPABASE_DB_URL with `pg` (one transaction per file)
scripts/make-icons.mjs        draws the app icons into public/icons
public/sw.js                  service worker (hand-written, not generated)
```

Key `lib/` modules:

- `queries.ts`: reads and writes for transactions, debts, transfers, budgets, wallet totals, chat
  history. Tolerates columns whose migration has not run yet (`missingColumn`, `OPTIONAL_COLS`).
- `parse.ts`: the LLM prompt and provider chain; `ParsedEntry` is the shape cards and saves use.
- `categories.ts`: the built-in catalog (groups → categories → sub-types). **Category names are
  stored in the database, so renaming one orphans rows; sub-type ids are stored, so never change an id.**
  `custom-categories.ts` merges the user's own (`getCatalog`), and `CatalogProvider` shares it with clients.
- `wallets.ts`: `cash | bkash | nagad | bank`. `format.ts`: money, Bangla digits, dates in Dhaka time
  (`todayDhaka`, `currentMonth`, `monthRange`). Always use these, never `new Date()` for "today".
- `offline-queue.ts` + `components/OfflineSync.tsx`: entries saved offline, sent later with
  client-made UUIDs so a resend saves once. The list lives in localStorage; a copy goes to
  IndexedDB (`idb-kv.ts`) for the service worker, which sends it through `/api/offline-sync` on a
  Background Sync when the app is closed, and notes the ids it sent for the app to take off. On an installed
  app it also asks for a daily Periodic Background Sync (`askForDailyWarm`, `lib/offline-pages.ts`)
  that keeps the main pages fresh offline.
- `local-db.ts` (RxDB over IndexedDB, loaded on demand) + `use-local-entries.ts`: the account's
  entries and categories kept on the phone. Home, the calendar, the year, a category's page,
  the dashboard and search show from that copy when it is as new as the server's (opened offline or on the
  kept page: at once; else once it has synced): `useLocalEntries(month, rows)` for a month,
  `useLocalRange(from, to, fromServer)` for any range (null while the server's should show; the
  dashboard works its figures out again with `summarizeRows`, `lib/dashboard-summary.ts`, the same
  code the server uses; a copy holding just the server's rows keeps the server's, `sameRows`, so the
  screen isn't drawn again, and a sync writes only rows that changed). Over that, `usePendingRows` (`components/use-pending-rows.ts`,
  `lib/pending-rows.ts`) lays what waits offline to be sent: new entries, edits and deletes, so
  every screen shows the phone's latest; `useRowActions` edits or deletes such a row the right way.
  A new screen of entries uses these. It is a
  copy only: writes still go through the Server Actions, then `syncLocal` fetches rows changed
  since (`updated_at`, kept by a trigger) and rows deleted since (`deleted_rows`, written by a
  trigger, cleared after `TOMBSTONE_DAYS` by the cron). While the app is open, a change made elsewhere
  is heard through Supabase Realtime (`live-changes.ts`, one channel for the app; the tables are in
  the `supabase_realtime` publication) and fetched at once; `components/LiveRefresh.tsx` asks the
  server for the screen again too, so wallets, dues and budgets follow. Inserts and updates are
  heard filtered to the account; a delete only through its note in `deleted_rows` (a delete can't
  be filtered), so a table heard live also gets the `note_deleted_row` trigger. Raise `VERSION` when a collection's shape
  changes: the old copy is dropped and fetched again. Logging out and the login page delete every
  copy (`local-db-wipe.ts`); opening deletes other accounts' copies.
- `devices.ts` + `components/DeviceCheck.tsx` + `device-actions.ts`: each browser keeps a random key
  (`walletbot:device`); on every app open it notes itself (`seenDevice`). A key the account had
  not seen, within `NEW_LOGIN_MS` of signing in (the JWT's `amr` time), while other phones were
  in use, is a new login: a push to the other phones and a `login` notification in the bell.
  `signOutOtherDevices` ends every other session (`signOut({ scope: "others" })`). The phone's
  name is worked out on the server from the user agent, never taken from the client.
- `supabase/session.ts`: the session cookie lasts 30 days from the last use (`SESSION_DAYS`);
  `@supabase/ssr` would make it 400, so every client passes its cookies through `sessionCookie`.
  `lib/supabase/proxy.ts` lets a request through when the token could not be refreshed for a
  network reason (`isAuthRetryableFetchError`), so a slow network never signs anyone out.
- `ai-guard.ts`: per-account hourly and daily AI caps (`claim_ai_use` in the database).
  `allowlist.ts`: `ALLOWED_EMAILS` / `ALLOWED_PHONE`.
- `phone.ts`: phone login maps a number to an internal email address. `recovery.ts`: recovery email codes.
- `app-lock.ts`, `theme.ts`: browser-only settings, with inline scripts that run before first paint.
- `private-income.ts` + `components/PrivateIncome.tsx`: "আয় গোপন" (account page, this browser only). While on, income
  amounts are dots or a locked panel on every screen (`useIncomeHidden`, `IncomeAmount`, `IncomeLocked`, `IncomeGate`) until
  asked for, through the app lock when one is set; they hide again when the app is left. Home's balance card never shows
  income. A new place that shows income uses these. `safe-spend.ts`: what can still be spent today within the month's budget (Home).
- `notifications.ts`, `budget-alert.ts`, `low-balance.ts`, `dues.ts`, `unusual.ts`, `month-summary.ts` (the month just ended, on Home in a new month's first days), `charges.ts` (the usual cash-out charge, offered in the transfer form): the warnings
  and the bell's notifications. `recurring.ts`, `salary.ts`, `installments.ts`, `events.ts`, `tags.ts`,
  `csv-import.ts`, `backup.ts`: the features their names say.
- `supabase/server.ts` (per request, with cookies), `client.ts` (browser), `admin.ts`
  (service role, bypasses RLS: only after the code has checked who may do what), `proxy.ts`.
- Android feel: `use-back-close.ts` (`useBackClose`: the back button closes what is open, through
  the browser's CloseWatcher), `haptic.ts` (`haptic("tap" | "hold" | "success" | "delete" | "error")`),
  `status-bar.ts` (the status bar's colour per screen: `BARS`, `PATH_BARS`, `addScrim`), `share.ts`
  (share sheet for text and files, copy or download where there is none), `badge.ts` (count on the
  app icon), `use-wake-lock.ts` (screen stays on while the mic listens, used by `useSpeech`).

Key components: `AppUI.tsx` (toasts with undo, the add-entry sheet, wallet picker; `useAppUI()`),
`Sheet.tsx` (bottom sheet with focus trapping), `CategoryPicker.tsx`, `CategoryForm.tsx`,
`AiScreen.tsx` (chat and voice frame), `HeaderBar.tsx`/`AppHeader.tsx` (header and notifications bell),
`BottomNav.tsx`, `PageSkeleton.tsx` (one loading shape per screen), `ErrorScreen.tsx`,
`SilentUpdate.tsx`, `InstallPrompt.tsx`, `AppLock.tsx`, `AppSplash.tsx` (the installed app opens on its icon with a ring turning round it), `ViewportFit.tsx` (keyboard on iPhone).
`Sheet.tsx` also holds `Modal` and `FloatCard`; all three close on back, darken the status bar,
and `Sheet`/`FloatCard` close when pulled down. A `Sheet` with more in it than it shows also grows to
full screen when pulled up by its top bar. Mounted once for the whole app and working on
their own: `TouchRipple.tsx` (ripple on anything pressable), `KeyboardHints.tsx` (Enter key says
Next / Done / Search and Next moves on), `StatusBarColor.tsx`, `PullToRefresh.tsx` (on `<main data-pull>`),
`ScrollMemory.tsx` (a screen comes back scrolled where it was left), `PrivacyBlur.tsx` (the app is
blurred while away, so recent apps shows no balances). `BottomNav` moves between tabs
with `replace`, so back from any tab goes to Home and back from Home leaves the app; tapping the
open tab scrolls it to the top. The tapped button lights and breathes while its screen is on the way (`NavPending`, `useLinkStatus`),
and `WarmScreens` prefetches every main screen's shell (`AHEAD`) a moment after the app opens, so a tap switches at
once even on a slow network: a new main screen goes in that list. Next drops those frames after every save (a Server Action's `revalidatePath`) and after a few minutes, so the bottom bar fetches its tabs' again after a save (`SAVED_EVENT`, said by `OfflineSync`), on every move, when the app is back in view and every minute (`useTabsReady` in `BottomNav`; a frame still kept is not asked for again).
Used per screen: `PageTransition.tsx` (fade through between screens), `SwipeRow.tsx` (push a row
sideways to edit or delete; `onLongPress` opens the row's menu on press and hold or right-click), `FileLink.tsx` (a CSV link that opens the share sheet on a phone),
`ContactButton.tsx` (names from the phone's contacts). The calendar and the year page turn their period by a sideways swipe
(`usePeriodSwipe`, `lib/use-period-swipe.ts`), replacing the address so back still goes Home.
Toasts can be pushed off sideways (`SwipeAway` in `AppUI.tsx`).

## Data model (Supabase, all tables RLS "own rows only", but the shared ledger's)

- `transactions`: kind `expense|income`, amount (> 0), note (may hold `#tags`), `occurred_on`
  (date), `category_id`, `subcategory` (type id), `wallet`, `source` (`text|voice`), `raw_text`,
  `shop` (an expense's shop, optional; in the phone's copy since its `VERSION` 2).
- `categories`: per user, `name` unique per user, kind, color, `monthly_budget`, plus `custom`,
  `icon`, `group_id`, `subs` (jsonb), `hidden`.
- `debts`: person, direction `lent|borrowed`, amount, `settled`, `due_on`, `wallet`,
  `settled_wallet`, `settled_at`, `part_of` (shared by the pieces of a due paid back in parts: the id of the due they were cut from; a key, not a reference).
- `transfers` (between wallets, with an optional charge saved as an expense), `wallet_balances`
  (set amounts + `low_at`) and the `wallet_totals()` function.
- `splits` (a split saved: `title`, `note` (the user's own, also put in the expense's and the dues' notes), `total`, `occurred_on`, `people` jsonb with each one's part and what they paid, `dues` jsonb with the dues it wrote, `transfers` between others, `items` and `extras` when split by item (who had what; each one's things also go in their due's and the expense's note), `tx` its expense: not a reference) and `split_groups` (`name`, `people` jsonb).
- `deposits` (savings schemes: `kind` dps, fdr or sanchay, `amount` (a DPS's monthly installment, else the sum),
  `rate`, `start_on`, `months`, `every` (sanchayapatra's months between profit payments, 0 at the end), `tax`, `closed`).
- `user_settings` (monthly budget, salary, `pay_note`), `recurring`, `goals`, `assets` (what is owned besides wallet money, for `/worth`; a gold or silver one may keep `vori` and `metal`), `metal_rates` (one per account: `rates` jsonb, taka a vori by metal, and `set_on`), `installments`, `event_budgets`.
- `price_notes` (one per entry that is one thing bought with a quantity: `item`, `qty` and `unit` in a base unit,
  kg, l or pc; the price is the entry's amount over `qty`, read with the entry, so it follows edits and goes with deletes).
- The shared ledger: `ledgers` (`owner`, `name`), `ledger_members` (`ledger_id`, `user_id`, `name`), `ledger_invites` (`code`, `expires_at`, `used_by`), `ledger_entries` (`user_id`, `amount`, `category`, `note`, `occurred_on`), `ledger_join_tries`. RLS through `is_ledger_member` / `is_ledger_owner` (security definer): members read their ledgers; nobody inserts a ledger, a member or an invite but the functions; updates are granted on the columns meant to change only (`name`; an entry's amount, category, note and day), so no update moves anyone into another ledger.
- `remittances` (`sender`, `currency`, `fx_amount`, `rate`, `incentive` as a share, `received_on`, `wallet`, and `tx`, the income entry written for it: not a reference).
- `biz_entries` (the business book: `kind` sale, cost, got or paid, `amount`, `party`, `credit` (a sale or cost on credit: needs a party; got and paid always do), `note`, `occurred_on`).
- `meter_readings` (`read_on`, unique per account and day, `reading` in kWh).
- `trips` (`name`, `tag`, `start_on`, `end_on` null while on: one such per account, `trips_one_running`; `budget`, `people` jsonb `[{name, paid}]`, `dues_on`).
- `wishes` (the wish list: `name`, `amount`, `note`, `since`, `until` (the wait's end), `state` waiting, bought, skipped or saving, `decided_on`).
- `warranties` (`name`, `bought_on`, `months`, `seller`, `amount`, `note`, and `tx`, the expense it was bought with: not a reference).
- `shopping_items` (the shopping list: `name`, `qty` and `unit` as written, `done`, and once bought `amount` and `tx`, the expense written for it: not a reference, since the tick may be sent before its entry).
- `challenges` (`kind` nospend, cap or save; `start_on`, `end_on`, a year at most; `target` (days, or the most to spend), `category` (cap), `step` (save: week n puts aside n × step), `ticks` (the weeks marked)).
- `insights` (the week's advice: one per account per week, `week` its Saturday; `lines`, the figures it was made from in `facts`, `by_ai`).
- `transactions.receipt_path`: where the receipt's photo is in the private storage bucket `receipts` (`<user id>/<entry id>.jpg`; own folder only).
- `deleted_rows` (notes of deleted `transactions` and `categories`, for the phone's copy; read only).
  `transactions.updated_at` and `categories.updated_at` are kept by triggers, never set by the app.
- `devices` (phones signed in: `device_key`, `label`, `session_id`, `last_seen_at`).
- `chat_messages` (chat history and pending entry cards), `notifications` (bell), `push_subscriptions`
  (`claim_push_subscription()`; endpoints limited to known push hosts, `lib/push-hosts.ts`).
- `ai_timings` (each chat, voice or photo answer: the whole wait on the server, the AI's part, the provider
  that answered, each one tried with its time and why it failed; written in `after()` by `/api/parse` and
  `/api/receipt` through `lib/ai-timing.ts`, cleared after `AI_TIMING_DAYS` by the cron; shown on the
  account page, "AI-র গতি", `account/AiSpeed.tsx`).
- `ai_usage` (`claim_ai_use()`), `account_recovery`, `reset_lookups` (`claim_reset_lookup()`).

Schema changes: add a new file `supabase/migrations/YYYYMMDDHHMMSS_name.sql`; never edit one that
has been applied. Enable RLS with an own-rows policy and grant to `authenticated` on every new
table (new Supabase projects do not grant automatically). The service role gets every table
by default privileges (`20261223175000_service_role_grants.sql`): without it the cron could not read them. Code should keep working before the
migration has run, as `queries.ts` does for optional columns.

## How a request flows

1. `src/proxy.ts` → `lib/supabase/proxy.ts`: refreshes the session (`getClaims`), signs out accounts
   not on the allowlist, sends signed-out users to `/login` (public: `/login`, `/auth`, `/api/cron/`,
   `/api/version`), and rewrites `/budget` to `/bn/budget` or `/en/budget` by the `lang` cookie.
   URLs never show the language; `/en/x` sets the cookie and redirects to `/x`.
2. A page (`page.tsx`) is a Server Component that renders `<PageTransition>` around a `<Suspense fallback={<PageSkeleton variant=… />}>`
   and inside it an async component that calls `await createClient()` first (that marks the rest as
   request-time work under Cache Components; read the clock only after it), loads data in parallel
   with `Promise.all`, and passes plain props to a `"use client"` `<Feature>Client.tsx`.
3. Changes go through Server Actions (`actions.ts`, `*-actions.ts`) that return
   `ActionResult { ok, message, warning?, retry? }` (`entry-actions.ts`), with the message already
   in the user's language, then call `revalidatePath("/[lang]", "layout")` so every screen refreshes.
   Validate every input on the server again; never trust the client's category, wallet or date.
4. AI: client → `/api/parse` or `/api/receipt` → `guardAi` + allowlist → `parseEntries` → cards in
   the chat → the user confirms → `/api/entries` saves them all in one statement (a card with no money paid back shows as saved at once and is sent with `keepalive`; one with a payback waits for the answer, as it may be turned away).
   Money paid back (`debt_back`, `debt_repaid`, `lib/entry-types.ts`) makes no row: it settles the
   person's open dues, oldest first, part of the last one if the money runs out (`lib/paybacks.ts`,
   worked out before anything is saved; no such due, or more than is open, answers 422 with the
   reason). The AI is sent the open dues (`openDuesText`) so it writes the name as they have it.
   The dues it settled come back in `ids.settled`, so the voice screen's "ফেরান" (`undoSaved`) opens them
   again, a due paid in part joined back into one.

## Conventions (follow these)

- **Two languages, written in place, Bangla first:** `t("আজ", "Today")`. Client: `useT()` /
  `useLang()` from `components/LangProvider`; Server Components: `getT()` (`lib/i18n-server`);
  Server Actions and Route Handlers: `actionT()` / `actionLang()` (`lib/i18n-action`). Every
  user-visible string, aria-label included, needs both. Numbers and dates via `lib/format.ts`
  (Bangla digits in `bn`).
- **Dark mode has no `dark:` classes.** Screens use light utilities (`bg-white`, `text-slate-900`,
  `bg-emerald-100`, ...); `globals.css` turns the slate scale around and maps white and light tints
  to dark ones under `.dark`. A new light tint or arbitrary colour (`bg-[#...]`) needs a matching
  `.dark` rule there, or it stays light in dark mode.
- Mobile first: the shell is fixed to the visual viewport; screens scroll inside `<main>`. Mind the
  bottom nav, the keyboard (`data-hide-nav`, `data-composer`) and safe areas.
- Accessibility is taken seriously: real buttons and links, `aria-*`, focus handling in sheets,
  `radioKeys` for button radio groups.
- Every page has a loading skeleton in its own shape (`PageSkeleton`); failures show `ErrorScreen` through the `error.tsx` boundaries in `[lang]/` and `(app)/`.
- **It should feel like an Android app.** For new screens and controls:
  - A new page goes inside `<PageTransition>` (in `page.tsx`, not a layout). Leave out a page whose
    address changes as you type, as `/search` does.
  - Use `Sheet`, `Modal` or `FloatCard` for anything that opens over the screen. Anything else that
    opens over it (a menu, a full-screen editor) calls `useBackClose(close, open)`. Its own Esc
    handler calls `e.preventDefault()`, so one key press doesn't close it twice.
  - `haptic()` only where it matters (saved, deleted, failed, a tab, a long press), never on every tap:
    the ripple already answers those.
  - A screen whose top isn't the header needs its colour in `PATH_BARS` (`lib/status-bar.ts`).
    So does a changed header colour, in `BARS`, or the status bar and the screen stop matching.
    The header turns tinted once the screen under it is scrolled (`header[data-scrolled]` in
    `globals.css`, `BARS.raised`): change both together.
  - Only `HeaderBar` and `BottomNav` carry the view-transition names `app-header` and `app-nav`.
    A second element with either name stops every page transition.
  - Leave things out with `data-no-ripple`, `data-no-pull` or `data-no-swipe`. Set `enterKeyHint` on a
    field whose Enter does something special (the chat box: `"send"`); `KeyboardHints` leaves those alone.
  - Delete by swipe still asks first (`useDeleteEntry` for an entry). A list of entries, dues and the
    like uses `SwipeRow`; a card's rounded corners and shadow go in its `outerClassName`, and a list
    card around rows gets `overflow-hidden`. A file to send uses `FileLink`; text uses `shareText`.
  - A link that moves between tabs as the bottom nav does takes `replace`, or back stops going
    straight to Home. `copyEntry(tx)` (`useAppUI`) opens a new entry filled in from an old one.
  - Home picks many entries at once (a row's menu → "বাছাই করুন"): a bar under the header counts them
    and deletes them or moves them to a category in one go (`deleteEntries`, `moveEntries` in
    `entry-actions.ts`, at most 200, one kind per move). Entries still waiting offline stay out of it.
  - A new `<form>` gets `autoComplete="off"`, or Chrome puts its autofill strip (key, card, pin) over
    the keyboard. Newer Chrome looks at the field itself, so `KeyboardHints` also gives every field
    (inputs and textareas) its own `autocomplete="off"` as it comes onto the screen, before it can have focus. Only fields that need autofill (login's email and password) name their own.
- **The app never looks like it is loading.** A new or changed expense/income, a deleted
  entry, a new due, a new transfer and every `runOrKeep` change go through the offline queue even
  online, as `live` items: the sheet closes at once and the change is on the screen at once
  (entries: `usePendingRows`; the rest: `useWaitingItems(props, applyX)`, `components/use-waiting-items.ts`,
  with one `apply…` per screen in `lib/waiting-apply.ts`, laid so a change already in the server's
  figures adds nothing twice; what was just sent stays laid over until the fresh figures come,
  `lib/sent-items.ts`; a screen with a new kind of waiting change adds it there), and `OfflineSync` saves it a moment later without a
  bar or a "waiting" mark (`WaitingBadge` hides live items while online); what can't be sent
  becomes an ordinary waiting item (`unlive`). A screen visited in the last 3 minutes opens from
  the client cache (`staleTimes.dynamic`), and `PageSkeleton` fades in only after 450 ms
  (`.skeleton-late`). Background refreshes say nothing on screen.
  The main screens remember what they last showed (`lib/remembered-screens.tsx`): each
  page hands its client file the figures unawaited (`<XClient data={figures()} />`, `figures` an async
  function returning the props, inside `<Suspense fallback={<PageSkeleton …/>}>`), and the client's
  default export draws them through `KeptScreen` with a view function made once in the file (not
  in render), so the screen is drawn at once from the kept props and the fresh ones replace them in the
  same place (React changes only what differs, nothing is built twice). Only a screen's plain view (no query) is kept,
  per account, wiped on logout and on the login page. A new main screen does the same.
  A screen that does something once when it opens (the chat sends a message handed over to it, notes
  sends those written offline) takes `kept`, the view function's second argument, and leaves that to
  the fresh one.
  Home is fetched during the login's welcome (`handHome` in the login page, `homeData`), so it opens drawn.
  So the first visit after login doesn't load either, `components/WarmScreens.tsx` asks
  `/api/warm` once per visit, when idle, for the screens not kept yet, and keeps them
  (`rememberHanded`), with the pages of this month's most spent-on categories (`&cats=1`, `topCategoriesData`) and, from 15 December to 15 January, the year's story (`reviewData`). Each page's figures are worked out in `app/[lang]/(app)/screen-data.ts`
  (`duesData`, `budgetData`, ...), used by the page and by that route alike: a new main screen
  puts its loader there and in `WARM_SCREENS`, and its name in `WarmScreens`' list.
- Speed rules: inside a screen, use `useStableRouter()` (`lib/stable-router.tsx`), not Next's `useRouter()`: that one reads the screen's place in the route tree, new on every move, so the screen was drawn again on every move, kept hidden too. A screen with waiting changes draws through `useWaitingView(props, applyX, XView)` (`components/use-waiting-items.ts`), and who is signed in comes from `useSessionUser()`, not a state set in an effect, so opening a screen draws it once. `KeptScreen` goes on with the figures drawn last when fresh ones say the same (compared as text). On the server, use `auth.getClaims()` (checked locally, the project signs with an
  ES256 key) and not `auth.getUser()` (a round trip to the auth server) unless the full, fresh
  user is needed (the account page). Code that runs on every screen loads the Supabase browser
  library with `import()`, not at the top: it is the app's biggest piece.
- Offline: new entries need client UUIDs and idempotent saves (`clientId` → row id). An edit or
  delete of a saved entry made offline waits too (`keepChange`: one per entry, an "entry" item with
  `input.id` or a "delete" item) with `base`, the entry's `updated_at` as the phone saw it; the server
  makes it only if the row still has it (`saveEntry`/`deleteTx` with `base`), else answers `conflict`
  and the change is dropped with a message. Rows carry `updated_at` (`TxRow`, `EditableTx.updated`) for this. Dues and
  transfers work the same way: a due's settle, reopen, edit or delete made offline is one waiting
  "debt" item per due (`keepDebtChange`, sent with `changeDebt`; paying part of a due needs a
  connection; a due made on the phone and not saved yet is deleted off the phone, and changed with
  base `"fresh"`, online too, waiting behind it), a transfer's delete an "untransfer" item (`keepTransferDelete`, `deleteTransfer`
  with `base`). `useWaitingDebts` and `useWaitingTransfers` lay them over the server's rows. The other screens'
  changes (budgets, salary, balances, repeating entries, goals, installments, occasions, assets, savings schemes, challenges, the shopping list, remittances, the shared ledger's entries, warranties, the business book)
  go through `runOrKeep` (`lib/offline-run.ts`): always an "action" item with the action's name
  and arguments (live while online, answered at once with `done`), made through the list in `lib/offline-actions.ts` (a new action that may
  wait goes there; a create takes `clientId` and saves it with `rowId`/`sentBefore`,
  `lib/client-id.ts`; an increment takes what the phone saw). Categories and split bills use
  `onlineOnly`: they say plainly that they need a connection. The service
  worker never caches API calls, Server Actions, or a page with a query string. Raise its cache
  names (`STATIC`, `PAGES`) when a file keeps its name but changes. A page is kept only once its
  scripts and styles are (`keepPage`): each deploy names them anew, and a kept page without its
  styles keeps Android's splash up until they come over the network. A page kept from a newer build (`buildOf`, the
  page's `"b"`) drops every other kept page and keeps them anew (`newBuild`), and the app hears a fresh page
  is in only once it is kept, so a deploy never loads the old app again and again.
  **A new version goes in quietly** (`components/SilentUpdate.tsx`): no bar, no button. Once `/api/version`
  says a newer build is out, the worker keeps its pages with their files (the "prepare" message: the main
  pages and the one on screen; pages of the old build dropped), and the app reloads itself only while it is
  out of sight (`visibilitychange` to hidden) and nothing is open, focused, being saved or held by a screen
  (`lib/update-hold.ts`, `useHoldUpdate`: the chat and voice screens while they wait), so the new app opens
  at once from the phone, each screen scrolled where it was (`keepScrollForReload`), and says so once
  (`UpdatedNote`). While one waits, the account page (which looks as it opens) offers "নতুন ভার্সন এসেছে · এখনই আনুন", which brings it in at once (`updateNow`); else it shows only the version. A new place
  where a reload would lose something (a long job, a recording) holds it with `useHoldUpdate`. The steps
  are in `lib/new-version.ts`. A new version is looked for on every move to another screen (at most every
  2 minutes), so the old app talks to the new server only briefly: Vercel's Skew Protection, which would
  keep that working, is a paid plan's. Until the new version is in, Next loads in full any screen the old app moves to (a build that differs from the server's); the worker's "prepare" drops the old version's kept pages as soon as it has the new home page (`dropOtherBuilds`), so that happens once and not on every move. Meanwhile an error of the old version against the new server (a
  script gone, a Server Action unknown: `isStaleAppError`) puts the new version in at once instead of
  showing an error (`mendWithNewVersion`: the error screen, window errors, the offline queue's sends;
  only when the server is indeed newer, at most once a minute). `public/sw.js` opens the same
  IndexedDB store as `lib/idb-kv.ts` with its own copy of the code: keep the names the same.
- Security: RLS on every table; the service role only in server code after an explicit check;
  AI endpoints check the allowlist and `guardAi`; length limits on text columns; CSV export
  neutralises formula starts; push endpoints limited to known hosts.
- Comments explain why, in plain sentences, from the user's point of view. Keep that style.
- Commit messages: one short sentence in plain English saying what the user gets
  ("See, change and delete entries waiting offline"), no `feat:` prefixes. Each piece of work gets a
  new branch from `main`, named for it (`category-page`, `login-orbit-wait`), and is merged back
  with `--no-ff` as "Merge <branch>: what the user gets". Before merging, raise `version` in
  `package.json` (a commit of its own, "Version x.y.z") for a release users should notice, and add
  that version to the top of `CHANGELOG.md` (in Bangla: what is new, what was fixed). Vercel deploys
  `main` when it is pushed; every deploy changes the build id, which open apps put in quietly (SilentUpdate). A
  merged branch is deleted, here and on GitHub.

## Environment variables (`.env.local`, and Vercel)

| Name | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | cron reminder, recovery email, password-reset lookups (login, account) |
| `SUPABASE_DB_URL` | `npm run db:migrate` only |
| `GROQ_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` (+ `*_MODEL`) | AI parsing; at least one |
| `ALLOWED_EMAILS`, `ALLOWED_PHONE` | who may sign in; set in production |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | push reminder |
| `CRON_SECRET` | `/api/cron/reminder` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `APP_URL` | recovery email (`APP_URL` defaults to `https://bdwallet.vercel.app`) |

## Commands

`npm run dev` · `npm run build` · `npm run lint` · `npm test` · `npm run db:migrate` (`-- --dry` to preview) ·
`npm run db:baseline` (once, for a database first set up by hand).

# GATEPYQ

A working, responsive GATE CSE practice MVP built with Next.js App Router, strict TypeScript, Tailwind CSS, a shadcn-style Radix Button, Lucide, KaTeX, Zod, and Supabase. The active local library is the supplied **GATE CSE 2025 Set 2** paper: 65 questions, 100 marks, MCQ/MSQ/NAT, 10 CSE subjects plus General Aptitude, and browser-local progress. No cloud credentials are needed to try it.

## Supplied 2025 paper

The active questions are stored in `src/lib/questions/data/gate-cse-2025-set-2.json`; the ten referenced diagrams are in `public/questions/gate-2025-set-2/`. `content/gate-2025-set-2-import.json` records provenance, the input hash, and counts. The file supplied 32 MCQs, 18 MSQs, and 15 NATs. Original section numbers, answer letters, and each NAT's accepted range are preserved. Every question links to its GATE Overflow discussion. Answer keys are imported from the user-supplied document, **not independently certified against an official key**. No worked explanations were supplied, so the app shows an answer-key note and source link.

Re-extract from the original saved document and its companion asset directory:

```sh
node scripts/extract-saved-paper.mjs "C:/path/to/results.php.html"
```

The extractor parses data without executing page scripts and ignores personal results, timing, charts, and engagement statistics. The original demo questions remain development fixtures and are not part of the active library. Local progress uses a new storage namespace so demonstration attempts/bookmarks cannot be confused with the real-paper IDs; old demo storage is not deleted. **Database work for this paper is deferred:** do not apply this imported dataset to the existing Supabase migration until its `imported` provenance and section fields are supported in the next database phase. No database changes were applied as part of this import.

The interface uses deep plum, lavender, and muted gold in dark mode, with warm ivory and violet in light mode. Both themes use self-hosted variable Roboto (normal and italic). Font files and their SIL Open Font License are included in `src/app/fonts`; no third-party font requests are made when browsing.

## Run locally

Install Node.js 22 LTS or newer, then from this directory:

```sh
corepack enable
corepack pnpm install
corepack pnpm dev
```

Visit http://localhost:3000. If pnpm is installed directly, `pnpm dev` works too. On the original machine, `Start.ps1` also discovers Codex's bundled Node runtime.

```sh
pnpm test
pnpm typecheck
pnpm build
```

The deployable static app is in `out/`. `next start` is not used for static exports; serve `out/` with a static host. For local production preview use `node scripts/preview.mjs` after building.

## Try the experience

1. Choose Start practising, a subject, topic, or year collection.
2. Submit each question independently, read its explanation, and retry freely.
3. Bookmark a question. Open Login → Explore demo profile to see the dashboard.
4. Expand a subject for topic progress. Open Bookmarks or Revision to practise those collections.
5. Refresh: demo data persists in this browser's localStorage. It never syncs across devices. Guest practice does not require an account.

The active 2025 year collection comes from the supplied paper. Year labels on development-only sample fixtures remain demo collection labels. There are no fabricated engagement statistics or fake external solution URLs. Empty states and all totals use the actual active catalogue.

## Configure real Supabase accounts

1. Create a Supabase project. Apply `supabase/migrations/001_initial.sql` with the SQL Editor or Supabase CLI.
2. Copy `.env.example` to `.env.local`; set `NEXT_PUBLIC_SUPABASE_URL` and the project's public anon/publishable key as `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never use a service role key in a `NEXT_PUBLIC_` variable.
3. Set `NEXT_PUBLIC_SITE_URL` to the actual deployed origin. In Supabase Auth URL settings, set that origin as Site URL and allow `<origin>/auth/callback/` and `http://localhost:3000/auth/callback/` as redirect URLs.
4. Enable email/password authentication; keep email confirmation enabled. New accounts receive private profiles through a database trigger. Confirm email before logging in.
5. Optional Google: configure the provider in Supabase and set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` before building. The UI shows the button only when enabled.
6. For seed/import scripts, supply the URL and `SUPABASE_SERVICE_ROLE_KEY` through the shell or Node's `--env-file=.env.local` option. Scripts do not automatically read `.env.local`. Run `pnpm seed` to validate, then `pnpm seed --apply` to populate the database. Rerunning an applied seed intentionally rejects duplicates.
7. Restart/rebuild after changing public environment variables. These variables are embedded at build time.

When Supabase is configured, the app uses only published database questions, not fallback demo data. Account attempts are submitted through `submit_answer`, which validates the answer and computes correctness in PostgreSQL. Private profile, attempt, and bookmark queries are restricted by RLS. Direct client writes of arbitrary correctness values are prohibited. Signed-out visitors can practise without saving cloud data.

Browser checks guard dashboard presentation; **database RLS is the authorization boundary**. Published answers are public for learning. This is not a secure exam system.

## Import curated questions

JSON is the supported import format. Each file contains an array of records matching `Question` in `src/types/index.ts`. For example:

```json
[
  {
    "id": "original-sql-001",
    "subject": "dbms",
    "topic": "SQL",
    "year": 2024,
    "session": "Original demo collection",
    "type": "MCQ",
    "marks": 1,
    "text": "Which SQL clause filters groups after aggregation?",
    "options": ["WHERE", "HAVING", "ORDER BY", "SELECT"],
    "answer": ["1"],
    "explanation": "HAVING filters groups after GROUP BY; WHERE filters rows before grouping.",
    "source": "demo",
    "published": true
  }
]
```

```sh
pnpm import:questions ./questions.json
pnpm import:questions ./questions.json --apply
```

The default is validation-only. `--apply` inserts validated records with a trusted service role key. Numeric questions require `natRange: [min,max]`, including exact answers as `[value,value]`. Option answers use zero-based string indices. MSQs require all and only the correct options. `source: "verified"` requires an HTTPS `sourceUrl`; a human must still verify authenticity and publication rights. Optional `gateoverflowUrl` and `youtubeUrl` are validated and safely opened. Text supports inline `$KaTeX$`, paragraphs, and basic code snippets, with raw HTML treated as text.

Imports validate subject/topic references, option indices, finite ranges, safe solution URL domains, duplicate IDs, and duplicate normalized statements. A unique database fingerprint also prevents duplicates across files. Question insertion is an atomic multi-row insert; subject/topic setup is idempotent. No third-party solutions are scraped. Extend the configured taxonomy in `catalog.ts` for new topics and rebuild to generate their meaningful routes. Year routes are generated from 1991 through the build year.

## Data and progress definitions

- Completion: distinct published questions attempted / published questions available.
- Accuracy: distinct attempted questions whose **latest** attempt is correct / distinct attempted questions.
- Revision: questions whose latest attempt is incorrect.
- Every attempt is kept separately; retries never inflate completion.
- Bookmarks have a unique `(user_id, question_id)` constraint.
- Optional future multiple-topic tags can use a junction table while retaining the primary topic.

## Architecture

`src/app` contains routes; `components/practice` contains the scroll-based engine and independent question cards. `lib/questions` contains the curated catalogue, evaluation, validation, and pure progress functions. `components/providers.tsx` handles demo storage and Supabase data access. `supabase/` contains schema and policy checks; `scripts/` contains trusted seed/import utilities. Theme choice is stored locally. The homepage alone contains a labeled advertisement placeholder.

## Deploy on Cloudflare

This app uses Next.js **static export**. It has no Node-only production server, server actions, middleware, or runtime API routes. Supabase provides the HTTP backend, authentication, PostgreSQL, and RLS. This is a Cloudflare-compatible architecture without a Next.js runtime adapter.

For Cloudflare Pages, connect the repository, set the project root to this folder, use build command `pnpm build`, and output directory `out`. Set public environment variables before building. Use a supported Node version (22+). The same output can be served by Cloudflare Workers Static Assets. Cloudflare setup reference: https://developers.cloudflare.com/pages/framework-guides/nextjs/deploy-a-static-nextjs-site/

The Sites-hosted preview is private by default. `.openai/hosting.json` identifies that deployment. To enable real accounts there, rebuild and republish with your own public Supabase configuration. Runtime-only secret changes cannot modify a static JavaScript bundle.

## Verification and current limits

Pure tests cover MCQ/MSQ/NAT evaluation, range endpoints, subject/topic/year selection, independent state aggregation, unique completion, latest-attempt accuracy, unpublished denominators, and malformed/duplicate imports. Run `supabase/tests/policies.sql` after migration for structural checks. **Live Supabase signup, email delivery, Google OAuth, RPC execution, and two-user RLS isolation require a configured project and have not been verified without credentials.** Before launch, test with two accounts and ensure neither can read or mutate the other's records or write attempts directly.

The small MVP fetches at most 1,000 published questions and the database's default response limit applies to attempt history. Browser rendering is batched at 20 cards with a Load more control that preserves the continuous feed. Before importing a large real library, replace catalogue/history fetching with filtered cursor pagination and aggregate SQL progress queries; otherwise totals beyond the response limit will be incomplete. Math/code, Markdown pipe tables, and standalone `![alt](https://image-url)` image paragraphs are supported in questions and explanations. A visual content editor and CMS are not included. There is no password-reset UI yet. No payments, timed mocks, rankings, or paid tests are implemented. This is an initial working MVP, not a claim of production readiness.

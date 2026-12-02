# GATEPYQ

A working, responsive GATE CSE practice MVP built with Next.js App Router, strict TypeScript, Tailwind CSS, a shadcn-style Radix Button, Lucide, KaTeX, Zod, and Supabase. The active local library is the supplied **GATE CSE 2025 Set 2** paper: 65 questions, 100 marks, MCQ/MSQ/NAT, 10 CSE subjects plus General Aptitude, and browser-local progress. No cloud credentials are needed to try it.

## Supplied 2025 paper

The active questions are stored in `src/lib/questions/data/gate-cse-2025-set-2.json`; the ten referenced diagrams are in `public/questions/gate-2025-set-2/`. `content/gate-2025-set-2-import.json` records provenance, the input hash, and counts. The file supplied 32 MCQs, 18 MSQs, and 15 NATs. Original section numbers, answer letters, and each NAT's accepted range are preserved. Every question links to its GATE Overflow discussion. Answer keys are imported from the user-supplied document, **not independently certified against an official key**. No worked explanations were supplied, so the app shows an answer-key note and source link.

Re-extract from the original saved document and its companion asset directory:

```sh
node scripts/extract-saved-paper.mjs "C:/path/to/results.php.html"
```

The extractor parses data without executing page scripts and ignores personal results, timing, charts, and engagement statistics. The original demo questions remain development fixtures and are not part of the active library. Local progress uses a separate storage namespace so demonstration attempts/bookmarks cannot be confused with the real-paper IDs; old demo storage is not deleted. The database now supports imported provenance, original section numbers, paper records, and diagram metadata. Follow [the database setup guide](supabase/README.md); `supabase/setup.sql` creates a fresh installation and imports the supplied 65 questions in one transaction. No hosted database is provisioned just by building the frontend.

The interface starts in light mode, with white and soft gray surfaces, a forest green accent, and simple bordered cards. An optional dark palette keeps the same layout and content. Both themes use self-hosted variable Roboto (normal and italic). Font files and their SIL Open Font License are included in `src/app/fonts`; no third-party font requests are made when browsing. Theme preferences use `gatepyq-theme-v3` so the refreshed design opens in light mode until a visitor chooses otherwise.

## Run locally

Install Node.js 22 LTS or newer, then from this directory:

```sh
corepack enable
corepack pnpm install
corepack pnpm dev
```

Visit http://localhost:3000. If pnpm is installed directly, `pnpm dev` works too.

```sh
pnpm test
pnpm typecheck
pnpm build
```

The deployable static app is in `out/`. `next start` is not used for static exports; serve `out/` with a static host. For local production preview use `node scripts/preview.mjs` after building.

## Before publishing to GitHub

Keep real credentials in the ignored `.env.local` file on your computer. The checked-in `.env.example` contains empty placeholders. Never prefix a server secret with `NEXT_PUBLIC_`; only the Supabase publishable key and project URL are public browser configuration.

Run `pnpm security:check` before committing or pushing. It checks the working tree, staged file versions and Git history for common credential formats, and blocks local/private files even if force-added. GitHub Actions runs the same check without receiving your Supabase keys.

Generated import batches and live reports (`content/publication/`), raw source documents, local hosting/editor configuration, caches, builds and backups stay local. Curated question JSON, public question diagrams, database migrations, source code and tests remain part of the project. Tests generate their publication SQL in memory and do not require local credentials or ignored import reports. The optional local hosting configuration is also preserved on disk without being tracked by Git.

## Try the experience

1. Choose Start practising, a subject, topic, or year collection.
2. Submit each question independently, read its explanation, and retry freely.
3. Bookmark a question. Open Login → Explore demo profile to see the dashboard.
4. Expand a subject for topic progress. Open Bookmarks or Revision to practise those collections.
5. Refresh: demo data persists in this browser's localStorage. It never syncs across devices. Guest practice does not require an account.

The active 2025 year collection comes from the supplied paper. Year labels on development-only sample fixtures remain demo collection labels. There are no fabricated engagement statistics or fake external solution URLs. Empty states and all totals use the actual active catalogue.

## Configure real Supabase accounts

1. Create a Supabase project. For a fresh project, run `supabase/setup.sql` in the SQL Editor. For an existing installation, apply only outstanding migrations in order: 002 adds the question bank; 003 preserves alternative answer keys. See [the database guide](supabase/README.md) for the CLI migration alternative.
2. Copy `.env.example` to `.env.local`; set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Only public keys belong in `NEXT_PUBLIC_` variables.
3. Set `NEXT_PUBLIC_SITE_URL` to the actual deployed origin. In Supabase Auth URL settings, set that origin as Site URL and allow `<origin>/auth/callback/` and `http://localhost:3000/auth/callback/` as redirect URLs.
4. Enable email/password authentication; keep email confirmation enabled. New accounts receive private profiles through a database trigger. Confirm email before logging in.
5. Optional Google: configure the provider in Supabase and set `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true` before building. The UI shows the button only when enabled.
6. Trusted import/storage scripts automatically read `.env.local`. Set `SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY`) there. `pnpm seed` validates the real 65-question paper; `pnpm seed --apply` imports it if not already seeded by `setup.sql`. Rerunning an applied seed rejects duplicates. `pnpm db:storage --apply` creates the diagram/PDF buckets and uploads the packaged diagrams.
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

Imports validate subject/topic references, option indices, finite ranges, safe solution URL domains, duplicate IDs, original numbering, and duplicate normalized statements within a paper. Database constraints also prevent duplicates across files for the same paper; a repeated question in a different paper is allowed. Taxonomy, papers, questions and asset metadata are inserted through one atomic transaction. No third-party solutions are scraped. Extend the configured taxonomy in `catalog.ts` for new topics and rebuild to generate their routes. Year routes are generated from 1991 through the build year.

## Data and progress definitions

- Completion: distinct published questions attempted / published questions available.
- Accuracy: distinct attempted questions whose **latest** attempt is correct / distinct attempted questions.
- Revision: questions whose latest attempt is incorrect.
- Every attempt is kept separately; retries never inflate completion.
- Bookmarks have a unique `(user_id, question_id)` constraint.
- Optional future multiple-topic tags can use a junction table while retaining the primary topic.

## Architecture

`src/app` contains routes; `components/practice` contains the scroll-based engine and independent question cards. `lib/questions` contains the curated catalogue, evaluation, validation, and pure progress functions. `components/providers.tsx` handles demo storage and Supabase data access. `supabase/` contains schema and policy checks; `scripts/` contains trusted extraction, seed and import utilities. Theme choice is stored locally.

## Deploy on AWS

The prepared architecture is **private S3 + CloudFront for the website, with Supabase PostgreSQL/Auth/Storage as the backend**. This app uses Next.js static export and does not require a Node.js production server. AWS hosting does not automatically provision or connect the Supabase database.

Follow [the AWS deployment guide](docs/AWS-DEPLOYMENT.md) for the CloudFormation template, production configuration checks, custom domain, and upload workflow. `pnpm build:production` requires the real backend configuration; `pnpm aws:deploy` previews its plan and only writes to AWS with `--apply`. This checkout has not provisioned AWS resources. Run `pnpm db:check` to verify the configured Supabase connection using read-only requests.

Use [the paper import guide](docs/PAPER-IMPORTS.md) to extract saved HTML and validate question papers and their diagrams. The seed fixture contains 2025 Set 2; the supplied collection prepares 1,854 questions across 27 papers and 247 diagrams. Eleven source questions need missing keys or a missing image and remain excluded. See the ignored local `content/publication/` directory for generated import batches, SQL, source reports and the latest verified live status.

## Verification and current limits

Pure tests cover evaluation, browsing and progress. PostgreSQL integration tests execute the SQL in PGlite with Supabase's role/identity contract simulated, including two-user isolation, server grading, import rollback, migration data preservation, and pagination past 1,000 records. Run `supabase/tests/policies.sql` in a hosted project for structural checks. Live signup, email delivery, Google OAuth, PostgREST and Storage uploads still require verification against a connected Supabase project.

The app fetches lightweight catalogue metadata in cursor-paginated requests, then fetches/caches full question bodies for rendered cards. Latest attempts and bookmarks are paginated too; the 1,000-row truncation is removed. Browser rendering remains batched at 20 cards with Load more. SQL progress aggregates are available through `get_my_progress()`. Text search runs on the database. Math/code, Markdown tables and standalone image paragraphs are supported. A visual content editor/CMS, password-reset UI, payments, timed mocks, rankings and paid tests are not included. Production load testing is still needed before claiming capacity for 500 simultaneous students.

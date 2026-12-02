# GatePYQ database

This is the database package for the GATE CSE question bank. It supports MCQ, MSQ and NAT questions, all years/sets, imported source references, original section numbers, diagrams, private student progress and bookmarks.

The database is **PostgreSQL managed by Supabase**. AWS S3/CloudFront hosts the frontend; Supabase continues to provide the API, Auth and Storage. See [AWS deployment](../docs/AWS-DEPLOYMENT.md) and [2023–2025 paper preparation](../docs/PAPER-IMPORTS.md). Local schema tests pass, but a live project must still be configured and verified.

## Connect locally before AWS

If `setup.sql` has already been applied, retain the existing database. Fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` using the project's Connect dialog. A secret/service-role key is not needed for the frontend connection. Keep `NEXT_PUBLIC_SITE_URL=http://localhost:3000` while developing locally.

```sh
pnpm db:check --config-only
pnpm db:check
```

The live check reads the public tables and a published question using the same topic relation as the app, then verifies that the Auth endpoint responds. It does not write database rows or require AWS/a production domain. Restart the dev server after updating `.env.local`. In Supabase Auth URL Configuration, use `http://localhost:3000` as the local Site URL and add `http://localhost:3000/auth/callback/` to the redirect allowlist. Verify a real signup, confirmation email, login, bookmark and saved attempt separately.

## New Supabase project

1. Create/select a Supabase project. Open **SQL Editor**.
2. Run the complete contents of [`setup.sql`](setup.sql) once as the database owner. It creates the tables, functions, grants, policies, indexes, and imports the supplied **2025 Set 2 paper: 65 questions, 100 marks**. Everything is one transaction. This file is for a fresh project; it deliberately stops if the application tables already exist.
3. Check that `public.questions` has 65 rows and `public.exam_papers` has one row. Questions from other papers have not been supplied or invented.
4. Copy `.env.example` to `.env.local`. Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`). The browser only needs these public values.
5. For trusted local imports/uploads, put `SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY`) in `.env.local`. This value is only consumed by the local scripts, not the application bundle.
6. Run `pnpm db:storage` to validate the ten packaged diagrams; run `pnpm db:storage --apply` to create the buckets and upload them. Existing images are retained. The application falls back to packaged diagrams while Storage is being configured.
7. Set `NEXT_PUBLIC_SITE_URL` to the deployed frontend origin. Configure that origin and `/auth/callback/` in Supabase Auth's redirect settings, choose your login providers, and configure email delivery for public email signup.
8. Run `pnpm build` and deploy the resulting `out/` folder through your existing hosting workflow. Public environment variables are embedded at build time.

## Existing installation

If `001_initial.sql` has already been applied, apply only [`migrations/002_question_bank.sql`](migrations/002_question_bank.sql). It retains users, questions, attempts and bookmarks; namespaces existing topic IDs with cascading references; and creates paper records for legacy questions.

Then run `pnpm seed` for validation and `pnpm seed --apply` to import the supplied real paper if it is not already present. A duplicate import aborts without overwriting existing questions. Do not run `setup.sql` or reapply the first migration on an existing installation.

If your project uses the Supabase CLI, keep the migration history in sync and apply the outstanding migration through that workflow instead of mixing SQL Editor and CLI history. `setup.sql` is the convenient first-time SQL Editor alternative, not an extra migration.

## Tables

| Table | Purpose | Browser access |
| --- | --- | --- |
| `subjects` | Subject catalogue | Read |
| `topics` | Topics, keyed by subject and topic slug | Read |
| `exam_papers` | Year, paper code and session/set | Read papers with published questions |
| `questions` | Text/LaTeX, options, answer, NAT range, provenance, original numbers, publication status | Read published questions |
| `question_assets` | Diagram paths and alternative text | Read assets of published questions |
| `profiles` | Student display name and avatar | Read/update own profile |
| `question_attempts` | Every submitted attempt and server-calculated correctness | Read own; write through `submit_answer` |
| `bookmarks` | Saved question IDs | Read/add/remove own |

The app remains a public learning/practice library: published answer keys are readable. Students cannot publish/edit question content, assign correctness, or import questions. Content administration uses the Supabase dashboard or a trusted local script; a browser admin editor is not included.

## Add another paper

Prepare a JSON array using the current file in `src/lib/questions/data/` as the example. Every imported question needs its own stable `id`, known subject/topic, year, session, type, marks, text, options, answer, explanation, `source: "imported"`, HTTPS `sourceUrl`, `paperSection`, `originalNumber`, and `published`. Original numbers are unique within a paper and section. LaTeX stays inside `$...$`; code and Markdown diagrams remain supported.

```sh
pnpm import:questions path/to/paper.json
pnpm import:questions path/to/paper.json --apply
pnpm db:storage path/to/paper.json
pnpm db:storage path/to/paper.json --apply
```

Imports are limited to 1,000 questions per atomic batch; use one file per paper. The importer writes taxonomy, papers, questions and asset metadata in a single database transaction. Duplicate IDs, repeated content in the same paper, reused original numbers and invalid answers abort the batch. Repeated content in a different paper is allowed. Existing published records are never silently overwritten.

MCQ/MSQ answers use zero-based strings (`["1"]` means option B). A NAT has no options, one finite numeric answer, and `natRange: [minimum, maximum]`; exact answers use equal endpoints. `imported` records retain that provenance and are not relabelled as independently verified.

Local diagram paths use `/questions/<paper-folder>/<filename>.png` (JPEG/WebP also work). Put those files under `public/questions/` before importing/uploading. The Storage script maps the same path into the `question-assets` bucket. That bucket serves public diagrams; `paper-originals` is a separate private bucket for source PDFs. Bucket creation/uploads use the Storage API. No Storage metadata tables are modified by SQL. Original PDFs are uploaded separately through the dashboard or a trusted Storage API client.

## Loading and progress

The frontend pages through lightweight question metadata using a stable ID cursor. It fetches full question bodies only for rendered cards and caches them in the current session. Text search runs against the database; it does not require downloading all questions. Attempts and bookmarks are also paginated, so totals are not truncated at 1,000 rows.

`get_my_latest_attempts(p_after, p_limit)` reads the signed-in student's latest answer per published question. `get_my_progress()` returns total/attempted/correct counts for the whole bank and each subject/topic. Retries retain history and do not inflate completion. Both functions use the authenticated identity, not a client-supplied user ID.

## Validate changes

```sh
pnpm db:prepare
pnpm db:prepare --check
pnpm test
pnpm typecheck
pnpm build
```

`db:prepare` regenerates `setup.sql` and `seed.sql` from the migrations and the current paper. The tests execute the SQL in PGlite's PostgreSQL engine and simulate Supabase's roles and `auth.uid()` with two student identities. They test grading, row access, import rollback, data preservation during upgrade, and pagination beyond 1,000 questions. `tests/policies.sql` is also usable as a structural check in the hosted SQL Editor.

Local PostgreSQL tests do not verify hosted Auth email delivery, the live PostgREST API, actual Storage uploads, or performance with 500 simultaneous users. Those checks require a connected Supabase project. Take backups of the hosted database as the question bank grows.

References: [Supabase migrations](https://supabase.com/docs/guides/local-development/database-migrations), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), [database function privileges](https://supabase.com/docs/guides/database/functions), [Storage](https://supabase.com/docs/guides/storage/buckets/fundamentals).

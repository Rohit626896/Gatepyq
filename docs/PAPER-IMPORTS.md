# Prepare and import GATE CSE papers

The local seed fixture remains **2025 Set 2**: 65 questions and 100 marks. The supplied HTML collection now prepares **1,854 questions across 27 papers**, including that fixture, and **247 diagrams**. The latest live counts and any remaining question IDs are recorded in `content/publication/published-status.json` and `verified-public-status.json`.

The supplied documents contain 1,865 question records in total. Eleven source questions are excluded: ten have no supplied answer key, and one lacks its companion diagram. See `content/publication/review-needed.json`; no replacement answers or diagrams were invented. The supplied collection includes 2023 Main, 2024 Set 2, and both 2025 sets, but is not a claim that every historical year/set was provided.

The database supports multiple years and sets. A new paper uses a distinct `(year, session)` and each question keeps its stable ID, original section/number, subject/topic, question type, marks, options, answer key and accepted numerical range.

## The prepared collection

Only saved GATE CSE HTML files and their question diagrams are processed. Other documents, presentations and unrelated files are ignored. Headings determine the paper metadata: the supplied `20132.html` is 2015 Set 3, and `pyq2023.html` is 2003.

```sh
pnpm prepare:saved-papers "path/to/saved-papers"
```

The command writes each validated paper under `content/papers/`, packages its diagrams, and produces two import batches, a manifest, an idempotent SQL import, and a review report in `content/publication/`. It makes no cloud writes. The atomic database RPC limit remains 1,000 questions per call; batches keep papers together. The generated SQL wraps all calls in one transaction and skips existing question IDs.

For the existing project, upload the diagrams before publishing rows:

```sh
pnpm db:storage content/publication/batch-1.json --apply
pnpm db:storage content/publication/batch-2.json --apply
pnpm publish:papers
pnpm publish:papers --apply
```

The publish command first reads existing IDs, preserves seeded questions, and publishes only missing records. A project still using migration 002 cannot grade alternative MCQ keys or disjoint numerical ranges. In that case, ordinary questions are published and the remaining four records plus migration 003 are written to `content/publication/finish-publication.sql`. Run that file in the existing project's Supabase SQL Editor, then verify public counts. Do not rerun the fresh-project `setup.sql`.

`content/publication/import-papers.sql` is the full SQL Editor alternative, including the grading upgrade. Both generated SQL files are safe to rerun without duplicating IDs or deleting student progress.

## Source material and format

Provide each actual paper with its answer key and diagrams. PDFs or saved question pages must first be extracted and reviewed into the existing question JSON format. This preparation command is not an automatic PDF parser or a browser upload screen. The older `extract-saved-paper.mjs` intentionally supports only the particular supplied 2025 Set 2 HTML document; do not use it unchanged for other papers.

For a saved results HTML document with its companion image folder, use:

```sh
pnpm extract:paper path/to/results.php.html
```

This reads local files without running page scripts or downloading website content. It writes draft question JSON under `content/papers/` and copies supported diagrams into `public/questions/<paper-id>/`. Missing keys, missing diagrams, unknown question types and invalid mathematics stop extraction rather than producing invented answers or placeholders. `--skip-images` works only when all referenced diagrams are already packaged. Existing diagrams with different bytes are not overwritten.

Review the subject/topic assignments and compare every key, option and shared passage with the supplied paper. The category/tag mappings are heuristics. After content review, `--publish` explicitly produces records with `published: true`; it does not upload anything. `--out-dir` selects a separate output directory. Keep the original saved HTML and companion folder together for later comparison.

Question content preserves display equations, emphasis, underlined schema keys, subscripts, inline code and code-block indentation. HTML tables use a `:::question-table` block containing validated JSON cells with `text`, `header`, `rowSpan` and `colSpan`, plus a table-level `bordered` flag. This keeps merged headers and side-by-side programs intact; do not flatten these blocks into Markdown table rows. The renderer also accepts existing Markdown tables. Table text is escaped and only the supported inline formatting tags are rendered.

Deploy the matching renderer before publishing content that uses the structured table format. Import commands insert missing IDs; they do not overwrite existing question bodies. Correct existing bodies with a reviewed content-only update that preserves IDs, answer keys, numbering and student progress. Automated rendering checks verify content structure and mathematics; exact PDF appearance must also be compared visually against the original PDFs.

Use one JSON array per paper in `content/papers/`, for example `gate-cse-2023-set-1.json`. Follow the current real records in `src/lib/questions/data/gate-cse-2025-set-2.json` and [the database field guide](../supabase/README.md). A consistent session name such as `Set 1` is required across files; ambiguous aliases that produce the same paper ID are rejected.

Important fields:

- `source: "imported"`, an HTTPS `sourceUrl`, `paperSection` and `originalNumber` preserve the supplied provenance.
- `answer` contains zero-based strings: `["1"]` is B. For MSQ, `["0","2"]` requires A and C together. For an MCQ with an alternative key, either A or C alone is accepted; selecting multiple options remains invalid.
- NAT has no options and needs `natRange: [min,max]`; an exact answer uses equal bounds. Disjoint accepted intervals use successive pairs, for example `[819,820,205,205]` accepts 819–820 or exactly 205 and rejects the gap. Migration 003 applies the same rules in PostgreSQL.
- Use the existing taxonomy in `src/lib/questions/catalog.ts`. Add and review missing taxonomy explicitly before importing, then rebuild its subject/topic routes.
- `published: false` retains a draft; changing it to true is a content publication decision. Validate keys and diagrams before publishing.

Store diagrams at versioned paths under `public/questions/<paper-folder>/` and reference them with standalone Markdown image paragraphs. The preparation command verifies every local diagram it finds in question text, options and explanations. Keep original PDFs outside `public/`; upload originals separately to the private `paper-originals` Storage bucket.

## Validate all files together

The simple single-bundle command is useful for smaller collections. The full supplied bank exceeds its 1,000-question limit; use `prepare:saved-papers` for the prepared multi-batch collection.

```sh
pnpm prepare:papers src/lib/questions/data --from 2025 --to 2025
```

The older 2004/2006 papers use different totals from modern papers, so do not use the modern `--complete-papers` check for those years. Check their original numbering and totals against the source documents.

Put the future 2023–2025 batch in its own directory, so earlier papers are not included accidentally:

```sh
pnpm prepare:papers content/papers/2023-2025 --from 2023 --to 2025 --complete-papers --require-all-years --output .tools/imports/gate-2023-2025.json
```

This command validates questions, mathematics and duplicates across the files, verifies local diagrams, writes the import array and a manifest with paper totals and source/asset hashes. It makes no database or cloud writes. Without `--output` it reports validation only.

`--complete-papers` requires each supplied CSE paper to have 65 questions, 100 marks, 10 aptitude and 55 CS questions. `--require-all-years` requires at least one supplied paper from every year in the range; it does **not** certify that every official set/session for those years has been supplied. Compare the manifest with the source papers you intend to publish. Human answer-key review is still required.

The current atomic import limit is 1,000 questions. For a larger collection, use separate reviewed paper batches. A repeated question in a different paper is allowed; duplicate IDs, numbering or normalized statements within the same paper abort validation/import.

You can verify the existing paper without preparing output:

```sh
pnpm prepare:papers src/lib/questions/data --from 2023 --to 2025 --complete-papers
```

This correctly reports 2023 and 2024 as not supplied yet.

## Upload and import into the live backend

Configure the live project and the local server-only key first, following [the database setup guide](../supabase/README.md). Then validate again:

```sh
pnpm import:questions .tools/imports/gate-2023-2025.json
pnpm db:storage .tools/imports/gate-2023-2025.json
```

After reviewing the prepared batch, upload diagrams before making the questions visible:

```sh
pnpm db:storage .tools/imports/gate-2023-2025.json --apply
pnpm import:questions .tools/imports/gate-2023-2025.json --apply
pnpm deploy:check --live
```

The question import is one PostgreSQL transaction. Storage uploads are separate operations; they are not part of that database transaction. The scripts do not overwrite published questions or existing diagrams. Use new asset paths for corrected images.

If `setup.sql` already imported 2025 Set 2, omit that paper from the next applied batch. Importing it again deliberately rejects duplicates; existing student progress is preserved rather than reset. Ordinary imports into already generated 2023–2025 routes appear from the live database without rebuilding the frontend. Rebuild/redeploy when adding taxonomy, routes, environment settings, or packaged diagram fallbacks.

## Confirm the published collection

In the Supabase SQL Editor, review the actual rows per paper:

```sql
select year, session, publication_status, count(*) as questions, sum(marks) as marks
from public.questions
group by year, session, publication_status
order by year, session, publication_status;
```

Check the live year/session filters, diagram rendering, MCQ/MSQ/NAT submissions and saved progress. The presence of a local JSON file does not make that paper available from the live database.

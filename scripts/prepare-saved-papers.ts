import {readFile, readdir, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {parseArgs} from 'node:util';
import {extractSavedPaper, type ExtractionIssue} from './extract-gate-paper';
import {publicationBatches, publicationSql} from './lib/paper-publication';

const {parse} = createRequire(import.meta.url)('next/dist/compiled/node-html-parser');
const {values, positionals} = parseArgs({allowPositionals: true, options: {
  output: {type: 'string', default: 'content/publication'},
}});
if (positionals.length !== 1) throw new Error('Usage: pnpm prepare:saved-papers path/to/papers [--output content/publication]');
const source = path.resolve(positionals[0]);
const output = path.resolve(values.output!);
await mkdir(output, {recursive: true});
const inputs: unknown[] = [];
const sources = [];
for (const filename of (await readdir(source)).filter(name => /\.html?$/i.test(name)).sort()) {
  const raw = await readFile(path.join(source, filename), 'utf8');
  const document = parse(raw);
  if (!/GATE\s+CSE/i.test(document.querySelector('.exam_name')?.text || '')) continue;
  const issues: ExtractionIssue[] = [];
  const questions = await extractSavedPaper(path.join(source, filename), {quiet: true, draft: false, onIssue: issue => issues.push(issue)});
  const originalCount = document.querySelectorAll('.res_question').length;
  if (questions.length + issues.length !== originalCount) throw new Error(`Question accounting does not match ${filename}`);
  inputs.push(questions);
  sources.push({file: filename, sha256: createHash('sha256').update(raw).digest('hex'), year: questions[0].year,
    session: questions[0].session, supplied: originalCount, prepared: questions.length, issues});
}
if (!inputs.length) throw new Error('No saved GATE CSE papers were found. Other file types were ignored.');
// The original seeded paper remains a separate fixture and is included once.
const original = JSON.parse(await readFile('src/lib/questions/data/gate-cse-2025-set-2.json', 'utf8'));
if (!sources.some(paper => paper.year === 2025 && paper.session === 'Set 2')) inputs.push(original);
const batches = publicationBatches(inputs);
const assets = new Map<string, {path: string; sha256: string; bytes: number}>();
for (const {payload} of batches) for (const asset of payload.p_assets) {
  if (assets.has(asset.storage_path)) continue;
  const filename = path.resolve('public', asset.storage_path);
  if (!filename.startsWith(path.resolve('public') + path.sep)) throw new Error('An asset path leaves public/.');
  const bytes = await readFile(filename);
  assets.set(asset.storage_path, {path: asset.storage_path, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length});
}
const migration = await readFile('supabase/migrations/003_alternative_answers.sql', 'utf8');
const sqlFile = path.join(output, 'import-papers.sql');
await writeFile(sqlFile, publicationSql(batches, migration));
for (const [index, batch] of batches.entries()) {
  await writeFile(path.join(output, `batch-${index + 1}.json`), JSON.stringify(batch.questions, null, 2) + '\n');
}
const issues = sources.flatMap(paper => paper.issues.map(issue => ({file: paper.file, ...issue})));
const papers = sources.map(({issues: excluded, ...paper}) => ({...paper, excluded: excluded.length}));
const manifest = {questions: batches.reduce((sum, batch) => sum + batch.questions.length, 0),
  papers: sources.length + (inputs.length > sources.length ? 1 : 0), batches: batches.length,
  excluded: issues.length, suppliedPapers: papers, assets: [...assets.values()]};
await writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(path.join(output, 'review-needed.json'), JSON.stringify(issues, null, 2) + '\n');
const summary = '# Supplied GATE paper publication\n\n'
  + `${manifest.questions} validated questions in ${manifest.papers} papers; ${assets.size} diagrams. ${issues.length} source questions need review and are excluded from publication.\n\n`
  + '| Source file | Paper | Supplied | Prepared | Needs review |\n|---|---|---:|---:|---:|\n'
  + papers.map(paper => `| ${paper.file} | ${paper.year} ${paper.session} | ${paper.supplied} | ${paper.prepared} | ${paper.excluded} |`).join('\n')
  + '\n\nThe original 2025 Set 2 paper is included once. Paper headings determine years and sets; filenames are not treated as exam metadata.\n\n'
  + 'No database or Storage writes were made. Run import-papers.sql in the existing Supabase project SQL Editor to apply the additive grading upgrade and insert only missing question IDs. It can be rerun without duplicating questions or deleting progress. Use batch-N.json with db:storage to upload their diagrams.\n\n'
  + '| Source | Question | Reason |\n|---|---|---|\n'
  + issues.map(issue => `| ${issue.file} | ${issue.postId} / Q${issue.originalNumber} | ${issue.message.replace(/\s+/g, ' ').replace(/\|/g, '/')} |`).join('\n') + '\n';
await writeFile(path.join(output, 'README.md'), summary);
console.table(papers.map(({file, year, session, prepared, excluded}) => ({file, year, session, prepared, excluded})));
console.log(`Prepared ${manifest.questions} questions, ${manifest.papers} papers, ${assets.size} diagrams in ${batches.length} batches. Review: ${issues.length} questions.`);
console.log(`SQL: ${sqlFile}. No database rows or cloud files changed.`);

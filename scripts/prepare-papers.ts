import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { preparePaperBundle } from './lib/paper-bundle';

const {values, positionals} = parseArgs({allowPositionals: true, options: {
  from: {type: 'string', default: '2023'}, to: {type: 'string', default: '2025'},
  output: {type: 'string'}, 'complete-papers': {type: 'boolean'}, 'require-all-years': {type: 'boolean'},
}});
if (positionals.length !== 1) throw new Error('Usage: pnpm prepare:papers directory [--from 2023 --to 2025] [--complete-papers] [--require-all-years] [--output bundle.json]');
const directory = path.resolve(positionals[0]);
const files = (await readdir(directory, {withFileTypes: true})).filter(file => file.isFile() && file.name.endsWith('.json') && !file.name.endsWith('.manifest.json')).map(file => path.join(directory, file.name)).sort();
if (!files.length) throw new Error('No paper JSON files found. PDFs must first be extracted and checked against their answer keys.');
const sources = await Promise.all(files.map(async filename => {
  const raw = await readFile(filename, 'utf8');
  try { return {filename, data: JSON.parse(raw), sha256: createHash('sha256').update(raw).digest('hex')}; }
  catch { throw new Error(`Invalid JSON: ${path.basename(filename)}`); }
}));
const bundle = preparePaperBundle(sources.map(source => source.data), {
  fromYear: Number(values.from), toYear: Number(values.to), completePapers: values['complete-papers'], requireAllYears: values['require-all-years'],
});
const publicRoot = path.resolve('public');
const assets = await Promise.all([...new Set(bundle.payload.p_assets.map(asset => asset.storage_path))].map(async storagePath => {
  const filename = path.resolve(publicRoot, storagePath);
  if (!filename.startsWith(publicRoot + path.sep) || !/\.(png|jpe?g|webp)$/i.test(filename)) throw new Error(`Invalid local diagram path: ${storagePath}`);
  const bytes = await readFile(filename).catch(() => { throw new Error(`Missing diagram: public/${storagePath}`); });
  return {path: storagePath, sha256: createHash('sha256').update(bytes).digest('hex')};
}));
const manifest = {fromYear: Number(values.from), toYear: Number(values.to), questions: bundle.questions.length,
  papers: bundle.papers, missingYears: bundle.missingYears,
  sources: sources.map(source => ({file: path.basename(source.filename), sha256: source.sha256})), assets};
console.table(bundle.papers.map(({year, session, questions, marks, published}) => ({year, session, questions, marks, published})));
if (bundle.missingYears.length) console.log(`Not supplied yet: ${bundle.missingYears.join(', ')}. No questions have been invented.`);
if (values.output) {
  const output = path.resolve(values.output);
  if (!output.endsWith('.json') || files.includes(output)) throw new Error('Choose a new output .json path outside the input files.');
  await mkdir(path.dirname(output), {recursive: true});
  await writeFile(output, JSON.stringify(bundle.questions, null, 2) + '\n');
  await writeFile(output.replace(/\.json$/, '.manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Prepared ${bundle.questions.length} questions and ${assets.length} diagrams. Bundle: ${values.output}`);
} else console.log(`Validated ${bundle.questions.length} questions and ${assets.length} diagrams. No files or database rows changed; add --output to prepare an import bundle.`);

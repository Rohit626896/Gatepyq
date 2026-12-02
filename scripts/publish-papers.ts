import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import {collectPages} from '../src/lib/questions/database';
import {publicationBatches, publicationSql} from './lib/paper-publication';
import {supabaseConnectionConfig} from './lib/supabase-connection';

const config = supabaseConnectionConfig(process.env);
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key || key.startsWith('sb_publishable_')) throw new Error('Configure the server-only Supabase import key locally.');
const directory = 'content/publication';
const files = (await readdir(directory)).filter(name => /^batch-\d+\.json$/.test(name)).sort();
const batches = publicationBatches(await Promise.all(files.map(async file => JSON.parse(await readFile(`${directory}/${file}`, 'utf8')))));
const db = createClient(config.supabaseUrl, key, {auth: {persistSession: false, autoRefreshToken: false}});
const readIds = () => collectPages(after => db.from('questions').select('id,year,session,publication_status', {count: 'exact'})
  .gt('id', after).order('id').limit(500), row => row.id);
const before = await readIds();
const existing = new Set(before.map(row => row.id));
const needsAlternatives = (q: typeof batches[number]['questions'][number]) => q.type === 'MCQ' && q.answer.length > 1 || q.type === 'NAT' && (q.natRange?.length || 0) > 2;
const special = batches.flatMap(batch => batch.questions.filter(q => !existing.has(q.id) && needsAlternatives(q)));
const normalInputs = batches.map(batch => batch.questions.filter(q => !existing.has(q.id) && !needsAlternatives(q))).filter(input => input.length);
const normal = normalInputs.length ? publicationBatches(normalInputs) : [];
console.log(`Prepared ${normal.reduce((sum, batch) => sum + batch.questions.length, 0)} regular questions and ${special.length} alternative-key questions not already in the database.`);
if (!process.argv.includes('--apply')) {
  console.log('Read-only plan; no database writes. Add --apply to publish.');
} else {
  await writeFile(`${directory}/before-publication.json`, JSON.stringify({questions: before}, null, 2) + '\n');
  let deferred: typeof special = [];
  let inserted = 0;
  if (special.length) {
    const specialBatch = publicationBatches([special])[0];
    const {data, error} = await db.rpc('import_question_batch', specialBatch.payload);
    if (error) {
      if (error.code !== '23514') throw new Error(`Alternative-key import failed: ${error.message}`);
      deferred = special;
      const migration = await readFile('supabase/migrations/003_alternative_answers.sql', 'utf8');
      await writeFile(`${directory}/finish-publication.sql`, publicationSql([specialBatch], migration));
      console.log(`${deferred.length} questions need the additive answer-key upgrade. Prepared finish-publication.sql; no fallback answers were inserted.`);
    } else { inserted += Number(data); console.log(`Published ${data} alternative-key questions.`); }
  }
  for (const batch of normal) {
    const {data, error} = await db.rpc('import_question_batch', batch.payload);
    if (error) throw new Error(`Question import failed: ${error.message}`);
    inserted += Number(data);
    console.log(`Published ${data} questions from this batch.`);
  }
  const publicClient = createClient(config.supabaseUrl, config.publicKey, {auth: {persistSession: false, autoRefreshToken: false}});
  const visible = await collectPages(after => publicClient.from('questions').select('id,year,session', {count: 'exact'}).eq('publication_status', 'published')
    .gt('id', after).order('id').limit(500), row => row.id);
  const publishedIds = new Set(visible.map(row => row.id));
  const missing = batches.flatMap(batch => batch.questions).filter(q => !publishedIds.has(q.id));
  if (missing.some(q => !deferred.some(item => item.id === q.id))) throw new Error('A prepared regular question is not visible through the public website API.');
  const result = {inserted, publicQuestions: visible.length, publicPapers: new Set(visible.map(row => `${row.year}:${row.session}`)).size,
    remainingQuestionIds: missing.map(q => q.id), answerUpgradeRequired: missing.length > 0};
  await writeFile(`${directory}/published-status.json`, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
}

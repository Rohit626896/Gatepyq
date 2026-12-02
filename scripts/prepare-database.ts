import { readFile, writeFile } from 'node:fs/promises';
import { seedSql } from './lib/question-import';

const paper = JSON.parse(await readFile('src/lib/questions/data/gate-cse-2025-set-2.json', 'utf8'));
const seed = seedSql(paper);
const migrations = await Promise.all(['001_initial.sql', '002_question_bank.sql', '003_alternative_answers.sql'].map(name => readFile(`supabase/migrations/${name}`, 'utf8')));
const setup = '-- GATEPYQ: run once in a NEW Supabase project, as the database owner.\n' +
  '-- Existing installations: apply only outstanding migrations; do not run this bootstrap.\n' +
  '-- This file creates the schema and imports the supplied 65 questions in one transaction.\n' +
  '-- Generated with pnpm db:prepare. No credentials are included.\n\nbegin;\n\n' +
  migrations.join('\n\n') + '\n\n' + seed + '\ncommit;\n';
for (const [file, content] of [['supabase/seed.sql', seed], ['supabase/setup.sql', setup]]) {
  if (process.argv.includes('--check')) {
    if (await readFile(file, 'utf8') !== content) throw new Error(`${file} is stale. Run pnpm db:prepare.`);
  } else await writeFile(file, content);
}
console.log(process.argv.includes('--check') ? 'Database SQL files are current.' : 'Created supabase/setup.sql and supabase/seed.sql (65 real questions).');

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { localQuestions } from '../src/lib/questions/library';
import { demoQuestions } from '../src/lib/questions/catalog';
import { buildImportPayload, seedSql } from '../scripts/lib/question-import';
import { collectPages, questionFromRow, questionSummaryFromRow, CATALOGUE_COLUMNS } from '../src/lib/questions/database';
import {publicationBatches, publicationSql} from '../scripts/lib/paper-publication';

// Supabase owns auth in production. Only its minimal roles/users/uid contract is mocked here.
const authHarness = `
 create role anon nologin;
 create role authenticated nologin;
 create role service_role nologin bypassrls;
 create schema auth;
 create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}');
 create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
 $$;
 grant usage on schema public, auth to anon, authenticated, service_role;
 grant execute on function auth.uid() to anon, authenticated, service_role;
`;
const userA = '00000000-0000-0000-0000-000000000001';
const userB = '00000000-0000-0000-0000-000000000002';
let db: PGlite;
before(async () => {
 db = new PGlite();
 await db.exec(authHarness);
 await db.exec(await readFile('supabase/setup.sql', 'utf8'));
 await db.query('insert into auth.users(id,raw_user_meta_data) values ($1,$2),($3,$4)', [userA, {display_name: 'Student A'}, userB, {display_name: 'Student B'}]);
});
after(async () => { await db?.close(); });

async function transaction(work: () => Promise<void>) {
 await db.exec('begin');
 try { await work(); } finally { await db.exec('rollback'); }
}
async function role(name: 'anon' | 'authenticated' | 'service_role', user = '') {
 await db.exec(`set local role ${name}`);
 await db.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
}
async function rejectsSql(sql: string, args: unknown[] = [], code?: string) {
 await db.exec('savepoint rejected_action');
 try {
  if (code) await assert.rejects(db.query(sql, args), (error: unknown) => (error as {code: string}).code === code);
  else await assert.rejects(db.query(sql, args));
 }
 finally { await db.exec('rollback to savepoint rejected_action; release savepoint rejected_action'); }
}
async function importPayload(payload: ReturnType<typeof buildImportPayload>) {
 return db.query('select public.import_question_batch($1,$2,$3,$4,$5) as count', Object.values(payload));
}

test('bootstrap creates the full paper with original numbering, LaTeX, assets and profiles', async () => {
 const counts = await db.query<{questions: number; marks: number; papers: number; subjects: number}>('select count(*)::int as questions, sum(marks)::int as marks, count(distinct paper_id)::int as papers, count(distinct subject_id)::int as subjects from public.questions');
 assert.deepEqual(counts.rows[0], {questions: 65, marks: 100, papers: 1, subjects: 11});
 const {rows} = await db.query<Record<string, unknown>>('select q.*, jsonb_build_object(\'name\',t.name) as topic from public.questions q join public.topics t on t.id=q.topic_id where q.id=$1', [localQuestions[0].id]);
 const question = questionFromRow(rows[0]);
 assert.deepEqual(JSON.parse(JSON.stringify(question)), localQuestions[0]);
 const allRows = await db.query<Record<string, unknown>>("select q.*, jsonb_build_object('name',t.name) as topic from public.questions q join public.topics t on t.id=q.topic_id");
 const restored = new Map(allRows.rows.map(row => [row.id, JSON.parse(JSON.stringify(questionFromRow(row)))]));
 for (const original of localQuestions) assert.deepEqual(restored.get(original.id), original, original.id);
 assert.ok(question.text.includes('$p_1$'));
 assert.equal((await db.query('select distinct storage_path from public.question_assets')).rows.length, 10);
 assert.equal((await db.query('select * from public.profiles')).rows.length, 2);
 assert.doesNotMatch(CATALOGUE_COLUMNS, /question_text|correct_answer|explanation|options|nat_range/);
 assert.equal('text' in questionSummaryFromRow(rows[0]), false);
 await db.exec(await readFile('supabase/tests/policies.sql', 'utf8'));
});

test('visitors see published questions and cannot read student data or edit the bank', async () => transaction(async () => {
 await db.query("update public.questions set publication_status='draft' where id=$1", [localQuestions[0].id]);
 await role('anon');
 assert.equal((await db.query('select * from public.questions')).rows.length, 64);
 assert.equal((await db.query('select * from public.question_assets where question_id=$1', [localQuestions[0].id])).rows.length, 0);
 await rejectsSql('select * from public.profiles', [], '42501');
 await rejectsSql('select * from public.question_attempts', [], '42501');
 await rejectsSql('select * from public.bookmarks', [], '42501');
 await rejectsSql("update public.questions set marks=2 where id=$1", [localQuestions[1].id], '42501');
 await rejectsSql('select public.submit_answer($1,$2)', [localQuestions[1].id, ['0']], '42501');
 await rejectsSql('select public.import_question_batch($1,$2,$3,$4,$5)', Object.values(buildImportPayload([localQuestions[0]])), '42501');
}));

test('two students can only read and change their own profile, bookmarks and attempts', async () => transaction(async () => {
 const q = localQuestions[0];
 await role('authenticated', userA);
 await db.query('select public.submit_answer($1,$2)', [q.id, q.answer]);
 await db.query('insert into public.bookmarks(user_id,question_id) values ($1,$2)', [userA, q.id]);
 assert.equal((await db.query('select * from public.question_attempts')).rows.length, 1);
 await rejectsSql('insert into public.question_attempts(user_id,question_id,submitted_answer,is_correct) values ($1,$2,$3,true)', [userA, q.id, q.answer], '42501');
 await rejectsSql('insert into public.bookmarks(user_id,question_id) values ($1,$2)', [userB, q.id], '42501');
 await rejectsSql('select public.import_question_batch($1,$2,$3,$4,$5)', Object.values(buildImportPayload([q])), '42501');
 await role('authenticated', userB);
 assert.equal((await db.query('select * from public.question_attempts')).rows.length, 0);
 assert.equal((await db.query('select * from public.bookmarks')).rows.length, 0);
 assert.equal((await db.query('select * from public.profiles where id=$1', [userA])).rows.length, 0);
 assert.equal((await db.query('delete from public.bookmarks where user_id=$1 returning *', [userA])).rows.length, 0);
 assert.equal((await db.query('update public.profiles set display_name=$1 where id=$2 returning *', ['Changed', userA])).rows.length, 0);
 await db.query('update public.profiles set display_name=$1 where id=$2', ['Student B updated', userB]);
 assert.equal((await db.query<{display_name: string}>('select display_name from public.profiles')).rows[0].display_name, 'Student B updated');
}));

test('database grades every real answer and rejects malformed submissions without saving them', async () => transaction(async () => {
 await role('authenticated', userA);
 for (const q of localQuestions) {
  const {rows} = await db.query<{result: {is_correct: boolean}}>('select public.submit_answer($1,$2) as result', [q.id, q.answer]);
  assert.equal(rows[0].result.is_correct, true, q.id);
 }
 const mcq = localQuestions.find(q => q.type === 'MCQ')!;
 const msq = localQuestions.find(q => q.type === 'MSQ')!;
 const nat = localQuestions.find(q => q.type === 'NAT')!;
 for (const answer of [null, [], [null], ['99'], ['00'], ['0','1'], '0']) await rejectsSql('select public.submit_answer($1,$2)', [mcq.id, answer]);
 await rejectsSql('select public.submit_answer($1,$2)', [msq.id, [msq.answer[0], msq.answer[0]]]);
 for (const answer of ['Infinity', 'NaN', '0x10', '1e999', '']) await rejectsSql('select public.submit_answer($1,$2)', [nat.id, [answer]]);
 for (const boundary of nat.natRange!) {
  const {rows} = await db.query<{result: {is_correct: boolean}}>('select public.submit_answer($1,$2) as result', [nat.id, [String(boundary)]]);
  assert.equal(rows[0].result.is_correct, true);
 }
 assert.equal((await db.query('select * from public.question_attempts')).rows.length, 67);
}));

test('latest-attempt progress handles retries, tied timestamps, drafts and account isolation', async () => transaction(async () => {
 const q = localQuestions[0];
 await db.query("insert into public.question_attempts(id,user_id,question_id,submitted_answer,is_correct,attempted_at) values ('10000000-0000-0000-0000-000000000001',$1,$2,$3,false,'2026-01-01'),('10000000-0000-0000-0000-000000000002',$1,$2,$3,true,'2026-01-01')", [userA, q.id, q.answer]);
 await role('authenticated', userA);
 const latest = await db.query<{is_correct: boolean}>('select * from public.get_my_latest_attempts()');
 assert.equal(latest.rows.length, 1);
 assert.equal(latest.rows[0].is_correct, true);
 const total = (await db.query<{total: number; attempted: number; correct: number}>('select total::int,attempted::int,correct::int from public.get_my_progress() where subject_id is null')).rows[0];
 assert.deepEqual(total, {total: 65, attempted: 1, correct: 1});
 await role('authenticated', userB);
 assert.equal((await db.query('select * from public.get_my_latest_attempts()')).rows.length, 0);
 await db.exec('reset role');
 await db.query("update public.questions set publication_status='archived' where id=$1", [q.id]);
 await role('authenticated', userA);
 assert.equal((await db.query('select * from public.get_my_latest_attempts()')).rows.length, 0);
 assert.equal((await db.query<{total: number}>('select total::int from public.get_my_progress() where subject_id is null')).rows[0].total, 64);
}));

test('trusted imports are atomic and permit repeated questions only in different papers', async () => transaction(async () => {
 const repeated = {...localQuestions[0], id: 'repeated-question-new-paper', year: 2024};
 await role('service_role');
 await importPayload(buildImportPayload([repeated]));
 assert.equal((await db.query('select * from public.questions where year=2024')).rows.length, 1);
 const payload = buildImportPayload([{...repeated, id: 'duplicate-content-same-paper'}]);
 payload.p_subjects[0].name = 'Must roll back';
 await rejectsSql('select public.import_question_batch($1,$2,$3,$4,$5)', Object.values(payload), '23505');
 assert.notEqual((await db.query<{name: string}>('select name from public.subjects order by display_order limit 1')).rows[0].name, 'Must roll back');
 const valid = {...localQuestions[1], id: 'atomic-valid-question', session: 'Atomic import'};
 const invalid = {...localQuestions[2], id: 'atomic-invalid-question', session: 'Atomic import'};
 const bad = buildImportPayload([valid, invalid]);
 bad.p_questions[1].correct_answer = ['99'];
 await rejectsSql('select public.import_question_batch($1,$2,$3,$4,$5)', Object.values(bad), '23514');
 assert.equal((await db.query('select * from public.questions where id=$1', [valid.id])).rows.length, 0);
 assert.equal((await db.query("select * from public.exam_papers where session='Atomic import'")).rows.length, 0);
}));

test('database answer constraints reject missing ranges, nonfinite values and invalid choice indices', async () => transaction(async () => {
 await role('service_role');
 for (const answer of [[], ['99'], ['00'], ['0','0']]) {
  await rejectsSql('update public.questions set correct_answer=$1 where id=$2', [answer, localQuestions[0].id], '23514');
 }
 const nat = localQuestions.find(q => q.type === 'NAT')!;
 await rejectsSql('update public.questions set nat_range=null where id=$1', [nat.id], '23514');
 await rejectsSql("update public.questions set nat_range=array['NaN'::float8,'NaN'::float8] where id=$1", [nat.id], '23514');
 await rejectsSql('update public.questions set options=$1 where id=$2', [['1','2'], nat.id], '23514');
}));

test('catalogue paging includes more than 1000 questions without transferring question bodies', async () => transaction(async () => {
 const generated = Array.from({length: 1101}, (_, i) => ({...demoQuestions[0], id: `pagination-${String(i).padStart(4,'0')}`, session: 'Pagination check', text: demoQuestions[0].text + ` Example ${i}.`}));
 await importPayload(buildImportPayload(generated.slice(0, 600)));
 await importPayload(buildImportPayload(generated.slice(600)));
 await role('anon');
 const all = await collectPages(async after => {
  const {rows} = await db.query<{id: string}>('select id from public.questions where id>$1 order by id limit 200', [after]);
  return {data: rows, error: null};
 }, row => row.id);
 assert.equal(all.length, 1166);
 assert.equal(new Set(all.map(q => q.id)).size, all.length);
}));

test('pagination reports server failures and a stuck cursor instead of silently truncating', async () => {
 await assert.rejects(collectPages(async () => ({data: null, error: {message: 'Network unavailable'}}), () => ''), /Network unavailable/);
 await assert.rejects(collectPages(async () => ({data: [{id: 'same'}], error: null}), row => row.id), /did not advance/);
});

test('upgrade preserves existing users, questions, attempts and bookmarks', async () => {
 const legacy = new PGlite();
 try {
  await legacy.exec(authHarness);
  await legacy.exec(await readFile('supabase/migrations/001_initial.sql', 'utf8'));
  const q = demoQuestions[0];
  await legacy.query('insert into auth.users(id) values ($1)', [userA]);
  await legacy.query("insert into public.subjects(id,slug,name) values ($1,$1,'Existing subject')", [q.subject]);
  await legacy.query("insert into public.topics(id,subject_id,slug,name) values ($1,$2,'linear-algebra',$1)", [q.topic,q.subject]);
  await legacy.query("insert into public.questions(id,year,session,subject_id,topic_id,question_type,marks,question_text,options,correct_answer,explanation,source,content_fingerprint,publication_status) values ($1,$2,$3,$4,$5,'MCQ',1,$6,$7,$8,$9,'demo','legacy-fingerprint','published')", [q.id,q.year,q.session,q.subject,q.topic,q.text,q.options,q.answer,q.explanation]);
  await legacy.query('insert into public.question_attempts(user_id,question_id,submitted_answer,is_correct) values ($1,$2,$3,true)', [userA,q.id,q.answer]);
  await legacy.query('insert into public.bookmarks(user_id,question_id) values ($1,$2)', [userA,q.id]);
  await legacy.exec(await readFile('supabase/migrations/002_question_bank.sql', 'utf8'));
  assert.equal((await legacy.query<{topic_id: string}>('select topic_id from public.questions')).rows[0].topic_id, q.subject + '--linear-algebra');
  for (const table of ['profiles','questions','question_attempts','bookmarks']) assert.equal((await legacy.query(`select * from public.${table}`)).rows.length, 1, table);
  await legacy.exec(seedSql(localQuestions));
  assert.equal((await legacy.query('select * from public.questions')).rows.length, 66);
 } finally { await legacy.close(); }
});

test('seed generator preserves literal math, quotes and paragraphs and rejects bad import metadata', () => {
 assert.ok(seedSql(localQuestions).includes('\\\\'));
 assert.throws(() => buildImportPayload([{...localQuestions[0], originalNumber: undefined}]), /originalNumber/);
 assert.throws(() => buildImportPayload([localQuestions[0], {...localQuestions[1], originalNumber: 1}]), /Duplicate question/);
 assert.equal(buildImportPayload([localQuestions[0], {...localQuestions[0], id: 'same-question-next-year', year: 2024}]).p_papers.length, 2);
});

test('prepared publication imports supplied papers idempotently and preserves student data and alternative grading', async () => {
 const publication = new PGlite();
 try {
  await publication.exec(authHarness);
  await publication.exec(await readFile('supabase/setup.sql', 'utf8'));
  await publication.query('insert into auth.users(id) values ($1)',[userA]);
  await publication.query('insert into public.bookmarks(user_id,question_id) values ($1,$2)',[userA,localQuestions[0].id]);
  await publication.query('insert into public.question_attempts(user_id,question_id,submitted_answer,is_correct) values ($1,$2,$3,true)',[userA,localQuestions[0].id,localQuestions[0].answer]);
  const files=(await readdir('content/papers')).filter(file=>file.endsWith('.json'));
  const inputs=await Promise.all(files.map(async file=>JSON.parse(await readFile(`content/papers/${file}`,'utf8'))));
  const batches=publicationBatches([...inputs,localQuestions]);
  const sql=publicationSql(batches,await readFile('supabase/migrations/003_alternative_answers.sql','utf8'));
  const expectedQuestions=batches.reduce((total,batch)=>total+batch.questions.length,0);
  await publication.exec(sql);
  await publication.exec(sql);
  assert.equal((await publication.query<{count:number}>('select count(*)::int as count from public.questions')).rows[0].count,expectedQuestions);
  for(const table of ['profiles','bookmarks','question_attempts'])assert.equal((await publication.query<{count:number}>(`select count(*)::int as count from public.${table}`)).rows[0].count,1);
  await publication.exec('set role authenticated');
  await publication.query("select set_config('request.jwt.claim.sub',$1,false)",[userA]);
  for(const [answer,expected] of [['205',true],['819',true],['819.5',true],['820',true],['500',false],['205.1',false]] as const){
   const result=await publication.query<{value:{is_correct:boolean}}>('select public.submit_answer($1,$2) as value',['gate-2021-set-1-cs-23',[answer]]);
   assert.equal(result.rows[0].value.is_correct,expected,answer);
  }
  for(const answer of ['2','3'])assert.equal((await publication.query<{value:{is_correct:boolean}}>('select public.submit_answer($1,$2) as value',['gate-2019-main-cs-12',[answer]])).rows[0].value.is_correct,true);
  await assert.rejects(publication.query('select public.submit_answer($1,$2)',['gate-2019-main-cs-12',['2','3']]),/Select exactly one/);
 }finally{await publication.close();}
});

test('publication SQL keeps user-supplied dollar delimiters inside JSON values',async()=>{
 const isolated=new PGlite();
 try{
  await isolated.exec(authHarness);await isolated.exec(await readFile('supabase/setup.sql','utf8'));
  const question={...localQuestions[0],id:'literal-delimiter-question',session:'Literal check',text:'Question text with $publication$ and $gatepyq$ and a quoted value.'};
  const sql=publicationSql(publicationBatches([[question]]),await readFile('supabase/migrations/003_alternative_answers.sql','utf8'));
  await isolated.exec(sql);
  assert.equal((await isolated.query<{question_text:string}>('select question_text from public.questions where id=$1',[question.id])).rows[0].question_text,question.text);
 }finally{await isolated.close();}
});

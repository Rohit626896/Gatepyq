import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {collectPages} from '../src/lib/questions/database';
import {createLibraryLoader, needsAccountReload} from '../src/lib/questions/loader';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return {promise, resolve};
}
const question = {
  id: 'question-one', subject_id: 'digital-logic', topic_id: 'boolean-algebra', topic: {name: 'Boolean Algebra'},
  year: 2025, session: 'Set 2', question_type: 'MCQ', marks: 1, source: 'imported', publication_status: 'published',
};
function clientWithFetch(fetcher: typeof fetch) {
  return createClient('https://project.example.test', 'public-fixture-key', {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}, global: {fetch: fetcher},
  });
}
function rows(data: unknown[], count: number) {
  return Response.json(data, {headers: {'content-range': data.length ? `0-${data.length - 1}/${count}` : `*/${count}`}});
}

test('catalogue, attempts, bookmarks and profile begin together instead of waiting for the catalogue', {timeout: 5000}, async () => {
  const releaseCatalogue = deferred();
  const allStarted = deferred();
  const started = new Set<string>();
  const client = clientWithFetch(async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const table = url.pathname.split('/').at(-1)!;
    started.add(table);
    if (started.size === 4) allStarted.resolve();
    if (table === 'questions') { await releaseCatalogue.promise; return rows([question], 1); }
    if (table === 'get_my_latest_attempts') return Response.json([]);
    if (table === 'bookmarks') return rows([{question_id: question.id}], 1);
    if (table === 'profiles') return Response.json({display_name: 'Student A'});
    throw new Error('Unexpected request: ' + url.pathname);
  });
  const loading = createLibraryLoader(client).load('student-a');
  try {
    await allStarted.promise;
    assert.deepEqual([...started].sort(), ['bookmarks', 'get_my_latest_attempts', 'profiles', 'questions']);
  } finally { releaseCatalogue.resolve(); }
  const data = await loading;
  assert.equal(data.questions.length, 1);
  assert.deepEqual(data.bookmarks, [question.id]);
  assert.equal(data.name, 'Student A');
});

test('public catalogue is reused while private progress is fetched separately for each account', async () => {
  let catalogueReads = 0;
  let activeAccount = 'student-a';
  const client = clientWithFetch(async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith('/questions')) { catalogueReads++; return rows([question], 1); }
    if (url.pathname.endsWith('/profiles')) {
      assert.equal(url.searchParams.get('id'), 'eq.' + activeAccount);
      return Response.json({display_name: activeAccount});
    }
    if (url.pathname.endsWith('/bookmarks')) {
      assert.equal(url.searchParams.get('user_id'), 'eq.' + activeAccount);
      return rows(activeAccount === 'student-a' ? [{question_id: question.id}] : [], activeAccount === 'student-a' ? 1 : 0);
    }
    if (url.pathname.endsWith('/get_my_latest_attempts')) return Response.json([]);
    throw new Error('Unexpected request: ' + url.pathname);
  });
  const loader = createLibraryLoader(client);
  assert.deepEqual((await loader.load(activeAccount)).bookmarks, [question.id]);
  activeAccount = 'student-b';
  const second = await loader.load(activeAccount);
  assert.deepEqual(second.bookmarks, []);
  assert.equal(second.name, 'student-b');
  const guest = await loader.load(null);
  assert.deepEqual(guest.attempts, []);
  assert.deepEqual(guest.bookmarks, []);
  assert.equal(guest.name, 'Learner');
  assert.equal(catalogueReads, 1);
  loader.invalidateCatalogue();
  await loader.load(null);
  assert.equal(catalogueReads, 2);
});

test('failed public requests can be retried rather than leaving a rejected cache entry', async () => {
  let calls = 0;
  const client = clientWithFetch(async () => ++calls === 1
    ? Response.json({message: 'Temporary failure'}, {status: 400}) : rows([question], 1));
  const loader = createLibraryLoader(client);
  await assert.rejects(loader.load(null), /Temporary failure/);
  assert.equal((await loader.load(null)).questions.length, 1);
});

test('repeated sign-in and token events do not reload the same account, while account switches do', () => {
  assert.equal(needsAccountReload('INITIAL_SESSION', undefined, 'student-a'), true);
  assert.equal(needsAccountReload('SIGNED_IN', 'student-a', 'student-a'), false);
  assert.equal(needsAccountReload('TOKEN_REFRESHED', 'student-a', 'student-a'), false);
  assert.equal(needsAccountReload('USER_UPDATED', 'student-a', 'student-a'), true);
  assert.equal(needsAccountReload('SIGNED_IN', 'student-a', 'student-b'), true);
  assert.equal(needsAccountReload('SIGNED_OUT', 'student-a', null), true);
  assert.equal(needsAccountReload('INITIAL_SESSION', undefined, null), true);
});

test('exact counts avoid an empty last query without truncating server-capped pages', async () => {
  const all = Array.from({length: 1101}, (_, index) => ({id: String(index).padStart(5, '0')}));
  let calls = 0;
  const result = await collectPages(async after => {
    calls++;
    const remaining = all.filter(row => row.id > after);
    return {data: remaining.slice(0, 137), error: null, count: remaining.length};
  }, row => row.id);
  assert.deepEqual(result, all);
  assert.equal(calls, Math.ceil(all.length / 137));
});

test('an RPC without an exact remaining count keeps reading beyond its own page limit', async () => {
  const all = Array.from({length: 1101}, (_, index) => ({id: String(index).padStart(5, '0')}));
  let calls = 0;
  const result = await collectPages(async after => {
    calls++;
    return {data: all.filter(row => row.id > after).slice(0, 500), error: null, count: null};
  }, row => row.id);
  assert.deepEqual(result, all);
  assert.equal(calls, 4);
});

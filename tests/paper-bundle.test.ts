import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localQuestions } from '../src/lib/questions/library';
import { preparePaperBundle } from '../scripts/lib/paper-bundle';
import { latestPaperQuestions } from '../src/lib/questions/papers';

const options = {fromYear: 2023, toYear: 2025};
// Synthetic copies exercise the import workflow; these are never published as real papers.
const fixture = (year: number, session = 'Set 2') => localQuestions.map(q => ({...q, id: `fixture-${year}-${session.replace(/\s/g, '-').toLowerCase()}-${q.id}`, year, session}));

test('bundle preparation supports complete fixture papers across 2023, 2024 and 2025', () => {
  const bundle = preparePaperBundle([fixture(2023), fixture(2024), fixture(2025)], {...options, completePapers: true, requireAllYears: true});
  assert.equal(bundle.questions.length, 195);
  assert.deepEqual(bundle.papers.map(p => [p.year, p.questions, p.marks]), [[2023,65,100], [2024,65,100], [2025,65,100]]);
  assert.deepEqual(bundle.missingYears, []);
});
test('bundle preparation reports missing years and rejects incomplete papers when required', () => {
  assert.deepEqual(preparePaperBundle([localQuestions], options).missingYears, [2023,2024]);
  assert.throws(() => preparePaperBundle([localQuestions], {...options, requireAllYears: true}), /2023, 2024/);
  assert.throws(() => preparePaperBundle([localQuestions.slice(0, 3)], {...options, completePapers: true}), /incomplete/);
  assert.throws(() => preparePaperBundle([fixture(2022)], options), /outside/);
});
test('bundle preparation catches duplicates across files and ambiguous session aliases', () => {
  assert.throws(() => preparePaperBundle([[localQuestions[0]], [localQuestions[0]]], options), /Duplicate/);
  const other = {...localQuestions[1], id: 'fixture-session-alias', session: 'Set-2'};
  assert.throws(() => preparePaperBundle([[localQuestions[0]], [other]], options), /Conflicting session names/);
});
test('latest-paper summary keeps sets separate and ignores drafts', () => {
  const questions = [...fixture(2024), ...fixture(2025, 'Set 1'), ...localQuestions, {...localQuestions[0], id: 'fixture-draft', year: 2026, published: false}];
  const paper = latestPaperQuestions(questions);
  assert.equal(paper.length, 65);
  assert.equal(paper.reduce((sum, q) => sum + q.marks, 0), 100);
  assert.ok(paper.every(q => q.year === 2025 && q.session === 'Set 2'));
  assert.deepEqual(latestPaperQuestions([]), []);
});

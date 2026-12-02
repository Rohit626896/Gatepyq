import {importSchema} from '../../src/lib/questions/validation';
import {slugify} from '../../src/lib/utils';
import {buildImportPayload, jsonbLiteral} from './question-import';
import type {Question} from '../../src/types';

export function publicationBatches(inputs: unknown[], limit = 1000) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Use a batch limit between 1 and 1000.');
  const papers = new Map<string, Question[]>();
  const ids = new Set<string>();
  const aliases = new Map<string, string>();
  for (const input of inputs) for (const question of importSchema.parse(input)) {
    if (ids.has(question.id)) throw new Error(`Duplicate question ID across files: ${question.id}`);
    ids.add(question.id);
    const id = `${question.year}:${slugify(question.session)}`;
    if (aliases.has(id) && aliases.get(id) !== question.session) throw new Error(`Conflicting session names for ${id}`);
    aliases.set(id, question.session);
    const paper = papers.get(id) || [];
    paper.push(question); papers.set(id, paper);
  }
  const batches: Question[][] = [];
  let current: Question[] = [];
  const ordered = [...papers.values()].sort((a, b) => a[0].year - b[0].year || a[0].session.localeCompare(b[0].session, undefined, {numeric: true}));
  for (const paper of ordered) {
    importSchema.parse(paper);
    if (paper.length > limit) throw new Error('A paper exceeds the batch limit; choose a larger limit.');
    if (current.length + paper.length > limit) { batches.push(current); current = []; }
    current.push(...paper);
  }
  if (current.length) batches.push(current);
  if (!batches.length) throw new Error('No paper questions were supplied.');
  return batches.map(questions => ({questions, payload: buildImportPayload(questions)}));
}

export function publicationSql(batches: ReturnType<typeof publicationBatches>, migration: string) {
  const imports = batches.map(({payload}) => {
    const body = `declare
  incoming jsonb := ${jsonbLiteral(payload.p_questions)};
  incoming_assets jsonb := ${jsonbLiteral(payload.p_assets)};
  pending jsonb;
  pending_assets jsonb;
begin
  select coalesce(jsonb_agg(item), '[]'::jsonb) into pending
  from jsonb_array_elements(incoming) item
  where not exists (select 1 from public.questions existing where existing.id = item ->> 'id');
  if jsonb_array_length(pending) > 0 then
    select coalesce(jsonb_agg(asset), '[]'::jsonb) into pending_assets
    from jsonb_array_elements(incoming_assets) asset
    where exists (select 1 from jsonb_array_elements(pending) item where item ->> 'id' = asset ->> 'question_id');
    perform public.import_question_batch(
      ${jsonbLiteral(payload.p_subjects)}, ${jsonbLiteral(payload.p_topics)}, ${jsonbLiteral(payload.p_papers)}, pending, pending_assets
    );
  end if;
end;`;
    let tag = '$publication$';
    while (body.includes(tag)) tag = tag.replace(/\$$/, '_$');
    return `do ${tag}\n${body}\n${tag};`;
  }).join('\n\n');
  return '-- GATEPYQ: additional supplied papers for the EXISTING configured project.\n'
    + '-- Includes the additive answer-key upgrade. Existing question IDs and student progress are retained.\n'
    + '-- Upload diagrams with the prepared asset bundles before making these rows visible on a hosted frontend.\n'
    + 'begin;\n\n' + migration + '\n\n' + imports + '\n\ncommit;\n\n'
    + 'select year, session, count(*) as questions from public.questions where publication_status = \'published\' group by year, session order by year, session;\n';
}

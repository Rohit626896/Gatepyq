import type { Question, QuestionSummary } from '@/types';

export const CATALOGUE_COLUMNS = 'id,subject_id,topic_id,year,session,question_type,marks,source,source_url,gateoverflow_url,youtube_url,paper_section,original_number,publication_status,topic:topics(name)';
export const QUESTION_COLUMNS = `${CATALOGUE_COLUMNS},question_text,options,correct_answer,nat_range,explanation` as const;
export const DATABASE_PAGE_SIZE = 500;

export function questionSummaryFromRow(row: Record<string, unknown>): QuestionSummary {
  const topic = row.topic as {name?: string} | null;
  return {
    id: row.id as string, subject: row.subject_id as string, topic: topic?.name || row.topic_id as string,
    year: row.year as number, session: row.session as string, type: row.question_type as Question['type'],
    marks: row.marks as Question['marks'], source: row.source as Question['source'],
    sourceUrl: (row.source_url as string | null) ?? undefined,
    gateoverflowUrl: (row.gateoverflow_url as string | null) ?? undefined,
    youtubeUrl: (row.youtube_url as string | null) ?? undefined,
    published: row.publication_status === 'published',
    paperSection: (row.paper_section as Question['paperSection']) ?? undefined,
    originalNumber: (row.original_number as number | null) ?? undefined,
  };
}

export function questionFromRow(row: Record<string, unknown>): Question {
  return {
    ...questionSummaryFromRow(row), text: row.question_text as string, options: row.options as string[],
    answer: row.correct_answer as string[], natRange: (row.nat_range as Question['natRange']) ?? undefined,
    explanation: row.explanation as string,
  };
}

// An exact count can finish an unbounded table query without an extra empty
// request. Without it, continue even when the server caps pages below 500.
// Do not request a count on an RPC that applies its own LIMIT: that count
// describes the limited result, rather than all remaining records.
export async function collectPages<T>(
  readPage: (after: string) => PromiseLike<{data: T[] | null; error: unknown; count?: number | null}>,
  cursor: (row: T) => string,
): Promise<T[]> {
  const rows: T[] = [];
  let after = '';
  for (;;) {
    const result = await readPage(after);
    if (result.error) throw new Error((result.error as {message?: string}).message || 'Unable to read the database.');
    if (!result.data?.length) return rows;
    const next = cursor(result.data[result.data.length - 1]);
    if (!next || next === after) throw new Error('Database pagination did not advance.');
    rows.push(...result.data);
    if (result.count != null && result.count <= result.data.length) return rows;
    after = next;
  }
}

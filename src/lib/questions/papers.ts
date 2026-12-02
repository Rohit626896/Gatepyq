import type { QuestionSummary } from '@/types';

export function latestPaperQuestions(questions: QuestionSummary[]) {
  const published = questions.filter(q => q.published);
  const latest = [...published].sort((a, b) => b.year - a.year || b.session.localeCompare(a.session, undefined, {numeric: true}))[0];
  return latest ? published.filter(q => q.year === latest.year && q.session === latest.session) : [];
}

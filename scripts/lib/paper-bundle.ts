import { importSchema } from '../../src/lib/questions/validation';
import { buildImportPayload } from './question-import';

export interface PaperBundleOptions { fromYear: number; toYear: number; completePapers?: boolean; requireAllYears?: boolean }

export function preparePaperBundle(inputs: unknown[], options: PaperBundleOptions) {
  if (!Number.isInteger(options.fromYear) || !Number.isInteger(options.toYear) || options.fromYear < 1991 || options.toYear > 2100 || options.fromYear > options.toYear) {
    throw new Error('Use an ordered year range between 1991 and 2100.');
  }
  const questions = importSchema.parse(inputs.flatMap(input => importSchema.parse(input)));
  if (questions.some(q => q.year < options.fromYear || q.year > options.toYear)) throw new Error('A question is outside the requested year range.');
  if (questions.some(q => q.source === 'demo')) throw new Error('PYQ bundles must contain imported or verified questions, not demo samples.');
  const payload = buildImportPayload(questions);
  const papers = payload.p_papers.map(paper => {
    const rows = questions.filter(q => q.year === paper.year && q.session === paper.session);
    const summary = {
      id: paper.id, year: paper.year, session: paper.session, questions: rows.length,
      marks: rows.reduce((sum, q) => sum + q.marks, 0),
      aptitude: rows.filter(q => q.paperSection === 'General Aptitude').length,
      computerScience: rows.filter(q => q.paperSection === 'Computer Science').length,
      published: rows.filter(q => q.published).length,
      types: Object.fromEntries(['MCQ', 'MSQ', 'NAT'].map(type => [type, rows.filter(q => q.type === type).length])),
    };
    if (options.completePapers && (summary.questions !== 65 || summary.marks !== 100 || summary.aptitude !== 10 || summary.computerScience !== 55)) {
      throw new Error(`${paper.title} is incomplete: expected 65 questions, 100 marks, 10 aptitude and 55 CS questions.`);
    }
    return summary;
  }).sort((a, b) => a.year - b.year || a.session.localeCompare(b.session, undefined, {numeric: true}));
  const missingYears = Array.from({length: options.toYear - options.fromYear + 1}, (_, i) => options.fromYear + i).filter(year => !papers.some(p => p.year === year));
  if (options.requireAllYears && missingYears.length) throw new Error(`No papers supplied for: ${missingYears.join(', ')}.`);
  return {questions, payload, papers, missingYears};
}

import katex from 'katex';
import { splitInlineMath } from '../../src/lib/questions/math';
import type { Question } from '../../src/types';

export function validateQuestionContent(questions: Question[]) {
  for (const question of questions) {
    const fields = [question.text, ...question.options, question.explanation];
    for (const text of fields) {
      if (/\[Missing diagram:/i.test(text)) throw new Error(`${question.id}: a question diagram is missing.`);
      const prose = text.split(/(```[\s\S]*?```)/g).filter(block => !block.startsWith('```'));
      for (const block of prose) for (const part of splitInlineMath(block)) {
        if (part.type !== 'math') continue;
        try { katex.renderToString(part.value, {throwOnError: true, trust: false, strict: 'ignore'}); }
        catch (error) { throw new Error(`${question.id}: invalid mathematics. ${error instanceof Error ? error.message : String(error)}`); }
      }
    }
  }
}

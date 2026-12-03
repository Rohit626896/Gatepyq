import katex from 'katex';
import { splitInlineMath } from '../../src/lib/questions/math';
import type { Question } from '../../src/types';
import {parseSourceTable, richContentBlocks} from '../../src/lib/questions/rich-content';

export function validateQuestionContent(questions: Question[]) {
  for (const question of questions) {
    const fields = [question.text, ...question.options, question.explanation];
    for (const text of fields) {
      if (/\[Missing diagram:/i.test(text)) throw new Error(`${question.id}: a question diagram is missing.`);
      const prose = richContentBlocks(text).flatMap(block => {
        const table=parseSourceTable(block);
        if(table)return table.rows.flatMap(row=>row.flatMap(cell=>richContentBlocks(cell.text)));
        return [block];
      }).filter(block=>!block.startsWith('```'));
      for (const block of prose) for (const part of splitInlineMath(block)) {
        if (part.type !== 'math') continue;
        try { katex.renderToString(part.value, {throwOnError: true, trust: false, strict: 'ignore'}); }
        catch (error) { throw new Error(`${question.id}: invalid mathematics. ${error instanceof Error ? error.message : String(error)}`); }
      }
    }
  }
}

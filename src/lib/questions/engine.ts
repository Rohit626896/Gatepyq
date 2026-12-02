import type { Attempt, Question } from '@/types';
export function numericalRanges(bounds: number[] = []): [number, number][] {
  return Array.from({length: Math.floor(bounds.length / 2)}, (_, index) => [bounds[index * 2], bounds[index * 2 + 1]]);
}
export function numericalAnswerLabel(bounds: number[] = []) {
  return numericalRanges(bounds).map(([min, max]) => min === max ? String(min) : `${min} – ${max}`).join(' or ');
}
export function evaluate(q: Question, answer: string[]): boolean {
  if (!answer.length) return false;
  if(q.type === 'NAT') { if (answer.length!==1 || !/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(answer[0])) return false; const n=Number(answer[0]); return Number.isFinite(n) && numericalRanges(q.natRange).some(([min,max])=>n>=min&&n<=max); }
  if(q.type === 'MCQ') return answer.length===1 && q.answer.includes(answer[0]);
  const unique=[...new Set(answer)].sort(); return unique.length===q.answer.length && unique.every((a,i)=>a===[...q.answer].sort()[i]);
}
export function latestAttempts(attempts: Attempt[]): Map<string, Attempt> { const result=new Map<string,Attempt>(); [...attempts].sort((a,b)=>a.at.localeCompare(b.at)).forEach(a=>result.set(a.questionId,a)); return result; }
export function metrics(questions: Pick<Question,'id'|'published'>[], attempts: Attempt[]) { const ids=new Set(questions.filter(q=>q.published).map(q=>q.id)); const latest=[...latestAttempts(attempts).values()].filter(a=>ids.has(a.questionId)); const attempted=latest.length, correct=latest.filter(a=>a.correct).length; return { total:ids.size, attempted, correct, completion:ids.size?Math.round(attempted/ids.size*100):0, accuracy:attempted?Math.round(correct/attempted*100):0 }; }

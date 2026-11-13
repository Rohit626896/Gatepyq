import type { Attempt, Question } from '@/types';
export function evaluate(q: Question, answer: string[]): boolean {
  if (!answer.length) return false;
  if(q.type === 'NAT') { if (answer.length!==1 || !/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(answer[0])) return false; const n=Number(answer[0]); return Number.isFinite(n) && !!q.natRange && n>=q.natRange[0] && n<=q.natRange[1]; }
  const unique=[...new Set(answer)].sort(); return unique.length===q.answer.length && unique.every((a,i)=>a===[...q.answer].sort()[i]);
}
export function latestAttempts(attempts: Attempt[]): Map<string, Attempt> { const result=new Map<string,Attempt>(); [...attempts].sort((a,b)=>a.at.localeCompare(b.at)).forEach(a=>result.set(a.questionId,a)); return result; }
export function metrics(questions: Question[], attempts: Attempt[]) { const ids=new Set(questions.filter(q=>q.published).map(q=>q.id)); const latest=[...latestAttempts(attempts).values()].filter(a=>ids.has(a.questionId)); const attempted=latest.length, correct=latest.filter(a=>a.correct).length; return { total:ids.size, attempted, correct, completion:ids.size?Math.round(attempted/ids.size*100):0, accuracy:attempted?Math.round(correct/attempted*100):0 }; }

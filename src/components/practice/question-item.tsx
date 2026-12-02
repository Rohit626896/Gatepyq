'use client';
import { useEffect, useState } from 'react';
import { useApp } from '@/components/providers';
import { Button } from '@/components/ui/button';
import type { Question } from '@/types';
import { QuestionCard } from './question-card';

export function QuestionItem({id, index}: {id: string; index: number}) {
 const {loadQuestion} = useApp();
 const [question, setQuestion] = useState<Question | null>(null);
 const [error, setError] = useState('');
 const [retry, setRetry] = useState(0);
 useEffect(() => {
  let active = true;
  setError(''); setQuestion(null);
  void loadQuestion(id).then(q => { if (active) setQuestion(q); })
   .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load this question.'); });
  return () => { active = false; };
 }, [id, loadQuestion, retry]);
 if (error) return <article className="question-card" id={`question-${id}`}><p role="alert">{error}</p><Button size="sm" variant="outline" onClick={() => setRetry(value => value + 1)}>Retry question</Button></article>;
 if (!question) return <div id={`question-${id}`} className="skeleton-card" aria-label={`Loading question ${index + 1}`}><div/><div/><div/></div>;
 return <QuestionCard q={question} index={index}/>;
}

'use client';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Target, BookOpen, Layers } from 'lucide-react';
import { useApp } from './providers';
import { Button } from './ui/button';
import { RichText } from './practice/rich-text';
import { subjects } from '@/lib/questions/catalog';
import { metrics } from '@/lib/questions/engine';
export function HomeHero(){
 const {questions,attempts,demo}=useApp();
 const question=questions.find(q=>q.type==='MCQ');
 const progress=metrics(questions,attempts);
 return <section className="hero reference-hero"><div className="container hero-grid">
  <div className="hero-copy"><span className="eyebrow">GATE COMPUTER SCIENCE & INFORMATION TECHNOLOGY</span><h1>Master <span className="accent">GATE.</span><br/>One question.<br/><em>A little more confidence.</em></h1><p className="hero-description">Practise by topic, subject, or year. Understand every answer and build the confidence to take your next step.</p>
   <div className="hero-learning-stats"><div className="hero-stat"><strong>{questions.length}</strong><span>questions<br/>to explore</span></div><div className="hero-stat progress-stat"><span className="hero-completion" style={{background:`conic-gradient(var(--primary) ${progress.completion*3.6}deg, var(--line) 0deg)`}}><span>{progress.completion}%</span></span><span>collection<br/>completed</span></div></div><p className="hero-motto">Make every question count.</p>
   <div className="hero-buttons"><Button asChild><Link href="/practice">Start practising <ArrowRight size={18}/></Link></Button><Button asChild variant="outline"><Link href="/subjects"><Layers size={16}/> Explore subjects</Link></Button></div><div className="hero-reassurance"><span><Check size={14}/> Completely free</span><span><Check size={14}/> No login needed</span><span><Check size={14}/> Your own pace</span></div>
  </div>
  <div className="featured-question"><div className="featured-question-heading"><span><Target size={17}/>{demo?'TRY A DEMO QUESTION':'START WITH A QUESTION'}</span><span>GATE CSE</span></div>{question?<><div className="featured-question-body"><div className="featured-tags"><span>{subjects.find(s=>s.id===question.subject)?.name||question.subject}</span><span className="featured-topic">{question.topic}</span></div><div className="featured-statement"><span className="question-badge">Q</span><RichText text={question.text}/></div><div className="featured-options">{question.options.map((option,i)=><Link key={option} href={`/practice/subject/${question.subject}/#question-${question.id}`} aria-label={`Practise this question, option ${String.fromCharCode(65+i)}: ${option}`}><span>{String.fromCharCode(65+i)}</span><RichText text={option}/><ArrowUpRight size={14}/></Link>)}</div></div><div className="featured-question-footer"><span>{question.type} · {question.marks} {question.marks===1?'mark':'marks'} · {question.source==='demo'?'Original sample':`GATE ${question.year}`}</span><Button asChild><Link href={`/practice/subject/${question.subject}/#question-${question.id}`}>Solve now <ArrowRight size={17}/></Link></Button></div></>:<div className="featured-empty"><BookOpen size={30}/><h2>Your next question is waiting.</h2><p>Explore the collection and start with a subject you enjoy.</p><Button asChild><Link href="/practice">Explore questions <ArrowRight size={16}/></Link></Button></div>}</div>
 </div></section>;
}

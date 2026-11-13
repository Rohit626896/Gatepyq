'use client';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, Sparkles } from 'lucide-react';
import { useApp } from './providers';
import { Button } from './ui/button';
import { metrics } from '@/lib/questions/engine';

export function HomeHero(){
 const {questions,attempts,demo,ready,user}=useApp();
 const progress=metrics(questions,attempts);
 const sampleLibrary=questions.some(q=>q.source==='demo');
 return <section className="container home-progress-section" aria-label="Your GATE preparation progress">
  <article className="home-progress-card" aria-busy={!ready}>
   <div className="home-progress-heading"><div><span className="eyebrow">YOUR GATE JOURNEY</span><h1>Every question moves you forward.</h1><p>A little practice today. A stronger foundation tomorrow.</p></div><span className="progress-library-badge"><BookOpen size={15}/>{demo?sampleLibrary?'Demo library':'Local library':'GATE CSE'}</span></div>
   <div className="home-progress-stats"><div><span className="home-stat-label">{sampleLibrary?'Total demo questions':'Total PYQs'}</span><strong>{ready?progress.total.toLocaleString():'—'}</strong><p>Your collection to learn from</p></div><div><span className="home-stat-label"><CheckCircle2 size={16}/>Attempted so far</span><strong className="accent">{ready?progress.attempted.toLocaleString():'—'}</strong><p>Unique questions you’ve practised</p></div></div>
   <div className="home-progress-completion"><div><span>{ready?`${progress.attempted} of ${progress.total} questions attempted`:'Loading your progress…'}</span><strong>{ready?`${progress.completion}% complete`:'—'}</strong></div><div className="home-progress-track" role="progressbar" aria-label="Questions attempted" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ready?progress.completion:0} aria-valuetext={ready?`${progress.attempted} of ${progress.total} questions attempted`:'Loading progress'}><span style={{width:`${ready?progress.completion:0}%`}}/></div></div>
   <div className="home-progress-thought"><Sparkles size={21}/><div><p>You don’t have to master everything today. Just take the next step.</p><span>Keep learning from your mistakes. Small, consistent efforts become real progress.</span></div></div>
   <div className="home-progress-footer"><p>{demo?sampleLibrary?'Original demo questions · Progress saved in this browser.':'Imported PYQs · Progress saved in this browser.':user?'Your progress is saved to your account.':'Practise freely. Sign in to save your progress across devices.'} Reattempts count once.</p><div><Link href="/dashboard" className="text-link">View my progress <ArrowUpRight size={16}/></Link><Button asChild><Link href="/practice">{progress.attempted?'Continue practising':'Start practising'}<ArrowRight size={17}/></Link></Button></div></div>
  </article>
 </section>;
}

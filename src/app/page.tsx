'use client';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Layers, BookOpen, CalendarDays, ChevronRight, MoveUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { subjects } from '@/lib/questions/catalog';
import { SubjectCard } from '@/components/subject-card';
import { useApp } from '@/components/providers';
import { DataErrorNotice } from '@/components/layout';
export default function Home(){const {questions}=useApp();return <>

 <section className="section container"><div className="section-heading"><div><span className="eyebrow">YOUR PREPARATION, YOUR WAY</span><h1>Find your starting point.</h1><p>Follow your curiosity. Fill a gap. Or revisit an entire year.</p></div><span className="section-note">Three ways. One goal. <MoveUpRight size={20}/></span></div><div className="entry-grid">{[{title:'Topic-wise practice',description:'Zoom in on one concept. Build understanding, question by question.',icon:Layers,path:'/practice?view=topics',label:'Pick a topic',num:'01'},{title:'Subject-wise practice',description:'See the bigger picture. Work your way through an entire subject.',icon:BookOpen,path:'/subjects',label:'Choose a subject',num:'02'},{title:'Year-wise practice',description:'Explore the shape of an exam. Browse questions from one year.',icon:CalendarDays,path:'/practice?view=years',label:'Explore by year',num:'03'}].map(c=><Link key={c.num} href={c.path} className="entry-card"><div className="entry-top"><c.icon size={25} strokeWidth={1.6}/><span>{c.num}</span></div><h3>{c.title}</h3><p>{c.description}</p><span className="text-link">{c.label}<ArrowRight size={17}/></span></Link>)}</div></section>
 <section className="subjects-section"><div className="container section"><div className="section-heading"><div><span className="eyebrow">BUILD YOUR FOUNDATION</span><h2>One subject. A stronger you.</h2><p>All the core subjects, thoughtfully organized for focused practice.</p></div><Link href="/subjects" className="text-link">View all subjects <ArrowUpRight size={17}/></Link></div><div className="subject-grid">{subjects.slice(0,8).map((s,i)=><SubjectCard key={s.id} subject={s} index={i}/>)}</div><div className="catalog-note"><span><span className="status-dot"/>{questions.length} available questions across {subjects.length} subjects</span><Link href="/subjects">Find DBMS, Networks & more <ChevronRight size={15}/></Link></div><DataErrorNotice/></div></section>

 <section className="container"><div className="cta-panel"><div><span className="eyebrow">YOUR NEXT SMALL STEP</span><h2>One question today.<br/>More confidence tomorrow.</h2><p>Your GATE journey doesn’t need a perfect plan. Just a place to start.</p></div><Button asChild><Link href="/practice">Let’s start practising <ArrowRight size={18}/></Link></Button><span className="cta-art" aria-hidden="true">✳</span></div></section><div className="container ad-slot"><span>ADVERTISEMENT</span><p>A small space to keep learning free.</p></div>
 </>;}

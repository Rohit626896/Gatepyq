'use client';

import Link from 'next/link';
import { BookOpen, CalendarDays, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { subjects } from '@/lib/questions/catalog';
import { SubjectCard } from '@/components/subject-card';
import { useApp } from '@/components/providers';
import { DataErrorNotice } from '@/components/layout';

const practiceOptions = [
  {
    title: 'By topic',
    description: 'Give one concept your full attention. Find questions on exactly what you’re studying.',
    icon: Layers,
    path: '/practice?view=topics',
    label: 'Browse topics',
  },
  {
    title: 'By subject',
    description: 'Work through a subject from the syllabus and see which areas need more practice.',
    icon: BookOpen,
    path: '/subjects',
    label: 'Choose a subject',
  },
  {
    title: 'By year',
    description: 'Open a previous year paper, with the original questions and answer keys together.',
    icon: CalendarDays,
    path: '/practice?view=years',
    label: 'Browse papers',
  },
];

export default function Home() {
  const { questions } = useApp();
  const published = questions.filter(question => question.published);

  return <>
    <section className="section container practice-choices" aria-labelledby="practice-choices-title">
      <div className="section-heading">
        <div><h1 id="practice-choices-title">Choose how to practise</h1><p>Start with a concept, a subject, or a complete paper.</p></div>
      </div>
      <div className="entry-grid">
        {practiceOptions.map(option => <Link key={option.path} href={option.path} className="entry-card">
          <div className="entry-top"><option.icon size={23} strokeWidth={1.7} aria-hidden="true"/></div>
          <h3>{option.title}</h3>
          <p>{option.description}</p>
          <span className="text-link">{option.label}</span>
        </Link>)}
      </div>
    </section>

    <section className="subjects-section" aria-labelledby="home-subjects-title">
      <div className="container section">
        <div className="section-heading">
          <div><h2 id="home-subjects-title">What are you studying today?</h2><p>Find previous year questions from across the GATE CSE syllabus.</p></div>
          <Link href="/subjects" className="text-link">View all subjects</Link>
        </div>
        <div className="subject-grid">{subjects.slice(0, 8).map(subject => <SubjectCard key={subject.id} subject={subject}/>)}</div>
        <div className="catalog-note"><span>{published.length} available questions across {subjects.length} subjects</span><Link href="/subjects">Browse the full syllabus</Link></div>
        <DataErrorNotice/>
      </div>
    </section>

    <section className="container home-next-step" aria-labelledby="next-step-title">
      <div className="cta-panel">
        <div><h2 id="next-step-title">Pick up a question.</h2><p>Start anywhere. Your next study session is ready when you are.</p></div>
        <Button asChild><Link href="/practice">Start practising</Link></Button>
      </div>
    </section>
  </>;
}

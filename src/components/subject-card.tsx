'use client';
import Link from 'next/link';
import { SubjectIcon } from './icons';
import { useApp } from './providers';
import type { Subject } from '@/types';
export function SubjectCard({subject}:{subject:Subject;index?:number}){const {questions}=useApp();const available=questions.filter(q=>q.subject===subject.id);const count=available.length;const topicCount=new Set(available.map(q=>q.topic)).size;return <Link href={`/practice/subject/${subject.slug}`} className="subject-card"><div className="subject-card-top"><span className={`subject-icon ${subject.color}`}><SubjectIcon name={subject.icon} size={22}/></span></div><h3>{subject.name}</h3><p>{subject.description}</p><div className="subject-card-meta"><span>{count} questions</span><span className="tiny-dot" aria-hidden="true"/><span>{topicCount} topics</span></div></Link>;}

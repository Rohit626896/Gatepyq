'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { SubjectIcon } from './icons';
import { useApp } from './providers';
import type { Subject } from '@/types';
export function SubjectCard({subject,index=0}:{subject:Subject;index?:number}){const {questions}=useApp();const count=questions.filter(q=>q.subject===subject.id).length;return <Link href={`/practice/subject/${subject.slug}`} className="subject-card"><div className="subject-card-top"><span className={`subject-icon ${subject.color}`}><SubjectIcon name={subject.icon} size={22}/></span><ArrowUpRight className="card-arrow" size={19}/></div><h3>{subject.name}</h3><p>{subject.description}</p><div className="subject-card-meta"><span>{count} questions</span><span className="tiny-dot"/><span>{subject.topics.length} topics</span><span className="subject-index">{String(index+1).padStart(2,'0')}</span></div></Link>;}

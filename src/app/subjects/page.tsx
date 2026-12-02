'use client';
import { useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { subjects } from '@/lib/questions/catalog';
import { SubjectCard } from '@/components/subject-card';
import { DataErrorNotice } from '@/components/layout';
export default function Subjects(){const [search,setSearch]=useState('');const filtered=subjects.filter(s=>(s.name+' '+s.short+' '+s.topics.join(' ')).toLowerCase().includes(search.toLowerCase()));return <div className="container page-section subjects-page"><h1 className="sr-only">Subjects</h1><div className="search-field subject-search"><Search size={18}/><input aria-label="Search subjects and topics" placeholder="Find a subject or topic…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{subjects.length} subjects</span></div><div className="subject-grid">{filtered.map((s,i)=><SubjectCard subject={s} index={i} key={s.id}/>)}</div>{!filtered.length&&<div className="empty-state"><Search/><h3>No subjects found</h3><p>Try another name or a topic like “SQL”.</p></div>}<div className="info-panel"><div><h3>General Aptitude</h3><p>Now available from the imported GATE 2025 Set 2 paper.</p></div><Link href="/practice/subject/general-aptitude" className="text-link">Practise General Aptitude <ArrowRight size={17}/></Link></div><DataErrorNotice/></div>;}

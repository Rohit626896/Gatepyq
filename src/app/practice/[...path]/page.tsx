import { PracticeClient } from '@/components/practice/practice-client';
import { subjects } from '@/lib/questions/catalog';
import { slugify } from '@/lib/utils';
import { notFound } from 'next/navigation';
export function generateStaticParams(){return [...subjects.map(s=>({path:['subject',s.slug]})),...subjects.flatMap(s=>s.topics.map(t=>({path:['topic',s.slug,slugify(t)]}))),...Array.from({length:new Date().getFullYear()-1990},(_,i)=>({path:['year',String(1991+i)]}))];}
export const dynamicParams=false;
export async function generateMetadata({params}:{params:Promise<{path:string[]}>}){const {path}=await params;return {title:path.slice(1).map(p=>p.replace(/-/g,' ')).join(' · ')+' practice',robots:{index:false,follow:true}};}
export default async function Page({params}:{params:Promise<{path:string[]}>}){const {path}=await params;const subject=subjects.find(s=>s.slug===path[1]);if(path[0]==='subject'&&subject)return <PracticeClient initial={{subject:subject.id}}/>;if(path[0]==='topic'&&subject){const topic=subject.topics.find(t=>slugify(t)===path[2]);if(topic)return <PracticeClient initial={{subject:subject.id,topic}}/>;}if(path[0]==='year')return <PracticeClient initial={{year:path[1]}}/>;notFound();}

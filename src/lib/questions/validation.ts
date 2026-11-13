import { z } from 'zod';
import { subjects } from './catalog';
const https=z.string().url().refine(v=>v.startsWith('https://'),'Use an HTTPS URL');
export const questionSchema=z.object({
 id:z.string().regex(/^[a-z0-9][a-z0-9-]{2,79}$/),subject:z.string(),topic:z.string().min(1),year:z.number().int().min(1991).max(2100),session:z.string().min(1).max(100),type:z.enum(['MCQ','MSQ','NAT']),marks:z.union([z.literal(1),z.literal(2)]),text:z.string().min(10).max(30000),options:z.array(z.string().min(1)).max(20),answer:z.array(z.string()).min(1).max(20),natRange:z.tuple([z.number().finite(),z.number().finite()]).optional(),explanation:z.string().min(10).max(30000),source:z.enum(['demo','verified']),sourceUrl:https.optional(),gateoverflowUrl:https.refine(v=>new URL(v).hostname==='gateoverflow.in','Use a gateoverflow.in URL').optional(),youtubeUrl:https.refine(v=>['youtube.com','www.youtube.com','youtu.be'].includes(new URL(v).hostname),'Use a YouTube URL').optional(),published:z.boolean()
}).strict().superRefine((q,ctx)=>{
 const issue=(message:string)=>ctx.addIssue({code:z.ZodIssueCode.custom,message});
 const subject=subjects.find(s=>s.id===q.subject);if(!subject||!subject.topics.includes(q.topic))issue('Unknown subject or topic');
 if(q.source==='verified'&&!q.sourceUrl)issue('Verified questions require a curated source URL');
 if(q.type==='NAT'){if(!q.natRange||q.natRange[0]>q.natRange[1])issue('NAT requires an ordered accepted numerical range');if(q.answer.length!==1||!q.answer[0].trim()||!Number.isFinite(Number(q.answer[0])))issue('NAT answer must be a finite number');if(q.natRange&&(Number(q.answer[0])<q.natRange[0]||Number(q.answer[0])>q.natRange[1]))issue('NAT answer must fall inside accepted range');}
 else {if(q.options.length<2)issue('Choice questions need at least two options');if(q.type==='MCQ'&&q.answer.length!==1)issue('MCQ needs exactly one correct option');if(new Set(q.answer).size!==q.answer.length)issue('Duplicate answers');if(q.answer.some(a=>!/^\d+$/.test(a)||Number(a)>=q.options.length))issue('Answer points outside options');}
});
export const importSchema=z.array(questionSchema).min(1).max(1000).superRefine((qs,ctx)=>{const ids=new Set<string>();const content=new Set<string>();qs.forEach(q=>{const fingerprint=`${q.subject}:${q.text.trim().toLowerCase().replace(/\s+/g,' ')}`;if(ids.has(q.id)||content.has(fingerprint))ctx.addIssue({code:z.ZodIssueCode.custom,message:`Duplicate question: ${q.id}`});ids.add(q.id);content.add(fingerprint);});});

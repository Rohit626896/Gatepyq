import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { importSchema } from '../src/lib/questions/validation';
import { subjects, demoQuestions } from '../src/lib/questions/catalog';
import { slugify } from '../src/lib/utils';
export async function runImport(input:unknown,apply:boolean){const questions=importSchema.parse(input);console.log(`Validated ${questions.length} curated records. ${apply?'Applying to Supabase.':'Dry run only; no database writes.'}`);if(!apply)return;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error('Set Supabase URL and server-only service role key in your shell.');const db=createClient(url,key,{auth:{persistSession:false}});
 for(const s of subjects){const {error}=await db.from('subjects').upsert({id:s.id,slug:s.slug,name:s.name,description:s.description,display_order:subjects.indexOf(s)});if(error)throw error;const topicResult=await db.from('topics').upsert(s.topics.map((t,i)=>({id:t,subject_id:s.id,slug:slugify(t),name:t,display_order:i})));if(topicResult.error)throw topicResult.error;}
 const records=questions.map(q=>({id:q.id,year:q.year,paper:'CSE',session:q.session,subject_id:q.subject,topic_id:q.topic,question_type:q.type,marks:q.marks,question_text:q.text,options:q.options,correct_answer:q.answer,nat_range:q.natRange||null,explanation:q.explanation,source:q.source,source_url:q.sourceUrl||null,gateoverflow_url:q.gateoverflowUrl||null,youtube_url:q.youtubeUrl||null,content_fingerprint:createHash('sha256').update(`${q.subject}:${q.text.trim().toLowerCase().replace(/\s+/g,' ')}`).digest('hex'),publication_status:q.published?'published':'draft'}));
 // One atomic multi-row INSERT: reject duplicate IDs/fingerprints, never silently overwrite published content.
 const {error}=await db.from('questions').insert(records);if(error)throw error;console.log(`Inserted ${records.length} questions.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const file=process.argv[2];if(!file)throw new Error('Usage: pnpm import:questions file.json [--apply]');await runImport(JSON.parse(await readFile(file,'utf8')),process.argv.includes('--apply'));}

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { buildImportPayload } from './lib/question-import';
export async function runImport(input: unknown, apply: boolean) {
 const payload = buildImportPayload(input);
 console.log(`Validated ${payload.p_questions.length} questions in ${payload.p_papers.length} papers. ${apply ? 'Applying to Supabase.' : 'Dry run only; no database writes.'}`);
 if (!apply) return;
 const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
 if (!url || !key) throw new Error('Set the Supabase URL and server-only secret key in .env.local.');
 const db = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
 const {data, error} = await db.rpc('import_question_batch', payload);
 if (error) throw error;
 console.log(`Inserted ${data} questions atomically. Existing questions were not overwritten.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const file=process.argv[2];if(!file)throw new Error('Usage: pnpm import:questions file.json [--apply]');await runImport(JSON.parse(await readFile(file,'utf8')),process.argv.includes('--apply'));}

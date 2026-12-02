import { createClient } from '@supabase/supabase-js';
import { QUESTION_COLUMNS, questionFromRow } from '../../src/lib/questions/database';

export type SupabaseEnvironment = Record<string, string | undefined>;

export function supabaseConnectionConfig(env: SupabaseEnvironment) {
  const value = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!value) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL in .env.local.');
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('NEXT_PUBLIC_SUPABASE_URL must be the HTTPS Project URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || /^(localhost|127\.|\[::1\]|example\.(com|org|net)$)/i.test(url.hostname)) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL must be the actual HTTPS Project URL, without a path or embedded credentials.');
  }
  const publicKey = (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
  if (!publicKey) throw new Error('Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the legacy anon key).');
  if (!publicKey.startsWith('sb_publishable_')) {
    let role: unknown;
    try { role = JSON.parse(Buffer.from(publicKey.split('.')[1], 'base64url').toString()).role; } catch {}
    if (role !== 'anon') throw new Error('The frontend requires a publishable or anon key. Never use a secret/service-role key.');
  }
  for (const [name, setting] of Object.entries(env)) {
    if (setting && name.startsWith('NEXT_PUBLIC_') && /SECRET|SERVICE_ROLE|PRIVATE_KEY/i.test(name)) {
      throw new Error(`Remove ${name}: server secrets must not use a NEXT_PUBLIC_ name.`);
    }
  }
  return {supabaseUrl: url.origin, publicKey};
}

export async function checkSupabaseConnection(config: ReturnType<typeof supabaseConnectionConfig>) {
  const db = createClient(config.supabaseUrl, config.publicKey, {auth: {persistSession: false, autoRefreshToken: false}});
  const tables = ['subjects', 'topics', 'exam_papers', 'questions', 'question_assets'];
  const counts = await Promise.all(tables.map(async table => {
    const {count, error} = await db.from(table).select('id', {head: true, count: 'exact'}).abortSignal(AbortSignal.timeout(15000));
    if (error) throw new Error(`Live ${table} check failed: ${error.message}`);
    if ((table === 'questions' || table === 'exam_papers') && !count) throw new Error(`No published ${table} are visible. Check that this project's setup and seed completed.`);
    return {table, visibleRows: count};
  }));
  const {data, error} = await db.from('questions').select(QUESTION_COLUMNS).eq('publication_status', 'published').limit(1).abortSignal(AbortSignal.timeout(15000)).single();
  if (error) throw new Error(`Question/topic read failed: ${error.message}`);
  const question = questionFromRow(data);
  if (!question.id || !question.text || !question.topic) throw new Error('The question response does not match the app schema.');
  const response = await fetch(`${config.supabaseUrl}/auth/v1/settings`, {
    headers: {apikey: config.publicKey}, signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Supabase Auth settings returned HTTP ${response.status}.`);
  return counts;
}

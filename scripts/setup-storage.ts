import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { buildImportPayload } from './lib/question-import';

const filename = process.argv.find(arg => arg.endsWith('.json')) || 'src/lib/questions/data/gate-cse-2025-set-2.json';
const payload = buildImportPayload(JSON.parse(await readFile(filename, 'utf8')));
const paths = [...new Set(payload.p_assets.map(asset => asset.storage_path))];
const publicRoot = path.resolve('public');
const files = await Promise.all(paths.map(async storagePath => {
  const filename = path.resolve(publicRoot, storagePath);
  if (!filename.startsWith(publicRoot + path.sep)) throw new Error('Asset path leaves public/.');
  const contentType = ({'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'} as Record<string, string>)[path.extname(filename).toLowerCase()];
  if (!contentType) throw new Error(`Unsupported image type: ${storagePath}`);
  return {storagePath, contentType, bytes: await readFile(filename)};
}));
if (!process.argv.includes('--apply')) {
  console.log(`Validated ${files.length} local diagrams. Dry run; no buckets or files changed.`);
} else {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set the Supabase URL and server-only secret key in .env.local.');
  const db = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
  const {data: buckets, error: listError} = await db.storage.listBuckets();
  if (listError) throw listError;
  for (const bucket of [{name: 'question-assets', public: true, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp']},
    {name: 'paper-originals', public: false, fileSizeLimit: 50 * 1024 * 1024, allowedMimeTypes: ['application/pdf']}]) {
    const existing = buckets.find(item => item.id === bucket.name);
    if (existing && existing.public !== bucket.public) throw new Error(`Bucket ${bucket.name} has different visibility. Review it in Supabase Storage.`);
    if (!existing) {
      const {error} = await db.storage.createBucket(bucket.name, bucket);
      if (error) throw error;
    }
  }
  let next = 0, completed = 0;
  await Promise.all(Array.from({length: Math.min(4, files.length)}, async () => {
    while (next < files.length) {
      const file = files[next++];
      const {error} = await db.storage.from('question-assets').upload(file.storagePath, file.bytes, {
        contentType: file.contentType, cacheControl: '31536000', upsert: false,
      });
      // Reruns preserve existing images; they never silently replace a published diagram.
      if (error && !/already exists/i.test(error.message)) throw error;
      completed++;
      if (completed % 25 === 0 || completed === files.length) console.log(`Diagrams: ${completed}/${files.length}`);
    }
  }));
  console.log(`Uploaded or retained ${files.length} diagrams. The original PDFs bucket is private.`);
}

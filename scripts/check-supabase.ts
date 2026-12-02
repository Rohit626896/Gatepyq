import { checkSupabaseConnection, supabaseConnectionConfig } from './lib/supabase-connection';

const config = supabaseConnectionConfig(process.env);
console.log('Supabase public configuration is valid. No API keys are printed.');
if (process.argv.includes('--config-only')) {
  console.log('Configuration check only; no network requests were made. Run pnpm db:check to verify the live connection.');
} else {
  console.table(await checkSupabaseConnection(config));
  console.log('Live database connection, published question/topic read and Auth endpoint passed. No database rows were changed.');
  console.log('Restart the local dev server after changing .env.local. Then verify signup, email confirmation, login and saved progress in the browser.');
}

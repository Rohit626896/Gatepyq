import { deploymentConfig } from './lib/deployment-config';
import { checkSupabaseConnection } from './lib/supabase-connection';

const config = deploymentConfig(process.env);
console.log('Production public configuration is valid. No keys are printed.');
console.log(`Site origin: ${config.siteUrl}`);
console.log(`Required Supabase Auth redirect: ${config.siteUrl}/auth/callback/`);

if (process.argv.includes('--live')) {
  console.table(await checkSupabaseConnection(config));
  console.log('Live anonymous database reads and Auth endpoint passed. Signup, email delivery, user isolation and saved progress still need an authenticated end-to-end check.');
} else {
  console.log('Configuration check only. Add --live to verify the connected database and Auth endpoint without writing data.');
}

import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { deploymentConfig } from './lib/deployment-config';
import { artifactDigest } from './lib/build-artifact';

const config = deploymentConfig(process.env);
const require = createRequire(import.meta.url);
const result = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build', '--webpack'], {stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
await mkdir('.tools', {recursive: true});
await writeFile('.tools/aws-production-build.json', JSON.stringify({
  siteUrl: config.siteUrl, supabaseUrl: config.supabaseUrl,
  builtAt: new Date().toISOString(), digest: await artifactDigest(path.resolve('out')),
}, null, 2) + '\n');
console.log('Production static export prepared for AWS. Only public configuration is embedded; the local build record contains no API keys.');

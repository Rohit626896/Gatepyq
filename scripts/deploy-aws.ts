import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { deploymentConfig } from './lib/deployment-config';
import { artifactDigest } from './lib/build-artifact';

const {values} = parseArgs({options: {
  stack: {type: 'string'}, region: {type: 'string', default: 'ap-south-1'}, profile: {type: 'string'}, apply: {type: 'boolean'},
}});
if (!values.stack || !/^[A-Za-z][A-Za-z0-9-]{0,127}$/.test(values.stack)) throw new Error('Usage: pnpm aws:deploy --stack gatepyq-production [--region ap-south-1] [--profile name] [--apply]');
const awsOptions = ['--region', values.region!, ...(values.profile ? ['--profile', values.profile] : [])];
const run = (args: string[], capture = false) => {
  const result = spawnSync('aws', [...args, ...awsOptions], {
    env: {...process.env, AWS_PAGER: ''}, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  if (result.error) throw new Error(`AWS CLI could not run. Install AWS CLI v2 and configure an AWS profile. ${result.error.message}`);
  if (result.status !== 0) throw new Error(`AWS ${args[0]} ${args[1]} failed.`);
  return result.stdout || '';
};

if (!values.apply) {
  console.log(`Dry run: deploy the production out/ build to existing CloudFormation stack ${values.stack} in ${values.region}.`);
  console.log('With --apply, this reads stack outputs, uploads hashed assets first, uploads pages last, and invalidates CloudFront. It never deletes existing bucket objects.');
  console.log('First create the stack from infrastructure/aws/static-site.json, configure Supabase and the site origin, then run pnpm build:production. See docs/AWS-DEPLOYMENT.md.');
  process.exit(0);
}

const config = deploymentConfig(process.env);
const build = JSON.parse(await readFile('.tools/aws-production-build.json', 'utf8').catch(() => { throw new Error('Run pnpm build:production before deploying.'); }));
if (build.siteUrl !== config.siteUrl || build.supabaseUrl !== config.supabaseUrl || build.digest !== await artifactDigest(path.resolve('out'))) {
  throw new Error('The production artifact is stale or used different configuration. Run pnpm build:production again.');
}
const outputs = JSON.parse(run(['cloudformation', 'describe-stacks', '--stack-name', values.stack, '--query', 'Stacks[0].Outputs', '--output', 'json'], true)) as {OutputKey: string; OutputValue: string}[];
const output = (key: string) => {
  const value = outputs.find(item => item.OutputKey === key)?.OutputValue;
  if (!value) throw new Error(`Stack output ${key} was not found.`);
  return value;
};
if (output('SiteUrl') !== config.siteUrl) throw new Error('NEXT_PUBLIC_SITE_URL must match the SiteUrl output of this AWS stack.');
const bucket = output('BucketName');
const distribution = output('DistributionId');
if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || !/^[A-Z0-9]+$/.test(distribution)) throw new Error('Invalid AWS stack outputs.');
run(['s3', 'sync', 'out/_next/static', `s3://${bucket}/_next/static`, '--cache-control', 'public,max-age=31536000,immutable', '--only-show-errors']);
run(['s3', 'sync', 'out', `s3://${bucket}`, '--exclude', '_next/static/*', '--exclude', '*.html', '--cache-control', 'public,max-age=300', '--only-show-errors']);
run(['s3', 'cp', 'out', `s3://${bucket}`, '--recursive', '--exclude', '*', '--include', '*.html', '--cache-control', 'no-cache', '--only-show-errors']);
const invalidation = JSON.parse(run(['cloudfront', 'create-invalidation', '--distribution-id', distribution, '--paths', '/*', '--output', 'json'], true));
run(['cloudfront', 'wait', 'invalidation-completed', '--distribution-id', distribution, '--id', invalidation.Invalidation.Id]);
console.log(`Uploaded and CloudFront invalidation completed: ${config.siteUrl}`);
console.log('Verify direct practice URLs, email confirmation, login and saved progress on the live site.');

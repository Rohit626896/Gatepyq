import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { deploymentConfig } from '../scripts/lib/deployment-config';
import { checkSupabaseConnection, supabaseConnectionConfig } from '../scripts/lib/supabase-connection';
import { artifactDigest } from '../scripts/lib/build-artifact';

const valid = {NEXT_PUBLIC_SITE_URL: 'https://gatepyq.com', NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_fixture'};
const jwt = (role: string) => `header.${Buffer.from(JSON.stringify({role})).toString('base64url')}.signature`;

test('AWS hosting keeps the bucket private and attaches browser security headers',async()=>{
 const template=JSON.parse(await readFile('infrastructure/aws/static-site.json','utf8'));
 const resources=template.Resources;
 assert.ok(Object.values(resources.SiteBucket.Properties.PublicAccessBlockConfiguration).every(Boolean));
 const behavior=resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior;
 assert.equal(behavior.ViewerProtocolPolicy,'redirect-to-https');
 assert.equal(behavior.ResponseHeadersPolicyId.Ref,'SiteSecurityHeaders');
 const headers=resources.SiteSecurityHeaders.Properties.ResponseHeadersPolicyConfig;
 assert.equal(headers.SecurityHeadersConfig.FrameOptions.FrameOption,'DENY');
 assert.equal(headers.SecurityHeadersConfig.ContentTypeOptions.Override,true);
 assert.equal(headers.SecurityHeadersConfig.StrictTransportSecurity.AccessControlMaxAgeSec,31536000);
 assert.ok(headers.CustomHeadersConfig.Items[0].Value.includes('camera=()'));
 const statements=resources.SiteBucketPolicy.Properties.PolicyDocument.Statement;
 assert.equal(statements[0].Principal.Service,'cloudfront.amazonaws.com');
 assert.ok(statements[0].Condition.StringEquals['AWS:SourceArn']);
});

test('Supabase connection can be checked before AWS with a localhost frontend origin', () => {
  const config = supabaseConnectionConfig({...valid, NEXT_PUBLIC_SITE_URL: 'http://localhost:3000'});
  assert.equal(config.supabaseUrl, valid.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(config.publicKey, valid.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  assert.equal(supabaseConnectionConfig({...valid, NEXT_PUBLIC_SITE_URL: undefined}).supabaseUrl, valid.NEXT_PUBLIC_SUPABASE_URL);
});

test('Supabase connection check reads the actual SDK query shape without writing data', async () => {
  const originalFetch = globalThis.fetch;
  const methods: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method || (input instanceof Request ? input.method : 'GET');
    methods.push(method);
    if (method === 'HEAD') return new Response(null, {status: 200, headers: {'content-range': '0-0/65'}});
    if (url.pathname === '/rest/v1/questions') return Response.json({
      id: 'connection-fixture', subject_id: 'engineering-mathematics', topic_id: 'linear-algebra',
      year: 2025, session: 'Set 2', question_type: 'MCQ', marks: 1, source: 'demo', publication_status: 'published',
      topic: {name: 'Linear Algebra'}, question_text: 'A fixture question for the SDK read check.', options: ['One', 'Two'], correct_answer: ['0'], explanation: 'Fixture explanation.',
    });
    if (url.pathname === '/auth/v1/settings') return Response.json({external: {email: true}});
    throw new Error(`Unexpected request: ${url.pathname}`);
  };
  try {
    const counts = await checkSupabaseConnection(supabaseConnectionConfig(valid));
    assert.equal(counts.length, 5);
    assert.ok(counts.every(row => row.visibleRows === 65));
    assert.equal(methods.length, 7);
    assert.ok(methods.every(method => method === 'GET' || method === 'HEAD'));
  } finally { globalThis.fetch = originalFetch; }
});

test('production configuration accepts publishable/anon keys and normalizes origins', () => {
  assert.equal(deploymentConfig({...valid, NEXT_PUBLIC_SITE_URL: valid.NEXT_PUBLIC_SITE_URL + '/'}).siteUrl, valid.NEXT_PUBLIC_SITE_URL);
  assert.equal(deploymentConfig({...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('anon')}).publicKey, jwt('anon'));
});
test('production configuration refuses missing backend values, secret keys and nonproduction origins', () => {
  assert.throws(() => deploymentConfig({}), /NEXT_PUBLIC_SUPABASE_URL/);
  for (const key of ['sb_secret_fixture', jwt('service_role'), 'placeholder']) assert.throws(() => deploymentConfig({...valid, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key}), /publishable or anon/);
  for (const origin of ['http://localhost:3000', 'https://localhost', 'https://example.com', 'https://user:pass@gatepyq.com', 'https://gatepyq.com/path', 'https://gatepyq.com?key=1']) {
    assert.throws(() => deploymentConfig({...valid, NEXT_PUBLIC_SITE_URL: origin}));
  }
  assert.throws(() => deploymentConfig({...valid, NEXT_PUBLIC_SUPABASE_SECRET_KEY: 'fixture'}), /server secrets/);
});
test('AWS route function serves nested exports without changing auth/filter query strings', async () => {
  const template = JSON.parse(await readFile('infrastructure/aws/static-site.json', 'utf8'));
  const context = vm.createContext({});
  vm.runInContext(template.Resources.StaticRoutes.Properties.FunctionCode, context);
  for (const [uri, expected] of [['/', '/index.html'], ['/practice', '/practice/index.html'], ['/practice/year/2023/', '/practice/year/2023/index.html'], ['/auth/callback/', '/auth/callback/index.html'], ['/_next/static/app.js', '/_next/static/app.js'], ['/sitemap.xml', '/sitemap.xml']]) {
    const request = {uri, querystring: {code: {value: 'fixture-code'}, session: {value: 'Set 2'}}};
    const result = context.handler({request});
    assert.equal(result.uri, expected);
    assert.equal(result.querystring, request.querystring);
  }
  assert.equal(template.Resources.SiteCachePolicy.Properties.CachePolicyConfig.MinTTL, 0);
  assert.equal(template.Resources.OriginAccessControl.Properties.OriginAccessControlConfig.SigningBehavior, 'always');
  assert.deepEqual(Object.values(template.Resources.SiteBucket.Properties.PublicAccessBlockConfiguration), [true, true, true, true]);
  assert.ok(template.Resources.SiteBucketPolicy.Properties.PolicyDocument.Statement[0].Condition.StringEquals['AWS:SourceArn']);
  assert.ok(template.Resources.Distribution.Properties.DistributionConfig.CustomErrorResponses.every((error: {ResponseCode: number}) => error.ResponseCode === 404));
});
test('production artifact digest detects a modified asset or extra stale build file', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gatepyq-artifact-'));
  try {
    await mkdir(path.join(root, '_next'));
    await writeFile(path.join(root, 'index.html'), '<html>production fixture</html>');
    const original = await artifactDigest(root);
    await writeFile(path.join(root, '_next', 'chunk.js'), 'fixture');
    assert.notEqual(await artifactDigest(root), original);
    await rm(path.join(root, '_next', 'chunk.js'));
    assert.equal(await artifactDigest(root), original);
    await writeFile(path.join(root, 'index.html'), '<html>changed fixture</html>');
    assert.notEqual(await artifactDigest(root), original);
  } finally {
    if (path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) || !path.basename(root).startsWith('gatepyq-artifact-')) throw new Error('Unexpected test cleanup target.');
    await rm(root, {recursive: true, force: true});
  }
});

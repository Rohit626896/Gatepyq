import {test} from 'node:test';
import assert from 'node:assert/strict';
import {credentialFindings, isPrivateRepositoryPath} from '../scripts/lib/repository-security.mjs';

test('repository guard flags private files even when someone force-adds them',()=>{
 for(const file of ['.env.local','.envrc','config/production.env','.aws/credentials','.openai/hosting.json','content/publication/batch-1.json','backups/data.sql','server.pem','backup.zip','node_modules/package.json']){
  assert.equal(isPrivateRepositoryPath(file),true,file);
 }
 for(const file of ['.env.example','src/app/page.tsx','supabase/migrations/003_alternative_answers.sql','content/papers/gate-cse-2023-main.json','public/questions/diagram.png']){
  assert.equal(isPrivateRepositoryPath(file),false,file);
 }
});

test('repository guard detects credential formats without returning their values',()=>{
 const secret=['sb','secret','x'.repeat(40)].join('_');
 const personalToken=['ghp','a'.repeat(36)].join('_');
 const awsId='AK'+'IA'+'A'.repeat(16);
 const privateKey=['-----BEGIN','PRIVATE KEY-----'].join(' ');
 const text=['configuration',secret,personalToken,awsId,privateKey].join('\n');
 const findings=credentialFindings(text);
 assert.equal(findings.length,4);
 assert.deepEqual(findings.map(item=>item.line),[2,3,4,5]);
 for(const value of [secret,personalToken,awsId,privateKey])assert.ok(!JSON.stringify(findings).includes(value));
});

test('repository guard allows blank examples and environment lookups',()=>{
 const text=['SUPABASE_SECRET_KEY=','SUPABASE_SERVICE_ROLE_KEY=','const key = process.env.SUPABASE_SECRET_KEY;','SUPABASE_SECRET_KEY=your_secret_key_here'].join('\n');
 assert.deepEqual(credentialFindings(text),[]);
});

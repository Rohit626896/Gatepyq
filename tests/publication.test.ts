import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localQuestions} from '../src/lib/questions/library';
import {publicationBatches} from '../scripts/lib/paper-publication';

// Synthetic copies exercise the batch boundary and are never written to publication files.
const fixture=(year:number)=>localQuestions.map(question=>({...question,year,id:`publication-${year}-${question.id}`}));

test('publication partitions collections above 1000 questions without splitting a paper',()=>{
 const inputs=Array.from({length:17},(_,index)=>fixture(1991+index));
 const batches=publicationBatches(inputs);
 assert.equal(batches.length,2);
 assert.equal(batches.reduce((count,batch)=>count+batch.questions.length,0),1105);
 assert.ok(batches.every(batch=>batch.questions.length<=1000));
 const locations=new Map<number,number>();
 for(const [index,batch] of batches.entries())for(const question of batch.questions){
  if(locations.has(question.year))assert.equal(locations.get(question.year),index);
  locations.set(question.year,index);
 }
 assert.equal(locations.size,17);
});

test('publication rejects cross-file duplicates, session aliases and undersized batch limits',()=>{
 assert.throws(()=>publicationBatches([[localQuestions[0]],[localQuestions[0]]]),/Duplicate question ID/);
 assert.throws(()=>publicationBatches([[localQuestions[0]],[{...localQuestions[1],session:'Set-2'}]]),/Conflicting session/);
 assert.throws(()=>publicationBatches([localQuestions],10),/exceeds/);
});

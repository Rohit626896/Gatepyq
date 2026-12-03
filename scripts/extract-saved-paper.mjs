// Treat the saved document as data: never evaluate scripts or import page statistics.
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {parse}=require('next/dist/compiled/node-html-parser');
const input=process.argv[2];
if(!input)throw new Error('Usage: node scripts/extract-saved-paper.mjs path/to/results.php.html');
const raw=await readFile(input,'utf8');
const doc=parse(raw);
if(!doc.querySelector('.exam_name')?.text.includes('GATE CSE 2025 SET-2'))throw new Error('This extractor expects the supplied 2025 Set 2 paper');
const questions=doc.querySelectorAll('.res_question');
if(questions.length!==65)throw new Error('Expected all 65 questions');
const destination=path.resolve('public/questions/gate-2025-set-2');await mkdir(destination,{recursive:true});
const assets=new Map();
const subjectMap={ 'Data Structures':'programming-data-structures','Programming in C':'programming-data-structures','Digital Logic':'digital-logic','Theory of Computation':'theory-of-computation','Algorithms':'algorithms','CO & Architecture':'computer-organization','Databases':'dbms','Operating System':'operating-systems','Computer Networks':'computer-networks','Compiler Design':'compiler-design','Mathematical Logic':'engineering-mathematics','Linear Algebra':'engineering-mathematics','Calculus':'engineering-mathematics','Probability':'engineering-mathematics','Set Theory & Algebra':'engineering-mathematics'};
const topicById={460810:'Trees',460811:'Sequential Circuits',460812:'C Programming',460813:'Number Representation',460814:'Combinational Circuits',460815:'Closure Properties',460816:'Graph Algorithms',460817:'Instructions',460818:'Transactions',460819:'Process Scheduling',460820:'Decidability',460821:'Automata',460822:'Network Layer',460823:'Syntax-directed Translation',460824:'Intermediate Code Generation',460825:'Complexity',460826:'C Programming',460827:'Network Layer',460828:'Routing',460829:'Network Protocols',460830:'Discrete Mathematics',460831:'Linear Algebra',460832:'Trees',460833:'Calculus',460834:'Linear Algebra',460838:'Probability',460839:'Probability',460840:'C Programming',460841:'C Programming',460842:'Processor Performance',460843:'Automata',460844:'Graph Algorithms',460845:'Memory Management',460846:'Indexing',460847:'Pipelining',460848:'Cache Memory',460849:'SQL',460850:'Transactions',460851:'Regular Languages',460852:'Parsing',460795:'Boolean Algebra',460796:'Number Representation',460797:'Deadlocks',460798:'Memory Management',460799:'Normalization',460800:'Stacks and Queues',460801:'Linear Algebra',460802:'Boolean Algebra',460803:'Discrete Mathematics',460804:'Searching',460805:'Parsing',460806:'Cache Memory',460807:'Data Structure Operations',460808:'Graph Algorithms',460809:'Data Link Layer'};
function clean(text){const blocks=[];const masked=text.replace(/```[\s\S]*?```/g,block=>{blocks.push(block);return `__CODE_BLOCK_${blocks.length-1}__`;});return masked.replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim().replace(/__CODE_BLOCK_(\d+)__/g,(_,n)=>blocks[Number(n)]);}
function code(pre){const fragment=parse(pre.innerHTML);const lines=fragment.querySelectorAll('ol.linenums > li');return (lines.length?lines.map(li=>li.text).join('\n'):fragment.text).replace(/\u00a0/g,' ');}
function render(node){
 if(node.nodeType===3)return node.text.replace(/[\r\n\t]+/g,' ');
 const tag=node.rawTagName?.toLowerCase();
 if(tag==='script'){const type=node.getAttribute('type')||'';const tex=node.text.replace(/[\r\n]+/g,' ').trim();const delimiter=type.includes('mode=display')?'$$':'$';return type.startsWith('math/tex')&&tex?delimiter+tex+delimiter:'';}
 if(tag==='style'||/MathJax|mjx-chtml/.test(node.getAttribute?.('class')||''))return '';
 if(tag==='img'){const src=node.getAttribute('src');if(!assets.has(src))assets.set(src,`diagram-${String(assets.size+1).padStart(2,'0')}${path.extname(src).toLowerCase()}`);const alt=node.getAttribute('alt')?.trim()||'Question diagram';return `\n\n![${alt}](/questions/gate-2025-set-2/${assets.get(src)})\n\n`;}
 if(tag==='pre')return '\n\n```c\n'+code(node)+'\n```\n\n';
 if(tag==='br')return '\n';
 if(tag==='ol'||tag==='ul'){const roman=/roman/.test(node.getAttribute('style')||'');const upper=/upper/.test(node.getAttribute('style')||'');return '\n\n'+node.childNodes.filter(n=>n.rawTagName==='li').map((n,i)=>{let label=roman?['i','ii','iii','iv','v'][i]:tag==='ul'?'•':String(i+1);if(upper)label=label.toUpperCase();return label+'. '+clean(n.childNodes.map(render).join(''));}).join('\n')+'\n\n';}
 const value=(node.childNodes||[]).map(render).join('');
 if(tag==='strong'||tag==='b')return '**'+value+'**';
 if(tag==='em'||tag==='i')return '*'+value+'*';
 if(['u','sub','sup','code'].includes(tag))return clean(value)?'<'+tag+'>'+value+'</'+tag+'>':value;
 return ['p','div','blockquote'].includes(tag)?'\n\n'+value+'\n\n':value;
}
const records=questions.map((q,index)=>{
 const postId=q.getAttribute('data-postid'),originalNumber=Number(q.getAttribute('data-orignum'));
 const category=clean(q.querySelector('.res_qs_category')?.text||'');const aptitude=category.endsWith('Aptitude');
 const content=parse(q.querySelector('.res_question_text').innerHTML);
 const typeText=q.querySelector('.res_qs_type')?.text;
 const type=typeText==='Numerical Type'?'NAT':typeText==='Multiple Select Type'?'MSQ':'MCQ';
 let options=[];
 if(type!=='NAT'){
  const choices=content.querySelectorAll('ol').find(ol=>/upper-alpha/.test(ol.getAttribute('style')||'')&&ol.childNodes.filter(n=>n.rawTagName==='li').length===4);
  if(choices){options=choices.childNodes.filter(n=>n.rawTagName==='li').map(li=>clean(li.childNodes.map(render).join('')));choices.remove();}
  else if(postId==='460849'){const blocks=content.querySelectorAll('pre');if(blocks.length!==4)throw new Error('SQL options missing');options=blocks.map(pre=>'```sql\n'+code(pre).replace(/^[A-D]\.\s*/,'')+'\n```');blocks.forEach(pre=>pre.remove());}
  else throw new Error(`Missing choices: ${postId}`);
 }
 const key=clean(q.querySelector('.correct_solution')?.text||'').replace('Correct Answer:','').trim();
 const natRange=type==='NAT'?key.split(':').map(Number):undefined;
 const answer=type==='NAT'?[String(natRange[0])]:key.split(';').map(letter=>String(letter.charCodeAt(0)-65));
 if(type==='NAT'&&(natRange.length!==2||!natRange.every(Number.isFinite)||natRange[0]>natRange[1]))throw new Error(`Invalid numeric range: ${postId}`);
 const record={id:`gate-2025-set-2-${aptitude?'ga':'cs'}-${String(originalNumber).padStart(2,'0')}`,subject:aptitude?'general-aptitude':subjectMap[category],topic:aptitude?category:topicById[postId],year:2025,session:'Set 2',type,marks:Number(q.querySelector('.res_qs_marks').text.replace('Award:','').trim()),text:clean(content.childNodes.map(render).join('')),options,answer,...(natRange?{natRange}:{}),explanation:type==='NAT'?`The supplied answer key accepts ${natRange[0]===natRange[1]?natRange[0]:`${natRange[0]} to ${natRange[1]} (inclusive)`}. A worked explanation was not included in the supplied file; use the discussion link for details.`:`The supplied answer key marks ${type==='MSQ'?'option(s)':'option'} ${key.replaceAll(';',', ')}. A worked explanation was not included in the supplied file; use the discussion link for details.`,source:'imported',sourceUrl:`https://gateoverflow.in/${postId}`,gateoverflowUrl:`https://gateoverflow.in/${postId}`,published:true,paperSection:aptitude?'General Aptitude':'Computer Science',originalNumber};
 if(!record.subject||!record.topic||!record.text||options.some(o=>!o))throw new Error(`Incomplete record ${postId}`);
 return record;
});
if(new Set(records.map(q=>q.id)).size!==65)throw new Error('Duplicate paper IDs');
for(const [src,name] of assets){const from=path.resolve(path.dirname(input),decodeURIComponent(src));const allowed=path.resolve(path.dirname(input),'results.php_files')+path.sep;if(!from.startsWith(allowed)||!/\.(png|jpe?g|webp)$/i.test(from))throw new Error('Unrecognized image reference');await copyFile(from,path.join(destination,name));}
await mkdir('src/lib/questions/data',{recursive:true});await writeFile('src/lib/questions/data/gate-cse-2025-set-2.json',JSON.stringify(records,null,2)+'\n');
await mkdir('content',{recursive:true});await writeFile('content/gate-2025-set-2-import.json',JSON.stringify({paper:'GATE CSE 2025 Set 2',source:'User-supplied saved results.php.html',sourcePage:'https://gateoverflow.in/exam/861',sha256:createHash('sha256').update(raw).digest('hex'),questions:records.length,assets:assets.size,marks:records.reduce((n,q)=>n+q.marks,0),types:records.reduce((a,q)=>(a[q.type]=(a[q.type]||0)+1,a),{}),notes:['No page scripts or personal result data imported.','Answer keys are preserved from the supplied file, not independently certified.','Only question diagrams are copied from the companion folder.','No third-party worked solutions were copied.','Database integration is deferred.']},null,2)+'\n');
console.log(`Extracted ${records.length} questions, ${assets.size} diagrams, ${records.reduce((n,q)=>n+q.marks,0)} marks.`);

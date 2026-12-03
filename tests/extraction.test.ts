import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, readdir, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {extractSavedPaper, normalizeSavedTex} from '../scripts/extract-gate-paper';
import {buildImportPayload} from '../scripts/lib/question-import';
import {splitInlineMath} from '../src/lib/questions/math';
import {RichText} from '../src/components/practice/rich-text';
import {demoQuestions} from '../src/lib/questions/catalog';

const choices = '<ol type="A"><li>First</li><li>Second</li><li>Third</li><li>Fourth</li></ol>';
function source({content = 'Choose the correct result.' + choices, key = 'B', type = 'Multiple Choice Type'} = {}) {
  return `<div class="exam_name">GATE CSE 2014 SET-2 | Original paper</div>
    <div id="exam_result_section_response"><div class="res_section"><h2>Computer Science</h2>
    <div class="res_question" data-postid="12345" data-orignum="1"><span class="res_qs_category">Programming in C</span>
    <span class="res_qs_type">${type}</span><span class="res_qs_marks">Award: 1</span>
    <div class="res_question_text">${content}</div><span class="correct_solution">Correct Answer: ${key}</span>
    </div></div></div>`;
}
async function withSavedPaper(run: (options: {root: string; input: string; outDir: string; publicRoot: string}) => Promise<void>) {
  const temporaryRoot = path.resolve(os.tmpdir());
  const root = await mkdtemp(path.join(temporaryRoot, 'gatepyq-extraction-'));
  try { await run({root, input: path.join(root, 'paper.html'), outDir: path.join(root, 'content'), publicRoot: path.join(root, 'public')}); }
  finally {
    const relative = path.relative(temporaryRoot, path.resolve(root));
    assert.ok(relative.startsWith('gatepyq-extraction-') && !relative.includes(path.sep));
    await rm(root, {recursive: true, force: true});
  }
}

test('math rendering preserves nested text math and escaped dollar symbols', () => {
  const text = String.raw`Table $\text{MOV $R_1$} \to M[R,\$]$ and $x_2$.`;
  assert.deepEqual(splitInlineMath(text).filter(part => part.type === 'math').map(part => part.value), [String.raw`\text{MOV $R_1$} \to M[R,\$]`, 'x_2']);
  const markup = renderToStaticMarkup(React.createElement(RichText, {text}));
  assert.doesNotMatch(markup, /katex-error/);
  assert.match(markup, /katex-mathml/);
  assert.deepEqual(splitInlineMath(String.raw`Price \$5`), [{type: 'text', value: String.raw`Price \$5`}]);
});

test('saved MathJax normalization preserves math in text and escapes literal identifiers',()=>{
 assert.equal(normalizeSavedTex(String.raw`\textsf{Function_1} + \text{MOV $R_1$}`),String.raw`\textsf{Function\_1} + \text{MOV $R_1$}`);
 assert.equal(normalizeSavedTex('$$x_1$$'),'x_1');
});

test('one broken source question is reported separately while valid questions retain original IDs',async()=>{
 await withSavedPaper(async options=>{
  const html=source().replace('</div></div></div>','</div><div class="res_question" data-postid="12346" data-orignum="2"><span class="res_qs_category">Programming in C</span><span class="res_qs_type">Multiple Choice Type</span><span class="res_qs_marks">Award: 1</span><div class="res_question_text">A question without an answer key.'+choices+'</div><span class="correct_solution">Correct Answer: N/A</span></div></div></div>');
  await writeFile(options.input,html);
  const issues: {postId:string}[]=[];
  const records=await extractSavedPaper(options.input,{...options,quiet:true,onIssue:issue=>issues.push(issue)});
  assert.equal(records.length,1);assert.equal(records[0].id,'gate-2014-set-2-cs-01');
  assert.deepEqual(issues.map(issue=>issue.postId),['12346']);
 });
});

test('extractor recognizes hyphenated sets, preserves source and keys, and defaults to drafts', async () => {
  await withSavedPaper(async options => {
    await writeFile(options.input, source({content: '<p>What does this program print?</p><pre class="lang-c">int x = 1;\n\n  x++;</pre>' + choices}));
    const [question] = await extractSavedPaper(options.input, options);
    assert.equal(question.session, 'Set 2');
    assert.equal(question.id, 'gate-2014-set-2-cs-01');
    assert.equal(question.published, false);
    assert.deepEqual(question.answer, ['1']);
    assert.equal(question.sourceUrl, 'https://gateoverflow.in/12345');
    assert.ok(question.text.includes('int x = 1;\n\n  x++;'));
  });
});

test('extraction through rendering retains merged tables, adjacent code and semantic formatting',async()=>{
 await withSavedPaper(async options=>{
  const content='<p>Before <strong>NOT <script type="math/tex">x_1</script></strong>.</p>'
   +'<table border="1"><tr><th rowspan="2">Case</th><th colspan="2">Programs</th></tr>'
   +'<tr><td><pre>int a = 1;\n\n    a++;</pre></td><td><pre>L01: load r1\nL02: add r1, 1</pre></td></tr></table>'
   +'<p>After R(<u>id</u>, value), octal (12)<sub>8</sub> and <code>f(x)</code>.</p>'
   +'<script type="math/tex; mode=display">x_1 + x_2</script>'+choices;
  await writeFile(options.input,source({content}));
  const [question]=await extractSavedPaper(options.input,{...options,quiet:true});
  const {parse}=createRequire(import.meta.url)('next/dist/compiled/node-html-parser');
  const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text:question.text})));
  assert.equal(dom.querySelector('th')?.getAttribute('rowspan'),'2');
  assert.equal(dom.querySelectorAll('th')[1].getAttribute('colspan'),'2');
  assert.equal(dom.querySelectorAll('td pre').length,2);
  assert.ok(parse(dom.querySelector('pre')!.innerHTML).text.includes('int a = 1;\n\n    a++;'));
  assert.equal(dom.querySelector('u')?.text,'id');assert.equal(dom.querySelector('sub')?.text,'8');
  assert.equal(dom.querySelector('p code')?.text,'f(x)');assert.ok(dom.querySelector('strong .katex'));
  assert.equal(dom.querySelectorAll('.katex-display').length,1);
  const positions=dom.querySelector('.rich-text')!.childNodes;
  assert.match(positions[0].text,/Before/);assert.match(positions[2].text,/After/);
 });
});

test('extractor rejects missing or malformed answer keys and unrecognized question types', async () => {
  await withSavedPaper(async options => {
    for (const key of ['', 'N/A', 'All', 'AB']) {
      await writeFile(options.input, source({key}));
      await assert.rejects(extractSavedPaper(options.input, options), /answer key/);
    }
    await writeFile(options.input, source({type: 'Unknown Type'}));
    await assert.rejects(extractSavedPaper(options.input, options), /Unrecognized question type/);
    await writeFile(options.input, source({type: 'Numerical Type', key: '1::2'}));
    await assert.rejects(extractSavedPaper(options.input, options), /Invalid NAT range/);
    await writeFile(options.input, source({content: 'Consider these four numbered statements:<ol><li>One</li><li>Two</li><li>Three</li><li>Four</li></ol>'}));
    await assert.rejects(extractSavedPaper(options.input, options), /Missing options/);
  });
});

test('extractor refuses absent diagrams, path escapes, and skipping unpackaged images', async () => {
  await withSavedPaper(async options => {
    for (const [src, expected] of [['paper_files/missing.png', /Missing companion diagram/], ['../outside.png', /Unrecognized local diagram/], ['https://example.com/image.png', /Unrecognized local diagram/]] as const) {
      await writeFile(options.input, source({content: `<p>Use this diagram:</p><img src="${src}"/>` + choices}));
      await assert.rejects(extractSavedPaper(options.input, options), expected);
    }
    await mkdir(path.join(options.root, 'paper_files'));
    await writeFile(path.join(options.root, 'paper_files/diagram.png'), Buffer.from('diagram fixture'));
    await writeFile(options.input, source({content: '<p>Use this diagram:</p><img src="paper_files/diagram.png"/>' + choices}));
    await assert.rejects(extractSavedPaper(options.input, {...options, skipImages: true}), /packaged diagram/);
    const [question] = await extractSavedPaper(options.input, options);
    assert.match(question.text, /!\[Question diagram\]\(\/questions\/gate-cse-2014-set-2\/diagram-01.png\)/);
    assert.equal((await readFile(path.join(options.publicRoot, 'questions/gate-cse-2014-set-2/diagram-01.png'))).toString(), 'diagram fixture');
    await extractSavedPaper(options.input, {...options, skipImages: true});
    await writeFile(path.join(options.root, 'paper_files/diagram.png'), Buffer.from('changed diagram'));
    await assert.rejects(extractSavedPaper(options.input, options), /different content/);
    await assert.rejects(extractSavedPaper(options.input, {...options, skipImages: true}), /different content/);
  });
});

test('import preparation rejects missing-diagram placeholders and broken TeX before database writes', () => {
  assert.throws(() => buildImportPayload([{...demoQuestions[0], text: 'Question with [Missing diagram: figure.png]'}]), /diagram is missing/);
  assert.throws(() => buildImportPayload([{...demoQuestions[0], text: String.raw`Question with $\text{Loan_Records}$.`}]), /invalid mathematics/);
});

test('prepared papers validate and render without math errors, with their diagrams present', async () => {
  const files = (await readdir('content/papers')).filter(file => file.endsWith('.json'));
  let total = 0;
  for (const file of files) {
    const questions = JSON.parse(await readFile(path.join('content/papers', file), 'utf8'));
    const payload = buildImportPayload(questions);
    total += payload.p_questions.length;
    for (const question of questions) for (const text of [question.text, ...question.options]) {
      const markup = renderToStaticMarkup(React.createElement(RichText, {text}));
      assert.doesNotMatch(markup, /katex-error/, question.id);
    }
    for (const asset of payload.p_assets) await readFile(path.join('public', asset.storage_path));
  }
  assert.ok(files.length >= 6);
  assert.ok(total >= 435);
});

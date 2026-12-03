import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
import {RichText} from '../src/components/practice/rich-text';
import {sourceTableBlock,richContentBlocks} from '../src/lib/questions/rich-content';
const {parse}=createRequire(import.meta.url)('next/dist/compiled/node-html-parser');

test('merged table headers retain row and column spans in the original content position',()=>{
 const table=sourceTableBlock({bordered:true,rows:[
  [{text:'Test\nCase',header:true,rowSpan:2,colSpan:1},{text:'Inputs',header:true,rowSpan:1,colSpan:3}],
  ['a','b','c'].map(text=>({text,header:true,rowSpan:1,colSpan:1})),
  ['T1','0.0','1.0','3.0'].map(text=>({text,header:false,rowSpan:1,colSpan:1})),
 ]});
 const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text:'Before the table.\n\n'+table+'\n\nAfter the table.'})));
 const rows=dom.querySelectorAll('tr');assert.equal(rows.length,3);
 assert.equal(rows[0].querySelector('th')?.getAttribute('rowspan'),'2');
 assert.equal(rows[0].querySelectorAll('th')[1].getAttribute('colspan'),'3');
 assert.equal(rows[1].querySelectorAll('th').length,3);
 const blocks=dom.querySelector('.rich-text').childNodes;assert.equal(blocks[0].text,'Before the table.');assert.equal(blocks.at(-1).text,'After the table.');
});

test('side-by-side code keeps blank lines and indentation inside distinct table cells',()=>{
 const left='```c\nint a = 1;\n\n    a++;\n```';const right='```c\nL01: load r1\nL02: add r1, 1\n```';
 const text=sourceTableBlock({bordered:true,rows:[[left,right].map(text=>({text,header:false,rowSpan:1,colSpan:1}))]});
 assert.equal(richContentBlocks(text).length,1);
 const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text})));
 const cells=dom.querySelectorAll('td');assert.equal(cells.length,2);
 assert.equal(parse(cells[0].querySelector('pre').innerHTML).querySelector('code').text,'int a = 1;\n\n    a++;\n');
 assert.equal(parse(cells[1].querySelector('pre').innerHTML).querySelector('code').text,'L01: load r1\nL02: add r1, 1\n');
});

test('math pipes stay within Markdown table cells and emphasis spans mathematical content',()=>{
 const text='| Value | Meaning |\n| --- | --- |\n| $P(A|B)$ | **Given $x_1$ is TRUE** |';
 const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text})));
 assert.equal(dom.querySelectorAll('tbody td').length,2);
 assert.ok(dom.querySelector('strong .katex'));
 assert.ok(!dom.text.includes('**'));
});

test('source table content renders raw HTML as text rather than executing it',()=>{
 const text=sourceTableBlock({bordered:false,rows:[[{text:'<script>alert(1)</script>',header:false,rowSpan:1,colSpan:1}]]});
 const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text})));
 assert.equal(dom.querySelectorAll('script').length,0);assert.ok(dom.text.includes('<script>'));
});

test('inline code keeps literal pointer and dollar syntax while schema keys retain underlines',()=>{
 const dom=parse(renderToStaticMarkup(React.createElement(RichText,{text:'R(<u>id</u>, value), base (12)<sub>8</sub>, <code>char *a; char *b; $x$</code>.'})));
 assert.equal(dom.querySelector('u')?.text,'id');assert.equal(dom.querySelector('sub')?.text,'8');
 assert.equal(dom.querySelector('code')?.text,'char *a; char *b; $x$');assert.equal(dom.querySelectorAll('.katex').length,0);
});

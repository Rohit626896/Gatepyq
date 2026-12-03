import { existsSync, realpathSync, statSync } from 'node:fs';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { importSchema, questionSchema } from '../src/lib/questions/validation';
import { subjects } from '../src/lib/questions/catalog';
import type { Question } from '../src/types';
import { validateQuestionContent } from './lib/question-content';
import { numericalRanges } from '../src/lib/questions/engine';
import {sourceTableBlock} from '../src/lib/questions/rich-content';

const require = createRequire(import.meta.url);
const { parse } = require('next/dist/compiled/node-html-parser');

const SUBJECT_BY_CATEGORY: Record<string, string> = {
  'Verbal Aptitude': 'general-aptitude',
  'Quantitative Aptitude': 'general-aptitude',
  'Analytical Aptitude': 'general-aptitude',
  'Spatial Aptitude': 'general-aptitude',
  'Aptitude': 'general-aptitude',
  'General Aptitude': 'general-aptitude',
  'Mathematical Logic': 'engineering-mathematics',
  'Set Theory & Algebra': 'engineering-mathematics',
  'Linear Algebra': 'engineering-mathematics',
  'Calculus': 'engineering-mathematics',
  'Probability': 'engineering-mathematics',
  'Numerical Methods': 'engineering-mathematics',
  'Combinatorics': 'engineering-mathematics',
  'Combinatory': 'engineering-mathematics',
  'Graph Theory': 'engineering-mathematics',
  'Discrete Mathematics': 'engineering-mathematics',
  'Digital Logic': 'digital-logic',
  'CO & Architecture': 'computer-organization',
  'Computer Organization': 'computer-organization',
  'Programming in C': 'programming-data-structures',
  'Programming': 'programming-data-structures',
  'Data Structures': 'programming-data-structures',
  'Programming & DS': 'programming-data-structures',
  'Object Oriented Programming': 'programming-data-structures',
  'IS&Software Engineering': 'programming-data-structures',
  'Algorithms': 'algorithms',
  'Theory of Computation': 'theory-of-computation',
  'Compiler Design': 'compiler-design',
  'Operating System': 'operating-systems',
  'Operating Systems': 'operating-systems',
  'Databases': 'dbms',
  'DBMS': 'dbms',
  'Computer Networks': 'computer-networks',
  'Web Technologies': 'computer-networks',
};

const DEFAULT_TOPIC_BY_CATEGORY: Record<string, string> = {
  'Verbal Aptitude': 'Verbal Aptitude',
  'Quantitative Aptitude': 'Quantitative Aptitude',
  'Analytical Aptitude': 'Analytical Aptitude',
  'Spatial Aptitude': 'Spatial Aptitude',
  'Mathematical Logic': 'Discrete Mathematics',
  'Set Theory & Algebra': 'Discrete Mathematics',
  'Linear Algebra': 'Linear Algebra',
  'Calculus': 'Calculus',
  'Numerical Methods': 'Calculus',
  'Probability': 'Probability',
  'Combinatorics': 'Discrete Mathematics',
  'Combinatory': 'Discrete Mathematics',
  'Graph Theory': 'Discrete Mathematics',
  'Discrete Mathematics': 'Discrete Mathematics',
  'Digital Logic': 'Combinational Circuits',
  'CO & Architecture': 'Processor Performance',
  'Programming in C': 'C Programming',
  'Programming': 'C Programming',
  'Data Structures': 'Data Structure Operations',
  'Object Oriented Programming': 'Data Structure Operations',
  'IS&Software Engineering': 'Data Structure Operations',
  'Algorithms': 'Complexity',
  'Theory of Computation': 'Automata',
  'Compiler Design': 'Code Optimization',
  'Operating System': 'Process Scheduling',
  'Databases': 'SQL',
  'Computer Networks': 'Network Layer',
  'Web Technologies': 'Network Protocols',
};

const TAG_TO_TOPIC: Array<[RegExp, string, string?]> = [
  [/linear-algebra/, 'Linear Algebra', 'engineering-mathematics'],
  [/probability/, 'Probability', 'engineering-mathematics'],
  [/calculus|limits|integration|differentiation/, 'Calculus', 'engineering-mathematics'],
  [/propositional-logic|first-order-logic|set-theory|graph-theory|combinatorics/, 'Discrete Mathematics', 'engineering-mathematics'],
  [/boolean-algebra/, 'Boolean Algebra', 'digital-logic'],
  [/number-representation|ieee-754|floating-point/, 'Number Representation', 'digital-logic'],
  [/sequential-circuits|flip-flop|counter/, 'Sequential Circuits', 'digital-logic'],
  [/combinational|digital-circuits|k-map|multiplexer/, 'Combinational Circuits', 'digital-logic'],
  [/cache/, 'Cache Memory', 'computer-organization'],
  [/pipeline|pipelining/, 'Pipelining', 'computer-organization'],
  [/instruction|addressing/, 'Instructions', 'computer-organization'],
  [/c-programming|pointers|recursion/, 'C Programming', 'programming-data-structures'],
  [/stack|queue/, 'Stacks and Queues', 'programming-data-structures'],
  [/tree|bst|avl|heap/, 'Trees', 'programming-data-structures'],
  [/sorting|quicksort|mergesort/, 'Sorting', 'algorithms'],
  [/searching|binary-search/, 'Searching', 'algorithms'],
  [/graph|dfs|bfs|shortest-path|spanning-tree/, 'Graph Algorithms', 'algorithms'],
  [/complexity|asymptotic|recurrence/, 'Complexity', 'algorithms'],
  [/regular|finite-automata|dfa|nfa/, 'Regular Languages', 'theory-of-computation'],
  [/decidability|undecidable|turing|np-complete|2cnfsat/, 'Decidability', 'theory-of-computation'],
  [/closure/, 'Closure Properties', 'theory-of-computation'],
  [/context-free|pda|cfg/, 'Automata', 'theory-of-computation'],
  [/lexical/, 'Lexical Analysis', 'compiler-design'],
  [/parsing|ll\(|lr\(|slr|lalr/, 'Parsing', 'compiler-design'],
  [/syntax-directed|sdt/, 'Syntax-directed Translation', 'compiler-design'],
  [/intermediate-code|three-address/, 'Intermediate Code Generation', 'compiler-design'],
  [/optimization|dag|directed-acyclic-graph/, 'Code Optimization', 'compiler-design'],
  [/scheduling|srtf|sjf|round-robin/, 'Process Scheduling', 'operating-systems'],
  [/memory|paging|tlb|virtual-memory|page-replacement/, 'Memory Management', 'operating-systems'],
  [/deadlock|synchronization|semaphore/, 'Deadlocks', 'operating-systems'],
  [/sql|relational-algebra|relational-calculus/, 'SQL', 'dbms'],
  [/normal|bcnf|3nf|candidate-key|functional-dependency/, 'Normalization', 'dbms'],
  [/transaction|serializab|concurrency|acid/, 'Transactions', 'dbms'],
  [/index|b-tree|b\+tree/, 'Indexing', 'dbms'],
  [/cidr|ip-address|subnet/, 'IP Addressing', 'computer-networks'],
  [/tcp|udp|transport|congestion|flow-control/, 'Transport Layer', 'computer-networks'],
  [/bit-stuffing|crc|ethernet|csma|mac|data-link/, 'Data Link Layer', 'computer-networks'],
  [/routing|ospf|bgp|distance-vector/, 'Routing', 'computer-networks'],
  [/http|dns|smtp|arp|dhcp|application/, 'Network Protocols', 'computer-networks'],
  [/ip-packet|fragmentation|network-layer/, 'Network Layer', 'computer-networks'],
];

function clean(text: string): string {
  const blocks: string[] = [];
  const masked = text.replace(/:::question-table\n[^\n]*\n:::|```[\s\S]*?```/g, (block) => {
    blocks.push(block);
    return `__CODE_BLOCK_${blocks.length - 1}__`;
  });
  return masked
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(/__CODE_BLOCK_(\d+)__/g, (_, n) => blocks[Number(n)]);
}

function extractCode(pre: any): string {
  let fragment = parse(pre.innerHTML);
  // Some saved pages contain entity-escaped syntax-highlighter markup.
  // Decode that formatting as data; never execute any document scripts.
  for (let level = 0; level < 2 && /<span\s+class=["'](?:kwd|pln|pun|str|lit|com|typ)/i.test(fragment.text); level++) fragment = parse(fragment.text);
  const lines = fragment.querySelectorAll('ol.linenums > li');
  return (lines.length ? lines.map((li: any) => li.text).join('\n') : fragment.text).replace(/\u00a0/g, ' ').trimEnd();
}

export function normalizeSavedTex(tex: string) {
  tex = tex.trim();
  if (tex.startsWith('$$') && tex.endsWith('$$')) tex = tex.slice(2, -2);
  else if (tex.startsWith('$') && tex.endsWith('$')) tex = tex.slice(1, -1);
  return tex.replace(/\\(?:text(?:bf|it|tt|rm|normal|sf|sc|up|sl)?|mbox)\s*\{([^{}]*)\}/g, (command, body: string) => {
    const normalized = body.split(/(\$(?:\\.|[^$])*\$)/g).map(part => part.startsWith('$') ? part : part.replace(/(?<!\\)[_#%&]/g, character => '\\' + character)).join('');
    return command.slice(0, command.indexOf('{') + 1) + normalized + '}';
  });
}

export interface ExtractionIssue {
  postId: string; originalNumber: number; paper: string; message: string;
  questionHtml: string; suppliedKey: string;
}

function parseExamMeta(doc: any) {
  const examLink = doc.querySelector('.exam_name a');
  const examText = clean(doc.querySelector('.exam_name')?.text || '');
  const yearMatch = examText.match(/\b(19\d{2}|20\d{2})\b/);
  if (!yearMatch) throw new Error(`Could not determine exam year from heading: "${examText}"`);
  const year = Number(yearMatch[1]);
  const setMatch = examText.match(/\bSet[\s-]*(\d+)\b/i);
  const session = setMatch ? `Set ${setMatch[1]}` : 'Main';
  const sessionSlug = session.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const paperId = `gate-cse-${year}-${sessionSlug}`;
  const questionPrefix = `gate-${year}-${sessionSlug}`;
  const sourcePage = examLink?.getAttribute('href') || undefined;
  return { examText, year, session, paperId, questionPrefix, sourcePage };
}

function resolveSubjectAndTopic(category: string, tags: string): { subject: string; topic: string } {
  const subjectId = SUBJECT_BY_CATEGORY[category];
  if (!subjectId) throw new Error(`Unmapped GateOverflow category: "${category}"`);
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) throw new Error(`Subject not in catalog.ts: "${subjectId}"`);

  for (const [pattern, candidateTopic, candidateSubject] of TAG_TO_TOPIC) {
    if ((!candidateSubject || candidateSubject === subjectId) && pattern.test(tags) && subject.topics.includes(candidateTopic)) {
      return { subject: subjectId, topic: candidateTopic };
    }
  }
  const fallbackTopic = DEFAULT_TOPIC_BY_CATEGORY[category];
  if (fallbackTopic && subject.topics.includes(fallbackTopic)) {
    return { subject: subjectId, topic: fallbackTopic };
  }
  return { subject: subjectId, topic: subject.topics[0] };
}

function parseTagsMap(rawHtml: string): Record<string, string> {
  const match = rawHtml.match(/const\s+question_tags\s*=\s*(\{[\s\S]*?\});/);
  if (!match) return {};
  try { return JSON.parse(match[1]); } catch { return {}; }
}

export async function extractSavedPaper(inputPath: string, {
  outDir = 'content/papers', publicRoot = 'public', skipImages = false, draft = true, quiet = false, onIssue,
}: {outDir?: string; publicRoot?: string; skipImages?: boolean; draft?: boolean; quiet?: boolean; onIssue?: (issue: ExtractionIssue) => void} = {}) {
  const raw = await readFile(inputPath, 'utf8');
  const doc = parse(raw);
  const meta = parseExamMeta(doc);
  const tagsMap = parseTagsMap(raw);

  const sections = doc.querySelectorAll('#exam_result_section_response .res_section');
  const questionNodes = sections.length
    ? sections.flatMap((sec: any) => {
        const heading = clean(sec.querySelector('h2')?.text || '');
        const isAptitude = /aptitude/i.test(heading);
        return sec.querySelectorAll('.res_question').map((q: any) => ({ q, isAptitude }));
      })
    : doc.querySelectorAll('.res_question').map((q: any) => ({ q, isAptitude: false }));

  if (!questionNodes.length) throw new Error('No .res_question elements found in HTML.');

  const assets = new Map<string, string>();
  const inputDir = realpathSync(path.dirname(path.resolve(inputPath)));
  const publicSubdir = `questions/${meta.paperId}`;
  const destination = path.resolve(publicRoot, publicSubdir);

  function imageSource(src: string) {
    const localPath = decodeURIComponent(src.split(/[?#]/)[0]);
    const filename = path.resolve(inputDir, localPath);
    const relative = path.relative(inputDir, filename);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)
      || /^(?:[a-z]+:|[\\/])/i.test(localPath) || !/\.(png|jpe?g|webp)$/i.test(filename)) {
      throw new Error(`Unrecognized local diagram reference: ${src}`);
    }
    if (existsSync(filename)) {
      const resolved = realpathSync(filename);
      const realRelative = path.relative(inputDir, resolved);
      if (realRelative === '..' || realRelative.startsWith('..' + path.sep) || path.isAbsolute(realRelative) || !statSync(resolved).isFile()) {
        throw new Error(`Diagram is outside the saved paper folder: ${src}`);
      }
    }
    return filename;
  }

  function render(node: any): string {
    if (node.nodeType === 3) return node.text.replace(/[\r\n\t]+/g, ' ');
    const tag = node.rawTagName?.toLowerCase();
    if (tag === 'script') {
      if (!node.getAttribute('type')?.startsWith('math/tex')) return '';
      const tex = normalizeSavedTex(node.text.replace(/[\r\n]+/g, ' ').trim());
      return tex ? (node.getAttribute('type').includes('mode=display') ? '$$' + tex + '$$' : '$' + tex + '$') : '';
    }
    if (tag === 'style' || /MathJax|mjx-chtml|MJX_Assistive_MathML/.test(node.getAttribute?.('class') || '')) return '';
    if (tag === 'img') {
      const src = node.getAttribute('src') || '';
      const resolvedSrc = imageSource(src);
      if (!assets.has(src)) {
        const ext = path.extname(resolvedSrc).toLowerCase();
        assets.set(src, `diagram-${String(assets.size + 1).padStart(2, '0')}${ext}`);
      }
      if (!skipImages && !existsSync(resolvedSrc)) throw new Error(`Missing companion diagram: ${src}`);
      if (skipImages && !existsSync(path.join(destination, assets.get(src)!))) {
        throw new Error(`--skip-images requires the packaged diagram to exist: ${publicSubdir}/${assets.get(src)}`);
      }
      const alt = node.getAttribute('alt')?.trim() || 'Question diagram';
      return `\n\n![${alt}](/${publicSubdir}/${assets.get(src)})\n\n`;
    }
    if (tag === 'pre') {
      const cls = node.getAttribute('class') || '';
      const lang = /lang-sql/.test(cls) ? 'sql' : 'c';
      return `\n\n\`\`\`${lang}\n${extractCode(node)}\n\`\`\`\n\n`;
    }
    if (tag === 'br') return '\n';
    if (tag === 'table') {
      const rows = node.querySelectorAll('tr').map((tr: any) =>
        tr.childNodes.filter((c: any) => c.rawTagName === 'th' || c.rawTagName === 'td').map((cell: any) => ({
          text: clean(cell.childNodes.map(render).join('')), header: cell.rawTagName === 'th',
          rowSpan: Math.max(1, Number(cell.getAttribute('rowspan')) || 1), colSpan: Math.max(1, Number(cell.getAttribute('colspan')) || 1),
        }))
      ).filter((r: unknown[]) => r.length > 0);
      if (!rows.length) return '';
      return '\n\n' + sourceTableBlock({rows, bordered: !!node.getAttribute('border') && node.getAttribute('border') !== '0'}) + '\n\n';
    }
    if (tag === 'ol' || tag === 'ul') {
      const style = node.getAttribute('style') || '';
      const roman = /roman/i.test(style);
      const upper = /upper/i.test(style);
      return (
        '\n\n' +
        node.childNodes
          .filter((n: any) => n.rawTagName === 'li')
          .map((n: any, i: number) => {
            let label = roman ? ['i', 'ii', 'iii', 'iv', 'v', 'vi'][i] || String(i + 1) : tag === 'ul' ? '•' : String(i + 1);
            if (upper) label = label.toUpperCase();
            return `${label}. ${clean(n.childNodes.map(render).join(''))}`;
          })
          .join('\n') +
        '\n\n'
      );
    }
    const value = (node.childNodes || []).map(render).join('');
    if (tag === 'strong' || tag === 'b') return `**${value}**`;
    if (tag === 'em' || tag === 'i') return `*${value}*`;
    if (['u', 'sub', 'sup', 'code'].includes(tag)) return clean(value) ? `<${tag}>${value}</${tag}>` : value;
    return ['p', 'div', 'blockquote'].includes(tag) ? `\n\n${value}\n\n` : value;
  }

  const records: Question[] = [];
  for (const {q, isAptitude} of questionNodes) {
   try {
    const postId = q.getAttribute('data-postid');
    const originalNumber = Number(q.getAttribute('data-orignum'));
    if (!/^[1-9]\d*$/.test(postId || '') || !Number.isInteger(originalNumber) || originalNumber < 1) {
      throw new Error('Each question needs a numeric source post ID and original question number.');
    }
    const category = clean(q.querySelector('.res_qs_category')?.text || '');
    const aptitude = isAptitude || category.endsWith('Aptitude');
    const { subject, topic } = resolveSubjectAndTopic(category, tagsMap[postId] || '');

    const questionText = q.querySelector('.res_question_text');
    if (!questionText) throw new Error(`Missing question text for post ${postId}`);
    const content = parse(questionText.innerHTML);
    const typeText = clean(q.querySelector('.res_qs_type')?.text || '');
    const type: Question['type'] = /^(Numerical Type|NAT)$/i.test(typeText) ? 'NAT'
      : /^(Multiple Select Type|MSQ)$/i.test(typeText) ? 'MSQ' : 'MCQ';
    if (type === 'MCQ' && !/^(Multiple Choice(?: Type)?|MCQ)$/i.test(typeText)) {
      throw new Error(`Unrecognized question type "${typeText}" for post ${postId}`);
    }

    let options: string[] = [];
    let inlineOptionsFromText = false;
    if (type !== 'NAT') {
      const ols = content.querySelectorAll('ol');
      const choices =
        ols.find((ol: any) => /(?:upper|lower)-alpha/i.test(ol.getAttribute('style') || '') && ol.childNodes.filter((n: any) => n.rawTagName === 'li').length >= 2) ||
        ols.find((ol: any) => /^a$/i.test(ol.getAttribute('type') || '') && ol.childNodes.filter((n: any) => n.rawTagName === 'li').length >= 2) ||
        // This source post uses an unstyled final list; its four choices were checked against the supplied HTML.
        (postId === '2113' ? ols.at(-1) : undefined);
      if (choices) {
        options = choices.childNodes
          .filter((n: any) => n.rawTagName === 'li')
          .map((li: any) => clean(li.childNodes.map(render).join('')));
        choices.remove();
      } else {
        const paragraphs = content.querySelectorAll('p').filter((paragraph: any) => /^[A-D][.)]\s*/.test(clean(paragraph.text)));
        if (paragraphs.length === 4 && paragraphs.every((paragraph: any, index: number) => clean(paragraph.text).startsWith(String.fromCharCode(65 + index)))) {
          options = paragraphs.map((paragraph: any) => clean(paragraph.childNodes.map(render).join('')).replace(/^[A-D][.)]\s*/, '').trim());
          paragraphs.forEach((paragraph: any) => paragraph.remove());
        } else {
        const blocks = content.querySelectorAll('pre');
        if (blocks.length === 4 && blocks.every((b: any) => /^[A-D]\.\s*/.test(extractCode(b)))) {
          options = blocks.map((pre: any) => '```sql\n' + extractCode(pre).replace(/^[A-D]\.\s*/, '') + '\n```');
          blocks.forEach((pre: any) => pre.remove());
        } else {
          // In source post 1758, the supplied 2012_39.jpg contains all four
          // labelled choices. This was visually checked; do not infer this for other images.
          if (postId === '1758') options = ['Diagram A', 'Diagram B', 'Diagram C', 'Diagram D'];
          else inlineOptionsFromText = true;
        }
        }
      }
    }

    const key = clean(q.querySelector('.correct_solution')?.text || '')
      .replace(/^Correct Answer:/i, '')
      .trim();
    if (!key || /^N\/A$/i.test(key)) throw new Error(`Missing answer key for post ${postId}; no answer has been invented.`);
    if (type !== 'NAT' && !/^[A-T](?:\s*[;,]\s*[A-T])*$/i.test(key)) throw new Error(`Invalid option answer key "${key}" for post ${postId}`);
    const natRange: Question['natRange'] =
      type === 'NAT'
        ? (() => {
            return key.split(';').flatMap(range => {
              const parts = range.split(':').map((s) => Number(s.trim()));
              if (parts.length > 2 || range.split(':').some(part => !/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(part))) {
                throw new Error(`Invalid NAT range "${key}" for post ${postId}`);
              }
              return parts.length === 1 ? [parts[0], parts[0]] : parts;
            }) as NonNullable<Question['natRange']>;
          })()
        : undefined;

    if (type === 'NAT' && (!natRange || !natRange.every(Number.isFinite) || numericalRanges(natRange).some(([min,max]) => min > max))) {
      throw new Error(`Invalid NAT range "${key}" for post ${postId}`);
    }

    const answer =
      type === 'NAT'
        ? [String(natRange![0])]
        : key
              .split(/[;,]/)
              .map((letter) => letter.trim().toUpperCase())
              .filter(Boolean)
              .map((letter) => String(letter.charCodeAt(0) - 65));

    const marks = Number(clean(q.querySelector('.res_qs_marks')?.text || '').replace(/^Award:/i, '').trim()) as 1 | 2;
    let text = clean(content.childNodes.map(render).join(''));
    if (inlineOptionsFromText) {
      const match = text.match(/([\s\S]*?)\s+\(A\)\s+([\s\S]+?)\s+\(B\)\s+([\s\S]+?)\s+\(C\)\s+([\s\S]+?)\s+\(D\)\s+([\s\S]+)$/);
      if (match) {
        text = match[1].trim();
        options = [match[2].trim(), match[3].trim(), match[4].trim(), match[5].trim()];
      } else {
        throw new Error(`Missing options for post ${postId} (Q#${originalNumber})`);
      }
    }

    const record: Question = {
      id: `${meta.questionPrefix}-${aptitude ? 'ga' : 'cs'}-${String(originalNumber).padStart(2, '0')}`,
      subject,
      topic,
      year: meta.year,
      session: meta.session,
      type,
      marks,
      text,
      options,
      answer,
      ...(natRange ? { natRange } : {}),
      explanation: type === 'NAT'
          ? `The supplied answer key accepts ${numericalRanges(natRange).map(([min,max]) => min === max ? min : `${min} to ${max} (inclusive)`).join(' or ')}. A worked explanation was not included in the supplied file; use the discussion link for details.`
          : `The supplied answer key marks ${type === 'MSQ' ? 'option(s)' : 'option'} ${key.replaceAll(';', ', ')}. A worked explanation was not included in the supplied file; use the discussion link for details.`,
      source: 'imported',
      sourceUrl: `https://gateoverflow.in/${postId}`,
      gateoverflowUrl: `https://gateoverflow.in/${postId}`,
      published: !draft,
      paperSection: aptitude ? 'General Aptitude' : 'Computer Science',
      originalNumber,
    };
    questionSchema.parse(record);
    validateQuestionContent([record]);
    records.push(record);
   } catch (error) {
    if (!onIssue) throw error;
    onIssue({postId: q.getAttribute('data-postid') || '', originalNumber: Number(q.getAttribute('data-orignum')),
      paper: meta.paperId, message: error instanceof Error ? error.message : String(error),
      questionHtml: q.querySelector('.res_question_text')?.innerHTML || '',
      suppliedKey: clean(q.querySelector('.correct_solution')?.text || '').replace(/^Correct Answer:/i, '').trim()});
   }
  }

  importSchema.parse(records);
  validateQuestionContent(records);

  const usedAssets = new Set(records.flatMap(question => [question.text, ...question.options, question.explanation])
    .flatMap(text => [...text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(match => match[1])));
  const referencedAssets = [...assets].filter(([, filename]) => usedAssets.has(`/${publicSubdir}/${filename}`));
  if (referencedAssets.length > 0) {
    if (!skipImages) await mkdir(destination, { recursive: true });
    for (const [src, filename] of referencedAssets) {
      const from = imageSource(src);
      const target = path.join(destination, filename);
      if (existsSync(from) && existsSync(target) && !(await readFile(from)).equals(await readFile(target))) {
        throw new Error(`Diagram already exists with different content: ${target}. Use a new versioned path.`);
      }
      if (!skipImages) await copyFile(from, target);
    }
  }

  const outputDirectory = path.resolve(outDir);
  await mkdir(outputDirectory, { recursive: true });
  const outFile = path.join(outputDirectory, `${meta.paperId}.json`);
  await writeFile(outFile, JSON.stringify(records, null, 2) + '\n');

  const marksTotal = records.reduce((sum, q) => sum + q.marks, 0);
  if (!quiet) {
    console.log(`Extracted ${meta.examText}`);
    console.log(`-> ${records.length} questions, ${marksTotal} marks, ${referencedAssets.length} diagrams (${skipImages ? 'using packaged images' : `copied to ${destination}`})`);
    console.log(`-> Written to ${outFile}`);
    console.log(`-> Source SHA-256: ${createHash('sha256').update(raw).digest('hex')}`);
  }
  return records;
}

async function main() {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {
    'out-dir': {type: 'string', default: 'content/papers'}, 'skip-images': {type: 'boolean'},
    draft: {type: 'boolean'}, publish: {type: 'boolean'},
  }});
  if (positionals.length !== 1 || (values.draft && values.publish)) {
    throw new Error('Usage: pnpm extract:paper path/to/saved-results.html [--out-dir content/papers] [--skip-images] [--publish | --draft]');
  }
  await extractSavedPaper(positionals[0], {outDir: values['out-dir'], skipImages: values['skip-images'], draft: !values.publish});
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

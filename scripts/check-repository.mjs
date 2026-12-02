import {execFileSync} from 'node:child_process';
import {existsSync, lstatSync, readFileSync, readlinkSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {credentialFindings, isPrivateRepositoryPath} from './lib/repository-security.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// This exception applies only to read operations on this exact repository. It
// supports the Windows sandbox account without changing global Git settings.
const git = args => execFileSync('git', ['-c', `safe.directory=${root.split(path.sep).join('/')}`, ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'],
});
const findings = [];
const scan = (filename, text, location) => {
  for (const item of credentialFindings(text)) findings.push({file: filename, location, ...item});
};
const files = new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean));
for (const filename of files) {
  if (isPrivateRepositoryPath(filename)) findings.push({file: filename, location: 'current index', rule: 'Local/private file must stay out of Git'});
  const absolute = path.join(root, filename);
  if (!existsSync(absolute) || lstatSync(absolute).isDirectory()) continue;
  const bytes = lstatSync(absolute).isSymbolicLink() ? Buffer.from(readlinkSync(absolute)) : readFileSync(absolute);
  const text = bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le') : bytes.toString('utf8');
  scan(filename, text, 'working tree');
}
const scannedObjects = new Set();
const scanObject = (oid, filename, location) => {
  if (scannedObjects.has(oid)) return;
  let text;
  try { text = git(['cat-file', 'blob', oid]); } catch { return; }
  scannedObjects.add(oid); scan(filename, text, location);
};
// Inspect the index too: a staged secret must be caught even if the working copy was corrected.
for (const entry of git(['ls-files', '--stage', '-z']).split('\0').filter(Boolean)) {
  const match = entry.match(/^\d+ ([a-f0-9]+) \d+\t([\s\S]+)$/);
  if (match) scanObject(match[1], match[2], 'staged version');
}
if (process.argv.includes('--history')) {
  for (const entry of git(['rev-list', '--objects', '--all']).trim().split('\n')) {
    const space = entry.indexOf(' ');
    if (space >= 0) scanObject(entry.slice(0, space), entry.slice(space + 1), 'Git history');
  }
  scan('commit messages', git(['log', '--all', '--format=%B']), 'Git history');
}
const unique = [...new Map(findings.map(item => [JSON.stringify(item), item])).values()];
if (unique.length) {
  console.error('Repository check failed. Credential values are redacted.');
  for (const item of unique.slice(0, 100)) console.error(`${item.file}${item.line ? ':' + item.line : ''} [${item.location}] ${item.rule}`);
  process.exitCode = 1;
} else console.log(`Repository check passed: ${files.size} public source files and ${scannedObjects.size} Git file versions checked. Local ignored files were not read.`);

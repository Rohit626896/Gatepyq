import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export async function artifactDigest(root: string): Promise<string> {
  const hash = createHash('sha256');
  async function visit(directory: string) {
    const entries = await readdir(directory, {withFileTypes: true});
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const filename = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Deployment artifacts must not contain symbolic links.');
      if (entry.isDirectory()) await visit(filename);
      else if (entry.isFile()) {
        const bytes = await readFile(filename);
        hash.update(JSON.stringify([path.relative(root, filename).split(path.sep).join('/'), bytes.length]));
        hash.update(bytes);
      }
    }
  }
  await visit(root);
  return hash.digest('hex');
}

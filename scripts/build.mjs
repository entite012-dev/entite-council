import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'chat.html', 'chat.js']) {
  await cp(path.join(root, file), path.join(output, file));
}
await cp(path.join(root, 'the card'), path.join(output, 'the card'), { recursive: true });
console.log(`Built Netlify site in ${output}`);

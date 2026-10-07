import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const templates = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(templates, '../..');
const output = process.argv[2];
const update = process.argv.includes('--update');
if (!output || !path.isAbsolute(output)) throw new Error('Pass an absolute output directory.');
fs.mkdirSync(output, { recursive: true });
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-hostinger-stage-'));
const backend = path.join(stage, 'tracker_api');
const frontend = path.join(stage, 'frontend');
fs.mkdirSync(backend);
assert(fs.existsSync(path.join(repo, 'frontend/dist/index.html')), 'Build the frontend first.');
fs.cpSync(path.join(repo, 'frontend/dist'), frontend, { recursive: true });
fs.cpSync(path.join(templates, 'public'), frontend, { recursive: true });
for (const dir of ['config', 'controllers', 'core', 'helpers', 'middleware', 'models']) {
  fs.cpSync(path.join(repo, 'api', dir), path.join(backend, dir), { recursive: true });
}
fs.copyFileSync(path.join(repo, 'api/index.php'), path.join(backend, 'index.php'));
if (!update) fs.copyFileSync(path.join(templates, 'production.env.example'), path.join(backend, '.env'));
fs.writeFileSync(path.join(backend, '.htaccess'), 'Require all denied\n', { flag: 'wx' });
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => {
  const full = path.join(dir, item.name);
  assert(!item.isSymbolicLink(), 'Symlinks are not permitted in deployment packages.');
  return item.isDirectory() ? files(full) : [full];
});
const all = files(stage);
assert(all.every(file => !/(?:node_modules|\.git|\/tests\/|seed_admin|migrate_|\.sql$|\.DS_Store)/.test(file)));
if (update) assert(!files(backend).some(file => path.basename(file) === '.env'));
else assert.equal(fs.readFileSync(path.join(backend, '.env'), 'utf8'), fs.readFileSync(path.join(templates, 'production.env.example'), 'utf8'));
assert(!files(frontend).some(file => path.basename(file) === '.env'));
for (const file of all.filter(file => file.endsWith('.php'))) execFileSync('php', ['-l', file]);
const makeZip = (name, cwd, entries) => {
  const target = path.join(output, name);
  assert(!fs.existsSync(target), `Refusing to overwrite ${target}`);
  execFileSync('/usr/bin/zip', ['-qr', target, ...entries], { cwd });
  execFileSync('/usr/bin/unzip', ['-t', target]);
  return target;
};
const backendZip = makeZip('tracker-backend.zip', stage, ['tracker_api']);
const frontendZip = makeZip('tracker-frontend.zip', frontend, ['.']);
console.log(JSON.stringify({ backendZip, frontendZip, stage, files: all.length, update, containsRealCredentials: false }, null, 2));

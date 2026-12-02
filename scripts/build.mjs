// Build everything for the single-origin demo: shared -> server -> web export -> assemble public/.
import { execSync } from 'node:child_process';
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (cmd, env = {}, cwd = root) => {
  console.log(`\n> ${cmd}`);
  execSync(`nice -n 10 ${cmd}`, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
};

run('npm run build -w @hearby/shared');
run('npm run build -w @hearby/server');
// Empty API URL = same origin, so the web build talks to whichever host serves it.
run('npx expo export -p web', { EXPO_PUBLIC_API_URL: '', CI: '1' }, path.join(root, 'apps/app'));

const pub = path.join(root, 'apps/server/public');
rmSync(pub, { recursive: true, force: true });
mkdirSync(pub, { recursive: true });
cpSync(path.join(root, 'apps/landing'), path.join(pub, 'landing'), { recursive: true });
const dist = path.join(root, 'apps/app/dist');
if (!existsSync(dist)) throw new Error('web export missing: apps/app/dist');
cpSync(dist, path.join(pub, 'app'), { recursive: true });
console.log('\nBuild complete: apps/server/public/{landing,app}');

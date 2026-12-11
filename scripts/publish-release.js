'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const [directory] = process.argv.slice(2);
const tarballs = fs.readdirSync(directory, { recursive: true })
  .filter((filename) => filename.endsWith('.tgz'))
  .map((filename) => path.join(directory, filename));
const entry = tarballs.find((filename) => path.basename(filename).startsWith('neug-ai-neug-'));
if (!entry || tarballs.length < 2) throw new Error('Missing npm release packages');

function publish(tarball) {
  const manifest = JSON.parse(execFileSync('tar', ['-xOf', tarball, 'package/package.json'], { encoding: 'utf8' }));
  const version = `${manifest.name}@${manifest.version}`;
  const check = spawnSync('npm', ['view', version, 'dist.integrity', '--json'], { encoding: 'utf8' });
  if (check.error) throw check.error;
  if (check.status === 0 && check.stdout.trim()) {
    const expected = `sha512-${createHash('sha512').update(fs.readFileSync(tarball)).digest('base64')}`;
    if (JSON.parse(check.stdout) !== expected) throw new Error(`Published package differs: ${version}`);
    console.log(`Already published: ${version}`);
    return;
  }
  if (check.status !== 0 && JSON.parse(check.stdout || '{}').error?.code !== 'E404') {
    throw new Error(`Could not check npm registry for ${version}: ${check.stderr}`);
  }
  execFileSync('npm', ['publish', tarball, '--access', 'public'], { stdio: 'inherit' });
}

for (const tarball of tarballs.filter((filename) => filename !== entry).sort()) publish(tarball);
publish(entry);

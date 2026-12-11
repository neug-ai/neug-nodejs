'use strict';

const fs = require('node:fs');
const path = require('node:path');

const [platform] = process.argv.slice(2);
const platforms = new Set(['linux-x86_64', 'linux-arm64', 'osx-arm64', 'windows-x86_64', 'windows-arm64']);

if (platform) {
  if (!platforms.has(platform)) throw new Error(`Unsupported platform: ${platform}`);
  const nativeDirectory = path.join('build', 'Release', platform.replaceAll('-', '_'));
  // Extensions are installed by NeuG on demand from the core release.
  fs.rmSync(path.join(nativeDirectory, 'extension'), { recursive: true, force: true });
  const manifest = require('../package.json');
  manifest.name = `@neug-ai/${platform}`;
  manifest.os = [process.platform];
  manifest.cpu = [process.arch];
  fs.writeFileSync('package.json', JSON.stringify(manifest, null, 2) + '\n');
} else {
  const manifest = require('../assets/package.json');
  fs.mkdirSync('dist/entry', { recursive: true });
  fs.copyFileSync('assets/index.js', 'dist/entry/index.js');
  fs.writeFileSync('dist/entry/package.json', JSON.stringify(manifest, null, 2) + '\n');
}

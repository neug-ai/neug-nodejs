#!/usr/bin/env node
/**
 * Generate lib/proto/error_pb.js from proto/error.proto.
 *
 * This script parses the `enum Code { ... }` block from the .proto source
 * and emits a standalone JS module — no protobuf compiler or npm packages
 * required (only Node.js built-in `fs` and `path`).
 *
 * Usage:
 *   node scripts/generate_proto.js /path/to/neug/proto/error.proto [--check]
 */

'use strict';

const fs = require('fs');
const path = require('path');

const [protoPath, mode] = process.argv.slice(2);
if (!protoPath || (mode && mode !== '--check')) {
  console.error('Usage: node scripts/generate_proto.js /path/to/neug/proto/error.proto [--check]');
  process.exit(1);
}
const PROTO_FILE = path.resolve(protoPath);
const PROTO_SOURCE = 'proto/error.proto';
const OUTPUT_FILE = path.resolve(__dirname, '../lib/proto/error_pb.js');

// ── 1. Read and parse proto/error.proto ────────────────────────────────────

const src = fs.readFileSync(PROTO_FILE, 'utf8');

// Extract the first `enum <Name> { ... }` block.
const enumRe = /enum\s+(\w+)\s*\{([^}]*)\}/s;
const match = enumRe.exec(src);
if (!match) {
  console.error('ERROR: No enum block found in', PROTO_FILE);
  process.exit(1);
}

const enumName = match[1]; // "Code"
const body = match[2];

// Parse entries: "  ERR_FOO = 1234;  // optional comment"
const entryRe = /^\s*(\w+)\s*=\s*(\d+)\s*;/gm;
const entries = [];
let m;
while ((m = entryRe.exec(body)) !== null) {
  entries.push({ name: m[1], value: parseInt(m[2], 10) });
}

if (entries.length === 0) {
  console.error('ERROR: No enum entries parsed from', PROTO_FILE);
  process.exit(1);
}

console.log(`Parsed ${entries.length} entries from enum ${enumName} in ${PROTO_FILE}`);

// ── 2. Generate lib/proto/error_pb.js ──────────────────────────────────────

// Compute the max name length for aligned output
const maxLen = Math.max(...entries.map(e => e.name.length));

const lines = [
  '/**',
  ` * Generated from \`${PROTO_SOURCE}\` — DO NOT EDIT MANUALLY.`,
  ' *',
  ' * This file is checked into the repository so end users never need to run',
  ' * protoc or install any extra tooling.',
  ' *',
  ' * ── Regeneration (developer only) ────────────────────────────────────────',
  ' *',
  ' *   make proto',
  ' *   # or equivalently:',
  ' *   node scripts/generate_proto.js /path/to/neug/proto/error.proto',
  ' *',
  ' * ──────────────────────────────────────────────────────────────────────────',
  ' */',
  '',
  "'use strict';",
  '',
  `// ${enumName} enum — parsed from ${PROTO_SOURCE}.`,
  '// Forward lookup:  Code.ERR_INVALID_ARGUMENT === 1009',
  '// Reverse lookup:  Code[1009] === "ERR_INVALID_ARGUMENT"  (via prototype chain)',
  `const ${enumName} = Object.create(`,
  '  // reverse map: number → name (on prototype)',
  '  Object.fromEntries([',
];

for (const { name, value } of entries) {
  lines.push(`    [${String(value).padStart(4)}, '${name}'],`);
}

lines.push('  ])');
lines.push(');');
lines.push('');
lines.push('// Forward map: name → number (own properties)');

for (const { name, value } of entries) {
  lines.push(`${enumName}.${name.padEnd(maxLen)} = ${value};`);
}

lines.push('');
lines.push(`module.exports = { ${enumName} };`);
lines.push('');

const output = lines.join('\n');

if (mode === '--check') {
  const checkedIn = fs.readFileSync(OUTPUT_FILE, 'utf8').replace(/\r\n/g, '\n');
  if (checkedIn !== output) {
    console.error('lib/proto/error_pb.js is out of sync with NeuG proto/error.proto. Run make proto.');
    process.exitCode = 1;
  }
  return;
}

// Ensure output directory exists
fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
fs.writeFileSync(OUTPUT_FILE, output, 'utf8');

console.log(`Generated: ${path.relative(path.resolve(__dirname, ".."), OUTPUT_FILE)} (${entries.length} codes)`);

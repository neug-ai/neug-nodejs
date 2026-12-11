// Copyright 2026 Alibaba Group Holding Limited.
// SPDX-License-Identifier: Apache-2.0

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const entry = require('../assets/package.json');

const argument = process.argv[2];
const version = !argument || argument === '--sync-entry' ? pkg.version : argument;

if (argument === '--sync-entry') {
  entry.version = version;
  for (const platform of Object.keys(entry.optionalDependencies)) {
    entry.optionalDependencies[platform] = version;
  }
  fs.writeFileSync(
    path.join(__dirname, '../assets/package.json'),
    JSON.stringify(entry, null, 2) + '\n',
  );
}

const versions = {
  'package.json': pkg.version,
  'package-lock.json': lock.version,
  'package-lock.json root package': lock.packages[''].version,
  'assets/package.json': entry.version,
  ...entry.optionalDependencies,
};
for (const [filename, actual] of Object.entries(versions)) {
  if (actual !== version) {
    console.error(`${filename} has version ${actual}, expected ${version}`);
    process.exitCode = 1;
  }
}

# NeuG for Node.js

Install the prebuilt package for Node.js 20 or newer.

```sh
npm install @neug-ai/neug
```

## Prerequisites

Source builds use the same system dependencies as NeuG. The standalone addon
build uses CMake >= 3.16, a C++17 compiler, and an installed NeuG C SDK.

- Node.js >= 20.0.0
- macOS package builds only: `delocate==0.13.0`
- Linux package builds only: `ldd` and `patchelf==0.19.0`

Install the macOS packaging dependency with:

```bash
python3 -m pip install delocate==0.13.0
```

On Linux, install `patchelf==0.19.0` from the system package manager or the
[official releases](https://github.com/NixOS/patchelf/releases):

```bash
patchelf --version
```

### Installing Node.js

NeuG Node.js bindings require **Node.js >= 20.0.0** (N-API v8). Install via nvm:

```bash
# Install nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash

# Reload shell in Linux
source ~/.bashrc
# Or MacOS
source ~/.zshrc

# Install Node.js LTS (v22)
nvm install --lts && nvm use --lts
# Or install a specific version (>= 20)
nvm install 20 && nvm use 20

# Verify
node -v   # should be >= 20.0.0
npm -v
```

## Building

### Build against an installed C SDK

Use a [NeuG C SDK](https://github.com/alibaba/neug/releases) that includes
`neug_db_open_with_config`. The published v0.4.0 Lite SDK predates this API.
For Linux x86-64, use the [CI SDK snapshot](https://github.com/neug-ai/neug-nodejs/tree/ci-sdk)
from a later NeuG core commit.
For other platforms, use a compatible SDK from a NeuG core build. On macOS
ARM64, run these commands from this checkout with that SDK.

```sh
npm ci
cmake -S . -B build/sdk -DNEUG_C_SDK_DIR=/path/to/sdk -DCMAKE_BUILD_TYPE=Release
cmake --build build/sdk --config Release --parallel 2
cmake --install build/sdk --config Release --prefix "$PWD/build/Release/osx_arm64"
node example.js
```

The SDK contains `include/neug/c/neug.h` and the link library under `lib/`.
Use the platform directory for your target, such as `linux_x86_64` or
`windows_arm64`. On Windows, also pass `-DNODE_IMPORT_LIB=/path/to/node.lib`
and use an SDK with `bin/neug.dll`.

### Build with NeuG core

To develop across the C API or test extensions, check out
[alibaba/neug](https://github.com/alibaba/neug) and initialize its submodules.
Share its existing build directory with the Node.js addon.

```sh
make dev NEUG_CORE_DIR=/path/to/neug
make pack NEUG_CORE_DIR=/path/to/neug
```

`make dev` installs npm dependencies, builds in the core build directory, and
stages the addon and shared libraries under `build/Release/<platform>/`.

To refresh that directory after rebuilding the core and its extensions, run
`make stage NEUG_CORE_DIR=/path/to/neug`. It reads the selected extensions
from the CMake cache and the runtime layout from the generated
`build/include/neug/version.h`. A versioned build of NeuG 1.2.3 uses
`extension/v1.2.3/fts/libfts.neug_extension`. The staging script also
supports older cores that specify a flat layout. It never searches other
versions for a missing file. Reinstall extensions after upgrading NeuG.
When switching development builds with the same version, rebuild the core
and its extensions together.

`make pack` builds the full core, bundles the shared libraries, and writes the
platform tarball to the current directory. Package builds use
`NEUG_PACKAGE_BUILD=ON` and `NEUG_NATIVE_ARCH=OFF`.

`make clean` removes the Node.js build artifacts.

### CI and releases

Pull requests and pushes to `main` check JavaScript and npm metadata, build
the Linux x86-64 addon against the [pinned prebuilt Lite SDK](.github/ci-sdk.json),
and run the example and `npm test`. The same jobs can be run from Actions.
The `alibaba/neug` workflows test the npm packages against the full core,
including extensions. When the addon needs a newer C API, mirror the
corresponding core CI artifact on `ci-sdk` and update `.github/ci-sdk.json`.

The core release workflow invokes [the Node.js release workflow](.github/workflows/release.yml)
after it uploads the full C SDK and matching extensions. The workflow downloads the
SDK for each platform, sets npm package versions from the core release tag, tests
the installed entry and platform packages, and publishes those same tarballs to npm.

To regenerate the checked-in error codes from the core protobuf, run
`make proto NEUG_CORE_DIR=/path/to/neug`.

## Electron smoke test

Windows addons use a delay-load hook to resolve Node-API symbols from the
running host executable. For an Electron-targeted build, set CMake's
`NODE_IMPORT_LIB` to Electron's `node.lib` as described in the
[Electron native module guidance](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules#a-note-about-win_delay_load_hook).

Run the standalone smoke test from this checkout after building the binding
or installing a packaged build. Install Electron separately, then pass
its executable path (on Windows, `electron.exe`):

```powershell
node tests/test_electron.js C:\electron\electron.exe
```

To test an installed npm package instead of the local build, pass its package
directory as the second argument:

```powershell
node tests/test_electron.js C:\electron\electron.exe C:\smoke\node_modules\@neug-ai\windows-x86_64
```

The script starts Electron with `ELECTRON_RUN_AS_NODE=1`, loads NeuG, and queries
an in-memory database. It checks the query result, successful process exit, and
a completion marker, with a 60-second timeout. It runs without a GUI and does
not test worker loading (#1168). The default test suite discovers this test and
skips it unless `NEUG_ELECTRON_PATH` is set:

```powershell
$env:NEUG_ELECTRON_PATH = 'C:\electron\electron.exe'
npm test
```

Windows nightly jobs install Electron 40.0.0 and set `NEUG_ELECTRON_PATH` for
this test on both x86-64 and ARM64. Other callers of `Windows.yml` can enable
it with the `test_electron` workflow input.

## API Example

A complete runnable example is provided in [`example.js`](example.js):

```bash
node example.js
```


```js
const { Database } = require('@neug-ai/neug');

// Open an in-memory database
const db = new Database({ databasePath: '', mode: 'w' });
const conn = db.connect();

// Create schema
conn.execute('CREATE NODE TABLE person(id INT64, name STRING, age INT32, PRIMARY KEY(id));');
conn.execute('CREATE REL TABLE knows(FROM person TO person, since INT64);');

// Insert vertices
conn.execute("CREATE (p:person {id: 1, name: 'Alice', age: 30});");
conn.execute("CREATE (p:person {id: 2, name: 'Bob', age: 25});");

// Insert edge
conn.execute(
  "MATCH (a:person), (b:person) WHERE a.name = 'Alice' AND b.name = 'Bob' " +
  "CREATE (a)-[:knows {since: 2020}]->(b);"
);

// Query
const result = conn.execute(
  'MATCH (a:person)-[r:knows]->(b:person) RETURN a.name, r.since, b.name;'
);
for (const row of result) {
  console.log(row);
}

conn.close();
db.close();
```

## Sharing a database with Worker threads

Use `db.share()` and `Database.attach(handle)` to share an open database between
Worker threads in the same process. Each Worker creates its own connection.

```js
// main.cjs
const { Worker } = require('node:worker_threads');
const { Database } = require('@neug-ai/neug');

const db = new Database({ databasePath: '', mode: 'r' });
const worker = new Worker(require.resolve('./worker.cjs'), {
  workerData: { handle: db.share() },
});
worker.on('message', (value) => console.log(value));
worker.on('exit', () => db.close());
```

```js
// worker.cjs
const { parentPort, workerData } = require('node:worker_threads');
const { Database } = require('@neug-ai/neug');

const db = Database.attach(workerData.handle);
const conn = db.connect();
try {
  const result = conn.execute('RETURN 1 AS value;');
  parentPort.postMessage(result.getNext()[0]);
  result.close();
} finally {
  conn.close();
  db.close();
}
```

Closing an attached Database releases only its own connections. Close the
original database after all Workers finish; shared handles then become invalid.
Read-only databases allow multiple connections; read-write databases allow one.

## Explicit Transactions

Since v0.2, the embedded Node.js `Connection` API supports explicit AP
transactions. Auto-commit remains the default; begin a transaction when
multiple queries must share one private view and one final commit.

```js
const conn = db.connect();

conn.beginTransaction();
conn.execute("CREATE (p:person {id: 3, name: 'Carol'});");
// Reads on this connection see the new vertex before publication.
conn.execute('MATCH (p:person) RETURN p.name;');
conn.commit();

conn.beginTransaction({ readOnly: true });
// This transaction pins one read view and rejects writes.
conn.execute('MATCH (p:person) RETURN p.name;');
conn.rollback();
```

`hasActiveTransaction` remains true after a failed statement because the
connection is rollback-only. Call `rollback()` before issuing another query.
Nested transactions, read-to-write upgrades, Cypher `BEGIN`/`COMMIT`/`ROLLBACK`,
checkpoint/maintenance, and mutating procedure calls are not supported. Since
v0.2.1, embedded read-write transactions may group persistent `COPY FROM`
statements with ordinary DML and DDL into one checkpoint at `commit()`;
graph-read-only `LOAD FROM`/`COPY TO` and `COPY TEMP` may run in either
transaction mode, and `COPY TEMP` may be mixed with durable writes (only
persistent changes reach disk).

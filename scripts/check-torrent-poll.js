#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

function load(rel) {
  const source = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2019,
      strict: true,
    },
  }).outputText;
  const module = { exports: {} };
  const wrapper = new Function('exports', 'module', 'require', js);
  wrapper(module.exports, module, require);
  return module.exports;
}

const poll = load('src/services/torrentPoll.ts');

const idle = { loading: false, hidden: false, error: '', hasServer: true };
assert.strictEqual(poll.nextTorrentPoll(idle), 'delta');

assert.strictEqual(poll.nextTorrentPoll({ ...idle, error: 'Unable to reach host' }), 'full');
assert.strictEqual(poll.nextTorrentPoll({ ...idle, hidden: true }), 'skip');
assert.strictEqual(poll.nextTorrentPoll({ ...idle, hidden: true, error: 'Unable to reach host' }), 'skip');
assert.strictEqual(poll.nextTorrentPoll({ ...idle, loading: true, error: 'Unable to reach host' }), 'skip');
assert.strictEqual(poll.nextTorrentPoll({ ...idle, hasServer: false }), 'skip');

assert.strictEqual(poll.torrentPollOnVisible({ loading: false, hasServer: true }), 'full');
assert.strictEqual(poll.torrentPollOnVisible({ loading: true, hasServer: true }), 'skip');
assert.strictEqual(poll.torrentPollOnVisible({ loading: false, hasServer: false }), 'skip');

console.log('torrent poll check ok');

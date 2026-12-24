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

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

function run() {
  const stats = load('src/services/statsHistory.ts');
  const now = 1_700_000_000_000;

  assert.strictEqual(stats.STATS_INTERVAL_MS, 5000);
  assert.strictEqual(stats.STATS_HISTORY_DURATION_MS, 30 * 60 * 1000);
  assert.strictEqual(stats.STATS_HISTORY_MAX_SAMPLES, 360);

  // Storage key normalizes endpoint and excludes credentials.
  const key = stats.statsStorageKey({
    https: true,
    host: 'Example.ORG',
    port: 9091,
    path: 'transmission/rpc',
    auth: { username: 'admin', password: 'secret' },
  });
  assert.strictEqual(key, 'statsHistory:https://example.org:9091/transmission/rpc');

  // Persists and restores valid samples while pruning entries older than 30 minutes.
  const storage = createMemoryStorage();
  const expired = [100, 50, now - stats.STATS_HISTORY_DURATION_MS - 1000];
  const recent = [2000, 500, now - 10 * 60 * 1000];
  const latest = [4000, 1000, now];
  stats.saveStatsHistory(storage, key, [expired, recent, latest, ['bad', 'data', NaN]]);
  const loaded = stats.loadStatsHistory(storage, key, now);
  assert.deepStrictEqual(loaded, [recent, latest]);

  // Corrupt JSON fails gracefully.
  storage.setItem(key, '{not-json');
  assert.deepStrictEqual(stats.loadStatsHistory(storage, key, now), []);

  // Append retains up to 360 samples across a full 30-minute window.
  let history = [];
  for (let i = 0; i < 400; i++) {
    const tsVal = now - (399 - i) * stats.STATS_INTERVAL_MS;
    history = stats.appendStatsSample(history, i * 10, i * 5, tsVal);
  }
  assert.strictEqual(history.length, 360);
  assert.strictEqual(history[0][0], 40 * 10);
  assert.strictEqual(history[359][0], 399 * 10);

  // Null values from transient RPC errors are preserved as null and rendered as 0.
  const withNull = stats.appendStatsSample([], null, null, now);
  assert.deepStrictEqual(withNull, [[null, null, now]]);
  const samples = stats.buildGraphSamples(withNull, now);
  assert.strictEqual(samples.length, 360);
  assert.strictEqual(samples[359].dl, 0);
  assert.strictEqual(samples[359].ul, 0);

  // Offline gaps stay at 0 rather than bridging across missing intervals.
  const gapped = stats.buildGraphSamples(
    [
      [1000, 200, now - 10 * 60 * 1000],
      [3000, 400, now],
    ],
    now
  );
  assert.strictEqual(gapped.length, 360);
  const tenMinIdx = 359 - 120;
  assert.strictEqual(gapped[tenMinIdx].dl, 1000);
  assert.strictEqual(gapped[tenMinIdx + 1].dl, 0);
  assert.strictEqual(gapped[358].dl, 0);
  assert.strictEqual(gapped[359].dl, 3000);

  // Storage errors are swallowed.
  const throwingStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepStrictEqual(stats.loadStatsHistory(throwingStorage, key, now), []);
  stats.saveStatsHistory(throwingStorage, key, withNull);

  console.log('stats history checks passed');
}

run();

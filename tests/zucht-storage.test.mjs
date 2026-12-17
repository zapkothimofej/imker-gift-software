import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadState, saveState } from '../public/zucht/storage.js';

const KEY = 'imker-zucht:state:v1';
let store;
beforeEach(() => {
  store = new Map([['fremd', 'unberührt']]);
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
});

const code = (c) => (e) => e.code === c;

test('leerer Speicher liefert null', () => {
  assert.equal(loadState(), null);
});

test('speichert mit Revision 0, 1, ... und lädt zurück', () => {
  assert.equal(saveState({ a: 1 }, 0), 1);
  assert.equal(saveState({ a: 2, b: [true, null] }, 1), 2);
  assert.deepEqual(loadState(), { revision: 2, data: { a: 2, b: [true, null] } });
  assert.equal(store.get('fremd'), 'unberührt');
});

test('veralteter Tab wird abgelehnt', () => {
  saveState({ tab: 'A' }, 0);
  assert.throws(() => saveState({ tab: 'B' }, 0), code('conflict'));
  assert.throws(() => saveState({ tab: 'B' }, 5), code('conflict'));
  assert.deepEqual(loadState().data, { tab: 'A' });
});

test('beschädigte Daten werfen und bleiben erhalten', () => {
  for (const raw of ['{kaputt', 'null', '[]', '{"revision":0,"data":{}}', '{"revision":1,"data":[]}', '{"revision":"1","data":{}}']) {
    store.set(KEY, raw);
    assert.throws(() => loadState(), code('corrupt'));
    assert.throws(() => saveState({}, 0), code('corrupt'));
    assert.equal(store.get(KEY), raw);
  }
});

test('ungültige Argumente werfen ohne zu schreiben', () => {
  for (const d of [null, [], 'x', 1]) assert.throws(() => saveState(d, 0), code('invalid'));
  for (const r of [-1, 1.5, '0', undefined, NaN]) assert.throws(() => saveState({}, r), code('invalid'));
  const cyclic = {}; cyclic.self = cyclic;
  assert.throws(() => saveState(cyclic, 0), TypeError);
  assert.equal(store.has(KEY), false);
});

test('Schreibfehler und fehlender Speicher werfen', () => {
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => saveState({}, 0), code('write-failed'));
  delete globalThis.localStorage;
  assert.throws(() => loadState(), code('unavailable'));
});

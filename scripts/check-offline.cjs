// Run against the production output, with a missing network on the first reload.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(process.env.BUILD_PATH || 'build');
const read = file => fs.readFileSync(path.join(root, file));
const origin = 'https://tracker.example';
const base = new URL(process.env.PUBLIC_URL || '/', origin).pathname.replace(/\/$/, '');
const old = 'learning-tracker-shell-' + (base ? base + '-' : '') + 'old';
const events = {};
const entries = new Map();
const deleted = [];
let claimed = false;
const cache = {
  async addAll(requests) {
    for (const request of requests) {
      const pathname = new URL(request.url).pathname;
      assert(pathname.startsWith(base + '/'));
      entries.set(pathname, read(pathname.slice(base.length)));
    }
  },
  async match(request) {
    return entries.get(new URL(request.url || request, origin).pathname);
  }
};
const env = {
  self: {
    registration: { scope: origin + base + '/' },
    location: { origin }, clients: { claim: async () => { claimed = true; } },
    addEventListener: (name, callback) => { events[name] = callback; }
  },
  caches: {
    open: async () => cache,
    keys: async () => ['another-app', old],
    delete: async name => deleted.push(name)
  },
  Request: class { constructor(url) { this.url = new URL(url, origin).href; } },
  URL, Response, fetch: async () => { throw new Error('Offline'); }
};

async function run() {
  const source = read('service-worker.js').toString();
  assert(!source.includes('__RELEASE__'));
  vm.runInNewContext(source, env);
  for (const event of ['install', 'activate']) {
    let promise;
    events[event]({ waitUntil: p => { promise = p; } });
    await promise;
  }
  assert(claimed);
  assert.deepEqual(deleted, [old]);
  const load = (url, mode, method = 'GET', headers = new Headers()) => {
    let result;
    events.fetch({ request: { url: new URL(url, origin).href, mode, method, headers }, respondWith: p => { result = p; } });
    return result;
  };
  for (const route of ['/', '/settings', '/statistics?view=mastery', '/roadmap']) {
    assert.deepEqual(await load(base + route, 'navigate'), read('index.html'));
  }
  const files = JSON.parse(read('asset-manifest.json')).files;
  for (const file of Object.values(files).filter(p => p.startsWith(base + '/static/') && !p.endsWith('.map'))) {
    assert.deepEqual(await load(file), read(file.slice(base.length)));
  }
  for (const route of ['/.netlify/functions/learning', '/api/v1/phone', '/pair?code=demo', '/connect', 'https://external.example/']) {
    assert.equal(load(route.startsWith('/') ? base + route : route, 'navigate'), undefined);
  }
  assert.equal(load('/', 'navigate', 'GET', new Headers({ authorization: 'example' })), undefined);
  assert.equal(load('/index.html', 'navigate', 'POST'), undefined);
  assert.equal(load('/index.html?personal=1'), undefined);
  assert(!Array.from(entries.keys()).some(key => key.endsWith('.map')));
  console.log('Offline checks passed:', entries.size, 'shell resources, deep links, upgrades and private request bypass');
}
run().catch(error => { console.error(error); process.exitCode = 1; });

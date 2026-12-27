const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const build = path.resolve(process.env.BUILD_PATH || 'build');
const read = file => fs.readFileSync(path.join(build, file), 'utf8');
const manifest = JSON.parse(read('asset-manifest.json'));
// Netlify serves the root, while GitHub Pages uses the repository subdirectory.
const base = new URL(process.env.PUBLIC_URL || '/', 'https://local.invalid').pathname.replace(/\/$/, '');
const assetRoot = base + '/static/';
const assets = [...new Set(Object.values(manifest.files)
  .filter(url => url.startsWith(assetRoot) && !url.endsWith('.map')))].sort();
if (!assets.some(url => url.endsWith('.js')) || !assets.some(url => url.endsWith('.css'))) {
  throw new Error('Offline shell is missing a script or stylesheet');
}
const template = read('service-worker.js');
if (base) {
  const app = JSON.parse(read('manifest.json'));
  const scoped = JSON.stringify(app, (key, value) =>
    ['start_url', 'url', 'src'].includes(key) && typeof value === 'string' && value.startsWith('/') ? base + value : value);
  fs.writeFileSync(path.join(build, 'manifest.json'), scoped);
}
const hash = createHash('sha256').update(template).update(read('index.html')).update(JSON.stringify(assets));
for (const file of ['manifest.json', 'favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg', 'icons/icon-maskable.svg']) {
  hash.update(read(file));
}
for (const asset of assets) fs.accessSync(path.join(build, asset.slice(base.length)));
const worker = template.replace('__RELEASE__', hash.digest('hex').slice(0, 20))
  .replace('/* BUILD_ASSETS */', assets.map(url => JSON.stringify(url)).join(',\n  '));
fs.writeFileSync(path.join(build, 'service-worker.js'), worker);
console.log('Offline shell prepared with', assets.length, 'versioned assets');

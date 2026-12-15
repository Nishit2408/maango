// Runs after `expo export -p web`: adds the tags iPhone Safari needs for
// "Add to Home Screen" (full-screen app, icon, notch-safe layout).
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] || 'dist';
for (const f of readdirSync('web-assets')) copyFileSync(join('web-assets', f), join(dist, f));

const file = join(dist, 'index.html');
let html = readFileSync(file, 'utf8');
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Maango</title>');
const tags = [
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  '<meta name="apple-mobile-web-app-title" content="Maango" />',
  '<meta name="theme-color" content="#faf7f0" />',
  '<meta name="description" content="Borrow cameras, tools, trek gear and more from verified neighbours." />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<link rel="manifest" href="/manifest.webmanifest" />',
].join('\n    ');
if (!html.includes('apple-mobile-web-app-capable')) html = html.replace('</head>', `    ${tags}\n  </head>`);
writeFileSync(file, html);
console.log('web-postbuild: added home-screen tags to', file);

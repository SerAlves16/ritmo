import { readFileSync } from 'node:fs';

// Publica apenas os ficheiros que fazem parte da interface.
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/privacidade', ['privacy.html', 'text/html']],
  ['/eliminar-conta', ['delete-account.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/ritmora-light.png', ['ritmora-light.png', 'image/png']],
  ['/ritmora-dark.png', ['ritmora-dark.png', 'image/png']],
  ['/ritmora-icon.png', ['ritmora-icon.png', 'image/png']],
  ['/favicon.ico', ['ritmora-icon.png', 'image/png']],
  ['/ritmora-social.png', ['ritmora-social.png', 'image/png']],
  ['/robots.txt', ['robots.txt', 'text/plain']],
  ['/sitemap.xml', ['sitemap.xml', 'application/xml']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
]);

export function renderWeb(route, method, res) {
  if (method !== 'GET' || !files.has(route)) return false;
  const [file, type] = files.get(route);
  const content = readFileSync(new URL('../public/' + file, import.meta.url));
  const contentType = type === 'image/png' ? type : type + '; charset=utf-8';
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(content);
  return true;
}

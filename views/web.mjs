import { readFileSync } from 'node:fs';

// Publica apenas os ficheiros que fazem parte da interface.
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
]);

export function renderWeb(route, method, res) {
  if (method !== 'GET' || !files.has(route)) return false;
  const [file, type] = files.get(route);
  const content = readFileSync(new URL('../public/' + file, import.meta.url));
  res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
  res.end(content);
  return true;
}

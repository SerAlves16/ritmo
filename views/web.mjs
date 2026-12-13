import { readFileSync } from 'node:fs';

import english from '../public/language-catalog.js';

function localizeHtml(html, language) {
  if (language === 'pt') return html;
  // Traduz apenas texto e atributos de apresentação dos ficheiros estáticos.
  const translate = (value) => Object.hasOwn(english, value.trim())
    ? value.replace(value.trim(), () => english[value.trim()])
    : value;
  return html.replace(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g, (part) => {
    if (part.startsWith('<!--')) return part;
    if (!part.startsWith('<')) return translate(part);
    return part.replace(/\b(lang|aria-label|alt|content)="([^"]*)"/g, (_, name, value) =>
      `${name}="${name === 'lang' && value === 'pt-PT' ? 'en-GB' : translate(value)}"`);
  });
}

function languageFor(url, req, res) {
  const requested = url.searchParams.get('lang');
  if (requested === 'pt' || requested === 'en') {
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', 'ritmora_lang=' + requested + '; Path=/; Max-Age=31536000; SameSite=Lax' + (secure ? '; Secure' : ''));
    return requested;
  }
  return /(?:^|;\s*)ritmora_lang=en(?:;|$)/.test(req.headers.cookie || '') ? 'en' : 'pt';
}

// Publica apenas os ficheiros que fazem parte da interface.
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/privacidade', ['privacy.html', 'text/html']],
  ['/eliminar-conta', ['delete-account.html', 'text/html']],
  ['/language-catalog.js', ['language-catalog.js', 'text/javascript']],
  ['/language.js', ['language.js', 'text/javascript']],
  ['/app.js', ['app.js', 'text/javascript']],
  // A paleta e a distribuição dos papéis são as mesmas no Android e na web.
  ['/postits.js', ['../mobile/postits.js', 'text/javascript']],
  ['/google-return.js', ['google-return.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ['/ritmora-light.png', ['ritmora-light.png', 'image/png']],
  ['/ritmora-dark.png', ['ritmora-dark.png', 'image/png']],
  ['/ritmora-icon.png', ['ritmora-icon.png', 'image/png']],
  ['/favicon.ico', ['ritmora-icon.png', 'image/png']],
  ['/ritmora-social.png', ['ritmora-social.png', 'image/png']],
  ['/.well-known/assetlinks.json', ['.well-known/assetlinks.json', 'application/json']],
  ['/robots.txt', ['robots.txt', 'text/plain']],
  ['/sitemap.xml', ['sitemap.xml', 'application/xml']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
]);

export function renderWeb(url, req, res) {
  const { pathname: route } = url;
  const { method } = req;
  if (method !== 'GET' || !files.has(route)) return false;
  const [file, type] = files.get(route);
  let content = readFileSync(new URL('../public/' + file, import.meta.url));
  if (type === 'text/html') {
    const language = languageFor(url, req, res);
    const target = language === 'en' ? 'pt' : 'en';
    const name = target === 'en' ? 'English' : 'Português';
    const query = route === '/' && url.searchParams.get('eliminar-conta') === '1' ? '&amp;eliminar-conta=1' : '';
    content = localizeHtml(content.toString(), language).replace(
      '<!-- language-switch -->',
      `<a class="language-switch" href="${route}?lang=${target}${query}" lang="${target}" aria-label="${name}" title="${name}">${target.toUpperCase()}</a>`,
    );
    if (language === 'en' && route === '/') {
      content = content.replace('href="/manifest.webmanifest"', 'href="/manifest.webmanifest?lang=en"');
      content = content.replace(/(rel="canonical" href|property="og:url" content)="https:\/\/gestao-ritmora\.vercel\.app\/"/g,
        '$1="https://gestao-ritmora.vercel.app/?lang=en"');
    }
    res.setHeader('Content-Language', language === 'en' ? 'en-GB' : 'pt-PT');
    res.setHeader('Cache-Control', 'private, no-store');
  } else if (route === '/manifest.webmanifest' && url.searchParams.get('lang') === 'en') {
    const manifest = JSON.parse(content);
    content = JSON.stringify({ ...manifest, lang: 'en-GB', name: english[manifest.name],
      description: english[manifest.description] });
  }
  const contentType = type === 'image/png' ? type : type + '; charset=utf-8';
  res.writeHead(200, { 'Content-Type': contentType });
  res.end(content);
  return true;
}

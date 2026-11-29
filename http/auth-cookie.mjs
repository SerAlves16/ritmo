export const secureCookie = process.env.VERCEL === '1' || process.env.RITMO_SECURE === '1';
export const sessionCookieName = secureCookie ? '__Host-ritmora' : 'ritmora';

export function cookieValue(req, name) {
  return req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='))?.slice(name.length + 1);
}

export function authCookie(name, value, age) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secureCookie ? '; Secure' : ''}`;
}

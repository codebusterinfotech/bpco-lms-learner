// proxy.conf.live.js — dev-server proxy for the live-proxy verification mode.
// Forwards /api/v1 to the demo backend and authenticates with a real session.
//
// SECURITY: the session is NEVER committed. Supply it at runtime:
//   ELEVITY_SESSION="<full Cookie header>" npm run start:live
//
// Auth handling: a server-side COOKIE JAR (seeded from ELEVITY_SESSION) is
// injected on every proxied request and updated from every `Set-Cookie` the
// backend returns. This is necessary because (a) the backend rotates the auth
// cookie on `/auth/refresh`, and (b) the backend's cookies are `Secure`, so a
// browser on plain-HTTP localhost would never store them — the jar keeps the
// session alive entirely server-side across token refreshes.
//
// Used with `--configuration live` (environment.live.ts turns the mock OFF).
const seed = process.env.ELEVITY_SESSION || '';
if (!seed) {
  // eslint-disable-next-line no-console
  console.warn('\n[live-proxy] ELEVITY_SESSION is not set — live API calls will be unauthenticated (expect 401).\n');
}

/** name -> value cookie jar, seeded from the env Cookie header. */
const jar = {};
for (const part of seed.split(';')) {
  const i = part.indexOf('=');
  if (i > 0) jar[part.slice(0, i).trim()] = part.slice(i + 1).trim();
}
const jarHeader = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');

module.exports = {
  '/api/v1': {
    target: 'https://demo.dev.elevityhub.com',
    changeOrigin: true,
    secure: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        const h = jarHeader();
        if (h) proxyReq.setHeader('cookie', h);
        // The API refuses changes from a page on another address (SEC51); here the
        // page is localhost and this proxy speaks for it, so it sends none.
        proxyReq.removeHeader('origin');
      });
      proxy.on('proxyRes', (proxyRes) => {
        const setCookies = proxyRes.headers['set-cookie'];
        if (Array.isArray(setCookies)) {
          for (const sc of setCookies) {
            const first = String(sc).split(';')[0];
            const i = first.indexOf('=');
            if (i > 0) {
              const name = first.slice(0, i).trim();
              const value = first.slice(i + 1).trim();
              if (value && value !== 'deleted') jar[name] = value;
            }
          }
        }
      });
    },
  },
};

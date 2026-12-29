import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const review = dirname(fileURLToPath(import.meta.url));
const client = resolve(review, '../../client');
const require = createRequire(join(client, 'package.json'));
const { createServer } = await import(pathToFileURL(join(dirname(require.resolve('vite/package.json')), 'dist/node/index.js')));
const contentTypes = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function localReview() {
  return {
    name: 'local-editorial-review',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url, 'http://127.0.0.1').pathname;
        if (path.startsWith('/api/')) {
          response.writeHead(path === '/api/auth/me' ? 401 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
          response.end('{"success":false,"error":{"message":"App APIs are disabled in the local design review."}}');
          return;
        }
        if (path === '/review') {
          response.writeHead(302, { location: '/review/' });
          response.end();
          return;
        }
        if (!path.startsWith('/review/')) return next();
        try {
          const name = decodeURIComponent(path.slice('/review/'.length)) || 'index.html';
          const file = resolve(review, name);
          const mediaType = contentTypes[extname(file)];
          if (file.startsWith(`${review}${sep}`) && mediaType && (await stat(file)).isFile()) {
            response.writeHead(200, { 'content-type': mediaType, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
            createReadStream(file).pipe(response);
            return;
          }
        } catch {
          // Absent review assets are ordinary 404s.
        }
        response.writeHead(404).end();
      });
    },
  };
}

function grey(red, green, blue) {
  return Math.round(red * .28 + green * .52 + blue * .20);
}

function isBrand(red, green, blue) {
  // Violet, indigo and their tinted neutrals. Leave warm imagery and status hues intact.
  return blue >= red && blue > green || red > blue && blue > green && (red - blue) < (blue - green) * .40;
}

function neutralize(source) {
  return source.replace(/#(?:[a-f0-9]{8}|[a-f0-9]{6}|[a-f0-9]{4}|[a-f0-9]{3})(?![\w-])/gi, (color) => {
    const digits = color.slice(1);
    const hex = digits.length < 5 ? Array.from(digits, (part) => part + part).join('') : digits;
    const [red, green, blue] = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
    if (!isBrand(red, green, blue)) return color;
    const gray = grey(red, green, blue).toString(16).padStart(2, '0');
    return `#${gray.repeat(3)}${hex.slice(6)}`;
  }).replace(/(rgba?)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(\s*,\s*[.\d]+)?\s*\)/gi,
    (color, type, r, g, b, alpha = '') => {
      const [red, green, blue] = [r, g, b].map(Number);
      if (!isBrand(red, green, blue)) return color;
      const value = grey(red, green, blue);
      return `${type}(${value}, ${value}, ${value}${alpha})`;
    });
}

function whiteHomepage() {
  return {
    name: 'white-home-review',
    enforce: 'pre',
    configureServer(server) {
      const previews = new Map([['/login', 'auth'], ['/register', 'register'], ['/dashboard', 'studio']]);
      server.middlewares.use((request, response, next) => {
        const screen = previews.get(new URL(request.url, 'http://127.0.0.1').pathname);
        if (!screen) return next();
        response.writeHead(302, { location: `/review/#${screen}` }).end();
      });
    },
    transform(source, id) {
      const filename = basename(id.split('?')[0]);
      if (!id.replaceAll('\\', '/').includes('/components/landing/')) return;
      if (filename === 'LandingFooter.jsx') {
        // Keep the original still, SVG, links and wordmark. No video or playback observer.
        source = source
          .replace(/import loop from .*?;\r?\n/, '')
          .replace(/const motion = useRef\(null\);[\s\S]*?\}, \[\]\);/, '')
          .replace(/<video ref=\{motion\}[\s\S]*?\/>/, '');
      }
      if (['ProductHero.jsx', 'Closing.jsx', 'LandingFooter.jsx'].includes(filename)) {
        // Keep the original URLs; allow the isolated server to route account links.
        return source.replace(/to=\{(createPath|accountPath)\}/g, 'to={$1} reloadDocument target="_top"');
      }
      if (filename.endsWith('.css')) return neutralize(source);
      if (filename === 'deckRibbonRenderer.js') {
        // Keep the texture (the presentation) in color; only change the lit rim.
        return source.replace('vec3(.85, .65, 1.)', 'vec3(.82)');
      }
    },
    transformIndexHtml() {
      return [{ tag: 'link', attrs: { rel: 'stylesheet', href: '/review/home-palette.css' }, injectTo: 'head' }];
    },
  };
}

const instances = [];
try {
  for (const [port, plugins] of [[5191, [localReview(), whiteHomepage()]], [5192, [localReview()]]]) {
    const server = await createServer({
      root: client,
      plugins,
      cacheDir: resolve(process.env.LOCALAPPDATA || process.env.TMPDIR || review, 'Temp/opencode', `editorial-vite-${port}`),
      server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
      logLevel: 'error',
    });
    instances.push(server);
    await server.listen();
  }
  console.log('SlideForge design review: http://127.0.0.1:5191/review/');
} catch (error) {
  await Promise.all(instances.map((server) => server.close()));
  throw error;
}

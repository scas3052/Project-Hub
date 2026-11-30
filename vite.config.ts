import type { IncomingMessage } from 'node:http';
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Lets `npm run dev` answer /api calls with the same code Vercel runs (api/index.ts),
 * so the app works locally without the Vercel CLI. On Vercel this plugin is not used.
 */
function localApi(): Plugin {
  return {
    name: 'project-hub-local-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        if (!(url === '/api' || url.startsWith('/api?') || url.startsWith('/api/'))) return next();
        try {
          const mod = (await server.ssrLoadModule('/api/index.ts')) as {
            default: { fetch(request: Request): Promise<Response> };
          };
          const method = req.method ?? 'GET';
          const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(', '));
          }
          const request = new Request(new URL(url, `http://${req.headers.host ?? 'localhost'}`), {
            method,
            headers,
            body,
          });
          const response = await mod.default.fetch(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          if (error instanceof Error) server.ssrFixStacktrace(error);
          next(error);
        }
      });
    },
  };
}

function readBody(req: IncomingMessage): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const all = Buffer.concat(chunks);
      resolve(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer);
    });
    req.on('error', reject);
  });
}

export default defineConfig(({ mode }) => {
  if (mode === 'development') {
    // Make .env / .env.local values (EDIT_KEY, BLOB_READ_WRITE_TOKEN...) visible to the local API.
    const env = loadEnv(mode, process.cwd(), '');
    for (const [key, value] of Object.entries(env)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
  return {
    plugins: [react(), localApi()],
  };
});

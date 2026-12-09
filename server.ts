import 'dotenv/config';
import http from 'node:http';
import type { ViteDevServer } from 'vite';
import {
  attachStaticProductionServing,
  createAtenntoApp,
} from './server/index.js';

function getCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const isProduction = process.env.NODE_ENV === 'production';
const cliPort = Number(getCliArg('--port'));
const envPort = Number(process.env.PORT);
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : Number.isFinite(envPort) && envPort > 0 && (isProduction || envPort !== 8080)
      ? envPort
      : 3000;
const HOST = getCliArg('--host') || '0.0.0.0';

async function startDevServer() {
  const { app, db } = createAtenntoApp();
  const httpServer = http.createServer(app);
  let viteServer: ViteDevServer | null = null;

  if (!isProduction) {
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          proxy: undefined,
          watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
        },
        plugins: [
          {
            name: 'atennto-disable-hmr-websocket',
            enforce: 'post',
            transform(code, id) {
              if (id.includes('vite/dist/client/client.mjs')) {
                return code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR WebSocket disabled */',
                  )
                  .replace(
                    'this.transport.send(payload).catch((err) => {\n\t\t\tthis.logger.error(err);\n\t\t});',
                    '/* HMR send disabled */',
                  );
              }
              return null;
            },
          },
        ],
        appType: 'spa',
      });
      viteServer = vite;
      return vite;
    })();

    viteReady.catch((err) => {
      console.error('Fatal Vite middleware startup error:', err);
      process.exit(1);
    });

    app.use((req, res, next) => {
      if (viteServer) {
        viteServer.middlewares(req, res, next);
        return;
      }
      viteReady
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });
  } else {
    attachStaticProductionServing(app);
  }

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close(() => {
      Promise.resolve(viteServer?.close())
        .catch(() => {})
        .finally(() => {
          try {
            db.pragma('wal_checkpoint(TRUNCATE)');
          } catch {
            // ignore checkpoint error on exit
          }
          try {
            db.close();
          } catch {
            // ignore close error on exit
          }
          process.exit(0);
        });
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  httpServer.listen(PORT, HOST, () => {
    console.log(`ATENNTO server running on http://${HOST}:${PORT}`);
  });
}

startDevServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

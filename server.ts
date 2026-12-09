import 'dotenv/config';
import http from 'node:http';
import {
  attachStaticProductionServing,
  createAtenntoApp,
} from './server/index.js';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startDevServer() {
  const { app } = createAtenntoApp();
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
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
    app.use(vite.middlewares);
  } else {
    attachStaticProductionServing(app);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ATENNTO server running on http://0.0.0.0:${PORT}`);
  });
}

startDevServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

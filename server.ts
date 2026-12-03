import 'dotenv/config';
import {
  attachStaticProductionServing,
  createAtenntoApp,
} from './server/index.js';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startDevServer() {
  const { app } = createAtenntoApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    attachStaticProductionServing(app);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ATENNTO server running on http://0.0.0.0:${PORT}`);
  });
}

startDevServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

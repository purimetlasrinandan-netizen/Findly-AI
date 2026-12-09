import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { uploadsDir } from './db.js';
import apiRouter from './routes/api.js';

export function createApp() {
  const app = express();

  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*'
  }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(uploadsDir));
  app.use('/api', apiRouter);

  return app;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Findly AI backend listening on http://localhost:${port}`);
  });
}

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import './db.js';
import apiRouter from './routes/api.js';
import adminRouter from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api', apiRouter);
app.use('/admin/api', adminRouter);

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.get('/media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(config.uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件不存在' });
  }
  res.sendFile(filePath);
});

app.use('/admin', express.static(path.join(config.root, 'public/admin')));
app.use('/cases', express.static(path.join(projectRoot, 'miniprogram/assets/cases')));
app.use(express.static(path.join(projectRoot, 'h5')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || '服务器错误' });
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Pet oil painting server listening on ${config.publicUrl}`);
});

import fs from 'node:fs/promises';
import path from 'node:path';
import { config, STYLES } from '../config.js';
import { applyOilPaint } from './paint.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadToFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`下载生成图失败 (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
}

async function generateWithDashScope({ imagePath, style, outputPath }) {
  const styleMeta = STYLES.find((item) => item.id === style) || STYLES[0];
  const bytes = await fs.readFile(imagePath);
  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const dataUrl = `data:${mime};base64,${bytes.toString('base64')}`;

  const createRes = await fetch(
    `${config.dashscopeBaseUrl}/api/v1/services/aigc/image2image/image-synthesis`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.dashscopeApiKey}`,
        'Content-Type': 'application/json',
        'X-DashScope-Async': 'enable',
      },
      body: JSON.stringify({
        model: 'wanx2.1-imageedit',
        input: {
          function: 'description_edit',
          prompt: styleMeta.prompt,
          base_image_url: dataUrl,
        },
        parameters: { n: 1, strength: 0.72 },
      }),
    },
  );
  const created = await createRes.json();
  const taskId = created?.output?.task_id;
  if (!taskId) {
    throw new Error(created?.message || '通义万相任务创建失败');
  }

  for (let i = 0; i < 40; i += 1) {
    await sleep(2000);
    const pollRes = await fetch(`${config.dashscopeBaseUrl}/api/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${config.dashscopeApiKey}` },
    });
    const polled = await pollRes.json();
    const status = polled?.output?.task_status;
    if (status === 'SUCCEEDED') {
      const url = polled?.output?.results?.find((item) => item.url)?.url;
      if (!url) throw new Error('通义万相未返回图片');
      await downloadToFile(url, outputPath);
      return { provider: 'dashscope-wanx' };
    }
    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      throw new Error(polled?.output?.message || `通义万相任务失败: ${status}`);
    }
  }
  throw new Error('通义万相生成超时');
}

async function generateLocally({ imagePath, style, outputPath }) {
  await sleep(1800);
  const painted = await applyOilPaint(imagePath, style);
  await fs.writeFile(outputPath, painted);
  return { provider: 'local-oil-paint' };
}

export async function generatePortrait({ imagePath, style, outputPath }) {
  if (config.dashscopeApiKey) {
    try {
      return await generateWithDashScope({ imagePath, style, outputPath });
    } catch (error) {
      console.error('DashScope failed, falling back to local painter:', error.message);
    }
  }
  return generateLocally({ imagePath, style, outputPath });
}

export function aiMode() {
  return config.dashscopeApiKey ? 'dashscope-wanx' : 'local-oil-paint';
}

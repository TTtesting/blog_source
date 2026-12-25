import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = process.env.BASE_URL || 'http://127.0.0.1:3780';

async function json(pathname, options = {}) {
  const res = await fetch(`${base}${pathname}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${pathname} ${res.status} ${data.error || ''}`);
  }
  return data;
}

async function main() {
  const health = await json('/api/health');
  if (!health.ok) throw new Error('health failed');

  const session = await json('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: '测试用户' }),
  });
  const auth = { Authorization: `Bearer ${session.token}` };

  const sample = path.join(__dirname, '../../miniprogram/assets/cases/corgi-before.jpg');
  const bytes = await fs.readFile(sample);
  const form = new FormData();
  form.append('photos', new Blob([bytes], { type: 'image/jpeg' }), 'corgi.jpg');
  const uploaded = await json('/api/upload', { method: 'POST', headers: auth, body: form });
  const uploadId = uploaded.uploads[0].id;

  const created = await json('/api/generations', {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadId, styleId: 'classical' }),
  });

  let generation;
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
    generation = await json(`/api/generations/${created.id}`, { headers: auth });
    if (generation.status === 'succeeded' || generation.status === 'failed') break;
  }
  if (generation.status !== 'succeeded') {
    throw new Error(`generation failed: ${generation.error || generation.status}`);
  }

  const orderRes = await json('/api/orders', {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      generationId: created.id,
      sizeId: '30x40',
      frameId: 'black',
      remark: '豆豆',
      address: { name: '张三', phone: '13800000000', region: '上海市徐汇区', detail: '衡山路 1 号' },
    }),
  });

  await json(`/api/orders/${orderRes.order.id}/pay`, { method: 'POST', headers: auth });
  const paid = await json(`/api/orders/${orderRes.order.id}/mock-pay`, { method: 'POST', headers: auth });
  if (paid.order.status !== 'making') throw new Error('pay failed');

  const adminHeaders = { 'X-Admin-Token': process.env.ADMIN_TOKEN || 'dev-admin', 'Content-Type': 'application/json' };
  await json(`/admin/api/orders/${orderRes.order.id}/ship`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ trackingNo: 'SF1234567890' }),
  });

  const detail = await json(`/api/orders/${orderRes.order.id}`, { headers: auth });
  if (detail.order.status !== 'shipped' || detail.order.trackingNo !== 'SF1234567890') {
    throw new Error('ship flow failed');
  }
  console.log('SMOKE_OK', { orderId: detail.order.id, preview: generation.resultUrl });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

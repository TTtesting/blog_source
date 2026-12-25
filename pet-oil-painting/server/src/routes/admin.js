import { Router } from 'express';
import { db, nowIso } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { SIZES, FRAMES, formatYuan, config } from '../config.js';

const router = Router();
router.use(requireAdmin);

function serialize(order) {
  const size = SIZES.find((item) => item.id === order.size_id);
  const frame = FRAMES.find((item) => item.id === order.frame_id);
  return {
    id: order.id,
    status: order.status,
    sizeName: size?.name,
    frameName: frame?.name,
    priceYuan: formatYuan(order.price_fen),
    address: JSON.parse(order.address_json),
    remark: order.remark,
    trackingNo: order.tracking_no,
    previewUrl: `${config.publicUrl}/media/${order.result_filename}`,
    createdAt: order.created_at,
    paidAt: order.paid_at,
    shippedAt: order.shipped_at,
  };
}

router.get('/orders', (req, res) => {
  const status = String(req.query.status || '');
  const rows = status
    ? db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC').all(status)
    : db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  res.json({ orders: rows.map(serialize) });
});

router.get('/orders/export', (_req, res) => {
  const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const header = ['订单号', '状态', '尺寸', '装框', '金额', '收件人', '电话', '地址', '备注', '物流单号', '创建时间'];
  const lines = [header.join(',')];
  for (const order of rows) {
    const item = serialize(order);
    const addr = item.address;
    const cols = [
      item.id,
      item.status,
      item.sizeName,
      item.frameName,
      item.priceYuan,
      addr.name,
      addr.phone,
      `${addr.region}${addr.detail}`,
      item.remark || '',
      item.trackingNo || '',
      item.createdAt,
    ].map((value) => `"${String(value).replaceAll('"', '""')}"`);
    lines.push(cols.join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  res.send(`\uFEFF${lines.join('\n')}`);
});

router.post('/orders/:id/ship', (req, res) => {
  const trackingNo = String(req.body?.trackingNo || '').trim();
  if (!trackingNo) return res.status(400).json({ error: '请填写物流单号' });
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (!['making', 'shipped'].includes(order.status)) {
    return res.status(400).json({ error: '仅制作中或已发货订单可填写物流' });
  }
  db.prepare(`UPDATE orders SET status = 'shipped', tracking_no = ?, shipped_at = ? WHERE id = ?`).run(
    trackingNo,
    nowIso(),
    order.id,
  );
  res.json({ order: serialize(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id)) });
});

router.post('/orders/:id/complete', (req, res) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (order.status !== 'shipped') {
    return res.status(400).json({ error: '仅已发货订单可标记完成' });
  }
  db.prepare(`UPDATE orders SET status = 'completed', completed_at = ? WHERE id = ?`).run(nowIso(), order.id);
  res.json({ ok: true });
});

export default router;

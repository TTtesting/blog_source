import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { v4 as uuid } from 'uuid';
import { config, STYLES, SIZES, FRAMES, priceOf, formatYuan } from '../config.js';
import { db, nowIso } from '../db.js';
import { requireUser } from '../middleware/auth.js';
import { generatePortrait, aiMode } from '../services/ai.js';
import {
  payMode,
  createMockPayParams,
  createWechatPayParams,
  verifyWechatNotify,
} from '../services/pay.js';

const router = Router();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, config.uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safe = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `${uuid()}${safe}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      cb(new Error('仅支持 JPG / PNG / WEBP 图片'));
      return;
    }
    cb(null, true);
  },
});

function mediaUrl(filename) {
  return `${config.publicUrl}/media/${filename}`;
}

function todayPrefix() {
  return new Date().toISOString().slice(0, 10);
}

function remainingGenerations(userId) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM generations
       WHERE user_id = ? AND created_at LIKE ? AND status != 'failed'`,
    )
    .get(userId, `${todayPrefix()}%`);
  return Math.max(0, config.freeGenerationsPerDay - row.n);
}

function serializeOrder(order) {
  const size = SIZES.find((item) => item.id === order.size_id);
  const frame = FRAMES.find((item) => item.id === order.frame_id);
  return {
    id: order.id,
    status: order.status,
    sizeId: order.size_id,
    sizeName: size?.name,
    frameId: order.frame_id,
    frameName: frame?.name,
    priceFen: order.price_fen,
    priceYuan: formatYuan(order.price_fen),
    address: JSON.parse(order.address_json),
    remark: order.remark,
    trackingNo: order.tracking_no,
    previewUrl: mediaUrl(order.result_filename),
    createdAt: order.created_at,
    paidAt: order.paid_at,
    shippedAt: order.shipped_at,
    completedAt: order.completed_at,
    cancelledAt: order.cancelled_at,
  };
}

router.get('/health', (_req, res) => {
  res.json({ ok: true, aiMode: aiMode(), payMode: payMode() });
});

router.get('/catalog', (_req, res) => {
  res.json({
    styles: STYLES.map(({ prompt, ...rest }) => rest),
    sizes: SIZES.map((item) => ({
      id: item.id,
      name: item.name,
      canvasPriceYuan: formatYuan(item.canvasPrice),
      framedPriceYuan: formatYuan(item.framedPrice),
    })),
    frames: FRAMES,
    freeGenerationsPerDay: config.freeGenerationsPerDay,
    aiMode: aiMode(),
    payMode: payMode(),
  });
});

router.post('/auth/session', (req, res) => {
  const nickname = String(req.body?.nickname || '油画藏家').slice(0, 32);
  const avatar = String(req.body?.avatar || '');
  const id = uuid();
  const token = uuid();
  db.prepare(
    `INSERT INTO users (id, openid, token, nickname, avatar, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, `guest_${id}`, token, nickname, avatar, nowIso());
  res.json({ token, user: { id, nickname, avatar } });
});

router.post('/auth/wechat', async (req, res) => {
  const code = String(req.body?.code || '');
  const nickname = String(req.body?.nickname || '微信用户').slice(0, 32);
  const avatar = String(req.body?.avatar || '');
  let openid = `wx_${code || uuid()}`;

  if (config.wechat.appId && config.wechat.appSecret && code) {
    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', config.wechat.appId);
    url.searchParams.set('secret', config.wechat.appSecret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');
    const wxRes = await fetch(url);
    const wxData = await wxRes.json();
    if (!wxData.openid) {
      return res.status(400).json({ error: wxData.errmsg || '微信登录失败' });
    }
    openid = wxData.openid;
  }

  let user = db.prepare('SELECT * FROM users WHERE openid = ?').get(openid);
  if (!user) {
    const id = uuid();
    const token = uuid();
    db.prepare(
      `INSERT INTO users (id, openid, token, nickname, avatar, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, openid, token, nickname, avatar, nowIso());
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  } else if (nickname || avatar) {
    db.prepare('UPDATE users SET nickname = COALESCE(?, nickname), avatar = COALESCE(?, avatar) WHERE id = ?').run(
      nickname || null,
      avatar || null,
      user.id,
    );
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  }

  res.json({
    token: user.token,
    user: { id: user.id, nickname: user.nickname, avatar: user.avatar },
  });
});

router.get('/me', requireUser, (req, res) => {
  res.json({
    user: { id: req.user.id, nickname: req.user.nickname, avatar: req.user.avatar },
    remainingGenerations: remainingGenerations(req.user.id),
  });
});

router.post('/upload', requireUser, (req, res) => {
  upload.array('photos', 3)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || '上传失败' });
    }
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ error: '请至少上传 1 张宠物照片' });
    }
    const saved = files.map((file) => {
      const id = uuid();
      db.prepare(
        `INSERT INTO uploads (id, user_id, filename, mime, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(id, req.user.id, file.filename, file.mimetype, nowIso());
      return { id, url: mediaUrl(file.filename) };
    });
    res.json({ uploads: saved });
  });
});

router.delete('/uploads/:id', requireUser, (req, res) => {
  const row = db
    .prepare('SELECT * FROM uploads WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: '照片不存在' });
  db.prepare('UPDATE uploads SET deleted_at = ? WHERE id = ?').run(nowIso(), row.id);
  const filePath = path.join(config.uploadDir, row.filename);
  fs.promises.unlink(filePath).catch(() => {});
  res.json({ ok: true });
});

async function runGeneration(generationId) {
  const generation = db.prepare('SELECT * FROM generations WHERE id = ?').get(generationId);
  if (!generation) return;
  const uploadRow = db.prepare('SELECT * FROM uploads WHERE id = ?').get(generation.upload_id);
  const imagePath = path.join(config.uploadDir, uploadRow.filename);
  const resultFilename = `${generation.id}.jpg`;
  const outputPath = path.join(config.uploadDir, resultFilename);
  try {
    const result = await generatePortrait({
      imagePath,
      style: generation.style_id,
      outputPath,
    });
    db.prepare(
      `UPDATE generations
       SET status = 'succeeded', provider = ?, result_filename = ?, finished_at = ?
       WHERE id = ?`,
    ).run(result.provider, resultFilename, nowIso(), generationId);
  } catch (error) {
    db.prepare(
      `UPDATE generations SET status = 'failed', error = ?, finished_at = ? WHERE id = ?`,
    ).run(error.message || '生成失败', nowIso(), generationId);
  }
}

router.post('/generations', requireUser, (req, res) => {
  const uploadId = String(req.body?.uploadId || '');
  const styleId = String(req.body?.styleId || '');
  if (!STYLES.some((item) => item.id === styleId)) {
    return res.status(400).json({ error: '请选择有效风格' });
  }
  const uploadRow = db
    .prepare('SELECT * FROM uploads WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
    .get(uploadId, req.user.id);
  if (!uploadRow) return res.status(404).json({ error: '请先上传宠物照片' });
  if (remainingGenerations(req.user.id) <= 0) {
    return res.status(429).json({ error: `今日免费生成次数已用完（${config.freeGenerationsPerDay} 次）` });
  }

  const id = uuid();
  db.prepare(
    `INSERT INTO generations (id, user_id, upload_id, style_id, status, created_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`,
  ).run(id, req.user.id, uploadId, styleId, nowIso());

  setImmediate(() => {
    db.prepare(`UPDATE generations SET status = 'running' WHERE id = ?`).run(id);
    runGeneration(id);
  });

  res.json({
    id,
    status: 'pending',
    estimatedSeconds: aiMode() === 'dashscope-wanx' ? 45 : 8,
    remainingGenerations: remainingGenerations(req.user.id),
  });
});

router.get('/generations/:id', requireUser, (req, res) => {
  const row = db
    .prepare('SELECT * FROM generations WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: '生成任务不存在' });
  res.json({
    id: row.id,
    status: row.status,
    styleId: row.style_id,
    provider: row.provider,
    error: row.error,
    resultUrl: row.result_filename ? mediaUrl(row.result_filename) : null,
    remainingGenerations: remainingGenerations(req.user.id),
  });
});

router.get('/addresses', requireUser, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user.id);
  res.json({ addresses: rows });
});

router.post('/addresses', requireUser, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const region = String(req.body?.region || '').trim();
  const detail = String(req.body?.detail || '').trim();
  if (!name || !phone || !region || !detail) {
    return res.status(400).json({ error: '请完整填写收货地址' });
  }
  const id = uuid();
  const count = db.prepare('SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?').get(req.user.id).n;
  db.prepare(
    `INSERT INTO addresses (id, user_id, name, phone, region, detail, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, req.user.id, name, phone, region, detail, count === 0 ? 1 : 0, nowIso());
  res.json({ id });
});

router.post('/orders', requireUser, (req, res) => {
  const generationId = String(req.body?.generationId || '');
  const sizeId = String(req.body?.sizeId || '');
  const frameId = String(req.body?.frameId || '');
  const remark = String(req.body?.remark || '').slice(0, 80);
  const address = req.body?.address || {};
  const price = priceOf(sizeId, frameId);
  if (price == null) return res.status(400).json({ error: '请选择尺寸和装框' });
  if (!address.name || !address.phone || !address.region || !address.detail) {
    return res.status(400).json({ error: '请填写收货地址' });
  }
  const generation = db
    .prepare(`SELECT * FROM generations WHERE id = ? AND user_id = ? AND status = 'succeeded'`)
    .get(generationId, req.user.id);
  if (!generation) return res.status(400).json({ error: '请先完成油画生成' });

  const id = `PO${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;
  db.prepare(
    `INSERT INTO orders (
      id, user_id, generation_id, result_filename, size_id, frame_id, price_fen,
      address_json, remark, status, pay_mode, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_pay', ?, ?)`,
  ).run(
    id,
    req.user.id,
    generationId,
    generation.result_filename,
    sizeId,
    frameId,
    price,
    JSON.stringify({
      name: String(address.name).slice(0, 20),
      phone: String(address.phone).slice(0, 20),
      region: String(address.region).slice(0, 60),
      detail: String(address.detail).slice(0, 80),
    }),
    remark,
    payMode(),
    nowIso(),
  );
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  res.json({ order: serializeOrder(order) });
});

router.get('/orders', requireUser, (req, res) => {
  const status = String(req.query.status || '');
  const rows = status
    ? db
        .prepare('SELECT * FROM orders WHERE user_id = ? AND status = ? ORDER BY created_at DESC')
        .all(req.user.id, status)
    : db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ orders: rows.map(serializeOrder) });
});

router.get('/orders/:id', requireUser, (req, res) => {
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  res.json({ order: serializeOrder(order) });
});

router.post('/orders/:id/pay', requireUser, (req, res) => {
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (order.status !== 'pending_pay') {
    return res.status(400).json({ error: '当前订单不可支付' });
  }
  if (payMode() === 'mock') {
    return res.json({ pay: createMockPayParams(order) });
  }
  res.json({ pay: createWechatPayParams(order, req.user.openid) });
});

router.post('/orders/:id/mock-pay', requireUser, (req, res) => {
  if (payMode() !== 'mock') {
    return res.status(400).json({ error: '当前环境已接入微信支付' });
  }
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (order.status !== 'pending_pay') {
    return res.status(400).json({ error: '当前订单不可支付' });
  }
  db.prepare(`UPDATE orders SET status = 'making', paid_at = ? WHERE id = ?`).run(nowIso(), order.id);
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json({ order: serializeOrder(updated) });
});

router.post('/orders/:id/cancel', requireUser, (req, res) => {
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!order) return res.status(404).json({ error: '订单不存在' });
  if (order.status !== 'pending_pay') {
    return res.status(400).json({ error: '仅未支付订单可取消' });
  }
  db.prepare(`UPDATE orders SET status = 'cancelled', cancelled_at = ? WHERE id = ?`).run(nowIso(), order.id);
  res.json({ ok: true });
});

router.post('/pay/notify', (req, res) => {
  if (!verifyWechatNotify(req.headers, req.body)) {
    return res.status(400).json({ code: 'FAIL', message: '验签失败' });
  }
  const orderId = req.body?.out_trade_no || req.body?.orderId;
  if (orderId) {
    db.prepare(
      `UPDATE orders SET status = 'making', paid_at = ? WHERE id = ? AND status = 'pending_pay'`,
    ).run(nowIso(), orderId);
  }
  res.json({ code: 'SUCCESS', message: '成功' });
});

export default router;

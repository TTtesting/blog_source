import { db } from '../db.js';
import { config } from '../config.js';

export function requireUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.headers['x-session-token'];
  if (!token) {
    return res.status(401).json({ error: '请先登录' });
  }
  const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
  if (!user) {
    return res.status(401).json({ error: '登录已失效，请重新进入' });
  }
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;
  if (!token || token !== config.adminToken) {
    return res.status(401).json({ error: '管理员凭证无效' });
  }
  next();
}

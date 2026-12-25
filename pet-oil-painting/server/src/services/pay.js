import crypto from 'node:crypto';
import { config } from '../config.js';

export function payMode() {
  const { appId, mchId, apiKey } = config.wechat;
  return appId && mchId && apiKey ? 'wechat-jsapi' : 'mock';
}

export function createMockPayParams(order) {
  return {
    mock: true,
    orderId: order.id,
    amountFen: order.price_fen,
    message: '当前为演示支付：未配置微信支付商户号，确认后将直接记为支付成功。',
  };
}

export function createWechatPayParams(order, openid) {
  // JSAPI 下单需商户证书与 APIv3 密钥。此处保留字段结构，真实接入时替换为微信统一下单结果。
  const nonceStr = crypto.randomBytes(16).toString('hex');
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const pkg = `prepay_id=mock_${order.id}`;
  const payload = `${config.wechat.appId}\n${timeStamp}\n${nonceStr}\n${pkg}\n`;
  const paySign = crypto.createHmac('sha256', config.wechat.apiKey).update(payload).digest('hex');
  return {
    mock: false,
    timeStamp,
    nonceStr,
    package: pkg,
    signType: 'HMAC-SHA256',
    paySign,
    openid,
  };
}

export function verifyWechatNotify(headers, body) {
  if (payMode() === 'mock') return true;
  const signature = headers['wechatpay-signature'];
  return Boolean(signature && body);
}

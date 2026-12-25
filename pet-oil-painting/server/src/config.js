import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT || 3780),
  root,
  dataDir: path.join(root, 'data'),
  uploadDir: path.join(root, 'uploads'),
  dbPath: path.join(root, 'data', 'app.db'),
  publicUrl: process.env.PUBLIC_URL || `http://127.0.0.1:${process.env.PORT || 3780}`,
  adminToken: process.env.ADMIN_TOKEN || 'dev-admin',
  freeGenerationsPerDay: Number(process.env.FREE_GENERATIONS_PER_DAY || 3),
  dashscopeApiKey: process.env.DASHSCOPE_API_KEY || '',
  dashscopeBaseUrl:
    process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com',
  wechat: {
    appId: process.env.WECHAT_APPID || '',
    appSecret: process.env.WECHAT_APP_SECRET || '',
    mchId: process.env.WECHAT_MCH_ID || '',
    apiKey: process.env.WECHAT_PAY_API_KEY || '',
    notifyUrl: process.env.WECHAT_PAY_NOTIFY_URL || '',
  },
};

export const STYLES = [
  {
    id: 'classical',
    name: '古典油画',
    subtitle: '伦勃朗光 · 深色背景',
    prompt:
      '将这张宠物照片改绘为古典油画肖像，伦勃朗光，深色背景，厚重油画笔触，保留宠物五官与神态，博物馆级古典肖像质感。',
  },
  {
    id: 'renaissance',
    name: '文艺复兴皇室',
    subtitle: '披风与贵族气质',
    prompt:
      '将这张宠物照片改绘为文艺复兴皇室油画肖像，宠物佩戴华丽披风与贵族服饰，暖金色调，古典宫廷背景，保留宠物品种与面部特征。',
  },
  {
    id: 'simple',
    name: '简约肖像',
    subtitle: '纯头像 · 强油画质感',
    prompt:
      '将这张宠物照片改绘为简约油画头像，干净构图，强烈油画笔触与颜料质感，柔和背景，突出宠物面部。',
  },
];

export const SIZES = [
  { id: '20x30', name: '20×30cm', canvasPrice: 19900, framedPrice: 29900 },
  { id: '30x40', name: '30×40cm', canvasPrice: 29900, framedPrice: 42900 },
  { id: '40x50', name: '40×50cm', canvasPrice: 39900, framedPrice: 56900 },
];

export const FRAMES = [
  { id: 'none', name: '无框（仅画布）', framed: false },
  { id: 'black', name: '实木框 · 黑色', framed: true },
  { id: 'natural', name: '实木框 · 原木', framed: true },
];

export function priceOf(sizeId, frameId) {
  const size = SIZES.find((item) => item.id === sizeId);
  const frame = FRAMES.find((item) => item.id === frameId);
  if (!size || !frame) return null;
  return frame.framed ? size.framedPrice : size.canvasPrice;
}

export function formatYuan(fen) {
  return (fen / 100).toFixed(2);
}

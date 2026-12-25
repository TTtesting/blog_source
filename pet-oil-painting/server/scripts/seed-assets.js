import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { applyOilPaint } from '../src/services/paint.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const casesDir = path.join(projectRoot, 'miniprogram/assets/cases');
const iconsDir = path.join(projectRoot, 'miniprogram/assets/icons');
const h5Assets = path.join(projectRoot, 'h5/assets');

const PETS = [
  { id: 'corgi', name: '柯基', bg: '#c9843a', ear: '#8a4b1f', face: '#f0d2a2', style: 'classical' },
  { id: 'british', name: '英短', bg: '#6d7c8a', ear: '#4d5b68', face: '#d5dde4', style: 'renaissance' },
  { id: 'golden', name: '金毛', bg: '#d7a14a', ear: '#a86d22', face: '#f3ddb0', style: 'simple' },
  { id: 'ragdoll', name: '布偶', bg: '#8b6b58', ear: '#5c4336', face: '#f4ece4', style: 'classical' },
];

function petSvg(pet) {
  return Buffer.from(`
    <svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg">
      <rect width="900" height="1200" fill="${pet.bg}"/>
      <ellipse cx="450" cy="980" rx="280" ry="180" fill="${pet.ear}" opacity="0.55"/>
      <ellipse cx="250" cy="310" rx="110" ry="150" fill="${pet.ear}"/>
      <ellipse cx="650" cy="310" rx="110" ry="150" fill="${pet.ear}"/>
      <ellipse cx="450" cy="560" rx="250" ry="280" fill="${pet.face}"/>
      <ellipse cx="360" cy="540" rx="28" ry="36" fill="#2b2118"/>
      <ellipse cx="540" cy="540" rx="28" ry="36" fill="#2b2118"/>
      <ellipse cx="368" cy="532" rx="8" ry="10" fill="#fff"/>
      <ellipse cx="548" cy="532" rx="8" ry="10" fill="#fff"/>
      <ellipse cx="450" cy="620" rx="34" ry="24" fill="#3a2a22"/>
      <path d="M450 644 Q410 690 370 660" stroke="#3a2a22" stroke-width="8" fill="none"/>
      <path d="M450 644 Q490 690 530 660" stroke="#3a2a22" stroke-width="8" fill="none"/>
    </svg>
  `);
}

function iconSvg(label, active) {
  const color = active ? '#c9a227' : '#b9a48a';
  return Buffer.from(`
    <svg width="81" height="81" xmlns="http://www.w3.org/2000/svg">
      <rect width="81" height="81" fill="none"/>
      <circle cx="40.5" cy="30" r="14" fill="${color}"/>
      <text x="40.5" y="68" text-anchor="middle" font-size="16" fill="${color}" font-family="WenQuanYi Micro Hei, sans-serif">${label}</text>
    </svg>
  `);
}

async function main() {
  await fs.mkdir(casesDir, { recursive: true });
  await fs.mkdir(iconsDir, { recursive: true });
  await fs.mkdir(h5Assets, { recursive: true });

  for (const pet of PETS) {
    const original = await sharp(petSvg(pet)).jpeg({ quality: 90 }).toBuffer();
    const painted = await applyOilPaint(original, pet.style);
    const beforeName = `${pet.id}-before.jpg`;
    const afterName = `${pet.id}-after.jpg`;
    await fs.writeFile(path.join(casesDir, beforeName), original);
    await fs.writeFile(path.join(casesDir, afterName), painted);
    await fs.writeFile(path.join(h5Assets, beforeName), original);
    await fs.writeFile(path.join(h5Assets, afterName), painted);
  }

  const icons = [
    ['home', '首页'],
    ['mine', '我的'],
  ];
  for (const [id, label] of icons) {
    await fs.writeFile(path.join(iconsDir, `${id}.png`), await sharp(iconSvg(label, false)).png().toBuffer());
    await fs.writeFile(path.join(iconsDir, `${id}-active.png`), await sharp(iconSvg(label, true)).png().toBuffer());
  }

  const banner = await applyOilPaint(await sharp(petSvg(PETS[0])).jpeg().toBuffer(), 'classical');
  await fs.writeFile(path.join(h5Assets, 'banner.jpg'), banner);
  await fs.writeFile(path.join(casesDir, 'banner.jpg'), banner);
  console.log('Seed assets written');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

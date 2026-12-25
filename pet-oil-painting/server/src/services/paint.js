import sharp from 'sharp';

const PRESETS = {
  classical: {
    median: 9,
    brightness: 0.9,
    saturation: 1.22,
    contrast: 1.18,
    vignette: 0.78,
    warm: [48, 22, 8],
    cloak: false,
  },
  renaissance: {
    median: 7,
    brightness: 0.96,
    saturation: 1.28,
    contrast: 1.12,
    vignette: 0.58,
    warm: [72, 36, 12],
    cloak: true,
  },
  simple: {
    median: 5,
    brightness: 1.04,
    saturation: 1.16,
    contrast: 1.1,
    vignette: 0.32,
    warm: [28, 18, 10],
    cloak: false,
  },
};

function vignetteSvg(width, height, strength) {
  const opacity = Math.min(0.85, Math.max(0.2, strength));
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="v" cx="50%" cy="42%" r="68%">
          <stop offset="45%" stop-color="black" stop-opacity="0"/>
          <stop offset="100%" stop-color="black" stop-opacity="${opacity}"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#v)"/>
    </svg>
  `);
}

function cloakSvg(width, height) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="cape" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7a1f2b" stop-opacity="0"/>
          <stop offset="38%" stop-color="#8d2433" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#5c1420" stop-opacity="0.82"/>
        </linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#8a6232"/>
          <stop offset="50%" stop-color="#e6c56a"/>
          <stop offset="100%" stop-color="#8a6232"/>
        </linearGradient>
      </defs>
      <path d="M ${width * 0.08} ${height * 0.58}
               C ${width * 0.02} ${height * 0.78}, ${width * 0.04} ${height * 0.92}, ${width * 0.18} ${height}
               L 0 ${height} L 0 ${height * 0.62} Z" fill="#9b2233" fill-opacity="0.92"/>
      <path d="M ${width * 0.92} ${height * 0.58}
               C ${width * 0.98} ${height * 0.78}, ${width * 0.96} ${height * 0.92}, ${width * 0.82} ${height}
               L ${width} ${height} L ${width} ${height * 0.62} Z" fill="#9b2233" fill-opacity="0.92"/>
      <path d="M ${width * 0.12} ${height * 0.8}
               Q ${width * 0.5} ${height * 0.72} ${width * 0.88} ${height * 0.8}
               L ${width} ${height} L 0 ${height} Z" fill="#7d1b2a" fill-opacity="0.94"/>
      <ellipse cx="${width * 0.5}" cy="${height * 0.79}" rx="${width * 0.28}" ry="${height * 0.026}" fill="url(#gold)" fill-opacity="0.95"/>
      <circle cx="${width * 0.5}" cy="${height * 0.81}" r="${width * 0.024}" fill="#f0d78a"/>
    </svg>
  `);
}

function canvasTextureSvg(width, height) {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <filter id="n">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
      <rect width="100%" height="100%" filter="url(#n)" opacity="0.18"/>
    </svg>
  `);
}

export async function applyOilPaint(input, styleId = 'classical') {
  const preset = PRESETS[styleId] || PRESETS.classical;
  const width = 900;
  const height = 1200;

  const base = await sharp(input)
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'attention' })
    .median(preset.median)
    .modulate({
      brightness: preset.brightness,
      saturation: preset.saturation,
    })
    .linear(preset.contrast, -(128 * (preset.contrast - 1)))
    .sharpen({ sigma: 0.8 })
    .toBuffer();

  const warmOverlay = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: preset.warm[0], g: preset.warm[1], b: preset.warm[2], alpha: 0.16 },
    },
  })
    .png()
    .toBuffer();

  const layers = [
    { input: warmOverlay, blend: 'overlay' },
    { input: canvasTextureSvg(width, height), blend: 'overlay' },
    { input: vignetteSvg(width, height, preset.vignette), blend: 'multiply' },
  ];
  if (preset.cloak) {
    layers.push({ input: cloakSvg(width, height), blend: 'over' });
  }

  return sharp(base)
    .composite(layers)
    .jpeg({ quality: 90 })
    .toBuffer();
}

'use strict';

const fs = require('fs');
const path = require('path');

const ASPECT_PRESETS = {
  vertical: { width: 1080, height: 1920, label: '竖屏 9:16 (1080x1920 · 抖音/小红书)' },
  landscape: { width: 1920, height: 1080, label: '横屏 16:9 (1920x1080 · B站/YouTube)' },
  square: { width: 1080, height: 1080, label: '方屏 1:1 (1080x1080 · 动态封面)' }
};

const VIZ_MODES = {
  showfreqs: { label: '动态柱状频谱 (showfreqs)' },
  showwaves: { label: '流畅声波线 (showwaves)' },
  showcqt: { label: '音乐音阶频谱 (showcqt)' },
  avectorscope: { label: '立体声相环 (avectorscope)' }
};

function resolveDefaultFontFile() {
  const candidates = process.platform === 'win32'
    ? [
      'C:\\Windows\\Fonts\\msyh.ttc',
      'C:\\Windows\\Fonts\\simhei.ttf',
      'C:\\Windows\\Fonts\\arial.ttf'
    ]
    : process.platform === 'darwin'
      ? [
        '/System/Library/Fonts/PingFang.ttc',
        '/System/Library/Fonts/Supplemental/Arial.ttf'
      ]
      : [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
      ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch (e) {}
  }
  return '';
}

function escapeDrawtext(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\r?\n/g, ' ');
}

function escapeFilterPath(p) {
  return String(p || '')
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

function normalizeHexColor(hex, fallback = '0xEC4899') {
  const clean = String(hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return '0x' + clean.toUpperCase();
  return fallback;
}

function buildVisualizerArgs(opts = {}) {
  const {
    audioPath,
    coverPath = '',
    assPath = '',
    outputPath,
    aspect = 'vertical',
    vizMode = 'showfreqs',
    accentColor = '#EC4899',
    bgColor = '#0F172A',
    title = '',
    artist = '',
    fps = 30
  } = opts;

  if (!audioPath || !outputPath) {
    throw new Error('缺少音频或输出路径');
  }

  const dim = ASPECT_PRESETS[aspect] || ASPECT_PRESETS.vertical;
  const W = dim.width;
  const H = dim.height;
  const accent = normalizeHexColor(accentColor, '0xEC4899');
  const bgHex = normalizeHexColor(bgColor, '0x0F172A');
  const safeFps = Math.max(15, Math.min(60, Number(fps) || 30));

  const args = ['-y', '-i', audioPath];
  const hasCover = Boolean(coverPath);
  if (hasCover) {
    args.push('-loop', '1', '-i', coverPath);
  }

  const chains = [];
  if (hasCover) {
    const cardSize = Math.round(Math.min(W, H) * (aspect === 'landscape' ? 0.40 : 0.56));
    const cardX = Math.round((W - cardSize) / 2);
    const cardY = aspect === 'landscape' ? Math.round(H * 0.14) : Math.round(H * 0.18);
    chains.push(
      `[1:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:4,eq=brightness=-0.18[bg]`,
      `[1:v]scale=${cardSize}:${cardSize}:force_original_aspect_ratio=increase,crop=${cardSize}:${cardSize}[card]`,
      `[bg][card]overlay=${cardX}:${cardY}[canvas0]`
    );
  } else {
    chains.push(`color=c=${bgHex}:s=${W}x${H}:r=${safeFps}[canvas0]`);
  }

  // Visualizer band geometry
  const vizW = Math.round(W * 0.84);
  const vizH = aspect === 'landscape' ? 180 : 220;
  const vizX = Math.round((W - vizW) / 2);
  const vizY = aspect === 'landscape' ? Math.round(H * 0.66) : Math.round(H * 0.58);

  if (vizMode === 'showwaves') {
    chains.push(`[0:a]showwaves=s=${vizW}x${vizH}:mode=cline:rate=${safeFps}:colors=${accent}[viz]`);
  } else if (vizMode === 'showcqt') {
    chains.push(`[0:a]showcqt=s=${vizW}x${vizH}:fps=${safeFps}:bar_g=2:sono_g=2[viz]`);
  } else if (vizMode === 'avectorscope') {
    const sq = Math.min(vizW, vizH + 40);
    chains.push(`[0:a]avectorscope=s=${sq}x${sq}:rate=${safeFps}:draw=line[viz]`);
  } else {
    chains.push(`[0:a]showfreqs=s=${vizW}x${vizH}:mode=bar:fscale=log:colors=${accent}[viz]`);
  }

  let curLabel = 'canvas1';
  const overlayX = vizMode === 'avectorscope' ? Math.round((W - Math.min(vizW, vizH + 40)) / 2) : vizX;
  chains.push(`[canvas0][viz]overlay=${overlayX}:${vizY}[${curLabel}]`);

  const fontPath = (title && title.trim()) || (artist && artist.trim()) ? resolveDefaultFontFile() : '';
  const fontPart = fontPath ? `fontfile='${escapeFilterPath(fontPath)}':` : '';

  if (title && title.trim()) {
    const next = 'canvas_title';
    const titleY = aspect === 'landscape' ? Math.round(H * 0.57) : Math.round(H * 0.51);
    const sz = aspect === 'landscape' ? 42 : 46;
    chains.push(`[${curLabel}]drawtext=${fontPart}text='${escapeDrawtext(title.trim())}':fontcolor=white:fontsize=${sz}:x=(w-text_w)/2:y=${titleY}:shadowcolor=black@0.6:shadowx=2:shadowy=2[${next}]`);
    curLabel = next;
  }

  if (artist && artist.trim()) {
    const next = 'canvas_artist';
    const artistY = aspect === 'landscape' ? Math.round(H * 0.62) : Math.round(H * 0.55);
    const sz = aspect === 'landscape' ? 28 : 30;
    chains.push(`[${curLabel}]drawtext=${fontPart}text='${escapeDrawtext(artist.trim())}':fontcolor=0xCBD5E1:fontsize=${sz}:x=(w-text_w)/2:y=${artistY}:shadowcolor=black@0.5:shadowx=1:shadowy=1[${next}]`);
    curLabel = next;
  }

  if (assPath) {
    const next = 'canvas_sub';
    chains.push(`[${curLabel}]ass='${escapeFilterPath(assPath)}'[${next}]`);
    curLabel = next;
  }

  chains.push(`[${curLabel}]format=yuv420p[vout]`);

  args.push(
    '-filter_complex', chains.join(';'),
    '-map', '[vout]',
    '-map', '0:a',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '19',
    '-r', String(safeFps),
    '-c:a', 'aac',
    '-b:a', '256k',
    '-shortest',
    '-movflags', '+faststart',
    outputPath
  );
  return args;
}

function moveFileSafe(srcPath, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  try {
    fs.renameSync(srcPath, destPath);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      fs.copyFileSync(srcPath, destPath);
      fs.unlinkSync(srcPath);
    } else {
      throw err;
    }
  }
}

module.exports = {
  ASPECT_PRESETS,
  VIZ_MODES,
  escapeDrawtext,
  escapeFilterPath,
  normalizeHexColor,
  buildVisualizerArgs,
  moveFileSafe
};

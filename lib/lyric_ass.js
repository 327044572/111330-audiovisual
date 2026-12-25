'use strict';

function parseSrtTimestamp(ts) {
  const m = String(ts || '').trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return 0;
  const ms = m[4].padEnd(3, '0');
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(ms) / 1000;
}

function parseLrcToCues(lrcText, fallbackDurationSec = 4) {
  const lines = String(lrcText || '').replace(/\r\n/g, '\n').split('\n');
  const timeRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const raw = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const times = [];
    let m;
    timeRe.lastIndex = 0;
    while ((m = timeRe.exec(trimmed)) !== null) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const frac = m[3] || '0';
      const sub = frac.length === 3 ? Number(frac) / 1000 : (frac.length === 2 ? Number(frac) / 100 : Number(frac) / 10);
      times.push(Math.round((min * 60 + sec + sub) * 1000) / 1000);
    }
    if (times.length) {
      const txt = trimmed.replace(timeRe, '').trim();
      if (txt) {
        for (const t of times) raw.push({ startSec: t, text: txt });
      }
    }
  }

  raw.sort((a, b) => a.startSec - b.startSec);
  const cues = [];
  for (let i = 0; i < raw.length; i++) {
    const startSec = raw[i].startSec;
    const nextStart = i + 1 < raw.length ? raw[i + 1].startSec : (startSec + Math.max(1, Number(fallbackDurationSec) || 4));
    const endSec = Math.max(startSec + 0.3, Math.min(nextStart, startSec + 12));
    cues.push({
      startSec: Math.round(startSec * 1000) / 1000,
      endSec: Math.round(endSec * 1000) / 1000,
      text: raw[i].text
    });
  }
  return cues;
}

function parseSrtToCues(srtText) {
  const blocks = String(srtText || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeLineIdx = lines[0].includes('-->') ? 0 : (lines[1] && lines[1].includes('-->') ? 1 : -1);
    if (timeLineIdx === -1) continue;
    const parts = lines[timeLineIdx].split('-->');
    if (parts.length !== 2) continue;
    const startSec = parseSrtTimestamp(parts[0]);
    const endSec = Math.max(startSec + 0.2, parseSrtTimestamp(parts[1]));
    const text = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (text) cues.push({ startSec, endSec, text });
  }
  return cues;
}

function hexToAssColor(hex, alphaByte = '00') {
  const clean = String(hex || '#FFFFFF').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `&H${alphaByte}FFFFFF`;
  const r = clean.slice(0, 2).toUpperCase();
  const g = clean.slice(2, 4).toUpperCase();
  const b = clean.slice(4, 6).toUpperCase();
  return `&H${alphaByte}${b}${g}${r}`;
}

function formatAssTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s - h * 3600 - m * 60;
  const whole = Math.floor(rem);
  const cs = Math.min(99, Math.round((rem - whole) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(s) {
  return String(s || '')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, '\\N');
}

function lrcOrSrtToAss(text, opts = {}) {
  const trimmed = String(text || '').trim();
  const cues = /-->/.test(trimmed) ? parseSrtToCues(trimmed) : parseLrcToCues(trimmed);
  const width = Number(opts.width || 1080);
  const height = Number(opts.height || 1920);
  const fontSize = Math.max(20, Number(opts.fontSize || (width >= 1600 ? 52 : 46)));
  const marginV = Math.max(40, Number(opts.marginV || (height >= 1600 ? 220 : 90)));
  const primaryColor = hexToAssColor(opts.lyricColor || '#FFFFFF', '00');
  const outlineColor = hexToAssColor('#0F172A', '30');

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Microsoft YaHei,${fontSize},${primaryColor},${primaryColor},${outlineColor},&H80000000,-1,0,0,0,100,100,1,0,1,3,1,2,48,48,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];

  const dialogues = cues.map((c) => (
    `Dialogue: 0,${formatAssTime(c.startSec)},${formatAssTime(c.endSec)},Default,,0,0,0,,${escapeAssText(c.text)}`
  ));

  return {
    cues,
    assContent: [...header, ...dialogues, ''].join('\n')
  };
}

module.exports = {
  parseLrcToCues,
  parseSrtToCues,
  hexToAssColor,
  formatAssTime,
  escapeAssText,
  lrcOrSrtToAss
};

'use strict';

const { Kit } = window;

let coverImageObj = null;
let animRunning = true;
let phase = 0;

function $(id) {
  return document.getElementById(id);
}

function extractFirstLyricLine(raw) {
  const lines = String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^\[\d/.test(line)) {
      const cleaned = line.replace(/\[[^\]]+\]/g, '').trim();
      if (cleaned) return cleaned;
    } else if (!/^\d+$/.test(line) && !line.includes('-->')) {
      return line;
    }
  }
  return '动态同步歌词字幕显示位置';
}

function drawPreviewFrame() {
  const canvas = $('av-canvas');
  const ctx = canvas.getContext('2d');
  const aspect = $('sel-aspect').value;
  if (aspect === 'landscape') {
    canvas.width = 480;
    canvas.height = 270;
  } else if (aspect === 'square') {
    canvas.width = 360;
    canvas.height = 360;
  } else {
    canvas.width = 270;
    canvas.height = 480;
  }

  const W = canvas.width;
  const H = canvas.height;
  const accent = $('col-accent').value || '#ec4899';
  const bg = $('col-bg').value || '#0f172a';
  const lyricCol = $('col-lyric').value || '#ffffff';
  const vizMode = $('sel-viz').value;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (coverImageObj) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(coverImageObj, 0, 0, W, H);
    ctx.restore();
  }

  const cardSize = Math.round(Math.min(W, H) * (aspect === 'landscape' ? 0.38 : 0.54));
  const cardX = Math.round((W - cardSize) / 2);
  const cardY = aspect === 'landscape' ? Math.round(H * 0.12) : Math.round(H * 0.16);

  ctx.save();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(cardX, cardY, cardSize, cardSize);
  if (coverImageObj) {
    ctx.drawImage(coverImageObj, cardX, cardY, cardSize, cardSize);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.strokeRect(cardX, cardY, cardSize, cardSize);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('专辑封面区', W / 2, cardY + cardSize / 2);
  }
  ctx.restore();

  const title = $('inp-title').value.trim() || '歌曲标题';
  const artist = $('inp-artist').value.trim() || '歌手 / 播客主播';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, W / 2, cardY + cardSize + 24);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.fillText(artist, W / 2, cardY + cardSize + 44);

  // Visualizer preview
  const vizW = Math.round(W * 0.82);
  const vizX = Math.round((W - vizW) / 2);
  const vizY = aspect === 'landscape' ? Math.round(H * 0.72) : Math.round(H * 0.68);
  const vizH = 44;

  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;

  if (vizMode === 'showwaves') {
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= vizW; x += 4) {
      const amp = Math.sin(x * 0.08 + phase) * Math.cos(x * 0.03 - phase * 0.7) * (vizH * 0.45);
      const y = vizY + amp;
      if (x === 0) ctx.moveTo(vizX + x, y);
      else ctx.lineTo(vizX + x, y);
    }
    ctx.stroke();
  } else if (vizMode === 'avectorscope') {
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const r = 24;
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const rad = r + Math.sin(a * 4 + phase) * 8;
      const px = W / 2 + Math.cos(a) * rad;
      const py = vizY + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else {
    const bars = 28;
    const gap = 3;
    const bw = Math.max(2, (vizW - gap * (bars - 1)) / bars);
    for (let i = 0; i < bars; i++) {
      const norm = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.45 + phase));
      const bh = vizH * norm;
      ctx.fillRect(vizX + i * (bw + gap), vizY + (vizH - bh) / 2, bw, bh);
    }
  }

  // Lyric line preview
  ctx.fillStyle = lyricCol;
  ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
  const lyricPreview = extractFirstLyricLine($('inp-lyrics').value);
  ctx.fillText(lyricPreview.slice(0, 22), W / 2, H - 24);
}

function tickAnim() {
  if (animRunning) {
    phase += 0.08;
    drawPreviewFrame();
  }
  requestAnimationFrame(tickAnim);
}

async function initApp() {
  await Kit.init();
  await Kit.mountTools($('tools-slot'));
  await Kit.mountJobs($('jobs-slot'));

  $('btn-open-output').addEventListener('click', () => {
    Kit.busy($('btn-open-output'), () => Kit.invoke('audiovisual.openOutputDir')).catch(Kit.handleError);
  });
  $('btn-pick-output').addEventListener('click', () => {
    Kit.busy($('btn-pick-output'), () => Kit.invoke('audiovisual.pickOutputDir')).catch(Kit.handleError);
  });

  $('btn-pick-audio').addEventListener('click', () => {
    Kit.busy($('btn-pick-audio'), async () => {
      const fp = await Kit.invoke('audiovisual.pickAudio');
      if (fp) {
        $('inp-audio').value = fp;
        if (!$('inp-title').value.trim()) {
          const base = fp.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
          $('inp-title').value = base;
        }
      }
    }).catch(Kit.handleError);
  });

  $('btn-pick-cover').addEventListener('click', () => {
    Kit.busy($('btn-pick-cover'), async () => {
      const res = await Kit.invoke('audiovisual.pickCover');
      if (!res) return;
      $('inp-cover').value = res.coverPath;
      if (res.dataUri) {
        const img = new Image();
        img.onload = () => {
          coverImageObj = img;
          drawPreviewFrame();
        };
        img.src = res.dataUri;
      }
    }).catch(Kit.handleError);
  });

  $('btn-pick-lrc').addEventListener('click', () => {
    Kit.busy($('btn-pick-lrc'), async () => {
      const res = await Kit.invoke('audiovisual.pickLyrics');
      if (!res) return;
      $('inp-lyrics').value = res.text || '';
      const info = await Kit.invoke('audiovisual.previewCues', {
        lyricText: $('inp-lyrics').value,
        aspect: $('sel-aspect').value,
        lyricColor: $('col-lyric').value
      });
      $('av-cue-info').textContent = `已解析 ${info.cues.length} 条时间轴字幕，将在渲染时烧录进视频。`;
    }).catch(Kit.handleError);
  });

  $('btn-toggle-anim').addEventListener('click', () => {
    animRunning = !animRunning;
    $('btn-toggle-anim').textContent = animRunning ? '暂停动画' : '继续预览';
  });

  $('btn-render').addEventListener('click', () => {
    Kit.busy($('btn-render'), async () => {
      const audioPath = $('inp-audio').value.trim();
      if (!audioPath) throw new Error('请先选择音频文件');
      const res = await Kit.invoke('audiovisual.renderVideo', {
        audioPath,
        coverPath: $('inp-cover').value.trim(),
        lyricText: $('inp-lyrics').value,
        aspect: $('sel-aspect').value,
        vizMode: $('sel-viz').value,
        accentColor: $('col-accent').value,
        bgColor: $('col-bg').value,
        lyricColor: $('col-lyric').value,
        title: $('inp-title').value.trim(),
        artist: $('inp-artist').value.trim()
      });
      $('av-status').textContent = `已加入渲染队列，成片将保存至：${res.outputPath}`;
    }).catch(Kit.handleError);
  });

  requestAnimationFrame(tickAnim);
}

window.addEventListener('DOMContentLoaded', () => {
  initApp().catch(Kit.handleError);
});

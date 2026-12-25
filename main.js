'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('./kit/main/app');
const { lrcOrSrtToAss } = require('./lib/lyric_ass');
const { ASPECT_PRESETS, VIZ_MODES, buildVisualizerArgs, moveFileSafe } = require('./lib/visualizer_ffmpeg');

function safeSlug(s) {
  return String(s || 'music_video').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'music_video';
}

module.exports = createApp({
  title: '音乐可视化视频',
  page: 'ui/index.html',
  width: 1040,
  height: 700,
  tools: ['ffmpeg'],
  settings: {
    outputDir: ''
  },
  setup(app) {
    const defaultOutputDir = path.join(app.downloadDir(), 'AudioVisual');

    function getOutputDir() {
      const custom = String(app.settings.get('outputDir') || '').trim();
      return custom && path.isAbsolute(custom) ? path.resolve(custom) : defaultOutputDir;
    }

    app.handle('audiovisual.info', async () => {
      return {
        defaultOutputDir,
        outputDir: getOutputDir(),
        aspects: ASPECT_PRESETS,
        vizModes: VIZ_MODES,
        settings: app.settings.all()
      };
    });

    app.handle('audiovisual.openOutputDir', async () => {
      const dir = getOutputDir();
      fs.mkdirSync(dir, { recursive: true });
      return app.openDir(dir);
    });

    app.handle('audiovisual.pickOutputDir', async () => {
      const picked = await app.pickDir({ defaultPath: getOutputDir() });
      if (!picked) return null;
      app.settings.set('outputDir', picked);
      return picked;
    });

    app.handle('audiovisual.pickAudio', async () => {
      const picked = await app.pickFiles({
        title: '选择音频文件',
        multi: false,
        filters: [{ name: '音频文件', extensions: ['mp3', 'm4a', 'flac', 'wav', 'aac', 'ogg', 'opus'] }]
      });
      return Array.isArray(picked) && picked[0] ? picked[0] : null;
    });

    app.handle('audiovisual.pickCover', async () => {
      const picked = await app.pickFiles({
        title: '选择封面图',
        multi: false,
        filters: [{ name: '图片', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
      });
      if (!Array.isArray(picked) || !picked[0]) return null;
      const coverPath = picked[0];
      const ext = path.extname(coverPath).toLowerCase().replace('.', '') || 'jpeg';
      const mime = ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg');
      let dataUri = '';
      try {
        const buf = fs.readFileSync(coverPath);
        if (buf.length <= 4 * 1024 * 1024) {
          dataUri = `data:${mime};base64,${buf.toString('base64')}`;
        }
      } catch (_) { /* ignore */ }
      return { coverPath, dataUri };
    });

    app.handle('audiovisual.pickLyrics', async () => {
      const picked = await app.pickFiles({
        title: '导入 LRC / SRT 歌词文件',
        multi: false,
        filters: [{ name: '歌词文件', extensions: ['lrc', 'srt', 'txt'] }]
      });
      if (!Array.isArray(picked) || !picked[0]) return null;
      return {
        filePath: picked[0],
        text: fs.readFileSync(picked[0], 'utf8')
      };
    });

    app.handle('audiovisual.previewCues', async ({ lyricText = '', aspect = 'vertical', lyricColor = '#FFFFFF' }) => {
      const dim = ASPECT_PRESETS[aspect] || ASPECT_PRESETS.vertical;
      return lrcOrSrtToAss(lyricText, { width: dim.width, height: dim.height, lyricColor });
    });

    app.handle('audiovisual.renderVideo', async (payload = {}) => {
      const {
        audioPath,
        coverPath = '',
        lyricText = '',
        aspect = 'vertical',
        vizMode = 'showfreqs',
        accentColor = '#EC4899',
        bgColor = '#0F172A',
        lyricColor = '#FFFFFF',
        title = '',
        artist = '',
        fps = 30
      } = payload;

      if (!audioPath || !fs.existsSync(audioPath)) {
        throw new Error('请先选择有效的音频文件');
      }

      const outBase = getOutputDir();
      fs.mkdirSync(outBase, { recursive: true });
      const dim = ASPECT_PRESETS[aspect] || ASPECT_PRESETS.vertical;

      const base = safeSlug(title || path.basename(audioPath, path.extname(audioPath)));
      const finalMp4 = path.join(outBase, `${base}_${aspect}_${Date.now()}.mp4`);

      const snap = app.jobs.start({
        title: `渲染歌词可视化 MV · ${base}`,
        kind: 'video'
      }, async (job) => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-render-'));
        const tmpMp4 = path.join(tmpDir, 'out.mp4');
        let assPath = '';
        try {
          if (lyricText && lyricText.trim()) {
            const { cues, assContent } = lrcOrSrtToAss(lyricText, {
              width: dim.width,
              height: dim.height,
              lyricColor
            });
            if (cues.length) {
              assPath = path.join(tmpDir, 'lyrics.ass');
              fs.writeFileSync(assPath, assContent, 'utf8');
            }
          }

          job.update({ percent: 15, text: 'FFmpeg 正在渲染音频频谱与歌词视频...' });
          const args = buildVisualizerArgs({
            audioPath,
            coverPath: coverPath && fs.existsSync(coverPath) ? coverPath : '',
            assPath,
            outputPath: tmpMp4,
            aspect,
            vizMode,
            accentColor,
            bgColor,
            title,
            artist,
            fps
          });

          await app.media.run('ffmpeg', args, { signal: job.signal });
          moveFileSafe(tmpMp4, finalMp4);
          return { path: finalMp4, dir: outBase };
        } finally {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        }
      });

      return { started: true, jobId: snap.id, outputPath: finalMp4 };
    });
  }
});

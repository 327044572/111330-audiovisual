> **📥 工具箱下载地址（Windows / macOS / Android）**：[https://111330.com](https://111330.com)  
> **🌐 官方网站 / 官网地址**：[https://111330.com](https://111330.com)

# 音乐可视化视频 (`com.111330.audiovisual`)

把歌曲/播客音频、封面图与 `.lrc`/`.srt` 歌词渲染成可直接发布抖音/小红书/B站的 1080p 可视化歌词 MV。

## 核心能力
1. **Canvas2D 实时排版预览**：导入封面与歌词后即可在面板实时预览 `9:16` 竖屏 / `16:9` 横屏 / `1:1` 方屏视觉构图、频谱动画与歌词位置。
2. **多种 FFmpeg 音频可视化引擎 (`tools: ['ffmpeg']`)**：支持条形频谱 (`showfreqs`)、波形线 (`showwaves`)、音阶瀑布 (`showcqt`)、立体声相 (`avectorscope`)，自动虚化封面背景并居中叠放高清专辑卡片。
3. **LRC / SRT → ASS 精美烧录字幕**：自动解析 `.lrc` 与 `.srt` 时间轴生成可自定义配色与字号的 `.ass` 字幕流并烧录进成片。

## 运行测试
```bash
node tests/plugin_audiovisual_unit.js
```

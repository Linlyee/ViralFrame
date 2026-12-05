/**
 * ViralFrame 5.0 · 端侧 L0 音画双觉感知引擎 & 媒体处理器（零依赖免 ffmpeg · 纯静态兼容 file://）
 * - 二分真切镜：<=28 次 seek 硬预算、单 seek 1500ms 超时、6s 总时熔断、连续 2 次慢 seek>400ms 自动降级首/尾 2 连
 *   14 次粗扫（64x36 3x3 分块 L1 + 灰度直方图 + MAD 动态阈值）-> Top-4 突变区间各做 2 次二分锁定真实硬切边界（±0.18s）
 * - 1x3 动势三连拼条 stripDataUrl（横屏 960x180 / 竖屏 720x320，角标 S1-A/B/C + 秒数，JPEG 0.74）+ 保留主 dataUrl
 * - 复用低清帧 4x3 块匹配 SAD 估算真实运镜 camMotion（push/pull/pan_left/pan_right/tilt/static）
 * - 96x96 3x3 宫格剔字幕/纯色块 Laplacian 方差估算柔和虚化档位与置信度 + 5色 K-Means++ / Lab 色温 / Rec.709 光比
 * - 零新增 seek 升级「顶(10%-32%)/中(40%-62%)/下(62%-88%)」三带自适应 2x8 硬字幕矩阵（AI/真人通用）
 * - 异步非阻塞声学体检 extractAudioFactsAsync（硬锁 <=35MB && <=90s、6s 熔断、finally 强制 audioCtx.close()）
 *   + 16kHz WAV 编码 + 同 Key Helper ASR transcribeAudioViaHelper + VAD 字长对齐 alignTranscriptWithVad
 */
(function () {
  window.VF = window.VF || {};

  const HELPER_BASE = 'http://127.0.0.1:8788';
  const MAX_FRAMES = 8;
  const MAX_EDGE = 768;
  const CACHE_EDGE = 480;
  const LONG_VIDEO_THRESHOLD = 180;

  // 红队防爆锁 ③ 参数常量
  const MAX_SEEK_BUDGET = 28;
  const SINGLE_SEEK_TIMEOUT_MS = 1500;
  const TOTAL_SCAN_BUDGET_MS = 6000;
  const SLOW_SEEK_MS = 400;
  const MAX_AUDIO_FILE_BYTES = 35 * 1024 * 1024;
  const MAX_AUDIO_SPAN_SEC = 90;
  const AUDIO_DECODE_TIMEOUT_MS = 6000;

  const SUBTITLE_BANDS = {
    top: { key: 'top', y0: 0.10, y1: 0.32, label: '顶部字幕带 (10%-32%)' },
    mid: { key: 'mid', y0: 0.40, y1: 0.62, label: '中部字幕带 (40%-62%)' },
    bottom: { key: 'bottom', y0: 0.62, y1: 0.88, label: '底部字幕带 (62%-88%)' }
  };

  let helperToken = '';

  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function formatTimestamp(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function formatSecShort(sec) {
    return `${Number(sec || 0).toFixed(1)}s`;
  }

  function resizeDimensions(w, h, maxEdge = MAX_EDGE) {
    if (!w || !h) return { width: 640, height: 360 };
    if (w <= maxEdge && h <= maxEdge) return { width: w, height: h };
    const ratio = w >= h ? maxEdge / w : maxEdge / h;
    return {
      width: Math.max(16, Math.round(w * ratio)),
      height: Math.max(16, Math.round(h * ratio))
    };
  }

  function releaseVideoElement(video) {
    if (!video) return;
    try {
      video.pause();
      video.removeAttribute('src');
      video.src = '';
      video.load();
    } catch {
      // ignore
    }
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function seekVideo(video, timeSec, timeoutMs = SINGLE_SEEK_TIMEOUT_MS) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          video.removeEventListener('seeked', onSeeked);
          resolve(ok);
        }
      };
      const timer = setTimeout(() => done(false), timeoutMs);
      const onSeeked = () => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => done(true));
        } else {
          done(true);
        }
      };
      video.addEventListener('seeked', onSeeked, { once: true });
      try {
        const clamped = Math.max(0, Math.min(Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.03) : timeSec, timeSec));
        if (Math.abs((video.currentTime || 0) - clamped) < 0.015 && video.readyState >= 2) {
          done(true);
          return;
        }
        video.currentTime = clamped;
      } catch {
        done(false);
      }
    });
  }

  // ==================== 真实 CV 指标：5色 HEX / Lab 色温 / Rec.709 亮度 / 96x96 3x3 宫格 Laplacian 虚化 ====================
  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return '#' + [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h: h * 360, s, l };
  }

  function describeColorTemp(warmth, luma, contrast) {
    const temp = warmth > 0.16 ? '暖橘/金调主光' : warmth < -0.14 ? '冷青/蓝调氛围光' : '中性自然色温';
    const key = luma < 36 ? '暗调低明度' : luma > 68 ? '高调明亮通透' : '中调平衡明度';
    const con = contrast === 'HIGH' ? '强明暗光比' : contrast === 'LOW' ? '柔和低反差' : '适中层次反差';
    return `${temp}，${key}，${con}`;
  }

  /**
   * 96x96 3x3 宫格剔字幕/纯色块 Laplacian 方差虚化评估
   * 输出柔和虚化档位与置信度（交 VLM 最终定焦段，避免误判纯色背景或底部字幕）
   */
  function computeGridLaplacianDof(lumas, w, h) {
    const cellW = Math.floor(w / 3);
    const cellH = Math.floor(h / 3);
    if (cellW < 4 || cellH < 4) {
      return {
        dofLevel: 'uncertain',
        dofLabel: '画面纹理柔和（景深交视觉复核）',
        dofConf: 0.4,
        laplacianRatio: 1.3,
        sobelRatio: 1.3
      };
    }

    const cells = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const x0 = Math.max(1, c * cellW);
        const y0 = Math.max(1, r * cellH);
        const x1 = Math.min(w - 2, (c + 1) * cellW - 1);
        const y1 = Math.min(h - 2, (r + 1) * cellH - 1);
        let cnt = 0;
        let lSum = 0;
        let lSq = 0;
        let lapSum = 0;
        let lapSq = 0;
        let highEdgeCnt = 0;
        let brightCnt = 0;

        for (let y = y0; y <= y1; y++) {
          const rowOff = y * w;
          for (let x = x0; x <= x1; x++) {
            const idx = rowOff + x;
            const v = lumas[idx];
            const lap = -4 * v + lumas[idx - 1] + lumas[idx + 1] + lumas[idx - w] + lumas[idx + w];
            lSum += v;
            lSq += v * v;
            lapSum += lap;
            lapSq += lap * lap;
            if (Math.abs(v - lumas[idx - 1]) > 58) highEdgeCnt++;
            if (v > 205) brightCnt++;
            cnt++;
          }
        }
        const n = Math.max(1, cnt);
        const lMean = lSum / n;
        const lVar = Math.max(0, lSq / n - lMean * lMean);
        const lapMean = lapSum / n;
        const lapVar = Math.max(0, lapSq / n - lapMean * lapMean);
        const edgeRatio = highEdgeCnt / n;
        const brightRatio = brightCnt / n;
        const isFlatBg = lVar < 52;
        const isSubtitlePolluted = r === 2 && edgeRatio > 0.06 && brightRatio > 0.025;
        cells.push({ r, c, isCenter: r === 1 && c === 1, lVar, lapVar, isFlatBg, isSubtitlePolluted });
      }
    }

    const centerCell = cells.find((x) => x.isCenter) || cells[4];
    const outerValid = cells.filter((x) => !x.isCenter && !x.isFlatBg && !x.isSubtitlePolluted);
    const centerCandidates = cells.filter((x) => (x.r === 1 || x.c === 1) && !x.isFlatBg && !x.isSubtitlePolluted);

    const subjectLap = centerCell && !centerCell.isFlatBg
      ? centerCell.lapVar
      : centerCandidates.length
        ? Math.max(...centerCandidates.map((x) => x.lapVar))
        : centerCell?.lapVar || 0;

    if (outerValid.length < 2 || subjectLap < 28) {
      const conf = Number((0.28 + Math.min(0.22, outerValid.length * 0.08)).toFixed(2));
      return {
        dofLevel: 'uncertain',
        dofLabel: '纯色/弱纹理背景（虚化待视觉复核）',
        dofConf: conf,
        laplacianRatio: 1.0,
        sobelRatio: 1.0
      };
    }

    // 排序取背景有效格的中位与均值混合，避免单格噪点拉高
    const bgSorted = outerValid.map((x) => x.lapVar).sort((a, b) => a - b);
    const bgMed = bgSorted[Math.floor(bgSorted.length / 2)];
    const bgMean = bgSorted.reduce((s, v) => s + v, 0) / bgSorted.length;
    const bgLap = bgMed * 0.65 + bgMean * 0.35;
    const ratio = Number((subjectLap / Math.max(12, bgLap)).toFixed(2));
    const conf = Number(Math.min(0.92, 0.48 + outerValid.length * 0.065 + (subjectLap > 160 ? 0.08 : 0)).toFixed(2));

    let dofLevel = 'mild_bokeh';
    let dofLabel = '轻度景深层次（疑似标准中焦）';
    if (ratio >= 2.55 && conf >= 0.55) {
      dofLevel = 'strong_bokeh';
      dofLabel = '前景锐利/背景柔化（疑似浅景深特写）';
    } else if (ratio < 1.48) {
      dofLevel = 'deep_focus';
      dofLabel = '前后景均较清晰（疑似广角/深景深）';
    }

    return {
      dofLevel,
      dofLabel,
      dofConf: conf,
      laplacianRatio: ratio,
      sobelRatio: ratio // 向后兼容旧字段名
    };
  }

  function analyzeImageDataMetrics(imgData, w, h) {
    const data = imgData?.data;
    const total = w * h;
    if (!data || !total) {
      return {
        palette: [{ hex: '#475569', pct: 100 }],
        warmth: 0,
        luma: 50,
        contrast: 'MID',
        dofLevel: 'mild_bokeh',
        dofLabel: '轻度景深层次（疑似标准中焦）',
        dofConf: 0.45,
        laplacianRatio: 1.35,
        sobelRatio: 1.35,
        isDarkScene: false,
        lightDesc: '自然均衡光影'
      };
    }

    const lumas = new Float32Array(total);
    let lumaSum = 0;
    let warmSum = 0;
    const buckets = new Map();

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b; // Rec.709
      lumas[p] = luma;
      lumaSum += luma;
      warmSum += ((r - b) * 0.65 + (r + g - 2 * b) * 0.18) / 255;

      const v = Math.max(r, g, b) / 255;
      if (v < 0.12 || v > 0.95) continue;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.c += 1;
      } else {
        buckets.set(key, { r, g, b, c: 1 });
      }
    }

    const lumaMean = Math.round((lumaSum / total / 255) * 100);
    const warmth = Number(Math.max(-1, Math.min(1, warmSum / total)).toFixed(2));
    const isDarkScene = lumaMean < 22;

    const sortedL = Float32Array.from(lumas).sort();
    const p10 = sortedL[Math.floor(total * 0.1)] || 0;
    const p90 = sortedL[Math.floor(total * 0.9)] || 255;
    const diffP = (p90 - p10) / 255;
    const contrast = diffP >= 0.56 ? 'HIGH' : diffP <= 0.30 ? 'LOW' : 'MID';

    // 5-bit 量化桶 K-Means++ 聚 5 色
    const points = Array.from(buckets.values()).map((b) => ({
      r: b.r / b.c,
      g: b.g / b.c,
      b: b.b / b.c,
      w: b.c
    }));

    let palette = [];
    if (points.length === 0) {
      palette = [{ hex: '#1E2430', pct: 100, darkFallback: true }];
    } else {
      points.sort((a, b) => b.w - a.w);
      const k = Math.min(5, points.length);
      const centers = [{ ...points[0] }];
      while (centers.length < k) {
        let best = points[0];
        let bestScore = -1;
        for (const pt of points.slice(0, 80)) {
          let minD = Infinity;
          for (const c of centers) {
            const d = (pt.r - c.r) ** 2 + (pt.g - c.g) ** 2 + (pt.b - c.b) ** 2;
            if (d < minD) minD = d;
          }
          const score = minD * Math.sqrt(pt.w);
          if (score > bestScore) {
            bestScore = score;
            best = pt;
          }
        }
        centers.push({ r: best.r, g: best.g, b: best.b, w: best.w });
      }

      for (let iter = 0; iter < 8; iter++) {
        const acc = centers.map(() => ({ r: 0, g: 0, b: 0, w: 0 }));
        for (const pt of points) {
          let bi = 0;
          let bd = Infinity;
          for (let ci = 0; ci < centers.length; ci++) {
            const c = centers[ci];
            const d = (pt.r - c.r) ** 2 + (pt.g - c.g) ** 2 + (pt.b - c.b) ** 2;
            if (d < bd) {
              bd = d;
              bi = ci;
            }
          }
          acc[bi].r += pt.r * pt.w;
          acc[bi].g += pt.g * pt.w;
          acc[bi].b += pt.b * pt.w;
          acc[bi].w += pt.w;
        }
        for (let ci = 0; ci < centers.length; ci++) {
          if (acc[ci].w > 0) {
            centers[ci] = {
              r: acc[ci].r / acc[ci].w,
              g: acc[ci].g / acc[ci].w,
              b: acc[ci].b / acc[ci].w,
              w: acc[ci].w
            };
          }
        }
      }

      centers.sort((a, b) => b.w - a.w);
      const merged = [];
      for (const c of centers) {
        if (!c.w) continue;
        const near = merged.find((m) => Math.hypot(m.r - c.r, m.g - c.g, m.b - c.b) < 35);
        if (near) {
          const nw = near.w + c.w;
          near.r = (near.r * near.w + c.r * c.w) / nw;
          near.g = (near.g * near.w + c.g * c.w) / nw;
          near.b = (near.b * near.w + c.b * c.w) / nw;
          near.w = nw;
        } else {
          merged.push({ ...c });
        }
      }
      const sumW = merged.reduce((s, m) => s + m.w, 0) || 1;
      palette = merged.slice(0, 5).map((m) => {
        const hsl = rgbToHsl(m.r, m.g, m.b);
        return {
          hex: rgbToHex(m.r, m.g, m.b),
          pct: Math.max(4, Math.round((m.w / sumW) * 100)),
          h: Math.round(hsl.h),
          s: Number(hsl.s.toFixed(2)),
          l: Number(hsl.l.toFixed(2))
        };
      });
    }

    const dof = computeGridLaplacianDof(lumas, w, h);

    return {
      palette,
      warmth,
      luma: lumaMean,
      contrast,
      dofLevel: dof.dofLevel,
      dofLabel: dof.dofLabel,
      dofConf: dof.dofConf,
      laplacianRatio: dof.laplacianRatio,
      sobelRatio: dof.sobelRatio,
      isDarkScene,
      lightDesc: describeColorTemp(warmth, lumaMean, contrast)
    };
  }

  function analyzeSourceCanvasMetrics(srcCanvas) {
    try {
      const sw = 96;
      const sh = 96;
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(srcCanvas, 0, 0, sw, sh);
      const data = ctx.getImageData(0, 0, sw, sh);
      c.width = 0;
      return analyzeImageDataMetrics(data, sw, sh);
    } catch {
      return {
        palette: [{ hex: '#4F46E5', pct: 45 }, { hex: '#1E293B', pct: 35 }, { hex: '#F59E0B', pct: 20 }],
        warmth: 0,
        luma: 48,
        contrast: 'MID',
        dofLevel: 'mild_bokeh',
        dofLabel: '轻度景深层次（疑似标准中焦）',
        dofConf: 0.45,
        laplacianRatio: 1.35,
        sobelRatio: 1.35,
        isDarkScene: false,
        lightDesc: '自然均衡光影'
      };
    }
  }

  // 兼容旧调用点 media.analyzeFrameMetrics(ctx, w, h)
  function analyzeFrameMetrics(ctxOrCanvas, w, h) {
    if (!ctxOrCanvas) return analyzeSourceCanvasMetrics(null);
    if (ctxOrCanvas.canvas) {
      return analyzeSourceCanvasMetrics(ctxOrCanvas.canvas);
    }
    if (typeof ctxOrCanvas.getContext === 'function') {
      return analyzeSourceCanvasMetrics(ctxOrCanvas);
    }
    if (ctxOrCanvas.data && w && h) {
      return analyzeImageDataMetrics(ctxOrCanvas, w, h);
    }
    return analyzeSourceCanvasMetrics(null);
  }

  function mergePaletteAcrossFrames(frames) {
    const colorMap = [];
    for (const f of frames || []) {
      for (const sw of f?.metrics?.palette || []) {
        const hex = sw.hex;
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const near = colorMap.find((m) => Math.hypot(m.r - r, m.g - g, m.b - b) < 38);
        if (near) {
          near.w += sw.pct;
        } else {
          colorMap.push({ hex, r, g, b, w: sw.pct });
        }
      }
    }
    if (!colorMap.length) {
      return [
        { hex: '#1E2430', pct: 34, label: '基底暗色' },
        { hex: '#6D28D9', pct: 26, label: '视觉主色' },
        { hex: '#D97706', pct: 22, label: '暖光点缀' },
        { hex: '#94A3B8', pct: 18, label: '中性过渡' }
      ];
    }
    colorMap.sort((a, b) => b.w - a.w);
    const top = colorMap.slice(0, 5);
    const totalW = top.reduce((s, x) => s + x.w, 0) || 1;
    return top.map((c, idx) => {
      const hsl = rgbToHsl(c.r, c.g, c.b);
      const mood =
        hsl.l < 0.22
          ? '深邃暗部'
          : hsl.s < 0.14
            ? '中性灰阶'
            : hsl.h < 45 || hsl.h > 325
              ? '暖红/金光'
              : hsl.h < 80
                ? '柔黄暖调'
                : hsl.h < 175
                  ? '青翠自然'
                  : hsl.h < 255
                    ? '冷蓝氛围'
                    : '紫魅点缀';
      return {
        hex: c.hex,
        pct: Math.max(6, Math.round((c.w / totalW) * 100)),
        label: idx === 0 ? `主色·${mood}` : mood
      };
    });
  }

  function buildColorMoodPhrase(palette) {
    if (!palette || !palette.length) return '电影级自然均衡色调';
    const top2 = palette.slice(0, 2).map((p) => `${p.label}(${p.hex})`).join('碰撞');
    const accent = palette[2] ? `，辅以${palette[2].label}(${palette[2].hex})点缀` : '';
    return `${top2}${accent}`;
  }

  // ==================== 64x36 3x3 分块特征 & MAD 动态阈值 ====================
  function extractProbeFeature(probeCtx, pw, ph) {
    const raw = probeCtx.getImageData(0, 0, pw, ph).data;
    const n = pw * ph;
    const hist = new Float32Array(16);
    const lumaArr = new Uint8Array(n);
    let lSum = 0;
    let lSq = 0;
    for (let k = 0, p = 0; k < raw.length; k += 4, p++) {
      const y = 0.299 * raw[k] + 0.587 * raw[k + 1] + 0.114 * raw[k + 2];
      lumaArr[p] = y;
      lSum += y;
      lSq += y * y;
      hist[Math.min(15, y >> 4)] += 1;
    }
    for (let b = 0; b < 16; b++) hist[b] /= n;
    const mean = lSum / n;
    const variance = Math.max(0, lSq / n - mean * mean);
    return {
      hist,
      lumaArr,
      mean,
      variance,
      isBlank: variance < 110 || mean < 10
    };
  }

  function computeFrameDelta(featA, featB, pw = 64, ph = 36) {
    if (!featA || !featB) return 0;
    let hDiff = 0;
    for (let b = 0; b < 16; b++) hDiff += Math.abs(featA.hist[b] - featB.hist[b]);
    // 3x3 分块 L1 差，抑制单区域微动但放大真实硬切与局部转场
    const bw = Math.floor(pw / 3);
    const bh = Math.floor(ph / 3);
    let blockSum = 0;
    let blockMax = 0;
    let blockCnt = 0;
    for (let br = 0; br < 3; br++) {
      for (let bc = 0; bc < 3; bc++) {
        let diff = 0;
        let cnt = 0;
        const x0 = bc * bw;
        const y0 = br * bh;
        const x1 = bc === 2 ? pw : x0 + bw;
        const y1 = br === 2 ? ph : y0 + bh;
        for (let y = y0; y < y1; y++) {
          const row = y * pw;
          for (let x = x0; x < x1; x++) {
            diff += Math.abs(featA.lumaArr[row + x] - featB.lumaArr[row + x]);
            cnt++;
          }
        }
        const avg = diff / Math.max(1, cnt) / 255;
        blockSum += avg;
        if (avg > blockMax) blockMax = avg;
        blockCnt++;
      }
    }
    const blockMean = blockSum / Math.max(1, blockCnt);
    return Number((hDiff * 0.45 + blockMean * 0.35 + blockMax * 0.20).toFixed(3));
  }

  function computeMedian(values) {
    if (!values || !values.length) return 0;
    const s = [...values].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function computeMadThreshold(deltas) {
    const valid = (deltas || []).filter((d) => Number.isFinite(d) && d > 0);
    if (valid.length < 3) return 0.22;
    const med = computeMedian(valid);
    const absDevs = valid.map((d) => Math.abs(d - med));
    const mad = computeMedian(absDevs);
    return Number(Math.max(0.18, med + 2.2 * Math.max(mad, 0.025)).toFixed(3));
  }

  // ==================== 4x3 块匹配 SAD 真实运镜估算 ====================
  function estimateCamMotionFromLuma(lumaA, lumaB, w = 64, h = 36, dtSec = 1.0, activeSubBand = 'bottom') {
    if (!lumaA || !lumaB || lumaA.length !== w * h || lumaB.length !== w * h) {
      return { type: 'static', label: '固定机位', speed: 'static', conf: 0.35 };
    }

    // 避开字幕带（减少字幕跳变导致的伪光流）
    let yMin = 3;
    let yMax = h - 4;
    if (activeSubBand === 'bottom') yMax = Math.floor(h * 0.68);
    else if (activeSubBand === 'top') yMin = Math.ceil(h * 0.32);

    const cols = 4;
    const rows = 3;
    const searchR = 4;
    const effW = Math.max(16, w - searchR * 2);
    const effH = Math.max(12, yMax - yMin - searchR);
    const blkW = Math.max(6, Math.floor(effW / cols));
    const blkH = Math.max(5, Math.floor(effH / rows));
    const cx = w / 2;
    const cy = (yMin + yMax) / 2;

    const vectors = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = searchR + c * blkW;
        const by = yMin + Math.floor((r * (effH - blkH)) / Math.max(1, rows - 1));
        if (bx + blkW + searchR >= w || by + blkH + searchR >= h || by - searchR < 0) continue;

        // 跳过低纹理纯色块（避免天空/白墙随机匹配）
        let sum = 0;
        let sq = 0;
        let n = 0;
        for (let py = 0; py < blkH; py++) {
          const rowA = (by + py) * w + bx;
          for (let px = 0; px < blkW; px++) {
            const v = lumaA[rowA + px];
            sum += v;
            sq += v * v;
            n++;
          }
        }
        const mean = sum / Math.max(1, n);
        const variance = sq / Math.max(1, n) - mean * mean;
        if (variance < 38) continue;

        let zeroSad = 0;
        for (let py = 0; py < blkH; py++) {
          const off = (by + py) * w + bx;
          for (let px = 0; px < blkW; px++) {
            zeroSad += Math.abs(lumaA[off + px] - lumaB[off + px]);
          }
        }

        let bestSad = zeroSad;
        let bestDx = 0;
        let bestDy = 0;
        for (let dy = -searchR; dy <= searchR; dy++) {
          for (let dx = -searchR; dx <= searchR; dx++) {
            if (dx === 0 && dy === 0) continue;
            let sad = 0;
            for (let py = 0; py < blkH; py++) {
              const rowA = (by + py) * w + bx;
              const rowB = (by + py + dy) * w + (bx + dx);
              for (let px = 0; px < blkW; px++) {
                sad += Math.abs(lumaA[rowA + px] - lumaB[rowB + px]);
              }
              if (sad >= bestSad) break;
            }
            if (sad < bestSad) {
              bestSad = sad;
              bestDx = dx;
              bestDy = dy;
            }
          }
        }

        // 仅在位移带来实质 SAD 下降时采信，抑制静止噪声
        const improveRatio = zeroSad > 1 ? (zeroSad - bestSad) / zeroSad : 0;
        const vx = improveRatio > 0.08 ? bestDx : 0;
        const vy = improveRatio > 0.08 ? bestDy : 0;
        const rx = bx + blkW / 2 - cx;
        const ry = by + blkH / 2 - cy;
        const rLen = Math.hypot(rx, ry) || 1;
        vectors.push({
          vx,
          vy,
          radial: (vx * rx + vy * ry) / rLen
        });
      }
    }

    if (vectors.length < 3) {
      return { type: 'static', label: '固定机位/弱纹理', speed: 'static', conf: 0.35 };
    }

    const meanVx = vectors.reduce((s, v) => s + v.vx, 0) / vectors.length;
    const meanVy = vectors.reduce((s, v) => s + v.vy, 0) / vectors.length;
    const meanRad = vectors.reduce((s, v) => s + v.radial, 0) / vectors.length;
    const transMag = Math.hypot(meanVx, meanVy);

    // 方向一致性评估
    let consistentTrans = 0;
    let consistentRad = 0;
    for (const v of vectors) {
      if (transMag > 0.25 && v.vx * meanVx + v.vy * meanVy > 0) consistentTrans++;
      if (Math.abs(meanRad) > 0.25 && v.radial * meanRad > 0) consistentRad++;
    }
    const transCons = consistentTrans / vectors.length;
    const radCons = consistentRad / vectors.length;
    const dt = Math.max(0.25, Number(dtSec) || 1.0);
    const speedMetric = Math.max(transMag, Math.abs(meanRad)) / dt;
    const speed = speedMetric < 0.45 ? 'static' : speedMetric < 1.35 ? 'slow' : speedMetric < 2.8 ? 'medium' : 'fast';
    const speedWord = speed === 'fast' ? '快速' : speed === 'medium' ? '中速' : speed === 'slow' ? '缓慢' : '';

    let type = 'static';
    let label = '固定机位';
    let conf = 0.62;

    if (Math.abs(meanRad) >= 0.48 && radCons >= 0.58 && Math.abs(meanRad) >= transMag * 0.85) {
      if (meanRad > 0) {
        type = 'push';
        label = `${speedWord || '平稳'}推进`;
      } else {
        type = 'pull';
        label = `${speedWord || '平稳'}拉远`;
      }
      conf = Math.min(0.94, 0.48 + radCons * 0.35 + (vectors.length / 12) * 0.12);
    } else if (Math.abs(meanVx) >= 0.52 && Math.abs(meanVx) >= Math.abs(meanVy) * 1.2 && transCons >= 0.52) {
      // 像素向左移 (meanVx < 0) => 镜头向右摇 pan_right
      if (meanVx < 0) {
        type = 'pan_right';
        label = `${speedWord || '平稳'}右摇`;
      } else {
        type = 'pan_left';
        label = `${speedWord || '平稳'}左摇`;
      }
      conf = Math.min(0.94, 0.46 + transCons * 0.36 + (vectors.length / 12) * 0.12);
    } else if (Math.abs(meanVy) >= 0.48 && transCons >= 0.52) {
      type = 'tilt';
      label = meanVy > 0 ? `${speedWord || '平稳'}上摇` : `${speedWord || '平稳'}下摇`;
      conf = Math.min(0.92, 0.45 + transCons * 0.35 + (vectors.length / 12) * 0.12);
    } else {
      type = 'static';
      label = transMag > 0.28 ? '微手持稳定' : '固定机位';
      conf = Math.min(0.88, 0.52 + (1 - Math.min(1, transMag)) * 0.25);
    }

    return {
      type,
      label,
      speed: type === 'static' ? 'static' : speed === 'static' ? 'slow' : speed,
      conf: Number(conf.toFixed(2))
    };
  }

  function estimateShotCamMotion(lumasList, timesList, w = 64, h = 36, activeSubBand = 'bottom') {
    if (!lumasList || lumasList.length < 2) {
      return { type: 'static', label: '固定机位', speed: 'static', conf: 0.35 };
    }
    if (lumasList.length === 2) {
      const dt = Math.max(0.25, (timesList?.[1] || 1) - (timesList?.[0] || 0));
      return estimateCamMotionFromLuma(lumasList[0], lumasList[1], w, h, dt, activeSubBand);
    }
    const m1 = estimateCamMotionFromLuma(lumasList[0], lumasList[1], w, h, Math.max(0.25, (timesList[1] || 0.5) - (timesList[0] || 0)), activeSubBand);
    const m2 = estimateCamMotionFromLuma(lumasList[1], lumasList[2], w, h, Math.max(0.25, (timesList[2] || 1) - (timesList[1] || 0.5)), activeSubBand);
    if (m1.type === m2.type) {
      return {
        type: m1.type,
        label: m1.conf >= m2.conf ? m1.label : m2.label,
        speed: m1.conf >= m2.conf ? m1.speed : m2.speed,
        conf: Number(Math.min(0.95, (m1.conf + m2.conf) / 2 + 0.08).toFixed(2))
      };
    }
    if (m1.type === 'static' && m2.type !== 'static' && m2.conf >= 0.58) return m2;
    if (m2.type === 'static' && m1.type !== 'static' && m1.conf >= 0.58) return m1;
    // 同时对首->尾跨段再测一次做裁决
    const mFull = estimateCamMotionFromLuma(lumasList[0], lumasList[2], w, h, Math.max(0.4, (timesList[2] || 1) - (timesList[0] || 0)), activeSubBand);
    return mFull.conf >= Math.max(m1.conf, m2.conf) ? mFull : m1.conf >= m2.conf ? m1 : m2;
  }

  // ==================== 零新增 seek 三带自适应 2x8 硬字幕矩阵 ====================
  function measureBandScore(probeCtx, pw, ph, y0Ratio, y1Ratio) {
    const y0 = Math.max(0, Math.floor(ph * y0Ratio));
    const bh = Math.max(4, Math.min(ph - y0, Math.floor(ph * (y1Ratio - y0Ratio))));
    const d = probeCtx.getImageData(0, y0, pw, bh).data;
    let highEdges = 0;
    let brightPixels = 0;
    const total = pw * bh;
    for (let y = 0; y < bh; y++) {
      for (let x = 1; x < pw; x++) {
        const i = (y * pw + x) * 4;
        const p = (y * pw + x - 1) * 4;
        const l1 = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
        const l0 = 0.3 * d[p] + 0.59 * d[p + 1] + 0.11 * d[p + 2];
        if (Math.abs(l1 - l0) > 58) highEdges++;
        if (l1 > 200) brightPixels++;
      }
    }
    const edgeRatio = highEdges / Math.max(1, total);
    const brightRatio = brightPixels / Math.max(1, total);
    const fpLen = Math.ceil(d.length / 16);
    const fingerprint = new Uint8Array(fpLen);
    for (let i = 0, j = 0; i < d.length; i += 16, j++) fingerprint[j] = d[i];
    return {
      edgeRatio,
      brightRatio,
      score: edgeRatio * 0.72 + brightRatio * 0.28,
      fingerprint
    };
  }

  function measureThreeBandSubtitles(probeCtx, pw, ph) {
    return {
      top: measureBandScore(probeCtx, pw, ph, SUBTITLE_BANDS.top.y0, SUBTITLE_BANDS.top.y1),
      mid: measureBandScore(probeCtx, pw, ph, SUBTITLE_BANDS.mid.y0, SUBTITLE_BANDS.mid.y1),
      bottom: measureBandScore(probeCtx, pw, ph, SUBTITLE_BANDS.bottom.y0, SUBTITLE_BANDS.bottom.y1)
    };
  }

  function arrayL1Diff(a, b) {
    if (!a || !b || a.length !== b.length) return 255;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / Math.max(1, a.length);
  }

  function captureSubtitleBandCanvas(video, bandSpec) {
    const vw = video.videoWidth || 480;
    const vh = video.videoHeight || 400;
    const sy = Math.floor(vh * bandSpec.y0);
    const sh = Math.max(32, Math.round(vh * (bandSpec.y1 - bandSpec.y0)));
    const bw = Math.min(480, vw);
    const bh = Math.min(112, Math.max(48, Math.round((sh / Math.max(1, vw)) * bw)));
    const bc = document.createElement('canvas');
    bc.width = bw;
    bc.height = bh;
    const bctx = bc.getContext('2d');
    bctx.drawImage(video, 0, sy, vw, sh, 0, 0, bw, bh);
    return bc;
  }

  function buildSubtitleMatrixFromBands(bandCanvases, bandLabel = '') {
    if (!bandCanvases || bandCanvases.length < 2) return '';
    const sorted = [...bandCanvases].sort((a, b) => a.timeSec - b.timeSec).slice(0, 16);
    const cols = 2;
    const rows = Math.min(8, Math.ceil(sorted.length / cols));
    const cellW = 480;
    const cellH = 108;
    const headH = bandLabel ? 26 : 0;
    const canvas = document.createElement('canvas');
    canvas.width = cols * cellW;
    canvas.height = headH + rows * cellH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0B0E14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (bandLabel) {
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 12px "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText(`自适应硬字幕 2×8 矩阵 · ${bandLabel}`, 10, 17);
    }

    sorted.forEach((bc, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * cellW;
      const y = headH + row * cellH;
      ctx.drawImage(bc.canvas, 0, 0, bc.canvas.width, bc.canvas.height, x + 2, y + 2, cellW - 4, cellH - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.74)';
      ctx.fillRect(x + 6, y + 6, 56, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 11px monospace';
      ctx.fillText(formatTimestamp(bc.timeSec), x + 11, y + 19);
    });

    const url = canvas.toDataURL('image/jpeg', 0.78);
    canvas.width = 0;
    return url;
  }

  // ==================== 1x3 动势三连拼条构建（含慢设备首/尾 2 连降级） ====================
  function drawContainFrame(ctx, src, dx, dy, dw, dh) {
    const sw = src.width || src.videoWidth || 1;
    const sh = src.height || src.videoHeight || 1;
    ctx.fillStyle = '#090B10';
    ctx.fillRect(dx, dy, dw, dh);
    const scale = Math.min(dw / sw, dh / sh);
    const rw = sw * scale;
    const rh = sh * scale;
    ctx.drawImage(src, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
  }

  function buildMotionStripDataUrl({ sources, times, shotIdx, isPortrait, degradedTwoFrame = false }) {
    const list = (sources || []).filter(Boolean);
    if (!list.length) return '';
    const count = degradedTwoFrame || list.length === 2 ? 2 : 3;
    const cellW = isPortrait ? 240 : 320;
    const cellH = isPortrait ? 320 : 180;
    const totalW = cellW * count; // 3连：横屏 960x180 / 竖屏 720x320；2连：横屏 640x180 / 竖屏 480x320
    const totalH = cellH;

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#090B10';
    ctx.fillRect(0, 0, totalW, totalH);

    const tags = count === 2 ? ['A', 'C'] : ['A', 'B', 'C'];
    for (let i = 0; i < count; i++) {
      const src = list[Math.min(i, list.length - 1)];
      const dx = i * cellW;
      drawContainFrame(ctx, src, dx, 0, cellW, cellH);

      if (i > 0) {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(dx - 1, 0, 2, cellH);
      }

      const tLabel = Number.isFinite(times?.[i]) ? ` ${Number(times[i]).toFixed(1)}s` : '';
      const badge = `S${shotIdx}-${tags[i]}${tLabel}`;
      ctx.font = '700 12px "Segoe UI", Consolas, monospace';
      const tw = Math.ceil(ctx.measureText(badge).width);
      ctx.fillStyle = 'rgba(9, 11, 16, 0.80)';
      drawRoundedRectPath(ctx, dx + 7, 7, tw + 14, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(badge, dx + 14, 22);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    canvas.width = 0;
    return dataUrl;
  }

  function captureCanvasSnapshot(video, maxEdge = CACHE_EDGE) {
    const { width, height } = resizeDimensions(video.videoWidth, video.videoHeight, maxEdge);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);
    return canvas;
  }

  function captureVideoElementFrame(video, timeSec, index) {
    const { width, height } = resizeDimensions(video.videoWidth, video.videoHeight, MAX_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);
    const metrics = analyzeSourceCanvasMetrics(canvas);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    canvas.width = 0;
    return {
      id: `frame-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      timeSec: Number(Number(timeSec || 0).toFixed(2)),
      timeLabel: formatTimestamp(timeSec),
      width,
      height,
      metrics,
      dataUrl
    };
  }

  function buildL0Facts(frames, totalDuration, subMatrixDataUrl = '', extraMeta = {}) {
    const dur = Number(totalDuration || 0) || Math.max(4, (frames?.length || 4) * 3.5);
    const count = Math.max(1, frames?.length || 1);
    const asl = Number((dur / count).toFixed(2));
    const paceLabel = asl < 1.8 ? '快切强刺激' : asl <= 3.5 ? '高密口播节奏' : '沉浸叙事长镜';
    const palette = mergePaletteAcrossFrames(frames);
    const darkFrames = (frames || []).filter((f) => f?.metrics?.isDarkScene).length;
    const isDarkVideo = darkFrames > count / 2;

    const shotSegments = (frames || []).map((f, i) => {
      // 优先使用二分真切镜边界，无边界（如纯截图模式）才回退中点估算
      const hasRealBounds = Number.isFinite(f?.startSec) && Number.isFinite(f?.endSec) && f.endSec > f.startSec;
      const start = hasRealBounds
        ? Number(f.startSec.toFixed(2))
        : i === 0
          ? 0
          : Number(((f.timeSec + frames[i - 1].timeSec) / 2).toFixed(1));
      const end = hasRealBounds
        ? Number(f.endSec.toFixed(2))
        : i === count - 1
          ? Number(dur.toFixed(1))
          : Number(((f.timeSec + frames[i + 1].timeSec) / 2).toFixed(1));
      const segDur = Math.max(0.35, Number((end - start).toFixed(2)));
      const m = f.metrics || {};
      const camMotion = f.camMotion || { type: 'static', label: '固定机位', speed: 'static', conf: 0.4 };
      return {
        shotIdx: i + 1,
        startSec: start,
        endSec: end,
        durSec: segDur,
        timeSec: f.timeSec,
        durationLabel: `${start.toFixed(1)}-${end.toFixed(1)}s`,
        hexTop: (m.palette || []).slice(0, 2).map((x) => x.hex).join(',') || palette[0]?.hex || '#1E2430',
        warmth: m.warmth ?? 0,
        luma: m.luma ?? 48,
        contrast: m.contrast || 'MID',
        dofLabel: m.dofLabel || '轻度景深层次（疑似标准中焦）',
        dofLevel: m.dofLevel || 'mild_bokeh',
        dofConf: m.dofConf ?? 0.5,
        camMotion,
        hasStrip: Boolean(f.stripDataUrl),
        stripMode: f.stripMode || (f.stripDataUrl ? '3-frame' : 'single'),
        isRealCut: hasRealBounds,
        frameDelta: f.frameDelta ?? 0.25
      };
    });

    const subBand = extraMeta.subBand || (subMatrixDataUrl ? 'bottom' : 'none');
    const subBandLabel = extraMeta.subBandLabel || SUBTITLE_BANDS[subBand]?.label || '';

    return {
      totalSec: Number(dur.toFixed(1)),
      asl,
      paceLabel,
      cuts: shotSegments.map((s) => `${s.startSec.toFixed(1)}s`).join(', '),
      cutMethod: extraMeta.cutMethod || (shotSegments.some((s) => s.isRealCut) ? 'binary-search' : 'estimated'),
      seekCount: extraMeta.seekCount || 0,
      scanMs: extraMeta.scanMs || 0,
      slowDegraded: Boolean(extraMeta.slowDegraded),
      palette,
      colorMoodPhrase: buildColorMoodPhrase(palette),
      isDarkVideo,
      shotSegments,
      hasHardSubtitles: Boolean(subMatrixDataUrl),
      subMatrixDataUrl: subMatrixDataUrl || '',
      subBand,
      subBandLabel,
      isPortrait: frames?.[0] ? frames[0].height >= frames[0].width : true
    };
  }

  /**
   * 核心 L0 端侧二分真切镜 + 1x3 动势三连拼条 + 块匹配运镜 + 三带硬字幕矩阵
   * 严格执行：<=28 seek、单 seek 1500ms 超时、6s 总时熔断、连续 2 次慢 seek>400ms 自动降级首/尾 2 连
   */
  async function analyzeVideoSmart(videoUrl, opts = {}) {
    const {
      startSec = null,
      endSec = null,
      desiredCount = 6,
      allowTrimPrompt = true,
      captureSubMatrix = true,
      onProgress,
      signal
    } = opts;

    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;

    const decodedCache = [];
    const bandStore = {
      top: { hits: 0, scoreSum: 0, prevFp: null, canvases: [] },
      mid: { hits: 0, scoreSum: 0, prevFp: null, canvases: [] },
      bottom: { hits: 0, scoreSum: 0, prevFp: null, canvases: [] }
    };

    const cleanupTempCanvases = () => {
      for (const item of decodedCache) {
        if (item.canvas) item.canvas.width = 0;
      }
      decodedCache.length = 0;
      for (const key of ['top', 'mid', 'bottom']) {
        for (const bc of bandStore[key].canvases) {
          if (bc.canvas) bc.canvas.width = 0;
        }
        bandStore[key].canvases.length = 0;
      }
    };

    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('视频加载超时（可能为编码不兼容或超大未优化 MP4）')), 22000);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        video.addEventListener(
          'loadeddata',
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
        video.addEventListener(
          'error',
          () => {
            clearTimeout(timer);
            reject(new Error('浏览器无法解码此视频（建议转 H.264 MP4 或直接粘贴截图）'));
          },
          { once: true }
        );
      });

      const fullDuration = Number(video.duration);
      if (!Number.isFinite(fullDuration) || fullDuration <= 0.15) {
        const f1 = captureVideoElementFrame(video, 0, 1);
        return {
          needsTrim: false,
          duration: 0,
          frames: [f1],
          l0Facts: buildL0Facts([f1], 3, '')
        };
      }

      if (allowTrimPrompt && fullDuration > LONG_VIDEO_THRESHOLD && startSec === null) {
        return {
          needsTrim: true,
          duration: fullDuration,
          suggestedStart: 0,
          suggestedEnd: Math.min(60, Math.round(fullDuration))
        };
      }

      const rangeStart = Math.max(0, Number(startSec) || 0);
      const rangeEnd = Math.min(fullDuration, Number(endSec) || fullDuration);
      const span = Math.max(0.5, rangeEnd - rangeStart);
      const isPortrait = (video.videoHeight || 720) >= (video.videoWidth || 720);
      const targetFrames =
        span < 4 ? Math.min(3, Math.max(2, Math.round(span))) : Math.min(MAX_FRAMES, Math.max(4, Number(desiredCount) || 6));

      const pw = 64;
      const ph = 36;
      const probeCanvas = document.createElement('canvas');
      probeCanvas.width = pw;
      probeCanvas.height = ph;
      const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

      const scanStartTs = nowMs();
      let seekCount = 0;
      let consecutiveSlowSeeks = 0;
      let slowDegraded = false;

      const isBudgetExhausted = () => seekCount >= MAX_SEEK_BUDGET || nowMs() - scanStartTs >= TOTAL_SCAN_BUDGET_MS;

      const recordSubtitlesAtCurrentFrame = (t) => {
        if (!captureSubMatrix) return;
        const bands = measureThreeBandSubtitles(probeCtx, pw, ph);
        for (const key of ['top', 'mid', 'bottom']) {
          const info = bands[key];
          const st = bandStore[key];
          if (info.edgeRatio > 0.042 && info.brightRatio > 0.020) {
            st.hits++;
            st.scoreSum += info.score;
            if (st.canvases.length < 16 && (!st.prevFp || arrayL1Diff(st.prevFp, info.fingerprint) > 11)) {
              st.prevFp = info.fingerprint;
              st.canvases.push({
                timeSec: Number(t.toFixed(2)),
                canvas: captureSubtitleBandCanvas(video, SUBTITLE_BANDS[key])
              });
            }
          }
        }
      };

      const seekAndSample = async (t, snapshotEdge = CACHE_EDGE) => {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if (isBudgetExhausted()) return null;
        seekCount++;
        const t0 = nowMs();
        const ok = await seekVideo(video, t, SINGLE_SEEK_TIMEOUT_MS);
        const elapsed = nowMs() - t0;
        if (!ok || elapsed > SLOW_SEEK_MS) {
          consecutiveSlowSeeks++;
          if (consecutiveSlowSeeks >= 2) slowDegraded = true;
        } else {
          consecutiveSlowSeeks = 0;
        }
        if (!ok) return null;

        probeCtx.drawImage(video, 0, 0, pw, ph);
        const feat = extractProbeFeature(probeCtx, pw, ph);
        recordSubtitlesAtCurrentFrame(t);

        const snap = captureCanvasSnapshot(video, snapshotEdge);
        const entry = {
          timeSec: Number(t.toFixed(2)),
          feat,
          canvas: snap
        };
        decodedCache.push(entry);
        return entry;
      };

      // ==================== 阶段 1：14 次粗扫（64x36 3x3 分块 L1 + 直方图 + MAD） ====================
      const coarseCount = span < 4 ? Math.min(6, Math.max(3, targetFrames * 2)) : 14;
      const coarseProbes = [];

      for (let i = 0; i < coarseCount; i++) {
        if (isBudgetExhausted()) break;
        const ratio = coarseCount === 1 ? 0.1 : i / (coarseCount - 1);
        const t = i === 0 ? Math.min(rangeEnd - 0.1, rangeStart + 0.25) : rangeStart + span * (0.03 + 0.94 * ratio);
        if (typeof onProgress === 'function') {
          onProgress(Math.round(((i + 1) / MAX_SEEK_BUDGET) * 100), `粗扫镜头突变 (${i + 1}/${coarseCount})`);
        }
        const sample = await seekAndSample(t, CACHE_EDGE);
        if (!sample) continue;
        const prev = coarseProbes[coarseProbes.length - 1];
        const delta = prev ? computeFrameDelta(prev.feat, sample.feat, pw, ph) : 0;
        coarseProbes.push({
          ...sample,
          delta,
          isBlank: sample.feat.isBlank
        });
      }

      // 计算 MAD 动态阈值并锁定 Top-4 突变区间
      const deltas = coarseProbes.slice(1).map((p) => p.delta);
      const madThreshold = computeMadThreshold(deltas);
      const intervals = [];
      for (let i = 1; i < coarseProbes.length; i++) {
        intervals.push({
          left: coarseProbes[i - 1],
          right: coarseProbes[i],
          delta: coarseProbes[i].delta
        });
      }
      intervals.sort((a, b) => b.delta - a.delta);

      const topIntervals = [];
      const minCutGap = Math.max(0.55, span / (targetFrames * 1.6));
      for (const iv of intervals) {
        if (topIntervals.length >= 4) break;
        if (iv.delta < madThreshold && topIntervals.length >= Math.min(2, targetFrames - 1)) break;
        if (iv.delta < 0.14) break;
        const midT = (iv.left.timeSec + iv.right.timeSec) / 2;
        if (topIntervals.every((x) => Math.abs((x.left.timeSec + x.right.timeSec) / 2 - midT) >= minCutGap)) {
          topIntervals.push(iv);
        }
      }

      // ==================== 阶段 2：Top-4 突变区间各做 2 次二分 seek 锁定真实硬切边界（±0.18s） ====================
      const refinedCuts = [];
      for (let idx = 0; idx < topIntervals.length; idx++) {
        const iv = topIntervals[idx];
        let lo = iv.left;
        let hi = iv.right;
        let cutDelta = iv.delta;

        for (let step = 0; step < 2; step++) {
          if (hi.timeSec - lo.timeSec <= 0.36) break;
          if (isBudgetExhausted() || (slowDegraded && step >= 1)) break;
          const midT = Number(((lo.timeSec + hi.timeSec) / 2).toFixed(2));
          if (typeof onProgress === 'function') {
            onProgress(
              Math.min(82, Math.round((seekCount / MAX_SEEK_BUDGET) * 100)),
              `二分精确定位切镜 (${idx + 1}/${topIntervals.length})`
            );
          }
          const midSample = await seekAndSample(midT, CACHE_EDGE);
          if (!midSample) break;
          const dLeft = computeFrameDelta(lo.feat, midSample.feat, pw, ph);
          const dRight = computeFrameDelta(midSample.feat, hi.feat, pw, ph);
          if (dLeft >= dRight) {
            hi = midSample;
            cutDelta = Math.max(cutDelta, dLeft);
          } else {
            lo = midSample;
            cutDelta = Math.max(cutDelta, dRight);
          }
        }
        refinedCuts.push({
          cutSec: Number(((lo.timeSec + hi.timeSec) / 2).toFixed(2)),
          delta: Number(cutDelta.toFixed(3))
        });
      }

      refinedCuts.sort((a, b) => a.cutSec - b.cutSec);

      // 合并相近切点并构建目标镜头真实边界 [startSec, endSec]
      const cleanCuts = [];
      for (const rc of refinedCuts) {
        if (rc.cutSec <= rangeStart + 0.35 || rc.cutSec >= rangeEnd - 0.35) continue;
        if (!cleanCuts.length || rc.cutSec - cleanCuts[cleanCuts.length - 1].cutSec >= 0.45) {
          cleanCuts.push(rc);
        }
      }

      // 构建初始段落列表
      let shotBounds = [];
      let cursor = rangeStart;
      for (const c of cleanCuts) {
        shotBounds.push({ startSec: cursor, endSec: c.cutSec, cutDelta: c.delta });
        cursor = c.cutSec;
      }
      shotBounds.push({ startSec: cursor, endSec: rangeEnd, cutDelta: 0.25 });

      // 若真实切点数少于目标镜数，从最长段落再按次高突变或等分补齐；若超出则优先合并最短相邻段
      while (shotBounds.length < targetFrames && span >= 2.2) {
        let longestIdx = 0;
        let longestDur = -1;
        for (let i = 0; i < shotBounds.length; i++) {
          const d = shotBounds[i].endSec - shotBounds[i].startSec;
          if (d > longestDur) {
            longestDur = d;
            longestIdx = i;
          }
        }
        if (longestDur < 1.2) break;
        const targetSeg = shotBounds[longestIdx];
        // 在该段内找次高突变探针，若无则取黄金分割/中点
        const innerProbes = coarseProbes.filter(
          (p) => p.timeSec > targetSeg.startSec + 0.45 && p.timeSec < targetSeg.endSec - 0.45
        );
        let splitSec = Number(((targetSeg.startSec + targetSeg.endSec) / 2).toFixed(2));
        let splitDelta = 0.2;
        if (innerProbes.length) {
          const bestInner = innerProbes.reduce((best, cur) => (cur.delta > best.delta ? cur : best), innerProbes[0]);
          if (bestInner.delta >= 0.14) {
            splitSec = bestInner.timeSec;
            splitDelta = bestInner.delta;
          }
        }
        shotBounds.splice(
          longestIdx,
          1,
          { startSec: targetSeg.startSec, endSec: splitSec, cutDelta: targetSeg.cutDelta },
          { startSec: splitSec, endSec: targetSeg.endSec, cutDelta: splitDelta }
        );
      }

      while (shotBounds.length > targetFrames) {
        let minIdx = 0;
        let minDur = Infinity;
        for (let i = 0; i < shotBounds.length; i++) {
          const d = shotBounds[i].endSec - shotBounds[i].startSec;
          if (d < minDur) {
            minDur = d;
            minIdx = i;
          }
        }
        if (minIdx === 0) {
          shotBounds[1].startSec = shotBounds[0].startSec;
          shotBounds.splice(0, 1);
        } else {
          shotBounds[minIdx - 1].endSec = shotBounds[minIdx].endSec;
          shotBounds.splice(minIdx, 1);
        }
      }

      // ==================== 锁定三带硬字幕主带 ====================
      let activeSubBand = 'none';
      let bestBandScore = 0;
      for (const key of ['top', 'mid', 'bottom']) {
        const st = bandStore[key];
        if (st.hits >= 2 && st.canvases.length >= 2) {
          const avg = st.scoreSum / Math.max(1, st.hits);
          const weight = key === 'bottom' ? 1.15 : 1.0;
          const totalScore = st.hits * avg * weight;
          if (totalScore > bestBandScore) {
            bestBandScore = totalScore;
            activeSubBand = key;
          }
        }
      }

      // 辅助：优先从已解码缓存池命中最近帧，否则在预算内补 seek
      const findNearestCached = (t, minT, maxT, maxDist) => {
        let best = null;
        let bestDist = Infinity;
        for (const item of decodedCache) {
          if (item.timeSec < minT - 0.05 || item.timeSec > maxT + 0.05) continue;
          const dist = Math.abs(item.timeSec - t);
          if (dist < bestDist) {
            bestDist = dist;
            best = item;
          }
        }
        return best && bestDist <= maxDist ? best : null;
      };

      const fetchSampleNear = async (t, segStart, segEnd, wantHighRes = false) => {
        const segDur = Math.max(0.3, segEnd - segStart);
        const cacheTol = wantHighRes ? 0.16 : Math.min(0.35, segDur * 0.28);
        const cached = findNearestCached(t, segStart, segEnd, cacheTol);
        if (cached && (!wantHighRes || isBudgetExhausted())) return cached;
        if (!isBudgetExhausted()) {
          const fresh = await seekAndSample(t, wantHighRes ? MAX_EDGE : CACHE_EDGE);
          if (fresh) return fresh;
        }
        // 预算到达上限或超时时，优雅降级取本段内最近已解码帧或全局最近帧
        return findNearestCached(t, segStart, segEnd, segDur + 0.5) || findNearestCached(t, rangeStart, rangeEnd, span);
      };

      // ==================== 阶段 3：组装每镜主帧 + 1x3 动势三连条 + 4x3 块匹配运镜 ====================
      const frames = [];
      for (let i = 0; i < shotBounds.length; i++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const seg = shotBounds[i];
        const segDur = Math.max(0.3, seg.endSec - seg.startSec);
        const pad = Math.min(0.15, segDur * 0.22);
        const tA = Number(Math.min(seg.endSec, seg.startSec + pad).toFixed(2));
        const tB = Number(((seg.startSec + seg.endSec) / 2).toFixed(2));
        const tC = Number(Math.max(seg.startSec, seg.endSec - pad).toFixed(2));

        if (typeof onProgress === 'function') {
          onProgress(
            Math.min(98, 82 + Math.round(((i + 1) / shotBounds.length) * 16)),
            `生成动势拼条与运镜 (${i + 1}/${shotBounds.length})`
          );
        }

        const useTwoFrame = slowDegraded || segDur < 0.5;
        // 优先保证中心主帧高清（若预算允许）
        const sampleB = await fetchSampleNear(tB, seg.startSec, seg.endSec, true);
        const sampleA = await fetchSampleNear(tA, seg.startSec, seg.endSec, false);
        const sampleC = await fetchSampleNear(tC, seg.startSec, seg.endSec, false);

        const mainSample = sampleB || sampleA || sampleC;
        if (!mainSample || !mainSample.canvas) continue;

        const metrics = analyzeSourceCanvasMetrics(mainSample.canvas);
        const dataUrl = mainSample.canvas.toDataURL('image/jpeg', 0.84);

        const stripSources = useTwoFrame
          ? [sampleA?.canvas || mainSample.canvas, sampleC?.canvas || mainSample.canvas]
          : [sampleA?.canvas || mainSample.canvas, mainSample.canvas, sampleC?.canvas || mainSample.canvas];
        const stripTimes = useTwoFrame
          ? [sampleA?.timeSec ?? tA, sampleC?.timeSec ?? tC]
          : [sampleA?.timeSec ?? tA, mainSample.timeSec ?? tB, sampleC?.timeSec ?? tC];

        const stripDataUrl = buildMotionStripDataUrl({
          sources: stripSources,
          times: stripTimes,
          shotIdx: i + 1,
          isPortrait,
          degradedTwoFrame: useTwoFrame
        });

        const motionLumas = useTwoFrame
          ? [sampleA?.feat?.lumaArr, sampleC?.feat?.lumaArr].filter(Boolean)
          : [sampleA?.feat?.lumaArr, mainSample?.feat?.lumaArr, sampleC?.feat?.lumaArr].filter(Boolean);
        const camMotion = estimateShotCamMotion(motionLumas, stripTimes, pw, ph, activeSubBand === 'none' ? 'bottom' : activeSubBand);

        frames.push({
          id: `frame-${Date.now()}-${i + 1}-${Math.random().toString(36).slice(2, 6)}`,
          timeSec: mainSample.timeSec,
          timeLabel: formatTimestamp(mainSample.timeSec),
          startSec: Number(seg.startSec.toFixed(2)),
          endSec: Number(seg.endSec.toFixed(2)),
          durSec: Number(segDur.toFixed(2)),
          width: mainSample.canvas.width,
          height: mainSample.canvas.height,
          metrics,
          camMotion,
          frameDelta: seg.cutDelta,
          dataUrl,
          stripDataUrl,
          stripMode: useTwoFrame ? '2-frame' : '3-frame',
          stripTimes
        });
      }

      probeCanvas.width = 0;

      if (frames.length === 0) {
        frames.push(captureVideoElementFrame(video, rangeStart, 1));
      }

      // 合成主字幕带 2x8 矩阵
      let subMatrixDataUrl = '';
      const subBandLabel = activeSubBand !== 'none' ? SUBTITLE_BANDS[activeSubBand].label : '';
      if (captureSubMatrix && activeSubBand !== 'none' && bandStore[activeSubBand].canvases.length >= 2) {
        subMatrixDataUrl = buildSubtitleMatrixFromBands(bandStore[activeSubBand].canvases, subBandLabel);
      }

      const scanMs = Math.round(nowMs() - scanStartTs);
      const l0Facts = buildL0Facts(frames, span, subMatrixDataUrl, {
        subBand: activeSubBand,
        subBandLabel,
        cutMethod: 'binary-search',
        seekCount,
        scanMs,
        slowDegraded
      });

      return {
        needsTrim: false,
        duration: fullDuration,
        spanDuration: span,
        rangeStart,
        rangeEnd,
        frames,
        l0Facts
      };
    } finally {
      cleanupTempCanvases();
      releaseVideoElement(video);
    }
  }

  async function analyzeImagesBatch(frames, estimatedDuration = 0) {
    const out = [];
    for (let i = 0; i < (frames || []).length; i++) {
      const f = frames[i];
      if (!f?.dataUrl) continue;
      if (f.metrics && f.metrics.palette && f.metrics.dofConf != null) {
        out.push(f);
        continue;
      }
      try {
        const img = await loadImageFromDataUrl(f.dataUrl);
        const c = document.createElement('canvas');
        c.width = 96;
        c.height = 96;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 96, 96);
        const metrics = analyzeImageDataMetrics(ctx.getImageData(0, 0, 96, 96), 96, 96);
        c.width = 0;
        out.push({ ...f, metrics });
      } catch {
        out.push({
          ...f,
          metrics: {
            palette: [{ hex: '#4F46E5', pct: 45 }, { hex: '#1E293B', pct: 35 }, { hex: '#F59E0B', pct: 20 }],
            warmth: 0,
            luma: 48,
            contrast: 'MID',
            dofLevel: 'mild_bokeh',
            dofLabel: '轻度景深层次（疑似标准中焦）',
            dofConf: 0.45,
            laplacianRatio: 1.35,
            sobelRatio: 1.35,
            isDarkScene: false,
            lightDesc: '自然均衡光影'
          }
        });
      }
    }
    return {
      frames: out,
      l0Facts: buildL0Facts(out, estimatedDuration || Math.max(6, out.length * 3.5), '')
    };
  }

  // ==================== 异步非阻塞声学体检（WebAudio RMS / VAD / 16kHz WAV）与同 Key ASR ====================
  function encodeMonoWav16k(samples, sampleRate = 16000) {
    const len = samples.length;
    const buffer = new ArrayBuffer(44 + len * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + len * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeStr(36, 'data');
    view.setUint32(40, len * 2, true);

    let offset = 44;
    for (let i = 0; i < len; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i] || 0));
      view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    }
    return buffer;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
    }
    return btoa(chunks.join(''));
  }

  function downsampleAudioBufferLinear(audioBuffer, startSec, spanSec, targetRate = 16000) {
    const srcRate = audioBuffer.sampleRate || 44100;
    const chCount = Math.max(1, audioBuffer.numberOfChannels || 1);
    const srcStart = Math.max(0, Math.floor(startSec * srcRate));
    const srcEnd = Math.min(audioBuffer.length, Math.floor((startSec + spanSec) * srcRate));
    const srcLen = Math.max(1, srcEnd - srcStart);
    const outLen = Math.max(1, Math.round((srcLen / srcRate) * targetRate));
    const out = new Float32Array(outLen);
    const channels = [];
    for (let c = 0; c < chCount; c++) channels.push(audioBuffer.getChannelData(c));
    const step = srcLen / outLen;

    for (let i = 0; i < outLen; i++) {
      const pos = srcStart + i * step;
      const idx0 = Math.min(srcEnd - 1, Math.floor(pos));
      const idx1 = Math.min(srcEnd - 1, idx0 + 1);
      const frac = pos - idx0;
      let val = 0;
      for (let c = 0; c < chCount; c++) {
        val += channels[c][idx0] * (1 - frac) + channels[c][idx1] * frac;
      }
      out[i] = val / chCount;
    }
    return out;
  }

  async function renderMono16kSamples(decoded, startSec, spanSec) {
    const targetRate = 16000;
    const targetFrames = Math.max(1, Math.ceil(spanSec * targetRate));
    const OfflineCtor = typeof window !== 'undefined' ? window.OfflineAudioContext || window.webkitOfflineAudioContext : null;
    if (OfflineCtor) {
      try {
        const offline = new OfflineCtor(1, targetFrames, targetRate);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start(0, startSec, spanSec);
        const rendered = await offline.startRendering();
        return rendered.getChannelData(0);
      } catch {
        // 降级线性重采样
      }
    }
    return downsampleAudioBufferLinear(decoded, startSec, spanSec, targetRate);
  }

  function analyzeMono16kAcoustic(samples, sampleRate = 16000) {
    const frameSize = Math.max(1, Math.round(sampleRate * 0.1)); // 100ms 帧
    const frameCount = Math.max(1, Math.floor(samples.length / frameSize));
    const rawRms = new Float32Array(frameCount);
    let maxRms = 0;

    for (let f = 0; f < frameCount; f++) {
      let sq = 0;
      const base = f * frameSize;
      for (let i = 0; i < frameSize; i++) {
        const v = samples[base + i] || 0;
        sq += v * v;
      }
      const r = Math.sqrt(sq / frameSize);
      rawRms[f] = r;
      if (r > maxRms) maxRms = r;
    }

    if (maxRms < 0.0035) {
      return { silent: true };
    }

    const rms100ms = [];
    for (let f = 0; f < frameCount; f++) {
      rms100ms.push(Number(Math.min(1, rawRms[f] / maxRms).toFixed(3)));
    }

    const sorted = [...rms100ms].sort((a, b) => a - b);
    const p20 = sorted[Math.floor(sorted.length * 0.2)] || 0.02;
    const p85 = sorted[Math.floor(sorted.length * 0.85)] || 0.6;
    const speechThresh = Math.max(0.06, p20 + (p85 - p20) * 0.16);

    let activeFrames = 0;
    let onsets = 0;
    const pauses = [];
    let pauseStart = -1;

    for (let i = 0; i < rms100ms.length; i++) {
      const val = rms100ms[i];
      if (val >= speechThresh) {
        activeFrames++;
        if (pauseStart !== -1) {
          const dur = Number(((i - pauseStart) * 0.1).toFixed(2));
          if (dur >= 0.35) {
            pauses.push({
              s: Number((pauseStart * 0.1).toFixed(2)),
              e: Number((i * 0.1).toFixed(2)),
              dur
            });
          }
          pauseStart = -1;
        }
        if (i > 0 && val - rms100ms[i - 1] > Math.max(0.14, (p85 - p20) * 0.24)) {
          onsets++;
        }
      } else if (pauseStart === -1) {
        pauseStart = i;
      }
    }
    if (pauseStart !== -1) {
      const dur = Number(((rms100ms.length - pauseStart) * 0.1).toFixed(2));
      if (dur >= 0.35) {
        pauses.push({
          s: Number((pauseStart * 0.1).toFixed(2)),
          e: Number((rms100ms.length * 0.1).toFixed(2)),
          dur
        });
      }
    }

    const durSec = Math.max(0.1, rms100ms.length * 0.1);
    return {
      silent: false,
      rms100ms,
      pauses,
      speechRatio: Number((activeFrames / Math.max(1, rms100ms.length)).toFixed(2)),
      onsetPerSec: Number((onsets / durSec).toFixed(2))
    };
  }

  /**
   * 异步非阻塞声学体检（严守红队防爆锁 ③）：
   * - 硬锁 fileSize <= 35MB && span <= 90s
   * - 6s 总时熔断
   * - finally 强制 audioCtx.close()，绝不泄漏 Chrome 6 实例上限
   * - 无音轨/静音/超时静默返回 { ok: false, reason }
   */
  async function extractAudioFactsAsync(videoUrl, opts = {}) {
    const { rangeStart = 0, rangeEnd = null, fileSize = 0, signal = null } = opts || {};
    if (!videoUrl) return { ok: false, reason: 'missing_url' };
    if (Number(fileSize) > MAX_AUDIO_FILE_BYTES) {
      return { ok: false, reason: 'file_too_large', maxBytes: MAX_AUDIO_FILE_BYTES };
    }
    if (rangeEnd != null && Number(rangeEnd) - Number(rangeStart || 0) > MAX_AUDIO_SPAN_SEC) {
      return { ok: false, reason: 'span_too_long', maxSec: MAX_AUDIO_SPAN_SEC };
    }

    const AudioCtxCtor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtxCtor) return { ok: false, reason: 'no_webaudio' };

    const ctrl = new AbortController();
    let timeoutId = null;
    let timedOut = false;
    const onExternalAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    let audioCtx = null;

    const runCore = async () => {
      const resp = await fetch(videoUrl, { signal: ctrl.signal });
      if (!resp.ok) return { ok: false, reason: `fetch_http_${resp.status}` };
      const cLen = Number(resp.headers.get('content-length') || 0);
      if (cLen > MAX_AUDIO_FILE_BYTES) {
        return { ok: false, reason: 'file_too_large', maxBytes: MAX_AUDIO_FILE_BYTES };
      }
      const arrayBuf = await resp.arrayBuffer();
      if (timedOut || ctrl.signal.aborted) return { ok: false, reason: 'timeout_or_aborted' };
      if (!arrayBuf || arrayBuf.byteLength === 0) return { ok: false, reason: 'empty_buffer' };
      if (arrayBuf.byteLength > MAX_AUDIO_FILE_BYTES) {
        return { ok: false, reason: 'file_too_large', maxBytes: MAX_AUDIO_FILE_BYTES };
      }

      audioCtx = new AudioCtxCtor();
      let decoded = null;
      try {
        decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      } catch {
        return { ok: false, reason: 'no_audio_track' };
      }
      if (!decoded || !Number.isFinite(decoded.duration) || decoded.duration <= 0.15) {
        return { ok: false, reason: 'no_audio_track' };
      }

      const segStart = Math.max(0, Number(rangeStart) || 0);
      const segEnd = Math.min(decoded.duration, rangeEnd != null ? Number(rangeEnd) : decoded.duration);
      const span = segEnd - segStart;
      if (span <= 0.15) return { ok: false, reason: 'empty_audio' };
      if (span > MAX_AUDIO_SPAN_SEC) {
        return { ok: false, reason: 'span_too_long', maxSec: MAX_AUDIO_SPAN_SEC };
      }

      const mono16k = await renderMono16kSamples(decoded, segStart, span);
      if (timedOut || ctrl.signal.aborted) return { ok: false, reason: 'timeout_or_aborted' };

      const acoustic = analyzeMono16kAcoustic(mono16k, 16000);
      if (acoustic.silent) return { ok: false, reason: 'silent_audio' };

      const wavBuf = encodeMonoWav16k(mono16k, 16000);
      const wavBlob = new Blob([wavBuf], { type: 'audio/wav' });
      const wavBase64 = arrayBufferToBase64(wavBuf);

      return {
        ok: true,
        duration: Number(span.toFixed(2)),
        sampleRate: 16000,
        rms100ms: acoustic.rms100ms,
        pauses: acoustic.pauses,
        speechRatio: acoustic.speechRatio,
        onsetPerSec: acoustic.onsetPerSec,
        wavBytes: wavBuf.byteLength,
        wavBlob,
        wavBase64,
        transcript: []
      };
    };

    try {
      const timeoutPromise = new Promise((resolve) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          ctrl.abort();
          resolve({ ok: false, reason: 'timeout' });
        }, AUDIO_DECODE_TIMEOUT_MS);
      });
      return await Promise.race([runCore(), timeoutPromise]);
    } catch {
      return { ok: false, reason: timedOut ? 'timeout' : 'audio_decode_failed' };
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (audioCtx) {
        try {
          await audioCtx.close();
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * 按 VAD 活跃语音段 + 句子字长比例，把纯文本逐字稿精准对齐为带时间戳数组 [{ s, e, text, src }]
   */
  function alignTranscriptWithVad(text, pauses = [], duration = 15) {
    const clean = String(text || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    const totalDur = Math.max(1, Number(duration) || 15);

    // 1. 切分自然短句
    const rawParts = clean
      .split(/(?<=[。！？!?\n；;])|(?<=，)|(?<=,)/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const sentences = [];
    for (const part of rawParts) {
      if (part.length > 28) {
        const sub = part.match(/.{1,20}(?:[、\s]|$)/g) || [part];
        for (const sp of sub) {
          const t = sp.trim();
          if (t) sentences.push(t);
        }
      } else if (sentences.length && part.length <= 3 && sentences[sentences.length - 1].length <= 16) {
        sentences[sentences.length - 1] += part;
      } else {
        sentences.push(part);
      }
    }
    if (!sentences.length) return [];

    // 2. 由 pauses 反推活跃语音区间 speechSpans
    const sortedPauses = (Array.isArray(pauses) ? pauses : [])
      .map((p) => ({
        s: Math.max(0, Math.min(totalDur, Number(p.s) || 0)),
        e: Math.max(0, Math.min(totalDur, Number(p.e) || 0))
      }))
      .filter((p) => p.e > p.s + 0.05)
      .sort((a, b) => a.s - b.s);

    const speechSpans = [];
    let cursor = 0;
    for (const p of sortedPauses) {
      if (p.s > cursor + 0.08) {
        speechSpans.push({ s: cursor, e: p.s, dur: p.s - cursor });
      }
      cursor = Math.max(cursor, p.e);
    }
    if (totalDur > cursor + 0.08) {
      speechSpans.push({ s: cursor, e: totalDur, dur: totalDur - cursor });
    }
    if (!speechSpans.length) {
      speechSpans.push({ s: 0, e: totalDur, dur: totalDur });
    }

    const totalSpeechDur = speechSpans.reduce((acc, sp) => acc + sp.dur, 0) || totalDur;

    // 语音时间轴偏移 -> 真实视频秒数映射
    const speechPosToTime = (offset) => {
      let rem = Math.max(0, Math.min(totalSpeechDur, offset));
      for (const sp of speechSpans) {
        if (rem <= sp.dur + 1e-6) return sp.s + rem;
        rem -= sp.dur;
      }
      const last = speechSpans[speechSpans.length - 1];
      return last ? last.e : totalDur;
    };

    const charWeight = (str) => {
      const stripped = str.replace(/[。！？!?，,；;、\s]/g, '');
      return Math.max(1, stripped.length);
    };

    const weights = sentences.map(charWeight);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let accWeight = 0;

    return sentences.map((sent, idx) => {
      const startPos = (accWeight / totalWeight) * totalSpeechDur;
      accWeight += weights[idx];
      const endPos = (accWeight / totalWeight) * totalSpeechDur;
      const s = Number(speechPosToTime(startPos).toFixed(2));
      const e = Number(Math.max(s + 0.2, speechPosToTime(endPos)).toFixed(2));
      return {
        s,
        e: Number(Math.min(totalDur, e).toFixed(2)),
        text: sent,
        src: 'vad_aligned'
      };
    });
  }

  function resolveAutoAsrConfig(cfg = {}) {
    if (cfg.asrUrl && cfg.asrKey) {
      return {
        asrUrl: String(cfg.asrUrl).trim(),
        asrKey: String(cfg.asrKey).trim(),
        asrModel: String(cfg.asrModel || 'FunAudioLLM/SenseVoiceSmall').trim()
      };
    }
    const apiKey = String(cfg.apiKey || '').trim();
    const provider = String(cfg.provider || '').toLowerCase();
    const baseUrl = String(cfg.baseUrl || '').toLowerCase();
    if (!apiKey) return null;

    if (provider === 'siliconflow' || baseUrl.includes('api.siliconflow.cn')) {
      return {
        asrUrl: 'https://api.siliconflow.cn/v1/audio/transcriptions',
        asrKey: apiKey,
        asrModel: cfg.asrModel || 'FunAudioLLM/SenseVoiceSmall'
      };
    }
    if (provider === 'openai' || baseUrl.includes('api.openai.com')) {
      return {
        asrUrl: 'https://api.openai.com/v1/audio/transcriptions',
        asrKey: apiKey,
        asrModel: cfg.asrModel || 'whisper-1'
      };
    }
    if (provider === 'groq' || baseUrl.includes('api.groq.com')) {
      return {
        asrUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
        asrKey: apiKey,
        asrModel: cfg.asrModel || 'whisper-large-v3-turbo'
      };
    }
    return null;
  }

  /**
   * 通过 Helper POST /api/transcribe 转写前端 16kHz WAV：
   * - 支持显式 ASR 配置或同 Key 自动路由（硅基流动 / OpenAI / Groq）
   * - 云端返 Whisper segments 直接透传；仅返纯文本时自动调 alignTranscriptWithVad 输出带秒数逐字稿
   */
  async function transcribeAudioViaHelper(wavBase64, cfg = {}, opts = {}) {
    if (!wavBase64) return { ok: false, reason: 'no_audio', text: '', segments: [] };
    const asr = resolveAutoAsrConfig(cfg);
    if (!asr) return { ok: false, reason: 'no_asr_provider', text: '', segments: [] };

    if (!helperToken) {
      const h = await checkHelperStatus();
      if (!h.online) return { ok: false, reason: 'helper_offline', text: '', segments: [] };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 32000);
    const onAbort = () => ctrl.abort();
    opts?.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const resp = await fetch(`${HELPER_BASE}/api/transcribe`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(helperToken ? { 'X-VF-Token': helperToken } : {})
        },
        body: JSON.stringify({
          audioBase64: wavBase64,
          filename: opts.filename || 'audio_16k.wav',
          mimeType: 'audio/wav',
          asrUrl: asr.asrUrl,
          asrKey: asr.asrKey,
          asrModel: asr.asrModel,
          language: cfg.language || opts.language || 'zh'
        })
      });
      clearTimeout(timer);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        return {
          ok: false,
          reason: data.error || `asr_http_${resp.status}`,
          text: '',
          segments: []
        };
      }

      const text = String(data.text || '').trim();
      let segments = [];
      if (Array.isArray(data.segments) && data.segments.length) {
        segments = data.segments
          .map((seg) => ({
            s: Number(Number(seg.s ?? seg.start ?? 0).toFixed(2)),
            e: Number(Number(seg.e ?? seg.end ?? (Number(seg.s ?? seg.start ?? 0) + 1)).toFixed(2)),
            text: String(seg.text || '').trim(),
            src: 'asr_whisper'
          }))
          .filter((seg) => seg.text);
      } else if (text) {
        segments = alignTranscriptWithVad(text, opts.pauses || [], opts.duration || data.duration || 15);
      }

      return {
        ok: true,
        text,
        segments,
        model: asr.asrModel
      };
    } catch (err) {
      clearTimeout(timer);
      return {
        ok: false,
        reason: err?.name === 'AbortError' ? 'timeout_or_aborted' : err?.message || 'asr_failed',
        text: '',
        segments: []
      };
    } finally {
      opts?.signal?.removeEventListener('abort', onAbort);
    }
  }

  // ==================== 图片导入与字幕时间轴解析 ====================
  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('无法解析该图片格式'));
        img.onload = () => {
          const { width, height } = resizeDimensions(img.naturalWidth, img.naturalHeight, MAX_EDGE);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const metrics = analyzeSourceCanvasMetrics(canvas);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          canvas.width = 0;
          resolve({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timeSec: 0,
            timeLabel: '截图',
            width,
            height,
            metrics,
            dataUrl
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = dataUrl;
    });
  }

  function parseSubTimestamp(ts) {
    const m = String(ts || '').match(/(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?/);
    if (!m) return null;
    const hh = Number(m[1] || 0);
    const mm = Number(m[2] || 0);
    const ss = Number(m[3] || 0);
    const ms = Number((m[4] || '0').padEnd(3, '0').slice(0, 3));
    return Number((hh * 3600 + mm * 60 + ss + ms / 1000).toFixed(2));
  }

  function parseSubtitleContentWithSegments(raw, maxChars = 3600) {
    const segments = [];
    const plain = [];
    let curStart = null;
    let curEnd = null;
    let curBuf = [];

    const flush = () => {
      if (curStart !== null && curBuf.length) {
        const text = curBuf
          .join(' ')
          .replace(/<[^>]+>/g, '')
          .replace(/\{\\[^}]+\}/g, '')
          .replace(/\\N/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) {
          const eVal = curEnd !== null && curEnd >= curStart ? curEnd : Number((curStart + 1.5).toFixed(2));
          if (segments.length && segments[segments.length - 1].text === text) {
            segments[segments.length - 1].e = Math.max(segments[segments.length - 1].e, eVal);
          } else {
            segments.push({ s: curStart, e: eVal, text, src: 'subtitle' });
          }
        }
      }
      curStart = null;
      curEnd = null;
      curBuf = [];
    };

    for (const rawLine of String(raw || '').split(/\r?\n/)) {
      const s = rawLine.trim();
      if (!s) {
        flush();
        continue;
      }
      if (/^(WEBVTT|NOTE|STYLE|Kind:|Language:)/i.test(s)) continue;
      if (s.includes('-->')) {
        flush();
        const [left, right] = s.split('-->');
        curStart = parseSubTimestamp(left);
        curEnd = parseSubTimestamp(right);
        continue;
      }
      if (/^\d+$/.test(s) && curStart === null) continue;
      const cleaned = s.replace(/<[^>]+>/g, '').replace(/\{\\[^}]+\}/g, '').trim();
      if (!cleaned) continue;
      if (curStart !== null) {
        if (!curBuf.length || curBuf[curBuf.length - 1] !== cleaned) curBuf.push(cleaned);
      } else if (!plain.length || plain[plain.length - 1] !== cleaned) {
        plain.push(cleaned);
      }
    }
    flush();

    if (segments.length) {
      const formatted = segments
        .map((seg) => `[${formatTimestamp(seg.s)}] ${seg.text}`)
        .join('\n')
        .slice(0, maxChars)
        .trim();
      return { text: formatted, segments };
    }
    return { text: plain.join('\n').slice(0, maxChars).trim(), segments: [] };
  }

  function cleanSubtitleContent(raw, maxChars = 2400) {
    return parseSubtitleContentWithSegments(raw, maxChars).text;
  }

  function parseSubtitleFileDetailed(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('字幕文件读取失败'));
      reader.onload = () => {
        const parsed = parseSubtitleContentWithSegments(String(reader.result || ''));
        if (!parsed.text) reject(new Error('字幕文件内容为空'));
        else resolve(parsed);
      };
      reader.readAsText(file, 'utf-8');
    });
  }

  function parseSubtitleFile(file) {
    return parseSubtitleFileDetailed(file).then((res) => res.text);
  }

  // ==================== 升级分镜拼图：兼容 1x3 动势条 + 三带 2x8 硬字幕矩阵 ====================
  async function buildContactSheet(frames, subMatrixDataUrl = '', opts = {}) {
    if (!frames || frames.length === 0) {
      throw new Error('当前还没有关键帧，请先拖入视频或贴入截图');
    }

    const useStrips = opts.preferStrips !== false && frames.some((f) => Boolean(f.stripDataUrl));
    const loadedImgs = await Promise.all(
      frames.map((f) => loadImageFromDataUrl(useStrips && f.stripDataUrl ? f.stripDataUrl : f.dataUrl))
    );
    const subImg = subMatrixDataUrl ? await loadImageFromDataUrl(subMatrixDataUrl).catch(() => null) : null;

    const isPortrait = frames[0] ? frames[0].height >= frames[0].width : true;
    const cols = useStrips ? (frames.length <= 3 ? 1 : 2) : frames.length <= 2 ? frames.length : frames.length <= 4 ? 2 : 3;
    const rows = Math.ceil(frames.length / cols);
    const cellW = useStrips ? 580 : 400;
    const cellH = useStrips ? (isPortrait ? 276 : 164) : 248;
    const labelBarH = useStrips ? 26 : 0;
    const pad = 22;
    const gap = 14;
    const headerH = 52;
    const subSectionH = subImg ? 380 : 0;

    const totalW = pad * 2 + cols * cellW + (cols - 1) * gap;
    const totalH = pad * 2 + headerH + rows * (cellH + labelBarH) + (rows - 1) * gap + (subImg ? subSectionH + 22 : 0);

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#111520';
    ctx.fillRect(0, 0, totalW, totalH);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 17px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      useStrips ? 'ViralFrame 5.0 · 真切镜 1×3 动势三连分镜拼图' : 'ViralFrame 5.0 · 端侧智能切镜分镜拼图',
      pad,
      pad + 20
    );
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 12.5px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText(
      `共 ${frames.length} 镜 · 按 SHOT 01 → SHOT ${String(frames.length).padStart(2, '0')} 顺序拆解${useStrips ? ' · 每镜含首/中/尾动势演变' : ''}`,
      pad,
      pad + 40
    );

    loadedImgs.forEach((img, idx) => {
      const f = frames[idx];
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cellW + gap);
      const y = pad + headerH + row * (cellH + labelBarH + gap);

      const rangeStr =
        Number.isFinite(f.startSec) && Number.isFinite(f.endSec)
          ? `${f.startSec.toFixed(1)}-${f.endSec.toFixed(1)}s`
          : f.timeLabel || '截图';
      const motionStr = f.camMotion?.label ? ` · ${f.camMotion.label}` : '';
      const label = `SHOT ${String(idx + 1).padStart(2, '0')} · ${rangeStr}${motionStr}`;

      if (useStrips) {
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '700 12px "Segoe UI", "PingFang SC", monospace';
        ctx.fillText(label, x + 2, y + 17);
      }

      const imgY = y + labelBarH;
      ctx.save();
      drawRoundedRectPath(ctx, x, imgY, cellW, cellH, 10);
      ctx.clip();
      ctx.fillStyle = '#090B10';
      ctx.fillRect(x, imgY, cellW, cellH);

      const scale = Math.min(cellW / img.width, cellH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, x + (cellW - dw) / 2, imgY + (cellH - dh) / 2, dw, dh);

      if (!useStrips) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        drawRoundedRectPath(ctx, x + 10, imgY + 10, Math.min(cellW - 20, 180), 24, 999);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 11.5px "Segoe UI", monospace';
        ctx.fillText(label, x + 18, imgY + 26);
      }
      ctx.restore();
    });

    if (subImg) {
      const sy = pad + headerH + rows * (cellH + labelBarH) + (rows - 1) * gap + 20;
      const subTitle = opts.subBandLabel
        ? `自适应硬字幕 2×8 矩阵 (${opts.subBandLabel} · 请优先按行阅读还原原片口播)`
        : '自适应三带硬字幕 2×8 矩阵 (请优先按行阅读还原原片口播)';
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 13px "Segoe UI", "PingFang SC", sans-serif';
      ctx.fillText(subTitle, pad, sy + 14);
      const scale = Math.min((totalW - pad * 2) / subImg.width, (subSectionH - 28) / subImg.height);
      ctx.drawImage(subImg, pad, sy + 24, subImg.width * scale, subImg.height * scale);
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    canvas.width = 0;
    return { blob };
  }

  // ==================== Helper 通信接口 ====================
  async function checkHelperStatus() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1600);
    try {
      const resp = await fetch(`${HELPER_BASE}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!resp.ok) return { online: false };
      const data = await resp.json();
      if (data.token) helperToken = data.token;
      const features = Array.isArray(data.features) ? data.features : [];
      return {
        online: Boolean(data.ok),
        ytDlp: Boolean(data.ytDlp),
        version: data.version || '',
        helperVersion: data.helperVersion || '2.x',
        hasProxy: features.includes('llm-proxy-sse'),
        hasGeminiNative: features.includes('gemini-native-auth'),
        hasWavAsr: features.includes('audio-asr-wav-8mb'),
        hasSubTimeline: features.includes('subtitles-timeline'),
        maxTranscribeBytes: data.maxTranscribeBytes || 8 * 1024 * 1024,
        features,
        token: helperToken
      };
    } catch {
      clearTimeout(timer);
      return { online: false };
    }
  }

  function getHelperToken() {
    return helperToken;
  }

  async function extractFromUrlViaHelper(rawText, cookieBrowser = 'none', signal) {
    if (!helperToken) await checkHelperStatus();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 92000);
    signal?.addEventListener('abort', () => ctrl.abort(), { once: true });

    try {
      const resp = await fetch(`${HELPER_BASE}/extract`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(helperToken ? { 'X-VF-Token': helperToken } : {})
        },
        body: JSON.stringify({ url: rawText, cookieBrowser: cookieBrowser || 'none' })
      });
      clearTimeout(timer);
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        const err = new Error(data.error || `解析失败 (${resp.status})`);
        err.tip = data.tip || '';
        throw err;
      }
      return data;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  const api = {
    HELPER_BASE,
    MAX_FRAMES,
    LONG_VIDEO_THRESHOLD,
    MAX_SEEK_BUDGET,
    SINGLE_SEEK_TIMEOUT_MS,
    TOTAL_SCAN_BUDGET_MS,
    SLOW_SEEK_MS,
    MAX_AUDIO_FILE_BYTES,
    MAX_AUDIO_SPAN_SEC,
    AUDIO_DECODE_TIMEOUT_MS,
    SUBTITLE_BANDS,
    formatTimestamp,
    formatSecShort,
    captureVideoElementFrame,
    analyzeVideoSmart,
    analyzeImagesBatch,
    analyzeImageDataMetrics,
    analyzeSourceCanvasMetrics,
    analyzeFrameMetrics,
    estimateCamMotionFromLuma,
    estimateShotCamMotion,
    computeGridLaplacianDof,
    computeMadThreshold,
    buildL0Facts,
    mergePaletteAcrossFrames,
    buildColorMoodPhrase,
    extractAudioFactsAsync,
    transcribeAudioViaHelper,
    alignTranscriptWithVad,
    resolveAutoAsrConfig,
    loadImageFile,
    loadImageFromDataUrl,
    parseSubtitleContentWithSegments,
    parseSubtitleFileDetailed,
    cleanSubtitleContent,
    parseSubtitleFile,
    buildContactSheet,
    checkHelperStatus,
    getHelperToken,
    extractFromUrlViaHelper
  };

  window.VF.media = api;
  window.ViralFrameMedia = api;
})();

/**
 * ViralFrame 3.0 · 成品交付导出引擎（纯 Canvas + 离线单文件 · 零外部依赖）
 * 1. 9:16 抖音/小红书安全区实时封面 & 花字画布（支持横屏拖偏移/模糊衬底双模 + A/B 封面导出 1080x1920 PNG）
 * 2. 750px 宽手机拍摄通告长图 PNG（纯 Canvas 两遍排版，12M 像素熔断超 8000px 自动拆页防 iOS 16.7M 白图）
 * 3. <12KB 单文件离线手机提词 HTML（台词进 application/json 并 \u003c 转义 + textContent + CSP 严防 XSS）
 * 4. 剪映标准 UTF-8 BOM .srt 字幕草稿（4.2字/秒，<=14字折行，最小 0.8s）
 * 5. Markdown 次级文本导出
 */
(function () {
  window.VF = window.VF || {};

  const FONT_STACK = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Hiragino Sans GB", "Segoe UI", system-ui, sans-serif';
  const MAX_CANVAS_PIXELS = 12 * 1000 * 1000; // 红队防爆：严守 <16.77M iOS 上限，硬熔断 12M

  function triggerBlobDownload(blob, filename) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /**
   * 逐字素精确折行（兼容中英文混排、无空格长词、防溢边距）
   */
  function wrapTextLines(ctx, text, maxWidth, maxLines = 99) {
    const clean = String(text || '').replace(/\r/g, '');
    if (!clean) return [];
    const paras = clean.split('\n');
    const lines = [];

    for (const para of paras) {
      const chars = Array.from(para);
      let line = '';
      for (const ch of chars) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line.length > 0) {
          lines.push(line);
          line = ch;
          if (lines.length >= maxLines) return lines;
        } else {
          line = test;
        }
      }
      if (line) {
        lines.push(line);
        if (lines.length >= maxLines) return lines;
      }
    }
    return lines;
  }

  function loadImgSafe(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // ==================== 1. 9:16 竖屏安全区实时封面 & 花字画布 ====================
  async function renderVerticalCoverCanvas(canvas, opts = {}) {
    if (!canvas) return;
    try {
      await document.fonts?.ready;
    } catch {
      // ignore
    }

    const W = opts.width || 440;
    const H = opts.height || Math.round((W * 16) / 9);
    const scale = W / 1080;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 底色
    ctx.fillStyle = '#111520';
    ctx.fillRect(0, 0, W, H);

    // 渲染底帧（支持裁切可拖偏移 cover 与 模糊衬底留全画 blur-pad 双模）
    const img = opts.imageBitmap || (await loadImgSafe(opts.frameDataUrl));
    if (img) {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      if (opts.fitMode === 'blur-pad') {
        // 模糊背景层
        ctx.save();
        try {
          ctx.filter = `blur(${Math.round(28 * scale)}px) brightness(0.55)`;
        } catch {
          // Safari 降级
        }
        const coverScale = Math.max(W / iw, H / ih);
        const cw = iw * coverScale;
        const ch = ih * coverScale;
        ctx.drawImage(img, (W - cw) / 2, (H - ch) / 2, cw, ch);
        ctx.restore();
        // 居中完整前景层
        const fitScale = Math.min(W / iw, (H * 0.72) / ih);
        const fw = iw * fitScale;
        const fh = ih * fitScale;
        ctx.drawImage(img, (W - fw) / 2, (H - fh) / 2 - 40 * scale, fw, fh);
      } else {
        const coverScale = Math.max(W / iw, H / ih);
        const cw = iw * coverScale;
        const ch = ih * coverScale;
        const offX = Number(opts.offsetX || 0) * ((cw - W) / 2);
        const offY = Number(opts.offsetY || 0) * ((ch - H) / 2);
        ctx.drawImage(img, (W - cw) / 2 + offX, (H - ch) / 2 + offY, cw, ch);
      }
    } else {
      // 精致渐变兜底
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1E293B');
      g.addColorStop(1, '#0F172A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // 上下轻暗角确保封面大字与字幕极高对比可读性
    const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.44);
    topGrad.addColorStop(0, 'rgba(9,11,16,0.68)');
    topGrad.addColorStop(1, 'rgba(9,11,16,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, H * 0.44);

    const botGrad = ctx.createLinearGradient(0, H * 0.56, 0, H);
    botGrad.addColorStop(0, 'rgba(9,11,16,0)');
    botGrad.addColorStop(1, 'rgba(9,11,16,0.78)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H * 0.56, W, H * 0.44);

    // 封面主大字：支持 4 套专业爆款风格（impact 撞色双行 / cinema 杂志黑金 / xhs 小红书胶囊 / gallery 极简画廊）
    const coverText = String(opts.coverText || '').trim();
    const styleKey = opts.coverStyle || 'impact';
    const fsScale = Math.max(0.75, Math.min(1.28, Number(opts.coverFontScale || 1.0)));

    if (coverText) {
      const safeMaxW = W * 0.84;
      let fontSize = Math.round(90 * scale * fsScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let coverLines = [];
      const weight = styleKey === 'cinema' || styleKey === 'gallery' ? 700 : 900;
      const fontFamily = styleKey === 'cinema' ? `"Songti SC", "SimSun", Georgia, serif` : FONT_STACK;

      while (fontSize >= Math.round(42 * scale)) {
        ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
        coverLines = wrapTextLines(ctx, coverText, safeMaxW, 2);
        const widest = Math.max(...coverLines.map((l) => ctx.measureText(l).width), 0);
        if (widest <= safeMaxW && coverLines.length <= 2) break;
        fontSize -= Math.max(2, Math.round(4 * scale));
      }

      const startY = styleKey === 'cinema' ? H * 0.28 : styleKey === 'gallery' ? H * 0.22 : H * 0.25;
      const lineStep = fontSize * 1.28;

      if (styleKey === 'xhs') {
        // 小红书爆款高亮胶囊徽章排版
        coverLines.forEach((line, idx) => {
          const y = startY + idx * (lineStep + 10 * scale);
          const tw = ctx.measureText(line).width;
          const bw = Math.min(W * 0.88, tw + 56 * scale);
          const bh = fontSize + 32 * scale;
          ctx.fillStyle = idx === 0 ? '#FFFFFF' : '#FDE047';
          ctx.beginPath();
          ctx.roundRect((W - bw) / 2, y - bh / 2, bw, bh, 20 * scale);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.fillText(line, W / 2, y + 2 * scale);
        });
      } else if (styleKey === 'cinema') {
        // 杂志电影黑金风（极细暖金横线 + 优雅白金字）
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = Math.max(1.5, 3 * scale);
        ctx.beginPath();
        ctx.moveTo(W * 0.36, startY - fontSize * 0.85);
        ctx.lineTo(W * 0.64, startY - fontSize * 0.85);
        ctx.stroke();
        coverLines.forEach((line, idx) => {
          const y = startY + idx * lineStep;
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 18 * scale;
          ctx.fillStyle = idx === 0 ? '#FFFBEB' : '#FCD34D';
          ctx.fillText(line, W / 2, y);
          ctx.shadowBlur = 0;
        });
      } else if (styleKey === 'gallery') {
        // 极简纯白画廊风（柔和半透白玻璃卡片 + 克制深黑字）
        const maxTw = Math.max(...coverLines.map((l) => ctx.measureText(l).width), 120 * scale);
        const bw = Math.min(W * 0.88, maxTw + 64 * scale);
        const bh = coverLines.length * lineStep + 34 * scale;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
        ctx.beginPath();
        ctx.roundRect((W - bw) / 2, startY - fontSize * 0.72, bw, bh, 24 * scale);
        ctx.fill();
        ctx.fillStyle = '#111827';
        coverLines.forEach((line, idx) => {
          ctx.fillText(line, W / 2, startY + idx * lineStep);
        });
      } else {
        // impact 爆款撞色双行（白字+亮黄重描边）
        coverLines.forEach((line, idx) => {
          const y = startY + idx * lineStep;
          ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(3, Math.round(14 * scale));
          ctx.strokeStyle = 'rgba(9, 11, 16, 0.92)';
          ctx.strokeText(line, W / 2, y);
          ctx.fillStyle = idx === 1 || coverLines.length === 1 ? '#FDE047' : '#FFFFFF';
          ctx.fillText(line, W / 2, y);
        });
      }
    }

    // 底部主字幕 + 【重点词】亮黄放大花字预览（安全置于画面下 1/4 上方，聚焦前 16 字防缩得太小）
    const sampleSub = String(opts.subtitleText || '普通台词用白字黑边，【重点词】亮黄放大').trim();
    if (sampleSub) {
      const firstClause = sampleSub.split(/[。！？!?]/)[0] || sampleSub;
      const cleanSub = firstClause.length <= 16 ? firstClause : firstClause.slice(0, 16);
      const subY = H * 0.71;
      const subSize = Math.round(52 * scale);
      ctx.font = `800 ${subSize}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 解析【高亮词】分段逐段绘制
      const segments = [];
      const re = /【([^】]+)】/g;
      let lastIdx = 0;
      let m;
      while ((m = re.exec(cleanSub)) !== null) {
        if (m.index > lastIdx) segments.push({ text: cleanSub.slice(lastIdx, m.index), hl: false });
        segments.push({ text: m[1], hl: true });
        lastIdx = m.index + m[0].length;
      }
      if (lastIdx < cleanSub.length) segments.push({ text: cleanSub.slice(lastIdx), hl: false });

      // 若超出 82% 宽则缩字号
      let curScale = 1;
      const calcTotalW = (sc) =>
        segments.reduce((sum, seg) => {
          ctx.font = `${seg.hl ? 900 : 700} ${Math.round(subSize * sc * (seg.hl ? 1.18 : 1))}px ${FONT_STACK}`;
          return sum + ctx.measureText(seg.text).width;
        }, 0);
      while (calcTotalW(curScale) > W * 0.80 && curScale > 0.58) curScale -= 0.06;

      const totalW = calcTotalW(curScale);
      let cursorX = (W - totalW) / 2;
      ctx.textAlign = 'left';

      // 柔和黑底圆角胶囊（对应剪映「白字浅黑圆角底」预设）
      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      ctx.beginPath();
      ctx.roundRect(cursorX - 18 * scale, subY - 34 * scale * curScale, totalW + 36 * scale, 68 * scale * curScale, 14 * scale);
      ctx.fill();

      for (const seg of segments) {
        const fs = Math.round(subSize * curScale * (seg.hl ? 1.18 : 1));
        ctx.font = `${seg.hl ? 900 : 700} ${fs}px ${FONT_STACK}`;
        ctx.lineWidth = Math.max(2, Math.round(8 * scale));
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.strokeText(seg.text, cursorX, subY);
        ctx.fillStyle = seg.hl ? '#FDE047' : '#FFFFFF';
        ctx.fillText(seg.text, cursorX, subY);
        cursorX += ctx.measureText(seg.text).width;
      }
    }

    // 抖音 / 小红书安全区遮挡红区（仅预览展示，导出 PNG 自动关闭！）
    if (opts.showSafeZone) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.68)';
      ctx.lineWidth = Math.max(1, Math.round(2 * scale));
      ctx.setLineDash([6 * scale, 5 * scale]);

      // 底部 22% 账号名/文案/进度条禁区
      const botH = H * 0.22;
      ctx.fillRect(0, H - botH, W, botH);
      ctx.strokeRect(1, H - botH, W - 2, botH - 1);

      // 右侧 15% 点赞/评论/收藏按钮禁区
      const rightW = W * 0.16;
      const rightTop = H * 0.42;
      ctx.fillRect(W - rightW, rightTop, rightW, H - botH - rightTop);
      ctx.strokeRect(W - rightW, rightTop, rightW - 1, H - botH - rightTop);

      // 安全区提示微标
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
      ctx.font = `700 ${Math.max(10, Math.round(24 * scale))}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText('底部文案遮挡禁区 (22%)', 20 * scale, H - botH + 34 * scale);

      // 模拟右侧圆点按钮
      [0.48, 0.56, 0.64, 0.72].forEach((ry) => {
        ctx.beginPath();
        ctx.arc(W - rightW / 2, H * ry, 24 * scale, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
      });
      ctx.restore();
    }
  }

  async function exportCoverPng(opts = {}, filename = 'viralframe-cover-9x16.png') {
    const off = document.createElement('canvas');
    try {
      await renderVerticalCoverCanvas(off, {
        ...opts,
        width: 1080,
        height: 1920,
        showSafeZone: false
      });
      const blob = await new Promise((resolve) => off.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('封面渲染失败，请确认图片未跨域受限');
      triggerBlobDownload(blob, filename);
      return true;
    } finally {
      off.width = 0;
    }
  }

  // ==================== 2. 高清手机拍摄/制片通告长图 PNG（750px 宽 · 12M 熔断自动拆页） ====================
  async function exportMobileProductionSheetPng({ mode, title, summary, l0Facts, result, frames, compiledShots }) {
    try {
      await document.fonts?.ready;
    } catch {
      // ignore
    }

    const W = 750;
    const PAD = 32;
    const CONTENT_W = W - PAD * 2;
    const MAX_PAGE_H = Math.floor(MAX_CANVAS_PIXELS / W); // ~16000px，保守切页阈值 7800px
    const SPLIT_H = Math.min(7800, MAX_PAGE_H);

    // 预加载缩略帧
    const loadedFrames = await Promise.all((frames || []).slice(0, 8).map((f) => loadImgSafe(f?.dataUrl)));

    // 组装模块块（两遍排版：先算高度，再按 SPLIT_H 拆页绘出）
    const blocks = [];

    // 块 0：顶部标题卡
    blocks.push({
      type: 'header',
      title: title || (mode === 'ai' ? 'AI 视频复刻制片单' : '手机现场拍摄通告单'),
      summary: summary || '',
      palette: l0Facts?.palette || []
    });

    if (mode === 'live' && result) {
      // 块 1：灯光与机位 + 剪映速查
      blocks.push({
        type: 'kv',
        heading: '现场布光、机位与剪映速查',
        items: [
          ['灯光布景', result.filmingGuide?.setupAndLighting || '面对窗户 45° 自然光'],
          ['手机机位', result.filmingGuide?.cameraPlacement || '眼神平齐，打开九宫格线'],
          ['字幕预设', `${result.editingGuide?.mainSubtitle?.font || ''} · ${result.editingGuide?.mainSubtitle?.colorStyle || ''}`],
          ['重点花字', result.editingGuide?.highlightStyle || '重点词亮黄放大'],
          ['搜歌与调色', `${result.editingGuide?.colorGrading || ''} | 搜歌：${(result.editingGuide?.bgmKeywords || []).join(' / ')}`]
        ]
      });

      // 块 2：开拍 30 秒自查清单
      if ((result.filmingGuide?.checklist || []).length) {
        blocks.push({
          type: 'list',
          heading: '开拍前 30 秒自查清单',
          items: result.filmingGuide.checklist.map((c) => `[ ] ${c}`)
        });
      }

      // 块 3：逐段口播大字卡 + 原片帧对照
      const lines = result.scriptGuide?.lines || [];
      lines.forEach((l, idx) => {
        blocks.push({
          type: 'shot',
          badge: l.section || `第 ${idx + 1} 段`,
          sub: `动作：${l.actionCue || '自然看镜头'}`,
          body: l.spokenText || '',
          img: loadedFrames[Math.min(idx, Math.max(0, loadedFrames.length - 1))] || null
        });
      });

      // 块 4：发布素材包
      const pk = result.publishKit;
      if (pk) {
        blocks.push({
          type: 'kv',
          heading: '发布素材包（封面 / 标题 / 首评 / 标签）',
          items: [
            ['封面大字', `${result.coverAndTitle?.coverText || ''}（备选 B：${pk.coverAbTest?.planB?.coverText || ''}）`],
            ['备选标题', (result.coverAndTitle?.titleFormulas || []).slice(0, 2).join(' / ')],
            ['首评置顶', pk.commentTraps?.[0]?.text || ''],
            ['推荐标签', [...(pk.tagMatrix?.broad || []), ...(pk.tagMatrix?.niche || []), ...(pk.tagMatrix?.longTail || [])].join(' ')]
          ]
        });
      }
    } else if (result) {
      // AI 制片单
      const dna = result.visualDna || {};
      blocks.push({
        type: 'kv',
        heading: '全片视觉定调与母图定妆词',
        items: [
          ['画风定位', dna.stylePositioning || ''],
          ['光影色调', dna.colorAndLighting || ''],
          ['角色锚点', dna.consistencyAnchor || ''],
          ['母图定妆词', dna.characterSheetPrompt || dna.stylePrefixZh || ''],
          ['成片组装', `${result.aiEditingGuide?.trimAdvice || ''} | 拟音：${(result.aiEditingGuide?.sfxKeywords || []).join(' / ')}`]
        ]
      });

      const list = compiledShots || result.shots || [];
      list.forEach((s, idx) => {
        const refIdx = Math.max(0, Math.min((Number(s.sourceFrameIndex) || idx + 1) - 1, loadedFrames.length - 1));
        blocks.push({
          type: 'shot',
          badge: `${s.shotNo || `镜头 ${idx + 1}`} · ${s.duration || ''}`,
          sub: `${s.role || ''} · ${s.compiledUiParams || s.genParams || ''}`,
          body: s.compiledPrompt || s.imagePromptZh || s.promptZh || '',
          extra: s.compiledMotion ? `运镜：${s.compiledMotion}` : '',
          img: loadedFrames[refIdx] || null
        });
      });
    }

    // 测量上下文
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = W;
    measureCanvas.height = 100;
    const mctx = measureCanvas.getContext('2d');

    function measureBlock(b) {
      if (b.type === 'header') {
        mctx.font = `800 30px ${FONT_STACK}`;
        const tLines = wrapTextLines(mctx, b.title, CONTENT_W - 44, 2);
        mctx.font = `500 20px ${FONT_STACK}`;
        const sLines = wrapTextLines(mctx, b.summary, CONTENT_W - 44, 3);
        const h = 44 + tLines.length * 40 + sLines.length * 30 + (b.palette?.length ? 52 : 16);
        return { ...b, tLines, sLines, height: h };
      }
      if (b.type === 'kv') {
        let h = 68;
        const rows = [];
        for (const [k, v] of b.items.filter((x) => x[1])) {
          mctx.font = `500 20px ${FONT_STACK}`;
          const vLines = wrapTextLines(mctx, v, CONTENT_W - 148, 8);
          rows.push({ k, vLines, rh: Math.max(30, vLines.length * 29) + 12 });
          h += Math.max(30, vLines.length * 29) + 12;
        }
        return { ...b, rows, height: h + 16 };
      }
      if (b.type === 'list') {
        let h = 66;
        const rows = [];
        mctx.font = `500 20px ${FONT_STACK}`;
        for (const it of b.items) {
          const lns = wrapTextLines(mctx, it, CONTENT_W - 44, 3);
          rows.push(lns);
          h += lns.length * 30 + 8;
        }
        return { ...b, rows, height: h + 16 };
      }
      // shot 卡片
      const textW = b.img ? CONTENT_W - 196 : CONTENT_W - 44;
      mctx.font = `600 18px ${FONT_STACK}`;
      const subLines = wrapTextLines(mctx, b.sub, textW, 2);
      mctx.font = `700 22px ${FONT_STACK}`;
      const bodyLines = wrapTextLines(mctx, b.body, textW, 12);
      mctx.font = `500 18px ${FONT_STACK}`;
      const extraLines = b.extra ? wrapTextLines(mctx, b.extra, textW, 4) : [];
      const textH = 44 + subLines.length * 26 + bodyLines.length * 33 + (extraLines.length ? extraLines.length * 26 + 10 : 0);
      const h = Math.max(b.img ? 186 : 120, textH + 28);
      return { ...b, subLines, bodyLines, extraLines, textW, height: h };
    }

    const measured = blocks.map(measureBlock);
    measureCanvas.width = 0;

    // 分页排布（每页总高严格 <= SPLIT_H）
    const pages = [];
    let curPage = [];
    let curH = PAD * 2 + 44;
    for (const mb of measured) {
      if (curPage.length > 0 && curH + mb.height + 18 > SPLIT_H) {
        pages.push({ blocks: curPage, height: curH });
        curPage = [];
        curH = PAD * 2 + 44;
      }
      curPage.push(mb);
      curH += mb.height + 18;
    }
    if (curPage.length > 0) pages.push({ blocks: curPage, height: curH });

    const accentColor = mode === 'live' ? '#C2410C' : '#6D28D9';

    for (let pi = 0; pi < pages.length; pi++) {
      const page = pages[pi];
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = page.height;
      const ctx = canvas.getContext('2d');

      // 温润纸感底色
      ctx.fillStyle = '#F7F7F5';
      ctx.fillRect(0, 0, W, page.height);

      let y = PAD;
      for (const b of page.blocks) {
        // 纯白卡片底
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(PAD, y, CONTENT_W, b.height, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.08)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (b.type === 'header') {
          let cy = y + 36;
          ctx.fillStyle = accentColor;
          ctx.font = `800 15px ${FONT_STACK}`;
          ctx.fillText(`VIRALFRAME 3.0 · ${mode === 'live' ? '手机拍摄通告单' : 'AI 复刻制片单'}${pages.length > 1 ? ` (${pi + 1}/${pages.length})` : ''}`, PAD + 22, cy);
          cy += 34;
          ctx.fillStyle = '#111827';
          ctx.font = `800 30px ${FONT_STACK}`;
          b.tLines.forEach((l) => {
            ctx.fillText(l, PAD + 22, cy);
            cy += 40;
          });
          ctx.fillStyle = '#4B5563';
          ctx.font = `500 20px ${FONT_STACK}`;
          b.sLines.forEach((l) => {
            ctx.fillText(l, PAD + 22, cy);
            cy += 30;
          });
          if (b.palette?.length) {
            let sx = PAD + 22;
            const swTotal = CONTENT_W - 44;
            const pctSum = b.palette.reduce((s, x) => s + x.pct, 0) || 100;
            b.palette.forEach((sw) => {
              const segW = Math.max(24, (sw.pct / pctSum) * swTotal);
              ctx.fillStyle = sw.hex;
              ctx.fillRect(sx, cy, segW, 18);
              sx += segW;
            });
          }
        } else if (b.type === 'kv') {
          let cy = y + 38;
          ctx.fillStyle = accentColor;
          ctx.font = `800 20px ${FONT_STACK}`;
          ctx.fillText(b.heading, PAD + 22, cy);
          cy += 32;
          for (const row of b.rows) {
            ctx.fillStyle = '#6B7280';
            ctx.font = `700 18px ${FONT_STACK}`;
            ctx.fillText(row.k, PAD + 22, cy);
            ctx.fillStyle = '#111827';
            ctx.font = `500 20px ${FONT_STACK}`;
            row.vLines.forEach((vl, vi) => {
              ctx.fillText(vl, PAD + 126, cy + vi * 29);
            });
            cy += row.rh;
          }
        } else if (b.type === 'list') {
          let cy = y + 38;
          ctx.fillStyle = accentColor;
          ctx.font = `800 20px ${FONT_STACK}`;
          ctx.fillText(b.heading, PAD + 22, cy);
          cy += 32;
          ctx.fillStyle = '#1F2937';
          ctx.font = `500 20px ${FONT_STACK}`;
          b.rows.forEach((lns) => {
            lns.forEach((ln) => {
              ctx.fillText(ln, PAD + 22, cy);
              cy += 30;
            });
            cy += 8;
          });
        } else if (b.type === 'shot') {
          const textX = b.img ? PAD + 174 : PAD + 22;
          if (b.img) {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(PAD + 18, y + 20, 140, 140, 12);
            ctx.clip();
            const sc = Math.max(140 / b.img.width, 140 / b.img.height);
            const dw = b.img.width * sc;
            const dh = b.img.height * sc;
            ctx.drawImage(b.img, PAD + 18 + (140 - dw) / 2, y + 20 + (140 - dh) / 2, dw, dh);
            ctx.restore();
          }
          let cy = y + 38;
          ctx.fillStyle = accentColor;
          ctx.font = `800 19px ${FONT_STACK}`;
          ctx.fillText(b.badge, textX, cy);
          cy += 26;
          ctx.fillStyle = '#6B7280';
          ctx.font = `600 18px ${FONT_STACK}`;
          b.subLines.forEach((l) => {
            ctx.fillText(l, textX, cy);
            cy += 26;
          });
          cy += 6;
          ctx.fillStyle = '#111827';
          ctx.font = `700 22px ${FONT_STACK}`;
          b.bodyLines.forEach((l) => {
            ctx.fillText(l, textX, cy);
            cy += 33;
          });
          if (b.extraLines?.length) {
            cy += 6;
            ctx.fillStyle = '#4B5563';
            ctx.font = `500 18px ${FONT_STACK}`;
            b.extraLines.forEach((l) => {
              ctx.fillText(l, textX, cy);
              cy += 26;
            });
          }
        }
        y += b.height + 18;
      }

      // 页脚水印
      ctx.fillStyle = '#9CA3AF';
      ctx.font = `500 15px ${FONT_STACK}`;
      ctx.fillText('由 ViralFrame 3.0 生成 · 存入手机相册即可单手照拍', PAD + 8, page.height - 22);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      canvas.width = 0;
      const suffix = pages.length > 1 ? `-p${pi + 1}` : '';
      triggerBlobDownload(blob, `viralframe-${mode === 'live' ? '拍摄通告单' : 'AI制片单'}${suffix}.png`);
    }
    return pages.length;
  }

  // ==================== 3. <12KB 单文件防 XSS 离线手机提词 HTML ====================
  function buildOfflineTeleprompterHtml(lines, title = 'ViralFrame 离线提词卡') {
    const safeLines = (Array.isArray(lines) ? lines : []).map((l, i) => ({
      section: String(l.section || `第 ${i + 1} 镜`),
      actionCue: String(l.actionCue || ''),
      spokenText: String(l.spokenText || '')
    }));
    const payload = { title: String(title || '离线提词卡'), lines: safeLines };
    // 红队防 XSS 铁律：写入 application/json 且将所有 < 转义为 \u003c，杜绝 </script> 逃逸
    const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline';"/>
<title>离线提词器</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#090C12;color:#F8FAFC;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;height:100vh;display:flex;flex-direction:column;overflow:hidden}
header{padding:10px 14px;background:#111622;border-bottom:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.title{font-size:14px;font-weight:700;color:#E2E8F0}
.seg{display:inline-flex;background:#090C12;padding:3px;border-radius:10px;gap:2px}
.seg button{border:none;background:transparent;color:#94A3B8;padding:5px 10px;border-radius:8px;font-size:12px;font-weight:700}
.seg button.on{background:#C2410C;color:#FFF}
#stage{flex:1;overflow-y:auto;padding:18vh 6vw 45vh;position:relative}
.guide{position:fixed;top:30%;left:0;right:0;height:2px;background:rgba(245,158,11,.45);pointer-events:none}
.card{margin-bottom:32px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.cue{font-size:15px;color:#38BDF8;font-weight:700;margin-bottom:10px}
.txt{font-weight:800;line-height:1.6;word-break:break-word}
.hl{background:rgba(250,204,21,.22);color:#FDE047;padding:0 4px;border-radius:6px}
.mirrored{transform:scaleX(-1)}
footer{padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:#111622;border-top:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
button.btn{border:1px solid rgba(255,255,255,.15);background:#1E293B;color:#FFF;padding:8px 14px;border-radius:10px;font-size:13px;font-weight:700}
button.btn.pri{background:#C2410C;border-color:transparent}
label{font-size:12px;color:#CBD5E1;display:inline-flex;align-items:center;gap:6px}
</style>
</head>
<body>
<header>
  <span class="title" id="tp-title"></span>
  <div class="seg">
    <button id="m-shot" class="on">逐镜拍</button>
    <button id="m-scroll">全篇滚屏</button>
  </div>
</header>
<div class="guide" id="g-line"></div>
<main id="stage"></main>
<footer>
  <button class="btn pri" id="act-btn">下一镜</button>
  <button class="btn" id="prev-btn">上一镜</button>
  <button class="btn" id="mir-btn">镜像</button>
  <label>字号<input id="fs" type="range" min="24" max="58" value="36"/></label>
  <label id="sp-wrap" style="display:none">速度<input id="sp" type="range" min="0.5" max="2.2" step="0.1" value="1"/></label>
</footer>
<script type="application/json" id="tp-data">${safeJson}</script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('tp-data').textContent || '{}');
  var lines = data.lines || [];
  var mode = 'shot', idx = 0, running = false, speed = 1, fontSize = 36, mirrored = false, raf = 0, last = 0;
  var stage = document.getElementById('stage');
  document.getElementById('tp-title').textContent = data.title || '离线提词器';

  function buildTextNodes(parent, raw){
    var re = /【([^】]+)】/g, pos = 0, m;
    while((m = re.exec(raw)) !== null){
      if(m.index > pos) parent.appendChild(document.createTextNode(raw.slice(pos, m.index)));
      var span = document.createElement('span');
      span.className = 'hl';
      span.textContent = m[1];
      parent.appendChild(span);
      pos = m.index + m[0].length;
    }
    if(pos < raw.length) parent.appendChild(document.createTextNode(raw.slice(pos)));
  }

  function render(){
    stage.textContent = '';
    stage.className = mirrored ? 'mirrored' : '';
    var list = mode === 'shot' ? (lines[idx] ? [lines[idx]] : []) : lines;
    list.forEach(function(item){
      var card = document.createElement('div');
      card.className = 'card';
      var cue = document.createElement('div');
      cue.className = 'cue';
      cue.textContent = (mode === 'shot' ? '['+(idx+1)+'/'+lines.length+'] ' : '') + item.section + (item.actionCue ? ' · ' + item.actionCue : '');
      var txt = document.createElement('div');
      txt.className = 'txt';
      txt.style.fontSize = fontSize + 'px';
      buildTextNodes(txt, item.spokenText);
      card.appendChild(cue);
      card.appendChild(txt);
      stage.appendChild(card);
    });
    document.getElementById('g-line').style.display = mode === 'scroll' ? 'block' : 'none';
    document.getElementById('sp-wrap').style.display = mode === 'scroll' ? 'inline-flex' : 'none';
    document.getElementById('prev-btn').style.display = mode === 'shot' ? 'inline-block' : 'none';
    document.getElementById('act-btn').textContent = mode === 'shot' ? (idx < lines.length - 1 ? '拍下一镜' : '从第1镜重拍') : (running ? '暂停滚屏' : '开始滚屏');
  }

  function tick(ts){
    if(!running) return;
    if(!last) last = ts;
    var dt = Math.min(80, ts - last) / 1000;
    last = ts;
    stage.scrollTop += dt * 52 * speed;
    if(stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 4){ running = false; render(); return; }
    raf = requestAnimationFrame(tick);
  }

  document.getElementById('m-shot').onclick = function(){ mode='shot'; running=false; cancelAnimationFrame(raf); this.className='on'; document.getElementById('m-scroll').className=''; render(); };
  document.getElementById('m-scroll').onclick = function(){ mode='scroll'; running=false; cancelAnimationFrame(raf); this.className='on'; document.getElementById('m-shot').className=''; stage.scrollTop=0; render(); };
  document.getElementById('act-btn').onclick = function(){
    if(mode === 'shot'){ idx = (idx + 1) % Math.max(1, lines.length); render(); }
    else { running = !running; last = 0; if(running) raf = requestAnimationFrame(tick); else cancelAnimationFrame(raf); render(); }
  };
  document.getElementById('prev-btn').onclick = function(){ idx = (idx - 1 + Math.max(1, lines.length)) % Math.max(1, lines.length); render(); };
  document.getElementById('mir-btn').onclick = function(){ mirrored = !mirrored; render(); };
  document.getElementById('fs').oninput = function(e){ fontSize = Number(e.target.value); render(); };
  document.getElementById('sp').oninput = function(e){ speed = Number(e.target.value); };
  render();
})();
</script>
</body>
</html>`;
  }

  function exportOfflineTeleprompterHtml(lines, title = 'ViralFrame离线提词卡') {
    const html = buildOfflineTeleprompterHtml(lines, title);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, `viralframe-手机离线提词器.html`);
    return html;
  }

  // ==================== 4. 剪映 UTF-8 BOM 标准 .srt 字幕草稿 ====================
  function fmtSrtTime(totalSec) {
    const ms = Math.max(0, Math.round(totalSec * 1000));
    const hh = String(Math.floor(ms / 3600000)).padStart(2, '0');
    const mm = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
    const ss = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
    const mmm = String(ms % 1000).padStart(3, '0');
    return `${hh}:${mm}:${ss},${mmm}`;
  }

  function buildSrtContent(lines) {
    const cues = [];
    let cursorSec = 0;

    (lines || []).forEach((l) => {
      const clean = String(l.spokenText || '').replace(/[【】]/g, '').trim();
      if (!clean) return;
      // 按中文标点切分为单行 <=14 字
      const rawChunks = clean.split(/[，。！？；、,!?;]+/).map((x) => x.trim()).filter(Boolean);
      const subLines = [];
      for (const ch of rawChunks) {
        if (ch.length <= 14) {
          subLines.push(ch);
        } else {
          for (let i = 0; i < ch.length; i += 13) {
            subLines.push(ch.slice(i, i + 13));
          }
        }
      }
      for (const s of subLines) {
        const dur = Math.max(0.8, Number((s.length / 4.2).toFixed(2)));
        cues.push({
          idx: cues.length + 1,
          start: fmtSrtTime(cursorSec),
          end: fmtSrtTime(cursorSec + dur),
          text: s
        });
        cursorSec += dur + 0.08;
      }
    });

    return cues.map((c) => `${c.idx}\n${c.start} --> ${c.end}\n${c.text}\n`).join('\n');
  }

  function exportSrtSubtitle(lines, filename = 'viralframe-剪映字幕草稿.srt') {
    const srt = buildSrtContent(lines);
    if (!srt) throw new Error('当前没有可导出的口播台词');
    const blob = new Blob(['\uFEFF' + srt], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    return srt;
  }

  // ==================== 5. 次级文本 / Markdown 报告导出 + 杂志级可打印项目简报 HTML ====================
  function exportMarkdownText(text, filename = 'viralframe-复刻手册.md') {
    const blob = new Blob(['\uFEFF' + String(text || '')], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, filename);
  }

  function exportPrintableBriefHtml({ mode, title, l0Facts, result, frames, audit, multiPlatform, deepDiagnosis, audioFacts }) {
    const escH = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmtSec = (sec) => {
      const n = Math.max(0, Math.floor(Number(sec) || 0));
      return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    };
    const paletteHtml = (l0Facts?.palette || [])
      .map((p) => `<div style="flex:${p.pct};background:${escH(p.hex)};height:28px;display:flex;align-items:center;justify-content:center;color:#fff;font:700 11px monospace;text-shadow:0 1px 2px #000">${escH(p.hex)}</div>`)
      .join('');
    const framesHtml = (frames || [])
      .slice(0, 6)
      .map((f, i) => `<figure style="margin:0"><img src="${escH(f.dataUrl)}" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px"/><figcaption style="font-size:11px;color:#64748B;margin-top:4px">镜头 ${String(i + 1).padStart(2, '0')} · ${escH(f.timeLabel)}${f.camMotion?.label ? ` · ${escH(f.camMotion.label)}` : ''}</figcaption></figure>`)
      .join('');

    // 5.0 6 模块深度爆款诊断书（全字段严格 escH 防 XSS，并兼容字符串/对象条目绝不出 [object Object]）
    const normBriefText = (item) => {
      if (item == null) return '';
      if (typeof item === 'string') return item.trim();
      if (typeof item === 'object') {
        const head = item.label || item.title || item.head || item.type || item.angle || item.slot || '';
        const body = item.keepRule || item.rewriteTemplate || item.detail || item.body || item.diffRule || item.text || item.desc || '';
        if (head && body) return `${head}：${body}`;
        return String(head || body || '').trim();
      }
      return String(item).trim();
    };
    let diagnosisHtml = '';
    if (deepDiagnosis && (deepDiagnosis.verdict || deepDiagnosis.coreEngine || (deepDiagnosis.shotEvidence || []).length)) {
      const d = deepDiagnosis;
      const hook3 = d.hook3s || {};
      const cmt = d.commentInsights || {};
      const pit = d.pitfallsAndAngles || {};
      const uncopy = Array.isArray(d.uncopyableBonus) ? d.uncopyableBonus.map(normBriefText).filter(Boolean) : [];
      const copySkel = Array.isArray(d.copyableSkeleton) ? d.copyableSkeleton.map(normBriefText).filter(Boolean) : [];
      const shotEv = Array.isArray(d.shotEvidence) ? d.shotEvidence : [];
      const traps = Array.isArray(d.conversionTraps) ? d.conversionTraps : [];
      const pitfalls = Array.isArray(pit.pitfalls) ? pit.pitfalls.map(normBriefText).filter(Boolean) : [];
      const angles = Array.isArray(pit.angles) ? pit.angles.map(normBriefText).filter(Boolean) : [];
      const locked30 = Array.isArray(d.lockedSkeleton30) ? d.lockedSkeleton30.map(normBriefText).filter(Boolean) : [];
      const mutated70 = Array.isArray(d.mutatedFlesh70) ? d.mutatedFlesh70.map(normBriefText).filter(Boolean) : [];

      diagnosisHtml = `
        <h2 style="font-size:16px;margin:22px 0 10px">6 模块反套话爆款深度诊断书${d.genreLabel || d.genreDetected ? `（${escH(d.genreLabel || d.genreDetected)}）` : ''}</h2>
        <div class="shot">
          <div class="sh"><strong>01 · 核心引擎与红利剥离</strong><span>不可抄红利 vs 素人必抄结构</span></div>
          ${d.verdict ? `<p style="margin:4px 0;font-weight:700;color:#111827">${escH(d.verdict)}</p>` : ''}
          ${d.coreEngine ? `<p style="margin:4px 0;font-size:13px;color:#334155"><b>底层增长引擎：</b>${escH(d.coreEngine)}</p>` : ''}
          <div class="diag-2col">
            <div class="diag-box"><b>不可抄红利（警惕幸存者偏差）</b><ul>${uncopy.map((x) => `<li>${escH(x)}</li>`).join('') || '<li>暂无显著不可抄红利</li>'}</ul></div>
            <div class="diag-box"><b>素人必抄结构（可迁移骨架）</b><ul>${copySkel.map((x) => `<li>${escH(x)}</li>`).join('') || '<li>见下方逐秒留存拆解</li>'}</ul></div>
          </div>
        </div>
        ${
          hook3.visual || hook3.audio || hook3.contrast
            ? `<div class="shot">
                <div class="sh"><strong>02 · 前 3 秒三轨解剖</strong><span>视觉奇观 / 听觉破冰 / 认知反差</span></div>
                <div class="diag-3col">
                  <div class="diag-box"><b>首帧视觉</b><p>${escH(hook3.visual || '-')}</p></div>
                  <div class="diag-box"><b>听觉破冰</b><p>${escH(hook3.audio || '-')}</p></div>
                  <div class="diag-box"><b>认知反差</b><p>${escH(hook3.contrast || '-')}</p></div>
                </div>
                ${hook3.whyWorks ? `<p style="margin:8px 0 0;font-size:12.5px;color:#475569"><b>留人机制：</b>${escH(hook3.whyWorks)}</p>` : ''}
              </div>`
            : ''
        }
        ${
          shotEv.length
            ? `<div class="shot">
                <div class="sh"><strong>03 · 逐秒留存与反事实拷问</strong><span>共 ${shotEv.length} 个关键节点</span></div>
                ${shotEv
                  .map(
                    (ev, i) => `
                  <div class="ev-row">
                    <div class="sh"><strong>镜 ${String(ev.shotIdx || i + 1).padStart(2, '0')} · ${escH(ev.timeRange || '')}</strong><span>${escH(ev.camMotion || '')}${ev.humanTrigger ? ` · 情绪开关：${escH(ev.humanTrigger)}` : ''}</span></div>
                    ${ev.quoteOrVisual ? `<p style="margin:3px 0;font-size:13px"><b>原片证词：</b>${escH(ev.quoteOrVisual)}</p>` : ''}
                    ${ev.antiScrollWhy ? `<p style="margin:3px 0;font-size:12.5px;color:#334155"><b>防划走机制：</b>${escH(ev.antiScrollWhy)}</p>` : ''}
                    ${ev.ifCutImpact ? `<p style="margin:3px 0;font-size:12.5px;color:#B91C1C"><b>反事实拷问（删掉此镜后果）：</b>${escH(ev.ifCutImpact)}</p>` : ''}
                  </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
        ${
          cmt.realTrigger || (cmt.sequelIdeas || []).length
            ? `<div class="shot">
                <div class="sh"><strong>04 · 评论区真相与续集选题</strong><span>情绪共鸣与用户缺口</span></div>
                ${cmt.realTrigger ? `<p style="margin:4px 0;font-size:13px"><b>真实引爆点：</b>${escH(cmt.realTrigger)}</p>` : ''}
                ${(cmt.audienceGaps || []).length ? `<p style="margin:4px 0;font-size:12.5px;color:#475569"><b>受众未满足缺口：</b>${cmt.audienceGaps.map((g) => escH(normBriefText(g))).join('；')}</p>` : ''}
                ${(cmt.sequelIdeas || []).length ? `<ul>${cmt.sequelIdeas.map((s) => `<li>${escH(normBriefText(s))}</li>`).join('')}</ul>` : ''}
              </div>`
            : ''
        }
        ${
          traps.length
            ? `<div class="shot">
                <div class="sh"><strong>05 · 赞/藏/评/转互动转化埋雷</strong></div>
                <ul>${traps.map((t) => `<li><b>${escH(typeof t === 'object' ? t.type || '互动设计' : '互动设计')}：</b>${escH(typeof t === 'object' ? t.detail || normBriefText(t) : normBriefText(t))}</li>`).join('')}</ul>
              </div>`
            : ''
        }
        ${
          pitfalls.length || angles.length || locked30.length || mutated70.length
            ? `<div class="shot">
                <div class="sh"><strong>06 · 翻车暗坑与防消重换切口</strong><span>30% 必留骨架 / 70% 必换血肉</span></div>
                <div class="diag-2col">
                  <div class="diag-box"><b>翻车暗坑预警</b><ul>${pitfalls.map((x) => `<li>${escH(x)}</li>`).join('') || '<li>注意规避原样照抄</li>'}</ul></div>
                  <div class="diag-box"><b>3 个防消重换切口</b><ul>${angles.map((x) => `<li>${escH(x)}</li>`).join('') || '<li>结合个人赛道切入</li>'}</ul></div>
                </div>
                ${
                  locked30.length || mutated70.length
                    ? `<p style="margin:8px 0 0;font-size:12.5px;color:#334155"><b>30% 必留骨架：</b>${locked30.map((x) => escH(x)).join(' / ')}<br/><b>70% 必换血肉：</b>${mutated70.map((x) => escH(x)).join(' / ')}</p>`
                    : ''
                }
              </div>`
            : ''
        }`;
    }

    // 5.0 端侧声学体检与带秒数逐字稿
    const rawTxList = audioFacts?.transcriptSegments || audioFacts?.transcript || audioFacts?.segments;
    const transcriptSegs = Array.isArray(rawTxList) ? rawTxList.filter((x) => x && String(x.text || '').trim()) : [];
    const transcriptHtml = transcriptSegs.length
      ? `<h2 style="font-size:16px;margin:22px 0 10px">原片时间轴逐字稿与声学线索</h2>
         <div class="shot">
           <div class="sh">
             <strong>带秒数逐字稿（共 ${transcriptSegs.length} 句）</strong>
             <span>${audioFacts?.ok ? `语声占比 ${Math.round((audioFacts.speechRatio || 0) * 100)}% · 停顿 ${(audioFacts.pauses || []).length} 处 · 节奏脉冲 ${Number(audioFacts.onsetPerSec || 0).toFixed(1)}/s` : '来自原片字幕 / 语音转写'}</span>
           </div>
           <div class="tx-list">
             ${transcriptSegs
               .map((seg) => `<div class="tx-item"><span class="tx-time">[${escH(fmtSec(seg.s))}]</span><span>${escH(seg.text)}</span></div>`)
               .join('')}
           </div>
         </div>`
      : '';

    const bodyRows =
      mode === 'ai'
        ? (result?.shots || [])
            .map(
              (s) => `
            <div class="shot">
              <div class="sh"><strong>${escH(s.shotNo)}</strong><span>${escH(s.duration)} · ${escH(s.role)}</span></div>
              <p><b>画面：</b>${escH(s.subjectAction)}｜<b>光影：</b>${escH(s.cameraAndLighting)}</p>
              <pre>【首帧词】${escH(s.imagePromptZh)}\n【运镜词】${escH(s.motionPromptZh)}</pre>
            </div>`
            )
            .join('')
        : (result?.scriptGuide?.lines || [])
            .map(
              (l) => `
            <div class="shot">
              <div class="sh"><strong>${escH(l.section)}</strong><span>动作：${escH(l.actionCue)}</span></div>
              <p style="font-size:15px;font-weight:700;color:#111827">${escH(l.spokenText)}</p>
            </div>`
            )
            .join('');

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"/>
<title>${escH(title || 'ViralFrame 制片简报')}</title>
<style>
@page{size:A4;margin:16mm}
*{box-sizing:border-box}
body{margin:0;padding:28px;background:#F7F7F5;color:#16181D;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.6}
.sheet{max-width:860px;margin:0 auto;background:#fff;padding:32px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.06)}
.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #E5E7EB;padding-bottom:16px;margin-bottom:20px}
.score{font-size:32px;font-weight:900;color:${mode === 'live' ? '#C2410C' : '#6D28D9'}}
.frames{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}
.palette{display:flex;border-radius:8px;overflow:hidden;margin:10px 0 18px}
.shot{padding:14px;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;margin-bottom:12px;page-break-inside:avoid}
.sh{display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;font-size:13px;color:#475569}
.diag-2col{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.diag-3col{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:8px}
.diag-box{background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;font-size:12.5px}
.diag-box ul{margin:6px 0 0;padding-left:16px}
.diag-box p{margin:4px 0 0;color:#334155}
.ev-row{background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;margin-top:8px}
.tx-list{display:flex;flex-direction:column;gap:4px;margin-top:6px;font-size:12.5px}
.tx-item{display:flex;gap:8px}
.tx-time{font-family:ui-monospace,monospace;color:#64748B;flex-shrink:0}
pre{white-space:pre-wrap;background:#111520;color:#F1F5F9;padding:12px;border-radius:10px;font-size:12.5px;line-height:1.6;margin:8px 0 0;font-family:inherit}
.btn{padding:8px 16px;border-radius:8px;border:none;background:#16181D;color:#fff;font-weight:700;cursor:pointer}
@media print{.no-print{display:none}body{background:#fff;padding:0}.sheet{box-shadow:none;padding:0}}
</style>
</head>
<body>
<div class="sheet">
  <div class="head">
    <div>
      <div style="font-size:12px;font-weight:700;color:#64748B">VIRALFRAME STUDIO 5.0 · 深度诊断与导演制片简报</div>
      <h1 style="margin:4px 0 6px;font-size:22px">${escH(title || '爆款复刻方案')}</h1>
      <div style="font-size:13px;color:#475569">${escH(deepDiagnosis?.verdict || result?.meta?.summary || result?.meta?.whyItWorks || '')}</div>
    </div>
    <div style="text-align:right">
      <div class="score">${audit?.totalScore ?? 85}<span style="font-size:13px;color:#94A3B8">/100</span></div>
      <div style="font-size:12px;color:#64748B">${escH(audit?.grade?.label || '')}</div>
      <button class="btn no-print" onclick="window.print()" style="margin-top:8px">打印 / 另存 PDF</button>
    </div>
  </div>
  <div class="palette">${paletteHtml}</div>
  <div class="frames">${framesHtml}</div>
  ${diagnosisHtml}
  ${transcriptHtml}
  <h2 style="font-size:16px;margin:22px 0 10px">${mode === 'ai' ? '逐镜提示词与运镜清单' : '逐段口播脚本与动作指导'}</h2>
  ${bodyRows}
  ${
    multiPlatform
      ? `<h2 style="font-size:16px;margin:20px 0 10px">多平台分发参考文案（抖音 / 小红书 / 视频号 / B站）</h2>
         <div class="shot"><strong>抖音：</strong>${escH(multiPlatform.douyin?.title)}<br/><strong>小红书：</strong>${escH(multiPlatform.xiaohongshu?.title)}<br/><strong>视频号：</strong>${escH(multiPlatform.channels?.title)}<br/><strong>B站章节：</strong><pre>${escH(multiPlatform.bilibili?.body)}</pre></div>`
      : ''
  }
</div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, `viralframe-深度诊断制片简报-${Date.now()}.html`);
    return html;
  }

  window.VF.exporters = {
    triggerBlobDownload,
    renderVerticalCoverCanvas,
    exportCoverPng,
    exportMobileProductionSheetPng,
    buildOfflineTeleprompterHtml,
    exportOfflineTeleprompterHtml,
    buildSrtContent,
    exportSrtSubtitle,
    exportMarkdownText,
    exportPrintableBriefHtml
  };
})();

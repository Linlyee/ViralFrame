/**
 * ViralFrame Studio 5.1 · 白日星河互动背景引擎 (Daylight Galaxy Engine)
 * - 专为亮色高质感主界面精调，同步完美适配暗色夜空模式（零依赖 · 100% 兼容 file://）
 * - 晨曦流动水彩云霞 + 分层景深宝石四角星芒 + 鼠标魔杖星尘拖尾 + 靠近柔连星轨微丝 + 长按白日星环 + 点击碎钻星雨
 * - 深度联动 Studio 5.1 业务态：首屏 100% 活力 / 工作台自动柔光退隐 / 拖视频星海旋涡 / 视频 5 色 DNA 自动映色
 * - 护栏：自动尊重 prefers-reduced-motion、后台标签页暂停零耗电、支持一键持久化开关
 */
(function () {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const REDUCED_MOTION = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 默认亮色宝石珠光色盘（白底剔透清亮、绝不发灰脏底）
  const PALETTE_PRESETS = {
    ai: [
      [124, 58, 237],   // 紫罗兰宝石
      [236, 72, 153],   // 晨曦玫瑰粉
      [245, 158, 11],   // 香槟碎金
      [56, 189, 248]    // 天青琉璃
    ],
    live: [
      [217, 119, 6],    // 暖阳琥珀金
      [244, 114, 182],  // 落樱柔粉
      [234, 179, 8],    // 银杏碎金
      [139, 92, 246]    // 丁香淡紫
    ],
    audit: [
      [217, 119, 6],    // 排雷琥珀
      [244, 63, 94],    // 警示玫瑰
      [124, 58, 237],   // 理性紫罗兰
      [14, 165, 233]    // 冰蓝校色
    ]
  };

  let interactiveEnabled = true;
  try {
    interactiveEnabled = localStorage.getItem('vf_bg_interactive') !== 'false';
  } catch {
    interactiveEnabled = true;
  }

  let currentMode = 'ai';       // 'ai' | 'live'
  let currentIntent = 'replicate'; // 'replicate' | 'audit'
  let currentPhase = 'IDLE';    // 'IDLE' | 'L0_SCANNING' | 'WORKBENCH'
  let customVideoPal = null;    // 若已抽帧，融入视频 5 色 DNA 的提亮珠光色
  let dragSwirl = 0;

  let targetPal = PALETTE_PRESETS.ai.map((c) => [...c]);
  let curPal = PALETTE_PRESETS.ai.map((c) => [...c]);

  let width = 0;
  let height = 0;
  let dpr = 1;
  let tick = 0;
  let rafId = null;
  let pageHidden = Boolean(document.hidden);

  const stars = [];
  const clouds = [];
  const dust = [];

  const mouse = {
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    vx: 0,
    vy: 0,
    active: false,
    down: false,
    downAt: 0,
    lastMoveAt: 0
  };

  function isDarkMode() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function syncHtmlFlag() {
    document.documentElement.setAttribute('data-bg-interactive', interactiveEnabled ? 'on' : 'off');
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length !== 6) return null;
    const n = parseInt(clean, 16);
    if (!Number.isFinite(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // 将视频 5 色 DNA 过暗或过灰的颜色提纯为亮色友好的珠光宝石色，防脏底
  function liftToJewelRgb(rgb, fallback) {
    if (!rgb) return [...fallback];
    const [r, g, b] = rgb;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    // 极暗或纯灰中性色与默认宝石色柔和混合，避免在瓷白底上画出灰斑
    if (luma < 52 || sat < 0.16) {
      return [
        Math.round(r * 0.28 + fallback[0] * 0.72),
        Math.round(g * 0.28 + fallback[1] * 0.72),
        Math.round(b * 0.28 + fallback[2] * 0.72)
      ];
    }
    // 柔和提亮保通透
    return [
      Math.min(248, Math.round(r * 0.72 + fallback[0] * 0.28)),
      Math.min(248, Math.round(g * 0.72 + fallback[1] * 0.28)),
      Math.min(248, Math.round(b * 0.72 + fallback[2] * 0.28))
    ];
  }

  function recomputeTargetPalette() {
    const base = currentPhase === 'IDLE' && currentIntent === 'audit'
      ? PALETTE_PRESETS.audit
      : currentMode === 'live'
        ? PALETTE_PRESETS.live
        : PALETTE_PRESETS.ai;

    if (customVideoPal && customVideoPal.length && currentPhase !== 'IDLE') {
      targetPal = base.map((fb, idx) => liftToJewelRgb(customVideoPal[idx % customVideoPal.length], fb));
    } else {
      targetPal = base.map((c) => [...c]);
    }
  }

  function initEntities() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isNarrow = width < 768;
    const starCount = isNarrow ? 30 : 48;
    stars.length = 0;
    for (let i = 0; i < starCount; i++) {
      const big = i < (isNarrow ? 8 : 13);
      const mid = i >= (isNarrow ? 8 : 13) && i < (isNarrow ? 19 : 31);
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        rx: 0,
        ry: 0,
        vx: (Math.random() - 0.5) * (big ? 0.20 : 0.30),
        vy: -0.06 - Math.random() * 0.18,
        size: big ? 8.5 + Math.random() * 7.5 : mid ? 4.2 + Math.random() * 4.2 : 2.1 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        twinkleSpd: 0.016 + Math.random() * 0.028,
        angle: Math.random() * Math.PI,
        vAngle: (Math.random() - 0.5) * 0.007,
        slot: i % 4,
        depth: big ? 1.0 : mid ? 0.72 : 0.45,
        boost: 0
      });
    }

    clouds.length = 0;
    const cloudCount = isNarrow ? 3 : 5;
    for (let i = 0; i < cloudCount; i++) {
      clouds.push({
        x: width * (0.14 + (i / Math.max(1, cloudCount - 1)) * 0.72),
        y: height * (0.20 + (i % 3) * 0.28),
        vx: (Math.random() - 0.5) * 0.30,
        vy: (Math.random() - 0.5) * 0.22,
        rx: (isNarrow ? 180 : 250) + Math.random() * 170,
        ry: (isNarrow ? 120 : 155) + Math.random() * 120,
        angle: Math.random() * Math.PI,
        vAngle: (Math.random() - 0.5) * 0.0022,
        slot: i % 4,
        phase: i * 1.4
      });
    }
  }

  function drawSparkleStar(x, y, size, angle, col, alpha, dark) {
    if (alpha <= 0.012 || size <= 0.55) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // 柔和珠光外晕
    const haloR = size * 2.35;
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    halo.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${alpha * (dark ? 0.52 : 0.33)})`);
    halo.addColorStop(0.5, `rgba(${col[0]},${col[1]},${col[2]},${alpha * (dark ? 0.15 : 0.085)})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();

    // 精雕凹曲四角菱星
    const rInner = size * 0.19;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2;
      const a1 = a0 + Math.PI / 4;
      const ox = Math.cos(a0) * size;
      const oy = Math.sin(a0) * size;
      const ix = Math.cos(a1) * rInner;
      const iy = Math.sin(a1) * rInner;
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.quadraticCurveTo(0, 0, ox, oy);
      ctx.quadraticCurveTo(0, 0, ix, iy);
    }
    ctx.closePath();

    ctx.fillStyle = dark
      ? `rgba(255,255,255,${Math.min(1, alpha * 1.08)})`
      : `rgba(${col[0]},${col[1]},${col[2]},${Math.min(0.9, alpha * 0.92)})`;
    ctx.fill();

    // 碎钻纯白芯点
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.85, size * 0.17), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, alpha * 1.18)})`;
    ctx.fill();
    ctx.restore();
  }

  function spawnMagicDust(x, y, count = 2, burst = false) {
    if (!interactiveEnabled || REDUCED_MOTION) return;
    const scale = currentPhase === 'WORKBENCH' ? 0.65 : 1;
    const n = Math.max(1, Math.round(count * scale));
    for (let i = 0; i < n; i++) {
      const ang = burst
        ? (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.42
        : Math.random() * Math.PI * 2;
      const spd = burst ? 1.5 + Math.random() * 3.4 : 0.28 + Math.random() * 1.0;
      dust.push({
        x: x + (Math.random() - 0.5) * (burst ? 10 : 18),
        y: y + (Math.random() - 0.5) * (burst ? 10 : 18),
        vx: Math.cos(ang) * spd + (burst ? 0 : mouse.vx * 0.13),
        vy: Math.sin(ang) * spd - (burst ? 0.25 : 0.42) + (burst ? 0 : mouse.vy * 0.13),
        size: burst ? 3.2 + Math.random() * 5.8 : 2.2 + Math.random() * 4.2,
        life: 1,
        decay: burst ? 0.015 + Math.random() * 0.012 : 0.022 + Math.random() * 0.014,
        angle: Math.random() * Math.PI,
        vAngle: (Math.random() - 0.5) * 0.085,
        slot: Math.floor(Math.random() * 4),
        isStar: Math.random() > 0.24
      });
    }
    if (dust.length > 180) dust.splice(0, dust.length - 180);
  }

  function drawStaticBackdrop() {
    ctx.clearRect(0, 0, width, height);
    if (!interactiveEnabled) return;
    const dark = isDarkMode();
    const pal = targetPal;
    for (const cl of clouds) {
      const col = pal[cl.slot];
      const baseA = dark ? 0.12 : 0.085;
      ctx.save();
      ctx.translate(cl.x, cl.y);
      ctx.rotate(cl.angle);
      ctx.scale(1, cl.ry / cl.rx);
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, cl.rx);
      grad.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${baseA})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, cl.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const s of stars) {
      drawSparkleStar(s.x, s.y, s.size, s.angle, pal[s.slot], dark ? 0.72 : 0.60, dark);
    }
  }

  function renderFrame() {
    if (!interactiveEnabled || pageHidden) {
      rafId = null;
      return;
    }

    tick++;
    const now = performance.now();
    // 工作台高专注阅读时，若鼠标静止超 3 秒，隔帧渲染节能降耗
    const isCalmWorkbench = currentPhase === 'WORKBENCH' && !mouse.down && dragSwirl < 0.02 && dust.length === 0 && now - mouse.lastMoveAt > 3000;
    if (isCalmWorkbench && tick % 2 === 1) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    // 平滑色盘插值
    for (let i = 0; i < 4; i++) {
      for (let c = 0; c < 3; c++) {
        curPal[i][c] += (targetPal[i][c] - curPal[i][c]) * 0.055;
      }
    }
    const pal = curPal.map((rgb) => rgb.map(Math.round));

    const prevX = mouse.x;
    const prevY = mouse.y;
    mouse.x += (mouse.tx - mouse.x) * 0.15;
    mouse.y += (mouse.ty - mouse.y) * 0.15;
    mouse.vx = mouse.x - prevX;
    mouse.vy = mouse.y - prevY;

    const speed = Math.hypot(mouse.vx, mouse.vy);
    if (mouse.active && speed > 1.6) {
      spawnMagicDust(mouse.x, mouse.y, speed > 10 ? 2 : 1, false);
    }
    if (tick % 24 === 0 && currentPhase !== 'WORKBENCH') {
      spawnMagicDust(Math.random() * width, Math.random() * height, 1, false);
    }

    const dark = isDarkMode();
    const cx = width * 0.5;
    const cy = height * 0.5;
    const parX = mouse.active ? (mouse.x - cx) * 0.04 : 0;
    const parY = mouse.active ? (mouse.y - cy) * 0.04 : 0;

    ctx.clearRect(0, 0, width, height);

    // 1. 晨曦水彩柔光云霞（低饱和珠光薄雾）
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      cl.angle += cl.vAngle;
      if (mouse.active) {
        const dx = cl.x - mouse.x;
        const dy = cl.y - mouse.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 360) {
          const push = (1 - dist / 360) * (mouse.down ? -0.75 : 0.38);
          cl.vx += (dx / dist) * push + mouse.vx * 0.012;
          cl.vy += (dy / dist) * push + mouse.vy * 0.012;
        }
      }
      if (dragSwirl > 0.02) {
        cl.vx += (cx - cl.x) * 0.0007 * dragSwirl;
        cl.vy += (cy - cl.y) * 0.0007 * dragSwirl;
      }
      cl.vx = cl.vx * 0.982 + Math.sin(tick * 0.0045 + cl.phase) * 0.022;
      cl.vy = cl.vy * 0.982 + Math.cos(tick * 0.004 + cl.phase) * 0.018;
      cl.x += cl.vx;
      cl.y += cl.vy;
      if (cl.x < -160) cl.x = width + 140;
      if (cl.x > width + 160) cl.x = -140;
      if (cl.y < -160) cl.y = height + 140;
      if (cl.y > height + 160) cl.y = -140;

      const col = pal[cl.slot];
      const baseA = dark ? 0.13 : 0.095;
      ctx.save();
      ctx.translate(cl.x, cl.y);
      ctx.rotate(cl.angle);
      ctx.scale(1, cl.ry / cl.rx);
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, cl.rx);
      grad.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${baseA})`);
      grad.addColorStop(0.55, `rgba(${col[0]},${col[1]},${col[2]},${baseA * 0.40})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, cl.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 光标极轻珠光伴随氛围
    if (mouse.active) {
      const mg = ctx.createRadialGradient(mouse.x, mouse.y, 6, mouse.x, mouse.y, 240);
      mg.addColorStop(0, `rgba(${pal[0][0]},${pal[0][1]},${pal[0][2]},${dark ? 0.15 : 0.085})`);
      mg.addColorStop(0.55, `rgba(${pal[1][0]},${pal[1][1]},${pal[1][2]},${dark ? 0.065 : 0.038})`);
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, width, height);
    }

    // 3. 分层景深宝石星芒更新
    const driftScale = currentPhase === 'WORKBENCH' ? 0.55 : 1;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.phase += s.twinkleSpd * driftScale;
      s.angle += s.vAngle;

      if (dragSwirl > 0.02) {
        const dx = cx - s.x;
        const dy = cy - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const desired = 165 + (i % 6) * 30;
        s.vx += (dx / d) * (d - desired) * 0.0024 * dragSwirl + (-dy / d) * 0.34 * dragSwirl;
        s.vy += (dy / d) * (d - desired) * 0.0024 * dragSwirl + (dx / d) * 0.34 * dragSwirl;
        s.boost = Math.min(1, s.boost + 0.08);
      }

      if (mouse.active) {
        const dx = s.x - mouse.x;
        const dy = s.y - mouse.y;
        const d = Math.hypot(dx, dy) || 1;
        if (mouse.down && d < 340) {
          // 长按：白日星环绕光标柔美旋转
          const orbitR = 72 + (i % 5) * 24;
          s.vx -= (dx / d) * (d - orbitR) * 0.0026 - (dy / d) * 0.13;
          s.vy -= (dy / d) * (d - orbitR) * 0.0026 + (dx / d) * 0.13;
          s.boost = Math.min(1, s.boost + 0.09);
        } else if (d < 185) {
          const rt = 1 - d / 185;
          s.vx += mouse.vx * rt * 0.030 + (dx / d) * rt * 0.15;
          s.vy += mouse.vy * rt * 0.030 + (dy / d) * rt * 0.15;
          s.vAngle += mouse.vx * 0.00045 * rt;
          s.boost = Math.min(1, s.boost + rt * 0.16);
        }
      }

      s.vx = s.vx * 0.966 + Math.sin(tick * 0.006 + i) * 0.0045;
      s.vy = s.vy * 0.966 - 0.0045 * driftScale;
      s.vAngle *= 0.97;
      s.boost *= 0.94;
      s.x += s.vx;
      s.y += s.vy;

      if (s.x < -30) s.x = width + 20;
      if (s.x > width + 30) s.x = -20;
      if (s.y < -30) {
        s.y = height + 20;
        s.x = Math.random() * width;
      }
      if (s.y > height + 30) s.y = -20;

      s.rx = s.x - parX * s.depth;
      s.ry = s.y - parY * s.depth;
    }

    // 4. 光标附近星芒柔连星轨微丝
    if (mouse.active) {
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        if (a.boost < 0.18) continue;
        for (let j = i + 1; j < stars.length; j++) {
          const b = stars[j];
          if (b.boost < 0.15) continue;
          const dist = Math.hypot(a.rx - b.rx, a.ry - b.ry);
          if (dist < 140) {
            const col = pal[a.slot];
            const al = (1 - dist / 140) * Math.min(a.boost, b.boost) * (dark ? 0.40 : 0.28);
            ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${al})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(a.rx, a.ry);
            ctx.lineTo(b.rx, b.ry);
            ctx.stroke();
          }
        }
      }
    }

    // 5. 绘制每颗呼吸星芒
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(s.phase));
      const sz = s.size * (0.85 + twinkle * 0.24 + s.boost * 0.46);
      const al = Math.min(1, twinkle * (dark ? 0.90 : 0.76) + s.boost * 0.34);
      drawSparkleStar(s.rx, s.ry, sz, s.angle, pal[s.slot], al, dark);
    }

    // 6. 绘制魔杖星尘与点击星雨
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.965;
      p.vy = p.vy * 0.965 - 0.012;
      p.angle += p.vAngle;
      p.life -= p.decay;
      if (p.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      const col = pal[p.slot];
      if (p.isStar) {
        drawSparkleStar(p.x, p.y, p.size * (0.4 + p.life * 0.72), p.angle, col, p.life * (dark ? 0.92 : 0.84), dark);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.size * 0.34 * p.life), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${p.life * 0.62})`;
        ctx.fill();
      }
    }

    rafId = requestAnimationFrame(renderFrame);
  }

  function startLoop() {
    if (!interactiveEnabled) {
      ctx.clearRect(0, 0, width, height);
      return;
    }
    if (REDUCED_MOTION) {
      drawStaticBackdrop();
      return;
    }
    if (!rafId && !pageHidden) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // ==================== 全局事件监听 ====================
  window.addEventListener('resize', () => {
    initEntities();
    if (REDUCED_MOTION) drawStaticBackdrop();
  });

  window.addEventListener('pointermove', (e) => {
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    if (!mouse.active) {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    }
    mouse.active = true;
    mouse.lastMoveAt = performance.now();
  }, { passive: true });

  window.addEventListener('pointerleave', () => {
    mouse.active = false;
    mouse.down = false;
  });

  window.addEventListener('pointerdown', (e) => {
    mouse.down = true;
    mouse.downAt = performance.now();
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    mouse.active = true;
    mouse.lastMoveAt = performance.now();
    // 避开输入框打字与滚动条，在空白处或卡片外轻点绽放星雨
    const tag = e.target?.tagName || '';
    if (interactiveEnabled && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      spawnMagicDust(e.clientX, e.clientY, 12, true);
    }
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    if (mouse.down && performance.now() - mouse.downAt > 240 && interactiveEnabled) {
      spawnMagicDust(e.clientX, e.clientY, 18, true);
    }
    mouse.down = false;
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    pageHidden = Boolean(document.hidden);
    if (pageHidden) stopLoop();
    else startLoop();
  });

  // 初始化
  initEntities();
  mouse.x = mouse.tx = width * 0.5;
  mouse.y = mouse.ty = height * 0.35;
  syncHtmlFlag();
  recomputeTargetPalette();
  startLoop();

  window.ViralFrameCanvas = {
    setMode(mode) {
      currentMode = mode === 'live' ? 'live' : 'ai';
      recomputeTargetPalette();
      if (interactiveEnabled) {
        spawnMagicDust(mouse.active ? mouse.x : width * 0.5, mouse.active ? mouse.y : height * 0.3, 14, true);
      }
    },
    setIntent(intent) {
      currentIntent = intent === 'audit' ? 'audit' : 'replicate';
      recomputeTargetPalette();
      if (interactiveEnabled) {
        spawnMagicDust(width * 0.5, height * 0.32, 12, true);
      }
    },
    setPhase(phase) {
      currentPhase = phase || 'IDLE';
      if (currentPhase === 'IDLE') customVideoPal = null;
      recomputeTargetPalette();
      if (REDUCED_MOTION) drawStaticBackdrop();
    },
    setPaletteFromVideo(paletteArr) {
      if (Array.isArray(paletteArr) && paletteArr.length) {
        const parsed = paletteArr.map((p) => hexToRgb(typeof p === 'string' ? p : p?.hex)).filter(Boolean);
        customVideoPal = parsed.length ? parsed : null;
      } else {
        customVideoPal = null;
      }
      recomputeTargetPalette();
      if (REDUCED_MOTION) drawStaticBackdrop();
    },
    setDragSwirl(active) {
      dragSwirl = active ? 1 : 0;
      if (!active && interactiveEnabled) {
        spawnMagicDust(width * 0.5, height * 0.45, 22, true);
      }
    },
    toggleInteractive() {
      interactiveEnabled = !interactiveEnabled;
      try {
        localStorage.setItem('vf_bg_interactive', String(interactiveEnabled));
      } catch {
        // ignore
      }
      syncHtmlFlag();
      if (interactiveEnabled) {
        startLoop();
        spawnMagicDust(width * 0.5, height * 0.36, 16, true);
      } else {
        stopLoop();
        ctx.clearRect(0, 0, width, height);
      }
      return interactiveEnabled;
    },
    isInteractive() {
      return interactiveEnabled;
    },
    triggerShutter(x, y) {
      if (!interactiveEnabled) return;
      spawnMagicDust(x || width * 0.5, y || height * 0.35, 16, true);
    }
  };
})();

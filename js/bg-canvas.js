/**
 * ViralFrame · Interactive Director's Canvas Background
 * 磁性导演取景网格 + 胶片微光浮动框 + 点击快门对焦涟漪 + 双路线流体环境光斑
 */
(function () {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);
  let interactiveEnabled = localStorage.getItem('vf_bg_interactive') !== 'false';
  let currentMode = 'live'; // 'live' (实拍路线-琥珀蓝) | 'ai' (AI生成路线-极光紫青)
  let animId = null;

  const mouse = {
    x: width * 0.5,
    y: height * 0.35,
    targetX: width * 0.5,
    targetY: height * 0.35,
    active: false,
    radius: 170
  };

  // 点击快门对焦波纹列表
  const ripples = [];

  // 漂浮的胶片取景框元素
  const filmFrames = [];
  const FRAME_COUNT = 11;

  function initFilmFrames() {
    filmFrames.length = 0;
    for (let i = 0; i < FRAME_COUNT; i++) {
      filmFrames.push({
        x: Math.random() * width,
        y: Math.random() * height,
        w: 44 + Math.random() * 56,
        h: 28 + Math.random() * 36,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        angle: (Math.random() - 0.5) * 0.4,
        vAngle: (Math.random() - 0.5) * 0.002,
        alpha: 0.08 + Math.random() * 0.12,
        ratioText: ['16:9', '9:16', '24FPS', '4K', 'CU', 'POV', 'REC'][i % 7]
      });
    }
  }

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }

  window.addEventListener('resize', resize);

  window.addEventListener('mousemove', (e) => {
    mouse.targetX = e.clientX;
    mouse.targetY = e.clientY;
    mouse.active = true;
  });

  window.addEventListener('mouseleave', () => {
    mouse.active = false;
  });

  // 点击空白或任何区域产生导演快门对焦波纹
  window.addEventListener('pointerdown', (e) => {
    if (!interactiveEnabled) return;
    ripples.push({
      x: e.clientX,
      y: e.clientY,
      r: 8,
      maxR: 150,
      alpha: 0.55
    });
  });

  initFilmFrames();

  function isDarkMode() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  // 绘制镜头取景器四角准星
  function drawCornerBrackets(x, y, w, h, len, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    // 左上
    ctx.moveTo(x, y + len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + len, y);
    // 右上
    ctx.moveTo(x + w - len, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + len);
    // 右下
    ctx.moveTo(x + w, y + h - len);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - len, y + h);
    // 左下
    ctx.moveTo(x + len, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + h - len);
    ctx.stroke();
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    const dark = isDarkMode();
    const isAI = currentMode === 'ai';

    // 平滑跟随鼠标
    mouse.x += (mouse.targetX - mouse.x) * 0.12;
    mouse.y += (mouse.targetY - mouse.y) * 0.12;

    // 1. 绘制环境流体光球（随鼠标微动 & 随实拍/AI路线变色）
    if (interactiveEnabled) {
      const grad1 = ctx.createRadialGradient(
        mouse.x,
        mouse.y,
        10,
        mouse.x,
        mouse.y,
        360
      );
      if (isAI) {
        grad1.addColorStop(0, dark ? 'rgba(139, 92, 246, 0.16)' : 'rgba(139, 92, 246, 0.11)');
        grad1.addColorStop(0.5, dark ? 'rgba(6, 182, 212, 0.08)' : 'rgba(6, 182, 212, 0.06)');
        grad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        grad1.addColorStop(0, dark ? 'rgba(245, 158, 11, 0.15)' : 'rgba(245, 158, 11, 0.10)');
        grad1.addColorStop(0.5, dark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.06)');
        grad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. 绘制磁性点阵网格（Interactive Magnetic Dot-Grid）
    const spacing = 38;
    const cols = Math.ceil(width / spacing);
    const rows = Math.ceil(height / spacing);
    const baseDotColor = dark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.11)';
    const accentRGB = isAI ? '139, 92, 246' : '245, 158, 11';

    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        let px = c * spacing;
        let py = r * spacing;
        let size = 1.35;
        let highlighted = false;
        let distRatio = 0;

        if (interactiveEnabled && mouse.active) {
          const dx = px - mouse.x;
          const dy = py - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < mouse.radius && dist > 0.1) {
            highlighted = true;
            distRatio = 1 - dist / mouse.radius;
            // 磁性呼吸推拉位移
            const push = Math.sin(distRatio * Math.PI) * 9;
            px += (dx / dist) * push;
            py += (dy / dist) * push;
            size = 1.35 + distRatio * 2.2;
          }
        }

        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        if (highlighted) {
          ctx.fillStyle = `rgba(${accentRGB}, ${0.22 + distRatio * 0.55})`;
        } else {
          ctx.fillStyle = baseDotColor;
        }
        ctx.fill();
      }
    }

    // 3. 绘制漂浮的微光导演取景框（Floating Viewfinder Frames）
    if (interactiveEnabled) {
      for (let i = 0; i < filmFrames.length; i++) {
        const f = filmFrames[i];
        f.x += f.vx;
        f.y += f.vy;
        f.angle += f.vAngle;

        // 鼠标靠近时轻微排开
        if (mouse.active) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 180 && d > 1) {
            f.x += (dx / d) * 0.7;
            f.y += (dy / d) * 0.7;
          }
        }

        if (f.x < -80) f.x = width + 60;
        if (f.x > width + 80) f.x = -60;
        if (f.y < -80) f.y = height + 60;
        if (f.y > height + 80) f.y = -60;

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);

        const frameColor = dark
          ? `rgba(${accentRGB}, ${f.alpha * 1.4})`
          : `rgba(15, 23, 42, ${f.alpha * 0.95})`;

        drawCornerBrackets(-f.w / 2, -f.h / 2, f.w, f.h, 7, frameColor);

        // 取景框中心小十字与画幅标识
        ctx.fillStyle = frameColor;
        ctx.font = '600 9px "Inter", system-ui, sans-serif';
        ctx.fillText(f.ratioText, -f.w / 2 + 5, f.h / 2 - 5);

        ctx.restore();
      }
    }

    // 4. 绘制点击快门对焦涟漪（Focus Shutter Ripples）
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 3.6;
      rp.alpha *= 0.94;

      ctx.save();
      // 外圈快门光环
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${accentRGB}, ${rp.alpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 对焦四角框随涟漪扩散
      const boxSize = Math.min(rp.r * 1.2, 64);
      drawCornerBrackets(
        rp.x - boxSize / 2,
        rp.y - boxSize / 2,
        boxSize,
        boxSize,
        9,
        `rgba(${accentRGB}, ${rp.alpha * 1.1})`
      );
      ctx.restore();

      if (rp.alpha < 0.02 || rp.r >= rp.maxR) {
        ripples.splice(i, 1);
      }
    }

    animId = requestAnimationFrame(render);
  }

  render();

  // 暴露全局控制器供应用层切换路线或开关互动
  window.ViralFrameCanvas = {
    setMode(mode) {
      currentMode = mode === 'AI 生成路线' || mode === 'ai' ? 'ai' : 'live';
      // 触发一圈中心脉冲波纹反馈
      if (interactiveEnabled) {
        ripples.push({
          x: mouse.x || width * 0.5,
          y: mouse.y || height * 0.35,
          r: 12,
          maxR: 220,
          alpha: 0.6
        });
      }
    },
    toggleInteractive() {
      interactiveEnabled = !interactiveEnabled;
      localStorage.setItem('vf_bg_interactive', String(interactiveEnabled));
      return interactiveEnabled;
    },
    isInteractive() {
      return interactiveEnabled;
    },
    triggerShutter(x, y) {
      if (!interactiveEnabled) return;
      ripples.push({
        x: x || width * 0.5,
        y: y || height * 0.35,
        r: 10,
        maxR: 190,
        alpha: 0.65
      });
    }
  };
})();

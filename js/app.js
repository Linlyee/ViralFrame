/**
 * ViralFrame Studio 5.0 · 全链路音画双觉与深度推理导演工作台主控制器
 * - 极简首屏（账号视角胶囊 + 4 类视频热插拔透镜 + 折叠热评线索）-> L0 二分真切镜 + 1×3 动势三连条 + 异步声学波形与同 Key ASR
 * - 流式接力 2-Pass 管线（Pass 1 流式直出 6 模块反套话诊断书 -> 独立 pass2AbortCtrl + txId 竞态隔离后台静默编译生产台）
 * - Gemini <=12MB 原生视频直传（失败无感回退拼条）+ Ask Director 侧边抽屉（快捷键 A + Diff 卡一键回写 & 1.2s 绿闪 + Undo）
 * - 混合五维爆款雷达（真实 L0 基准 + AI 毒舌复诊 & 逐句替换）+ 4 平台 AI 原生改写 + 存档库 2~4 条多爆款横向对比矩阵
 * - 零构建纯静态，严禁 ES Module，100% 兼容 file://
 */
(function () {
  const {
    state,
    saveCreatorDna,
    hasCreatorDna,
    setFastSinglePass,
    abortPass2,
    pushUndoSnapshot,
    undo,
    redo,
    compileShotPrompt,
    applyLiveShellInstant,
    estimateFullScriptTiming
  } = window.VF.store;
  const media = window.VF.media;
  const llm = window.VF.llm;
  const storage = window.VF.storage;
  const compliance = window.VF.compliance;
  const exporters = window.VF.exporters;
  const prompts = window.VF.prompts;
  const viralScore = window.VF.viralScore;
  const cmdPalette = window.VF.cmdPalette;
  const viewDiagnosis = window.VF.viewDiagnosis;
  const ico = window.VF.icon;

  const DEMO_ARCHIVE_IDS = {
    ai_guofeng_tea: 500001,
    ai_cyber_rain: 500002,
    live_koubo_pro: 500003,
    live_desk_demo: 500004
  };
  const GEMINI_MAX_BYTES = llm.GEMINI_NATIVE_MAX_BYTES || 12 * 1024 * 1024;

  let archiveTab = 'projects';
  let saveDebounceTimer = null;
  let shellRafId = null;
  let coverDrag = null;
  let isComposing = false;
  let tpRafId = null;
  let tpLastTs = 0;
  let tpCdTimer = null;
  let audioAbortCtrl = null;
  let currentCompareProjects = [];
  let activeSideDrawerKind = ''; // 'publish' | 'cover' | 'director'
  let currentProjectMeta = { starred: false, createdAt: 0 };
  let activeToastTimer = null;
  let activeToastRemoveTimer = null;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtSecMMSS(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function showToast(msg) {
    const wrap = document.getElementById('toast-wrap');
    if (!wrap) return;
    clearTimeout(activeToastTimer);
    clearTimeout(activeToastRemoveTimer);

    // 同一时间最多保留 1 条最新 Toast，避免连点时底部叠罗汉遮挡内容
    let el = wrap.querySelector('.vf-toast');
    wrap.querySelectorAll('.vf-toast').forEach((node) => {
      if (node !== el) node.remove();
    });

    if (!el) {
      el = document.createElement('div');
      el.className = 'vf-toast';
      el.textContent = msg;
      wrap.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
    } else {
      el.textContent = msg;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
    }

    activeToastTimer = setTimeout(() => {
      el.classList.remove('show');
      activeToastRemoveTimer = setTimeout(() => {
        if (el.parentNode) el.remove();
      }, 220);
    }, 2400);
  }

  function copyWithFeedback(text, btn, toastMsg = '已复制到剪贴板') {
    if (!text) return;
    const finish = () => {
      showToast(toastMsg);
      if (btn) {
        const orig = btn.innerHTML;
        btn.classList.add('copied');
        btn.innerHTML = `${ico('check', 13)} 已复制`;
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.innerHTML = orig;
        }, 1200);
      }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(finish).catch(() => {
        fallbackCopy(text);
        finish();
      });
    } else {
      fallbackCopy(text);
      finish();
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch {
      // ignore
    }
    ta.remove();
  }

  function containsUrl(text) {
    return /https?:\/\/[^\s]+/i.test(text || '');
  }

  function getTranscriptSegments(af = state.audioFacts) {
    if (!af || typeof af !== 'object') return [];
    const list = af.transcriptSegments || af.transcript || af.segments;
    return Array.isArray(list) ? list.filter((x) => x && String(x.text || '').trim()) : [];
  }

  function setTranscriptSegments(af, segs) {
    const clean = (Array.isArray(segs) ? segs : [])
      .map((x) => ({
        s: Number(x.s ?? x.start ?? 0),
        e: Number(x.e ?? x.end ?? (Number(x.s ?? x.start ?? 0) + 2)),
        text: String(x.text || '').trim(),
        src: x.src || 'subtitle'
      }))
      .filter((x) => x.text);
    const target = af && typeof af === 'object' ? af : { ok: false };
    target.transcriptSegments = clean;
    target.transcript = clean;
    target.segments = clean;
    target.transcriptText = clean.map((x) => `[${fmtSecMMSS(x.s)}] ${x.text}`).join('\n');
    return target;
  }

  function setVideoPreviewUrl(url, isObj = false) {
    if (state.isObjectUrl && state.videoPreviewUrl) {
      try {
        URL.revokeObjectURL(state.videoPreviewUrl);
      } catch {
        // ignore
      }
    }
    state.videoPreviewUrl = url || '';
    state.isObjectUrl = Boolean(url && isObj);
  }

  function abortAudioTask() {
    if (audioAbortCtrl) {
      try {
        audioAbortCtrl.abort('NEW_SOURCE');
      } catch {
        // ignore
      }
      audioAbortCtrl = null;
    }
  }

  function setMode(mode) {
    const next = mode === 'live' ? 'live' : 'ai';
    state.activeMode = next;
    document.documentElement.setAttribute('data-mode', next);
    document.querySelectorAll('[data-entry-mode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-entry-mode') === next);
    });
    window.ViralFrameCanvas?.setMode(next);
  }

  function setGenre(genre) {
    const allowed = ['auto', 'koubo', 'ecommerce', 'ai_film', 'story'];
    state.videoGenre = allowed.includes(genre) ? genre : 'auto';
    document.querySelectorAll('[data-entry-genre]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-entry-genre') === state.videoGenre);
    });
  }

  function setAnalysisIntent(intent) {
    state.analysisIntent = intent === 'audit' ? 'audit' : 'replicate';
    document.querySelectorAll('[data-entry-intent]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-entry-intent') === state.analysisIntent);
    });
    const startBtn = document.getElementById('btn-start-pipeline');
    if (startBtn) {
      startBtn.innerHTML =
        state.analysisIntent === 'audit'
          ? `${ico('shield', 15)} 发前排雷与病灶急救`
          : `${ico('spark', 15)} 开始体检与拆解`;
    }
    window.ViralFrameCanvas?.setIntent(state.analysisIntent);
  }

  function syncBgToggleBtn() {
    const btn = document.getElementById('btn-toggle-bg');
    if (!btn || !window.ViralFrameCanvas) return;
    const on = window.ViralFrameCanvas.isInteractive();
    btn.setAttribute('aria-pressed', String(on));
    btn.style.color = on ? 'var(--accent)' : 'var(--text-3)';
    btn.style.opacity = on ? '1' : '0.55';
    btn.title = on ? '白日星河互动背景：已开启（点击关闭）' : '白日星河互动背景：已关闭（点击开启）';
  }

  function setTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    state.theme = next;
    document.documentElement.setAttribute('data-theme', next);
    storage.safeLSSet('vf_theme', next);
    const slot = document.getElementById('ico-theme');
    if (slot) slot.innerHTML = ico(next === 'dark' ? 'moon' : 'sun', 15);
  }

  function syncCreatorDnaPill() {
    const btn = document.getElementById('btn-creator-dna');
    const lbl = document.getElementById('dna-pill-label');
    if (!btn || !lbl) return;
    const filled = hasCreatorDna();
    btn.classList.toggle('filled', filled);
    if (filled) {
      const tag = state.creatorDna.niche || state.creatorDna.tone || state.creatorDna.audiencePain || '已配置';
      lbl.textContent = `账号视角 · ${tag.slice(0, 14)}`;
    } else {
      lbl.textContent = '设我的账号视角';
    }
  }

  function applyCreatorDnaToLiveShellIfEmpty() {
    if (!hasCreatorDna()) return;
    const sh = state.liveShell || {};
    if (!sh.role && !sh.pain && !sh.prop) {
      state.liveShell = {
        role: state.creatorDna.niche || '',
        pain: state.creatorDna.audiencePain || '',
        prop: state.creatorDna.unfairAdvantage || ''
      };
    }
  }

  function captureL0BaselineIfEmpty(mode, result) {
    if (state.l0BaselineAudit || !result || result.isRawMarkdown) return;
    try {
      const snap = viralScore.computeViralAudit({
        mode,
        l0Facts: state.l0Facts,
        audioFacts: state.audioFacts,
        diagnosis: state.deepDiagnosis || result?.deepDiagnosis || null,
        result,
        globalOverrides: { subject: '', scene: '', lightColor: '', motion: '' },
        shotFixesMap: {},
        liveShell: { role: '', pain: '', prop: '' },
        l0Baseline: null,
        aiRoast: null,
        evalPlatform: state.evalPlatform,
        evalAudience: state.evalAudience,
        analysisIntent: state.analysisIntent
      });
      state.l0BaselineAudit = {
        hardScores: { ...snap.hardScores },
        hardTotal: snap.hardTotal,
        dualAxis: {
          trafficTier: snap.dualAxis.trafficTier,
          conversionTier: snap.dualAxis.conversionTier
        }
      };
    } catch {
      // ignore
    }
  }

  function attachDiagnosisToResults() {
    if (!state.deepDiagnosis) return;
    if (state.results.ai && !state.results.ai.isRawMarkdown) {
      state.results.ai.deepDiagnosis = state.deepDiagnosis;
    }
    if (state.results.live && !state.results.live.isRawMarkdown) {
      state.results.live.deepDiagnosis = state.deepDiagnosis;
    }
  }

  function buildFrameRefsForPersist(id) {
    const refs = [];
    const list = Array.isArray(state.frames) ? state.frames : [];
    for (let i = 0; i < Math.min(list.length, 8); i++) {
      const f = list[i];
      if (!f || !f.dataUrl) continue;
      refs.push({
        assetId: f.id || `${id}_f${i}`,
        timeSec: Number(f.timeSec || 0),
        timeLabel: f.timeLabel || `镜头 ${i + 1}`,
        width: f.width || 0,
        height: f.height || 0,
        metrics: f.metrics || null
      });
    }
    return refs;
  }

  function packPersistRecord(id, title) {
    attachDiagnosisToResults();
    const l0Meta = state.l0Facts ? { ...state.l0Facts, subMatrixDataUrl: '' } : null;
    if (l0Meta && state.deepDiagnosis && !state.results.ai && !state.results.live) {
      l0Meta.deepDiagnosis = state.deepDiagnosis;
    }
    const frameRefs = buildFrameRefsForPersist(id);
    return {
      id,
      starred: Boolean(currentProjectMeta.starred),
      createdAt: currentProjectMeta.createdAt || id,
      activeMode: state.activeMode,
      title,
      material: state.materialText,
      l0Meta,
      frameRefs,
      thumbAssetId: frameRefs[0]?.assetId || '',
      results: state.results
    };
  }

  function schedulePersistMeta() {
    if (!state.projectId) return;
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      const title = state.sourceTitle || (state.materialText || '').slice(0, 32) || '爆款拆解方案';
      storage.saveProjectMetaOnly(packPersistRecord(state.projectId, title)).then(refreshArchiveBadge).catch(() => {});
    }, 800);
  }

  async function saveCurrentProjectFull(explicitId = null) {
    if (!state.results.ai && !state.results.live && !state.deepDiagnosis && !state.frames.length) return;
    const id = explicitId || state.projectId || Date.now();
    state.projectId = id;
    if (!currentProjectMeta.createdAt) currentProjectMeta.createdAt = id;
    const curRes = state.results[state.activeMode];
    const title =
      state.sourceTitle ||
      state.deepDiagnosis?.verdict?.slice(0, 32) ||
      curRes?.meta?.summary?.slice(0, 32) ||
      curRes?.meta?.formType?.slice(0, 32) ||
      (state.materialText || '').split('\n')[0]?.slice(0, 32) ||
      '爆款复刻方案';
    const saved = await storage.saveProject(packPersistRecord(id, title), state.frames);
    // 同步落盘后的真实 assetId 回写到 state.frames，确保后续增量 meta 保存 100% 命中 blobs
    if (Array.isArray(saved?.frameRefs)) {
      saved.frameRefs.forEach((ref, i) => {
        if (state.frames[i] && ref?.assetId) state.frames[i].id = ref.assetId;
      });
    }
    await refreshArchiveBadge();
  }

  async function refreshArchiveBadge() {
    const list = await storage.listProjects();
    const badge = document.getElementById('archive-count-badge');
    if (badge) badge.textContent = String(list.length);
  }

  function readFileAsRawBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('视频文件读取失败'));
      reader.readAsDataURL(file);
    });
  }

  function flashElementOk(el) {
    if (!el) return;
    el.classList.remove('vf-flash-ok');
    void el.offsetWidth;
    el.classList.add('vf-flash-ok');
    setTimeout(() => el.classList.remove('vf-flash-ok'), 1250);
  }

  function flashJumpTarget(el) {
    if (!el) return;
    el.classList.remove('vf-jump-flash', 'vf-flash-ok');
    void el.offsetWidth;
    el.classList.add('vf-jump-flash');
    setTimeout(() => el.classList.remove('vf-jump-flash'), 1850);
  }

  // ==================== 顶栏与全局横幅渲染 ====================
  function renderTopbarSlot() {
    const slot = document.getElementById('topbar-studio-slot');
    if (!slot) return;
    if (state.phase === 'IDLE' || state.phase === 'L0_SCANNING') {
      slot.innerHTML = '';
      return;
    }
    slot.innerHTML = `
      <div class="vf-seg" role="tablist" aria-label="切换执行台">
        <button type="button" class="vf-seg-btn ${state.activeMode === 'ai' ? 'active' : ''}" data-switch-studio="ai">${ico('spark', 13)} AI 复刻台</button>
        <button type="button" class="vf-seg-btn ${state.activeMode === 'live' ? 'active' : ''}" data-switch-studio="live">${ico('camera', 13)} 真人实拍台</button>
      </div>
      <button type="button" class="vf-btn ghost sm" id="topbar-undo-btn" ${state.undoStack.length ? '' : 'disabled'} title="撤销 (Ctrl+Z)">${ico('undo', 14)}</button>
      <button type="button" class="vf-btn secondary sm" id="topbar-export-btn">${ico('smartphone', 13)} 导出交付件</button>`;
  }

  function renderGlobalBanner() {
    const slot = document.getElementById('global-banner-slot');
    if (!slot) return;
    const parts = [];

    if (state.errorCtx) {
      parts.push(`
        <div class="vf-inline-banner danger">
          <span><strong>${esc(state.errorCtx.message)}</strong>${state.errorCtx.tip ? ` · ${esc(state.errorCtx.tip)}` : ''}</span>
          <div style="display:flex;gap:6px">
            ${state.errorCtx.canRetry ? `<button type="button" class="vf-btn secondary sm" id="banner-retry-btn">原位重试</button>` : ''}
            <button type="button" class="vf-btn secondary sm" id="banner-collab-btn">转 0 费用豆包协同</button>
            <button type="button" class="vf-btn ghost sm" id="banner-dismiss-err">关闭</button>
          </div>
        </div>`);
    }

    const collabFresh = state.pendingCollab.active && Date.now() - state.pendingCollab.ts < 10 * 60 * 1000;
    if (collabFresh) {
      parts.push(`
        <div class="vf-inline-banner">
          <span>从豆包 / Gemini 拿回拆解结果了？直接按 <strong>Ctrl+V</strong> 或点右侧一键渲染进工作台</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="vf-btn primary sm" id="banner-open-paste-btn">粘贴并渲染</button>
            <button type="button" class="vf-btn ghost sm" id="banner-dismiss-collab">忽略</button>
          </div>
        </div>`);
    }

    slot.innerHTML = parts.join('');
  }

  // ==================== 左栏 5.0 声学波形绘制 & 动势气泡 ====================
  function paintAudioWaveformCanvas(playheadRatio = null) {
    const canvas = document.getElementById('studio-audio-wave-canvas');
    if (!canvas) return;
    const af = state.audioFacts;
    const rms = Array.isArray(af?.rms100ms) ? af.rms100ms : [];
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(180, Math.round(rect.width || 278));
    const cssH = 28;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#111520';
    ctx.fillRect(0, 0, cssW, cssH);

    if (!rms.length) {
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6, cssH / 2);
      ctx.lineTo(cssW - 6, cssH / 2);
      ctx.stroke();
      return;
    }

    const dur = Number(af.duration || state.l0Facts?.totalSec || rms.length * 0.1) || 1;
    // 绘制停顿阴影区
    const pauses = Array.isArray(af.pauses) ? af.pauses : [];
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    pauses.forEach((p) => {
      const s = Number(p.s ?? p.start ?? 0);
      const e = Number(p.e ?? p.end ?? s);
      const x1 = (s / dur) * cssW;
      const x2 = Math.max(x1 + 2, (e / dur) * cssW);
      ctx.fillRect(x1, 0, x2 - x1, cssH);
    });

    // 绘制柱状响度包络
    const bars = Math.min(rms.length, Math.floor(cssW / 3));
    const step = rms.length / Math.max(1, bars);
    const maxRms = Math.max(0.08, ...rms);
    const barW = Math.max(1.5, cssW / bars - 1);
    const accent = state.activeMode === 'live' ? '#FB923C' : '#A78BFA';

    for (let i = 0; i < bars; i++) {
      const start = Math.floor(i * step);
      const end = Math.max(start + 1, Math.floor((i + 1) * step));
      let peak = 0;
      for (let j = start; j < end && j < rms.length; j++) {
        if (rms[j] > peak) peak = rms[j];
      }
      const norm = Math.max(0.08, Math.min(1, peak / maxRms));
      const bh = Math.max(3, Math.round(norm * (cssH - 6)));
      const x = i * (cssW / bars);
      const y = (cssH - bh) / 2;
      ctx.fillStyle = norm > 0.65 ? accent : 'rgba(203, 213, 225, 0.62)';
      ctx.fillRect(x, y, barW, bh);
    }

    // 绘制当前播放头/当前镜游标
    let ratio = playheadRatio;
    if (ratio === null) {
      const seg = state.l0Facts?.shotSegments?.[state.activeShotIdx];
      if (seg && dur > 0) ratio = Math.max(0, Math.min(1, seg.startSec / dur));
    }
    if (ratio !== null && Number.isFinite(ratio)) {
      const px = Math.max(1, Math.min(cssW - 2, ratio * cssW));
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(px, 0, 2, cssH);
    }
  }

  function hideStripPopover() {
    document.getElementById('strip-popover')?.classList.add('hidden');
  }

  function showStripPopover(thumbBtn, frameIdx) {
    const pop = document.getElementById('strip-popover');
    const frame = state.frames[frameIdx];
    if (!pop || !frame) return;
    const imgSrc = frame.stripDataUrl || frame.dataUrl;
    if (!imgSrc) return;
    const seg = state.l0Facts?.shotSegments?.[frameIdx];
    const camLbl = frame.camMotion?.label || seg?.camMotion?.label || '稳定构图';
    const dofLbl = frame.metrics?.dofLabel || '';
    const modeTag = frame.stripDataUrl ? (frame.stripMode === '2-frame' ? '首/尾 2 连动势条' : '1×3 动势三连条') : '关键帧预览';

    pop.innerHTML = `
      <img src="${imgSrc}" alt="镜头 ${frameIdx + 1} 动势预览" />
      <div class="vf-strip-pop-cap">
        <span>镜 ${String(frameIdx + 1).padStart(2, '0')} · ${esc(seg?.durationLabel || frame.timeLabel || '')}</span>
        <span>${esc(camLbl)}${dofLbl ? ` · ${esc(dofLbl)}` : ''} · ${esc(modeTag)}</span>
      </div>`;

    const rect = thumbBtn.getBoundingClientRect();
    const popW = Math.min(360, window.innerWidth - 24);
    const left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.right + 10));
    const top = Math.min(window.innerHeight - 170, Math.max(60, rect.top - 40));
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    pop.classList.remove('hidden');
  }

  // ==================== 左栏 312px 精简 2 块参照轨 & 矮屏 56px 横向汇总条 ====================
  function renderLeftRailAndCompactBar() {
    const rail = document.getElementById('left-monitor-rail');
    const bar = document.getElementById('compact-summary-bar');
    if (!rail || !bar) return;

    const frames = state.frames || [];
    const safeFrameIdx = Math.max(0, Math.min(state.activeShotIdx, Math.max(0, frames.length - 1)));
    const activeFrame = frames[safeFrameIdx];
    const palette = state.l0Facts?.palette || [];
    const curRes = state.results[state.activeMode];
    const summaryText =
      state.deepDiagnosis?.verdict ||
      curRes?.meta?.summary ||
      curRes?.meta?.formType ||
      (state.l0Facts ? `已检出 ${frames.length} 个镜头 · ${state.l0Facts.paceLabel}` : '已加载素材，等待深度拆解');

    const af = state.audioFacts;
    const hasWave = Boolean(af?.ok && Array.isArray(af.rms100ms) && af.rms100ms.length);
    const transcriptSegs = getTranscriptSegments(af);
    const railTab = state.leftRailTab === 'transcript' ? 'transcript' : 'film';
    const curCamLabel = activeFrame?.camMotion?.label || state.l0Facts?.shotSegments?.[safeFrameIdx]?.camMotion?.label || '';

    const pctSum = palette.reduce((s, p) => s + (p.pct || 20), 0) || 100;
    const paletteHtml = palette.length
      ? `<div class="vf-palette-bar" title="实帧提取真实 5 色（点击复制 HEX；AI 模式下同步反哺光影色调）">
          ${palette
            .map(
              (sw) => `
            <button type="button" class="vf-swatch" style="flex:${Math.max(8, Math.round((sw.pct / pctSum) * 100))} 1 0%;background:${esc(sw.hex)}" data-swatch-hex="${esc(sw.hex)}" data-swatch-label="${esc(sw.label)}" title="${esc(sw.label)} ${esc(sw.hex)} (${sw.pct}%) - 点击复制/应用色调">
              <span>${esc(sw.hex)}</span>
            </button>`
            )
            .join('')}
        </div>`
      : '';

    const waveMetaText = hasWave
      ? `${Math.round((af.speechRatio || 0) * 100)}%语声 · ${(af.pauses || []).length}停顿`
      : af?.scanning
        ? '声学体检中...'
        : '';

    const activeSeg = state.l0Facts?.shotSegments?.[safeFrameIdx];
    const transcriptListHtml = transcriptSegs.length
      ? `<div class="vf-transcript-list" id="left-transcript-list">
          ${transcriptSegs
            .map((seg, i) => {
              const isAct = activeSeg && seg.s >= activeSeg.startSec - 0.4 && seg.s <= activeSeg.endSec + 0.4;
              return `
                <button type="button" class="vf-transcript-row ${isAct ? 'active' : ''}" data-jump-sec="${seg.s}" data-tx-idx="${i}" title="点击跳播至 ${fmtSecMMSS(seg.s)} 并同步切镜">
                  <span class="vf-transcript-ts tnum">${fmtSecMMSS(seg.s)}</span>
                  <span>${esc(seg.text)}</span>
                </button>`;
            })
            .join('')}
        </div>`
      : `<div class="vf-well" style="margin-top:6px;padding:9px 10px;font-size:11.5px;color:var(--text-3);line-height:1.5">
          ${
            af?.asrRunning
              ? '正在通过本地助手同 Key 自动语音转写，完成后静默刷新...'
              : '暂无时间轴逐字稿。拖入有声视频（配本地助手与硅基/OpenAI/Groq Key 可自动转写）或直接拖入 .srt/.vtt 字幕文件。'
          }
        </div>`;

    const filmStripHtml = frames.length
      ? `<div class="vf-filmstrip">
          ${frames
            .map(
              (f, i) => `
            <button type="button" class="vf-film-thumb ${i === safeFrameIdx ? 'active' : ''}" data-pick-shot="${i}" data-strip-hover="${i}" title="切至第 ${i + 1} 镜 (${esc(f.timeLabel)})${f.camMotion?.label ? ' · ' + esc(f.camMotion.label) : ''}">
              <img src="${f.dataUrl}" alt="" />
              <em class="tnum">${i + 1}</em>
            </button>`
            )
            .join('')}
        </div>`
      : '';

    // 宽屏左栏（合并原块 3 至块 2 底行，仅 2 张卡片，腾出纵高放 28px 声学波形与单槽双切）
    rail.innerHTML = `
      <!-- 块 1: 原片监视器 + 28px 真实音频响度波形 + [ 胶片轨 | 逐字稿 ] 单槽双切 -->
      <div class="vf-card compact">
        <div class="vf-monitor-box">
          ${
            state.videoPreviewUrl
              ? `<video id="studio-sync-video" src="${esc(state.videoPreviewUrl)}" controls playsinline muted></video>`
              : activeFrame
                ? `<img src="${activeFrame.dataUrl}" alt="原片参考帧" data-open-lb="${safeFrameIdx}" />`
                : `<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#94A3B8;font-size:12px">纯文案素材（可 Ctrl+V 随时补截图）</div>`
          }
          ${activeFrame ? `<span class="vf-monitor-badge tnum">镜 ${String(safeFrameIdx + 1).padStart(2, '0')} · ${esc(activeFrame.timeLabel)}${curCamLabel ? ` · ${esc(curCamLabel)}` : ''}</span>` : ''}
        </div>

        ${
          hasWave || af?.scanning
            ? `<div class="vf-wave-wrap" id="studio-audio-wave-wrap" title="点击波形任意位置直接跳秒定位原片与镜头">
                <canvas id="studio-audio-wave-canvas" width="278" height="28"></canvas>
                ${waveMetaText ? `<span class="vf-wave-meta tnum">${esc(waveMetaText)}</span>` : ''}
              </div>`
            : ''
        }

        ${
          state.videoPreviewUrl
            ? `<div class="vf-monitor-tools">
                <button type="button" class="vf-btn secondary sm" id="btn-capture-cur-frame" title="截取当前播放画面为新镜头">+ 补截帧</button>
                <button type="button" class="vf-btn secondary sm" id="btn-replace-cur-frame" title="用当前播放画面替换本镜图">换本帧</button>
                <button type="button" class="vf-btn ${state.loopCurrentShot ? 'primary' : 'secondary'} sm" id="btn-loop-cur-shot" title="在当前镜头起止秒数间 AB 循环播放">AB循环</button>
                ${frames.length > 1 ? `<button type="button" class="vf-btn ghost sm" id="btn-delete-cur-frame" style="flex:0 0 auto" title="删除当前帧">×</button>` : ''}
              </div>`
            : ''
        }

        ${
          frames.length || transcriptSegs.length || af?.asrRunning
            ? `<div class="vf-rail-subtabs">
                <div class="vf-seg" style="flex:1">
                  <button type="button" class="vf-seg-btn ${railTab === 'film' ? 'active' : ''}" data-left-rail-tab="film" style="flex:1">胶片轨 ${frames.length ? `(${frames.length})` : ''}</button>
                  <button type="button" class="vf-seg-btn ${railTab === 'transcript' ? 'active' : ''}" data-left-rail-tab="transcript" style="flex:1">逐字稿 ${transcriptSegs.length ? `(${transcriptSegs.length})` : ''}</button>
                </div>
              </div>
              ${railTab === 'transcript' ? transcriptListHtml : filmStripHtml}`
            : ''
        }
      </div>

      <!-- 块 2: 一句话定调 + 24px 实帧 5 色色卡 + 精简工程微操作底行 -->
      <div class="vf-card compact">
        <div class="vf-left-summary">${esc(summaryText)}</div>
        ${paletteHtml}
        <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11px;color:var(--text-3)">
          <span>${state.l0Facts?.isDarkVideo ? '暗场夜景 · 已去死黑取样' : state.l0Facts?.cutMethod === 'binary_search' ? '二分真切镜 · 5 色 DNA' : '实帧 5 色 DNA（点色块复制）'}</span>
          ${state.l0Facts?.hasHardSubtitles ? `<span style="color:var(--sem-cta)">${esc(state.l0Facts.subBandLabel || '三带硬字幕')}</span>` : ''}
        </div>
        <div class="vf-rail-foot-ops">
          <button type="button" class="vf-btn secondary sm" id="left-edit-source-btn" style="padding:0 10px" title="返回首屏修改素材或热评">${ico('edit', 12)} 改素材</button>
          <button type="button" class="vf-btn secondary sm" id="left-new-task-btn" style="padding:0 10px" title="清空当前工程新建拆解">${ico('plus', 12)} 新拆</button>
          ${curRes || state.l0Facts ? `<button type="button" class="vf-btn ghost sm" data-open-audit style="margin-left:auto;padding:0 9px;font-size:12px;color:var(--accent);font-weight:600" title="查看物理体检灯与流量×转化双轴评估">双轴评估 →</button>` : ''}
        </div>
      </div>`;

    // 矮屏/窄屏 56px 横向汇总条（专防 1024x576 顶穿与 375px 手机横向溢出）
    bar.innerHTML = `
      <div class="vf-compact-thumbs" style="flex:1;min-width:0;overflow:hidden">
        ${frames
          .slice(0, 4)
          .map(
            (f, i) => `
          <button type="button" class="vf-compact-thumb ${i === safeFrameIdx ? 'active' : ''}" data-open-lb="${i}" title="放大对照第 ${i + 1} 帧">
            <img src="${f.dataUrl}" alt="" />
          </button>`
          )
          .join('')}
        <div style="flex:1;min-width:0;margin-left:4px">
          <div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(summaryText)}</div>
          <div style="display:flex;gap:3px;margin-top:3px">
            ${palette.slice(0, 5).map((sw) => `<span style="width:14px;height:5px;border-radius:3px;background:${esc(sw.hex)}" title="${esc(sw.hex)}"></span>`).join('')}
          </div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
        <div class="vf-seg">
          <button type="button" class="vf-seg-btn ${state.activeMode === 'ai' ? 'active' : ''}" data-switch-studio="ai">AI</button>
          <button type="button" class="vf-seg-btn ${state.activeMode === 'live' ? 'active' : ''}" data-switch-studio="live">真人</button>
        </div>
        <button type="button" class="vf-btn secondary sm" id="compact-edit-source-btn">改素材</button>
      </div>`;

    if (hasWave || af?.scanning) {
      requestAnimationFrame(() => paintAudioWaveformCanvas());
    }

    // 绑定波形点击直接 seek 原视频与同步切镜
    const waveWrap = document.getElementById('studio-audio-wave-wrap');
    if (waveWrap) {
      waveWrap.addEventListener('click', (e) => {
        const rect = waveWrap.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        const dur = Number(state.audioFacts?.duration || state.l0Facts?.totalSec || 15);
        const targetSec = Number((ratio * dur).toFixed(2));
        seekAndSyncShot(targetSec, ratio);
      });
    }

    // 绑定真实视频的帧级 AB 循环 & 波形播放头同步
    const syncVid = document.getElementById('studio-sync-video');
    if (syncVid) {
      syncVid.addEventListener('timeupdate', () => {
        const dur = syncVid.duration || state.audioFacts?.duration || state.l0Facts?.totalSec || 0;
        if (dur > 0 && hasWave) {
          paintAudioWaveformCanvas(syncVid.currentTime / dur);
        }
        if (!state.loopCurrentShot) return;
        const seg = state.l0Facts?.shotSegments?.[state.activeShotIdx];
        if (!seg) return;
        if (syncVid.currentTime >= seg.endSec - 0.06 || syncVid.currentTime < seg.startSec - 0.2) {
          syncVid.currentTime = seg.startSec;
        }
      });
    }
  }

  function seekAndSyncShot(targetSec, ratioOverride = null) {
    const vid = document.getElementById('studio-sync-video');
    if (vid && Number.isFinite(targetSec)) {
      try {
        vid.currentTime = targetSec;
      } catch {
        // ignore
      }
    }
    const segs = state.l0Facts?.shotSegments || [];
    let matchedIdx = -1;
    if (segs.length) {
      matchedIdx = segs.findIndex((s) => targetSec >= s.startSec - 0.15 && targetSec <= s.endSec + 0.15);
      if (matchedIdx < 0) {
        let bestDist = Infinity;
        segs.forEach((s, i) => {
          const mid = (s.startSec + s.endSec) / 2;
          const d = Math.abs(targetSec - mid);
          if (d < bestDist) {
            bestDist = d;
            matchedIdx = i;
          }
        });
      }
    } else if (state.frames.length) {
      const dur = Number(state.audioFacts?.duration || state.l0Facts?.totalSec || 15);
      matchedIdx = Math.min(state.frames.length - 1, Math.floor((targetSec / Math.max(1, dur)) * state.frames.length));
    }

    if (matchedIdx >= 0 && matchedIdx !== state.activeShotIdx) {
      state.activeShotIdx = matchedIdx;
      state.editingShotIdx = null;
      state.refiningShotIdx = null;
      renderApp();
    } else {
      const dur = Number(state.audioFacts?.duration || state.l0Facts?.totalSec || 15);
      paintAudioWaveformCanvas(ratioOverride !== null ? ratioOverride : targetSec / Math.max(1, dur));
    }
    if (vid && Number.isFinite(targetSec)) {
      try {
        vid.currentTime = targetSec;
      } catch {
        // ignore
      }
    }
    showToast(`已定位至 ${fmtSecMMSS(targetSec)}${matchedIdx >= 0 ? ` · 镜头 ${String(matchedIdx + 1).padStart(2, '0')}` : ''}`);
  }

  // ==================== 右栏主舞台渲染（L0 1/2 引导 / 流式接力 Pass 1 / 双专精台） ====================
  function renderRightStudio() {
    const main = document.getElementById('right-studio-main');
    if (!main) return;

    const curRes = state.results[state.activeMode];

    // 状态 1：正在 SSE 流式生成（Pass 1 深度拉片诊断 或 极速单发）
    if (state.phase === 'AI_STREAMING') {
      const isPass1 = !state.fastSinglePass;
      const stages = isPass1
        ? [
            ['verdict', '结论定调与红利剥离'],
            ['hook3s', '前 3 秒三轨解剖'],
            ['shots', '逐秒留存与反事实拷问'],
            ['insights', '评论真相与转化埋雷'],
            ['done', '防消重切口与留存曲线']
          ]
        : [
            ['meta', '读取 L0 真值并定调'],
            ['dna', '提炼视觉基因 / 封面骨架'],
            ['shots', '逐镜编排提示词 / 口播台词'],
            ['done', '生成防限流检查与发布包']
          ];
      const curStageIdx = Math.max(0, stages.findIndex(([k]) => k === state.streamStage));
      main.innerHTML = `
        <div class="vf-card accent-tint" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:8px">
              <span class="vf-ico-badge">${ico('spark', 15)}</span>
              <div>
                <strong style="font-size:14.5px">${isPass1 ? 'Pass 1 · 正在流式生成 6 模块反套话诊断书...' : '极速单发 · 视觉大模型正在流式拆解...'}</strong>
                <p class="tnum" id="stream-progress-meta" style="font-size:12px;color:var(--text-2)">已接收 ${state.streamChars} 字 · ${llm.shouldUseHelperProxy(llm.getConfig()) ? '经本地安全代理 SSE 直连' : '浏览器直连流式输出'}</p>
              </div>
            </div>
            <button type="button" class="vf-btn secondary sm" id="btn-abort-stream">中止生成</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${stages
              .map(
                ([, lbl], i) => `
              <span class="vf-chip ${i < curStageIdx ? 'cta' : i === curStageIdx ? 'active' : ''}">
                ${i < curStageIdx ? ico('check', 12) : ''} ${lbl}
              </span>`
              )
              .join('')}
          </div>
        </div>
        <div id="streaming-partial-stage"></div>`;

      const pSlot = document.getElementById('streaming-partial-stage');
      if (isPass1 && state.deepDiagnosis && viewDiagnosis) {
        pSlot.innerHTML = viewDiagnosis.renderDiagnosisTab(state.deepDiagnosis, {
          mode: state.activeMode,
          pass2Status: 'idle',
          frames: state.frames,
          audioFacts: state.audioFacts,
          streaming: true,
          activeShotIdx: state.activeShotIdx,
          l0Facts: state.l0Facts
        });
      } else if (curRes) {
        if (state.activeMode === 'live') window.VF.viewLive.render(pSlot, curRes);
        else window.VF.viewAI.render(pSlot, curRes);
      }
      return;
    }

    // 状态 2：当前专精台既没有生产结果也没有诊断书 -> 显示「步骤 1/2 强引导卡」
    if (!curRes && !state.deepDiagnosis) {
      const cfg = llm.getConfig();
      const hasKey = Boolean(cfg.apiKey || llm.isOllamaConfig(cfg));
      const modeName = state.activeMode === 'live' ? '深度诊断书 + 真人实拍脚本' : '深度诊断书 + AI 双轨分镜词';
      const canGeminiNative =
        cfg.provider === 'gemini' &&
        Boolean(state.lastVideoFileMeta?.rawFile && state.lastVideoFileMeta.fileSize <= GEMINI_MAX_BYTES);

      main.innerHTML = `
        <div class="vf-card accent-tint vf-l0-guide-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span class="vf-chip accent">步骤 1/2 · 已完成端侧音画双觉体检</span>
            ${state.l0Facts ? `<span class="tnum" style="font-size:12px;color:var(--text-3)">${state.l0Facts.totalSec}s · ${state.frames.length} 镜 · ${state.l0Facts.paceLabel}${canGeminiNative ? ' · Gemini 原生直传就绪' : ''}</span>` : ''}
          </div>
          <h3>第 2 步：解锁「${modeName}」</h3>
          <p>端侧已完成${state.l0Facts?.cutMethod === 'binary_search' ? '二分真切镜、1×3 动势三连条、块匹配运镜与' : ''}5 色色卡${state.l0Facts?.hasHardSubtitles ? `与${state.l0Facts.subBandLabel || '三带硬字幕矩阵'}` : ''}。Pass 1 先 6~9s 流式出 6 模块诊断书，后台静默纯文本编译生产台：</p>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${
              hasKey
                ? `<button type="button" class="vf-btn primary" id="l0-run-api-btn">${ico('spark', 14)} 立即深度拉片诊断（${esc(cfg.model)}）</button>
                   <button type="button" class="vf-btn secondary" id="l0-run-collab-btn">${ico('send', 14)} 零费用借豆包/Gemini 协同</button>`
                : `<button type="button" class="vf-btn primary" id="l0-run-collab-btn">${ico('send', 14)} 进入第 2 步：零费用发给豆包/Gemini 精拆</button>
                   <button type="button" class="vf-btn secondary" id="l0-config-key-btn">${ico('settings', 14)} 填 API Key 一键全自动</button>`
            }
          </div>
        </div>

        ${state.l0Facts ? window.VF.store.renderDualTrackHtml({ l0Facts: state.l0Facts, retentionCurve: null, items: state.l0Facts.shotSegments, activeIdx: state.activeShotIdx, mode: state.activeMode }) : ''}

        <div class="vf-card vf-l0-skeleton" style="display:flex;flex-direction:column;gap:8px">
          <strong style="font-size:13.5px;color:var(--text-2)">待第 2 步解锁的 Studio 5.1 能力</strong>
          <p style="font-size:12.5px;color:var(--text-3)">
            6 模块反套话诊断书（红利剥离 / 前 3 秒三轨 / 逐秒反事实拷问） · Ask Director 侧边追问与 Diff 回写 · 物理体检灯与流量×转化双轴评估 · ${
              state.activeMode === 'ai'
                ? '即梦/可灵/MJ/Runway 双轨方言编译与分镜墙'
                : '3 格行业套壳 · 9:16 封面工坊 · 离线手机提词 HTML 与剪映 .srt'
            }
          </p>
        </div>`;
      return;
    }

    // 状态 3：完整专精执行台（viewAI / viewLive 均已兼容 curRes=null 但有 deepDiagnosis 的 Pass 2 过渡态）
    if (state.activeMode === 'live') {
      window.VF.viewLive.render(main, curRes);
      if (curRes) requestAnimationFrame(() => paintInlineCoverCanvas(curRes));
    } else {
      window.VF.viewAI.render(main, curRes);
    }
  }

  function renderMobileDock() {
    const dock = document.getElementById('mobile-thumb-dock');
    if (!dock) return;
    if (state.phase === 'IDLE' || state.phase === 'L0_SCANNING') {
      dock.classList.add('hidden');
      return;
    }
    dock.classList.remove('hidden');
    if (state.activeMode === 'ai') {
      dock.innerHTML = `
        <button type="button" class="vf-btn secondary sm" data-dock-prev>${ico('chevronLeft', 15)} 上镜</button>
        <button type="button" class="vf-btn primary" style="flex:1" data-dock-copy-ai>${ico('copy', 14)} 复制本镜画面词</button>
        <button type="button" class="vf-btn secondary sm" data-dock-director>${ico('spark', 14)} 导演</button>`;
    } else {
      dock.innerHTML = `
        <button type="button" class="vf-btn secondary sm" data-dock-cover>${ico('image', 15)} 封面</button>
        <button type="button" class="vf-btn primary" style="flex:1" data-dock-tp>${ico('teleprompter', 15)} 开提词器</button>
        <button type="button" class="vf-btn secondary sm" data-dock-director>${ico('spark', 14)} 导演</button>`;
    }
  }

  function renderApp() {
    const entryEl = document.getElementById('entry-stage');
    const scanEl = document.getElementById('l0-scanning-stage');
    const studioEl = document.getElementById('studio-stage');

    const isEntry = state.phase === 'IDLE';
    const isScan = state.phase === 'L0_SCANNING';
    entryEl?.classList.toggle('hidden', !isEntry);
    scanEl?.classList.toggle('hidden', !isScan);
    studioEl?.classList.toggle('hidden', isEntry || isScan);

    // 同步白日星河互动背景相态与当前视频 5 色 DNA 映色
    const bgPhase = isEntry ? 'IDLE' : isScan ? 'L0_SCANNING' : 'WORKBENCH';
    document.body.dataset.phase = bgPhase;
    window.ViralFrameCanvas?.setPhase(bgPhase);
    window.ViralFrameCanvas?.setPaletteFromVideo(isEntry ? null : state.l0Facts?.palette || null);
    syncBgToggleBtn();

    renderTopbarSlot();
    renderGlobalBanner();
    syncCreatorDnaPill();
    if (!isEntry && !isScan) {
      renderLeftRailAndCompactBar();
      renderRightStudio();
    }
    renderMobileDock();
  }

  // ==================== 9:16 封面实时 Canvas 绘制 + 1:1 Pointer Drag 拖拽构图 ====================
  function getCoverRenderOptions(liveResult) {
    const ct = liveResult?.coverAndTitle || {};
    const ab = liveResult?.publishKit?.coverAbTest || {};
    const isB = state.coverPlan === 'B';
    const coverText = isB && ab.planB?.coverText ? ab.planB.coverText : ct.coverText || '照着拍少走弯路';
    const frameIdx = Math.max(0, Math.min(isB ? (ab.planB?.frameIdx || 2) - 1 : state.coverFrameIdx, Math.max(0, state.frames.length - 1)));
    const firstLine = liveResult?.scriptGuide?.lines?.[0]?.spokenText || '';
    return {
      frameDataUrl: state.coverCustomDataUrl || state.frames[frameIdx]?.dataUrl || '',
      coverText,
      subtitleText: firstLine,
      coverStyle: state.coverStyle || 'impact',
      coverFontScale: state.coverFontScale || 1.0,
      showSafeZone: state.coverShowSafeZone,
      fitMode: state.coverFitMode,
      offsetX: state.coverOffsetX,
      offsetY: state.coverOffsetY
    };
  }

  function bindCoverCanvasDrag() {
    const canvas = document.getElementById('vf-live-cover-canvas');
    if (!canvas || canvas.dataset.dragBound) return;
    canvas.dataset.dragBound = '1';
    const frameBox = canvas.closest('.vf-phone-frame');

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (state.coverFitMode === 'blur-pad') {
        state.coverFitMode = 'cover';
        const fitBtn = document.getElementById('vf-toggle-fitmode-btn');
        if (fitBtn) fitBtn.textContent = '满屏裁切';
      }
      coverDrag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseX: state.coverOffsetX,
        baseY: state.coverOffsetY
      };
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      canvas.style.cursor = 'grabbing';
      frameBox?.classList.add('dragging');
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!coverDrag || e.pointerId !== coverDrag.id) return;
      const dx = (e.clientX - coverDrag.startX) / 90;
      const dy = (e.clientY - coverDrag.startY) / 140;
      state.coverOffsetX = Math.max(-1, Math.min(1, Number((coverDrag.baseX + dx).toFixed(3))));
      state.coverOffsetY = Math.max(-1, Math.min(1, Number((coverDrag.baseY + dy).toFixed(3))));
      paintInlineCoverCanvas(state.results.live);
    });

    const endDrag = (e) => {
      if (!coverDrag || e.pointerId !== coverDrag.id) return;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
      coverDrag = null;
      canvas.style.cursor = 'grab';
      frameBox?.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  function paintInlineCoverCanvas(liveResult) {
    const canvas = document.getElementById('vf-live-cover-canvas');
    if (!canvas || !liveResult) return;
    exporters.renderVerticalCoverCanvas(canvas, { ...getCoverRenderOptions(liveResult), width: 220, height: 391 });
    bindCoverCanvasDrag();
  }

  // ==================== 帧级拉片操控（补截当前帧 / 替换此镜 / 删除此镜） ====================
  function captureCurrentVideoFrame(replaceActive = false) {
    const vid = document.getElementById('studio-sync-video');
    if (!vid || !vid.videoWidth) return showToast('请先载入可播放的视频文件');
    const maxW = 640;
    const w = Math.min(maxW, vid.videoWidth);
    const h = Math.max(180, Math.round((vid.videoHeight * w) / vid.videoWidth));
    const cvs = document.createElement('canvas');
    cvs.width = w;
    cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.drawImage(vid, 0, 0, w, h);
    const dataUrl = cvs.toDataURL('image/jpeg', 0.84);
    const t = Number((vid.currentTime || 0).toFixed(2));
    const newFrame = {
      dataUrl,
      timeSec: t,
      timeLabel: media.formatTimestamp(t),
      width: w,
      height: h,
      metrics: media.analyzeFrameMetrics(ctx, w, h)
    };
    if (replaceActive && state.frames[state.activeShotIdx]) {
      state.frames[state.activeShotIdx] = newFrame;
      showToast(`已用 ${newFrame.timeLabel} 画面替换第 ${state.activeShotIdx + 1} 镜`);
    } else {
      state.frames.push(newFrame);
      state.frames.sort((a, b) => (a.timeSec || 0) - (b.timeSec || 0));
      state.activeShotIdx = state.frames.indexOf(newFrame);
      showToast(`已在 ${newFrame.timeLabel} 补截新参考帧（共 ${state.frames.length} 镜）`);
    }
    state.l0Facts = media.buildL0Facts(state.frames, vid.duration || state.l0Facts?.totalSec || 15);
    renderApp();
  }

  function deleteActiveFrame() {
    if (state.frames.length <= 1) return showToast('至少保留 1 张参考帧');
    state.frames.splice(state.activeShotIdx, 1);
    state.activeShotIdx = Math.max(0, Math.min(state.activeShotIdx, state.frames.length - 1));
    const vid = document.getElementById('studio-sync-video');
    state.l0Facts = media.buildL0Facts(state.frames, vid?.duration || state.l0Facts?.totalSec || 15);
    renderApp();
    showToast(`已移除该参考帧（剩余 ${state.frames.length} 镜）`);
  }

  // ==================== 同步跳秒播放原片 ====================
  function jumpToShot(idx) {
    const curRes = state.results[state.activeMode];
    const maxLen = Math.max(
      1,
      state.activeMode === 'ai'
        ? curRes?.shots?.length || state.frames.length || 1
        : curRes?.filmingGuide?.shots?.length || state.frames.length || 1,
      state.frames.length || 1
    );
    state.activeShotIdx = Math.max(0, Math.min(idx, maxLen - 1));
    state.editingShotIdx = null;
    state.refiningShotIdx = null;
    renderApp();

    const vid = document.getElementById('studio-sync-video');
    const seg = state.l0Facts?.shotSegments?.[state.activeShotIdx];
    const targetSec = seg ? seg.startSec : state.frames[state.activeShotIdx]?.timeSec;
    if (vid && Number.isFinite(targetSec)) {
      try {
        vid.currentTime = targetSec;
      } catch {
        // ignore
      }
    }
  }

  // ==================== 5.0 异步非阻塞声学体检 + 同 Key 自动 ASR ====================
  async function runBackgroundAudioAnalysis(myTx, videoUrl, { rangeStart = null, rangeEnd = null, fileSize = 0, presetSubSegments = null } = {}) {
    if (typeof media.extractAudioFactsAsync !== 'function') return;
    abortAudioTask();
    audioAbortCtrl = new AbortController();
    const sig = audioAbortCtrl.signal;

    const existingSegs = Array.isArray(presetSubSegments) && presetSubSegments.length
      ? presetSubSegments
      : getTranscriptSegments(state.audioFacts);

    state.audioFacts = setTranscriptSegments({ ok: false, scanning: true }, existingSegs);
    if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') {
      renderLeftRailAndCompactBar();
    }

    try {
      const af = await media.extractAudioFactsAsync(videoUrl, {
        rangeStart,
        rangeEnd,
        fileSize,
        signal: sig
      });
      if (myTx !== state.txId) return;

      if (!af || !af.ok) {
        state.audioFacts = setTranscriptSegments({ ok: false, reason: af?.reason || 'no_audio' }, existingSegs);
        if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') renderLeftRailAndCompactBar();
        return;
      }

      const merged = setTranscriptSegments({ ...af, scanning: false }, existingSegs);
      state.audioFacts = merged;
      if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') {
        renderLeftRailAndCompactBar();
      }

      // 若尚无逐字稿且助手在线且可同 Key 自动路由 ASR -> 静默后台转写
      const cfg = llm.getConfig();
      const autoAsr = typeof media.resolveAutoAsrConfig === 'function' ? media.resolveAutoAsrConfig(cfg) : null;
      if (!existingSegs.length && state.helperOnline && af.wavBase64 && autoAsr && typeof media.transcribeAudioViaHelper === 'function') {
        state.audioFacts.asrRunning = true;
        if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') renderLeftRailAndCompactBar();

        const asrRes = await media.transcribeAudioViaHelper(af.wavBase64, cfg, {
          pauses: af.pauses,
          duration: af.duration,
          signal: sig
        });
        if (myTx !== state.txId) return;
        state.audioFacts.asrRunning = false;
        if (asrRes && asrRes.ok && Array.isArray(asrRes.segments) && asrRes.segments.length) {
          setTranscriptSegments(state.audioFacts, asrRes.segments);
          if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') {
            renderLeftRailAndCompactBar();
          }
          showToast(`已完成声学转写：提取 ${asrRes.segments.length} 句时间轴逐字稿`);
        } else if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') {
          renderLeftRailAndCompactBar();
        }
      }
    } catch {
      if (myTx !== state.txId) return;
      state.audioFacts = setTranscriptSegments({ ok: false, scanning: false }, existingSegs);
      if (state.phase !== 'IDLE' && state.phase !== 'L0_SCANNING') renderLeftRailAndCompactBar();
    }
  }

  // ==================== 主入场管线：视频/图片/链接 -> L0 音画双觉体检 ====================
  function resetProjectSessionForNewMedia() {
    abortPass2('NEW_MEDIA');
    abortAudioTask();
    state.results = { ai: null, live: null };
    state.deepDiagnosis = null;
    state.aiRoast = null;
    state.roastLoading = false;
    state.pass2Status = 'idle';
    state.directorChat = [];
    state.directorLoading = false;
    state.l0BaselineAudit = null;
    state.aiPlatformPacks = null;
    state.platformRewriteLoading = false;
    state.leftRailTab = 'film';
    state.projectId = null;
    currentProjectMeta = { starred: false, createdAt: 0 };
    state.activeShotIdx = 0;
    state.aiSubTab = 'diagnosis';
    state.liveSubTab = 'diagnosis';
    state.shotTrackMap = {};
    state.shotLangMap = {};
    state.shotFixesMap = {};
    state.shotDoneMap = {};
    state.globalOverrides = { subject: '', scene: '', lightColor: '', motion: '' };
    state.liveShell = { role: '', pain: '', prop: '' };
    applyCreatorDnaToLiveShellIfEmpty();
    state.checklistState = {};
  }

  async function ingestVideoSource(videoUrl, isObjectUrl, startSec = null, endSec = null, opts = {}) {
    const myTx = ++state.txId;
    abortPass2('NEW_VIDEO');
    abortAudioTask();
    if (state.abortCtrl) state.abortCtrl.abort('NEW_VIDEO');
    state.abortCtrl = new AbortController();
    state.errorCtx = null;
    state.phase = 'L0_SCANNING';
    renderApp();

    const fill = document.getElementById('scan-progress-fill');
    const sub = document.getElementById('scan-sub');
    if (fill) fill.style.width = '14%';

    try {
      const res = await media.analyzeVideoSmart(videoUrl, {
        startSec,
        endSec,
        desiredCount: 6,
        allowTrimPrompt: startSec === null,
        captureSubMatrix: true,
        signal: state.abortCtrl.signal,
        onProgress: (pct, label) => {
          if (myTx !== state.txId) return;
          if (fill) fill.style.width = `${Math.max(12, pct)}%`;
          if (sub) sub.textContent = label;
        }
      });

      if (myTx !== state.txId) return;

      // >180s 长视频：弹出 60s 黄金片段截选模态框！
      if (res.needsTrim) {
        state.pendingTrim = {
          videoUrl,
          isObjectUrl,
          duration: res.duration,
          startSec: res.suggestedStart,
          endSec: res.suggestedEnd,
          presetSubSegments: opts.presetSubSegments || null
        };
        state.phase = 'IDLE';
        renderApp();
        openLongVideoTrimModal(state.pendingTrim);
        return;
      }

      setVideoPreviewUrl(videoUrl, isObjectUrl);
      resetProjectSessionForNewMedia();
      state.frames = res.frames;
      state.l0Facts = res.l0Facts;
      if (opts.presetSubSegments?.length) {
        state.audioFacts = setTranscriptSegments({ ok: false }, opts.presetSubSegments);
      } else {
        state.audioFacts = null;
      }
      state.phase = 'L0_READY';
      renderApp();
      try { window.scrollTo(0, 0); } catch {}
      showToast(`L0 体检完成：检出 ${res.frames.length} 镜 + 动势拼条 + 5 色色卡`);

      // 非阻塞后台启动声学体检 + 同 Key ASR（绝不拖慢进台！）
      runBackgroundAudioAnalysis(myTx, videoUrl, {
        rangeStart: startSec,
        rangeEnd: endSec,
        fileSize: state.lastVideoFileMeta?.fileSize || 0,
        presetSubSegments: opts.presetSubSegments || null
      });
    } catch (err) {
      if (myTx !== state.txId || err.name === 'AbortError') return;
      state.phase = 'IDLE';
      state.errorCtx = { message: `视频抽帧失败：${err.message}`, tip: '建议转 H.264 MP4 或直接 Ctrl+V 贴 2~4 张截图', canRetry: false };
      renderApp();
    }
  }

  async function handleStartPipelineFromEntry() {
    const text = (document.getElementById('entry-material-input')?.value || '').trim();
    const extraComments = (document.getElementById('entry-extra-comments')?.value || '').trim();
    state.materialText = text;
    state.extraComments = extraComments;
    state.errorCtx = null;

    // 情况 1：已有本地截图 -> 直接做 L0 体检并进导演台
    if (state.frames.length > 0) {
      const existingSegs = getTranscriptSegments(state.audioFacts);
      const batch = await media.analyzeImagesBatch(state.frames);
      resetProjectSessionForNewMedia();
      state.frames = batch.frames;
      state.l0Facts = batch.l0Facts;
      if (existingSegs.length) state.audioFacts = setTranscriptSegments({ ok: false }, existingSegs);
      state.phase = 'L0_READY';
      renderApp();
      const cfg = llm.getConfig();
      if (cfg.apiKey || llm.isOllamaConfig(cfg)) runDeepAnalyzeAPI();
      return;
    }

    // 情况 2：包含视频链接
    if (containsUrl(text)) {
      if (!state.helperOnline) {
        const h = await media.checkHelperStatus();
        state.helperOnline = h.online;
        state.helperHasProxy = h.hasProxy;
      }
      if (state.helperOnline) {
        const myTx = ++state.txId;
        abortPass2('URL_EXTRACT');
        state.phase = 'L0_SCANNING';
        renderApp();
        const sub = document.getElementById('scan-sub');
        if (sub) sub.textContent = '正在通过本地助手抓取 H.264 视频流与带时间戳字幕...';
        try {
          const data = await media.extractFromUrlViaHelper(text, state.cookieBrowser);
          if (myTx !== state.txId) return;
          state.sourceTitle = data.title || `${data.platform}视频`;
          state.lastVideoFileMeta = null;
          if (data.subtitles) {
            state.materialText = `${text}\n\n[提取到原片字幕]\n${data.subtitles}`;
            const ta = document.getElementById('entry-material-input');
            if (ta) ta.value = state.materialText;
          }
          await ingestVideoSource(data.videoUrl, false, null, null, {
            presetSubSegments: Array.isArray(data.subtitleSegments) ? data.subtitleSegments : null
          });
          return;
        } catch (err) {
          if (myTx !== state.txId) return;
          state.phase = 'IDLE';
          state.errorCtx = { message: err.message, tip: err.tip || '建议另存视频拖进工作台，1 秒完成智能切镜', canRetry: false };
          renderApp();
          return;
        }
      } else {
        state.errorCtx = {
          message: '当前为纯网页模式，无法直接跨站下载该视频链接',
          tip: '可直接把 MP4 视频拖入输入框，或点击右上「设置 → 本地助手」启动 helper/start-helper.bat',
          canRetry: false
        };
        renderApp();
        return;
      }
    }

    // 情况 3：纯文案描述（防垃圾输入兜底 >=8 个有效字）
    const cleanWords = text.replace(/[\s\p{P}\p{S}]/gu, '');
    if (cleanWords.length < 8) {
      showToast('请拖入视频、贴 1~4 张截图，或输入至少 8 字画面/选题描述');
      return;
    }

    resetProjectSessionForNewMedia();
    state.sourceTitle = text.slice(0, 28);
    state.l0Facts = null;
    state.phase = 'L0_READY';
    renderApp();
    const cfg = llm.getConfig();
    if (cfg.apiKey || llm.isOllamaConfig(cfg)) runDeepAnalyzeAPI();
  }

  // ==================== 第 2 步：流式接力 2-Pass 深度分析管线（严格焊死红队防爆锁 ②） ====================
  async function prepareGeminiNativeVideoPayload(cfg) {
    if (cfg.provider !== 'gemini') return null;
    const meta = state.lastVideoFileMeta;
    if (!meta || !meta.rawFile || meta.fileSize > GEMINI_MAX_BYTES) return null;
    try {
      const videoBase64 = await readFileAsRawBase64(meta.rawFile);
      return {
        videoBase64,
        videoBytes: meta.fileSize,
        videoMimeType: meta.mimeType || 'video/mp4'
      };
    } catch {
      return null;
    }
  }

  async function runPass2CompileBackground(myTx, mode, diagnosis) {
    if (myTx !== state.txId || !diagnosis) return;
    const cfg = llm.getConfig();
    if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) return;

    abortPass2('RESTART_PASS2');
    const p2Ctrl = new AbortController();
    state.pass2AbortCtrl = p2Ctrl;
    state.pass2Status = 'running';
    if (state.phase === 'STUDIO_ACTIVE') renderRightStudio();

    const p2Bundle = prompts.buildPass2CompileBundle({
      mode,
      platform: state.targetPlatform,
      diagnosis,
      l0Facts: state.l0Facts,
      audioFacts: state.audioFacts,
      creatorDna: state.creatorDna,
      material: state.materialText,
      constraints: ['手机拍', '单人完成']
    });

    try {
      const p2Resp = await llm.runPass2CompileStream({
        mode,
        systemPrompt: p2Bundle.systemPrompt,
        userPrompt: p2Bundle.userPrompt,
        diagnosis,
        signal: p2Ctrl.signal,
        onPartialResult: (partialRes) => {
          if (myTx !== state.txId || state.pass2AbortCtrl !== p2Ctrl) return;
          partialRes.deepDiagnosis = diagnosis;
          state.results[mode] = partialRes;
          // 仅当用户已经切进生产台时实时刷部分结果，避免打扰诊断书阅读
          const curSub = mode === 'live' ? state.liveSubTab : state.aiSubTab;
          if (state.activeMode === mode && curSub !== 'diagnosis') {
            renderRightStudio();
          }
        }
      });

      if (myTx !== state.txId || state.pass2AbortCtrl !== p2Ctrl) return;
      p2Resp.result.deepDiagnosis = diagnosis;
      state.results[mode] = p2Resp.result;
      state.pass2AbortCtrl = null;
      state.pass2Status = 'done';
      if (mode === 'live') {
        applyCreatorDnaToLiveShellIfEmpty();
        if (state.liveShell.role || state.liveShell.pain || state.liveShell.prop) {
          applyLiveShellInstant(state.results.live, state.liveShell);
        }
      }
      captureL0BaselineIfEmpty(mode, p2Resp.result);
      await saveCurrentProjectFull();
      if (state.activeMode === mode) {
        renderLeftRailAndCompactBar();
        renderRightStudio();
      }
      showToast(mode === 'live' ? '后台脚本与封面台已编译就绪（见顶栏绿点）' : '后台 AI 逐镜生产台已编译就绪（见顶栏绿点）');
    } catch (err) {
      if (myTx !== state.txId || state.pass2AbortCtrl !== p2Ctrl) return;
      state.pass2AbortCtrl = null;
      if (err.name === 'AbortError' || p2Ctrl.signal.aborted) {
        state.pass2Status = state.results[mode] ? 'done' : 'idle';
      } else {
        state.pass2Status = 'error';
      }
      if (state.activeMode === mode && state.phase === 'STUDIO_ACTIVE') {
        renderRightStudio();
      }
    }
  }

  async function runDeepAnalyzeAPI() {
    const myTx = state.txId;
    const mode = state.activeMode;
    const cfg = llm.getConfig();
    abortPass2('NEW_PASS1');
    if (state.abortCtrl) state.abortCtrl.abort('RESTART_STREAM');
    state.abortCtrl = new AbortController();
    state.errorCtx = null;
    state.streamChars = 0;
    state.aiRoast = null;
    state.aiPlatformPacks = null;

    const nativePayload = await prepareGeminiNativeVideoPayload(cfg);
    if (myTx !== state.txId) return;

    // 路径 A：极速单发模式（用户主动在设置中勾选）
    if (state.fastSinglePass) {
      state.streamStage = 'meta';
      state.phase = 'AI_STREAMING';
      renderApp();
      const bundle = prompts.buildFullPromptBundle({
        mode,
        platform: state.targetPlatform,
        material: state.materialText,
        l0Facts: state.l0Facts,
        audioFacts: state.audioFacts,
        creatorDna: state.creatorDna,
        constraints: ['手机拍', '单人完成']
      });
      try {
        const resp = await llm.analyzeWithVisionAPI({
          mode,
          systemPrompt: bundle.systemPrompt,
          userPrompt: bundle.userPrompt,
          frames: state.frames,
          subMatrixDataUrl: state.l0Facts?.hasHardSubtitles ? state.l0Facts.subMatrixDataUrl : '',
          l0Facts: state.l0Facts,
          videoBase64: nativePayload?.videoBase64,
          videoBytes: nativePayload?.videoBytes,
          videoMimeType: nativePayload?.videoMimeType,
          signal: state.abortCtrl.signal,
          onDelta: (acc) => {
            if (myTx !== state.txId) return;
            state.streamChars = acc.length;
            const p = document.getElementById('stream-progress-meta');
            if (p) p.textContent = `已接收 ${acc.length} 字 · 流式解析中`;
          },
          onStage: (st) => {
            if (myTx !== state.txId) return;
            state.streamStage = st;
            renderRightStudio();
          },
          onPartialResult: (partialRes) => {
            if (myTx !== state.txId) return;
            state.results[mode] = partialRes;
            renderRightStudio();
          }
        });
        if (myTx !== state.txId) return;
        state.results[mode] = resp.result;
        if (resp.result.deepDiagnosis) state.deepDiagnosis = resp.result.deepDiagnosis;
        state.pass2Status = 'done';
        if (mode === 'live') state.liveSubTab = 'script';
        else state.aiSubTab = 'shots';
        captureL0BaselineIfEmpty(mode, resp.result);
        state.phase = 'STUDIO_ACTIVE';
        if (resp.partial) {
          state.errorCtx = { message: resp.errorMessage, tip: '已抢救已生成的镜头，可点击重试补齐剩余内容', canRetry: true };
        }
        await saveCurrentProjectFull();
        renderApp();
        showToast(resp.usedNativeVideo ? 'Gemini 原生音画直审完成！' : resp.partial ? '已抢救前序已生成镜头' : '极速单发拆解完成！');
      } catch (err) {
        if (myTx !== state.txId) return;
        if (err.name === 'AbortError') {
          state.phase = state.results[mode] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
          renderApp();
          return;
        }
        state.phase = state.results[mode] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
        state.errorCtx = { message: err.message, tip: '可原位重试或改用 0 费用豆包/Gemini 协同', canRetry: true };
        renderApp();
      }
      return;
    }

    // 路径 B：5.0 标准「流式接力 2-Pass」管线
    state.streamStage = 'verdict';
    state.deepDiagnosis = null;
    state.pass2Status = 'idle';
    if (mode === 'live') state.liveSubTab = 'diagnosis';
    else state.aiSubTab = 'diagnosis';
    state.phase = 'AI_STREAMING';
    renderApp();

    const p1Bundle = prompts.buildPass1DiagnosisBundle({
      mode,
      genre: state.videoGenre,
      analysisIntent: state.analysisIntent,
      evalPlatform: state.evalPlatform,
      evalAudience: state.evalAudience,
      material: state.materialText,
      l0Facts: state.l0Facts,
      audioFacts: state.audioFacts,
      creatorDna: state.creatorDna,
      extraComments: state.extraComments
    });

    try {
      const resp = await llm.runPass1DiagnosisStream({
        mode,
        genre: state.videoGenre,
        systemPrompt: p1Bundle.systemPrompt,
        userPrompt: p1Bundle.userPrompt,
        frames: state.frames,
        subMatrixDataUrl: state.l0Facts?.hasHardSubtitles ? state.l0Facts.subMatrixDataUrl : '',
        l0Facts: state.l0Facts,
        videoBase64: nativePayload?.videoBase64,
        videoBytes: nativePayload?.videoBytes,
        videoMimeType: nativePayload?.videoMimeType,
        signal: state.abortCtrl.signal,
        onDelta: (acc) => {
          if (myTx !== state.txId) return;
          state.streamChars = acc.length;
          const p = document.getElementById('stream-progress-meta');
          if (p) p.textContent = `已接收 ${acc.length} 字 · Pass 1 诊断书流式解析中`;
        },
        onStage: (st) => {
          if (myTx !== state.txId) return;
          state.streamStage = st;
          renderRightStudio();
        },
        onPartialDiagnosis: (partialDiag) => {
          if (myTx !== state.txId) return;
          state.deepDiagnosis = partialDiag;
          renderRightStudio();
        }
      });

      if (myTx !== state.txId) return;
      state.deepDiagnosis = resp.diagnosis;
      state.phase = 'STUDIO_ACTIVE';

      if (resp.partial) {
        // 红队防爆锁 ②：Pass 1 若 partial: true 严禁自动触发 Pass 2！
        state.pass2Status = 'idle';
        state.errorCtx = {
          message: resp.errorMessage || 'Pass 1 诊断书连接中断，已抢救前序模块',
          tip: '已暂停后台 Pass 2 编译，可点击原位重试或手动进入生产台编译',
          canRetry: true
        };
        await saveCurrentProjectFull();
        renderApp();
        showToast('已抢救部分深度诊断书');
        return;
      }

      await saveCurrentProjectFull();
      renderApp();

      // 红队防爆锁 ②：Ollama 本机单队列仅由用户主动切入生产台时按需触发
      if (llm.isOllamaConfig(cfg)) {
        state.pass2Status = 'idle';
        showToast('Pass 1 诊断书已就绪（本机 Ollama 模式：切入生产台时按需编译）');
        return;
      }

      showToast(resp.usedNativeVideo ? 'Gemini 原生音画诊断完成，后台正在静默编译生产台...' : '深度诊断书已就绪，后台正在静默编译生产台...');
      runPass2CompileBackground(myTx, mode, resp.diagnosis);
    } catch (err) {
      if (myTx !== state.txId) return;
      if (err.name === 'AbortError') {
        state.phase = state.results[mode] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
        renderApp();
        return;
      }
      state.phase = state.results[mode] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
      state.errorCtx = { message: err.message, tip: '可原位重试或改用 0 费用豆包/Gemini 协同', canRetry: true };
      renderApp();
    }
  }

  // ==================== 零费用 10 秒协同闭环（VF-MD v2 单回合可用 + 可选续写） ====================
  async function openCollabModal() {
    const mode = state.activeMode;
    const collabPrompt = prompts.buildVfMdCollabPrompt({
      mode,
      genre: state.videoGenre,
      material: state.materialText,
      l0Facts: state.l0Facts,
      audioFacts: state.audioFacts,
      creatorDna: state.creatorDna,
      extraComments: state.extraComments
    });

    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16px">零费用借豆包 / Gemini 协同精拆（VF-MD v2）</h3>
          <p style="font-size:12px;color:var(--text-3)">拼图含 1×3 动势条与三带硬字幕矩阵，单回合直出 6 模块诊断书与全套生产台</p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>

      <div class="vf-well" style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong style="font-size:13px">第 1 步：一键备料（存动势拼图 + 复制 VF-MD v2 短行指令）</strong>
          <button type="button" class="vf-btn primary sm" id="collab-oneclick-btn">${ico('copy', 13)} 一键备料并复制指令</button>
        </div>
        <p style="font-size:12px;color:var(--text-2)">
          ${state.frames.length ? '点击将自动下载 vf-board.png（含 1×3 动势条与三带字幕矩阵）并把带端侧逐字稿的 VF-MD v2 指令写入剪贴板，拖图+粘贴发给豆包/Gemini 即可。' : '点击后将 VF-MD v2 精简指令写入剪贴板，发给豆包/Gemini 即可。'}
        </p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <a class="vf-btn secondary sm" href="https://www.doubao.com/chat/" target="_blank" rel="noopener" style="text-decoration:none">${ico('external', 12)} 打开豆包</a>
          <a class="vf-btn secondary sm" href="https://gemini.google.com/" target="_blank" rel="noopener" style="text-decoration:none">${ico('external', 12)} 打开 Gemini</a>
          <a class="vf-btn secondary sm" href="https://kimi.moonshot.cn/" target="_blank" rel="noopener" style="text-decoration:none">${ico('external', 12)} 打开 Kimi</a>
          <button type="button" class="vf-btn ghost sm" id="collab-followup-btn" style="margin-left:auto">${ico('copy', 12)} 复制可选续写追问词</button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:6px">
        <label style="font-size:12.5px;font-weight:700">第 2 步：把 AI 的回复粘贴回来（自动解锁 6 模块诊断书、方言编译、9:16 封面与提词器）</label>
        <textarea id="collab-paste-input" class="vf-textarea" style="min-height:110px" placeholder="把豆包/Gemini 的回复全选粘到这里（支持 VF-MD v2 @DIAG/@SHOTA、JSON 或 Markdown）..."></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="vf-btn ghost sm" data-close-modal>稍后再粘</button>
          <button type="button" class="vf-btn primary sm" id="collab-import-btn">${ico('check', 13)} 一键渲染进工作台</button>
        </div>
      </div>`);

    document.getElementById('collab-oneclick-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        if (state.frames.length > 0) {
          const { blob } = await media.buildContactSheet(
            state.frames,
            state.l0Facts?.hasHardSubtitles ? state.l0Facts.subMatrixDataUrl : '',
            { subBandLabel: state.l0Facts?.subBandLabel || '' }
          );
          exporters.triggerBlobDownload(blob, 'vf-board.png');
        }
        copyWithFeedback(collabPrompt, btn, '动势拼图已存盘、VF-MD v2 指令已写入剪贴板！');
        state.pendingCollab = { active: true, ts: Date.now(), mode };
        renderGlobalBanner();
      } catch (err) {
        copyWithFeedback(collabPrompt, btn, '指令已复制（拼图跳过：' + err.message + '）');
      }
    });

    document.getElementById('collab-followup-btn')?.addEventListener('click', (e) => {
      const fp = prompts.buildVfMdFollowupPrompt({
        mode,
        topic: '前3秒钩子与逐镜反事实深挖',
        diagnosis: state.deepDiagnosis,
        creatorDna: state.creatorDna
      });
      copyWithFeedback(fp, e.currentTarget, '已复制续写追问词（可选二轮深挖）');
    });

    document.getElementById('collab-import-btn')?.addEventListener('click', () => {
      const raw = document.getElementById('collab-paste-input')?.value || '';
      importExternalResponse(raw);
    });
  }

  async function importExternalResponse(rawText) {
    try {
      const parsed = llm.parseAndNormalizeResult(rawText, state.activeMode);
      const targetMode = parsed.mode || state.activeMode;
      abortPass2('COLLAB_IMPORT');
      setMode(targetMode);
      state.results[targetMode] = parsed;
      if (parsed.deepDiagnosis) {
        state.deepDiagnosis = parsed.deepDiagnosis;
        if (targetMode === 'live') state.liveSubTab = 'diagnosis';
        else state.aiSubTab = 'diagnosis';
      } else {
        if (targetMode === 'live') state.liveSubTab = 'script';
        else state.aiSubTab = 'shots';
      }
      state.pass2Status = 'done';
      state.l0BaselineAudit = null;
      captureL0BaselineIfEmpty(targetMode, parsed);
      state.phase = 'STUDIO_ACTIVE';
      state.pendingCollab.active = false;
      state.errorCtx = null;
      closeModal();
      await saveCurrentProjectFull();
      renderApp();
      try { window.scrollTo(0, 0); } catch {}
      showToast(parsed.deepDiagnosis ? '已解锁 6 模块诊断书与全套导演工作台！' : '已成功渲染进导演工作台！');
    } catch (err) {
      showToast(err.message || '粘贴内容解析失败');
    }
  }

  // ==================== 模态窗与侧边抽屉管理 ====================
  function openModal(html, size = false) {
    const bd = document.getElementById('modal-backdrop');
    const dlg = document.getElementById('modal-dialog');
    if (!bd || !dlg) return;
    dlg.classList.remove('wide', 'xl');
    if (size === 'xl') dlg.classList.add('xl');
    else if (size === true || size === 'wide') dlg.classList.add('wide');
    dlg.innerHTML = html;
    bd.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modal-backdrop')?.classList.add('hidden');
  }

  function closeDrawers() {
    activeSideDrawerKind = '';
    document.getElementById('drawer-backdrop')?.classList.add('hidden');
    document.getElementById('archive-drawer')?.classList.remove('open');
    document.getElementById('side-tool-drawer')?.classList.remove('open');
  }

  // ==================== 5.0 账号视角档案弹窗（Creator DNA 4 填项） ====================
  function openCreatorDnaModal() {
    const d = state.creatorDna || {};
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16px">我的账号视角档案（Creator DNA）</h3>
          <p style="font-size:12px;color:var(--text-3)">仅保存在本机浏览器。填完后，6 模块诊断书的防消重切口、Ask Director 改稿与真人 3 格套壳都会为你量身定制</p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="vf-field-group">
          <label>1. 我的赛道与变现方式</label>
          <input id="dna-niche" class="vf-input" value="${esc(d.niche)}" placeholder="如：社区咖啡馆老板 / 居家好物带货" />
        </div>
        <div class="vf-field-group">
          <label>2. 出镜口吻与人设风格</label>
          <input id="dna-tone" class="vf-input" value="${esc(d.tone)}" placeholder="如：真诚唠嗑 / 犀利反套路 / 治愈克制" />
        </div>
        <div class="vf-field-group">
          <label>3. 目标受众最扎心的痛点</label>
          <input id="dna-pain" class="vf-input" value="${esc(d.audiencePain)}" placeholder="如：买贵设备拍不出高级感 / 试错太费钱" />
        </div>
        <div class="vf-field-group">
          <label>4. 我手头的稀缺筹码 / 道具</label>
          <input id="dna-advantage" class="vf-input" value="${esc(d.unfairAdvantage)}" placeholder="如：10年行业实战 / 自家烘焙后厨实景" />
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <button type="button" class="vf-btn ghost sm" id="dna-clear-btn">清空档案</button>
        <div style="display:flex;gap:6px">
          <button type="button" class="vf-btn ghost sm" data-close-modal>取消</button>
          <button type="button" class="vf-btn primary sm" id="dna-save-btn">保存账号视角</button>
        </div>
      </div>`);

    document.getElementById('dna-clear-btn')?.addEventListener('click', () => {
      saveCreatorDna({ niche: '', tone: '', audiencePain: '', unfairAdvantage: '' });
      syncCreatorDnaPill();
      closeModal();
      showToast('已清空账号视角档案');
    });

    document.getElementById('dna-save-btn')?.addEventListener('click', () => {
      saveCreatorDna({
        niche: document.getElementById('dna-niche')?.value || '',
        tone: document.getElementById('dna-tone')?.value || '',
        audiencePain: document.getElementById('dna-pain')?.value || '',
        unfairAdvantage: document.getElementById('dna-advantage')?.value || ''
      });
      applyCreatorDnaToLiveShellIfEmpty();
      if (state.activeMode === 'live' && state.results.live && (state.liveShell.role || state.liveShell.pain || state.liveShell.prop)) {
        applyLiveShellInstant(state.results.live, state.liveShell);
        renderRightStudio();
      }
      syncCreatorDnaPill();
      closeModal();
      showToast('账号视角已永久保存，将自动注入诊断书与追问！');
    });
  }

  function openLongVideoTrimModal(trim) {
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <h3 style="font-size:16px">检测到长视频（${media.formatTimestamp(trim.duration)}）</h3>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <p style="font-size:13px;color:var(--text-2)">为避免浏览器卡死且精准抓出精华镜头，请指定一段不超过 60 秒的黄金片段进行分析：</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="vf-field-group">
          <label>开始秒数</label>
          <input type="number" id="trim-start-input" class="vf-input" min="0" max="${Math.max(0, Math.floor(trim.duration - 5))}" value="${trim.startSec}" />
        </div>
        <div class="vf-field-group">
          <label>结束秒数（建议跨度 ≤ 60 秒）</label>
          <input type="number" id="trim-end-input" class="vf-input" min="5" max="${Math.ceil(trim.duration)}" value="${trim.endSec}" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="vf-btn ghost sm" data-close-modal>取消</button>
        <button type="button" class="vf-btn primary sm" id="trim-confirm-btn">分析这段黄金片段</button>
      </div>`);

    document.getElementById('trim-confirm-btn')?.addEventListener('click', () => {
      const s = Math.max(0, Number(document.getElementById('trim-start-input')?.value) || 0);
      const e = Math.min(trim.duration, Math.max(s + 3, Number(document.getElementById('trim-end-input')?.value) || s + 60));
      closeModal();
      ingestVideoSource(trim.videoUrl, trim.isObjectUrl, s, Math.min(e, s + 90), {
        presetSubSegments: trim.presetSubSegments || null
      });
    });
  }

  function openSettingsModal() {
    const cfg = llm.getConfig();
    const presets = llm.PROVIDER_PRESETS;
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <h3 style="font-size:16px">Studio 5.1 工作台设置</h3>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div class="vf-seg" style="width:fit-content">
        <button type="button" class="vf-seg-btn active" data-set-tab="api">视觉大模型接口</button>
        <button type="button" class="vf-seg-btn" data-set-tab="helper">本地抓链与防跨域助手</button>
      </div>

      <div id="set-pane-api" style="display:flex;flex-direction:column;gap:10px">
        <div class="vf-field-group">
          <label>服务商预设</label>
          <select id="set-provider" class="vf-select">
            ${Object.entries(presets)
              .map(([k, v]) => `<option value="${k}" ${cfg.provider === k ? 'selected' : ''}>${esc(v.label)}</option>`)
              .join('')}
          </select>
          <small id="set-provider-hint" style="font-size:11.5px;color:var(--text-3)">${esc(presets[cfg.provider]?.hint || '')}</small>
        </div>
        <div class="vf-field-group">
          <label>接口地址 (Base URL)</label>
          <input type="text" id="set-baseurl" class="vf-input" value="${esc(cfg.baseUrl)}" />
        </div>
        <div class="vf-field-group">
          <label>模型名称 (Model ID)</label>
          <input type="text" id="set-model" class="vf-input" value="${esc(cfg.model)}" />
        </div>
        <div class="vf-field-group">
          <label>API Key（仅保存在你本机浏览器；选 Gemini 且视频 ≤12MB 自动启原生音画直审）</label>
          <input type="password" id="set-apikey" class="vf-input" value="${esc(cfg.apiKey)}" placeholder="留空则默认走零费用豆包/Gemini 协同" />
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px">
          <input type="checkbox" id="set-use-proxy" ${cfg.useHelperProxy ? 'checked' : ''} />
          <span>本地助手在线时自动经 /api/llm-proxy 转发（支持 Gemini 原生 x-goog-api-key 与无跨域 SSE）</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px">
          <input type="checkbox" id="set-fast-single-pass" ${state.fastSinglePass ? 'checked' : ''} />
          <span>极速单发模式（跳过独立 Pass 1 诊断书，单次直出生产台，省约 15% Token）</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="vf-btn secondary sm" id="set-test-btn">测试连通性</button>
          <button type="button" class="vf-btn primary sm" id="set-save-btn">保存配置</button>
        </div>
      </div>

      <div id="set-pane-helper" class="hidden" style="display:flex;flex-direction:column;gap:10px">
        <div class="vf-well" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          <div>
            <strong style="font-size:13px">${state.helperOnline ? '本地助手 5.1 在线（端口 8788 · X-VF-Token 保护中）' : '本地助手未启动（纯网页拖视频照常可用）'}</strong>
            <p style="font-size:12px;color:var(--text-3)">双击 helper/start-helper.bat 启动，解锁链接抓流、带时间轴字幕、8MB 本地 WAV 语音转写与无跨域代理</p>
          </div>
          <button type="button" class="vf-btn secondary sm" id="set-recheck-helper">刷新检测</button>
        </div>
        <div class="vf-field-group">
          <label>可选读取本机浏览器登录态 Cookie（解决部分链接 403/需登录）</label>
          <select id="set-cookie-browser" class="vf-select">
            <option value="none" ${state.cookieBrowser === 'none' ? 'selected' : ''}>不读取（推荐默认）</option>
            <option value="edge" ${state.cookieBrowser === 'edge' ? 'selected' : ''}>Microsoft Edge</option>
            <option value="chrome" ${state.cookieBrowser === 'chrome' ? 'selected' : ''}>Google Chrome</option>
            <option value="firefox" ${state.cookieBrowser === 'firefox' ? 'selected' : ''}>Firefox</option>
          </select>
        </div>
      </div>`);

    document.querySelectorAll('[data-set-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.getAttribute('data-set-tab');
        document.querySelectorAll('[data-set-tab]').forEach((x) => x.classList.toggle('active', x === b));
        document.getElementById('set-pane-api')?.classList.toggle('hidden', t !== 'api');
        document.getElementById('set-pane-helper')?.classList.toggle('hidden', t !== 'helper');
      });
    });

    document.getElementById('set-provider')?.addEventListener('change', (e) => {
      const p = presets[e.target.value];
      if (!p) return;
      document.getElementById('set-baseurl').value = p.baseUrl;
      document.getElementById('set-model').value = p.model;
      document.getElementById('set-provider-hint').textContent = p.hint;
    });

    const readCfgForm = () => ({
      provider: document.getElementById('set-provider')?.value || 'custom',
      baseUrl: document.getElementById('set-baseurl')?.value || '',
      model: document.getElementById('set-model')?.value || '',
      apiKey: document.getElementById('set-apikey')?.value || '',
      useHelperProxy: Boolean(document.getElementById('set-use-proxy')?.checked)
    });

    document.getElementById('set-save-btn')?.addEventListener('click', () => {
      llm.saveConfig(readCfgForm());
      setFastSinglePass(Boolean(document.getElementById('set-fast-single-pass')?.checked));
      closeModal();
      renderApp();
      showToast('Studio 5.1 模型配置已保存');
    });

    document.getElementById('set-test-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '测试中...';
      try {
        const r = await llm.testConnection(readCfgForm());
        showToast(r.message);
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '测试连通性';
      }
    });

    document.getElementById('set-recheck-helper')?.addEventListener('click', async () => {
      const h = await media.checkHelperStatus();
      state.helperOnline = h.online;
      state.helperHasProxy = h.hasProxy;
      openSettingsModal();
      showToast(h.online ? '本地助手已连接！' : '未检测到 8788 端口服务');
    });

    document.getElementById('set-cookie-browser')?.addEventListener('change', (e) => {
      state.cookieBrowser = e.target.value;
      storage.safeLSSet('vf_helper_cookie', state.cookieBrowser);
      showToast('已更新本地助手 Cookie 策略');
    });
  }

  function openThemeSwapModal() {
    const ov = state.globalOverrides || {};
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16px">四要素零成本全局换主题</h3>
          <p style="font-size:12px;color:var(--text-3)">无需 API Key，填写想换的要素，全片所有镜头实时无损联动替换（随时清空恢复原词）</p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="vf-field-group"><label>替换核心主体</label><input id="ov-subject" class="vf-input" value="${esc(ov.subject)}" placeholder="如：雪夜热汤拉面摊与拉面师傅" /></div>
        <div class="vf-field-group"><label>替换场景环境</label><input id="ov-scene" class="vf-input" value="${esc(ov.scene)}" placeholder="如：暴雪纷飞的东京深夜窄巷" /></div>
        <div class="vf-field-group"><label>替换光影色调</label><input id="ov-light" class="vf-input" value="${esc(ov.lightColor)}" placeholder="如：暖红灯笼撞冰蓝雪夜光" /></div>
        <div class="vf-field-group"><label>替换镜头动作</label><input id="ov-motion" class="vf-input" value="${esc(ov.motion)}" placeholder="如：微距平稳向前推进" /></div>
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px">
        <button type="button" class="vf-btn ghost sm" id="ov-reset-btn">清空恢复原片</button>
        <button type="button" class="vf-btn primary sm" id="ov-apply-btn">应用到全片镜头</button>
      </div>`);

    document.getElementById('ov-reset-btn')?.addEventListener('click', () => {
      pushUndoSnapshot();
      state.globalOverrides = { subject: '', scene: '', lightColor: '', motion: '' };
      closeModal();
      renderRightStudio();
      showToast('已恢复原片提示词');
    });

    document.getElementById('ov-apply-btn')?.addEventListener('click', () => {
      pushUndoSnapshot();
      state.globalOverrides = {
        subject: document.getElementById('ov-subject')?.value.trim() || '',
        scene: document.getElementById('ov-scene')?.value.trim() || '',
        lightColor: document.getElementById('ov-light')?.value.trim() || '',
        motion: document.getElementById('ov-motion')?.value.trim() || ''
      };
      closeModal();
      renderRightStudio();
      showToast('已无损套用新主题词到全部镜头！');
    });
  }

  function openExportHubModal() {
    const curRes = state.results[state.activeMode];
    const isLive = state.activeMode === 'live';
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16px">导出可直接干活的交付件</h3>
          <p style="font-size:12px;color:var(--text-3)">全部端侧离线秒出，Studio 5.1 导演简报完整内嵌 6 模块深度诊断书与逐字稿</p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button type="button" class="vf-card compact" id="exp-png-sheet-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px">
          <span class="vf-ico-badge">${ico('smartphone', 15)}</span>
          <strong style="font-size:13.5px">${isLive ? '手机拍摄通告长图 PNG' : 'AI 复刻制片长图 PNG'}</strong>
          <span style="font-size:11.5px;color:var(--text-3)">750px 宽带原帧与自查单，发微信存相册单手照拍</span>
        </button>

        ${
          isLive
            ? `<button type="button" class="vf-card compact" id="exp-offline-tp-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px">
                <span class="vf-ico-badge">${ico('teleprompter', 15)}</span>
                <strong style="font-size:13.5px">离线手机提词器 HTML</strong>
                <span style="font-size:11.5px;color:var(--text-3)">&lt;12KB 零外链，微信/AirDrop 传手机断网即开</span>
              </button>
              <button type="button" class="vf-card compact" id="exp-srt-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px">
                <span class="vf-ico-badge">${ico('subtitles', 15)}</span>
                <strong style="font-size:13.5px">剪映 .srt 字幕草稿</strong>
                <span style="font-size:11.5px;color:var(--text-3)">UTF-8 BOM 标准时间轴，拖进剪映直接上好字幕</span>
              </button>
              <button type="button" class="vf-card compact" id="exp-cover-ab-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px">
                <span class="vf-ico-badge">${ico('image', 15)}</span>
                <strong style="font-size:13.5px">1080×1920 高清封面 PNG</strong>
                <span style="font-size:11.5px;color:var(--text-3)">按当前 9:16 构图无遮挡红线纯净输出</span>
              </button>`
            : `<button type="button" class="vf-card compact" id="exp-batch-txt-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px">
                <span class="vf-ico-badge">${ico('copy', 15)}</span>
                <strong style="font-size:13.5px">全片已编译队列 TXT</strong>
                <span style="font-size:11.5px;color:var(--text-3)">按当前所选平台方言打包全部首帧与运镜词</span>
              </button>`
        }
        <button type="button" class="vf-card compact" id="exp-brief-html-btn" style="text-align:left;display:flex;flex-direction:column;gap:5px;grid-column:span 2">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="vf-ico-badge">${ico('film', 15)}</span>
            <strong style="font-size:13.5px">杂志级可打印深度诊断与制片简报 HTML（Ctrl+P 另存 PDF）</strong>
          </div>
          <span style="font-size:11.5px;color:var(--text-3)">包含 6 模块反套话诊断书、带秒数逐字稿、双轴四象限评估、5 色 DNA、参考帧与 4 平台文案</span>
        </button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--line-1)">
        <span style="font-size:11.5px;color:var(--text-3)">需要纯文本归档？</span>
        <button type="button" class="vf-btn ghost sm" id="exp-md-fallback-btn">次级导出 JSON / Markdown (.md)</button>
      </div>`);

    document.getElementById('exp-png-sheet-btn')?.addEventListener('click', async () => {
      if (!curRes) return showToast('请先完成拆解或点一个示范案例');
      const compiledShots =
        state.activeMode === 'ai'
          ? (curRes.shots || []).map((s, i) => {
              const imgC = compileShotPrompt(s, curRes.visualDna, { track: 'image', activeFixes: state.shotFixesMap[i] });
              const motC = compileShotPrompt(s, curRes.visualDna, { track: 'motion', activeFixes: state.shotFixesMap[i] });
              return { ...s, compiledPrompt: imgC.text, compiledMotion: motC.text, compiledUiParams: imgC.uiParams };
            })
          : null;
      const pages = await exporters.exportMobileProductionSheetPng({
        mode: state.activeMode,
        title: state.sourceTitle || (isLive ? curRes.meta?.formType : 'AI 复刻制片单'),
        summary: curRes.meta?.summary || curRes.meta?.whyItWorks || '',
        l0Facts: state.l0Facts,
        result: curRes,
        frames: state.frames,
        compiledShots
      });
      closeModal();
      showToast(`已生成高清手机长图（共 ${pages} 张 PNG）`);
    });

    document.getElementById('exp-offline-tp-btn')?.addEventListener('click', () => {
      exporters.exportOfflineTeleprompterHtml(curRes?.scriptGuide?.lines || [], state.sourceTitle || '离线提词卡');
      closeModal();
      showToast('已下载离线手机提词器 HTML，传给手机直接点开！');
    });

    document.getElementById('exp-srt-btn')?.addEventListener('click', () => {
      try {
        exporters.exportSrtSubtitle(curRes?.scriptGuide?.lines || []);
        closeModal();
        showToast('已导出剪映标准 .srt 字幕草稿');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('exp-cover-ab-btn')?.addEventListener('click', async () => {
      try {
        await exporters.exportCoverPng(getCoverRenderOptions(curRes), `viralframe-cover-${state.coverPlan}.png`);
        closeModal();
        showToast('已下载 1080×1920 高清封面 PNG');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('exp-batch-txt-btn')?.addEventListener('click', () => {
      if (!curRes?.shots?.length) return;
      const lines = curRes.shots.map((s, i) => {
        const imgC = compileShotPrompt(s, curRes.visualDna, { track: 'image', activeFixes: state.shotFixesMap[i] });
        const motC = compileShotPrompt(s, curRes.visualDna, { track: 'motion', activeFixes: state.shotFixesMap[i] });
        return `=== ${s.shotNo} (${s.duration}) [${imgC.uiParams}] ===\n[首帧生图]\n${imgC.text}\n\n[图生视频运镜]\n${motC.text}\n`;
      });
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      exporters.triggerBlobDownload(blob, `viralframe-${state.targetPlatform}-批量生成词.txt`);
      closeModal();
      showToast('已导出平台方言批量队列 TXT');
    });

    document.getElementById('exp-md-fallback-btn')?.addEventListener('click', () => {
      exporters.exportMarkdownText(
        JSON.stringify({ deepDiagnosis: state.deepDiagnosis, result: curRes, audioTranscript: getTranscriptSegments() }, null, 2),
        'viralframe-5.1-复刻方案.md'
      );
      closeModal();
      showToast('已导出完整备份文档');
    });

    document.getElementById('exp-brief-html-btn')?.addEventListener('click', () => {
      if (!curRes && !state.deepDiagnosis) return showToast('请先完成拆解或点一个示范案例');
      const audit = viralScore.computeViralAudit({
        mode: state.activeMode,
        l0Facts: state.l0Facts,
        audioFacts: state.audioFacts,
        diagnosis: state.deepDiagnosis || curRes?.deepDiagnosis || null,
        result: curRes || {},
        globalOverrides: state.globalOverrides,
        shotFixesMap: state.shotFixesMap,
        liveShell: state.liveShell,
        l0Baseline: state.l0BaselineAudit,
        aiRoast: state.aiRoast,
        evalPlatform: state.evalPlatform,
        evalAudience: state.evalAudience,
        analysisIntent: state.analysisIntent
      });
      const multiPlatform = curRes
        ? viralScore.buildMultiPlatformPack({
            mode: state.activeMode,
            result: curRes,
            l0Facts: state.l0Facts,
            sourceTitle: state.sourceTitle,
            aiPacks: state.aiPlatformPacks
          })
        : null;
      exporters.exportPrintableBriefHtml({
        mode: state.activeMode,
        title: state.sourceTitle || curRes?.meta?.formType || '爆款深度诊断简报',
        l0Facts: state.l0Facts,
        result: curRes,
        frames: state.frames,
        audit,
        multiPlatform,
        deepDiagnosis: state.deepDiagnosis,
        audioFacts: state.audioFacts
      });
      closeModal();
      showToast('已生成 Studio 5.1 深度诊断与制片简报 HTML（可 Ctrl+P 另存 PDF）');
    });
  }

  // ==================== 5.0 混合五维雷达 & AI 毒舌语义复诊 ====================
  function openViralAuditModal() {
    const curRes = state.results[state.activeMode];
    if (!curRes && !state.l0Facts) return showToast('请先完成拆解或点一个示范案例');
    const audit = viralScore.computeViralAudit({
      mode: state.activeMode,
      l0Facts: state.l0Facts,
      audioFacts: state.audioFacts,
      diagnosis: state.deepDiagnosis || curRes?.deepDiagnosis || null,
      result: curRes || {},
      globalOverrides: state.globalOverrides,
      shotFixesMap: state.shotFixesMap,
      liveShell: state.liveShell,
      l0Baseline: state.l0BaselineAudit,
      aiRoast: state.aiRoast,
      evalPlatform: state.evalPlatform,
      evalAudience: state.evalAudience,
      analysisIntent: state.analysisIntent
    });
    openModal(viralScore.renderAuditModalHtml(audit, state.aiRoast, state.roastLoading), 'wide');

    document.querySelectorAll('[data-audit-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-audit-action');
        closeModal();
        if (act === 'goto-script') {
          state.liveSubTab = 'script';
          renderRightStudio();
          setTimeout(() => document.querySelector('.vf-risk-word')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
        } else if (act === 'focus-shell') {
          state.liveSubTab = 'script';
          renderRightStudio();
          setTimeout(() => document.getElementById('shell-role-input')?.focus(), 80);
        } else if (act === 'open-swap') {
          openThemeSwapModal();
        } else if (act === 'open-publish') {
          openPublishDrawer();
        } else if (act === 'open-cover') {
          if (window.innerWidth >= 1280 && window.innerHeight >= 640) {
            state.liveSubTab = 'script';
            renderRightStudio();
            setTimeout(() => document.getElementById('vf-live-cover-canvas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
          } else {
            openCoverDrawerForNarrow();
          }
        } else if (act === 'goto-dna') {
          state.aiSubTab = 'dna';
          renderRightStudio();
        }
      });
    });

    document.getElementById('btn-run-roast-audit')?.addEventListener('click', runAiRoastAuditFlow);

    document.querySelectorAll('[data-apply-roast-fix]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fixIdx = Number(btn.getAttribute('data-apply-roast-fix'));
        applyRoastFix(fixIdx);
      });
    });
  }

  function buildOfflineDemoRoast(mode, curRes) {
    if (mode === 'live') {
      const l0 = curRes?.scriptGuide?.lines?.[0]?.spokenText || '';
      const l1 = curRes?.scriptGuide?.lines?.[1]?.spokenText || '';
      const niche = state.creatorDna?.niche || state.liveShell?.role || '普通创作者';
      return {
        semanticScores: { hook: 76, logic: 82, antiScroll: 74 },
        dropOffSec: 2.8,
        dropOffReason: '第 1 句前半拍情绪张力够，但缺少针对具体人群的切身利益锚点（未填 API Key：当前为端侧规则预诊）',
        summary: '【离线规则预诊 · 填 API Key 解锁真 AI 毒舌复诊】骨架完整，把开场前 10 字收紧为“数字+反常识结果”能立刻把 3 秒完播拉高一档。',
        roastFixes: [
          {
            lineIdx: 0,
            targetText: l0,
            flaw: '前 10 字铺垫略长，建议直接把结果数字或痛点顶到第 1 秒',
            rewrite: `${niche}拍视频总没人看？别再瞎买设备了，【换掉这 1 个细节】质感直接翻倍！`
          },
          ...(l1
            ? [
                {
                  lineIdx: 1,
                  targetText: l1,
                  flaw: '过渡句缺少视觉实证预告，容易在第 6 秒流失',
                  rewrite: '别信玄学参数，直接看我手头【前后 3 秒实拍对比】，差在哪一眼就看懂！'
                }
              ]
            : [])
        ]
      };
    }
    const s0 = curRes?.shots?.[0];
    return {
      semanticScores: { hook: 79, logic: 84, antiScroll: 77 },
      dropOffSec: 2.4,
      dropOffReason: '首镜主体奇观清晰，但前景微动与环境粒子提示偏弱，动态出片容易发僵（未填 API Key：端侧预诊）',
      summary: '【离线规则预诊 · 填 API Key 解锁真 AI 毒舌复诊】建议强化首镜前景景深与物理微动指令，消除静态 PPT 感。',
      roastFixes: s0
        ? [
            {
              lineIdx: 0,
              targetText: s0.imagePromptZh || s0.subjectAction || '',
              flaw: '首帧缺少明确的前景遮挡层次与高光焦点',
              rewrite: `${s0.imagePromptZh || s0.subjectAction}，浅景深前景虚化引导视线，电影级侧逆轮廓光，微距可见空气微尘与水汽流动`
            }
          ]
        : []
    };
  }

  async function runAiRoastAuditFlow() {
    const curRes = state.results[state.activeMode];
    if (!curRes) return showToast('请先完成生产台编译或载入示范案例');
    const cfg = llm.getConfig();
    const bundle = prompts.buildRoastAuditBundle({
      mode: state.activeMode,
      result: curRes,
      diagnosis: state.deepDiagnosis,
      creatorDna: state.creatorDna,
      evalPlatform: state.evalPlatform,
      evalAudience: state.evalAudience
    });

    if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) {
      state.aiRoast = buildOfflineDemoRoast(state.activeMode, curRes);
      openViralAuditModal();
      renderRightStudio();
      copyWithFeedback(`${bundle.systemPrompt}\n\n${bundle.userPrompt}`, null, '未填 Key：已展示离线规则预诊，并复制毒舌指令可发豆包');
      return;
    }

    state.roastLoading = true;
    openViralAuditModal();
    try {
      const roast = await llm.runAiRoastAudit({
        systemPrompt: bundle.systemPrompt,
        userPrompt: bundle.userPrompt
      });
      state.aiRoast = roast;
      state.roastLoading = false;
      openViralAuditModal();
      renderRightStudio();
      showToast('AI 毒舌语义复诊完成，已校准流量×转化双轴四象限！');
    } catch (err) {
      state.roastLoading = false;
      openViralAuditModal();
      showToast(err.message || 'AI 毒舌复诊失败');
    }
  }

  function applyRoastFix(fixIdx) {
    const fix = state.aiRoast?.roastFixes?.[fixIdx];
    const curRes = state.results[state.activeMode];
    if (!fix || !fix.rewrite || !curRes) return;
    const lineIdx = Math.max(0, Number(fix.lineIdx ?? fixIdx));
    pushUndoSnapshot();

    if (state.activeMode === 'live' && curRes.scriptGuide?.lines?.[lineIdx]) {
      curRes.scriptGuide.lines[lineIdx].spokenText = fix.rewrite;
      curRes.scriptGuide.lines[lineIdx].userEdited = true;
      if (curRes.filmingGuide?.shots?.[lineIdx]) {
        curRes.filmingGuide.shots[lineIdx].captionOrVoice = fix.rewrite.replace(/[【】]/g, '').slice(0, 32);
      }
      // 替换后微幅刷新语义参考并重算分
      if (state.aiRoast?.semanticScores) {
        state.aiRoast.semanticScores.hook = Math.min(96, state.aiRoast.semanticScores.hook + 4);
        state.aiRoast.semanticScores.antiScroll = Math.min(96, state.aiRoast.semanticScores.antiScroll + 3);
      }
    } else if (state.activeMode === 'ai' && curRes.shots?.[lineIdx]) {
      curRes.shots[lineIdx].imagePromptZh = fix.rewrite;
      curRes.shots[lineIdx].promptZh = fix.rewrite;
      if (state.aiRoast?.semanticScores) {
        state.aiRoast.semanticScores.antiScroll = Math.min(96, state.aiRoast.semanticScores.antiScroll + 4);
      }
    } else {
      return showToast('未找到对应的台词或镜头索引');
    }

    schedulePersistMeta();
    renderRightStudio();
    openViralAuditModal();
    showToast(`已原地替换第 ${lineIdx + 1} 项并实时校准双轴评估（可 Ctrl+Z 撤销）`);
  }

  // ==================== 5.0 Ask Director 侧边追问抽屉（快捷键 A + Diff 卡一键应用回写） ====================
  function getActiveShotLabelForDirector() {
    const curRes = state.results[state.activeMode];
    if (state.activeMode === 'ai') {
      const s = curRes?.shots?.[state.activeShotIdx];
      return s ? `${s.shotNo} (${s.duration})` : `镜头 ${String(state.activeShotIdx + 1).padStart(2, '0')}`;
    }
    const l = curRes?.scriptGuide?.lines?.[state.activeShotIdx] || curRes?.scriptGuide?.lines?.[0];
    return l ? `${l.section} · 口播与实拍` : '真人全片视角';
  }

  function renderDirectorDrawerBody() {
    if (!viewDiagnosis) return;
    const body = document.getElementById('side-drawer-body');
    if (!body) return;
    body.innerHTML = viewDiagnosis.renderAskDirectorDrawer({
      mode: state.activeMode,
      activeShotLabel: getActiveShotLabelForDirector(),
      messages: state.directorChat,
      loading: state.directorLoading
    });
    const feed = document.getElementById('director-chat-feed');
    if (feed) feed.scrollTop = feed.scrollHeight;
  }

  function openDirectorDrawer(autoQuickAction = null) {
    if (state.phase === 'IDLE' || state.phase === 'L0_SCANNING') {
      return showToast('请先载入视频或点一个示范案例后再向导演追问');
    }
    const drawer = document.getElementById('side-tool-drawer');
    const title = document.getElementById('side-drawer-title');
    if (!drawer || !title) return;
    activeSideDrawerKind = 'director';
    title.textContent = 'Ask Director · 导演侧边追问';
    renderDirectorDrawerBody();
    document.getElementById('drawer-backdrop')?.classList.remove('hidden');
    drawer.classList.add('open');

    if (autoQuickAction) {
      sendAskDirector({ quickAction: autoQuickAction });
    } else {
      setTimeout(() => document.getElementById('director-chat-input')?.focus(), 120);
    }
  }

  function buildOfflineDirectorReply({ mode, quickAction, question, curRes }) {
    const niche = state.creatorDna?.niche || state.liveShell?.role || '你的细分赛道';
    const pain = state.creatorDna?.audiencePain || state.liveShell?.pain || '新手反复踩坑';
    const idx = Math.max(0, state.activeShotIdx);

    if (quickAction === 'hooks3') {
      const before =
        mode === 'live'
          ? curRes?.scriptGuide?.lines?.[0]?.spokenText || ''
          : curRes?.shots?.[0]?.imagePromptZh || '';
      const after =
        mode === 'live'
          ? `做${niche}别再踩【${pain}】的坑了！我花 3 天实测对比，第 1 步改掉这个习惯立马翻盘！`
          : `${before || '开场极近景特写'}，强明暗光比瞬间抓眼，前景微距水汽飘过，镜头急推定格主体细节`;
      return {
        answer: `【离线导演模板 · 填 API Key 解锁真 AI 深度推演】\n为你重拟 3 个前 3 秒强反差钩子：\n1. 痛点直击型：${after}\n2. 结果前置型：同样条件，为什么别人这条完播翻倍？秘密全在前 2 秒这一个动作里。\n3. 反常识纠偏型：九成做${niche}的人第一步就做反了，先停手看这个对照！\n\n下方已为你封装首选钩子的 Diff 改写卡，可一键回写并支持 Ctrl+Z 撤销：`,
        diffPatch: {
          type: mode === 'live' ? 'script_line' : 'shot_prompt',
          idx: 0,
          before,
          after,
          reason: '将核心利益与情绪反差压缩进前 12 字/首镜强光比，降低 3 秒划走率'
        }
      };
    }

    if (quickAction === 'roast') {
      const before =
        mode === 'live'
          ? curRes?.scriptGuide?.lines?.[0]?.spokenText || ''
          : curRes?.shots?.[idx]?.imagePromptZh || '';
      const after =
        mode === 'live'
          ? `做${niche}最亏的不是没流量，而是还在死磕【${pain}】！30 秒给你拆透真正管用的 3 步：`
          : `${before || '当前镜头主体'}，严格固定三脚架稳定透视，侧逆暖金轮廓光剥离背景，35mm 实拍胶片微颗粒质感`;
      return {
        answer: `【离线导演毒舌挑刺 · 填 Key 启用真 AI】\n当前稿件最大失血点在开场节奏偏客气、信息密度不够锋利。建议砍掉铺垫词，直接抛后果+给承诺。点击下方 Diff 卡一键回写测试手感：`,
        diffPatch: {
          type: mode === 'live' ? 'script_line' : 'shot_prompt',
          idx: mode === 'live' ? 0 : idx,
          before,
          after,
          reason: '削掉温吞铺垫，强化画面/语句冲击力与防划走留存'
        }
      };
    }

    if (quickAction === 'jianying') {
      return {
        answer: `【剪映手机版卡点实操教学】\n1. 音轨定拍：导入 BGM 后点「踩点 → 自动踩点（踩节拍 II）」，按黄点裁切每镜控制在 2.2s~3.4s。\n2. 关键帧动势：静态镜头首尾打关键帧放大 100%→108%，彻底消灭 PPT 僵硬感。\n3. 音效补魂：切镜前 0.15s 叠「短促 Whoosh 滑音（音量 18%）」+ 重点花字出现时叠「清脆叮声」。\n4. 尾帧防崩：AI 生成片一律裁掉最后 0.8s 易变形段。（配置 API Key 可结合本片逐秒波形定制精确帧点）`,
        diffPatch: null
      };
    }

    if (quickAction === 'comments') {
      return {
        answer: `【神评与杠精攻防手册】\n• 预设杠点 1（“一看就是广子/摆拍”）→ 幽默自嘲回击：“要真是广子我早把灯买齐了，评论区说个你最不信的点我下期裸拍测给你看！”\n• 预设杠点 2（“没用/我试过不行”）→ 反问拉互动：“你大概率卡在第 2 步没控好角度，把你翻车现象发出来我免费帮你诊！”\n• 首评置顶埋雷：发后 3 分钟抢占首评，抛二选一投票问题，撬动评论区互吵权重。`,
        diffPatch: null
      };
    }

    if (quickAction === 'sequel') {
      const ideas = state.deepDiagnosis?.commentInsights?.sequelIdeas || [];
      const listTxt = ideas.length
        ? ideas.map((x, i) => `${i + 1}. ${typeof x === 'string' ? x : x.title || x.detail || ''}`).join('\n')
        : `1. 反面避坑版：《做${niche}千万别学网上的 3 个假技巧，实测全翻车》\n2. 极致低成本版：《预算 0 元照抄同款骨架，手头现成工具直接拍》\n3. 观众实测答疑版：《回应评论区问最多的“${pain}”，1 镜到底演示》`;
      return {
        answer: `【同骨架 3 条续集系列选题】\n复用本片已验证的 30% 高完播节奏，换 70% 新切口连爆 3 期：\n${listTxt}`,
        diffPatch: null
      };
    }

    // 自由追问离线回应
    const targetBefore =
      mode === 'live'
        ? curRes?.scriptGuide?.lines?.[0]?.spokenText || ''
        : curRes?.shots?.[idx]?.imagePromptZh || '';
    return {
      answer: `已收到你的追问：「${question}」。\n当前未配置大模型 API Key，已按端侧上下文给出参考方向：建议紧扣「${state.deepDiagnosis?.coreEngine || '前3秒反差 + 逐镜信息增量'}」，把你的问题聚焦到单句台词或单镜构图。你也可以在右上「设置」填入 API Key 解锁真 AI 实时改稿，或直接点下方 Diff 卡体验一键回写与 Ctrl+Z 撤销：`,
      diffPatch: targetBefore
        ? {
            type: mode === 'live' ? 'script_line' : 'shot_prompt',
            idx: mode === 'live' ? 0 : idx,
            before: targetBefore,
            after: mode === 'live' ? `${targetBefore}（更直击痛点：先看结果再学步骤！）` : `${targetBefore}，强化主光反差与镜头景深层次`,
            reason: '结合你的追问强化首段/当前镜吸引力（示例回写卡，支持 Ctrl+Z 撤销）'
          }
        : null
    };
  }

  async function sendAskDirector({ question = '', quickAction = '' } = {}) {
    if (state.directorLoading) return;
    const quickMeta = prompts.DIRECTOR_QUICK_ACTIONS?.[quickAction];
    const displayPrompt = quickMeta ? `[一键动作] ${quickMeta.label}` : String(question || '').trim();
    if (!displayPrompt) return showToast('请输入你想追问导演的问题');

    // 红队防爆锁 ②：主动发起 Ask Director 时，立即让路/中止后台 Pass 2 避免抢占连接与竞态！
    abortPass2('ASK_DIRECTOR_YIELD');

    const curRes = state.results[state.activeMode];
    state.directorChat.push({ role: 'user', text: displayPrompt, quickAction, ts: Date.now() });
    state.directorLoading = true;
    renderDirectorDrawerBody();

    const cfg = llm.getConfig();
    if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) {
      const reply = buildOfflineDirectorReply({
        mode: state.activeMode,
        quickAction,
        question: displayPrompt,
        curRes
      });
      state.directorLoading = false;
      state.directorChat.push({
        role: 'assistant',
        text: reply.answer,
        diffPatch: reply.diffPatch,
        applied: false,
        ts: Date.now()
      });
      renderDirectorDrawerBody();
      return;
    }

    const bundle = prompts.buildAskDirectorBundle({
      mode: state.activeMode,
      question: displayPrompt,
      quickAction,
      result: curRes,
      diagnosis: state.deepDiagnosis,
      activeShotIdx: state.activeShotIdx,
      creatorDna: state.creatorDna,
      audioFacts: state.audioFacts,
      history: state.directorChat.slice(-6)
    });

    try {
      const resp = await llm.runAskDirector({
        systemPrompt: bundle.systemPrompt,
        userPrompt: bundle.userPrompt
      });
      state.directorLoading = false;
      state.directorChat.push({
        role: 'assistant',
        text: resp.answer,
        diffPatch: resp.diffPatch,
        applied: false,
        ts: Date.now()
      });
      renderDirectorDrawerBody();
    } catch (err) {
      state.directorLoading = false;
      state.directorChat.push({
        role: 'assistant',
        text: `请求失败：${err.message || '网络异常'}（可检查右上设置或稍后重试）`,
        diffPatch: null,
        ts: Date.now()
      });
      renderDirectorDrawerBody();
    }
  }

  function applyDirectorPatch(msgIdx) {
    const msg = state.directorChat[msgIdx];
    const patch = msg?.diffPatch;
    if (!patch || !patch.after) return;

    const targetIdx = Math.max(0, Number(patch.idx || 0));
    pushUndoSnapshot();

    if (patch.type === 'script_line') {
      const liveRes = state.results.live;
      if (!liveRes?.scriptGuide?.lines?.length) return showToast('真人脚本尚未编译，请先切至真人台生成脚本');
      const safeI = Math.min(targetIdx, liveRes.scriptGuide.lines.length - 1);
      liveRes.scriptGuide.lines[safeI].spokenText = patch.after;
      liveRes.scriptGuide.lines[safeI].userEdited = true;
      if (liveRes.filmingGuide?.shots?.[safeI]) {
        liveRes.filmingGuide.shots[safeI].captionOrVoice = patch.after.replace(/[【】]/g, '').slice(0, 32);
      }
      setMode('live');
      state.liveSubTab = 'script';
      msg.applied = true;
      renderApp();
      renderDirectorDrawerBody();
      schedulePersistMeta();
      setTimeout(() => {
        const row = document.querySelector(`[data-script-row-idx="${safeI}"]`);
        row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        flashElementOk(row);
      }, 60);
      showToast(`已将导演改稿一键回写至第 ${safeI + 1} 段口播（Ctrl+Z 可撤销）`);
      return;
    }

    if (patch.type === 'cover_text') {
      const liveRes = state.results.live;
      if (!liveRes?.coverAndTitle) return showToast('真人封面尚未生成');
      liveRes.coverAndTitle.coverText = patch.after;
      liveRes.coverAndTitle.userLockedCover = true;
      setMode('live');
      state.liveSubTab = 'script';
      msg.applied = true;
      renderApp();
      renderDirectorDrawerBody();
      schedulePersistMeta();
      setTimeout(() => {
        const inp = document.getElementById('vf-cover-text-input');
        flashElementOk(inp);
      }, 60);
      showToast('已将导演建议回写至 9:16 封面大字（Ctrl+Z 可撤销）');
      return;
    }

    // shot_prompt
    const aiRes = state.results.ai;
    if (!aiRes?.shots?.length) return showToast('AI 分镜尚未编译，请先切至 AI 台生成分镜');
    const safeI = Math.min(targetIdx, aiRes.shots.length - 1);
    const s = aiRes.shots[safeI];
    const tr = state.shotTrackMap[safeI] || 'image';
    if (tr === 'motion') s.motionPromptZh = patch.after;
    else {
      s.imagePromptZh = patch.after;
      s.promptZh = patch.after;
    }
    setMode('ai');
    state.aiSubTab = 'shots';
    state.aiViewMode = 'focus';
    state.activeShotIdx = safeI;
    msg.applied = true;
    renderApp();
    renderDirectorDrawerBody();
    schedulePersistMeta();
    setTimeout(() => {
      const box = document.getElementById('ai-compiled-prompt-text');
      box?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      flashElementOk(box);
    }, 60);
    showToast(`已将导演改稿一键回写至镜头 ${String(safeI + 1).padStart(2, '0')}（Ctrl+Z 可撤销）`);
  }

  // ==================== 4 平台一键分发抽屉（含「AI 原生改写」） ====================
  function openPublishDrawer() {
    const curRes = state.results[state.activeMode];
    const pk = curRes?.publishKit;
    if (!pk) return showToast('请先完成生产台编译或载入示范案例解锁 4 平台分发包');

    const drawer = document.getElementById('side-tool-drawer');
    const title = document.getElementById('side-drawer-title');
    const body = document.getElementById('side-drawer-body');
    if (!drawer || !body) return;
    activeSideDrawerKind = 'publish';
    title.textContent = '4 平台一键分发工坊（抖音 / 小红书 / 视频号 / B站）';

    const packs = viralScore.buildMultiPlatformPack({
      mode: state.activeMode,
      result: curRes,
      l0Facts: state.l0Facts,
      sourceTitle: state.sourceTitle,
      aiPacks: state.aiPlatformPacks
    });
    const platKey = packs[state.publishPlatform] ? state.publishPlatform : 'douyin';
    const curPack = packs[platKey];
    const fullCopy = `${curPack.title}\n\n${curPack.body}\n\n【首评置顶】\n${curPack.comment}`;
    const allTags = [...(pk.tagMatrix?.broad || []), ...(pk.tagMatrix?.niche || []), ...(pk.tagMatrix?.longTail || [])].join(' ');

    body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-3)">${curPack.aiRewritten ? '已按各平台算法语境 AI 原生重构' : '端侧规则版 · 点右侧解锁真 AI 语境重构'}</span>
        <button type="button" class="vf-btn ${curPack.aiRewritten ? 'secondary' : 'primary'} sm" id="btn-ai-rewrite-platforms" ${state.platformRewriteLoading ? 'disabled' : ''}>
          ${ico('spark', 12)} ${state.platformRewriteLoading ? 'AI 原生改写中...' : curPack.aiRewritten ? '重新 AI 改写' : 'AI 原生改写 4 平台'}
        </button>
      </div>

      <div class="vf-seg" style="width:100%">
        ${Object.entries(packs)
          .map(
            ([k, v]) => `
          <button type="button" class="vf-seg-btn ${k === platKey ? 'active' : ''}" data-pub-plat="${k}" style="flex:1;justify-content:center;padding:0 6px">${esc(v.name.replace('微信', ''))}</button>`
          )
          .join('')}
      </div>

      <div class="vf-well" style="display:flex;flex-direction:column;gap:9px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <span class="vf-chip ${curPack.aiRewritten ? 'cta' : 'accent'}">${esc(curPack.name)} · ${esc(curPack.badge)}</span>
          <button type="button" class="vf-btn primary sm" data-copy-text="${esc(fullCopy)}">${ico('copy', 12)} 一键全抄</button>
        </div>
        <div style="background:var(--bg-card);padding:10px 12px;border-radius:9px;border:1px solid var(--line-1);display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-3)">
            <span>专属高点击标题</span>
            <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(curPack.title)}">复制</button>
          </div>
          <strong style="font-size:13px">${esc(curPack.title)}</strong>
        </div>
        <div style="background:var(--bg-card);padding:10px 12px;border-radius:9px;border:1px solid var(--line-1);display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-3)">
            <span>${platKey === 'bilibili' ? '简介与端侧真实时间轴目录' : '发布正文与话题'}</span>
            <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(curPack.body)}">复制</button>
          </div>
          <pre style="white-space:pre-wrap;font-family:inherit;font-size:12.5px;color:var(--text-2);line-height:1.58">${esc(curPack.body)}</pre>
        </div>
        <div style="background:var(--bg-card);padding:10px 12px;border-radius:9px;border:1px solid var(--line-1);display:flex;flex-direction:column;gap:5px">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-3)">
            <span>首评置顶互动话术</span>
            <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(curPack.comment)}">复制</button>
          </div>
          <p style="font-size:12.5px">${esc(curPack.comment)}</p>
        </div>
        <p style="font-size:11.5px;color:var(--text-3);line-height:1.5">${esc(curPack.tip)}</p>
      </div>

      <div class="vf-well" style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <strong style="font-size:12.5px">三层流量标签矩阵</strong>
          <button type="button" class="vf-btn secondary sm" data-copy-text="${esc(allTags)}">复制全部标签</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${(pk.tagMatrix?.broad || []).map((t) => `<span class="vf-chip hook">${esc(t)}</span>`).join('')}
          ${(pk.tagMatrix?.niche || []).map((t) => `<span class="vf-chip body">${esc(t)}</span>`).join('')}
          ${(pk.tagMatrix?.longTail || []).map((t) => `<span class="vf-chip cta">${esc(t)}</span>`).join('')}
        </div>
      </div>

      ${
        pk.coverAbTest
          ? `<div class="vf-well" style="display:flex;flex-direction:column;gap:6px">
              <strong style="font-size:12.5px">A/B 双封面点击率测试策略</strong>
              <p style="font-size:12.5px"><strong>A 方案（${esc(pk.coverAbTest.planA?.angle)}）：</strong>${esc(pk.coverAbTest.planA?.coverText)}</p>
              <p style="font-size:12.5px"><strong>B 方案（${esc(pk.coverAbTest.planB?.angle)}）：</strong>${esc(pk.coverAbTest.planB?.coverText)}</p>
              <small style="font-size:11.5px;color:var(--text-3)">${esc(pk.coverAbTest.switchRule)}</small>
            </div>`
          : ''
      }`;

    document.getElementById('drawer-backdrop')?.classList.remove('hidden');
    drawer.classList.add('open');
  }

  async function runAiPlatformRewriteFlow() {
    const curRes = state.results[state.activeMode];
    if (!curRes) return;
    const cfg = llm.getConfig();
    const bundle = prompts.buildPlatformRewriteBundle({
      mode: state.activeMode,
      result: curRes,
      diagnosis: state.deepDiagnosis,
      creatorDna: state.creatorDna,
      l0Facts: state.l0Facts
    });

    if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) {
      return copyWithFeedback(`${bundle.systemPrompt}\n\n${bundle.userPrompt}`, null, '未填 API Key：已复制 4 平台原生改写指令发豆包即可');
    }

    state.platformRewriteLoading = true;
    openPublishDrawer();
    try {
      const packs = await llm.runAiPlatformRewrite({
        systemPrompt: bundle.systemPrompt,
        userPrompt: bundle.userPrompt
      });
      state.aiPlatformPacks = packs;
      state.platformRewriteLoading = false;
      openPublishDrawer();
      showToast('已完成 4 平台 AI 原生差异化改写！');
    } catch (err) {
      state.platformRewriteLoading = false;
      openPublishDrawer();
      showToast(err.message || 'AI 4 平台改写失败');
    }
  }

  function openCoverDrawerForNarrow() {
    const liveRes = state.results.live;
    if (!liveRes) return;
    const drawer = document.getElementById('side-tool-drawer');
    activeSideDrawerKind = 'cover';
    document.getElementById('side-drawer-title').textContent = '9:16 抖音安全区封面与标题';
    document.getElementById('side-drawer-body').innerHTML = window.VF.viewLive.renderCoverWidgetHtml(liveRes);
    document.getElementById('drawer-backdrop')?.classList.remove('hidden');
    drawer.classList.add('open');
    requestAnimationFrame(() => paintInlineCoverCanvas(liveRes));
  }

  function openLiveShotToAiModal(shotIdx) {
    const liveRes = state.results.live;
    const s = liveRes?.filmingGuide?.shots?.[shotIdx];
    if (!s) return;
    const mood = state.l0Facts?.colorMoodPhrase || '自然电影级柔和光影';
    const zhPrompt = s.aiBrollHint || `${s.visual}，${mood}，9:16 竖屏特写空镜，实拍电影质感，干净无文字`;
    const motPrompt = `${s.technique || '镜头平稳缓慢推进'}，自然微动，环境氛围真实，三脚架稳定机位`;

    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16px">${esc(s.shotNo)} · 一键转 AI 空镜补拍词</h3>
          <p style="font-size:12px;color:var(--text-3)">已自动注入本片实测色温光影，拍不到实景时直接去即梦/可灵补一条 3 秒空镜 B-roll</p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div class="vf-stage">
        <div class="vf-stage-head">
          <span style="font-size:12px;color:#CBD5E1">首帧静态空镜词（即梦 / 可灵）</span>
          <button type="button" class="vf-stage-btn primary" data-copy-text="${esc(zhPrompt)}">复制静图词</button>
        </div>
        <div class="vf-prompt-body">${esc(zhPrompt)}</div>
      </div>
      <div class="vf-stage">
        <div class="vf-stage-head">
          <span style="font-size:12px;color:#CBD5E1">图生视频运镜词</span>
          <button type="button" class="vf-stage-btn primary" data-copy-text="${esc(motPrompt)}">复制运镜词</button>
        </div>
        <div class="vf-prompt-body">${esc(motPrompt)}</div>
      </div>`);
  }

  function openShortcutsModal() {
    openModal(`
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <h3 style="font-size:16px">Studio 5.1 桌面端高频快捷键</h3>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12.5px">
        <div class="vf-well"><strong>Ctrl/⌘ + K</strong>：零延迟全局导演命令面板</div>
        <div class="vf-well"><strong>A</strong>：唤起 Ask Director 导演侧边追问</div>
        <div class="vf-well"><strong>D / P</strong>：物理体检与双轴评估 / 4 平台分发</div>
        <div class="vf-well"><strong>G</strong>：切 AI 分镜墙总览 / 单镜精修</div>
        <div class="vf-well"><strong>J / K</strong> 或 <strong>1~8</strong>：切镜并同步跳秒</div>
        <div class="vf-well"><strong>C</strong>：复制当前镜编译词</div>
        <div class="vf-well"><strong>Space</strong>：播放/暂停原片或提词</div>
        <div class="vf-well"><strong>Alt + 1 / 2</strong>：秒切 AI / 真人台</div>
        <div class="vf-well"><strong>T / E / Ctrl+Z</strong>：提词 / 导出 / 撤销</div>
      </div>`);
  }

  // ==================== 5.0 存档库多片对比矩阵 ====================
  function syncArchiveCompareBar() {
    const bar = document.getElementById('archive-compare-bar');
    const toggleBtn = document.getElementById('btn-toggle-compare-mode');
    const countEl = document.getElementById('archive-compare-count');
    const goBtn = document.getElementById('btn-open-compare-matrix');
    if (toggleBtn) {
      toggleBtn.classList.toggle('primary', state.compareMode);
      toggleBtn.classList.toggle('secondary', !state.compareMode);
      toggleBtn.textContent = state.compareMode ? '退出对比' : '多片对比';
    }
    if (!bar) return;
    bar.classList.toggle('hidden', !state.compareMode || archiveTab !== 'projects');
    const cnt = state.compareIds.length;
    if (countEl) countEl.textContent = `已选 ${cnt}/4 条${cnt < 2 ? '（至少选 2 条）' : ''}`;
    if (goBtn) goBtn.disabled = cnt < 2 || cnt > 4;
  }

  async function openCompareMatrixModalFromIds(ids) {
    if (!viewDiagnosis) return;
    const all = await storage.listProjects();
    const picked = [];
    for (const id of ids.slice(0, 4)) {
      const rec = all.find((x) => String(x.id) === String(id));
      if (!rec) continue;
      const thumb = rec.thumbAssetId ? await storage.getBlobDataUrl(rec.thumbAssetId) : '';
      picked.push({ ...rec, thumb });
    }
    if (picked.length < 2) {
      return showToast('请在存档库至少勾选 2 条拆解项目进行对比');
    }
    currentCompareProjects = picked;
    state.compareAiSummary = null;
    state.compareLoading = false;
    closeDrawers();
    openModal(
      viewDiagnosis.renderCompareMatrixModal({
        projects: currentCompareProjects,
        aiSummary: state.compareAiSummary,
        loading: state.compareLoading
      }),
      'xl'
    );
  }

  function buildOfflineCompareMaster(projects) {
    const titles = projects.map((p) => p.title || '样本').join(' × ');
    const avgAsl =
      projects.reduce((s, p) => s + Number(p.l0Meta?.asl || 3.2), 0) / Math.max(1, projects.length);
    const niche = state.creatorDna?.niche || '你的垂直赛道';
    return {
      title: `跨 ${projects.length} 条爆款共性母版（${titles.slice(0, 26)}）`,
      verdict: '端侧交叉汇总：前 3 秒高反差锁屏 + 稳定快切节拍 + 低门槛评论埋雷（配置 API Key 可获真 AI 深度母版）',
      hookTemplate: `0-3s 直接给【结果画面 / 痛点反问】，首镜严格控制在 ${Math.min(3.2, avgAsl).toFixed(1)} 秒内切入下一信息点`,
      pacingRule: `平均 ${avgAsl.toFixed(1)}s/镜 切景别或抛出新证据，杜绝超 4.5s 静止干讲`,
      commonSkeleton: [
        '开场 0-3s：结果前置或反常识痛点，直接打破划走惯性',
        '中段递进：每 3 秒切换视觉特写/实证动作，保持信息密度',
        '结尾埋雷：用二选一低门槛提问撬动评论权重'
      ],
      differentiation: `保留上述 30% 共性骨架，把 70% 主体道具与受众痛点替换为「${niche}」真实案例`,
      newDraftSeed: `【基于 ${projects.length} 条爆款共性母版起新稿】\n目标赛道：${niche}\n开场 3 秒钩子：先给反常识对比结果，禁止铺垫问好。\n中段节奏：按 ${avgAsl.toFixed(1)}s/镜 推进 3 个可视实证镜头。\n结尾互动：留一个评论区二选一争议问题。`,
      starterBrief: {
        mode: projects[0]?.activeMode === 'live' ? 'live' : 'ai',
        title: `${niche} · 爆款母版新选题`,
        material: `【基于 ${projects.length} 条爆款共性母版起新稿】\n目标赛道：${niche}\n开场 3 秒钩子：先给反常识对比结果，禁止铺垫问好。\n中段节奏：按 ${avgAsl.toFixed(1)}s/镜 推进 3 个可视实证镜头。\n结尾互动：留一个评论区二选一争议问题。`
      }
    };
  }

  async function runCompareMatrixAiFlow() {
    if (currentCompareProjects.length < 2) return;
    const cfg = llm.getConfig();
    const bundle = prompts.buildCompareMatrixBundle({
      projects: currentCompareProjects,
      creatorDna: state.creatorDna
    });

    if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) {
      state.compareAiSummary = buildOfflineCompareMaster(currentCompareProjects);
      openModal(
        viewDiagnosis.renderCompareMatrixModal({
          projects: currentCompareProjects,
          aiSummary: state.compareAiSummary,
          loading: false
        }),
        'xl'
      );
      copyWithFeedback(`${bundle.systemPrompt}\n\n${bundle.userPrompt}`, null, '未填 Key：已生成端侧共性母版，并复制提炼指令可发豆包');
      return;
    }

    state.compareLoading = true;
    openModal(
      viewDiagnosis.renderCompareMatrixModal({
        projects: currentCompareProjects,
        aiSummary: state.compareAiSummary,
        loading: true
      }),
      'xl'
    );

    try {
      const summary = await llm.runCompareMatrix({
        systemPrompt: bundle.systemPrompt,
        userPrompt: bundle.userPrompt
      });
      state.compareAiSummary = summary;
      state.compareLoading = false;
      openModal(
        viewDiagnosis.renderCompareMatrixModal({
          projects: currentCompareProjects,
          aiSummary: state.compareAiSummary,
          loading: false
        }),
        'xl'
      );
      showToast('AI 赛道稳赢母版已提炼完成！');
    } catch (err) {
      state.compareLoading = false;
      openModal(
        viewDiagnosis.renderCompareMatrixModal({
          projects: currentCompareProjects,
          aiSummary: state.compareAiSummary,
          loading: false
        }),
        'xl'
      );
      showToast(err.message || '母版提炼失败');
    }
  }

  function applyMasterTemplateToNewDraft() {
    const summary = state.compareAiSummary || buildOfflineCompareMaster(currentCompareProjects);
    const seed =
      summary.starterBrief?.material ||
      summary.newDraftSeed ||
      summary.masterPrompt ||
      `【赛道稳赢母版起稿】\n钩子：${summary.hookTemplate || ''}\n节奏：${summary.pacingRule || ''}`;
    const targetMode = summary.starterBrief?.mode || currentCompareProjects[0]?.activeMode || state.activeMode;

    abortPass2('APPLY_MASTER');
    abortAudioTask();
    setVideoPreviewUrl('', false);
    state.frames = [];
    state.l0Facts = null;
    state.audioFacts = null;
    state.results = { ai: null, live: null };
    state.deepDiagnosis = null;
    state.projectId = null;
    state.materialText = seed;
    state.sourceTitle = summary.starterBrief?.title || '赛道稳赢母版新稿';
    setMode(targetMode);
    closeModal();
    state.phase = 'IDLE';
    renderApp();
    renderEntryPreviewThumbs();
    const ta = document.getElementById('entry-material-input');
    if (ta) {
      ta.value = seed;
      ta.focus();
    }
    showToast('已按赛道稳赢母版为你起好新稿框架，可补充素材直接开拆！');
  }

  // ==================== Cmd/Ctrl+K 命令面板动作分发器 ====================
  async function runCommandById(id) {
    if (id === 'mode-ai' || id === 'mode-live') {
      const m = id === 'mode-live' ? 'live' : 'ai';
      abortPass2('CMD_SWITCH_MODE');
      setMode(m);
      if (state.phase !== 'IDLE') state.phase = state.results[m] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
      return renderApp();
    }
    if (id === 'open-diagnosis') {
      if (state.activeMode === 'live') state.liveSubTab = 'diagnosis';
      else state.aiSubTab = 'diagnosis';
      return renderRightStudio();
    }
    if (id === 'open-director') return openDirectorDrawer();
    if (id === 'open-creator-dna') return openCreatorDnaModal();
    if (id === 'run-ai-roast') {
      openViralAuditModal();
      return runAiRoastAuditFlow();
    }
    if (id === 'open-compare') {
      archiveTab = 'projects';
      state.compareMode = true;
      await renderArchiveDrawer();
      document.getElementById('drawer-backdrop')?.classList.remove('hidden');
      document.getElementById('archive-drawer')?.classList.add('open');
      return;
    }
    if (id === 'open-audit') return openViralAuditModal();
    if (id === 'open-publish') return openPublishDrawer();
    if (id === 'open-export') return openExportHubModal();
    if (id === 'ai-toggle-board') {
      if (state.activeMode !== 'ai') setMode('ai');
      state.aiSubTab = 'shots';
      state.aiViewMode = state.aiViewMode === 'board' ? 'focus' : 'board';
      return renderApp();
    }
    if (id === 'ai-theme-swap') return openThemeSwapModal();
    if (id === 'ai-doctor') {
      state.doctorOpen = !state.doctorOpen;
      return renderRightStudio();
    }
    if (id.startsWith('plat-')) {
      const map = { 'plat-jimeng': 'jimeng', 'plat-kling': 'kling', 'plat-mj': 'mj', 'plat-runway': 'runway_sora' };
      const nextPlat = map[id] || 'jimeng';
      state.targetPlatform = nextPlat;
      state.shotLangMap[state.activeShotIdx] = nextPlat === 'mj' || nextPlat === 'runway_sora' ? 'en' : 'zh';
      if (state.results.ai) {
        setMode('ai');
        state.aiSubTab = 'shots';
        state.aiViewMode = 'focus';
        renderApp();
      }
      return showToast(`已切换方言编译目标：${nextPlat}`);
    }
    if (id === 'open-tp') return openTeleprompter();
    if (id === 'open-cover') {
      if (!state.results.live) return showToast('请先切到真人实拍台或载入真人示范');
      setMode('live');
      state.liveSubTab = 'script';
      renderApp();
      if (window.innerWidth < 1280 || window.innerHeight < 640) openCoverDrawerForNarrow();
      else setTimeout(() => document.getElementById('vf-live-cover-canvas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
      return;
    }
    if (id === 'demo-tea') return loadDemo('ai_guofeng_tea');
    if (id === 'demo-cyber') return loadDemo('ai_cyber_rain');
    if (id === 'demo-koubo') return loadDemo('live_koubo_pro');
    if (id === 'demo-desk') return loadDemo('live_desk_demo');
    if (id === 'open-archive') return document.getElementById('btn-open-archive')?.click();
    if (id === 'open-settings') return openSettingsModal();
    if (id.startsWith('jump-shot:')) {
      if (state.phase === 'IDLE' || state.phase === 'L0_SCANNING') return;
      const rawIdx = Number(id.slice('jump-shot:'.length));
      if (!Number.isFinite(rawIdx)) return;
      const mode = state.activeMode === 'live' ? 'live' : 'ai';
      const curRes = state.results[mode];
      const maxLen = Math.max(
        1,
        mode === 'ai'
          ? curRes?.shots?.length || state.deepDiagnosis?.shotEvidence?.length || state.frames.length || 1
          : curRes?.filmingGuide?.shots?.length || curRes?.scriptGuide?.lines?.length || state.deepDiagnosis?.shotEvidence?.length || state.frames.length || 1,
        state.frames.length || 1
      );
      const safeIdx = Math.max(0, Math.min(Math.floor(rawIdx), maxLen - 1));
      state.activeShotIdx = safeIdx;
      state.editingShotIdx = null;
      state.refiningShotIdx = null;

      if (mode === 'ai') {
        if (curRes?.shots?.length) {
          state.aiSubTab = 'shots';
          state.aiViewMode = 'focus';
        } else if (state.deepDiagnosis) {
          state.aiSubTab = 'diagnosis';
        }
      } else {
        if (state.liveSubTab === 'script' && curRes?.scriptGuide?.lines?.[safeIdx]) {
          state.liveSubTab = 'script';
        } else if (curRes?.filmingGuide?.shots?.[safeIdx]) {
          state.liveSubTab = 'filming';
        } else if (curRes?.scriptGuide?.lines?.[safeIdx]) {
          state.liveSubTab = 'script';
        } else if (state.deepDiagnosis) {
          state.liveSubTab = 'diagnosis';
        }
      }

      renderApp();

      const vid = document.getElementById('studio-sync-video');
      const seg = state.l0Facts?.shotSegments?.[safeIdx];
      const targetSec = seg ? seg.startSec : state.frames[safeIdx]?.timeSec;
      if (vid && Number.isFinite(targetSec)) {
        try { vid.currentTime = targetSec; } catch {}
      }

      requestAnimationFrame(() => requestAnimationFrame(() => {
        let focusEl = null;
        if (mode === 'ai') {
          focusEl =
            document.querySelector('#ai-compiled-prompt-text')?.closest('article.vf-card') ||
            document.querySelector('#right-studio-main article.vf-card') ||
            document.querySelector(`[data-diag-shot-idx="${safeIdx}"]`);
        } else if (state.liveSubTab === 'script') {
          focusEl =
            document.querySelector(`[data-script-row-idx="${safeIdx}"]`) ||
            document.querySelector(`[data-diag-shot-idx="${safeIdx}"]`);
        } else if (state.liveSubTab === 'filming') {
          const pickBtn = document.querySelector(`#right-studio-main .vf-well [data-pick-shot="${safeIdx}"]`);
          focusEl = pickBtn?.closest('.vf-well') || document.querySelector(`[data-diag-shot-idx="${safeIdx}"]`);
        } else {
          focusEl = document.querySelector(`[data-diag-shot-idx="${safeIdx}"]`);
        }

        if (focusEl) {
          try { focusEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
          flashJumpTarget(focusEl);
        }
        const leftThumb = document.querySelector(`#left-monitor-rail [data-pick-shot="${safeIdx}"]`);
        if (leftThumb) {
          try { leftThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch {}
          flashJumpTarget(leftThumb);
        }
      }));

      const shotNo = String(safeIdx + 1).padStart(2, '0');
      const diagList = Array.isArray(state.deepDiagnosis?.shotEvidence) ? state.deepDiagnosis.shotEvidence : [];
      const diagOneBased = !diagList.some((x) => x && x.shotIdx === 0);
      const diagEv =
        diagList.find((ev, i) => {
          const raw = typeof ev?.shotIdx === 'number' ? ev.shotIdx : diagOneBased ? i + 1 : i;
          const norm = Math.max(0, diagOneBased && raw >= 1 ? raw - 1 : raw);
          return norm === safeIdx;
        }) || diagList[safeIdx];

      let timeHint = '';
      if (mode === 'ai') {
        timeHint =
          (state.aiSubTab === 'diagnosis' ? diagEv?.timeRange : curRes?.shots?.[safeIdx]?.duration) ||
          curRes?.shots?.[safeIdx]?.duration ||
          diagEv?.timeRange ||
          seg?.durationLabel ||
          state.frames[safeIdx]?.timeLabel ||
          '';
      } else if (state.liveSubTab === 'diagnosis') {
        timeHint =
          diagEv?.timeRange ||
          curRes?.filmingGuide?.shots?.[safeIdx]?.duration ||
          seg?.durationLabel ||
          state.frames[safeIdx]?.timeLabel ||
          '';
      } else {
        timeHint =
          curRes?.filmingGuide?.shots?.[safeIdx]?.duration ||
          diagEv?.timeRange ||
          seg?.durationLabel ||
          state.frames[safeIdx]?.timeLabel ||
          '';
      }
      showToast(`已定位至镜 ${shotNo}${timeHint ? `（${timeHint}）` : ''}`);
      return;
    }
    if (id.startsWith('load-project:')) {
      return loadSavedProjectById(Number(id.slice('load-project:'.length)));
    }
    if (id === 'ping-helper') {
      return media.checkHelperStatus().then((h) => {
        state.helperOnline = Boolean(h?.online);
        showToast(state.helperOnline ? '本地助手 Helper 5.1 已在线 (端口 8788)' : '未检测到本地助手，可在设置中一键复制启动命令');
      });
    }
    if (id === 'toggle-bg') {
      const on = window.ViralFrameCanvas?.toggleInteractive();
      syncBgToggleBtn();
      showToast(on ? '✦ 已开启白日星河互动背景' : '已关闭背景动效');
      return;
    }
    if (id === 'toggle-theme') return setTheme(state.theme === 'dark' ? 'light' : 'dark');
    if (id === 'go-home') { state.phase = 'IDLE'; return renderApp(); }
  }

  // ==================== 存档库与弹药夹抽屉渲染（支持多选对比模式） ====================
  async function renderArchiveDrawer() {
    const body = document.getElementById('archive-list-body');
    const modeHint = document.getElementById('storage-mode-hint');
    if (modeHint) {
      const m = storage.getBackendMode();
      modeHint.textContent = m === 'indexeddb' ? 'IndexedDB 双表大容量存储' : m === 'localstorage' ? '标准本地存储（降级兼容）' : '无痕隐私模式（仅内存暂存，请及时导出备份）';
    }
    const q = (document.getElementById('archive-search-input')?.value || '').trim().toLowerCase();
    syncArchiveCompareBar();

    if (archiveTab === 'snippets') {
      const list = (await storage.listSnippets()).filter((x) => !q || `${x.title} ${x.content}`.toLowerCase().includes(q));
      if (!list.length) {
        body.innerHTML = `<div class="vf-well" style="font-size:12.5px;color:var(--text-3)">还没有收藏的画风前缀或开头钩子。在画风基因或脚本中点「收藏」即可沉淀到个人爆款弹药夹！</div>`;
        return;
      }
      body.innerHTML = list
        .map(
          (s) => `
        <div class="vf-well" style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <strong style="font-size:12.5px">${esc(s.title)}</strong>
            <div style="display:flex;gap:4px">
              <button type="button" class="vf-btn secondary sm" data-copy-text="${esc(s.content)}">复制</button>
              <button type="button" class="vf-btn ghost sm" data-del-snippet="${esc(s.id)}">删</button>
            </div>
          </div>
          <p style="font-size:12px;color:var(--text-2)">${esc(s.content)}</p>
        </div>`
        )
        .join('');
      return;
    }

    const projects = (await storage.listProjects()).filter((p) => !q || `${p.title} ${p.material}`.toLowerCase().includes(q));
    if (!projects.length) {
      body.innerHTML = `<div class="vf-well" style="font-size:12.5px;color:var(--text-3)">暂无拆解存档。点击首屏爆款示范或拆解任意视频后会自动保存在这里（满 2 条可开启多爆款横向对比矩阵）。</div>`;
      return;
    }

    const selectedSet = new Set(state.compareIds.map(String));
    body.innerHTML = projects
      .map((p) => {
        const checked = selectedSet.has(String(p.id));
        const hasDiag = Boolean(p.results?.[p.activeMode]?.deepDiagnosis || p.results?.ai?.deepDiagnosis || p.results?.live?.deepDiagnosis);
        if (state.compareMode) {
          return `
            <label class="vf-well" style="display:flex;flex-direction:column;gap:6px;cursor:pointer;border:1px solid ${checked ? 'var(--accent)' : 'transparent'};background:${checked ? 'var(--accent-soft)' : 'var(--bg-well)'}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                <div style="display:flex;align-items:center;gap:7px">
                  <input type="checkbox" data-compare-pick="${p.id}" ${checked ? 'checked' : ''} />
                  <span class="vf-chip ${p.activeMode === 'live' ? 'hook' : 'accent'}" style="font-size:11px">${p.activeMode === 'live' ? '真人实拍' : 'AI 复刻'}</span>
                  ${hasDiag ? `<span class="vf-chip cta" style="font-size:10.5px;padding:1px 6px">含诊断书</span>` : ''}
                </div>
                <span class="tnum" style="font-size:11px;color:var(--text-3)">${esc(p.time)}</span>
              </div>
              <strong style="font-size:13px">${esc(p.title)}</strong>
            </label>`;
        }
        return `
          <div class="vf-archive-card" data-load-project="${p.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
              <div style="display:flex;align-items:center;gap:5px">
                <span class="vf-chip ${p.activeMode === 'live' ? 'hook' : 'accent'}" style="font-size:11px">${p.activeMode === 'live' ? '真人实拍' : 'AI 复刻'}</span>
                ${hasDiag ? `<span class="vf-chip cta" style="font-size:10.5px;padding:1px 7px">5.1 诊断</span>` : ''}
              </div>
              <span class="tnum" style="font-size:11px;color:var(--text-3)">${esc(p.time)}</span>
            </div>
            <strong style="font-size:13px;line-height:1.5">${esc(p.title)}</strong>
            <div style="display:flex;justify-content:flex-end;gap:6px;padding-top:2px">
              <button type="button" class="vf-btn secondary sm" style="min-height:28px;height:28px;padding:0 11px;font-size:11.5px;${p.starred ? 'color:var(--sem-hook);border-color:rgba(217,119,6,0.35);background:var(--sem-hook-soft)' : ''}" data-star-project="${p.id}">${p.starred ? '★ 已标星' : '☆ 标星'}</button>
              <button type="button" class="vf-btn ghost sm danger-ghost" style="min-height:28px;height:28px;padding:0 11px;font-size:11.5px" data-del-project="${p.id}">删除</button>
            </div>
          </div>`;
      })
      .join('');
  }

  // ==================== 违禁限流词原地安全替身气泡 ====================
  function hideRiskPopover() {
    document.getElementById('risk-popover')?.classList.add('hidden');
  }

  function showRiskPopover(targetBtn) {
    const word = targetBtn.getAttribute('data-risk-word');
    const scope = targetBtn.getAttribute('data-risk-scope');
    const idx = Number(targetBtn.getAttribute('data-risk-idx'));
    const start = Number(targetBtn.getAttribute('data-risk-start'));
    const end = Number(targetBtn.getAttribute('data-risk-end'));
    const rule = compliance.lookupRule(word);
    if (!rule) return;

    const pop = document.getElementById('risk-popover');
    if (!pop) return;
    pop.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between">
        <strong style="font-size:12.5px;color:var(--sem-danger)">命中限流词「${esc(word)}」</strong>
        <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 5px" id="close-risk-pop">✕</button>
      </div>
      <p>${esc(rule.reason)}</p>
      <div class="vf-risk-alts">
        ${rule.alts
          .map((alt) => `<button type="button" class="vf-chip cta" data-apply-risk-alt="${esc(alt)}">换为：${esc(alt)}</button>`)
          .join('')}
      </div>`;

    const rect = targetBtn.getBoundingClientRect();
    pop.style.left = `${Math.min(window.innerWidth - 264, Math.max(12, rect.left))}px`;
    pop.style.top = `${Math.min(window.innerHeight - 170, rect.bottom + 6)}px`;
    pop.classList.remove('hidden');

    pop.querySelector('#close-risk-pop')?.addEventListener('click', hideRiskPopover);
    pop.querySelectorAll('[data-apply-risk-alt]').forEach((altBtn) => {
      altBtn.addEventListener('click', () => {
        const replacement = altBtn.getAttribute('data-apply-risk-alt');
        const liveRes = state.results.live;
        if (!liveRes) return;
        pushUndoSnapshot();
        if (scope === 'line' && liveRes.scriptGuide?.lines?.[idx]) {
          liveRes.scriptGuide.lines[idx].spokenText = compliance.replaceWordAt(liveRes.scriptGuide.lines[idx].spokenText, start, end, replacement);
          liveRes.scriptGuide.lines[idx].userEdited = true;
        } else if (scope === 'title' && liveRes.coverAndTitle?.titleFormulas?.[idx]) {
          liveRes.coverAndTitle.titleFormulas[idx] = compliance.replaceWordAt(liveRes.coverAndTitle.titleFormulas[idx], start, end, replacement);
        }
        hideRiskPopover();
        renderRightStudio();
        schedulePersistMeta();
        showToast(`已将「${word}」安全替换为「${replacement}」`);
      });
    });
  }

  // ==================== 双模全屏提词器引擎（逐镜拍防嘴瓢 / 全篇滚屏） ====================
  function stopTpMotion() {
    state.tpRunning = false;
    if (tpRafId) cancelAnimationFrame(tpRafId);
    tpRafId = null;
    if (tpCdTimer) clearInterval(tpCdTimer);
    tpCdTimer = null;
    document.getElementById('tp-countdown')?.classList.add('hidden');
  }

  function renderTeleprompterBody() {
    const lines = state.results.live?.scriptGuide?.lines || [];
    const track = document.getElementById('tp-track');
    const info = document.getElementById('tp-info-pill');
    const guide = document.getElementById('tp-guide-line');
    const prevBtn = document.getElementById('tp-prev-btn');
    const priBtn = document.getElementById('tp-primary-btn');
    const speedWrap = document.getElementById('tp-speed-wrap');
    if (!track) return;

    const timing = estimateFullScriptTiming(lines);
    if (info) info.textContent = `约 ${timing.totalSec}s · ${timing.totalChars} 字`;
    track.classList.toggle('mirrored', state.tpMirrored);
    document.querySelectorAll('[data-tp-mode]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tp-mode') === state.tpMode);
    });

    const list = state.tpMode === 'shot' ? (lines[state.tpShotIdx] ? [lines[state.tpShotIdx]] : []) : lines;
    track.innerHTML = list
      .map(
        (l) => `
      <div class="vf-tp-item">
        <div class="vf-tp-cue">${state.tpMode === 'shot' ? `[${state.tpShotIdx + 1}/${lines.length}] ` : ''}${esc(l.section)} · ${esc(l.actionCue)}</div>
        <div class="vf-tp-txt" style="font-size:${state.tpFontSize}px">${esc(l.spokenText).replace(/【([^】]+)】/g, '<mark class="vf-tp-hl">$1</mark>')}</div>
      </div>`
      )
      .join('');

    guide?.classList.toggle('hidden', state.tpMode !== 'scroll');
    speedWrap?.classList.toggle('hidden', state.tpMode !== 'scroll');
    prevBtn?.classList.toggle('hidden', state.tpMode !== 'shot');
    if (priBtn) {
      priBtn.textContent =
        state.tpMode === 'shot'
          ? state.tpShotIdx < lines.length - 1
            ? '拍下一镜'
            : '从第 1 镜重拍'
          : state.tpRunning
            ? '暂停滚屏 (Space)'
            : '3秒倒计时开滚';
    }
  }

  function tickTp(ts) {
    if (!state.tpRunning) return;
    const vp = document.getElementById('tp-viewport');
    if (!vp) return;
    if (!tpLastTs) tpLastTs = ts;
    const dt = Math.min(80, ts - tpLastTs) / 1000;
    tpLastTs = ts;
    vp.scrollTop += dt * 52 * state.tpSpeed;
    if (vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 4) {
      stopTpMotion();
      renderTeleprompterBody();
      showToast('全篇口播已滚完！');
      return;
    }
    tpRafId = requestAnimationFrame(tickTp);
  }

  function openTeleprompter() {
    const lines = state.results.live?.scriptGuide?.lines || [];
    if (!lines.length) return showToast('当前还没有可提词的口播台词');
    stopTpMotion();
    state.tpOpen = true;
    state.tpShotIdx = 0;
    document.getElementById('teleprompter-backdrop')?.classList.remove('hidden');
    renderTeleprompterBody();
  }

  function closeTeleprompter() {
    stopTpMotion();
    state.tpOpen = false;
    document.getElementById('teleprompter-backdrop')?.classList.add('hidden');
  }

  // ==================== 灯箱 ====================
  function openLightbox(idx) {
    if (!state.frames.length) return;
    state.lightboxIdx = Math.max(0, Math.min(idx, state.frames.length - 1));
    const f = state.frames[state.lightboxIdx];
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    if (img) img.src = f.dataUrl;
    if (cap) cap.textContent = `镜头 #${state.lightboxIdx + 1} / ${state.frames.length} · ${f.timeLabel}${f.camMotion?.label ? ` · ${f.camMotion.label}` : ''}${f.metrics?.dofLabel ? ` · ${f.metrics.dofLabel}` : ''}`;
    document.getElementById('lightbox-backdrop')?.classList.remove('hidden');
  }

  function closeLightbox() {
    state.lightboxIdx = -1;
    document.getElementById('lightbox-backdrop')?.classList.add('hidden');
  }

  // ==================== 加载内置 5.0 爆款示范案例（含 6 模块诊断书、声学波形与逐字稿、真实 L0 基准） ====================
  async function loadDemo(demoKey) {
    const allDemos = prompts.getDemos();
    const demo = allDemos[demoKey];
    if (!demo) return;

    state.txId++;
    abortPass2('LOAD_DEMO');
    abortAudioTask();
    setVideoPreviewUrl('', false);
    state.lastVideoFileMeta = null;
    state.sourceTitle = demo.name;
    state.materialText = demo.material;
    state.targetPlatform = demo.platform || 'jimeng';
    setMode(demo.mode);
    setGenre(demo.genre || (demo.mode === 'live' ? 'koubo' : 'ai_film'));

    const demoDur = Number(demo.audioFacts?.duration || (demo.mode === 'live' ? 30 : 14));
    const batch = await media.analyzeImagesBatch(demo.frames, demoDur);
    // 保留 Demo 每帧自带的 camMotion 标签
    state.frames = batch.frames.map((f, i) => ({
      ...f,
      camMotion: demo.frames[i]?.camMotion || f.camMotion || null
    }));
    state.l0Facts = batch.l0Facts;
    if (state.l0Facts?.shotSegments) {
      state.l0Facts.shotSegments.forEach((seg, i) => {
        if (state.frames[i]?.camMotion) seg.camMotion = state.frames[i].camMotion;
      });
    }

    const resCopy = JSON.parse(JSON.stringify(demo.result));
    const diagCopy = demo.deepDiagnosis ? JSON.parse(JSON.stringify(demo.deepDiagnosis)) : resCopy.deepDiagnosis || null;
    if (diagCopy) resCopy.deepDiagnosis = diagCopy;

    state.results = { ai: null, live: null };
    state.results[demo.mode] = resCopy;
    state.deepDiagnosis = diagCopy;
    state.audioFacts = demo.audioFacts ? JSON.parse(JSON.stringify(demo.audioFacts)) : null;
    state.pass2Status = 'done';
    state.aiRoast = null;
    state.roastLoading = false;
    state.directorChat = [];
    state.directorLoading = false;
    state.aiPlatformPacks = null;
    state.platformRewriteLoading = false;
    state.leftRailTab = 'film';

    state.activeShotIdx = 0;
    state.aiSubTab = diagCopy ? 'diagnosis' : 'shots';
    state.liveSubTab = diagCopy ? 'diagnosis' : 'script';
    state.aiViewMode = 'focus';
    state.shotDoneMap = {};
    state.showPromptDiff = true;
    state.shotTrackMap = {};
    state.shotLangMap = {};
    state.shotFixesMap = {};
    state.doctorOpen = false;
    state.showPlatformGuide = false;
    state.globalOverrides = { subject: '', scene: '', lightColor: '', motion: '' };
    state.liveShell = { role: '', pain: '', prop: '' };
    state.checklistState = {};
    state.coverPlan = 'A';
    state.coverStyle = 'impact';
    state.coverFontScale = 1.0;
    state.coverOffsetX = 0;
    state.coverOffsetY = 0;
    state.coverFrameIdx = 0;
    state.coverCustomDataUrl = '';
    state.loopCurrentShot = false;
    state.errorCtx = null;

    // 锁定真实原片初始分作为五维雷达虚线基准
    state.l0BaselineAudit = null;
    captureL0BaselineIfEmpty(demo.mode, resCopy);

    // 若用户配置了 Creator DNA，温和自动预填真人套壳（不破坏已锁定基准分）
    if (demo.mode === 'live') {
      applyCreatorDnaToLiveShellIfEmpty();
      if (state.liveShell.role || state.liveShell.pain || state.liveShell.prop) {
        applyLiveShellInstant(state.results.live, state.liveShell);
      }
    }

    state.phase = 'STUDIO_ACTIVE';
    currentProjectMeta = { starred: false, createdAt: DEMO_ARCHIVE_IDS[demoKey] || Date.now() };
    renderApp();
    try {
      window.scrollTo(0, 0);
    } catch {
      // ignore
    }

    // 幂等写入存档库（固定 demo ID，不重复刷屏，且体验 2 套案例即可直接进多爆款横向对比矩阵）
    saveCurrentProjectFull(DEMO_ARCHIVE_IDS[demoKey] || Date.now()).catch(() => {});
    showToast(`已载入 Studio 5.1 案例「${demo.name}」（含 6 模块诊断书与波形逐字稿）`);
  }

  // ==================== 渲染首屏静态图标与 4 张示范卡 ====================
  function hydrateStaticIconsAndDemos() {
    const cmdIco = document.getElementById('ico-cmd');
    if (cmdIco) cmdIco.innerHTML = ico('search', 14);
    const cmdSearchIco = document.getElementById('ico-cmd-search');
    if (cmdSearchIco) cmdSearchIco.innerHTML = ico('search', 18);
    const dnaIco = document.getElementById('ico-dna');
    if (dnaIco) dnaIco.innerHTML = ico('sliders', 13);
    document.getElementById('ico-archive').innerHTML = ico('archive', 15);
    document.getElementById('ico-settings').innerHTML = ico('settings', 15);
    document.getElementById('btn-pick-video').innerHTML = `${ico('video', 14)} 选视频`;
    document.getElementById('btn-pick-image').innerHTML = `${ico('image', 14)} 传截图`;
    document.getElementById('btn-start-pipeline').innerHTML = `${ico('spark', 15)} 开始体检与拆解`;
    document.getElementById('scan-ico-slot').innerHTML = ico('film', 18);
    syncCreatorDnaPill();

    const demoGrid = document.getElementById('entry-demo-grid');
    if (demoGrid) {
      const demos = Object.values(prompts.getDemos());
      demoGrid.innerHTML = demos
        .map(
          (d) => `
        <button type="button" class="vf-demo-card" data-load-demo="${d.key}">
          <div class="vf-demo-thumb"><img src="${d.frames[0]?.dataUrl || ''}" alt="${esc(d.name)}" /></div>
          <span class="vf-chip ${d.mode === 'live' ? 'hook' : 'accent'}" style="width:fit-content;font-size:10.5px;padding:2px 7px">${esc(d.badge)}</span>
          <strong>${esc(d.name)}</strong>
          <span>${esc(d.desc)}</span>
        </button>`
        )
        .join('');
    }
  }

  function renderEntryPreviewThumbs() {
    const wrap = document.getElementById('entry-media-preview');
    const box = document.getElementById('entry-preview-thumbs');
    if (!wrap || !box) return;
    if (!state.frames.length) {
      wrap.classList.add('hidden');
      return;
    }
    wrap.classList.remove('hidden');
    box.innerHTML =
      state.frames
        .slice(0, 6)
        .map((f) => `<img src="${f.dataUrl}" alt="" style="width:44px;height:32px;border-radius:6px;object-fit:cover;border:1px solid var(--line-1)" />`)
        .join('') + `<span style="font-size:12px;color:var(--text-2);margin-left:4px">已载入 ${state.frames.length} 张画面</span>`;
  }

  async function loadSavedProjectById(projectId) {
    const loaded = await storage.loadProjectWithFrames(Number(projectId));
    if (!loaded) return;
    state.txId++;
    abortPass2('LOAD_PROJECT');
    abortAudioTask();
    setVideoPreviewUrl('', false);
    state.lastVideoFileMeta = null;
    state.projectId = loaded.record.id;
    currentProjectMeta = {
      starred: Boolean(loaded.record.starred),
      createdAt: loaded.record.createdAt || loaded.record.id
    };
    state.sourceTitle = loaded.record.title;
    state.materialText = loaded.record.material;
    state.frames = loaded.frames;
    state.l0Facts = loaded.record.l0Meta || (loaded.frames.length ? media.buildL0Facts(loaded.frames, loaded.frames.length * 3.5) : null);
    state.results = loaded.record.results || { ai: null, live: null };
    const recMode = loaded.record.activeMode || 'ai';
    const restoredDiag =
      state.results[recMode]?.deepDiagnosis ||
      state.results.ai?.deepDiagnosis ||
      state.results.live?.deepDiagnosis ||
      loaded.record.l0Meta?.deepDiagnosis ||
      null;
    state.deepDiagnosis = restoredDiag;
    state.audioFacts = null;
    state.aiRoast = null;
    state.directorChat = [];
    state.aiPlatformPacks = null;
    state.pass2Status = state.results[recMode] ? 'done' : 'idle';
    setMode(recMode);
    state.aiSubTab = restoredDiag ? 'diagnosis' : 'shots';
    state.liveSubTab = restoredDiag ? 'diagnosis' : 'script';
    state.l0BaselineAudit = null;
    if (state.results[recMode]) captureL0BaselineIfEmpty(recMode, state.results[recMode]);
    state.phase = state.results[recMode] || restoredDiag ? 'STUDIO_ACTIVE' : 'L0_READY';
    closeDrawers();
    renderApp();
    try { window.scrollTo(0, 0); } catch {}
    showToast('已无损恢复存档与全部参考帧');
  }

  // ==================== 全局事件路由绑定 ====================
  function bindEvents() {
    cmdPalette?.bind(runCommandById);
    document.getElementById('btn-open-cmd')?.addEventListener('click', () => cmdPalette?.open(runCommandById));
    document.getElementById('brand-home-btn')?.addEventListener('click', () => {
      state.phase = 'IDLE';
      renderApp();
    });
    document.getElementById('btn-toggle-bg')?.addEventListener('click', () => {
      const on = window.ViralFrameCanvas?.toggleInteractive();
      syncBgToggleBtn();
      showToast(on ? '✦ 已开启白日星河互动背景' : '已关闭背景动效');
    });
    syncBgToggleBtn();
    document.getElementById('btn-toggle-theme')?.addEventListener('click', () => {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
    });
    document.getElementById('btn-open-settings')?.addEventListener('click', openSettingsModal);
    document.getElementById('btn-open-shortcuts')?.addEventListener('click', openShortcutsModal);
    document.getElementById('btn-open-archive')?.addEventListener('click', async () => {
      await renderArchiveDrawer();
      document.getElementById('drawer-backdrop')?.classList.remove('hidden');
      document.getElementById('archive-drawer')?.classList.add('open');
    });

    // 首屏 5.0 入口交互：账号视角胶囊 + 视频类型轻选 + 折叠热评线索
    document.getElementById('btn-creator-dna')?.addEventListener('click', openCreatorDnaModal);
    document.querySelectorAll('[data-entry-intent]').forEach((b) => {
      b.addEventListener('click', () => setAnalysisIntent(b.getAttribute('data-entry-intent')));
    });
    document.querySelectorAll('[data-entry-genre]').forEach((b) => {
      b.addEventListener('click', () => setGenre(b.getAttribute('data-entry-genre')));
    });
    document.getElementById('btn-toggle-extra-clues')?.addEventListener('click', (e) => {
      const box = document.getElementById('entry-extra-clues');
      if (!box) return;
      const willShow = box.classList.contains('hidden');
      box.classList.toggle('hidden', !willShow);
      e.currentTarget.textContent = willShow ? '− 收起高赞评论/字幕线索' : '+ 附高赞评论/字幕线索（可选）';
      if (willShow) document.getElementById('entry-extra-comments')?.focus();
    });
    document.getElementById('entry-extra-comments')?.addEventListener('input', (e) => {
      state.extraComments = e.target.value || '';
    });

    // 首屏原有入口交互
    document.querySelectorAll('[data-entry-mode]').forEach((b) => {
      b.addEventListener('click', () => setMode(b.getAttribute('data-entry-mode')));
    });
    document.getElementById('btn-pick-video')?.addEventListener('click', () => document.getElementById('input-video-file')?.click());
    document.getElementById('btn-pick-image')?.addEventListener('click', () => document.getElementById('input-image-file')?.click());
    document.getElementById('entry-clear-media-btn')?.addEventListener('click', () => {
      state.frames = [];
      renderEntryPreviewThumbs();
    });
    document.getElementById('btn-start-pipeline')?.addEventListener('click', handleStartPipelineFromEntry);
    document.getElementById('btn-cancel-scan')?.addEventListener('click', () => {
      state.abortCtrl?.abort('USER_CANCEL');
      abortAudioTask();
      state.phase = 'IDLE';
      renderApp();
    });

    // 选视频 / 传截图 / 拖放文件（保留 <=12MB rawFile 供 Gemini 原生通道 + .srt/.vtt 结构化字幕段）
    document.getElementById('input-video-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      state.sourceTitle = file.name.replace(/\.[^.]+$/, '');
      state.lastVideoFileMeta = {
        fileSize: file.size,
        fileName: file.name,
        mimeType: file.type || 'video/mp4',
        rawFile: file.size <= GEMINI_MAX_BYTES ? file : null
      };
      const url = URL.createObjectURL(file);
      ingestVideoSource(url, true);
    });

    document.getElementById('input-image-file')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).slice(0, 8 - state.frames.length);
      e.target.value = '';
      for (const f of files) {
        try {
          state.frames.push(await media.loadImageFile(f));
        } catch {
          // ignore
        }
      }
      renderEntryPreviewThumbs();
    });

    const dropCard = document.getElementById('entry-drop-card');
    if (dropCard) {
      ['dragenter', 'dragover'].forEach((ev) =>
        dropCard.addEventListener(ev, (e) => {
          e.preventDefault();
          dropCard.classList.add('dragging');
          window.ViralFrameCanvas?.setDragSwirl(true);
        })
      );
      ['dragleave', 'drop'].forEach((ev) =>
        dropCard.addEventListener(ev, (e) => {
          e.preventDefault();
          dropCard.classList.remove('dragging');
          window.ViralFrameCanvas?.setDragSwirl(false);
        })
      );
      dropCard.addEventListener('drop', async (e) => {
        const files = Array.from(e.dataTransfer?.files || []);
        const vid = files.find((f) => f.type.startsWith('video/'));
        if (vid) {
          state.sourceTitle = vid.name.replace(/\.[^.]+$/, '');
          state.lastVideoFileMeta = {
            fileSize: vid.size,
            fileName: vid.name,
            mimeType: vid.type || 'video/mp4',
            rawFile: vid.size <= GEMINI_MAX_BYTES ? vid : null
          };
          ingestVideoSource(URL.createObjectURL(vid), true);
          return;
        }
        const sub = files.find((f) => /\.(srt|vtt|txt)$/i.test(f.name));
        if (sub) {
          try {
            if (typeof media.parseSubtitleFileDetailed === 'function') {
              const det = await media.parseSubtitleFileDetailed(sub);
              const ta = document.getElementById('entry-material-input');
              if (ta) ta.value = `${ta.value ? ta.value + '\n' : ''}${det.text || ''}`;
              if (det.segments?.length) {
                state.audioFacts = setTranscriptSegments(state.audioFacts || { ok: false }, det.segments);
              }
            } else {
              const cleaned = await media.parseSubtitleFile(sub);
              const ta = document.getElementById('entry-material-input');
              if (ta) ta.value = `${ta.value ? ta.value + '\n' : ''}${cleaned}`;
            }
            showToast('已自动清洗并载入带时间戳字幕文案');
          } catch (err) {
            showToast(err.message);
          }
        }
        const imgs = files.filter((f) => f.type.startsWith('image/'));
        for (const im of imgs.slice(0, 8 - state.frames.length)) {
          try {
            state.frames.push(await media.loadImageFile(im));
          } catch {
            // ignore
          }
        }
        renderEntryPreviewThumbs();
      });
    }

    // 全局粘贴：支持贴截图 & 协同切回后非输入态直接 Ctrl+V 渲染 VF-MD v1/v2！
    document.addEventListener('paste', async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgItems = items.filter((it) => it.type.startsWith('image/'));
      if (imgItems.length > 0) {
        e.preventDefault();
        for (const it of imgItems.slice(0, 8 - state.frames.length)) {
          const f = it.getAsFile();
          if (f) {
            try {
              state.frames.push(await media.loadImageFile(f));
            } catch {
              // ignore
            }
          }
        }
        if (state.phase === 'IDLE') renderEntryPreviewThumbs();
        else {
          const b = await media.analyzeImagesBatch(state.frames);
          state.frames = b.frames;
          state.l0Facts = b.l0Facts;
          renderApp();
        }
        showToast(`已粘贴 ${imgItems.length} 张参考图`);
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      const pastedText = e.clipboardData?.getData('text/plain') || '';
      if (pastedText.length > 40 && (/<<<\s*VF_BEGIN/i.test(pastedText) || /@(DIAG|HOOK|SHOT|SHOTA|SHOTB|LINE|DNA)\b/i.test(pastedText) || state.pendingCollab.active)) {
        e.preventDefault();
        importExternalResponse(pastedText);
      }
    });

    // 左栏胶片悬停浮出 1×3 动势三连条气泡（仅桌面精细指针）
    document.addEventListener('mouseover', (e) => {
      const thumb = e.target.closest?.('[data-strip-hover]');
      if (!thumb) return;
      if (window.innerWidth < 1180) return;
      showStripPopover(thumb, Number(thumb.getAttribute('data-strip-hover')));
    });
    document.addEventListener('mouseout', (e) => {
      const thumb = e.target.closest?.('[data-strip-hover]');
      if (!thumb) return;
      if (!thumb.contains(e.relatedTarget)) hideStripPopover();
    });

    // 抽屉与弹窗关闭
    document.getElementById('drawer-backdrop')?.addEventListener('click', closeDrawers);
    document.querySelectorAll('[data-close-drawers]').forEach((b) => b.addEventListener('click', closeDrawers));
    document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    });
    document.getElementById('lb-close-btn')?.addEventListener('click', closeLightbox);
    document.getElementById('lb-prev-btn')?.addEventListener('click', () => openLightbox((state.lightboxIdx - 1 + state.frames.length) % state.frames.length));
    document.getElementById('lb-next-btn')?.addEventListener('click', () => openLightbox((state.lightboxIdx + 1) % state.frames.length));

    // 存档抽屉事件 + 5.0 多片对比控制
    document.querySelectorAll('[data-archive-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        archiveTab = b.getAttribute('data-archive-tab');
        document.querySelectorAll('[data-archive-tab]').forEach((x) => x.classList.toggle('active', x === b));
        renderArchiveDrawer();
      });
    });
    document.getElementById('archive-search-input')?.addEventListener('input', renderArchiveDrawer);
    document.getElementById('btn-toggle-compare-mode')?.addEventListener('click', () => {
      archiveTab = 'projects';
      document.querySelectorAll('[data-archive-tab]').forEach((x) => x.classList.toggle('active', x.getAttribute('data-archive-tab') === 'projects'));
      state.compareMode = !state.compareMode;
      if (!state.compareMode) state.compareIds = [];
      renderArchiveDrawer();
    });
    document.getElementById('btn-clear-compare')?.addEventListener('click', () => {
      state.compareMode = false;
      state.compareIds = [];
      renderArchiveDrawer();
    });
    document.getElementById('btn-open-compare-matrix')?.addEventListener('click', () => {
      openCompareMatrixModalFromIds(state.compareIds);
    });

    document.getElementById('btn-export-backup')?.addEventListener('click', async () => {
      const data = await storage.exportAllBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      exporters.triggerBlobDownload(blob, `viralframe-v5-backup-${Date.now()}.json`);
      showToast('已导出完整存档备份');
    });
    document.getElementById('btn-import-backup')?.addEventListener('click', () => document.getElementById('input-backup-file')?.click());
    document.getElementById('input-backup-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const cnt = await storage.importBackup(JSON.parse(await file.text()));
        await refreshArchiveBadge();
        await renderArchiveDrawer();
        showToast(`已导入 ${cnt} 条存档`);
      } catch {
        showToast('备份文件格式有误');
      }
    });

    // 提词器控制绑定
    document.getElementById('tp-close-btn')?.addEventListener('click', closeTeleprompter);
    document.getElementById('tp-export-offline-btn')?.addEventListener('click', () => {
      exporters.exportOfflineTeleprompterHtml(state.results.live?.scriptGuide?.lines || [], state.sourceTitle);
      showToast('已导出手机离线提词器 HTML');
    });
    document.querySelectorAll('[data-tp-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        stopTpMotion();
        state.tpMode = b.getAttribute('data-tp-mode');
        renderTeleprompterBody();
      });
    });
    document.getElementById('tp-prev-btn')?.addEventListener('click', () => {
      const n = state.results.live?.scriptGuide?.lines?.length || 1;
      state.tpShotIdx = (state.tpShotIdx - 1 + n) % n;
      renderTeleprompterBody();
    });
    document.getElementById('tp-primary-btn')?.addEventListener('click', () => {
      const lines = state.results.live?.scriptGuide?.lines || [];
      if (state.tpMode === 'shot') {
        state.tpShotIdx = (state.tpShotIdx + 1) % Math.max(1, lines.length);
        renderTeleprompterBody();
        return;
      }
      if (state.tpRunning) {
        stopTpMotion();
        renderTeleprompterBody();
      } else {
        let left = 3;
        const cd = document.getElementById('tp-countdown');
        if (cd) {
          cd.textContent = '3';
          cd.classList.remove('hidden');
        }
        tpCdTimer = setInterval(() => {
          left--;
          if (left <= 0) {
            clearInterval(tpCdTimer);
            tpCdTimer = null;
            cd?.classList.add('hidden');
            state.tpRunning = true;
            tpLastTs = 0;
            renderTeleprompterBody();
            tpRafId = requestAnimationFrame(tickTp);
          } else if (cd) {
            cd.textContent = String(left);
          }
        }, 800);
      }
    });
    document.getElementById('tp-mirror-btn')?.addEventListener('click', () => {
      state.tpMirrored = !state.tpMirrored;
      renderTeleprompterBody();
    });
    document.getElementById('tp-fs-range')?.addEventListener('input', (e) => {
      state.tpFontSize = Number(e.target.value);
      renderTeleprompterBody();
    });
    document.getElementById('tp-speed-range')?.addEventListener('input', (e) => {
      state.tpSpeed = Number(e.target.value);
    });

    // ==================== 统一事件委托（覆盖动态渲染的左右栏、诊断书、导演抽屉、对比矩阵与弹窗） ====================
    document.addEventListener('click', async (e) => {
      const target = e.target;
      if (!target.closest('#risk-popover') && !target.closest('.vf-risk-word')) {
        hideRiskPopover();
      }

      const closeModalBtn = target.closest('[data-close-modal]');
      if (closeModalBtn) return closeModal();

      const demoBtn = target.closest('[data-load-demo]');
      if (demoBtn) return loadDemo(demoBtn.getAttribute('data-load-demo'));

      const copyBtn = target.closest('[data-copy-text]');
      if (copyBtn) return copyWithFeedback(copyBtn.getAttribute('data-copy-text'), copyBtn);

      const riskBtn = target.closest('.vf-risk-word');
      if (riskBtn) return showRiskPopover(riskBtn);

      const lbBtn = target.closest('[data-open-lb]');
      if (lbBtn) return openLightbox(Number(lbBtn.getAttribute('data-open-lb')));

      const pickShot = target.closest('[data-pick-shot]');
      if (pickShot) return jumpToShot(Number(pickShot.getAttribute('data-pick-shot')));

      // 左栏 [ 胶片轨 | 逐字稿 ] 切换与逐字稿点句跳秒
      const leftTabBtn = target.closest('[data-left-rail-tab]');
      if (leftTabBtn) {
        state.leftRailTab = leftTabBtn.getAttribute('data-left-rail-tab') === 'transcript' ? 'transcript' : 'film';
        hideStripPopover();
        renderLeftRailAndCompactBar();
        return;
      }
      const jumpSecBtn = target.closest('[data-jump-sec]');
      if (jumpSecBtn) {
        const sec = Number(jumpSecBtn.getAttribute('data-jump-sec'));
        if (Number.isFinite(sec)) seekAndSyncShot(sec);
        return;
      }

      // 双专精台无感切换（红队防爆锁 ②：切台立即中止旧台 Pass 2 防串台！）
      const swStudio = target.closest('[data-switch-studio]');
      if (swStudio) {
        const nextMode = swStudio.getAttribute('data-switch-studio');
        if (state.phase === 'AI_STREAMING') {
          state.abortCtrl?.abort('SWITCH_MODE');
        }
        abortPass2('SWITCH_MODE');
        setMode(nextMode);
        state.phase = state.results[nextMode] || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY';
        renderApp();
        return;
      }

      // 实帧 5 色色卡点击：复制 HEX + AI 模式下可选同步反哺光影色调
      const swBtn = target.closest('[data-swatch-hex]');
      if (swBtn) {
        const hex = swBtn.getAttribute('data-swatch-hex');
        const lbl = swBtn.getAttribute('data-swatch-label') || '';
        copyWithFeedback(hex, null, `已复制实帧色号 ${hex}（${lbl}）`);
        if (state.activeMode === 'ai' && state.results.ai) {
          pushUndoSnapshot();
          state.globalOverrides.lightColor = `${lbl}(${hex})主调电影光影`;
          renderRightStudio();
          showToast(`已复制 ${hex} 并同步反哺全片光影色调`);
        }
        return;
      }

      // 5.0 诊断书底条直通生产台 & 手动触发 Pass 2（Ollama 按需触发或错误重试）
      const enterProdBtn = target.closest('[data-enter-production]');
      if (enterProdBtn) {
        const tab = enterProdBtn.getAttribute('data-enter-production');
        if (state.activeMode === 'live') state.liveSubTab = tab || 'script';
        else state.aiSubTab = tab || 'shots';
        renderRightStudio();
        if (!state.results[state.activeMode] && state.deepDiagnosis && state.pass2Status !== 'running') {
          const cfg = llm.getConfig();
          if (cfg.apiKey || llm.isOllamaConfig(cfg)) {
            runPass2CompileBackground(state.txId, state.activeMode, state.deepDiagnosis);
          }
        }
        return;
      }
      const triggerP2Btn = target.closest('[data-trigger-pass2]');
      if (triggerP2Btn) {
        const targetM = triggerP2Btn.getAttribute('data-trigger-pass2') || state.activeMode;
        if (!state.deepDiagnosis) return runDeepAnalyzeAPI();
        const cfg = llm.getConfig();
        if (!cfg.apiKey && !llm.isOllamaConfig(cfg)) return openCollabModal();
        runPass2CompileBackground(state.txId, targetM, state.deepDiagnosis);
        return;
      }

      // 5.0 Ask Director 导演侧边抽屉交互
      if (target.closest('#open-director-drawer-btn') || target.closest('[data-dock-director]')) {
        return openDirectorDrawer();
      }
      const openDirQuick = target.closest('[data-open-director-quick]');
      if (openDirQuick) {
        return openDirectorDrawer(openDirQuick.getAttribute('data-open-director-quick'));
      }
      const dirQuick = target.closest('[data-director-quick]');
      if (dirQuick) {
        return sendAskDirector({ quickAction: dirQuick.getAttribute('data-director-quick') });
      }
      if (target.closest('#director-chat-send')) {
        const inp = document.getElementById('director-chat-input');
        const q = (inp?.value || '').trim();
        if (inp) inp.value = '';
        return sendAskDirector({ question: q });
      }
      if (target.closest('#director-clear-btn')) {
        state.directorChat = [];
        renderDirectorDrawerBody();
        return showToast('已清空导演对话记录');
      }
      const applyPatchBtn = target.closest('[data-apply-director-patch]');
      if (applyPatchBtn) {
        return applyDirectorPatch(Number(applyPatchBtn.getAttribute('data-apply-director-patch')));
      }

      // 5.0 多爆款对比矩阵弹窗内按钮
      if (target.closest('#btn-run-compare-ai')) return runCompareMatrixAiFlow();
      if (target.closest('#btn-apply-master-template')) return applyMasterTemplateToNewDraft();

      // 5.0 4 平台 AI 原生改写按钮
      if (target.closest('#btn-ai-rewrite-platforms')) return runAiPlatformRewriteFlow();

      // L0 1/2 强引导按钮 & 顶栏全局按钮
      if (target.closest('#l0-run-api-btn') || target.closest('#banner-retry-btn')) return runDeepAnalyzeAPI();
      if (target.closest('#l0-run-collab-btn') || target.closest('#banner-collab-btn') || target.closest('#banner-open-paste-btn')) return openCollabModal();
      if (target.closest('#l0-config-key-btn')) return openSettingsModal();
      if (target.closest('#banner-dismiss-err')) { state.errorCtx = null; return renderGlobalBanner(); }
      if (target.closest('#banner-dismiss-collab')) { state.pendingCollab.active = false; return renderGlobalBanner(); }
      if (target.closest('#btn-abort-stream')) { state.abortCtrl?.abort('USER_CANCEL'); abortPass2('USER_CANCEL'); return; }
      if (target.closest('#topbar-undo-btn')) { if (undo()) { renderApp(); showToast('已撤销上一步'); } return; }
      if (target.closest('#topbar-export-btn') || target.closest('#open-export-modal-btn') || target.closest('[data-dock-export]')) return openExportHubModal();
      if (target.closest('#open-viral-audit-btn') || target.closest('[data-open-audit]')) return openViralAuditModal();
      const evalPlatBtn = target.closest('[data-eval-platform]');
      if (evalPlatBtn) {
        state.evalPlatform = evalPlatBtn.getAttribute('data-eval-platform') || 'douyin';
        renderRightStudio();
        const modalOpen = !document.getElementById('modal-backdrop')?.classList.contains('hidden') && Boolean(document.querySelector('.vf-quad-svg'));
        if (modalOpen) openViralAuditModal();
        return;
      }
      if (target.closest('#open-publish-drawer-btn')) return openPublishDrawer();
      const pubPlatBtn = target.closest('[data-pub-plat]');
      if (pubPlatBtn) {
        state.publishPlatform = pubPlatBtn.getAttribute('data-pub-plat');
        return openPublishDrawer();
      }
      if (target.closest('#btn-capture-cur-frame')) return captureCurrentVideoFrame(false);
      if (target.closest('#btn-replace-cur-frame')) return captureCurrentVideoFrame(true);
      if (target.closest('#btn-delete-cur-frame')) return deleteActiveFrame();
      if (target.closest('#btn-loop-cur-shot')) {
        state.loopCurrentShot = !state.loopCurrentShot;
        renderLeftRailAndCompactBar();
        showToast(state.loopCurrentShot ? '已开启当前镜头 AB 循环播放' : '已关闭 AB 循环');
        return;
      }
      if (target.closest('#left-edit-source-btn') || target.closest('#compact-edit-source-btn')) {
        state.phase = 'IDLE';
        renderApp();
        renderEntryPreviewThumbs();
        return;
      }
      if (target.closest('#left-new-task-btn')) {
        state.txId++;
        abortPass2('NEW_TASK');
        abortAudioTask();
        setVideoPreviewUrl('', false);
        state.lastVideoFileMeta = null;
        state.frames = [];
        state.l0Facts = null;
        state.audioFacts = null;
        state.results = { ai: null, live: null };
        state.deepDiagnosis = null;
        state.aiRoast = null;
        state.pass2Status = 'idle';
        state.directorChat = [];
        state.l0BaselineAudit = null;
        state.projectId = null;
        state.materialText = '';
        state.extraComments = '';
        const ta = document.getElementById('entry-material-input');
        if (ta) ta.value = '';
        const cta = document.getElementById('entry-extra-comments');
        if (cta) cta.value = '';
        state.phase = 'IDLE';
        renderApp();
        renderEntryPreviewThumbs();
        return;
      }

      // AI 专精台事件（含 3 Tab 切换、Ollama 按需触发 Pass 2、分镜墙双视图、打卡、急救箱）
      const aiTabBtn = target.closest('[data-ai-subtab]');
      if (aiTabBtn) {
        const nextTab = aiTabBtn.getAttribute('data-ai-subtab');
        state.aiSubTab = nextTab;
        renderRightStudio();
        if (nextTab !== 'diagnosis' && !state.results.ai && state.deepDiagnosis && state.pass2Status !== 'running') {
          const cfg = llm.getConfig();
          if (cfg.apiKey || llm.isOllamaConfig(cfg)) {
            runPass2CompileBackground(state.txId, 'ai', state.deepDiagnosis);
          }
        }
        return;
      }
      const aiViewBtn = target.closest('[data-ai-view]');
      if (aiViewBtn) { state.aiViewMode = aiViewBtn.getAttribute('data-ai-view'); return renderRightStudio(); }
      const openFocusBtn = target.closest('[data-open-focus-shot]');
      if (openFocusBtn) {
        state.aiViewMode = 'focus';
        return jumpToShot(Number(openFocusBtn.getAttribute('data-open-focus-shot')));
      }
      const toggleDoneBtn = target.closest('[data-toggle-done]');
      if (toggleDoneBtn) {
        const [idxStr, kind] = toggleDoneBtn.getAttribute('data-toggle-done').split(':');
        const idx = Number(idxStr);
        if (!state.shotDoneMap[idx]) state.shotDoneMap[idx] = { img: false, vid: false };
        state.shotDoneMap[idx][kind] = !state.shotDoneMap[idx][kind];
        renderRightStudio();
        return;
      }
      if (target.closest('#ai-toggle-diff-btn')) {
        state.showPromptDiff = !state.showPromptDiff;
        return renderRightStudio();
      }
      if (target.closest('#ai-open-theme-swap')) return openThemeSwapModal();
      if (target.closest('#ai-toggle-lock-btn')) { state.lockConsistency = !state.lockConsistency; return renderRightStudio(); }
      if (target.closest('#ai-toggle-doctor-btn')) { state.doctorOpen = !state.doctorOpen; return renderRightStudio(); }
      if (target.closest('#ai-toggle-guide-btn') || target.closest('#ai-close-guide-btn')) { state.showPlatformGuide = !state.showPlatformGuide; return renderRightStudio(); }
      if (target.closest('#prev-shot-btn') || target.closest('[data-dock-prev]')) {
        const n = state.results.ai?.shots?.length || state.frames.length || 1;
        return jumpToShot((state.activeShotIdx - 1 + n) % n);
      }
      if (target.closest('#next-shot-btn') || target.closest('[data-dock-next]')) {
        const n = state.results.ai?.shots?.length || state.frames.length || 1;
        return jumpToShot((state.activeShotIdx + 1) % n);
      }

      const cycStrat = target.closest('[data-cycle-strategy]');
      if (cycStrat) {
        const idx = Number(cycStrat.getAttribute('data-cycle-strategy'));
        const s = state.results.ai?.shots?.[idx];
        if (s) {
          pushUndoSnapshot();
          const order = ['i2v_first', 'i2v_flf', 'subject_ref'];
          s.genStrategy = order[(order.indexOf(s.genStrategy) + 1) % order.length];
          renderRightStudio();
          schedulePersistMeta();
        }
        return;
      }

      const trackBtn = target.closest('[data-shot-track]');
      if (trackBtn) { state.shotTrackMap[state.activeShotIdx] = trackBtn.getAttribute('data-shot-track'); return renderRightStudio(); }
      const langBtn = target.closest('[data-shot-lang]');
      if (langBtn) { state.shotLangMap[state.activeShotIdx] = langBtn.getAttribute('data-shot-lang'); return renderRightStudio(); }
      const endBtn = target.closest('[data-endframe]');
      if (endBtn) { state.shotShowEndFrame[state.activeShotIdx] = endBtn.getAttribute('data-endframe') === '1'; return renderRightStudio(); }

      const docBtn = target.closest('[data-doctor-id]');
      if (docBtn) {
        const id = docBtn.getAttribute('data-doctor-id');
        if (!state.shotFixesMap[state.activeShotIdx]) state.shotFixesMap[state.activeShotIdx] = new Set();
        const set = state.shotFixesMap[state.activeShotIdx];
        if (set.has(id)) set.delete(id);
        else set.add(id);
        return renderRightStudio();
      }
      if (target.closest('#ai-clear-doctors')) {
        state.shotFixesMap[state.activeShotIdx] = new Set();
        return renderRightStudio();
      }

      if (target.closest('#copy-compiled-prompt-btn') || target.closest('[data-dock-copy-ai]')) {
        const promptEl = document.getElementById('ai-compiled-prompt-text');
        const txt = promptEl?.getAttribute('data-raw-prompt') || promptEl?.textContent || '';
        if (!txt && state.results.ai?.shots?.[state.activeShotIdx]) {
          const c = compileShotPrompt(state.results.ai.shots[state.activeShotIdx], state.results.ai.visualDna, { track: 'image' });
          return copyWithFeedback(c.text, target.closest('button'), '已复制本镜画面生成词');
        }
        return copyWithFeedback(txt, target.closest('button'), '已复制按平台编译的画面生成词');
      }

      const editShotBtn = target.closest('[data-edit-shot]');
      if (editShotBtn) { state.editingShotIdx = Number(editShotBtn.getAttribute('data-edit-shot')); return renderRightStudio(); }
      if (target.closest('[data-cancel-shot-edit]')) { state.editingShotIdx = null; return renderRightStudio(); }
      const saveShotBtn = target.closest('[data-save-shot-edit]');
      if (saveShotBtn) {
        const idx = Number(saveShotBtn.getAttribute('data-save-shot-edit'));
        const val = document.getElementById('ai-shot-edit-input')?.value?.trim() || '';
        const s = state.results.ai?.shots?.[idx];
        if (s && val) {
          pushUndoSnapshot();
          const tr = state.shotTrackMap[idx] || 'image';
          const lg = state.shotLangMap[idx] || (state.targetPlatform === 'mj' || state.targetPlatform === 'runway_sora' ? 'en' : 'zh');
          if (tr === 'motion') s[lg === 'en' ? 'motionPromptEn' : 'motionPromptZh'] = val;
          else if (tr === 'full') s[lg === 'en' ? 'promptEn' : 'promptZh'] = val;
          else s[lg === 'en' ? 'imagePromptEn' : 'imagePromptZh'] = val;
          state.shotFixesMap[idx] = new Set();
          schedulePersistMeta();
        }
        state.editingShotIdx = null;
        renderRightStudio();
        showToast('已保存微调画面词');
        return;
      }

      const refBtn = target.closest('[data-refine-shot]');
      if (refBtn) {
        state.refiningShotIdx = state.refiningShotIdx === state.activeShotIdx ? null : state.activeShotIdx;
        return renderRightStudio();
      }
      if (target.closest('#ai-cancel-single-refine')) { state.refiningShotIdx = null; return renderRightStudio(); }
      if (target.closest('#ai-run-single-refine')) {
        const ins = document.getElementById('ai-refine-instruction')?.value?.trim();
        if (!ins) return showToast('请先输入你想怎么改这一镜');
        const idx = state.activeShotIdx;
        const bundle = prompts.buildSingleShotRefineBundle(state.results.ai, idx, ins);
        if (!llm.getConfig().apiKey && !llm.isOllamaConfig(llm.getConfig())) {
          copyWithFeedback(`${bundle.systemPrompt}\n\n${bundle.userPrompt}`, target.closest('button'), '未填 API Key：已复制极短单镜精修指令，可直接发豆包！');
          return;
        }
        const btn = target.closest('button');
        btn.disabled = true;
        btn.textContent = '重拆中...';
        try {
          const newShot = await llm.refineSingleShotWithAPI({
            systemPrompt: bundle.systemPrompt,
            userPrompt: bundle.userPrompt,
            frame: state.frames[idx]
          });
          pushUndoSnapshot();
          state.results.ai.shots[idx] = { ...state.results.ai.shots[idx], ...newShot };
          state.refiningShotIdx = null;
          renderRightStudio();
          schedulePersistMeta();
          showToast(`已完成镜头 ${idx + 1} 局部重拆（可 Ctrl+Z 撤销）`);
        } catch (err) {
          showToast(err.message);
          btn.disabled = false;
          btn.textContent = '仅重拆此镜';
        }
        return;
      }

      const saveSnp = target.closest('[data-save-snippet]');
      if (saveSnp) {
        const dna = state.results.ai?.visualDna;
        if (dna?.stylePrefixZh) {
          await storage.saveSnippet({ type: 'style', title: `${state.sourceTitle || '爆款'}画风锁词`, content: dna.stylePrefixZh });
          showToast('已收藏到个人爆款弹药夹！');
        }
        return;
      }

      // 真人专精台事件（含 3 Tab 切换与 Ollama 按需触发 Pass 2）
      const liveTabBtn = target.closest('[data-live-subtab]');
      if (liveTabBtn) {
        const nextTab = liveTabBtn.getAttribute('data-live-subtab');
        state.liveSubTab = nextTab;
        renderRightStudio();
        if (nextTab !== 'diagnosis' && !state.results.live && state.deepDiagnosis && state.pass2Status !== 'running') {
          const cfg = llm.getConfig();
          if (cfg.apiKey || llm.isOllamaConfig(cfg)) {
            runPass2CompileBackground(state.txId, 'live', state.deepDiagnosis);
          }
        }
        return;
      }
      if (target.closest('#open-teleprompter-btn') || target.closest('[data-dock-tp]')) return openTeleprompter();
      if (target.closest('#live-open-cover-drawer') || target.closest('[data-dock-cover]')) return openCoverDrawerForNarrow();
      if (target.closest('#live-copy-script-btn')) {
        const txt = (state.results.live?.scriptGuide?.lines || []).map((l) => `【${l.section}】\n${l.spokenText}`).join('\n\n');
        return copyWithFeedback(txt, target.closest('button'), '已复制完整口播稿');
      }
      if (target.closest('#live-export-sheet-btn')) {
        const curRes = state.results.live;
        await exporters.exportMobileProductionSheetPng({
          mode: 'live',
          title: state.sourceTitle || curRes?.meta?.formType,
          summary: curRes?.meta?.whyItWorks || '',
          l0Facts: state.l0Facts,
          result: curRes,
          frames: state.frames
        });
        return showToast('已下载高清手机拍摄通告长图 PNG！');
      }

      const shotToAiBtn = target.closest('[data-shot-to-ai]');
      if (shotToAiBtn) return openLiveShotToAiModal(Number(shotToAiBtn.getAttribute('data-shot-to-ai')));

      const presetBtn = target.closest('[data-live-color-preset]');
      if (presetBtn) { state.liveColorPreset = presetBtn.getAttribute('data-live-color-preset'); return renderRightStudio(); }

      const coverPlanBtn = target.closest('[data-cover-plan]');
      if (coverPlanBtn) {
        state.coverPlan = coverPlanBtn.getAttribute('data-cover-plan');
        const liveRes = state.results.live;
        if (liveRes) {
          const ab = liveRes.publishKit?.coverAbTest;
          const inp = document.getElementById('vf-cover-text-input');
          if (inp) inp.value = state.coverPlan === 'B' && ab?.planB?.coverText ? ab.planB.coverText : liveRes.coverAndTitle?.coverText || '';
          document.querySelectorAll('[data-cover-plan]').forEach((b) => b.classList.toggle('active', b === coverPlanBtn));
          paintInlineCoverCanvas(liveRes);
        }
        return;
      }

      const coverStyleBtn = target.closest('[data-cover-style]');
      if (coverStyleBtn) {
        state.coverStyle = coverStyleBtn.getAttribute('data-cover-style');
        document.querySelectorAll('[data-cover-style]').forEach((b) => b.classList.toggle('active', b === coverStyleBtn));
        return paintInlineCoverCanvas(state.results.live);
      }

      if (target.closest('#vf-cover-next-frame')) {
        state.coverCustomDataUrl = '';
        const cnt = Math.max(1, state.frames.length);
        state.coverFrameIdx = (state.coverFrameIdx + 1) % cnt;
        const btn = document.getElementById('vf-cover-next-frame');
        if (btn) btn.textContent = `换帧 ${state.coverFrameIdx + 1}/${cnt}`;
        return paintInlineCoverCanvas(state.results.live);
      }

      if (target.closest('#vf-cover-upload-btn')) {
        document.getElementById('vf-cover-upload-input')?.click();
        return;
      }

      if (target.closest('#vf-toggle-safezone-btn')) {
        state.coverShowSafeZone = !state.coverShowSafeZone;
        const btn = target.closest('#vf-toggle-safezone-btn');
        btn.classList.toggle('danger', state.coverShowSafeZone);
        btn.textContent = state.coverShowSafeZone ? '禁区线开' : '禁区线关';
        return paintInlineCoverCanvas(state.results.live);
      }

      if (target.closest('#vf-toggle-fitmode-btn')) {
        state.coverFitMode = state.coverFitMode === 'blur-pad' ? 'cover' : 'blur-pad';
        target.closest('#vf-toggle-fitmode-btn').textContent = state.coverFitMode === 'blur-pad' ? '模糊留全' : '满屏裁切';
        return paintInlineCoverCanvas(state.results.live);
      }

      if (target.closest('#vf-export-cover-png-btn')) {
        try {
          await exporters.exportCoverPng(getCoverRenderOptions(state.results.live), `viralframe-cover-${state.coverPlan}.png`);
          showToast('已下载 1080×1920 高清无红线封面 PNG');
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const editLineBtn = target.closest('[data-edit-line]');
      if (editLineBtn) { state.editingLineIdx = Number(editLineBtn.getAttribute('data-edit-line')); return renderRightStudio(); }
      if (target.closest('[data-cancel-line]')) { state.editingLineIdx = null; return renderRightStudio(); }
      const saveLineBtn = target.closest('[data-save-line]');
      if (saveLineBtn) {
        const idx = Number(saveLineBtn.getAttribute('data-save-line'));
        const val = document.getElementById(`live-line-edit-${idx}`)?.value?.trim() || '';
        const line = state.results.live?.scriptGuide?.lines?.[idx];
        if (line && val) {
          pushUndoSnapshot();
          line.spokenText = val;
          line.userEdited = true;
          schedulePersistMeta();
        }
        state.editingLineIdx = null;
        return renderRightStudio();
      }
      const resetLineBtn = target.closest('[data-reset-line]');
      if (resetLineBtn) {
        const idx = Number(resetLineBtn.getAttribute('data-reset-line'));
        const line = state.results.live?.scriptGuide?.lines?.[idx];
        if (line) {
          pushUndoSnapshot();
          line.userEdited = false;
          applyLiveShellInstant(state.results.live, state.liveShell);
          renderRightStudio();
          schedulePersistMeta();
        }
        return;
      }

      if (target.closest('#live-ai-polish-btn')) {
        const sh = state.liveShell;
        if (!sh.role && !sh.pain && !sh.prop) return showToast('请先在上方 3 格填入你的行业、痛点或道具');
        const bundle = prompts.buildLiveShellPolishBundle(state.results.live, sh);
        if (!llm.getConfig().apiKey && !llm.isOllamaConfig(llm.getConfig())) {
          return copyWithFeedback(`${bundle.systemPrompt}\n\n${bundle.userPrompt}`, target.closest('button'), '未填 API Key：已复制顺口润色指令发豆包即可');
        }
        const btn = target.closest('button');
        btn.disabled = true;
        btn.textContent = '润色中...';
        try {
          const resp = await llm.remixWithAPI({ mode: 'live', systemPrompt: bundle.systemPrompt, userPrompt: bundle.userPrompt });
          const parsed = llm.repairTruncatedJson(resp.text);
          if (parsed && Array.isArray(parsed.lines)) {
            pushUndoSnapshot();
            if (parsed.coverText) state.results.live.coverAndTitle.coverText = parsed.coverText;
            if (Array.isArray(parsed.titleFormulas) && parsed.titleFormulas.length) state.results.live.coverAndTitle.titleFormulas = parsed.titleFormulas;
            state.results.live.scriptGuide.lines = parsed.lines.map((l, i) => ({
              ...(state.results.live.scriptGuide.lines[i] || {}),
              ...l,
              userEdited: false
            }));
            renderRightStudio();
            schedulePersistMeta();
            showToast('AI 已将 3 格信息润色进全稿与封面（可 Ctrl+Z 撤销）');
          }
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = `${ico('spark', 13)} AI 顺口润色`;
        }
        return;
      }

      // 存档加载/标星/删除
      const starBtn = target.closest('[data-star-project]');
      if (starBtn) {
        e.stopPropagation();
        const starId = Number(starBtn.getAttribute('data-star-project'));
        const updated = await storage.toggleStar(starId);
        if (updated && Number(state.projectId) === starId) {
          currentProjectMeta.starred = Boolean(updated.starred);
        }
        return renderArchiveDrawer();
      }
      const delBtn = target.closest('[data-del-project]');
      if (delBtn) {
        e.stopPropagation();
        const delId = Number(delBtn.getAttribute('data-del-project'));
        state.compareIds = state.compareIds.filter((x) => Number(x) !== delId);
        await storage.deleteProject(delId);
        await refreshArchiveBadge();
        return renderArchiveDrawer();
      }
      const delSnp = target.closest('[data-del-snippet]');
      if (delSnp) {
        await storage.deleteSnippet(delSnp.getAttribute('data-del-snippet'));
        return renderArchiveDrawer();
      }
      const loadProj = target.closest('[data-load-project]');
      if (loadProj && !state.compareMode) {
        return loadSavedProjectById(Number(loadProj.getAttribute('data-load-project')));
      }

      // 文档兜底复制
      if (target.closest('[data-copy-raw-md]')) {
        return copyWithFeedback(state.results[state.activeMode]?.rawMarkdown || '', target.closest('button'));
      }
      const rawBlk = target.closest('[data-copy-raw-blk]');
      if (rawBlk) {
        const blk = state.results[state.activeMode]?.extractedBlocks?.[Number(rawBlk.getAttribute('data-copy-raw-blk'))];
        return copyWithFeedback(blk?.content || '', rawBlk);
      }
    });

    // Change 委托（平台方言下拉 / 开拍自查清单 / 封面自拍图上传 / 存档库多片对比多选）
    document.addEventListener('change', async (e) => {
      if (e.target.hasAttribute('data-compare-pick')) {
        const id = Number(e.target.getAttribute('data-compare-pick'));
        if (e.target.checked) {
          if (state.compareIds.length >= 4) {
            e.target.checked = false;
            return showToast('最多选择 4 条爆款进行横向对比');
          }
          if (!state.compareIds.includes(id)) state.compareIds.push(id);
        } else {
          state.compareIds = state.compareIds.filter((x) => x !== id);
        }
        renderArchiveDrawer();
        return;
      }
      if (e.target.hasAttribute('data-eval-audience')) {
        state.evalAudience = e.target.value || 'auto';
        renderRightStudio();
        const modalOpen = !document.getElementById('modal-backdrop')?.classList.contains('hidden') && Boolean(document.querySelector('.vf-quad-svg'));
        if (modalOpen) openViralAuditModal();
        return;
      }
      if (e.target.id === 'ai-platform-select') {
        state.targetPlatform = e.target.value;
        state.shotLangMap[state.activeShotIdx] = state.targetPlatform === 'mj' || state.targetPlatform === 'runway_sora' ? 'en' : 'zh';
        renderRightStudio();
        return;
      }
      if (e.target.id === 'vf-cover-upload-input') {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const loaded = await media.loadImageFile(file);
          state.coverCustomDataUrl = loaded.dataUrl;
          state.coverOffsetX = 0;
          state.coverOffsetY = 0;
          paintInlineCoverCanvas(state.results.live);
          showToast('已替换为你的自拍/实拍封面底图（可按住拖动微调构图）');
        } catch (err) {
          showToast(err.message || '图片载入失败');
        }
        return;
      }
      if (e.target.hasAttribute('data-check-idx')) {
        const idx = Number(e.target.getAttribute('data-check-idx'));
        state.checklistState[idx] = e.target.checked;
        renderRightStudio();
      }
    });

    // Input 委托（3 格套壳 16ms rAF 热同步 + 封面大字实时重绘 Canvas，兼容中文 IME）
    document.addEventListener('compositionstart', () => { isComposing = true; });
    document.addEventListener('compositionend', (e) => {
      isComposing = false;
      handleLiveRealtimeInput(e.target);
    });
    document.addEventListener('input', (e) => {
      if (isComposing) return;
      handleLiveRealtimeInput(e.target);
    });

    function handleLiveRealtimeInput(el) {
      if (!el) return;
      if (el.id === 'vf-cover-fs-range') {
        state.coverFontScale = Number(el.value) || 1.0;
        paintInlineCoverCanvas(state.results.live);
        return;
      }
      if (el.id === 'vf-cover-text-input') {
        const liveRes = state.results.live;
        if (!liveRes) return;
        if (state.coverPlan === 'B' && liveRes.publishKit?.coverAbTest?.planB) {
          liveRes.publishKit.coverAbTest.planB.coverText = el.value;
        } else {
          liveRes.coverAndTitle.coverText = el.value;
          liveRes.coverAndTitle.userLockedCover = true;
        }
        paintInlineCoverCanvas(liveRes);
        schedulePersistMeta();
        return;
      }

      if (el.id === 'shell-role-input' || el.id === 'shell-pain-input' || el.id === 'shell-prop-input') {
        state.liveShell = {
          role: document.getElementById('shell-role-input')?.value || '',
          pain: document.getElementById('shell-pain-input')?.value || '',
          prop: document.getElementById('shell-prop-input')?.value || ''
        };
        if (shellRafId) cancelAnimationFrame(shellRafId);
        shellRafId = requestAnimationFrame(() => {
          const liveRes = state.results.live;
          if (!liveRes) return;
          applyLiveShellInstant(liveRes, state.liveShell);
          const rows = document.querySelectorAll('.vf-script-row');
          (liveRes.scriptGuide?.lines || []).forEach((l, i) => {
            const textEl = rows[i]?.querySelector('.vf-script-text');
            if (textEl) textEl.innerHTML = compliance.highlightHtml(l.spokenText, `data-risk-scope="line" data-risk-idx="${i}"`);
          });
          const curTxt = (liveRes.scriptGuide?.lines || []).map((l) => l.spokenText || '').join(' ');
          const origTxt = (liveRes.scriptGuide?.lines || []).map((l) => l.originalSpokenText || l.spokenText || '').join(' ');
          const origR = compliance.evaluateOriginality(origTxt, curTxt);
          const origChip = document.getElementById('live-orig-chip');
          if (origChip) {
            origChip.textContent = origR.label;
            origChip.className = `vf-chip ${origR.risk === 'warn' ? 'warn' : 'cta'}`;
          }
          document.getElementById('live-orig-warn-banner')?.classList.toggle('hidden', origR.risk !== 'warn');
          const auditBtn = document.getElementById('open-viral-audit-btn');
          if (auditBtn) {
            const au = viralScore.computeViralAudit({
              mode: 'live',
              l0Facts: state.l0Facts,
              audioFacts: state.audioFacts,
              diagnosis: state.deepDiagnosis || liveRes?.deepDiagnosis || null,
              result: liveRes,
              liveShell: state.liveShell,
              l0Baseline: state.l0BaselineAudit,
              aiRoast: state.aiRoast,
              evalPlatform: state.evalPlatform,
              evalAudience: state.evalAudience,
              analysisIntent: state.analysisIntent
            });
            const q = au.dualAxis.quadrant;
            auditBtn.className = `vf-chip ${q.tone}`;
            auditBtn.innerHTML = `${ico('shield', 12)} <strong class="tnum">流${au.dualAxis.trafficTier}·转${au.dualAxis.conversionTier}</strong> · ${esc(q.code)}`;
          }
          const coverInp = document.getElementById('vf-cover-text-input');
          if (coverInp && !liveRes.coverAndTitle?.userLockedCover && state.coverPlan === 'A') {
            coverInp.value = liveRes.coverAndTitle?.coverText || '';
          }
          paintInlineCoverCanvas(liveRes);
          schedulePersistMeta();
        });
      }
    }

    // 窗口切回刷新协同引导条
    window.addEventListener('focus', () => {
      if (state.pendingCollab.active) renderGlobalBanner();
    });

    // 移动端软键盘弹起监听，自动隐去底部拇指 Dock 防遮光标
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        const kbOpen = window.innerHeight - window.visualViewport.height > 140;
        document.body.classList.toggle('kb-open', kbOpen);
      });
    }

    // ==================== 桌面端全链路快捷键（新增 A 唤起 Ask Director） ====================
    document.addEventListener('keydown', (e) => {
      // Ask Director 输入框 Enter 发送（Shift+Enter 换行）
      if (e.target?.id === 'director-chat-input' && e.key === 'Enter' && !e.shiftKey && !isComposing) {
        e.preventDefault();
        const q = (e.target.value || '').trim();
        e.target.value = '';
        sendAskDirector({ question: q });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdPalette?.isOpen()) cmdPalette.close();
        else cmdPalette?.open(runCommandById);
        return;
      }

      const tag = document.activeElement?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

      if (e.key === 'Escape') {
        if (cmdPalette?.isOpen()) return cmdPalette.close();
        if (state.lightboxIdx >= 0) return closeLightbox();
        if (state.tpOpen) return closeTeleprompter();
        if (!document.getElementById('modal-backdrop')?.classList.contains('hidden')) return closeModal();
        if (document.getElementById('archive-drawer')?.classList.contains('open') || document.getElementById('side-tool-drawer')?.classList.contains('open')) return closeDrawers();
        if (state.editingShotIdx !== null || state.editingLineIdx !== null) {
          state.editingShotIdx = null;
          state.editingLineIdx = null;
          return renderRightStudio();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey ? redo() : undo()) {
          renderApp();
          showToast(e.shiftKey ? '已重做' : '已撤销');
        }
        return;
      }

      if (inInput) return;

      if (e.key === '?') return openShortcutsModal();
      if (state.phase === 'IDLE' || state.phase === 'L0_SCANNING') return;

      if (e.altKey && e.key === '1') { e.preventDefault(); abortPass2('ALT_SWITCH'); setMode('ai'); state.phase = state.results.ai || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY'; return renderApp(); }
      if (e.altKey && e.key === '2') { e.preventDefault(); abortPass2('ALT_SWITCH'); setMode('live'); state.phase = state.results.live || state.deepDiagnosis ? 'STUDIO_ACTIVE' : 'L0_READY'; return renderApp(); }

      if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (activeSideDrawerKind === 'director' && document.getElementById('side-tool-drawer')?.classList.contains('open')) {
          closeDrawers();
        } else {
          openDirectorDrawer();
        }
        return;
      }

      if (e.key.toLowerCase() === 'j' || e.key === ']') {
        const n = state.results[state.activeMode]?.shots?.length || state.frames.length || 1;
        return jumpToShot((state.activeShotIdx + 1) % n);
      }
      if (e.key.toLowerCase() === 'k' || e.key === '[') {
        const n = state.results[state.activeMode]?.shots?.length || state.frames.length || 1;
        return jumpToShot((state.activeShotIdx - 1 + n) % n);
      }
      if (/^[1-8]$/.test(e.key)) {
        return jumpToShot(Number(e.key) - 1);
      }
      if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) {
        if (state.activeMode === 'ai') {
          const promptEl = document.getElementById('ai-compiled-prompt-text');
          const txt = promptEl?.getAttribute('data-raw-prompt') || promptEl?.textContent || '';
          if (txt) copyWithFeedback(txt, null, '快捷键已复制当前镜画面词');
        }
        return;
      }
      if (e.key.toLowerCase() === 'd') return openViralAuditModal();
      if (e.key.toLowerCase() === 'p') return openPublishDrawer();
      if (e.key.toLowerCase() === 'g' && state.activeMode === 'ai' && state.results.ai) {
        state.aiSubTab = 'shots';
        state.aiViewMode = state.aiViewMode === 'board' ? 'focus' : 'board';
        return renderRightStudio();
      }
      if (e.key.toLowerCase() === 't') {
        if (state.tpOpen) closeTeleprompter();
        else if (state.results.live) openTeleprompter();
        return;
      }
      if (e.key.toLowerCase() === 'e') return openExportHubModal();
      if (e.key === ' ') {
        if (state.tpOpen) {
          e.preventDefault();
          document.getElementById('tp-primary-btn')?.click();
        } else {
          const vid = document.getElementById('studio-sync-video');
          if (vid) {
            e.preventDefault();
            if (vid.paused) vid.play().catch(() => {});
            else vid.pause();
          }
        }
      }
    });
  }

  // ==================== 启动引导 ====================
  async function bootstrap() {
    setTheme(storage.safeLSGet('vf_theme', 'light'));
    state.cookieBrowser = storage.safeLSGet('vf_helper_cookie', 'none');
    hydrateStaticIconsAndDemos();
    bindEvents();

    const stRes = await storage.init();
    state.storageMode = stRes.mode;
    await refreshArchiveBadge();

    // 静默握手本地助手拿 X-VF-Token（离线绝不弹任何焦虑提示）
    const h = await media.checkHelperStatus();
    state.helperOnline = h.online;
    state.helperHasProxy = h.hasProxy;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();

/**
 * ViralFrame 3.0 · FSM 状态核 + 4 平台方言编译器 + 8 症抽卡急救箱 + 3 格套壳派生 + Undo 引擎
 * - 严禁原地覆写 AI 原始 Prompt：全部编译、急救、换主题均通过纯函数无损派生
 * - 双专精台缓存完全独立（results.ai / results.live），切换绝不静默二次扣费
 */
(function () {
  window.VF = window.VF || {};

  // ==================== 8 症「抽卡急救箱 Prompt Doctor」确定性修复规则 ====================
  const PROMPT_DOCTORS = [
    {
      id: 'anti_plastic',
      label: '去 AI 塑料味',
      tracks: ['image', 'full'],
      strip: /完美肌肤|无瑕光滑|极度光滑|8K超清|glossy|flawless skin|3d render|cgi/gi,
      injectZh: '35mm实拍胶片微颗粒，真实自然肤质与手工材质肌理，光学镜头实拍感',
      injectEn: '35mm film grain, authentic imperfect skin and tactile material texture, realistic optical photography',
      neg: 'plastic skin, CGI, airbrushed, waxy, overly smooth'
    },
    {
      id: 'fix_hands',
      label: '修手指/人脸崩坏',
      tracks: ['image', 'motion', 'full'],
      strip: /复杂手势|手指翻飞|快速挥手|intricate fingers|rapid hand/gi,
      injectZh: '五指比例自然清晰，五官对称稳定，动作舒缓无遮挡',
      injectEn: 'anatomically accurate five fingers, stable symmetrical facial features, slow unobstructed gestures',
      neg: 'deformed hands, extra fingers, mutated face, fused fingers'
    },
    {
      id: 'anti_melt',
      label: '防一动就融化',
      tracks: ['motion', 'full'],
      strip: /剧烈运动|极速穿梭|形态剧变|wildly|morphing|chaotic|extreme speed/gi,
      injectZh: '刚性几何结构完全稳固，克制且符合真实重力的微幅自然物理反馈',
      injectEn: 'strict rigid object permanence, physically grounded subtle natural motion, zero structural warping',
      neg: 'morphing, melting, warping, flicker, liquid distortion',
      tip: '建议同步将本镜策略切换为「首尾双帧夹逼」彻底防后半段融化'
    },
    {
      id: 'lock_bg',
      label: '锁背景防乱飘',
      tracks: ['motion', 'full'],
      strip: /手持晃动|快速摇镜|剧烈颠簸|handheld|whip pan|shaky camera/gi,
      injectZh: '三脚架锁定稳定机位，背景建筑与桌椅透视完全静止，仅核心主体轻柔微动',
      injectEn: 'locked-off tripod camera, completely static background perspective, subject-only gentle motion',
      neg: 'warped background, drifting walls, camera shake, jitter'
    },
    {
      id: 'fix_flat',
      label: '救画面发灰闷平',
      tracks: ['image', 'full'],
      strip: /均匀平光|柔和散光|无阴影|flat lighting|shadowless|even light/gi,
      injectZh: '明确侧逆主光与深邃暗部层次，干净轮廓光分离前景与背景',
      injectEn: 'directional side-back key light, crisp rim light separating subject from background, deep cinema shadow contrast',
      neg: 'flat lighting, muddy shadows, washed out, low contrast'
    },
    {
      id: 'boost_motion',
      label: '治像 PPT 动幅太小',
      tracks: ['motion', 'full'],
      strip: /完全静止|极微弱|几乎不动|定格|static frame|still image|barely moving/gi,
      injectZh: '流畅连贯动态与真实惯性飘动，明确平稳推拉运镜轨迹与空气粒子流动',
      injectEn: 'fluid dynamic motion with natural inertia, drifting ambient particles, deliberate smooth dolly push',
      neg: '',
      tip: '可灵用户可顺手把「创意相关性」滑块微调至 0.35 释放动幅'
    },
    {
      id: 'no_text',
      label: '清中文字乱码',
      tracks: ['image', 'full'],
      strip: /写着[^，,。；;]{1,18}|汉字招牌|文字海报|中文标志|typography|letters|signboard text/gi,
      injectZh: '纯净无字极简表面，抽象几何装饰无任何文字或招牌',
      injectEn: 'clean blank surfaces and abstract geometric motifs strictly without any letters or signage',
      neg: 'text, garbled characters, gibberish letters, watermark, logo, typo'
    },
    {
      id: 'lock_style',
      label: '锁画风防跳戏',
      tracks: ['image', 'full'],
      strip: /随机风格|混搭画风|experimental style/gi,
      injectZh: '严格保持与镜头01完全一致的色彩分级与光影质感',
      injectEn: 'strictly matching shot 01 color grading, lens optics and lighting continuity',
      neg: 'inconsistent style, style shift, color jump',
      tip: '建议把镜头 01 定稿图挂进参考图（即梦主体参考 / MJ --sref）'
    }
  ];

  // 真人剪映 3 选 1 场景防翻车调色口诀（彻底替代手机剪映输不了的 HEX）
  const LIVE_COLOR_PRESETS = {
    window: {
      label: '窗边自然光',
      recipe: '滤镜选「清透」拉到 25%，调节仅微调锐化 +12，肤色最干净绝不发黄。'
    },
    warm_room: {
      label: '暗光卧室/黄灯',
      recipe: '先选「质感」滤镜 20%，色温往冷拉 -8 抵消黄灯猪肝红，亮度 +6 即可。'
    },
    desk: {
      label: '桌面实操/录屏',
      recipe: '选「胶片」或「青橙」滤镜 18%，微压阴影 -8 提升桌面物体立体高级感。'
    }
  };

  // ==================== 5.0 本地持久化助手（Creator DNA & 极速单发开关） ====================
  const CREATOR_DNA_KEY = 'vf_creator_dna';
  const FAST_SINGLE_PASS_KEY = 'vf_fast_single_pass';

  function safeReadLS(key, fallback = '') {
    if (window.VF.storage?.safeLSGet) return window.VF.storage.safeLSGet(key, fallback);
    try {
      const v = window.localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  function safeWriteLS(key, val) {
    if (window.VF.storage?.safeLSSet) return window.VF.storage.safeLSSet(key, val);
    try {
      window.localStorage.setItem(key, val);
      return true;
    } catch {
      return false;
    }
  }

  function loadCreatorDna() {
    const def = { niche: '', tone: '', audiencePain: '', unfairAdvantage: '' };
    const raw = safeReadLS(CREATOR_DNA_KEY, '');
    if (!raw) return def;
    try {
      const parsed = JSON.parse(raw);
      return {
        niche: String(parsed?.niche || ''),
        tone: String(parsed?.tone || ''),
        audiencePain: String(parsed?.audiencePain || ''),
        unfairAdvantage: String(parsed?.unfairAdvantage || '')
      };
    } catch {
      return def;
    }
  }

  function saveCreatorDna(dna) {
    const clean = {
      niche: String(dna?.niche || '').trim(),
      tone: String(dna?.tone || '').trim(),
      audiencePain: String(dna?.audiencePain || '').trim(),
      unfairAdvantage: String(dna?.unfairAdvantage || '').trim()
    };
    state.creatorDna = clean;
    safeWriteLS(CREATOR_DNA_KEY, JSON.stringify(clean));
    return clean;
  }

  function hasCreatorDna(dna = state.creatorDna) {
    if (!dna) return false;
    return Boolean(dna.niche || dna.tone || dna.audiencePain || dna.unfairAdvantage);
  }

  function loadFastSinglePass() {
    return safeReadLS(FAST_SINGLE_PASS_KEY, '0') === '1';
  }

  function setFastSinglePass(flag) {
    const next = Boolean(flag);
    state.fastSinglePass = next;
    safeWriteLS(FAST_SINGLE_PASS_KEY, next ? '1' : '0');
    return next;
  }

  function abortPass2(reason = 'ABORT_PASS2') {
    if (state.pass2AbortCtrl) {
      try {
        state.pass2AbortCtrl.abort(reason);
      } catch {
        // ignore
      }
      state.pass2AbortCtrl = null;
    }
    if (state.pass2Status === 'running') {
      state.pass2Status = 'idle';
    }
  }

  // ==================== 状态核（FSM + 事务 ID + 双台独立缓存 + 5.0 深度引擎态） ====================
  const state = {
    phase: 'IDLE', // 'IDLE' | 'L0_SCANNING' | 'L0_READY' | 'AI_STREAMING' | 'STUDIO_ACTIVE' | 'ERROR_RECOVERY'
    txId: 0,
    abortCtrl: null,
    streamStage: 'idle',
    streamChars: 0,
    errorCtx: null, // { message, tip, canRetry, partial }

    activeMode: 'ai', // 'ai' | 'live'
    targetPlatform: 'jimeng', // 'jimeng' | 'kling' | 'mj' | 'runway_sora'
    aiSubTab: 'diagnosis', // 'diagnosis' | 'shots' | 'dna'
    liveSubTab: 'diagnosis', // 'diagnosis' | 'script' | 'filming'

    // 5.0/5.1 账号视角、视频类型透镜、双意图（拆爆款/发前排雷）、平台受众标尺与原视频元数据
    creatorDna: loadCreatorDna(),
    videoGenre: 'auto', // 'auto' | 'koubo' | 'ecommerce' | 'ai_film' | 'story'
    analysisIntent: 'replicate', // 'replicate' 拆爆款复刻 | 'audit' 发前排雷/废片急救
    evalPlatform: 'douyin', // 'douyin' | 'xiaohongshu' | 'channels' | 'bilibili'
    evalAudience: 'auto', // 'auto' | 'mass_value' | 'urban_skeptic' | 'pro_niche' | 'silver' | 'general'
    extraComments: '',
    fastSinglePass: loadFastSinglePass(),
    lastVideoFileMeta: null, // { fileSize, fileName, mimeType, rawFile }

    // 5.0 声学体检、深度诊断书、流式接力 Pass 2 竞态控制、毒舌复诊、Ask Director 与多片对比
    audioFacts: null,
    deepDiagnosis: null,
    aiRoast: null,
    roastLoading: false,
    pass2Status: 'idle', // 'idle' | 'running' | 'done' | 'error' | 'skipped'
    pass2AbortCtrl: null,
    directorChat: [],
    directorLoading: false,
    leftRailTab: 'film', // 'film' | 'transcript'
    l0BaselineAudit: null,
    compareMode: false,
    compareIds: [],
    compareAiSummary: null,
    compareLoading: false,
    aiPlatformPacks: null,
    platformRewriteLoading: false,

    // 当前项目输入与 L0 真值
    projectId: null,
    sourceTitle: '',
    materialText: '',
    videoPreviewUrl: '',
    isObjectUrl: false,
    frames: [],
    l0Facts: null,
    pendingTrim: null, // { videoUrl, isObjectUrl, duration, startSec, endSec }

    // 双专精台完全独立缓存（切台绝不偷扣费！）
    results: { ai: null, live: null },

    // AI 局部交互态
    activeShotIdx: 0,
    aiViewMode: 'focus', // 'focus' 单镜导演精修 | 'board' 分镜墙总览 Storyboard Grid
    shotDoneMap: {}, // { [idx]: { img: bool, vid: bool } } 单镜出片打卡进度
    showPromptDiff: true, // Glass Box 透明改词高亮
    shotTrackMap: {}, // { [idx]: 'image' | 'motion' | 'full' } 默认 'image'（工业 I2V 优先！）
    shotLangMap: {}, // { [idx]: 'zh' | 'en' }
    shotShowEndFrame: {}, // { [idx]: boolean }
    lockConsistency: true, // 默认开启自动锁主角与画风
    doctorOpen: false,
    shotFixesMap: {}, // { [idx]: Set<doctorId> }
    globalOverrides: { subject: '', scene: '', lightColor: '', motion: '' }, // AI 四要素无损换主题
    editingShotIdx: null,
    refiningShotIdx: null,
    showPlatformGuide: false,

    // 真人局部交互态
    liveShell: { role: '', pain: '', prop: '' },
    liveColorPreset: 'window',
    editingLineIdx: null,
    coverPlan: 'A', // 'A' | 'B'
    coverStyle: 'impact', // 'impact' 爆款撞色 | 'cinema' 杂志黑金 | 'xhs' 小红书胶囊 | 'gallery' 极简画廊
    coverFontScale: 1.0,
    coverShowSafeZone: true,
    coverFitMode: 'cover', // 'cover' | 'blur-pad'
    coverOffsetX: 0,
    coverOffsetY: 0,
    coverFrameIdx: 0,
    coverCustomDataUrl: '',
    checklistState: {}, // { [idx]: boolean } 持久化开拍自查（默认全未勾选！）
    aiBrollModalShotIdx: null,

    // 左栏循环与多平台分发
    loopCurrentShot: false,
    publishPlatform: 'douyin', // 'douyin' | 'xiaohongshu' | 'channels' | 'bilibili'

    // 撤销重做栈（<=50 步文本快照）
    undoStack: [],
    redoStack: [],

    // 免费协同探测状态（10 分钟窗口）
    pendingCollab: { active: false, ts: 0, mode: 'ai' },

    // 本地助手与全局设置
    helperOnline: false,
    helperHasProxy: false,
    cookieBrowser: 'none',
    theme: 'light',
    storageMode: 'memory',

    // 提词器与浮层态
    tpOpen: false,
    tpMode: 'shot', // 'shot' | 'scroll'（默认逐镜拍，治好小白背长稿嘴瓢！）
    tpShotIdx: 0,
    tpRunning: false,
    tpMirrored: false,
    tpSpeed: 1.0,
    tpFontSize: 40,
    lightboxIdx: -1
  };

  function pushUndoSnapshot() {
    const snap = JSON.stringify({
      activeMode: state.activeMode,
      results: state.results,
      liveShell: state.liveShell,
      globalOverrides: state.globalOverrides
    });
    const last = state.undoStack[state.undoStack.length - 1];
    if (last === snap) return;
    state.undoStack.push(snap);
    if (state.undoStack.length > 50) state.undoStack.shift();
    state.redoStack = [];
  }

  function undo() {
    if (!state.undoStack.length) return false;
    const cur = JSON.stringify({
      activeMode: state.activeMode,
      results: state.results,
      liveShell: state.liveShell,
      globalOverrides: state.globalOverrides
    });
    state.redoStack.push(cur);
    const prev = JSON.parse(state.undoStack.pop());
    state.results = prev.results;
    state.liveShell = prev.liveShell;
    state.globalOverrides = prev.globalOverrides;
    return true;
  }

  function redo() {
    if (!state.redoStack.length) return false;
    const cur = JSON.stringify({
      activeMode: state.activeMode,
      results: state.results,
      liveShell: state.liveShell,
      globalOverrides: state.globalOverrides
    });
    state.undoStack.push(cur);
    const next = JSON.parse(state.redoStack.pop());
    state.results = next.results;
    state.liveShell = next.liveShell;
    state.globalOverrides = next.globalOverrides;
    return true;
  }

  // ==================== 纯函数：4 平台方言静默编译 + 8 症急救 + 四要素无损换主题 ====================
  function applyGlobalSlotOverrides(rawText, shot, overrides, lang) {
    let text = String(rawText || '');
    if (!text || !overrides) return text;
    const slots = shot?.slots || {};
    const pairs = [
      [slots.subject, overrides.subject],
      [slots.scene, overrides.scene],
      [slots.lightColor, overrides.lightColor],
      [slots.motion, overrides.motion]
    ];
    let appended = [];
    for (const [orig, repl] of pairs) {
      const target = String(repl || '').trim();
      if (!target) continue;
      if (orig && text.includes(orig)) {
        text = text.split(orig).join(target);
      } else if (lang === 'zh') {
        appended.push(target);
      }
    }
    if (appended.length) {
      text = `${text}，${appended.join('，')}`;
    }
    return text;
  }

  function stripMjFlags(text) {
    return String(text || '')
      .replace(/--[a-z]+\s+[^\s-]+(?:\s+[^-\s][^\s-]*)*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/[，,\s]+$/, '')
      .trim();
  }

  function compileShotPrompt(shot, dna, opts = {}) {
    const platform = opts.platform || state.targetPlatform || 'jimeng';
    const rawTrack = opts.track || 'image';
    // Midjourney 禁用 full（T2V）自动归位 image
    const track = platform === 'mj' && rawTrack === 'full' ? 'image' : rawTrack;
    const lang = opts.lang || (platform === 'mj' || platform === 'runway_sora' ? 'en' : 'zh');
    const lockConsistency = opts.lockConsistency !== undefined ? opts.lockConsistency : state.lockConsistency;
    const activeFixes = opts.activeFixes || new Set();
    const overrides = opts.globalOverrides || state.globalOverrides;
    const showEndFrame = Boolean(opts.showEndFrame && shot.endFramePromptZh);

    // 1. 选基础字段
    let rawBody = '';
    if (showEndFrame && track === 'image') {
      rawBody = lang === 'en' ? shot.endFramePromptEn || shot.endFramePromptZh : shot.endFramePromptZh;
    } else if (track === 'image') {
      rawBody = lang === 'en' ? shot.imagePromptEn || shot.promptEn || shot.imagePromptZh : shot.imagePromptZh || shot.promptZh || '';
    } else if (track === 'motion') {
      rawBody = lang === 'en' ? shot.motionPromptEn || shot.promptEn || shot.motionPromptZh : shot.motionPromptZh || shot.promptZh || '';
    } else {
      rawBody = lang === 'en' ? shot.promptEn || shot.imagePromptEn || shot.promptZh : shot.promptZh || shot.imagePromptZh || '';
    }

    // 2. 前置通用清洗：剥离尾部 --flag 并应用四要素无损换主题
    let cleanBody = stripMjFlags(rawBody);
    cleanBody = applyGlobalSlotOverrides(cleanBody, shot, overrides, lang);

    // 3. 8 症急救箱（Prompt Doctor）按轨剥离冲突词 + 注入修复词
    const extraNegs = [];
    const doctorTips = [];
    const appliedDoctors = [];
    const addedPhrases = [];
    activeFixes.forEach((docId) => {
      const doc = PROMPT_DOCTORS.find((d) => d.id === docId);
      if (!doc) return;
      if (!doc.tracks.includes(track)) return;
      appliedDoctors.push(doc.label);
      if (doc.strip) cleanBody = cleanBody.replace(doc.strip, '').replace(/[，,]{2,}/g, '，').trim();
      const phrase = lang === 'en' ? doc.injectEn : doc.injectZh;
      if (phrase && !cleanBody.includes(phrase)) {
        cleanBody = cleanBody ? `${cleanBody}${lang === 'en' ? ', ' : '，'}${phrase}` : phrase;
        addedPhrases.push(phrase);
      }
      if (doc.neg) extraNegs.push(doc.neg);
      if (doc.tip) doctorTips.push(doc.tip);
    });
    Object.values(overrides || {}).forEach((ovVal) => {
      const cleanOv = String(ovVal || '').trim();
      if (cleanOv) addedPhrases.push(cleanOv);
    });

    // 4. 平台方言编译（严守第二轮实战规范！）
    let anchor = '';
    let stylePrefix = '';
    if (lockConsistency && track !== 'motion') {
      // 铁律：所有平台在 motion（图生视频）轨强制禁拼静态外貌/画风锚点防重绘鬼畜！
      anchor = lang === 'en' ? '' : applyGlobalSlotOverrides(dna?.consistencyAnchor || '', shot, overrides, 'zh');
      stylePrefix = stripMjFlags(lang === 'en' ? dna?.stylePrefixEn || '' : dna?.stylePrefixZh || '');
    }

    let finalText = cleanBody;
    let showNegativeBox = false;
    let negativeText = [shot.negativePrompt || '', ...extraNegs].filter(Boolean).join(', ');
    let uiParams = '';
    let trackHint = '';

    if (platform === 'jimeng') {
      if (track === 'motion') {
        finalText = finalText.replace(/静帧|剧照|8K|极浅景深|摄影静帧/gi, '').replace(/[，,]{2,}/g, '，').replace(/^[，,\s]+/, '');
        trackHint = '即梦 · 首帧图生视频（纯运镜指令，已屏蔽静态画风防闪烁）';
      } else {
        const parts = [anchor, finalText, stylePrefix].filter((p) => p && !finalText.includes(p.slice(0, 8)) || p === finalText);
        // 去重拼接
        const uniq = [];
        if (anchor && !finalText.includes(anchor.slice(0, 6))) uniq.push(anchor);
        if (finalText) uniq.push(finalText);
        if (stylePrefix && !finalText.includes(stylePrefix.slice(0, 6))) uniq.push(stylePrefix);
        finalText = uniq.join('，');
        trackHint = showEndFrame ? '即梦 · 尾帧目标静图词（首尾双帧夹逼）' : track === 'image' ? '即梦 · 先画静图（已清 --ar 并锁主角画风）' : '即梦 · 一步成片中文词';
      }
      finalText = stripMjFlags(finalText);
      showNegativeBox = false; // 即梦视频端无负向框
      uiParams = shot.genStrategy === 'i2v_flf' ? '9:16 · 5s · 首尾帧图生视频' : '9:16 · 5s · 首帧图生视频';
    } else if (platform === 'kling') {
      if (track === 'motion') {
        finalText = finalText.replace(/静帧|剧照|摄影静帧/gi, '').replace(/[，,]{2,}/g, '，').replace(/^[，,\s]+/, '');
        trackHint = '可灵 · 图生视频运镜词（配合下方原生负向框）';
      } else {
        const uniq = [];
        if (anchor && !finalText.includes(anchor.slice(0, 6))) uniq.push(anchor);
        if (finalText) uniq.push(finalText);
        if (stylePrefix && !finalText.includes(stylePrefix.slice(0, 6))) uniq.push(stylePrefix);
        finalText = uniq.join('，');
        trackHint = showEndFrame ? '可灵 · 尾帧目标静图词' : '可灵 · 首帧生图（已清 --ar 并锁主角画风）';
      }
      finalText = stripMjFlags(finalText);
      showNegativeBox = true; // 可灵保留原生负向框
      uiParams = '9:16 · 5s · 高品质 · 相关性 0.5 · 运镜控件';
    } else if (platform === 'mj') {
      if (track === 'motion') {
        finalText = 'Midjourney 仅用于产出高画质首帧静图，拿到高清图后请将顶部平台切回「即梦 / 可灵 / Runway」复制运镜词。';
        trackHint = 'Midjourney · 静态首帧专用';
        showNegativeBox = false;
      } else {
        // 清理视频动态动词
        finalText = finalText.replace(/\b(dolly\s+push[- ]?in|push[- ]?in|pull[- ]?back|tracking\s+shot|pan\s+left|pan\s+right|slow\s+motion|orbiting|zoom\s+in)\b/gi, '').replace(/,\s*,/g, ',').trim();
        const uniq = [finalText];
        if (stylePrefix && !finalText.includes(stylePrefix.slice(0, 12))) uniq.push(stylePrefix);
        let body = uniq.filter(Boolean).join(', ');
        const cleanNeg = negativeText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 8)
          .join(', ');
        const noFlag = cleanNeg ? ` --no ${cleanNeg}` : '';
        finalText = `${body}${noFlag} --ar 9:16 --stylize 250`;
        trackHint = showEndFrame ? 'Midjourney · 尾帧静图词（已转 --no 且参数置尾）' : 'Midjourney · 首帧静图词（已清洗动态词 & --ar 置尾）';
        showNegativeBox = false; // 已自动编译进 --no
      }
      uiParams = '静帧出图 · --ar 9:16 · --stylize 250 · Upscale 后转 I2V';
    } else {
      // runway_sora
      if (track === 'motion') {
        // Runway 铁律：严禁注入静态画风，剥离 8k/photorealistic/still
        finalText = finalText.replace(/\b(8k|4k|photorealistic|still frame|hyper-detailed|tilt-shift)\b/gi, '').replace(/,\s*,/g, ',').trim();
        trackHint = 'Runway Gen-4 · 纯图生视频运镜（严禁重绘静态画风）';
      } else {
        const uniq = [finalText];
        if (stylePrefix && !finalText.includes(stylePrefix.slice(0, 12))) uniq.push(stylePrefix);
        finalText = stripMjFlags(uniq.filter(Boolean).join(', '));
        trackHint = track === 'full' ? 'Sora · 连续英文电影长句（T2V）' : 'Runway / Sora · 首帧英文静态词';
      }
      showNegativeBox = false; // Runway/Sora 隐藏负向框防反向幻觉
      uiParams = track === 'full' ? 'Sora T2V · 9:16 · 5-10s' : 'Runway Gen-4 I2V · 5s/10s';
    }

    return {
      text: finalText.replace(/^[，,\s]+|[，,\s]+$/g, ''),
      track,
      lang,
      platform,
      trackHint,
      uiParams,
      showNegativeBox,
      negativeText,
      appliedDoctors,
      doctorTips,
      addedPhrases
    };
  }

  // ==================== 真人 3 格套壳器派生与口播时长测算 ====================
  function estimateSpeechTiming(text) {
    const clean = String(text || '')
      .replace(/[【】\[\]()（）《》“”"'，。！？、；：.!?,;:\s]/g, '')
      .trim();
    const chars = clean.length;
    const sec = chars === 0 ? 0 : Math.max(1, Math.round(chars / 4.2));
    return { chars, sec };
  }

  function estimateFullScriptTiming(lines) {
    let totalChars = 0;
    let totalSec = 0;
    (lines || []).forEach((l) => {
      const t = estimateSpeechTiming(l.spokenText || '');
      totalChars += t.chars;
      totalSec += t.sec;
    });
    let statusText = '黄金完播区间（20~45秒最易爆）';
    let statusTone = 'cta';
    if (totalSec < 15) {
      statusText = '快节奏短卡点（适合强反差）';
      statusTone = 'body';
    } else if (totalSec > 50) {
      statusText = '略偏长，建议精简至 45 秒内';
      statusTone = 'warn';
    }
    return { totalChars, totalSec, statusText, statusTone };
  }

  /**
   * 3 格套壳零成本即时派生（保留用户手改句不受覆盖）
   */
  function applyLiveShellInstant(liveResult, shell) {
    if (!liveResult || !liveResult.scriptGuide) return liveResult;
    const role = String(shell?.role || '').trim();
    const pain = String(shell?.pain || '').trim();
    const prop = String(shell?.prop || '').trim();
    const lines = liveResult.scriptGuide.lines || [];

    lines.forEach((l, idx) => {
      if (l.userEdited) return;
      let text = l.originalSpokenText || l.spokenText || '';
      if (!role && !pain && !prop) {
        l.spokenText = text;
        return;
      }
      if (idx === 0) {
        if (role && pain) {
          text = `做${role}总踩【${pain}】的坑？别再盲目花冤枉钱了，九成人第一步就做错了！`;
        } else if (pain) {
          text = `为什么总遇到【${pain}】？先别急着重来，九成人漏掉了最关键的这一步！`;
        } else if (role) {
          text = `做${role}想快速做出高级感，别瞎买贵设备，先改掉这 3 个免费细节！`;
        }
      } else if (idx === 1 && (prop || role)) {
        const pLabel = prop || '手头现成工具';
        text = `第一招，别走复杂老套路！直接拿出你手头的【${pLabel}】做个肉眼可见的对比，做${role || '这一行'}的质感立马不一样！`;
      } else if (idx === lines.length - 1 && (role || pain)) {
        text = `这几招几乎零成本，今晚做${role || '第一条'}就能看出差别。怕忘先收藏，你在【${pain || '实操'}】上最容易卡哪一步？评论区聊聊！`;
      }
      l.spokenText = text;
    });

    // 联动同步封面大字与分镜台词
    if (pain && !liveResult.coverAndTitle?.userLockedCover) {
      liveResult.coverAndTitle.coverText = `${role ? role.slice(0, 4) : ''}${pain.slice(0, 7)}？3步搞定`;
    }
    if (Array.isArray(liveResult.filmingGuide?.shots)) {
      liveResult.filmingGuide.shots.forEach((s, i) => {
        if (lines[i]) s.captionOrVoice = lines[i].spokenText.replace(/[【】]/g, '').slice(0, 32);
      });
    }
    return liveResult;
  }

  // ==================== 共享视觉资产：84px 双层声画张力轨（情绪波形 + NLE 切镜合一） ====================
  function renderDualTrackHtml({ l0Facts, retentionCurve, items, activeIdx, mode }) {
    const segs = l0Facts?.shotSegments || [];
    const list = Array.isArray(items) && items.length ? items : segs;
    const n = Math.max(1, list.length);
    const beats = retentionCurve?.beats || [];

    // 计算各块宽度权重（按真实秒数占宽）
    const durs = list.map((it, i) => {
      if (segs[i]?.durSec) return segs[i].durSec;
      const m = String(it.duration || '').match(/(\d+(?:\.\d+)?)\s*[-~]\s*(\d+(?:\.\d+)?)/);
      if (m) return Math.max(1, Number(m[2]) - Number(m[1]));
      return 3.5;
    });
    const totalDur = durs.reduce((a, b) => a + b, 0) || 12;

    // 绘制上层 28px 平滑三次贝塞尔 SVG 张力曲线 + >4.5s 平缓流失预警
    const W = 600;
    const H = 28;
    const pts = [];
    let accT = 0;
    for (let i = 0; i < n; i++) {
      const centerT = accT + durs[i] / 2;
      accT += durs[i];
      const beat = beats[i] || { intensity: i === 0 ? 88 : i === n - 1 ? 80 : 72, tag: `镜头 ${i + 1}`, whyStay: '' };
      const x = Math.round((centerT / totalDur) * (W - 24) + 12);
      const y = Math.round(H - 4 - ((beat.intensity - 20) / 80) * (H - 8));
      pts.push({ x, y, t: centerT, intensity: beat.intensity, tag: beat.tag, whyStay: beat.whyStay, idx: i });
    }

    let pathD = '';
    if (pts.length === 1) {
      pathD = `M 12 ${pts[0].y} L ${W - 12} ${pts[0].y}`;
    } else {
      pathD = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cx = (p0.x + p1.x) / 2;
        pathD += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
      }
    }
    const areaD = pts.length ? `${pathD} L ${pts[pts.length - 1].x} ${H} L ${pts[0].x} ${H} Z` : '';

    // 确定性流失预警：相邻高刺激点间隔 > 4.5s 画淡红虚线框
    let flatWarnSvg = '';
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1].t - pts[i].t > 4.5 && Math.min(pts[i].intensity, pts[i + 1].intensity) < 78) {
        const rx = pts[i].x;
        const rw = Math.max(16, pts[i + 1].x - pts[i].x);
        flatWarnSvg += `<rect x="${rx}" y="2" width="${rw}" height="${H - 4}" rx="4" fill="rgba(220,38,38,0.10)" stroke="rgba(220,38,38,0.45)" stroke-dasharray="3 2" stroke-width="1"><title>此段间隔 >4.5s 偏平缓易划走，建议插特写或音效</title></rect>`;
      }
    }

    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    const paceInfo = l0Facts
      ? `全片 ${l0Facts.totalSec}s · 平均 ${l0Facts.asl}s/镜（${l0Facts.paceLabel}）`
      : retentionCurve?.paceType || '节奏分布';

    return `
      <div class="vf-card vf-track-card">
        <div class="vf-track-top">
          <span><strong>声画张力与切镜节奏</strong> · <span class="tnum">${esc(paceInfo)}</span></span>
          <span class="vf-chip ${mode === 'live' ? 'hook' : 'accent'}">${esc(retentionCurve?.paceType || '前3秒锁屏')}</span>
        </div>
        <div class="vf-track-dual">
          <svg class="vf-curve-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="情绪留存曲线">
            <defs>
              <linearGradient id="vfCurveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#D97706" />
                <stop offset="52%" stop-color="#2563EB" />
                <stop offset="100%" stop-color="#059669" />
              </linearGradient>
              <linearGradient id="vfAreaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="rgba(217,119,6,0.16)" />
                <stop offset="52%" stop-color="rgba(37,99,235,0.12)" />
                <stop offset="100%" stop-color="rgba(5,150,105,0.14)" />
              </linearGradient>
            </defs>
            ${flatWarnSvg}
            ${areaD ? `<path d="${areaD}" fill="url(#vfAreaGrad)" />` : ''}
            <path d="${pathD}" fill="none" stroke="url(#vfCurveGrad)" stroke-width="2" stroke-linecap="round" />
            ${pts
              .map(
                (p) => `
              <circle cx="${p.x}" cy="${p.y}" r="${p.idx === activeIdx ? 4.5 : 3}" fill="${p.idx === activeIdx ? 'var(--accent)' : '#FFFFFF'}" stroke="var(--accent)" stroke-width="1.6" style="cursor:pointer" data-pick-shot="${p.idx}">
                <title>${esc(p.tag)} (${p.t.toFixed(1)}s · 张力 ${p.intensity})${p.whyStay ? '：' + esc(p.whyStay) : ''}</title>
              </circle>`
              )
              .join('')}
          </svg>
          <div class="vf-nle-rail">
            ${list
              .map((it, i) => {
                const pct = Math.max(10, Math.round((durs[i] / totalDur) * 100));
                const title = it.shotNo || it.section || `镜 ${String(i + 1).padStart(2, '0')}`;
                const sub = it.duration || (segs[i] ? segs[i].durationLabel : `${durs[i].toFixed(1)}s`);
                return `
                  <button type="button" class="vf-nle-block ${i === activeIdx ? 'active' : ''}" style="flex:${pct} 1 0%" data-pick-shot="${i}" title="${esc(title)} · ${esc(sub)}">
                    <strong class="tnum">${esc(title)}</strong>
                    <span class="tnum">${esc(sub)}</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>`;
  }

  window.VF.store = {
    state,
    PROMPT_DOCTORS,
    LIVE_COLOR_PRESETS,
    loadCreatorDna,
    saveCreatorDna,
    hasCreatorDna,
    setFastSinglePass,
    abortPass2,
    pushUndoSnapshot,
    undo,
    redo,
    compileShotPrompt,
    estimateSpeechTiming,
    estimateFullScriptTiming,
    applyLiveShellInstant,
    renderDualTrackHtml
  };
})();

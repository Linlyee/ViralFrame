/**
 * ViralFrame 5.0 · 多模态流式引擎 + Gemini 原生视频直传 + 2-Pass 接力管线 + VF-MD v1/v2 双兼容解析器
 * - 优先通过本地 Helper POST /api/llm-proxy 转发并原生 SSE 透传（彻底根治 CORS，Gemini 原生自动走 x-goog-api-key）
 * - Gemini 2.5 且视频 <=12MB 时直传 inline_data(video/mp4)，失败自动无缝回退动势拼条管线
 * - 视觉发图优先每镜 1x3 动势三连条 (f.stripDataUrl || f.dataUrl) + 分级 detail；本机 Ollama 自动降级单帧限 4 张
 * - 导出 Pass 1 诊断流 / Pass 2 无图编译流 / AI 毒舌复诊 / 真 AI 4 平台改写 / Ask Director / 多爆款矩阵
 */
(function () {
  window.VF = window.VF || {};

  const GEMINI_NATIVE_MAX_BYTES = 12 * 1024 * 1024;

  const PROVIDER_PRESETS = {
    qwen: {
      label: '通义千问 Qwen-VL（国内直连推荐）',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-vl-max-latest',
      hint: '阿里云百炼获取 Key，看图与中文提示词极稳'
    },
    doubao: {
      label: '豆包视觉模型（火山方舟）',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      model: 'doubao-1-5-vision-pro-32k-250115',
      hint: '需填推理接入点 ID（ep-...）或官方模型名；启动本地助手自动绕开浏览器跨域'
    },
    gemini: {
      label: 'Google Gemini（≤12MB 原生音画直传）',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      hint: '支持 ≤12MB 视频原生直传真音画同审，超 12MB 自动切 1x3 动势拼条'
    },
    siliconflow: {
      label: '硅基流动 SiliconFlow（免费额度友好）',
      baseUrl: 'https://api.siliconflow.cn/v1',
      model: 'Qwen/Qwen2.5-VL-72B-Instruct',
      hint: '新账号送免费额度，国内网络稳且支持同 Key 调 SenseVoice 音频转写'
    },
    openai: {
      label: 'OpenAI (GPT-4o / GPT-4.1)',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o',
      hint: '支持多图高精度视觉拆解与深度拉片'
    },
    openrouter: {
      label: 'OpenRouter 聚合网关',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'google/gemini-2.5-flash',
      hint: '一个 Key 自由切换多款旗舰多模态视觉模型'
    },
    custom: {
      label: '自定义兼容接口 / 本机 Ollama',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'qwen2.5vl:7b',
      hint: '兼容 OpenAI /v1/chat/completions；本机 Ollama 自动限 4 张单帧防爆显存'
    }
  };

  const GENRE_LABELS = {
    auto: '智能识别',
    koubo: '口播干货',
    ecommerce: '带货测评',
    ai_film: 'AI 视觉短片',
    story: '剧情反转',
    general: '综合爆款'
  };

  function lsGet(k, def = '') {
    try {
      return localStorage.getItem(k) || def;
    } catch {
      return def;
    }
  }
  function lsSet(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {
      // ignore
    }
  }

  function getConfig() {
    return {
      provider: lsGet('vf_api_provider', 'qwen'),
      baseUrl: lsGet('vf_api_baseurl', PROVIDER_PRESETS.qwen.baseUrl).trim(),
      apiKey: lsGet('vf_api_key', '').trim(),
      model: lsGet('vf_api_model', PROVIDER_PRESETS.qwen.model).trim(),
      useHelperProxy: lsGet('vf_use_helper_proxy', '1') !== '0'
    };
  }

  function saveConfig(cfg) {
    lsSet('vf_api_provider', cfg.provider || 'custom');
    lsSet('vf_api_baseurl', (cfg.baseUrl || '').trim());
    lsSet('vf_api_key', (cfg.apiKey || '').trim());
    lsSet('vf_api_model', (cfg.model || '').trim());
    if (typeof cfg.useHelperProxy === 'boolean') {
      lsSet('vf_use_helper_proxy', cfg.useHelperProxy ? '1' : '0');
    }
  }

  function isOllamaConfig(cfg) {
    const c = cfg || getConfig();
    return Boolean(
      c.provider === 'ollama' ||
        /127\.0\.0\.1:11434|localhost:11434/i.test(c.baseUrl || '')
    );
  }

  function buildEndpoint(baseUrl) {
    const clean = (baseUrl || '').trim().replace(/\/+$/, '');
    if (clean.endsWith('/chat/completions')) return clean;
    return `${clean}/chat/completions`;
  }

  function buildGeminiNativeStreamUrl(cfg) {
    let base = (cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').trim().replace(/\/+$/, '');
    base = base.replace(/\/chat\/completions$/i, '').replace(/\/openai$/i, '').replace(/\/+$/, '');
    if (!base || /generativelanguage\.googleapis\.com$/i.test(base)) {
      base = 'https://generativelanguage.googleapis.com/v1beta';
    } else if (/generativelanguage\.googleapis\.com/i.test(base) && !/\/v1beta/i.test(base)) {
      base = `${base}/v1beta`;
    }
    const modelId = encodeURIComponent((cfg.model || 'gemini-2.5-flash').replace(/^models\//i, ''));
    return `${base}/models/${modelId}:streamGenerateContent?alt=sse`;
  }

  function translateApiError(status, bodyText) {
    const raw = (bodyText || '').slice(0, 240);
    if (status === 401 || status === 403) return 'API Key 无效、已过期或主机未在本地代理白名单内，请核对配置。';
    if (status === 404) return '接口路径或模型名不存在（404），请确认 Base URL 与 Model ID。';
    if (status === 429) return '请求过频或余额不足（429），请稍后重试或切至免费协同。';
    if (/vision|image|multimodal|not support/i.test(raw)) return '所选模型不支持看图，请换用 Qwen-VL / Gemini 2.5 Flash / GPT-4o / 豆包视觉。';
    return `接口返回 HTTP ${status}：${raw || '请检查配置'}`;
  }

  function shouldUseHelperProxy(cfg) {
    const token = window.VF.media?.getHelperToken?.() || '';
    return Boolean(cfg.useHelperProxy && token);
  }

  async function postModelRequest(cfg, payload, signal) {
    const endpoint = buildEndpoint(cfg.baseUrl);
    if (shouldUseHelperProxy(cfg)) {
      const token = window.VF.media.getHelperToken();
      return fetch(`${window.VF.media.HELPER_BASE}/api/llm-proxy`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'X-VF-Token': token
        },
        body: JSON.stringify({
          targetUrl: endpoint,
          apiKey: cfg.apiKey,
          payload
        })
      });
    }
    return fetch(endpoint, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {})
      },
      body: JSON.stringify(payload)
    });
  }

  /**
   * Gemini 2.5 原生请求通道（绝不发 Authorization: Bearer，统一走 x-goog-api-key）
   */
  async function postGeminiNativeRequest(cfg, payload, signal) {
    const nativeUrl = buildGeminiNativeStreamUrl(cfg);
    if (shouldUseHelperProxy(cfg)) {
      const token = window.VF.media.getHelperToken();
      return fetch(`${window.VF.media.HELPER_BASE}/api/llm-proxy`, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'X-VF-Token': token
        },
        body: JSON.stringify({
          targetUrl: nativeUrl,
          apiKey: cfg.apiKey,
          payload
        })
      });
    }
    return fetch(nativeUrl, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey
      },
      body: JSON.stringify(payload)
    });
  }

  function stripDataUrlPrefix(b64) {
    const s = String(b64 || '').trim();
    const comma = s.indexOf(',');
    if (s.startsWith('data:') && comma !== -1) return s.slice(comma + 1);
    return s;
  }

  function estimateBase64Bytes(b64) {
    const clean = stripDataUrlPrefix(b64);
    return Math.floor((clean.length * 3) / 4);
  }

  function canUseGeminiNativeVideo(cfg, videoBase64, videoBytes) {
    if (!cfg || cfg.provider !== 'gemini' || !cfg.apiKey || !videoBase64) return false;
    const bytes = Number(videoBytes) > 0 ? Number(videoBytes) : estimateBase64Bytes(videoBase64);
    return bytes > 0 && bytes <= GEMINI_NATIVE_MAX_BYTES;
  }

  /**
   * Gemini 原生 :streamGenerateContent?alt=sse 流式解析器
   */
  async function requestGeminiNativeStream({
    cfg,
    systemPrompt,
    userPrompt,
    videoBase64,
    videoMimeType = 'video/mp4',
    onDelta,
    onStage,
    onPartial,
    detectStage,
    signal,
    timeoutMs = 95000
  }) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('TIMEOUT'), timeoutMs);
    signal?.addEventListener('abort', () => ctrl.abort(signal.reason || 'USER_CANCEL'), { once: true });

    const payload = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [
        {
          role: 'user',
          parts: [
            { inline_data: { mime_type: videoMimeType || 'video/mp4', data: stripDataUrlPrefix(videoBase64) } },
            { text: userPrompt }
          ]
        }
      ],
      generationConfig: { temperature: 0.28 }
    };

    let accText = '';
    let lastStage = 'idle';
    let lastPartialTry = 0;

    try {
      const resp = await postGeminiNativeRequest(cfg, payload, ctrl.signal);
      if (!resp.ok) {
        clearTimeout(timer);
        throw new Error(translateApiError(resp.status, await resp.text()));
      }

      const ctype = (resp.headers.get('Content-Type') || '').toLowerCase();
      if (!ctype.includes('text/event-stream') || !resp.body) {
        clearTimeout(timer);
        const rawJson = await resp.json();
        const chunks = Array.isArray(rawJson) ? rawJson : [rawJson];
        const fullText = chunks
          .flatMap((c) => c?.candidates?.[0]?.content?.parts || [])
          .map((p) => p?.text || '')
          .join('');
        return { text: fullText, partial: false, usedNativeVideo: true };
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;
          try {
            const chunk = JSON.parse(dataStr);
            const parts = chunk?.candidates?.[0]?.content?.parts || [];
            const delta = parts.map((p) => p?.text || '').join('');
            if (delta) {
              accText += delta;
              if (typeof onDelta === 'function') onDelta(accText, delta);
              if (typeof detectStage === 'function') {
                const st = detectStage(accText);
                if (st !== lastStage) {
                  lastStage = st;
                  if (typeof onStage === 'function') onStage(st);
                }
              }
              const now = Date.now();
              if (typeof onPartial === 'function' && now - lastPartialTry > 650 && accText.length > 220) {
                lastPartialTry = now;
                onPartial(accText);
              }
            }
          } catch {
            // 忽略单行残片
          }
        }
      }

      clearTimeout(timer);
      if (typeof onStage === 'function') onStage('done');
      return { text: accText, partial: false, usedNativeVideo: true };
    } catch (err) {
      clearTimeout(timer);
      if (signal?.aborted) throw err;
      if (accText.length > 220) {
        return { text: accText, partial: true, usedNativeVideo: true, errorMessage: err.message };
      }
      throw err;
    }
  }

  /**
   * 视觉发图拼装器：云端优先 1x3 动势拼条 + 分级 detail；本机 Ollama 自动降级单帧限 4 张
   */
  function buildVisionUserContent({ userPrompt, frames, subMatrixDataUrl, l0Facts, cfg }) {
    const userContent = [{ type: 'text', text: userPrompt }];
    const isOllama = isOllamaConfig(cfg);
    const list = Array.isArray(frames) ? frames : [];

    if (isOllama) {
      // 本机 Ollama 显存/上下文护栏：仅发单帧 f.dataUrl，上限 4 张
      list.slice(0, 4).forEach((f, idx) => {
        if (!f?.dataUrl) return;
        userContent.push({ type: 'text', text: `[镜头 #${idx + 1} · ${f.timeLabel || '画面'}]` });
        userContent.push({ type: 'image_url', image_url: { url: f.dataUrl, detail: 'low' } });
      });
      return userContent;
    }

    const picked = list.slice(0, 8);
    // 识别视觉变化最大的 Top-2 转折镜
    const turnIndices = new Set(
      picked
        .map((f, idx) => ({ idx, delta: Number(f?.frameDelta || 0) }))
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 2)
        .map((x) => x.idx)
    );

    picked.forEach((f, idx) => {
      const imgUrl = f?.stripDataUrl || f?.dataUrl;
      if (!imgUrl) return;
      const isKeyShot = idx === 0 || idx === picked.length - 1 || turnIndices.has(idx) || (f.frameDelta || 0) >= 0.38;
      const detail = isKeyShot ? 'high' : 'low';
      const seg = l0Facts?.shotSegments?.[idx];
      const durTag = seg?.durationLabel || f.timeLabel || '画面';
      const stripNote = f.stripDataUrl ? ' · 1x3动势三连条(A起/B中/C末)' : '';
      const camLabel = f.camMotion?.label || seg?.camMotion?.label || '';
      const camNote = camLabel ? ` · 运镜:${camLabel}` : '';
      userContent.push({ type: 'text', text: `[镜头 #${idx + 1} · ${durTag}${stripNote}${camNote}]` });
      userContent.push({ type: 'image_url', image_url: { url: imgUrl, detail } });
    });

    const subUrl = subMatrixDataUrl || l0Facts?.subMatrixDataUrl || '';
    if (subUrl) {
      const bandLabel = l0Facts?.subBandLabel ? `(${l0Facts.subBandLabel})` : '(三带自适应)';
      userContent.push({
        type: 'text',
        text: `[硬字幕 2x8 矩阵图 ${bandLabel}，请按行从左到右先完整还原原片原话再拆解]`
      });
      userContent.push({ type: 'image_url', image_url: { url: subUrl, detail: 'high' } });
    }

    return userContent;
  }

  async function testConnection(customCfg) {
    const cfg = customCfg || getConfig();
    if (!cfg.baseUrl) throw new Error('请填写接口地址 (Base URL)');
    if (!cfg.model) throw new Error('请填写模型名称 (Model)');
    const isOllama = isOllamaConfig(cfg);
    if (!cfg.apiKey && !isOllama) throw new Error('请填写 API Key');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18000);
    try {
      const resp = await postModelRequest(
        cfg,
        {
          model: cfg.model,
          messages: [{ role: 'user', content: 'Reply OK only.' }],
          max_tokens: 12,
          temperature: 0,
          stream: false
        },
        ctrl.signal
      );
      clearTimeout(timer);
      if (!resp.ok) throw new Error(translateApiError(resp.status, await resp.text()));
      const via = shouldUseHelperProxy(cfg) ? '（已自动走本地防跨域代理）' : '';
      return { ok: true, message: `连接成功！模型 ${cfg.model} 响应正常${via}` };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new Error('连接超时（18秒），请检查网络或代理');
      if (err.message === 'Failed to fetch') {
        throw new Error('浏览器跨域受阻（CORS）：请启动 helper/start-helper.bat 开启本地无跨域代理，或换支持跨域的接口');
      }
      throw err;
    }
  }

  // ==================== 栈式半截 JSON 补全器（SSE 断流抢救核心） ====================
  function repairTruncatedJson(raw) {
    let s = String(raw || '')
      .replace(/^\uFEFF/, '')
      .replace(/```(?:json)?/gi, '')
      .replace(/```/g, '')
      .trim();
    const start = s.indexOf('{');
    if (start === -1) return null;
    s = s.slice(start);

    let inStr = false;
    let escaped = false;
    const stack = [];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inStr = false;
      } else {
        if (ch === '"') inStr = true;
        else if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      }
    }

    if (inStr) s += '"';
    s = s.replace(/,\s*"[^"]*"\s*:\s*$/, '').replace(/,\s*$/, '').replace(/:\s*$/, ': ""');
    while (stack.length) s += stack.pop();
    return tryParseJsonLoose(s);
  }

  function tryParseJsonLoose(candidate) {
    if (!candidate) return null;
    const cleaned = String(candidate)
      .replace(/^\uFEFF/, '')
      .replace(/[\u200B-\u200D]/g, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      try {
        return JSON.parse(cleaned.replace(/,\s*([}\]])/g, '$1'));
      } catch {
        return null;
      }
    }
  }

  function extractJsonBlock(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;

    const fenced = [...trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
    for (let i = fenced.length - 1; i >= 0; i--) {
      const parsed = tryParseJsonLoose(fenced[i][1]);
      if (parsed && typeof parsed === 'object') return parsed;
    }

    const direct = tryParseJsonLoose(trimmed);
    if (direct && typeof direct === 'object') return direct;

    const first = trimmed.indexOf('{');
    const last = trimmed.lastIndexOf('}');
    if (first !== -1 && last > first) {
      const sliced = tryParseJsonLoose(trimmed.slice(first, last + 1));
      if (sliced && typeof sliced === 'object') return sliced;
    }
    return repairTruncatedJson(trimmed);
  }

  // ==================== 中英汉字占比消毒（红队防串框底线） ====================
  function cjkRatio(str) {
    const s = String(str || '').replace(/\s+/g, '');
    if (!s) return 0;
    const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
    return cjk / s.length;
  }

  function sanitizeShotLangFields(s) {
    let imgZh = s.imagePromptZh || '';
    let imgEn = s.imagePromptEn || '';
    if (!imgZh && imgEn && cjkRatio(imgEn) > 0.45) {
      imgZh = imgEn;
      imgEn = '';
    }
    let motZh = s.motionPromptZh || '';
    let motEn = s.motionPromptEn || '';
    if (!motZh && motEn && cjkRatio(motEn) > 0.45) {
      motZh = motEn;
      motEn = '';
    }
    return {
      ...s,
      imagePromptZh: imgZh,
      imagePromptEn: imgEn,
      motionPromptZh: motZh,
      motionPromptEn: motEn
    };
  }

  function normalizeStringList(arr, fallback = []) {
    if (!Array.isArray(arr) || !arr.length) return fallback;
    return arr
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const head = item.title || item.head || item.risk || item.type || item.label || '';
          const body = item.detail || item.body || item.fix || item.howToPivot || item.desc || '';
          if (head && body) return `${head}：${body}`;
          return String(head || body || '').trim();
        }
        return '';
      })
      .filter(Boolean);
  }

  // ==================== 5.0 深度诊断书标准化器（严格对齐 UI 契约） ====================
  function normalizeDeepDiagnosis(rawObj, opts = {}) {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const rawGenre = String(obj.genreDetected || opts.genre || 'general').toLowerCase();
    const genreDetected = GENRE_LABELS[rawGenre] && rawGenre !== 'auto' ? rawGenre : opts.mode === 'ai' ? 'ai_film' : 'koubo';
    const genreLabel = GENRE_LABELS[genreDetected] || '综合爆款';

    const hookRaw = obj.hook3s && typeof obj.hook3s === 'object' ? obj.hook3s : {};
    const hook3s = {
      visual: String(hookRaw.visual || '').trim() || '首镜以高反差主体构图切入，先立住第一眼视觉辨识度',
      audio: String(hookRaw.audio || '').trim() || '前 3 秒同步抛出核心声音/原话钩子，打破静音滑走惯性',
      contrast: String(hookRaw.contrast || '').trim() || '利用前后状态反差或反常识观点制造即时好奇缺口',
      whyWorks: String(hookRaw.whyWorks || '').trim() || '降低前 1.5 秒理解成本，直接触发观众“想看结果”的停顿反射',
      evidenceTag: hookRaw.evidenceTag === 'infer' ? 'infer' : 'fact'
    };

    const rawEvidence = Array.isArray(obj.shotEvidence) ? obj.shotEvidence : [];
    const segs = opts.l0Facts?.shotSegments || [];
    const shotEvidence = rawEvidence.map((ev, i) => {
      const seg = segs[i];
      return {
        shotIdx: Number(ev.shotIdx) || i + 1,
        timeRange: String(ev.timeRange || seg?.durationLabel || `${(i * 3).toFixed(1)}-${((i + 1) * 3).toFixed(1)}s`),
        quoteOrVisual: String(ev.quoteOrVisual || ev.evidence || '').trim() || `第 ${i + 1} 镜画面与台词证据`,
        camMotion: String(ev.camMotion || seg?.camMotion?.label || '平稳固定机位').trim(),
        humanTrigger: String(ev.humanTrigger || '好奇缺口').trim(),
        antiScrollWhy: String(ev.antiScrollWhy || '提供新视觉/信息增量防止划走').trim(),
        ifCutImpact: String(ev.ifCutImpact || '删掉该镜将导致前后因果或情绪递进断层').trim(),
        evidenceTag: ev.evidenceTag === 'infer' ? 'infer' : 'fact'
      };
    });

    const cmtRaw = obj.commentInsights && typeof obj.commentInsights === 'object' ? obj.commentInsights : {};
    const commentInsights = {
      realTrigger: String(cmtRaw.realTrigger || '').trim() || '观众最关注“自己能否低成本复刻”，极易在效果真实性与操作门槛上展开讨论',
      audienceGaps: normalizeStringList(cmtRaw.audienceGaps, ['新手最容易卡在第一步参数或布光实操']),
      sequelIdeas: normalizeStringList(cmtRaw.sequelIdeas, [
        '针对评论区高频报错出一条“30 秒避坑对比”续集',
        '用同骨架换更低预算/更窄人群场景做系列第 2 集',
        '拆解一条“反面翻车案例”拉高互动辩论度'
      ])
    };

    const rawTraps = Array.isArray(obj.conversionTraps) ? obj.conversionTraps : [];
    const conversionTraps = rawTraps.length
      ? rawTraps
          .map((t) => ({
            type: String(t?.type || '互动').trim(),
            detail: String(t?.detail || (typeof t === 'string' ? t : '')).trim()
          }))
          .filter((t) => t.detail)
      : [
          { type: '收藏', detail: '将核心步骤浓缩为 3 个可照做锚点，诱发“怕忘先存”动作' },
          { type: '评论', detail: '结尾用二选一低门槛提问替代硬求关注，降低回复心理阻力' }
        ];

    const paRaw = obj.pitfallsAndAngles && typeof obj.pitfallsAndAngles === 'object' ? obj.pitfallsAndAngles : {};
    const pitfallsAndAngles = {
      pitfalls: normalizeStringList(paRaw.pitfalls || obj.pitfalls, [
        '前 3 秒铺垫背景或自我介绍超过 1.5 秒会导致 60% 观众直接划走，必须开屏即抛出结果或痛点'
      ]),
      angles: normalizeStringList(paRaw.angles, [
        '保留原片前 3 秒反差骨架，替换为你的垂直细分人群痛点',
        '将原片主体道具换成你手头最直观的低成本实物做同结构对比',
        '从“反面避坑/省钱纠偏”反向切入，降低同质化消重风险'
      ])
    };

    const bm = normalizeBlueprintMatrix({
      lockedSkeleton30: obj.lockedSkeleton30 || obj.blueprintMatrix?.lockedSkeleton30,
      mutatedFlesh70: obj.mutatedFlesh70 || obj.blueprintMatrix?.mutatedFlesh70
    });

    const allowedVerdicts = ['worth_copy', 'partial_fix', 'skip_or_rewrite'];
    const auditVerdict = allowedVerdicts.includes(obj.auditVerdict) ? obj.auditVerdict : 'worth_copy';

    const infRaw = obj.inferredAudience && typeof obj.inferredAudience === 'object' ? obj.inferredAudience : null;
    const inferredAudience = infRaw
      ? {
          key: String(infRaw.key || 'general').trim(),
          label: String(infRaw.label || '').trim() || '自动识别受众',
          reason: String(infRaw.reason || '').trim()
        }
      : null;

    const daRaw = obj.dualAxisEval && typeof obj.dualAxisEval === 'object' ? obj.dualAxisEval : null;
    const clampTier = (v, def) => {
      const n = Number(v);
      return Number.isFinite(n) ? Number(Math.max(1, Math.min(5, n)).toFixed(1)) : def;
    };
    const dualAxisEval = daRaw
      ? {
          trafficTier: clampTier(daRaw.trafficTier, 3),
          trafficReason: String(daRaw.trafficReason || '').trim(),
          conversionTier: clampTier(daRaw.conversionTier, 3),
          conversionReason: String(daRaw.conversionReason || '').trim(),
          wildBonusNote: String(daRaw.wildBonusNote || '').trim()
        }
      : null;

    return {
      genreDetected,
      genreLabel,
      auditVerdict,
      analysisIntent: opts.analysisIntent || obj.analysisIntent || 'replicate',
      inferredAudience,
      dualAxisEval,
      verdict: String(obj.verdict || '').trim() || '前 3 秒强反差锁屏 + 中段信息阶梯推进的高复用爆款结构',
      coreEngine: String(obj.coreEngine || '').trim() || '以低理解门槛的感官/痛点冲击开屏，每 3~5 秒切换景别或新论据维持完播张力',
      uncopyableBonus: normalizeStringList(obj.uncopyableBonus, ['原片自带的成熟账号信任背书与既有粉丝基础']),
      copyableSkeleton: normalizeStringList(obj.copyableSkeleton, [
        '前 3 秒结果/痛点直接前置，0 废话铺垫',
        '每 3~5 秒切换画面信息增量防划走',
        '结尾留具体二选一互动钩子撬动评论权重'
      ]),
      hook3s,
      shotEvidence,
      commentInsights,
      conversionTraps,
      pitfallsAndAngles,
      lockedSkeleton30: bm.lockedSkeleton30,
      mutatedFlesh70: bm.mutatedFlesh70,
      retentionCurve: normalizeRetentionCurve(obj.retentionCurve, shotEvidence.length || segs.length || 4)
    };
  }

  // ==================== 5.1 程序化溯源与防空洞硬校验（100% 客观可自动验证） ====================
  const EMPTY_FLUFF_BLACKLIST = [
    '节奏紧凑',
    '画面精美',
    '引发共鸣',
    '视觉冲击力强',
    '氛围感拉满',
    '很有感染力',
    '值得借鉴',
    '干货满满',
    '流畅自然'
  ];

  function auditDiagnosisGrounding(diagnosis, l0Facts, audioFacts) {
    if (!diagnosis || typeof diagnosis !== 'object') {
      return { ok: false, fluffHits: [], shotCountMatch: false, transcriptMatchRate: null };
    }
    const allTxt = JSON.stringify(diagnosis);
    const fluffHits = EMPTY_FLUFF_BLACKLIST.filter((w) => allTxt.includes(w));
    const expectedShots = l0Facts?.shotSegments?.length || 0;
    const actualShots = Array.isArray(diagnosis.shotEvidence) ? diagnosis.shotEvidence.length : 0;
    const shotCountMatch = !expectedShots || actualShots === expectedShots;

    const rawTranscript = String(
      audioFacts?.transcriptText ||
        (Array.isArray(audioFacts?.transcript) ? audioFacts.transcript.map((x) => x.text || '').join(' ') : '') ||
        (Array.isArray(audioFacts?.segments) ? audioFacts.segments.map((x) => x.text || '').join(' ') : '')
    ).replace(/[\s\p{P}\p{S}]/gu, '');

    let transcriptMatchRate = null;
    if (rawTranscript.length >= 10 && actualShots > 0) {
      let matched = 0;
      let checked = 0;
      diagnosis.shotEvidence.forEach((ev) => {
        const quoted = String(ev.quoteOrVisual || '').match(/[“"「『]([^”"」』]{4,40})[”"」』]/);
        if (quoted && quoted[1]) {
          checked++;
          const cleanQ = quoted[1].replace(/[\s\p{P}\p{S}]/gu, '');
          const probe = cleanQ.slice(0, Math.min(8, cleanQ.length));
          if (probe.length >= 4 && rawTranscript.includes(probe)) matched++;
        }
      });
      if (checked > 0) transcriptMatchRate = Math.round((matched / checked) * 100);
    }

    return {
      ok: fluffHits.length === 0 && shotCountMatch && (transcriptMatchRate === null || transcriptMatchRate >= 70),
      fluffHits,
      shotCountMatch,
      expectedShots,
      actualShots,
      transcriptMatchRate
    };
  }

  function normalizeAiRoast(rawObj) {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const sem = obj.semanticScores && typeof obj.semanticScores === 'object' ? obj.semanticScores : {};
    const clamp = (v, def) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(10, Math.min(100, Math.round(n))) : def;
    };
    const fixes = Array.isArray(obj.roastFixes)
      ? obj.roastFixes
          .map((f, idx) => ({
            lineIdx: Number.isFinite(Number(f?.lineIdx)) ? Number(f.lineIdx) : idx,
            targetText: String(f?.targetText || '').trim(),
            flaw: String(f?.flaw || '表达偏平，钩子或信息密度不足').trim(),
            rewrite: String(f?.rewrite || '').trim()
          }))
          .filter((f) => f.rewrite)
      : [];

    return {
      semanticScores: {
        hook: clamp(sem.hook, 72),
        logic: clamp(sem.logic, 74),
        antiScroll: clamp(sem.antiScroll, 70)
      },
      dropOffSec: Number.isFinite(Number(obj.dropOffSec)) ? Number(Number(obj.dropOffSec).toFixed(1)) : 3.5,
      dropOffReason: String(obj.dropOffReason || '前中段衔接偏缓，缺少新视觉或认知刺激，手指容易在此处划走').trim(),
      summary: String(obj.summary || '骨架可用，但局部句式偏保守，按下方毒舌重写替换后完播率会更稳').trim(),
      roastFixes: fixes
    };
  }

  function normalizeAskDirector(rawObj, fallbackText = '') {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const answer = String(obj.answer || fallbackText || '').trim() || '已收到你的追问，请补充具体镜头或台词方向。';
    let diffPatch = null;
    const rawPatch = obj.diffPatch;
    if (rawPatch && typeof rawPatch === 'object' && String(rawPatch.after || '').trim()) {
      const allowed = ['script_line', 'shot_prompt', 'cover_text'];
      const type = allowed.includes(rawPatch.type) ? rawPatch.type : 'script_line';
      diffPatch = {
        type,
        idx: Math.max(0, Number.isFinite(Number(rawPatch.idx)) ? Math.floor(Number(rawPatch.idx)) : 0),
        before: String(rawPatch.before || '').trim(),
        after: String(rawPatch.after || '').trim(),
        reason: String(rawPatch.reason || '强化前 3 秒钩子与信息密度').trim()
      };
    }
    return { answer, diffPatch };
  }

  function normalizePlatformRewrite(rawObj) {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const metaMap = {
      douyin: { name: '抖音', badge: 'AI 定制 · 强钩子高完播' },
      xiaohongshu: { name: '小红书', badge: 'AI 定制 · 痛点清单+搜索流' },
      channels: { name: '微信视频号', badge: 'AI 定制 · 熟人社交+转发推荐' },
      bilibili: { name: 'B 站', badge: 'AI 定制 · 硬核逻辑+章节目录' }
    };
    const out = {};
    for (const key of Object.keys(metaMap)) {
      const p = obj[key] && typeof obj[key] === 'object' ? obj[key] : {};
      out[key] = {
        name: metaMap[key].name,
        badge: String(p.badge || metaMap[key].badge).trim(),
        title: String(p.title || '').trim(),
        body: String(p.body || '').trim(),
        comment: String(p.comment || '').trim(),
        tip: String(p.tip || '').trim(),
        aiRewritten: true
      };
    }
    return out;
  }

  function normalizeCompareMatrix(rawObj) {
    const obj = rawObj && typeof rawObj === 'object' ? rawObj : {};
    const mf = obj.masterFormula && typeof obj.masterFormula === 'object' ? obj.masterFormula : {};
    const sb = obj.starterBrief && typeof obj.starterBrief === 'object' ? obj.starterBrief : {};

    const commonWinningPattern =
      String(obj.commonWinningPattern || obj.title || obj.verdict || '').trim() ||
      '前 3 秒强反差开屏 + 3~4 秒节拍切镜 + 结尾低阻力互动钩子';
    const coreDifferentiators = normalizeStringList(obj.coreDifferentiators || obj.sharedLaws, [
      '各样本在视觉切入点与受众痛点上存在明显分工'
    ]);
    const hookTemplate = String(mf.hookTemplate || obj.hookTemplate || '0-3s 直接展示最终结果或反常识痛点，禁止铺垫问好').trim();
    const pacingRule = String(mf.pacingRule || obj.pacingRule || '平均 2.8~3.8s 切一次景别或信息锚点，杜绝超过 4.5s 的静态干讲').trim();
    const visualOrScriptSkeleton = String(mf.visualOrScriptSkeleton || '痛点/奇观破冰 → 2~3 步可视实证 → 高潮特写 → 二选一收尾').trim();
    const conversionDesign = String(mf.conversionDesign || '中段给可抄清单诱收藏，结尾抛低门槛立场二选一拉评论').trim();
    const avoidPitfalls = normalizeStringList(mf.avoidPitfalls, ['避免直接照抄原片前 15 字与首帧道具触发消重']);

    const starterBrief = {
      mode: sb.mode === 'live' ? 'live' : 'ai',
      title: String(sb.title || obj.title || '赛道稳赢母版新选题').trim(),
      material: String(sb.material || obj.masterPrompt || obj.newDraftSeed || '').trim(),
      angle: String(sb.angle || obj.differentiation || '复用跨片稳赢骨架，替换你的专属题材与痛点').trim()
    };

    const commonSkeleton = normalizeStringList(obj.commonSkeleton, [
      `结构母版：${visualOrScriptSkeleton}`,
      `转化埋雷：${conversionDesign}`,
      ...coreDifferentiators.slice(0, 2)
    ]);

    return {
      // 顶层扁平字段（直接对接 view-diagnosis.js 矩阵母版渲染）
      title: commonWinningPattern,
      verdict: commonWinningPattern,
      hookTemplate,
      pacingRule,
      commonSkeleton,
      differentiation: starterBrief.angle,
      masterPrompt: starterBrief.material || `${starterBrief.title}：${starterBrief.angle}`,
      newDraftSeed: starterBrief.material || `${starterBrief.title}：${starterBrief.angle}`,
      // 结构化标准契约字段
      commonWinningPattern,
      coreDifferentiators,
      masterFormula: {
        hookTemplate,
        pacingRule,
        visualOrScriptSkeleton,
        conversionDesign,
        avoidPitfalls
      },
      starterBrief
    };
  }

  // ==================== VF-MD v1 & v2 双兼容抗截断解析器（支持 ≤4 列短行 + @DIAG 诊断书） ====================
  function splitColumns(line) {
    return String(line || '')
      .replace(/｜/g, '|')
      .split('|')
      .map((x) => x.trim());
  }

  function parseVfMdV1(rawText, hintMode) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    const beginMatch = text.match(/<<<\s*VF_BEGIN\s*[:：]?\s*(ai|live)?\s*>>>/i);
    const hasAtTags = /(?:^|\n)\s*\*{0,2}@(META|DIAG|HOOK|DNA|DNA1|DNA2|COVER|SHOT|SHOTA|SHOTB|LINE|EDIT|TRAP|PIT|CMT|PUB)\b/i.test(text);
    if (!beginMatch && !hasAtTags) return null;

    let detectedMode = (beginMatch?.[1] || '').toLowerCase();
    const lines = text.split('\n');
    const meta = {};
    const dna = {};
    const cover = { titleFormulas: [] };
    const shots = [];
    const shotMap = new Map();
    const scriptLines = [];
    const edit = { mainSubtitle: {}, bgmKeywords: [] };
    const pub = { commentTraps: [], tagMatrix: { broad: [], niche: [], longTail: [] } };

    // v2 诊断书累积器
    let hasDiagTags = false;
    const diagAcc = {
      verdict: '',
      coreEngine: '',
      uncopyableBonus: [],
      copyableSkeleton: [],
      hook3s: {},
      shotEvidence: [],
      commentInsights: { realTrigger: '', audienceGaps: [], sequelIdeas: [] },
      conversionTraps: [],
      pitfallsAndAngles: { pitfalls: [], angles: [] }
    };

    const getOrCreateShot = (keyNum) => {
      const idx = Math.max(1, Number(String(keyNum || '').replace(/[^\d]/g, '')) || shots.length + 1);
      if (!shotMap.has(idx)) {
        const s = {
          shotNo: `镜头 ${String(idx).padStart(2, '0')}`,
          duration: `${(idx - 1) * 3}-${idx * 3}s`,
          role: '关键镜头',
          subjectAction: '',
          cameraAndLighting: '',
          imagePromptZh: '',
          imagePromptEn: '',
          motionPromptZh: '',
          motionPromptEn: '',
          sourceFrameIndex: idx
        };
        shotMap.set(idx, s);
        shots.push(s);
      }
      return shotMap.get(idx);
    };

    for (const rawLine of lines) {
      const cleaned = rawLine.trim().replace(/^\*{1,2}/, '').replace(/\*{1,2}$/, '').trim();
      const m = cleaned.match(/^@([A-Z0-9]+)\s*[:：]?\s*(.*)$/i);
      if (!m) continue;
      const tag = m[1].toUpperCase();
      const cols = splitColumns(m[2]);

      if (tag === 'META') {
        meta.summary = cols[0] || '';
        meta.whyItWorks = cols[1] || '';
        meta.formType = cols[0] || '';
        if (cols[2]) diagAcc.genreDetected = cols[2];
      } else if (tag === 'DIAG') {
        hasDiagTags = true;
        diagAcc.coreEngine = cols[0] || '';
        if (cols[1]) diagAcc.uncopyableBonus = cols[1].split(/[、；;\/]/).map((x) => x.trim()).filter(Boolean);
        if (cols[2]) diagAcc.copyableSkeleton = cols[2].split(/[、；;\/]/).map((x) => x.trim()).filter(Boolean);
        if (cols[3]) diagAcc.verdict = cols[3];
      } else if (tag === 'HOOK') {
        hasDiagTags = true;
        diagAcc.hook3s.visual = cols[0] || '';
        diagAcc.hook3s.audio = cols[1] || '';
        diagAcc.hook3s.contrast = cols[2] || '';
        diagAcc.hook3s.whyWorks = cols[3] || '';
      } else if (tag === 'TRAP') {
        hasDiagTags = true;
        if (cols[0] || cols[1]) {
          diagAcc.conversionTraps.push({ type: cols[0] || '互动', detail: cols[1] || cols[0] || '' });
        }
      } else if (tag === 'PIT') {
        hasDiagTags = true;
        if (cols[0]) diagAcc.pitfallsAndAngles.pitfalls.push(cols[0]);
        if (cols[1]) diagAcc.pitfallsAndAngles.angles.push(cols[1]);
      } else if (tag === 'CMT') {
        hasDiagTags = true;
        if (cols[0]) diagAcc.commentInsights.realTrigger = cols[0];
        if (cols[1]) diagAcc.commentInsights.audienceGaps = cols[1].split(/[、；;\/]/).map((x) => x.trim()).filter(Boolean);
        if (cols[2]) diagAcc.commentInsights.sequelIdeas = cols[2].split(/[\/／；;]/).map((x) => x.trim()).filter(Boolean);
      } else if (tag === 'DNA') {
        dna.stylePositioning = cols[0] || '';
        dna.colorAndLighting = cols[1] || '';
        dna.lensAndTexture = cols[2] || '';
        dna.consistencyAnchor = cols[3] || '';
        dna.stylePrefixZh = cols[4] || '';
        dna.stylePrefixEn = cols[5] || '';
        if (cols[6]) dna.characterSheetPrompt = cols[6];
      } else if (tag === 'DNA1') {
        dna.stylePositioning = cols[0] || '';
        dna.colorAndLighting = cols[1] || '';
        dna.lensAndTexture = cols[2] || '';
        dna.consistencyAnchor = cols[3] || '';
      } else if (tag === 'DNA2') {
        dna.stylePrefixZh = cols[0] || '';
        dna.stylePrefixEn = cols[1] || '';
        if (cols[2]) dna.characterSheetPrompt = cols[2];
        if (cols[3]) dna.platformTips = cols[3];
      } else if (tag === 'COVER') {
        cover.coverText = cols[0] || '';
        cover.coverFrameAdvice = cols[1] || '';
        if (cols[2]) {
          cover.titleFormulas = cols
            .slice(2)
            .join('/')
            .split(/[\/／;；]/)
            .map((x) => x.trim())
            .filter(Boolean);
        }
      } else if (tag === 'SHOTA') {
        hasDiagTags = true;
        if (!detectedMode) detectedMode = hintMode || 'ai';
        const s = getOrCreateShot(cols[0]);
        s.duration = cols[1] || s.duration;
        s.role = cols[2] || s.role;
        const body = cols[3] || '';
        s.subjectAction = body;
        const idxNum = s.sourceFrameIndex;
        diagAcc.shotEvidence.push({
          shotIdx: idxNum,
          timeRange: s.duration,
          quoteOrVisual: body,
          camMotion: s.role,
          humanTrigger: s.role,
          antiScrollWhy: body,
          ifCutImpact: cols[4] || `删掉镜 ${idxNum} 会打断当前节奏推进与情绪承接`
        });
      } else if (tag === 'SHOTB') {
        if (!detectedMode) detectedMode = 'ai';
        const s = getOrCreateShot(cols[0]);
        s.imagePromptZh = cols[1] || s.imagePromptZh || s.subjectAction;
        s.motionPromptZh = cols[2] || s.motionPromptZh;
        if (cols[3]) {
          if (cjkRatio(cols[3]) > 0.45) s.cameraAndLighting = cols[3];
          else s.imagePromptEn = cols[3];
        }
      } else if (tag === 'SHOT') {
        if (!detectedMode) detectedMode = hintMode || (cols.length >= 6 ? 'ai' : 'live');
        if (detectedMode === 'live' && cols.length <= 4) {
          shots.push({
            shotNo: cols[0] || `镜头 ${String(shots.length + 1).padStart(2, '0')}`,
            duration: cols[1] || `${shots.length * 4}-${(shots.length + 1) * 4}s`,
            role: '实拍镜头',
            subjectAction: cols[2] || '',
            cameraAndLighting: cols[3] || '手机稳拍平视中近景',
            imagePromptZh: cols[2] || '',
            sourceFrameIndex: shots.length + 1
          });
        } else {
          shots.push({
            shotNo: cols[0] || `镜头 ${String(shots.length + 1).padStart(2, '0')}`,
            duration: cols[1] || '0-3s',
            role: cols[2] || '关键镜头',
            subjectAction: cols[3] || '',
            cameraAndLighting: cols[4] || '',
            imagePromptZh: cols[5] || cols[3] || '',
            imagePromptEn: cols[6] || '',
            motionPromptZh: cols[7] || '',
            motionPromptEn: cols[8] || '',
            sourceFrameIndex: shots.length + 1
          });
        }
      } else if (tag === 'LINE') {
        if (!detectedMode) detectedMode = 'live';
        scriptLines.push({
          section: cols[1] || cols[0] || `段落 ${scriptLines.length + 1}`,
          actionCue: cols[2] || '自然看镜头表达',
          spokenText: cols[3] || cols[2] || cols[0] || ''
        });
      } else if (tag === 'EDIT') {
        edit.mainSubtitle.font = cols[0] || '剪映默认粗圆体 / 抖音美好体';
        edit.mainSubtitle.colorStyle = cols[1] || '白字黑底圆角预设，重点词亮黄放大';
        edit.colorGrading = cols[2] || '窗边自然光预设（无需调复杂数值）';
        if (cols[3]) {
          edit.bgmKeywords = cols[3].split(/[,，、\/]/).map((x) => x.trim()).filter(Boolean);
        }
      } else if (tag === 'PUB') {
        if (cols[0]) pub.commentTraps.push({ role: '自发首评置顶', text: cols[0], timing: '发后3分钟内' });
        if (cols[1]) pub.tagMatrix.niche = cols[1].split(/\s+|[,，]/).filter(Boolean);
      }
    }

    const finalMode = detectedMode || (scriptLines.length > shots.length ? 'live' : hintMode || 'ai');
    if (finalMode === 'ai' && shots.length === 0 && !hasDiagTags) return null;
    if (finalMode === 'live' && scriptLines.length === 0 && shots.length === 0 && !hasDiagTags) return null;

    const deepDiagnosis = hasDiagTags
      ? normalizeDeepDiagnosis(
          {
            ...diagAcc,
            verdict: diagAcc.verdict || meta.summary || meta.whyItWorks
          },
          { mode: finalMode }
        )
      : null;

    if (finalMode === 'ai') {
      const res = normalizeAIResult({
        meta: {
          summary: meta.summary || diagAcc.verdict || '已完成 VF-MD 协同拆解',
          factStatus: hasDiagTags ? '免费协同 VF-MD v2 短行解析' : '免费协同 VF-MD v1 精准解析'
        },
        visualDna: dna,
        shots,
        coverAndTitle: cover,
        publishKit: pub
      });
      if (deepDiagnosis) res.deepDiagnosis = deepDiagnosis;
      return res;
    }
    const res = normalizeLiveResult({
      meta: {
        formType: meta.formType || '真人实拍短视频',
        whyItWorks: meta.whyItWorks || diagAcc.coreEngine || '',
        factStatus: hasDiagTags ? '免费协同 VF-MD v2 短行解析' : '免费协同 VF-MD v1 精准解析'
      },
      coverAndTitle: cover,
      scriptGuide: {
        lines: scriptLines.length
          ? scriptLines
          : shots.map((s) => ({ section: s.shotNo, actionCue: s.cameraAndLighting, spokenText: s.subjectAction }))
      },
      editingGuide: edit,
      filmingGuide: {
        shots: shots.length
          ? shots.map((s) => ({
              shotNo: s.shotNo,
              duration: s.duration,
              visual: s.subjectAction,
              technique: s.cameraAndLighting,
              captionOrVoice: s.imagePromptZh || s.subjectAction,
              sourceFrameIndex: s.sourceFrameIndex
            }))
          : scriptLines.map((l, i) => ({
              shotNo: `镜头 ${String(i + 1).padStart(2, '0')}`,
              duration: `${i * 4}-${(i + 1) * 4}s`,
              visual: l.actionCue,
              technique: '手机稳拍平视中近景',
              captionOrVoice: l.spokenText,
              sourceFrameIndex: i + 1
            }))
      },
      publishKit: pub
    });
    if (deepDiagnosis) res.deepDiagnosis = deepDiagnosis;
    return res;
  }

  /**
   * L2 常规 Markdown 镜头/脚本状态机抽取
   */
  function parseConventionalMarkdown(rawText, mode) {
    const text = String(rawText || '').trim();
    const sections = text
      .split(/(?=^#{2,4}\s*(?:镜头|分镜|Shot|段落|第\s*\d+)|^\*\*(?:镜头|分镜|Shot)\s*\d+)/gim)
      .filter((s) => s.trim().length > 16);
    if (sections.length < 2) return null;

    const extracted = sections.slice(0, 8).map((blk, idx) => {
      const lines = blk.trim().split('\n').map((l) => l.trim()).filter(Boolean);
      const heading = (lines[0] || `镜头 ${String(idx + 1).padStart(2, '0')}`).replace(/^[#*\s]+|\*+$/g, '');
      const body = lines.slice(1).join('\n');
      const enMatch = body.match(/[A-Za-z][A-Za-z0-9,\s\-.:()']{28,}/);
      return {
        heading: heading.slice(0, 28),
        body: body.replace(/^[-*•]\s*/gm, '').trim(),
        en: enMatch ? enMatch[0].trim() : ''
      };
    });

    if (mode === 'live') {
      return normalizeLiveResult({
        meta: {
          formType: '智能抽取的真人复刻方案',
          whyItWorks: '已自动将外部 AI 纯文本切分为可编辑提词与分镜卡片',
          factStatus: 'L2 Markdown 状态机保底抽取'
        },
        scriptGuide: {
          lines: extracted.map((e, i) => ({
            section: e.heading || `第 ${i + 1} 段`,
            actionCue: '对照参考帧自然表达',
            spokenText: e.body.slice(0, 140)
          }))
        },
        filmingGuide: {
          shots: extracted.map((e, i) => ({
            shotNo: `镜头 ${String(i + 1).padStart(2, '0')}`,
            duration: `${i * 4}-${(i + 1) * 4}s`,
            visual: e.heading,
            technique: '手机稳拍对照构图',
            captionOrVoice: e.body.slice(0, 90),
            sourceFrameIndex: i + 1
          }))
        }
      });
    }

    return normalizeAIResult({
      meta: { summary: '已将外部 AI 拆解文本智能重组为可编译逐镜提示词台', factStatus: 'L2 Markdown 状态机保底抽取' },
      shots: extracted.map((e, i) => ({
        shotNo: `镜头 ${String(i + 1).padStart(2, '0')}`,
        sourceFrameIndex: i + 1,
        duration: `${i * 3}-${(i + 1) * 3}s`,
        role: e.heading,
        subjectAction: e.body.slice(0, 120),
        cameraAndLighting: '对照原帧构图与光影',
        imagePromptZh: e.body.slice(0, 220),
        imagePromptEn: e.en,
        motionPromptZh: '缓慢平稳推进镜头，主体自然微动'
      }))
    });
  }

  function buildMarkdownFallbackResult(rawText, mode) {
    const text = String(rawText || '').trim();
    const extractedBlocks = [];
    const codeRegex = /```([a-zA-Z0-9_-]*)\s*([\s\S]*?)```/g;
    let m;
    while ((m = codeRegex.exec(text)) !== null) {
      const body = (m[2] || '').trim();
      if (body.length >= 12) {
        extractedBlocks.push({
          label: m[1] ? `提取代码块 (${m[1]})` : `提取提示词 / 脚本块 #${extractedBlocks.length + 1}`,
          content: body
        });
      }
    }
    return {
      mode: mode === 'live' ? 'live' : 'ai',
      isRawMarkdown: true,
      meta: {
        summary: '已按文档阅读态导入（未检测到结构化镜头标签，已自动提取全部可复制代码块）',
        factStatus: 'L4 兜底文档渲染'
      },
      rawMarkdown: text,
      extractedBlocks
    };
  }

  function inferShotStrategy(shot, allShots) {
    if (shot.genStrategy && ['i2v_first', 'i2v_flf', 'subject_ref'].includes(shot.genStrategy)) {
      return shot.genStrategy;
    }
    const mot = `${shot.motionPromptZh || ''} ${shot.motionPromptEn || ''} ${shot.cameraAndLighting || ''}`;
    const durMatch = String(shot.duration || '').match(/(\d+(?:\.\d+)?)\s*[-~]\s*(\d+(?:\.\d+)?)/);
    const durSec = durMatch ? Math.max(0, Number(durMatch[2]) - Number(durMatch[1])) : 4;
    if (durSec >= 6 || /(环绕|360|穿越|变身|形态|推入|转场|orbit|morph|pull[- ]?back|zoom through)/i.test(mot)) {
      return 'i2v_flf';
    }
    if ((allShots || []).length >= 2 && /(主角|女孩|男孩|博主|猫|茶壶|人物|character|protagonist)/i.test(shot.subjectAction || '')) {
      return 'subject_ref';
    }
    return 'i2v_first';
  }

  function heuristicSlots(shot) {
    if (shot.slots && shot.slots.subject) return shot.slots;
    const act = String(shot.subjectAction || shot.imagePromptZh || '');
    const parts = act.split(/[，,。；;]/).map((x) => x.trim()).filter(Boolean);
    return {
      subject: parts[0] ? parts[0].slice(0, 26) : '画面主体',
      scene: parts[1] ? parts[1].slice(0, 26) : '核心场景环境',
      lightColor: String(shot.cameraAndLighting || '自然电影光影').slice(0, 28),
      motion: String(shot.motionPromptZh || '镜头平稳缓慢推进').slice(0, 28)
    };
  }

  function normalizeRetentionCurve(rc, itemCount) {
    if (rc && Array.isArray(rc.beats) && rc.beats.length >= 2) {
      return {
        paceType: rc.paceType || '前3秒强视觉钩子',
        maxFlatGapSec: Number(rc.maxFlatGapSec || 3.5),
        beats: rc.beats.map((b, i) => ({
          t: Number(b.t ?? i * 3),
          shotIdx: Number(b.shotIdx || i + 1),
          intensity: Math.max(20, Math.min(100, Number(b.intensity ?? 70))),
          infoDensity: Math.max(20, Math.min(100, Number(b.infoDensity ?? 65))),
          tag: b.tag || (i === 0 ? '前3秒钩子' : i === rc.beats.length - 1 ? '收尾互动' : '视觉推进'),
          whyStay: b.whyStay || '画面变化与情绪递进'
        }))
      };
    }
    const n = Math.max(3, Math.min(8, itemCount || 4));
    const defaults = [88, 72, 82, 90, 76, 85, 78, 86];
    return {
      paceType: '前3秒吸睛 + 中段递进',
      maxFlatGapSec: 3.5,
      beats: Array.from({ length: n }, (_, i) => ({
        t: Number((i * 3.2).toFixed(1)),
        shotIdx: i + 1,
        intensity: defaults[i % defaults.length],
        infoDensity: Math.max(40, defaults[i % defaults.length] - 10),
        tag: i === 0 ? '3秒吸睛钩子' : i === n - 1 ? '收尾留存/互动' : `镜头 ${String(i + 1).padStart(2, '0')} 推进`,
        whyStay: i === 0 ? '首镜视觉反差破划走惯性' : '景别或信息增量持续拉住完播'
      }))
    };
  }

  function normalizeBlueprintMatrix(bm, fallbackDiff) {
    if (bm && (Array.isArray(bm.lockedSkeleton30) || Array.isArray(bm.mutatedFlesh70))) {
      return {
        lockedSkeleton30: Array.isArray(bm.lockedSkeleton30) ? bm.lockedSkeleton30 : [],
        mutatedFlesh70: Array.isArray(bm.mutatedFlesh70) ? bm.mutatedFlesh70 : []
      };
    }
    return {
      lockedSkeleton30: [
        { dim: 'hookType', label: '前 3 秒强反差/结果前置开场', keepRule: '不可动，决定前 5 秒完播率' },
        { dim: 'shotLadder', label: '特写吸睛 → 中景展开 → 细节特写收尾', keepRule: '保持景别切换节奏防视觉疲劳' }
      ],
      mutatedFlesh70: [
        {
          slot: 'openingVisual',
          dupRisk: 'HIGH',
          originalRef: fallbackDiff?.originalAngle || '原片开场画面主体',
          rewriteTemplate: fallbackDiff?.newAngleDetail || '替换为你的专属主体/场景与配色倾向',
          diffRule: '首帧主体与前 15 字口播替换 ≥70%，规避同质化消重'
        }
      ]
    };
  }

  function normalizePublishKit(pk, fallbackCover) {
    const raw = pk || {};
    return {
      commentTraps:
        Array.isArray(raw.commentTraps) && raw.commentTraps.length
          ? raw.commentTraps
          : [
              { role: '自发首评置顶', text: '把最容易翻车的细节放在评论区置顶了，做同款卡在哪一步留言我帮你看。', timing: '发后3分钟内' },
              { role: '互动引流钩子', text: '你们更想看下一期拆解哪种风格？评论区点菜。', timing: '发后10分钟' }
            ],
      tagMatrix: {
        broad: raw.tagMatrix?.broad || ['#短视频创作', '#爆款拆解'],
        niche: raw.tagMatrix?.niche || ['#新手起号', '#AI视频制作'],
        longTail: raw.tagMatrix?.longTail || ['#手机拍出高级感', '#零基础复刻爆款']
      },
      coverAbTest: raw.coverAbTest || {
        planA: { angle: '结果视觉冲击', coverText: fallbackCover?.coverText || '照着改就能出片', frameIdx: 1 },
        planB: { angle: '反常识痛点悬念', coverText: '90%新手第一步就错了', frameIdx: 2 },
        switchRule: '发布 1 小时内点击率偏低时，无缝换 B 封面拉二次推流'
      }
    };
  }

  function normalizeAIResult(obj) {
    const dna = obj.visualDna || {};
    const rawShots = Array.isArray(obj.shots) ? obj.shots : [];
    const shots = rawShots.map((rawShot, idx) => {
      const s = sanitizeShotLangFields(rawShot);
      return {
        shotNo: s.shotNo || `镜头 ${String(idx + 1).padStart(2, '0')}`,
        sourceFrameIndex: Number(s.sourceFrameIndex) || idx + 1,
        duration: s.duration || `${idx * 3}-${(idx + 1) * 3}s`,
        role: s.role || '核心推进',
        genStrategy: inferShotStrategy(s, rawShots),
        genParams: (s.genParams || '9:16 · 5s · 首帧图生视频').replace(/运动幅度[:：]\s*[\d.]+/g, '首帧稳态运镜'),
        subjectAction: s.subjectAction || '',
        cameraAndLighting: s.cameraAndLighting || '',
        imagePromptZh: s.imagePromptZh || s.promptZh || '',
        imagePromptEn: s.imagePromptEn || s.promptEn || '',
        endFramePromptZh: s.endFramePromptZh || '',
        endFramePromptEn: s.endFramePromptEn || '',
        motionPromptZh: s.motionPromptZh || '',
        motionPromptEn: s.motionPromptEn || '',
        promptZh: s.promptZh || s.imagePromptZh || '',
        promptEn: s.promptEn || s.imagePromptEn || '',
        negativePrompt: s.negativePrompt || 'deformed hands, extra fingers, text, watermark, blurry, morphing',
        continuityBridge: s.continuityBridge || {
          fromPrev: idx === 0 ? '开场首镜直接建立基调' : '承接上一镜末态光向与色调连续性',
          toNext: idx === rawShots.length - 1 ? '尾镜缓慢留白收束' : '可将本镜尾帧垫入下一镜首帧参考（强度 0.35）'
        },
        slots: heuristicSlots(s)
      };
    });

    const aiEditing = obj.aiEditingGuide || {
      trimAdvice: 'AI 视频最后 0.8~1.2 秒最易融化变形，进剪映一律裁取前 0.3s ~ 3.8s 精华稳态段。',
      sfxKeywords: ['环境白噪音', '轻微风声', '电影低音转场 Whoosh'],
      bgmKeywords: ['氛围感纯音乐', '电影感微情绪配乐']
    };

    return {
      mode: 'ai',
      isRawMarkdown: false,
      meta: {
        summary: obj.meta?.summary || '已完成 AI 视频双轨提示词与工业可控策略拆解',
        factStatus: obj.meta?.factStatus || '基于端侧 L0 视觉真值反推'
      },
      visualDna: {
        stylePositioning: dna.stylePositioning || '待确认整体画风',
        colorAndLighting: dna.colorAndLighting || '待确认光影色温',
        lensAndTexture: dna.lensAndTexture || '待确认景深质感',
        consistencyAnchor: dna.consistencyAnchor || '',
        characterSheetPrompt:
          dna.characterSheetPrompt ||
          (dna.consistencyAnchor ? `${dna.consistencyAnchor}，中性柔和影棚光，三视图定妆母图，纯色干净背景，细节清晰` : ''),
        platformTips: dna.platformTips || '优先走“先画静图定质感 → 再图生视频控运镜”工业流，成片率远高于纯文生视频。',
        stylePrefixZh: dna.stylePrefixZh || '',
        stylePrefixEn: dna.stylePrefixEn || ''
      },
      shots,
      aiEditingGuide: aiEditing,
      retentionCurve: normalizeRetentionCurve(obj.retentionCurve, shots.length),
      blueprintMatrix: normalizeBlueprintMatrix(obj.blueprintMatrix, obj.differentiation),
      publishKit: normalizePublishKit(obj.publishKit, obj.coverAndTitle),
      pitfalls: Array.isArray(obj.pitfalls) ? obj.pitfalls : [],
      differentiation: {
        originalAngle: obj.differentiation?.originalAngle || '',
        newAngleTitle: obj.differentiation?.newAngleTitle || '差异化切入方向',
        newAngleDetail: obj.differentiation?.newAngleDetail || ''
      }
    };
  }

  function normalizeLiveResult(obj) {
    const sg = obj.scriptGuide || {};
    const eg = obj.enrichmentGuide || {};
    const ed = obj.editingGuide || {};
    const fg = obj.filmingGuide || {};
    const ct = obj.coverAndTitle || {};

    const lines = (Array.isArray(sg.lines) ? sg.lines : []).map((l, i) => ({
      id: l.id || `line_${i + 1}`,
      section: l.section || `第 ${i + 1} 段`,
      roleTag: l.roleTag || (i === 0 ? 'hook' : i === (sg.lines?.length || 1) - 1 ? 'cta' : 'body'),
      actionCue: l.actionCue || '自然直视镜头表达',
      spokenText: l.spokenText || '',
      originalSpokenText: l.originalSpokenText || l.spokenText || ''
    }));

    const shots = (Array.isArray(fg.shots) ? fg.shots : []).map((s, idx) => ({
      shotNo: s.shotNo || `镜头 ${String(idx + 1).padStart(2, '0')}`,
      sourceFrameIndex: Number(s.sourceFrameIndex) || idx + 1,
      duration: s.duration || `${idx * 4}-${(idx + 1) * 4}s`,
      visual: s.visual || '',
      technique: s.technique || '',
      captionOrVoice: s.captionOrVoice || '',
      aiBrollHint: s.aiBrollHint || ''
    }));

    return {
      mode: 'live',
      isRawMarkdown: false,
      meta: {
        formType: obj.meta?.formType || '真人实拍爆款复刻指南',
        whyItWorks: obj.meta?.whyItWorks || '强情绪钩子切入 + 高密度信息推进 + 清晰落地结尾',
        factStatus: obj.meta?.factStatus || '基于端侧 L0 真实切镜与画面拆解'
      },
      coverAndTitle: {
        coverFrameAdvice: ct.coverFrameAdvice || '定格画面最具反差或情绪张力的瞬间作为封面底帧',
        coverText: ct.coverText || '照着拍少走弯路',
        titleFormulas:
          Array.isArray(ct.titleFormulas) && ct.titleFormulas.length
            ? ct.titleFormulas
            : ['新手照着这个节奏拍，一条顶十条', '别再瞎摸索了，3 步直接复刻同款质感']
      },
      scriptGuide: {
        hookFormula: sg.hookFormula || '前 3 秒抛出反常识结论或具体痛点',
        middleFormula: sg.middleFormula || '用 2~3 个可见动作/道具逐层展开干货',
        endingFormula: sg.endingFormula || '结尾留互动话术拉高评论与收藏',
        lines
      },
      enrichmentGuide: {
        summary: eg.summary || '每 3~5 秒切换景别、插入近景实操画面或重点花字，打破干讲枯燥感。',
        ideas: Array.isArray(eg.ideas) ? eg.ideas : [],
        differentiation: {
          originalAngle: eg.differentiation?.originalAngle || '',
          newAngleTitle: eg.differentiation?.newAngleTitle || '换赛道防搬运切口',
          newAngleDetail: eg.differentiation?.newAngleDetail || ''
        }
      },
      editingGuide: {
        mainSubtitle: {
          font: ed.mainSubtitle?.font || '剪映「抖音美好体」或「思源黑体 Bold」',
          sizeAndPos: ed.mainSubtitle?.sizeAndPos || '字号 10~11 · 置画面下 1/4（避开点赞栏与底部文案禁区）',
          colorStyle: (ed.mainSubtitle?.colorStyle || '样式 → 预设第 2 行「白字黑边」或「白字浅黑圆角底」').replace(/#[0-9A-Fa-f]{6}/g, '暖亮黄预设')
        },
        highlightStyle: (ed.highlightStyle || '重点词选中后切「花字 → 亮黄黑边预设」并放大 1.25 倍').replace(/#[0-9A-Fa-f]{6}/g, '暖亮黄预设'),
        colorPresetKey: ed.colorPresetKey || 'window',
        colorGrading: ed.colorGrading || '直接套剪映「清透 / 质感」滤镜 25%，人物不偏黄不发灰',
        audioAndBgm: ed.audioAndBgm || '人声开启「智能降噪 + 音量均衡」，BGM 音量压至 8%~12%',
        bgmKeywords: Array.isArray(ed.bgmKeywords) && ed.bgmKeywords.length ? ed.bgmKeywords : ['轻快节奏感纯音乐', '干货口播卡点']
      },
      filmingGuide: {
        setupAndLighting: fg.setupAndLighting || '面对窗户 45° 自然侧逆光，背离杂乱背景至少 1 米',
        cameraPlacement: fg.cameraPlacement || '手机架于胸口至眼神平齐高度，打开网格线眼睛卡在上 1/3 交叉点',
        shots,
        checklist:
          Array.isArray(fg.checklist) && fg.checklist.length
            ? fg.checklist
            : ['镜头用干布擦净防眩光糊脸', '手机调飞行模式防来电打断录制', '打开网格线，确保头顶留 1 拳呼吸空间', '先试录 5 秒听回放确认人声清晰无回音']
      },
      retentionCurve: normalizeRetentionCurve(obj.retentionCurve, Math.max(lines.length, shots.length)),
      blueprintMatrix: normalizeBlueprintMatrix(obj.blueprintMatrix, eg.differentiation),
      publishKit: normalizePublishKit(obj.publishKit, ct),
      pitfalls: Array.isArray(fg.pitfalls) ? fg.pitfalls : []
    };
  }

  /**
   * 统一 4 级解析入口（VF-MD v1/v2 → 容错/半截 JSON → L2 Markdown 镜头抽取 → L4 文档兜底）
   */
  function parseAndNormalizeResult(rawText, mode) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('回复内容为空，请粘贴后再试');

    const vfmd = parseVfMdV1(trimmed, mode);
    if (vfmd) return vfmd;

    const jsonObj = extractJsonBlock(trimmed);
    if (jsonObj && typeof jsonObj === 'object' && (jsonObj.shots || jsonObj.scriptGuide || jsonObj.visualDna || jsonObj.filmingGuide)) {
      const targetMode = jsonObj.mode || (jsonObj.scriptGuide || jsonObj.filmingGuide ? 'live' : mode || 'ai');
      const norm = targetMode === 'live' ? normalizeLiveResult(jsonObj) : normalizeAIResult(jsonObj);
      if (jsonObj.deepDiagnosis) norm.deepDiagnosis = normalizeDeepDiagnosis(jsonObj.deepDiagnosis, { mode: targetMode });
      return norm;
    }

    const mdParsed = parseConventionalMarkdown(trimmed, mode);
    if (mdParsed) return mdParsed;

    return buildMarkdownFallbackResult(trimmed, mode);
  }

  function detectStreamStage(accText) {
    if (/"publishKit"|"checklist"|"pitfalls"/i.test(accText)) return 'done';
    if (/"shots"|"lines"/i.test(accText)) return 'shots';
    if (/"visualDna"|"coverAndTitle"|"retentionCurve"/i.test(accText)) return 'dna';
    if (accText.length > 10) return 'meta';
    return 'idle';
  }

  function detectDiagnosisStage(accText) {
    if (/"pitfallsAndAngles"|"retentionCurve"/i.test(accText)) return 'done';
    if (/"commentInsights"|"conversionTraps"/i.test(accText)) return 'insights';
    if (/"shotEvidence"/i.test(accText)) return 'shots';
    if (/"hook3s"|"copyableSkeleton"/i.test(accText)) return 'hook3s';
    if (accText.length > 10) return 'verdict';
    return 'idle';
  }

  async function requestRawStream({
    systemPrompt,
    userContent,
    onDelta,
    onStage,
    onPartial,
    detectStage,
    signal,
    timeoutMs = 95000,
    temperature = 0.3,
    maxTokens
  }) {
    const cfg = getConfig();
    if (!cfg.apiKey && !isOllamaConfig(cfg)) throw new Error('尚未配置 API Key');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort('TIMEOUT'), timeoutMs);
    signal?.addEventListener('abort', () => ctrl.abort(signal.reason || 'USER_CANCEL'), { once: true });

    let accText = '';
    let lastStage = 'idle';
    let lastPartialTry = 0;

    const payload = {
      model: cfg.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ],
      temperature,
      stream: true
    };
    if (maxTokens) payload.max_tokens = maxTokens;

    try {
      const resp = await postModelRequest(cfg, payload, ctrl.signal);
      if (!resp.ok) {
        clearTimeout(timer);
        throw new Error(translateApiError(resp.status, await resp.text()));
      }

      const ctype = (resp.headers.get('Content-Type') || '').toLowerCase();
      if (!ctype.includes('text/event-stream') || !resp.body) {
        clearTimeout(timer);
        const data = await resp.json();
        const raw = data?.choices?.[0]?.message?.content;
        const txt = Array.isArray(raw) ? raw.map((p) => p.text || '').join('\n') : String(raw || '');
        if (typeof onStage === 'function') onStage('done');
        return { text: txt, partial: false };
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;
          try {
            const chunk = JSON.parse(dataStr);
            const delta = chunk?.choices?.[0]?.delta?.content || chunk?.choices?.[0]?.message?.content || '';
            if (delta) {
              accText += delta;
              if (typeof onDelta === 'function') onDelta(accText, delta);
              if (typeof detectStage === 'function') {
                const st = detectStage(accText);
                if (st !== lastStage) {
                  lastStage = st;
                  if (typeof onStage === 'function') onStage(st);
                }
              }
              const now = Date.now();
              if (typeof onPartial === 'function' && now - lastPartialTry > 650 && accText.length > 240) {
                lastPartialTry = now;
                onPartial(accText);
              }
            }
          } catch {
            // 忽略单行残片
          }
        }
      }

      clearTimeout(timer);
      if (typeof onStage === 'function') onStage('done');
      return { text: accText, partial: false };
    } catch (err) {
      clearTimeout(timer);
      if (signal?.aborted) throw err;
      if (accText.length > 220) {
        return {
          text: accText,
          partial: true,
          errorMessage: err.name === 'AbortError' ? '连接超时，已自动抢救已生成内容' : `流式连接中断（${err.message}），已抢救前序内容`
        };
      }
      if (err.name === 'AbortError') throw new Error('大模型响应超时，可重试或启动本地代理');
      if (err.message === 'Failed to fetch') {
        throw new Error('浏览器跨域受阻（CORS）：启动本地助手即可自动无跨域转发，或切免费协同拆解');
      }
      throw err;
    }
  }

  async function requestChatCompletionStream({ systemPrompt, userContent, mode, onDelta, onStage, onPartialResult, signal, timeoutMs = 95000 }) {
    const rawResp = await requestRawStream({
      systemPrompt,
      userContent,
      onDelta,
      onStage,
      detectStage: detectStreamStage,
      onPartial:
        typeof onPartialResult === 'function'
          ? (accText) => {
              const partialObj = repairTruncatedJson(accText);
              if (partialObj && (partialObj.shots?.length || partialObj.scriptGuide?.lines?.length)) {
                const norm = mode === 'live' ? normalizeLiveResult(partialObj) : normalizeAIResult(partialObj);
                onPartialResult(norm);
              }
            }
          : null,
      signal,
      timeoutMs,
      temperature: 0.32
    });

    if (rawResp.partial) {
      const rescued = repairTruncatedJson(rawResp.text);
      if (rescued && (rescued.shots?.length || rescued.scriptGuide?.lines?.length)) {
        const norm = mode === 'live' ? normalizeLiveResult(rescued) : normalizeAIResult(rescued);
        return { text: rawResp.text, result: norm, partial: true, errorMessage: rawResp.errorMessage };
      }
      throw new Error(rawResp.errorMessage || '流式连接中断且未能抢救出有效内容');
    }

    return { text: rawResp.text, result: parseAndNormalizeResult(rawResp.text, mode), partial: false };
  }

  // ==================== 5.0 新增 6 大核心推理管线 API ====================

  /**
   * Pass 1：流式多模态深度拉片诊断（<=1000 tokens，6~9s 流式直出）
   * - Gemini 2.5 且 videoBytes <= 12MB 自动走原生视频直传，失败无缝回退动势拼条！
   */
  async function runPass1DiagnosisStream({
    mode = 'ai',
    genre = 'auto',
    systemPrompt,
    userPrompt,
    frames,
    subMatrixDataUrl,
    l0Facts,
    videoBase64,
    videoBytes,
    videoMimeType = 'video/mp4',
    onDelta,
    onStage,
    onPartialDiagnosis,
    signal,
    timeoutMs = 85000
  }) {
    const cfg = getConfig();
    if (!cfg.apiKey && !isOllamaConfig(cfg)) throw new Error('尚未配置 API Key');

    const handlePartial =
      typeof onPartialDiagnosis === 'function'
        ? (accText) => {
            const partialObj = repairTruncatedJson(accText);
            if (partialObj && (partialObj.verdict || partialObj.coreEngine || partialObj.hook3s || partialObj.shotEvidence?.length)) {
              onPartialDiagnosis(normalizeDeepDiagnosis(partialObj, { mode, genre, l0Facts }));
            }
          }
        : null;

    let rawResp = null;
    let usedNativeVideo = false;

    // 路径 A：Gemini 2.5 原生视频直传（<=12MB）
    if (canUseGeminiNativeVideo(cfg, videoBase64, videoBytes)) {
      try {
        rawResp = await requestGeminiNativeStream({
          cfg,
          systemPrompt,
          userPrompt,
          videoBase64,
          videoMimeType,
          onDelta,
          onStage,
          onPartial: handlePartial,
          detectStage: detectDiagnosisStage,
          signal,
          timeoutMs
        });
        usedNativeVideo = true;
      } catch (err) {
        if (signal?.aborted) throw err;
        console.warn('[ViralFrame] Gemini 原生视频直传失败，自动无缝回退动势拼条通道：', err?.message || err);
        rawResp = null;
      }
    }

    // 路径 B：1x3 动势拼条 + 分级 detail 标准视觉通道（或回退路径）
    if (!rawResp) {
      const userContent = buildVisionUserContent({ userPrompt, frames, subMatrixDataUrl, l0Facts, cfg });
      rawResp = await requestRawStream({
        systemPrompt,
        userContent,
        onDelta,
        onStage,
        onPartial: handlePartial,
        detectStage: detectDiagnosisStage,
        signal,
        timeoutMs,
        temperature: 0.28
      });
    }

    const parsed = extractJsonBlock(rawResp.text) || repairTruncatedJson(rawResp.text);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error(rawResp.errorMessage || '深度诊断书解析失败，请重试或切换模型');
    }
    const diagnosis = normalizeDeepDiagnosis(parsed, { mode, genre, l0Facts });
    return {
      text: rawResp.text,
      diagnosis,
      partial: Boolean(rawResp.partial),
      usedNativeVideo,
      errorMessage: rawResp.errorMessage || ''
    };
  }

  /**
   * Pass 2：纯文本无图极速生产编译（基于 Pass 1 deepDiagnosis，零图片 Token 消耗）
   */
  async function runPass2CompileStream({
    mode = 'ai',
    systemPrompt,
    userPrompt,
    diagnosis,
    onDelta,
    onStage,
    onPartialResult,
    signal,
    timeoutMs = 80000
  }) {
    const resp = await requestChatCompletionStream({
      systemPrompt,
      userContent: userPrompt,
      mode,
      onDelta,
      onStage,
      onPartialResult,
      signal,
      timeoutMs
    });

    // 若 Pass 1 诊断书已有高质量留存曲线或 30/70 矩阵，对齐补强避免两页口径分裂
    if (resp?.result && !resp.result.isRawMarkdown && diagnosis) {
      if (!resp.result.retentionCurve?.beats?.length && diagnosis.retentionCurve?.beats?.length) {
        resp.result.retentionCurve = diagnosis.retentionCurve;
      }
      if (diagnosis.lockedSkeleton30?.length && (!resp.result.blueprintMatrix?.lockedSkeleton30?.length)) {
        resp.result.blueprintMatrix = {
          lockedSkeleton30: diagnosis.lockedSkeleton30,
          mutatedFlesh70: diagnosis.mutatedFlesh70 || []
        };
      }
    }
    return resp;
  }

  /**
   * AI 毒舌语义复诊（纯文本 ≤450 tokens）
   */
  async function runAiRoastAudit({ systemPrompt, userPrompt, signal, timeoutMs = 42000 }) {
    const rawResp = await requestRawStream({
      systemPrompt,
      userContent: userPrompt,
      signal,
      timeoutMs,
      temperature: 0.35,
      maxTokens: 780
    });
    const parsed = extractJsonBlock(rawResp.text) || repairTruncatedJson(rawResp.text);
    if (!parsed) throw new Error('AI 毒舌复诊未能解析出有效 JSON');
    return normalizeAiRoast(parsed);
  }

  /**
   * 真 AI 4 平台差异化改写（抖音 / 小红书 / 视频号 / B站）
   */
  async function runAiPlatformRewrite({ systemPrompt, userPrompt, signal, timeoutMs = 52000 }) {
    const rawResp = await requestRawStream({
      systemPrompt,
      userContent: userPrompt,
      signal,
      timeoutMs,
      temperature: 0.42,
      maxTokens: 1600
    });
    const parsed = extractJsonBlock(rawResp.text) || repairTruncatedJson(rawResp.text);
    if (!parsed) throw new Error('AI 四平台改写未能解析出有效 JSON');
    return normalizePlatformRewrite(parsed);
  }

  /**
   * Ask Director 导演侧边追问（支持 Diff 补丁返回）
   */
  async function runAskDirector({ systemPrompt, userPrompt, onDelta, signal, timeoutMs = 48000 }) {
    const rawResp = await requestRawStream({
      systemPrompt,
      userContent: userPrompt,
      onDelta,
      signal,
      timeoutMs,
      temperature: 0.35,
      maxTokens: 1100
    });
    const parsed = extractJsonBlock(rawResp.text) || repairTruncatedJson(rawResp.text);
    if (parsed && (parsed.answer || parsed.diffPatch)) {
      return normalizeAskDirector(parsed, rawResp.text);
    }
    return normalizeAskDirector(null, rawResp.text);
  }

  /**
   * 多爆款横向对比矩阵 AI 提炼赛道稳赢母版
   */
  async function runCompareMatrix({ systemPrompt, userPrompt, onDelta, signal, timeoutMs = 58000 }) {
    const rawResp = await requestRawStream({
      systemPrompt,
      userContent: userPrompt,
      onDelta,
      signal,
      timeoutMs,
      temperature: 0.32,
      maxTokens: 1500
    });
    const parsed = extractJsonBlock(rawResp.text) || repairTruncatedJson(rawResp.text);
    if (!parsed) throw new Error('多爆款矩阵提炼未能解析出有效 JSON');
    return normalizeCompareMatrix(parsed);
  }

  // ==================== 旧接口 100% 向后兼容（极速单发与单镜精修自动享动势拼条升级） ====================
  async function analyzeWithVisionAPI({
    mode,
    systemPrompt,
    userPrompt,
    frames,
    subMatrixDataUrl,
    l0Facts,
    videoBase64,
    videoBytes,
    videoMimeType = 'video/mp4',
    onDelta,
    onStage,
    onPartialResult,
    signal
  }) {
    const cfg = getConfig();
    if (canUseGeminiNativeVideo(cfg, videoBase64, videoBytes)) {
      try {
        const nativeResp = await requestGeminiNativeStream({
          cfg,
          systemPrompt,
          userPrompt,
          videoBase64,
          videoMimeType,
          onDelta,
          onStage,
          detectStage: detectStreamStage,
          onPartial:
            typeof onPartialResult === 'function'
              ? (accText) => {
                  const partialObj = repairTruncatedJson(accText);
                  if (partialObj && (partialObj.shots?.length || partialObj.scriptGuide?.lines?.length)) {
                    const norm = mode === 'live' ? normalizeLiveResult(partialObj) : normalizeAIResult(partialObj);
                    onPartialResult(norm);
                  }
                }
              : null,
          signal
        });
        return {
          text: nativeResp.text,
          result: parseAndNormalizeResult(nativeResp.text, mode),
          partial: nativeResp.partial,
          usedNativeVideo: true,
          errorMessage: nativeResp.errorMessage
        };
      } catch (err) {
        if (signal?.aborted) throw err;
        console.warn('[ViralFrame] 极速单发 Gemini 原生直传失败，自动回退动势拼条：', err?.message || err);
      }
    }

    const userContent = buildVisionUserContent({ userPrompt, frames, subMatrixDataUrl, l0Facts, cfg });
    return requestChatCompletionStream({
      systemPrompt,
      userContent,
      mode,
      onDelta,
      onStage,
      onPartialResult,
      signal
    });
  }

  async function refineSingleShotWithAPI({ systemPrompt, userPrompt, frame, signal }) {
    const cfg = getConfig();
    const userContent = [{ type: 'text', text: userPrompt }];
    const imgUrl = isOllamaConfig(cfg) ? frame?.dataUrl : frame?.stripDataUrl || frame?.dataUrl;
    if (imgUrl) {
      userContent.push({ type: 'image_url', image_url: { url: imgUrl, detail: 'high' } });
    }
    const res = await requestChatCompletionStream({
      systemPrompt,
      userContent,
      mode: 'ai',
      signal,
      timeoutMs: 45000
    });
    const parsed = extractJsonBlock(res.text);
    if (!parsed) throw new Error('单镜局部重拆未能解析出有效 JSON');
    return sanitizeShotLangFields(parsed.shot || parsed);
  }

  async function remixWithAPI({ mode, systemPrompt, userPrompt, onDelta, signal }) {
    return requestChatCompletionStream({
      systemPrompt,
      userContent: userPrompt,
      mode,
      onDelta,
      signal
    });
  }

  const api = {
    PROVIDER_PRESETS,
    GEMINI_NATIVE_MAX_BYTES,
    getConfig,
    saveConfig,
    isOllamaConfig,
    testConnection,
    shouldUseHelperProxy,
    canUseGeminiNativeVideo,
    buildGeminiNativeStreamUrl,
    buildVisionUserContent,
    // 5.0 新增 6 大推理管线方法
    runPass1DiagnosisStream,
    runPass2CompileStream,
    runAiRoastAudit,
    runAiPlatformRewrite,
    runAskDirector,
    runCompareMatrix,
    // 5.0 标准化器 + 5.1 程序化溯源校验
    normalizeDeepDiagnosis,
    auditDiagnosisGrounding,
    EMPTY_FLUFF_BLACKLIST,
    normalizeAiRoast,
    normalizeAskDirector,
    normalizePlatformRewrite,
    normalizeCompareMatrix,
    // 兼容旧接口
    analyzeWithVisionAPI,
    refineSingleShotWithAPI,
    remixWithAPI,
    parseAndNormalizeResult,
    parseVfMdV1,
    parseVfMd: parseVfMdV1,
    repairTruncatedJson,
    extractJsonBlock,
    normalizeAIResult,
    normalizeLiveResult
  };

  window.VF.llm = api;
  window.ViralFrameLLM = api;
})();

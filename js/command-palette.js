/**
 * ViralFrame 5.1 · 全局搜索与快速直达 (Search-First Studio Spotlight)
 * - Search-First 设计：顶栏舒展搜索栏瞬开 -> 大号聚焦搜索头 + 动态热搜建议芯片
 * - 工作台态直搜「当前视频分镜与台词」：动态聚合 L0 切镜、画面/口播原话、诊断证据、留存归因与时间轴逐字稿
 * - 实时输入关键词自动将「当前视频分镜与台词」置顶第一优先分组，带安全 <mark> 高亮与「定位 ↵」直跳 jump-shot:<idx>
 * - 工作台热搜栏自动切换为本片高辨识度词（如「镜 01」+ 动态核心词）+ 高频工具词
 * - 全键盘支持：Tab 切分类 · ↑↓ 选择 · Enter 打开/定位 · Esc 关闭（兼容中文 IME 输入法）
 */
(function () {
  window.VF = window.VF || {};

  const HOME_CHANNELS = ['recommend', 'assets', 'workflow', 'dialects', 'system'];
  const STUDIO_CHANNELS = ['recommend', 'shots', 'assets', 'workflow', 'dialects', 'system'];
  const HOME_HOT_QUERIES = ['存档', '诊断书', '双轴', '即梦', '茶寮', '提词器', '助手'];
  const STUDIO_FALLBACK_HOT_QUERIES = ['存档', '诊断书', '双轴', '问导演', '提词器', '导出', '助手'];
  const STUDIO_TAIL_HOT_QUERIES = ['存档', '诊断书', '双轴', '提词器', '助手'];

  const HOME_PLACEHOLDER = '搜索我的拆解存档、诊断工具、AI 平台方言或示范案例...';
  const STUDIO_PLACEHOLDER = '搜索本片分镜、原片台词、存档或工具...';

  const ROLE_TAG_LABELS = {
    hook: '开场钩子',
    body: '中段推进',
    cta: '收尾互动'
  };

  // 动态提取本片热搜词时的泛词过滤表，确保挑出高辨识度完整实体/动作词
  const HOT_STOPWORDS = new Set([
    '镜头', '画面', '视频', '片段', '开场', '结尾', '收尾', '中段', '高潮', '转场', '钩子',
    '强钩子', '对比', '视觉', '动作', '情绪', '氛围', '质感', '节奏', '留白', '特写', '全景',
    '近景', '中景', '微距', '机位', '固定', '缓慢', '平稳', '自然', '真实', '细腻', '温暖',
    '强烈', '直接', '立刻', '马上', '然后', '因为', '所以', '可以', '就是', '不是', '没有',
    '什么', '怎么', '自己', '一个', '这个', '那个', '这种', '这样', '我们', '你们', '他们',
    '大家', '普通', '新手', '观众', '用户', '粉丝', '评论', '收藏', '点赞', '转发', '关注',
    '完播', '爆款', '原话', '环境音', '拟音', '峰值', '背景', '前景', '主光', '实拍', '手机',
    '拍摄', '剪辑', '字幕', '台词', '口播', '演示', '展示', '介绍', '拆解', '存档', '诊断书',
    '双轴', '提词器', '助手', '工作台', '模型', '风格', '光影', '色调', '构图', '景深', '定格',
    '微缩', '治愈', '电影', '高级', '免费', '细节', '第一', '第二', '第三', '一招', '三招',
    '小时', '分钟', '一秒', '三秒', '五秒', '前面', '后面', '里面', '外面', '上面', '下面',
    '科幻', '大片', '烟火', '冷暖', '反差', '温暖核', '视觉温暖', '立即可见', '低门槛', '二选一',
    '室内', '室外', '户外', '窗外', '远方', '远处', '四周', '中心', '金光', '暖光', '冷光', '散景', '倒影', '水面'
  ]);

  let isOpen = false;
  let isComposing = false;
  let activeChannel = 'recommend';
  let activeIdx = 0;
  let currentQuery = '';
  let flatActions = [];
  let cachedProjects = [];
  let cachedProjectsSig = '';
  let actionRunner = null;
  let lastMouseX = -1;
  let lastMouseY = -1;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function cleanText(str) {
    return String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
  }

  function truncateText(str, maxLen) {
    const s = cleanText(str);
    if (!maxLen || s.length <= maxLen) return s;
    return `${s.slice(0, Math.max(1, maxLen - 1)).trim()}…`;
  }

  function splitQueryTokens(query) {
    const raw = String(query || '').trim();
    if (!raw) return [];
    const seen = new Set();
    const out = [];
    raw.split(/\s+/).forEach((tok) => {
      const t = tok.trim();
      const key = t.toLowerCase();
      if (t && !seen.has(key)) {
        seen.add(key);
        out.push(t);
      }
    });
    return out;
  }

  /**
   * XSS 安全的关键词高亮：
   * 在原始纯文本上定位区间，逐段转义后再包 <mark>，避免破坏 &quot;/&amp;/&lt; 等 HTML 实体，
   * 并安全兼容任意正则特殊字符（如 ( [ * ? + \ ^ $ | ）。
   */
  function highlightMatch(text, query) {
    const raw = String(text == null ? '' : text);
    const q = String(query || '').trim();
    if (!q || !raw) return esc(raw);

    const rawLower = raw.toLowerCase();
    const qLower = q.toLowerCase();
    let needles = [];
    if (rawLower.includes(qLower)) {
      needles = [q];
    } else {
      needles = splitQueryTokens(q).filter((t) => rawLower.includes(t.toLowerCase()));
    }
    if (!needles.length) return esc(raw);

    const pattern = needles
      .slice()
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp)
      .join('|');
    if (!pattern) return esc(raw);

    const re = new RegExp(pattern, 'gi');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (!m[0].length) {
        re.lastIndex++;
        continue;
      }
      if (m.index > last) out += esc(raw.slice(last, m.index));
      out += `<mark>${esc(m[0])}</mark>`;
      last = m.index + m[0].length;
    }
    if (last < raw.length) out += esc(raw.slice(last));
    return out;
  }

  function formatMMSS(sec, useFloor) {
    const num = Number(sec);
    if (!Number.isFinite(num) || num < 0) return '';
    const total = useFloor ? Math.floor(num) : Math.round(num);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function parseTimeRangeSec(label) {
    const s = String(label || '');
    const m = s.match(/(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)\s*s?/i);
    if (!m) return null;
    const startSec = Number(m[1]);
    const endSec = Number(m[2]);
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) return null;
    return { startSec, endSec: Math.max(startSec, endSec) };
  }

  function extractCamLabel(camMotion) {
    if (!camMotion) return '';
    if (typeof camMotion === 'string') return cleanText(camMotion);
    return cleanText(camMotion.label || camMotion.type || '');
  }

  function getTranscriptSegments(audioFacts) {
    if (!audioFacts || typeof audioFacts !== 'object') return [];
    const list =
      (Array.isArray(audioFacts.transcriptSegments) && audioFacts.transcriptSegments.length && audioFacts.transcriptSegments) ||
      (Array.isArray(audioFacts.segments) && audioFacts.segments.length && audioFacts.segments) ||
      (Array.isArray(audioFacts.transcript) && audioFacts.transcript.length && audioFacts.transcript) ||
      [];
    return list
      .map((seg) => {
        if (!seg || typeof seg !== 'object') return null;
        const text = cleanText(seg.text || '');
        if (!text) return null;
        const startSec = Number(seg.s ?? seg.start ?? 0);
        const endSec = Number(seg.e ?? seg.end ?? startSec + 2);
        return {
          startSec: Number.isFinite(startSec) ? Math.max(0, startSec) : 0,
          endSec: Number.isFinite(endSec) ? Math.max(startSec || 0, endSec) : Math.max(0, startSec) + 2,
          text
        };
      })
      .filter(Boolean);
  }

  function buildSnippetWindow(text, query, maxLen) {
    const raw = cleanText(text);
    const limit = maxLen || 68;
    if (raw.length <= limit) return raw;
    const rawLower = raw.toLowerCase();
    const q = String(query || '').trim();
    let hitPos = rawLower.indexOf(q.toLowerCase());
    if (hitPos < 0) {
      const tokens = splitQueryTokens(q);
      for (const tok of tokens) {
        const p = rawLower.indexOf(tok.toLowerCase());
        if (p >= 0) {
          hitPos = p;
          break;
        }
      }
    }
    if (hitPos < 0) return truncateText(raw, limit);
    const half = Math.floor(limit * 0.42);
    let start = Math.max(0, hitPos - half);
    let end = Math.min(raw.length, start + limit);
    if (end - start < limit) start = Math.max(0, end - limit);
    return `${start > 0 ? '…' : ''}${raw.slice(start, end).trim()}${end < raw.length ? '…' : ''}`;
  }

  function textContainsQuery(text, rawQuery) {
    const hay = String(text || '').toLowerCase();
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q || !hay) return false;
    if (hay.includes(q)) return true;
    const tokens = splitQueryTokens(rawQuery);
    return tokens.length > 1 && tokens.some((t) => hay.includes(t.toLowerCase()));
  }

  function pickMatchedSubtitle(item, rawQuery) {
    if (!item) return '';
    if (!rawQuery || textContainsQuery(item.title, rawQuery) || textContainsQuery(item.sub, rawQuery)) {
      return item.sub || '';
    }
    const snippets = Array.isArray(item.snippets) ? item.snippets : [];
    const qLower = String(rawQuery || '').trim().toLowerCase();
    const tokens = splitQueryTokens(rawQuery);
    const matched =
      snippets.find((sn) => String(sn || '').toLowerCase().includes(qLower)) ||
      snippets.find((sn) => {
        const low = String(sn || '').toLowerCase();
        return tokens.some((t) => low.includes(t.toLowerCase()));
      });
    if (!matched) return item.sub || '';

    const hitWin = buildSnippetWindow(matched, rawQuery, 48);
    const parts = [hitWin];
    const spoken = cleanText(item.spokenBrief || '');
    const visual = cleanText(item.visualBrief || '');
    const range = cleanText(item.timeRange || '');

    const hasSpoken = spoken && hitWin.includes(spoken.slice(0, Math.min(8, spoken.length)));
    const hasVisual = visual && hitWin.includes(visual.slice(0, Math.min(8, visual.length)));
    if (spoken && !hasSpoken) {
      parts.push(`「${truncateText(spoken, 26)}」`);
    } else if (visual && !hasVisual) {
      parts.push(truncateText(visual, 26));
    }
    if (range && !String(item.title || '').includes(range) && !hitWin.includes(range)) {
      parts.push(range);
    }
    return parts.join(' · ');
  }

  /**
   * 工作台态动态抽取当前视频的全部镜头、口播脚本、诊断证据与原片逐字稿条目
   * 统一输出 0-based 分镜索引动作 ID：jump-shot:<idx>
   */
  function buildCurrentVideoShotItems(st, inStudio, isAi) {
    if (!inStudio || !st) return { items: [], shotCount: 0 };

    const l0Segs = Array.isArray(st.l0Facts?.shotSegments) ? st.l0Facts.shotSegments : [];
    const frames = Array.isArray(st.frames) ? st.frames : [];
    const aiRes = st.results?.ai || null;
    const liveRes = st.results?.live || null;
    const activeRes = isAi ? (aiRes || liveRes) : (liveRes || aiRes);
    const fallbackRes = isAi ? liveRes : aiRes;

    const aiShots = Array.isArray(aiRes?.shots) ? aiRes.shots : [];
    const liveFilmShots = Array.isArray(liveRes?.filmingGuide?.shots) ? liveRes.filmingGuide.shots : [];
    const scriptLines = Array.isArray(liveRes?.scriptGuide?.lines) ? liveRes.scriptGuide.lines : [];
    const diag = st.deepDiagnosis || activeRes?.deepDiagnosis || fallbackRes?.deepDiagnosis || null;
    const shotEvidence = Array.isArray(diag?.shotEvidence) ? diag.shotEvidence : [];
    const beats =
      (Array.isArray(activeRes?.retentionCurve?.beats) && activeRes.retentionCurve.beats) ||
      (Array.isArray(fallbackRes?.retentionCurve?.beats) && fallbackRes.retentionCurve.beats) ||
      [];
    const transcriptSegs = getTranscriptSegments(st.audioFacts);

    const shotCount = Math.max(
      l0Segs.length,
      frames.length,
      aiShots.length,
      liveFilmShots.length,
      scriptLines.length,
      shotEvidence.length
    );

    // 极端情况：只有逐字稿没有镜头元数据
    if (shotCount === 0 && !transcriptSegs.length) {
      return { items: [], shotCount: 0 };
    }

    const totalShots = shotCount || transcriptSegs.length;
    const usedTranscriptSet = new Set();
    const shotBounds = [];
    const items = [];

    // 先预计算每个镜头的时间区间，供逐字稿精确归属
    for (let i = 0; i < totalShots; i++) {
      const seg = l0Segs[i] || null;
      const aiShot = aiShots[i] || null;
      const liveShot = liveFilmShots[i] || null;
      const line = scriptLines[i] || null;
      const ev = shotEvidence.find((x) => Number(x?.shotIdx) === i + 1) || shotEvidence[i] || null;
      const parsedRange =
        parseTimeRangeSec(ev?.timeRange) ||
        parseTimeRangeSec(aiShot?.duration) ||
        parseTimeRangeSec(liveShot?.duration) ||
        parseTimeRangeSec(seg?.durationLabel) ||
        parseTimeRangeSec(line?.section);
      const startSec = Number.isFinite(seg?.startSec)
        ? seg.startSec
        : parsedRange
          ? parsedRange.startSec
          : Number.isFinite(frames[i]?.timeSec)
            ? frames[i].timeSec
            : null;
      const endSec = Number.isFinite(seg?.endSec)
        ? seg.endSec
        : parsedRange
          ? parsedRange.endSec
          : startSec !== null
            ? startSec + 4
            : null;
      shotBounds.push({ startSec, endSec });
    }

    const findBestShotForTranscript = (tSeg, tIdx) => {
      if (shotCount <= 1) return 0;
      const mid = (tSeg.startSec + tSeg.endSec) / 2;
      let bestIdx = -1;
      let bestOverlap = -1;
      for (let i = 0; i < shotBounds.length; i++) {
        const b = shotBounds[i];
        if (b.startSec === null || b.endSec === null) continue;
        const overlap = Math.min(tSeg.endSec, b.endSec) - Math.max(tSeg.startSec, b.startSec);
        if (overlap > bestOverlap && overlap > 0) {
          bestOverlap = overlap;
          bestIdx = i;
        } else if (bestIdx < 0 && mid >= b.startSec && mid <= b.endSec) {
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) return bestIdx;
      if (transcriptSegs.length === shotCount) return Math.min(shotCount - 1, tIdx);
      return Math.min(shotCount - 1, Math.floor((tIdx / Math.max(1, transcriptSegs.length)) * shotCount));
    };

    // 将逐字稿按镜头分桶
    const transcriptBuckets = Array.from({ length: totalShots }, () => []);
    transcriptSegs.forEach((tSeg, tIdx) => {
      const targetShot = shotCount > 0 ? findBestShotForTranscript(tSeg, tIdx) : tIdx;
      const safeIdx = Math.max(0, Math.min(totalShots - 1, targetShot));
      transcriptBuckets[safeIdx].push({ ...tSeg, origIdx: tIdx });
    });

    for (let i = 0; i < totalShots; i++) {
      const pad2 = String(i + 1).padStart(2, '0');
      const seg = l0Segs[i] || null;
      const frame = frames[i] || null;
      const aiShot = aiShots[i] || null;
      const liveShot = liveFilmShots[i] || null;
      const line = scriptLines[i] || null;
      const ev = shotEvidence.find((x) => Number(x?.shotIdx) === i + 1) || shotEvidence[i] || null;
      const beat = beats.find((x) => Number(x?.shotIdx) === i + 1) || beats[i] || null;
      const bucketTs = transcriptBuckets[i] || [];
      bucketTs.forEach((t) => usedTranscriptSet.add(t.origIdx));

      const camLabel = extractCamLabel(ev?.camMotion || seg?.camMotion || frame?.camMotion);
      const timeRange = cleanText(ev?.timeRange || aiShot?.duration || liveShot?.duration || seg?.durationLabel || '');
      const timePoint = cleanText(
        frame?.timeLabel ||
          (bucketTs[0] ? formatMMSS(bucketTs[0].startSec, false) : '') ||
          (shotBounds[i]?.startSec !== null ? formatMMSS(shotBounds[i].startSec, false) : '')
      );

      // 清洗阶段名，去掉开头重复的时间段
      const rawStage = isAi
        ? cleanText(aiShot?.role || beat?.tag || camLabel || ROLE_TAG_LABELS[line?.roleTag] || '')
        : cleanText(
            String(line?.section || '').replace(/^\d+(?:\.\d+)?\s*[-–~]\s*\d+(?:\.\d+)?\s*s\s*/i, '') ||
              beat?.tag ||
              ROLE_TAG_LABELS[line?.roleTag] ||
              aiShot?.role ||
              camLabel ||
              ''
          );
      const stageShort = truncateText(rawStage, 18);

      const spokenRaw = cleanText(line?.spokenText || '');
      const spokenClean = spokenRaw.replace(/[【】]/g, '');
      const transcriptText = bucketTs.map((t) => t.text).join(' ');
      const visualText = cleanText(
        (isAi ? aiShot?.subjectAction : liveShot?.visual) ||
          ev?.quoteOrVisual ||
          aiShot?.subjectAction ||
          liveShot?.visual ||
          ''
      );

      // 构造清爽、一眼可扫的标题和默认副标题
      const titleParts = [`镜 ${pad2}`];
      if (timePoint) titleParts.push(timePoint);
      if (stageShort) titleParts.push(stageShort);
      else if (timeRange) titleParts.push(timeRange);
      const title = titleParts.join(' · ');

      let primaryDesc = '';
      if (!isAi && spokenClean) {
        primaryDesc = `「${truncateText(spokenClean, 46)}」`;
      } else if (isAi && visualText) {
        primaryDesc = truncateText(visualText, 50);
      } else if (transcriptText) {
        primaryDesc = `「${truncateText(transcriptText, 48)}」`;
      } else if (visualText) {
        primaryDesc = truncateText(visualText, 50);
      } else if (camLabel || seg?.dofLabel) {
        primaryDesc = truncateText([camLabel, seg?.dofLabel].filter(Boolean).join(' · '), 50);
      } else {
        primaryDesc = `镜头 ${pad2} 分镜定位`;
      }

      const subTail = [];
      if (timeRange && !title.includes(timeRange)) subTail.push(timeRange);
      if (camLabel && !primaryDesc.includes(camLabel) && !title.includes(camLabel)) {
        subTail.push(truncateText(camLabel, 16));
      } else if (isAi && transcriptText && !primaryDesc.includes(transcriptText.slice(0, 8))) {
        subTail.push(truncateText(transcriptText, 24));
      } else if (!isAi && liveShot?.visual && !primaryDesc.includes(liveShot.visual.slice(0, 6))) {
        subTail.push(truncateText(liveShot.visual, 22));
      }
      const sub = subTail.length ? `${primaryDesc} · ${subTail.join(' · ')}` : primaryDesc;

      // 汇总全部可检索语境片段（用于未出现在默认摘要里的词反查高亮）
      const snippets = [];
      const pushSnippet = (val) => {
        const c = cleanText(val);
        if (c && !snippets.includes(c)) snippets.push(c);
      };
      if (spokenClean) pushSnippet(`原话：${spokenClean}`);
      bucketTs.forEach((t) => {
        const tsLabel = formatMMSS(t.startSec, false);
        pushSnippet(tsLabel ? `[${tsLabel}] ${t.text}` : t.text);
      });
      pushSnippet(liveShot?.visual);
      pushSnippet(liveShot?.captionOrVoice);
      pushSnippet(liveShot?.technique);
      pushSnippet(line?.actionCue);
      pushSnippet(line?.section);
      pushSnippet(aiShot?.subjectAction);
      pushSnippet(aiShot?.cameraAndLighting);
      pushSnippet(ev?.quoteOrVisual);
      pushSnippet(ev?.humanTrigger);
      pushSnippet(ev?.antiScrollWhy);
      pushSnippet(ev?.ifCutImpact);
      pushSnippet(beat?.tag ? `${beat.tag}：${beat.whyStay || ''}` : beat?.whyStay);
      if (i === 0 && diag?.hook3s) {
        pushSnippet(diag.hook3s.visual);
        pushSnippet(diag.hook3s.audio);
        pushSnippet(diag.hook3s.contrast);
        pushSnippet(diag.hook3s.whyWorks);
      }
      if (i === 0 && activeRes?.meta?.whyItWorks) {
        pushSnippet(activeRes.meta.whyItWorks);
      }
      pushSnippet(aiShot?.imagePromptZh);
      pushSnippet(aiShot?.motionPromptZh);
      pushSnippet(aiShot?.slots?.subject);
      pushSnippet(aiShot?.slots?.scene);
      pushSnippet(aiShot?.slots?.lightColor);
      pushSnippet(aiShot?.slots?.motion);
      pushSnippet(liveShot?.aiBrollHint);
      pushSnippet(camLabel);
      pushSnippet(seg?.dofLabel);

      // 多形态时间与镜号索引词
      const timeTokens = new Set();
      if (timePoint) {
        timeTokens.add(timePoint);
        if (timePoint.startsWith('0')) timeTokens.add(timePoint.slice(1));
      }
      if (timeRange) timeTokens.add(timeRange);
      if (seg?.durationLabel) timeTokens.add(seg.durationLabel);
      if (shotBounds[i]?.startSec !== null) {
        timeTokens.add(formatMMSS(shotBounds[i].startSec, false));
        timeTokens.add(formatMMSS(shotBounds[i].startSec, true));
        timeTokens.add(`${Number(shotBounds[i].startSec).toFixed(1)}s`);
      }
      bucketTs.forEach((t) => {
        timeTokens.add(formatMMSS(t.startSec, false));
        timeTokens.add(formatMMSS(t.startSec, true));
        timeTokens.add(`${t.startSec.toFixed(1)}s`);
      });

      const shotAliases = [
        `镜 ${pad2}`,
        `镜${pad2}`,
        `镜 ${i + 1}`,
        `镜${i + 1}`,
        `镜头 ${pad2}`,
        `镜头${pad2}`,
        `镜头 ${i + 1}`,
        `镜头${i + 1}`,
        `shot ${i + 1}`,
        `shot${i + 1}`,
        `#${i + 1}`,
        aiShot?.shotNo || '',
        liveShot?.shotNo || ''
      ]
        .filter(Boolean)
        .join(' ');

      const kw = [
        shotAliases,
        Array.from(timeTokens).join(' '),
        rawStage,
        ROLE_TAG_LABELS[line?.roleTag] || '',
        line?.roleTag || '',
        spokenRaw,
        seg?.hexTop || '',
        ...snippets
      ]
        .filter(Boolean)
        .join(' ');

      const isCurrentShot = Number(st.activeShotIdx) === i;
      items.push({
        id: `jump-shot:${i}`,
        shotIndex: i,
        group: '当前视频分镜与台词',
        title,
        sub,
        timeRange,
        spokenBrief: spokenClean || transcriptText,
        visualBrief: visualText || camLabel,
        snippets,
        tone: !isAi || spokenClean ? 'amber' : 'purple',
        icon: !isAi || spokenClean ? 'subtitles' : 'film',
        badge: '定位 ↵',
        badgeOn: true,
        isCurrentShot,
        kw
      });

      // 若同一镜头内包含多句逐字稿（如长镜头内 2+ 句对白），为每句补充独立台词直达条目，方便精确命中单句
      if (bucketTs.length >= 2) {
        bucketTs.forEach((t) => {
          const tsPoint = formatMMSS(t.startSec, false);
          const tsRange = `${t.startSec.toFixed(1)}-${t.endSec.toFixed(1)}s`;
          items.push({
            id: `jump-shot:${i}`,
            shotIndex: i,
            isTranscriptExtra: true,
            group: '当前视频分镜与台词',
            title: `镜 ${pad2} 原片台词 · ${tsPoint || tsRange}`,
            sub: `「${truncateText(t.text, 62)}」 · ${tsRange}`,
            snippets: [t.text],
            tone: 'sky',
            icon: 'subtitles',
            badge: '定位 ↵',
            badgeOn: true,
            isCurrentShot,
            kw: `${shotAliases} 台词 原话 逐字稿 ${tsPoint} ${formatMMSS(t.startSec, true)} ${tsRange} ${t.text}`
          });
        });
      }
    }

    // 兜底：若有未被归桶的孤立逐字稿，补挂至最接近的 0-based 镜头
    transcriptSegs.forEach((tSeg, tIdx) => {
      if (usedTranscriptSet.has(tIdx)) return;
      const mappedIdx = shotCount > 0 ? findBestShotForTranscript(tSeg, tIdx) : 0;
      const pad2 = String(mappedIdx + 1).padStart(2, '0');
      const tsPoint = formatMMSS(tSeg.startSec, false);
      const tsRange = `${tSeg.startSec.toFixed(1)}-${tSeg.endSec.toFixed(1)}s`;
      items.push({
        id: `jump-shot:${mappedIdx}`,
        shotIndex: mappedIdx,
        isTranscriptExtra: true,
        group: '当前视频分镜与台词',
        title: `镜 ${pad2} 原片台词 · ${tsPoint || tsRange}`,
        sub: `「${truncateText(tSeg.text, 62)}」 · ${tsRange}`,
        snippets: [tSeg.text],
        tone: 'sky',
        icon: 'subtitles',
        badge: '定位 ↵',
        badgeOn: true,
        kw: `镜 ${pad2} 镜${pad2} 台词 原话 逐字稿 ${tsPoint} ${tsRange} ${tSeg.text}`
      });
    });

    return { items, shotCount: totalShots };
  }

  /**
   * 工作台动态热搜提取：
   * 从当前拆解项目的分镜、口播、节奏标签、音效/主体槽位中抽取 1~2 个高辨识度词，
   * 保证每个动态词 100% 能命中当前视频分镜与台词条目，零空搜。
   */
  function extractDynamicShotHotWords(st, shotItems) {
    if (!shotItems || !shotItems.length) return [];

    const mainItems = shotItems.filter((it) => !it.isTranscriptExtra);
    const hayList = shotItems.map((it) => `${it.title} ${it.sub} ${it.kw || ''}`.toLowerCase());
    const hitsShot = (word) => {
      const low = word.toLowerCase();
      return hayList.some((h) => h.includes(low));
    };

    const selected = [];
    const tryAdd = (rawWord) => {
      if (selected.length >= 2) return;
      const w = cleanText(rawWord).replace(/[\s<>'"&/\\()\[\]{}【】《》「」：:，,。！!？?·\-+]/g, '');
      if (!w || w.length < 2 || w.length > 4) return;
      if (/^\d+$/.test(w)) return;
      if (HOT_STOPWORDS.has(w)) return;
      if (STUDIO_TAIL_HOT_QUERIES.includes(w) || w === '镜01') return;
      if (selected.some((s) => s === w || s.includes(w) || w.includes(s))) return;
      if (!hitsShot(w)) return;
      selected.push(w);
    };

    const activeRes = st.results?.[st.activeMode] || st.results?.live || st.results?.ai || null;
    const aiRes = st.results?.ai || null;
    const liveRes = st.results?.live || null;

    // 1. 优先从留存曲线 beats.tag 剥离泛化前后缀抽取（如「擦镜头强钩子」->「擦镜头」、「咔哒声实操高潮」->「咔哒声」）
    const beats = Array.isArray(activeRes?.retentionCurve?.beats) ? activeRes.retentionCurve.beats : [];
    beats.forEach((b) => {
      const tag = cleanText(b?.tag || '');
      if (!tag) return;
      const stripped = tag
        .replace(/(强钩子|钩子|高潮|定格|对比|转场|循环|提神|共鸣|互动|解压|实操|开屏|视觉|反差|破冰|痛点|收尾|核|大片|低门槛|二选一|立即可见|冷暖|穿越|烟火|全景|留白|凌乱|开灯|治愈)+$/g, '')
        .replace(/^(前3秒|3秒|首镜|高潮|中段|尾镜|强|超|视觉|冷暖|低门槛|二选一|立即可见|全景|留白|科幻|大片)+/g, '');
      if (stripped.length >= 2 && stripped.length <= 4) tryAdd(stripped);
    });

    // 2. 从口播【重音词】按自然连接词拆分完整词（绝不硬截断半截词）
    (liveRes?.scriptGuide?.lines || []).forEach((l) => {
      const mList = String(l?.spokenText || '').match(/【([^】]{2,12})】/g) || [];
      mList.forEach((m) => {
        const inner = m.slice(1, -1).trim();
        if (inner.length >= 2 && inner.length <= 4) {
          tryAdd(inner);
        } else {
          // 仅按语义连接词拆出完整词，如「黑眼圈和法令纹」->「黑眼圈」「法令纹」
          inner.split(/[和与及或、]|还是/).forEach((part) => {
            const p = part.trim();
            if (p.length >= 2 && p.length <= 4) tryAdd(p);
          });
        }
      });
    });

    // 3. 从音效关键词 / AI 主体槽位提取完整高辨识度实体，按跨镜命中频次排序（如「炭火」「机械臂」「咖啡」「紫砂壶」）
    const sfxList = Array.isArray(aiRes?.aiEditingGuide?.sfxKeywords) ? aiRes.aiEditingGuide.sfxKeywords : [];
    const slotTexts = [];
    (aiRes?.shots || []).forEach((s) => {
      if (s?.slots?.subject) slotTexts.push(s.slots.subject);
    });

    const entityCands = new Set();
    const collectEntities = (str, isSfx) => {
      const segs = String(str || '').split(/[^\u4e00-\u9fa5]+/).filter(Boolean);
      segs.forEach((seg) => {
        const parts = seg
          .split(/[与和及的在用拿把将对向从给让被里外上下前后中轻微微小小大老新热冷暖撞衬托勾勒]|轻微|白噪音|轻柔|平稳|极其|缓缓|慢慢|丝滑|通透|清亮|清脆|细腻|湿润|极简|拉丝|黑钛|意式|温水|慢倒|玻璃|落地/)
          .filter(Boolean);
        parts.forEach((p) => {
          const clean = p.replace(/(声|光|雾|气|噼啪|滋滋|闷响|馆|桌|室|店|风|夜|雨|杯|壶|炉)$/, (m) => (p.length - m.length >= 2 ? '' : m));
          if (clean.length >= 2 && clean.length <= 4) entityCands.add(clean);
          if (p.length >= 2 && p.length <= 4) entityCands.add(p);
        });
        if (isSfx && seg.length >= 4) {
          // 音效词常见「主实体 + 拟声词」结构，如「炭火轻微噼啪声」「城市暴雨声」
          const lead2 = seg.slice(0, 2);
          if (lead2.length === 2) entityCands.add(lead2);
        }
        if (seg.length >= 2 && seg.length <= 4) entityCands.add(seg);
      });
    };
    sfxList.forEach((s) => collectEntities(s, true));
    slotTexts.forEach((s) => collectEntities(s, false));

    // 统计跨镜与全片重复度：优先选在多个字段/镜头里反复出现的核心实体（如「炭火」「机械臂」「咖啡」）
    const allSnippetTexts = [];
    mainItems.forEach((it) => {
      allSnippetTexts.push(it.title, it.sub, ...(it.snippets || []));
    });
    const scoreMap = new Map();
    entityCands.forEach((cand) => {
      if (!cand || cand.length < 2 || cand.length > 4 || HOT_STOPWORDS.has(cand)) return;
      if (!hitsShot(cand)) return;
      const low = cand.toLowerCase();
      let shotHits = 0;
      hayList.forEach((h) => {
        if (h.includes(low)) shotHits++;
      });
      let snippetHits = 0;
      allSnippetTexts.forEach((t) => {
        if (String(t || '').toLowerCase().includes(low)) snippetHits++;
      });
      scoreMap.set(cand, shotHits * 15 + snippetHits * 4 + (cand.length === 3 ? 3 : cand.length === 2 ? 2 : 0));
    });
    Array.from(scoreMap.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([w]) => tryAdd(w));

    // 4. 通用兜底：从主分镜文本中扫描高频 2~3 字中文实体词（适配任意真实上传视频）
    if (selected.length < 2) {
      const biFreq = new Map();
      mainItems.forEach((it) => {
        const chunks = `${it.sub} ${(it.snippets || []).slice(0, 4).join(' ')}`.match(/[\u4e00-\u9fa5]{2,8}/g) || [];
        const seenInShot = new Set();
        chunks.forEach((ch) => {
          for (let k = 0; k <= ch.length - 2; k++) {
            const bi = ch.slice(k, k + 2);
            if (HOT_STOPWORDS.has(bi) || seenInShot.has(bi)) continue;
            if (/[的了是在有和与就都而及着把被让给对向从这那不没很太更最也又还只才要能会去来到过说看做拍用]/.test(bi)) continue;
            seenInShot.add(bi);
            biFreq.set(bi, (biFreq.get(bi) || 0) + 1);
          }
        });
      });
      Array.from(biFreq.entries())
        .filter(([, cnt]) => cnt >= 2)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .forEach(([w]) => tryAdd(w));
    }

    return selected;
  }

  function getHotQueries(ctx) {
    if (!ctx.inStudio) return HOME_HOT_QUERIES;
    if (!ctx.shotItems.length) return STUDIO_FALLBACK_HOT_QUERIES;
    const dyn = extractDynamicShotHotWords(ctx.st, ctx.shotItems);
    const list = ['镜 01', ...dyn, ...STUDIO_TAIL_HOT_QUERIES];
    const dedup = [];
    list.forEach((w) => {
      if (w && !dedup.includes(w)) dedup.push(w);
    });
    return dedup;
  }

  function getChannelOrder(ctx) {
    return ctx.inStudio && ctx.shotItems.length ? STUDIO_CHANNELS : HOME_CHANNELS;
  }

  function getContext() {
    const st = window.VF.store?.state || {};
    const llm = window.VF.llm;
    const inStudio = Boolean(st.phase && st.phase !== 'IDLE' && st.phase !== 'L0_SCANNING');
    const bgOn = window.ViralFrameCanvas ? window.ViralFrameCanvas.isInteractive() : true;
    const isDark = st.theme === 'dark';
    const isAi = st.activeMode !== 'live';
    const cfg = typeof llm?.getConfig === 'function' ? llm.getConfig() : {};
    const presets = llm?.PROVIDER_PRESETS || {};
    const provLabel = presets[cfg.provider]?.label || cfg.provider || '自定义接口';
    const hasKey = Boolean(cfg.apiKey || (typeof llm?.isOllamaConfig === 'function' && llm.isOllamaConfig(cfg)));
    const dna = st.creatorDna || {};
    const dnaFields = [
      { k: '赛道', v: dna.niche },
      { k: '口吻', v: dna.tone },
      { k: '痛点', v: dna.audiencePain },
      { k: '筹码', v: dna.unfairAdvantage }
    ].filter((x) => x.v && String(x.v).trim());
    const archiveCount = cachedProjects.length || Number(document.getElementById('archive-count-badge')?.textContent || 0);
    const { items: shotItems, shotCount } = buildCurrentVideoShotItems(st, inStudio, isAi);
    const hotQueries = getHotQueries({ st, inStudio, shotItems });
    return {
      st,
      inStudio,
      bgOn,
      isDark,
      isAi,
      cfg,
      provLabel,
      hasKey,
      dnaFields,
      archiveCount,
      shotItems,
      shotCount,
      hotQueries
    };
  }

  function buildSearchCatalog(ctx) {
    const { inStudio, bgOn, isDark, isAi, hasKey, provLabel, shotItems } = ctx;
    return [
      // 第一优先分组：当前视频分镜与台词（工作台态动态抽取）
      ...shotItems,

      // 分组 2：我的拆解存档与资产
      ...cachedProjects.slice(0, 8).map((p) => {
        const safeTitle = truncateText(p.title || '未命名拆解', 44);
        return {
          id: `load-project:${p.id}`,
          group: '我的拆解存档',
          title: `${p.starred ? '★ ' : ''}${safeTitle}`,
          sub: `${p.activeMode === 'live' ? '真人实拍' : 'AI 复刻'} · ${p.time || '本地存档'} · 回车直接恢复`,
          tone: p.activeMode === 'live' ? 'amber' : 'purple',
          icon: p.activeMode === 'live' ? 'camera' : 'film',
          badge: '打开 ↵',
          kw: `存档 历史 项目 ${p.title || ''} ${p.activeMode || ''}`
        };
      }),
      { id: 'open-archive', group: '我的拆解存档', title: '打开完整存档库与弹药夹', sub: '管理全部历史拆解、标星项目与收藏金句', tone: 'purple', icon: 'archive', kw: 'archive 存档 历史 弹药夹 备份' },
      { id: 'open-compare', group: '我的拆解存档', title: '多片横向对比矩阵', sub: '勾选 2~4 条存档提炼可复用爆款母版', tone: 'sky', icon: 'sliders', kw: 'compare 对比 矩阵 母版 存档' },
      { id: 'open-creator-dna', group: '我的拆解存档', title: '编辑我的账号视角 DNA', sub: '赛道、受众痛点、口吻与稀缺筹码 4 项档案', tone: 'green', icon: 'sliders', kw: 'dna 账号 视角 档案 赛道' },

      // 分组 3：创作与诊断功能
      { id: 'mode-ai', group: '创作与诊断功能', title: 'AI 视频复刻台', sub: '双轨画面/运镜词、平台方言与分镜墙', tone: 'purple', icon: 'spark', kbd: 'Alt+1', badge: isAi ? '当前' : '', badgeOn: isAi, kw: 'ai 提示词 分镜墙 复刻 工作台' },
      { id: 'mode-live', group: '创作与诊断功能', title: '真人手机实拍台', sub: '3 格套壳脚本、9:16 封面与双模提词器', tone: 'amber', icon: 'camera', kbd: 'Alt+2', badge: !isAi ? '当前' : '', badgeOn: !isAi, kw: 'live 真人 口播 脚本 提词 工作台' },
      ...(inStudio
        ? [
            { id: 'open-diagnosis', group: '创作与诊断功能', title: '6 模块深度诊断书', sub: '不可抄红利、前 3 秒三轨与逐镜反事实', tone: 'purple', icon: 'film', kw: 'diagnosis 诊断书 红利 反事实' },
            { id: 'open-audit', group: '创作与诊断功能', title: '流量×转化双轴评估', sub: '4 盏物理体检灯与 4 平台冲突四象限', tone: 'amber', icon: 'shield', kbd: 'D', kw: 'score 双轴 四象限 体检 预检 评估' },
            { id: 'open-director', group: '创作与诊断功能', title: 'Ask Director 问导演', sub: '侧边追问与脚本 Diff 一键回写', tone: 'sky', icon: 'spark', kbd: 'A', kw: 'director ask 问导演 追问 diff' },
            { id: 'run-ai-roast', group: '创作与诊断功能', title: 'AI 毒舌语义复诊', sub: '按受众防备度逐句挑刺防秒划', tone: 'rose', icon: 'doctor', kw: 'roast 毒舌 复诊 挑刺' },
            { id: 'open-publish', group: '创作与诊断功能', title: '4 平台原生分发改写', sub: '抖音 / 小红书 / 视频号 / B 站标题首评', tone: 'green', icon: 'send', kbd: 'P', kw: 'publish 抖音 小红书 视频号 b站 分发' },
            { id: 'open-export', group: '创作与诊断功能', title: '交付件导出中心', sub: '长图 PNG / 离线提词 HTML / SRT / 简报', tone: 'sky', icon: 'download', kbd: 'E', kw: 'export 导出 长图 png srt html' },
            { id: 'ai-toggle-board', group: '创作与诊断功能', title: '分镜墙 / 单镜精修', sub: '切换 AI 分镜墙网格或单镜精调', tone: 'purple', icon: 'film', kbd: 'G', kw: 'storyboard 分镜墙 总览' },
            { id: 'ai-theme-swap', group: '创作与诊断功能', title: '四要素全局换主题', sub: '零成本套壳替换主角、场景与光色', tone: 'amber', icon: 'swap', kw: 'swap 换主题 套壳' },
            { id: 'ai-doctor', group: '创作与诊断功能', title: '抽卡翻车急救箱', sub: '8 症急救（塑料味 / 手崩 / 画面融化）', tone: 'rose', icon: 'doctor', kw: 'doctor 急救 塑料味 手崩' },
            { id: 'open-tp', group: '创作与诊断功能', title: '全屏双模提词器', sub: '逐镜拍摄或全篇滚屏手机提词', tone: 'amber', icon: 'teleprompter', kbd: 'T', kw: 'teleprompter 提词器 滚屏' },
            { id: 'open-cover', group: '创作与诊断功能', title: '9:16 爆款封面工坊', sub: '4 风格模板与安全区拖拽构图', tone: 'amber', icon: 'image', kw: 'cover 封面 9:16 安全区' },
            { id: 'go-home', group: '创作与诊断功能', title: '返回首屏投喂新视频', sub: '回到投喂舱拆解下一条素材', tone: 'rose', icon: 'plus', kw: 'home 首屏 新建 返回' }
          ]
        : [
            { id: 'open-diagnosis', group: '创作与诊断功能', title: '查看 6 模块诊断书（先选案例体验）', sub: '载入国风茶寮或口播案例即可体验完整诊断书', tone: 'purple', icon: 'film', aliasId: 'demo-tea', kw: 'diagnosis 诊断书 双轴 红利' },
            { id: 'open-tp', group: '创作与诊断功能', title: '体验全屏双模提词器（载入口播案例）', sub: '立即进真人实拍台试用手机提词器与封面', tone: 'amber', icon: 'teleprompter', aliasId: 'demo-koubo', kw: 'teleprompter 提词器 封面 口播' }
          ]),

      // 分组 4：方言与爆款案例
      { id: 'plat-jimeng', group: '方言与爆款案例', title: '即梦 AI 方言编译', sub: '中文首帧静帧词 + 动态运镜专属语序', tone: 'purple', icon: 'sliders', kw: 'jimeng 即梦 方言 ai' },
      { id: 'plat-kling', group: '方言与爆款案例', title: '可灵 AI 方言编译', sub: '含原生负向排除框与物理镜头控感', tone: 'sky', icon: 'sliders', kw: 'kling 可灵 方言 ai' },
      { id: 'plat-mj', group: '方言与爆款案例', title: 'Midjourney 静帧词', sub: '--no / --ar 参数自动规范置尾', tone: 'amber', icon: 'sliders', kw: 'mj midjourney 静帧 方言' },
      { id: 'plat-runway', group: '方言与爆款案例', title: 'Runway / Sora 英文词', sub: '电影级英文摄影语言与运镜编排', tone: 'green', icon: 'sliders', kw: 'runway sora veo 英文 方言' },
      { id: 'demo-tea', group: '方言与爆款案例', title: '案例：治愈微缩国风茶寮', sub: 'AI 移轴微缩 + 2600K 炭火撞冷雨（含双轴诊断）', tone: 'green', icon: 'film', kw: 'demo 茶寮 国风 微缩 ai 案例 诊断书 双轴' },
      { id: 'demo-cyber', group: '方言与爆款案例', title: '案例：赛博雨夜咖啡短片', sub: 'AI 霓虹雨夜电影级运镜示范', tone: 'sky', icon: 'film', kw: 'demo 赛博 雨夜 咖啡 ai 案例' },
      { id: 'demo-koubo', group: '方言与爆款案例', title: '案例：真人露脸干货口播', sub: '3 秒反常识钩子 + 3 格套壳直拍与提词器', tone: 'amber', icon: 'camera', kw: 'demo 口播 真人 干货 案例 提词器' },
      { id: 'demo-desk', group: '方言与爆款案例', title: '案例：不露脸桌面演示', sub: '1 人俯拍实操 + 节拍画外音', tone: 'purple', icon: 'camera', kw: 'demo 桌面 不露脸 真人 案例' },

      // 分组 5：连接与外观设置
      { id: 'open-settings', group: '连接与外观设置', title: '配置视觉大模型与接口', sub: `${provLabel} · ${hasKey ? '已就绪' : '尚未填 API Key'}`, tone: 'sky', icon: 'settings', kw: 'settings 设置 key api 模型 接口' },
      { id: 'ping-helper', group: '连接与外观设置', title: '重测本地助手 Helper 5.1', sub: '检查 127.0.0.1:8788 在线下载与转写状态', tone: 'green', icon: 'shield', keepOpen: true, kw: 'helper 助手 8788 连接 在线' },
      { id: 'toggle-bg', group: '连接与外观设置', title: '白日星河互动背景', sub: bgOn ? '已开启晨曦星芒与魔杖星尘' : '已关闭背景动效', tone: 'purple', icon: 'spark', badge: bgOn ? '已开启' : '已关闭', badgeOn: bgOn, keepOpen: true, kw: 'bg 背景 星河 星光 动效 外观' },
      { id: 'toggle-theme', group: '连接与外观设置', title: isDark ? '切换亮色晨光主题' : '切换夜空暗色主题', sub: isDark ? '当前：夜空暗色' : '当前：默认亮色瓷白', tone: 'amber', icon: isDark ? 'sun' : 'moon', badge: isDark ? '暗色' : '亮色', keepOpen: true, kw: 'theme dark light 亮色 暗色 夜空 外观' }
    ];
  }

  function renderSuggestBar(ctx) {
    const el = document.getElementById('vf-cmd-suggest');
    if (!el) return;
    const cur = String(currentQuery || '').trim();
    const label = ctx.inStudio && ctx.shotItems.length ? '本片直搜：' : '热门搜索：';
    el.innerHTML =
      `<span class="vf-cmd-suggest-lbl">${esc(label)}</span>` +
      ctx.hotQueries
        .map(
          (kw) => `<button type="button" class="vf-cmd-hot ${cur === kw ? 'active' : ''}" data-hot-kw="${esc(kw)}">${esc(kw)}</button>`
        )
        .join('');
  }

  function renderNav(ctx) {
    const navEl = document.getElementById('vf-cmd-nav');
    if (!navEl) return;
    const ico = window.VF.icon;
    const channels = [
      { id: 'recommend', label: '全部推荐', icon: 'search', badge: '精选' },
      ...(ctx.inStudio && ctx.shotItems.length
        ? [{ id: 'shots', label: '本片分镜', icon: ctx.isAi ? 'film' : 'subtitles', badge: `${ctx.shotCount}镜` }]
        : []),
      { id: 'assets', label: '我的存档', icon: 'archive', badge: String(ctx.archiveCount) },
      { id: 'workflow', label: '创作功能', icon: 'spark', badge: ctx.inStudio ? '工作台' : '首屏' },
      { id: 'dialects', label: '方言与案例', icon: 'film', badge: '8' },
      { id: 'system', label: '连接与外观', icon: 'settings', badge: ctx.st.helperOnline ? '在线' : (ctx.hasKey ? '已配' : '待配') }
    ];
    navEl.innerHTML = channels
      .map(
        (c) => `
      <button type="button" class="vf-cmd-nav-btn ${!currentQuery.trim() && activeChannel === c.id ? 'active' : ''}" data-cmd-ch="${c.id}" role="tab" aria-selected="${!currentQuery.trim() && activeChannel === c.id}">
        <span class="vf-cmd-nav-left">${ico(c.icon, 15)}<span>${esc(c.label)}</span></span>
        <span class="vf-cmd-nav-badge">${esc(c.badge)}</span>
      </button>`
      )
      .join('');
  }

  function pushAction(actionObj) {
    const idx = flatActions.length;
    flatActions.push(actionObj);
    return idx;
  }

  function cardBtnHtml(actionObj, ico) {
    const idx = pushAction(actionObj);
    const badge = actionObj.badge ? `<span class="vf-cmd-pill ${actionObj.badgeOn ? 'on' : ''}">${esc(actionObj.badge)}</span>` : '';
    const kbd = actionObj.kbd ? `<kbd class="vf-kbd">${esc(actionObj.kbd)}</kbd>` : '';
    return `
      <button type="button" class="vf-hub-card ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
        <span class="vf-cmd-tile-ico ${esc(actionObj.tone || '')}">${ico(actionObj.icon, 15)}</span>
        <span class="vf-cmd-item-txt" style="flex:1;overflow:hidden">
          <span style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <span class="vf-cmd-item-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(actionObj.title)}</span>
            <span style="display:inline-flex;gap:4px;flex-shrink:0">${badge}${kbd}</span>
          </span>
          <span class="vf-cmd-item-sub" style="overflow-wrap:anywhere">${esc(actionObj.sub)}</span>
        </span>
      </button>`;
  }

  function renderProjectRow(p, ico) {
    const rawTitle = p.title || '未命名拆解';
    const shortTitle = truncateText(rawTitle, 42);
    const idx = pushAction({ id: `load-project:${p.id}`, title: rawTitle });
    return `
      <button type="button" class="vf-cmd-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}" title="${esc(rawTitle)}">
        <span class="vf-cmd-item-main">
          <span class="vf-cmd-tile-ico ${p.activeMode === 'live' ? 'amber' : 'purple'}">${ico(p.activeMode === 'live' ? 'camera' : 'film', 15)}</span>
          <span class="vf-cmd-item-txt" style="overflow:hidden">
            <span class="vf-cmd-item-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.starred ? '★ ' : ''}${esc(shortTitle)}</span>
            <span class="vf-cmd-item-sub">${p.activeMode === 'live' ? '真人实拍' : 'AI 复刻'} · ${esc(p.time || '本地存档')} · 点击直接恢复</span>
          </span>
        </span>
        <span class="vf-cmd-pill">打开 →</span>
      </button>`;
  }

  function renderShotRow(item, ico, query) {
    const idx = pushAction(item);
    const displaySub = query ? pickMatchedSubtitle(item, query) : item.sub;
    const titleHtml = query ? highlightMatch(item.title, query) : esc(item.title);
    const subHtml = query ? highlightMatch(displaySub, query) : esc(displaySub);
    const curPill = !query && item.isCurrentShot ? `<span class="vf-cmd-pill">当前</span>` : '';
    const actionPill = `<span class="vf-cmd-pill ${item.badgeOn ? 'on' : ''}">${esc(item.badge || '定位 ↵')}</span>`;
    return `
      <button type="button" class="vf-cmd-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
        <span class="vf-cmd-item-main">
          <span class="vf-cmd-tile-ico ${esc(item.tone || 'amber')}">${ico(item.icon || 'film', 15)}</span>
          <span class="vf-cmd-item-txt" style="overflow:hidden">
            <span class="vf-cmd-item-title" style="overflow-wrap:anywhere">${titleHtml}</span>
            <span class="vf-cmd-item-sub" style="overflow-wrap:anywhere">${subHtml}</span>
          </span>
        </span>
        <span style="display:inline-flex;align-items:center;gap:5px;flex-shrink:0">${curPill}${actionPill}</span>
      </button>`;
  }

  function renderChannelPane(ctx, ico) {
    const { st, inStudio, bgOn, isDark, isAi, cfg, provLabel, hasKey, dnaFields, archiveCount, shotItems, shotCount } = ctx;

    // 频道 1：全部推荐（工作台态严控一屏舒展：最多 2 条最近存档 + 6 项高频工具 + 紧凑状态条）
    if (activeChannel === 'recommend') {
      const recentLimit = inStudio ? 2 : 3;
      const topRecentHtml = cachedProjects.length
        ? cachedProjects.slice(0, recentLimit).map((p) => renderProjectRow(p, ico)).join('')
        : `<div class="vf-hub-grid2">
            ${cardBtnHtml({ id: 'demo-tea', title: '试玩 AI 案例：国风茶寮', sub: '即刻体验 6 模块诊断书与双轴四象限', tone: 'green', icon: 'film' }, ico)}
            ${cardBtnHtml({ id: 'demo-koubo', title: '试玩真人案例：干货口播', sub: '即刻体验 3 格套壳、封面与提词器', tone: 'amber', icon: 'camera' }, ico)}
          </div>`;

      const quickCards = inStudio
        ? [
            { id: 'open-diagnosis', title: '6 模块深度诊断书', sub: '红利剥离、前 3 秒三轨与逐镜反事实', tone: 'purple', icon: 'film' },
            { id: 'open-audit', title: '流量×转化双轴评估', sub: '4 盏物理体检灯 + 4 平台冲突象限', tone: 'amber', icon: 'shield', kbd: 'D' },
            { id: 'open-director', title: 'Ask Director 问导演', sub: '追问脚本细节并一键 Diff 回写', tone: 'sky', icon: 'spark', kbd: 'A' },
            { id: 'open-publish', title: '4 平台原生分发', sub: '抖音 / 小红书 / 视频号 / B 站标题', tone: 'green', icon: 'send', kbd: 'P' },
            { id: 'open-export', title: '交付件导出中心', sub: '长图 PNG / 离线提词 HTML / SRT', tone: 'sky', icon: 'download', kbd: 'E' },
            { id: 'open-tp', title: '全屏双模提词器', sub: '逐镜拍摄或全篇滚屏手机提词', tone: 'amber', icon: 'teleprompter', kbd: 'T' }
          ]
        : [
            { id: 'mode-ai', title: 'AI 视频复刻台', sub: '双轨画面/运镜词与平台方言', tone: 'purple', icon: 'spark', kbd: 'Alt+1', badge: isAi ? '当前' : '', badgeOn: isAi },
            { id: 'mode-live', title: '真人手机实拍台', sub: '3 格套壳脚本、封面与提词器', tone: 'amber', icon: 'camera', kbd: 'Alt+2', badge: !isAi ? '当前' : '', badgeOn: !isAi },
            { id: 'open-creator-dna', title: '我的账号视角 DNA', sub: dnaFields.length ? `已配 ${dnaFields.length}/4 项赛道与筹码特征` : '填 4 项，诊断与套壳量身定制', tone: 'green', icon: 'sliders' },
            { id: 'open-compare', title: '多片横向对比矩阵', sub: archiveCount >= 2 ? `可勾选 2~4 条提炼爆款母版` : '存满 2 条拆解自动开启母版提炼', tone: 'sky', icon: 'archive' }
          ];

      const settingsIdx = pushAction({ id: 'open-settings', title: '配置视觉大模型' });
      const themeIdx = pushAction({ id: 'toggle-theme', title: '切换亮暗主题', keepOpen: true });

      const recentHint = cachedProjects.length
        ? inStudio && shotCount
          ? `共 ${archiveCount} 条 · 输入台词/镜号可直搜本片 ${shotCount} 镜`
          : `共 ${archiveCount} 条 · 点击即恢复`
        : '也可直接输入关键词全站搜';

      const provShort = truncateText(String(provLabel || '').replace(/[（(][^）)]*[）)]/g, '').trim() || provLabel, 14);
      return `
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd">
            <strong>${cachedProjects.length ? '最近拆解存档' : '快速上手示范'}</strong>
            <span>${esc(recentHint)}</span>
          </div>
          ${topRecentHtml}
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd">
            <strong>${inStudio ? '工作台高频工具直达' : '常用创作入口'}</strong>
            <span>支持键盘 ↑↓ 选择 · 回车直达</span>
          </div>
          <div class="vf-hub-grid2">${quickCards.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>环境状态速览</strong><span>详细开关见左栏「连接与外观」</span></div>
          <div class="vf-hub-status" style="padding:10px 12px">
            <div class="vf-hub-status-top" style="gap:8px">
              <div class="vf-hub-kv" style="gap:5px">
                <span class="vf-cmd-pill ${hasKey ? 'on' : ''}">${esc(provShort)}${hasKey ? ' · 就绪' : ' · 待配Key'}</span>
                <span class="vf-cmd-pill ${st.helperOnline ? 'on' : ''}">Helper：${st.helperOnline ? '在线' : '未启'}</span>
                <span class="vf-cmd-pill ${bgOn ? 'on' : ''}">星河：${bgOn ? '开' : '关'}</span>
              </div>
              <div style="display:flex;gap:6px;flex-shrink:0">
                <button type="button" class="vf-btn secondary sm ${settingsIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${settingsIdx}">接口设置</button>
                <button type="button" class="vf-btn secondary sm ${themeIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${themeIdx}">${isDark ? '切亮色' : '切暗色'}</button>
              </div>
            </div>
          </div>
        </div>`;
    }

    // 工作台专属频道：本片分镜与原片台词（零输入也可一键浏览全部镜头并直跳）
    if (activeChannel === 'shots' && inStudio) {
      const mainShots = shotItems.filter((it) => !it.isTranscriptExtra);
      const list = mainShots.length ? mainShots : shotItems;
      const projName = truncateText(st.sourceTitle || '当前拆解视频', 26);
      return `
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd">
            <strong>当前视频分镜与台词（${esc(projName)}）</strong>
            <span>共 ${shotCount} 镜 · 回车直接定位</span>
          </div>
          ${
            list.length
              ? list.map((it) => renderShotRow(it, ico, '')).join('')
              : `<div class="vf-hub-status" style="font-size:12px;color:var(--text-2)">当前项目暂无分镜与台词数据，完成 L0 扫描或拆解后即可在此检索定位。</div>`
          }
        </div>`;
    }

    // 频道 2：我的存档与账号视角
    if (activeChannel === 'assets') {
      const dnaBtnIdx = pushAction({ id: 'open-creator-dna', title: '配置账号视角 DNA' });
      const dnaChips = dnaFields.length
        ? dnaFields.map((f) => `<span class="vf-cmd-pill on">${esc(f.k)}：${esc(truncateText(f.v, 16))}</span>`).join('')
        : `<span class="vf-cmd-pill">赛道：未填</span><span class="vf-cmd-pill">口吻：未填</span><span class="vf-cmd-pill">痛点：未填</span><span class="vf-cmd-pill">筹码：未填</span>`;

      const recentHtml = cachedProjects.length
        ? cachedProjects.slice(0, 6).map((p) => renderProjectRow(p, ico)).join('')
        : `<div class="vf-hub-status" style="font-size:12px;color:var(--text-2)">还没有本地拆解存档。在首屏拖入任意视频或点击示范案例，就会自动保存在这里。</div>`;

      const assetTools = [
        { id: 'open-archive', title: '打开完整存档抽屉', sub: `查看全部 ${archiveCount} 条存档、标星与收藏弹药夹`, tone: 'purple', icon: 'archive' },
        { id: 'open-compare', title: '多片横向对比矩阵', sub: archiveCount >= 2 ? `勾选 2~4 条提炼可复用爆款母版` : '存满 2 条拆解即可开启横向对比', tone: 'sky', icon: 'sliders' }
      ];

      return `
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>最近拆解存档（点开即恢复）</strong><span>共 ${archiveCount} 条</span></div>
          ${recentHtml}
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>我的账号视角 DNA</strong><span>让诊断书与套壳贴合你的赛道与口吻</span></div>
          <div class="vf-hub-status">
            <div class="vf-hub-status-top">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="vf-cmd-tile-ico green">${ico('sliders', 15)}</span>
                <div>
                  <div style="font-size:13px;font-weight:700">${dnaFields.length ? `已填 ${dnaFields.length}/4 项账号特征` : '尚未配置个人账号视角'}</div>
                  <div style="font-size:11.5px;color:var(--text-2)">配置后 AI 诊断自动结合你的筹码与受众防备度</div>
                </div>
              </div>
              <button type="button" class="vf-btn secondary sm ${dnaBtnIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${dnaBtnIdx}">${dnaFields.length ? '修改档案' : '去填写 4 项'}</button>
            </div>
            <div class="vf-hub-kv">${dnaChips}</div>
          </div>
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>批量管理与母版对比</strong></div>
          <div class="vf-hub-grid2">${assetTools.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>`;
    }

    // 频道 3：创作功能
    if (activeChannel === 'workflow') {
      const modeCards = [
        { id: 'mode-ai', title: 'AI 视频复刻台', sub: '双轨画面/运镜词、平台方言与分镜墙', tone: 'purple', icon: 'spark', kbd: 'Alt+1', badge: isAi ? '当前' : '', badgeOn: isAi },
        { id: 'mode-live', title: '真人手机实拍台', sub: '3 格套壳脚本、9:16 封面与双模提词器', tone: 'amber', icon: 'camera', kbd: 'Alt+2', badge: !isAi ? '当前' : '', badgeOn: !isAi }
      ];

      if (!inStudio) {
        const startActions = [
          { id: 'demo-tea', title: '体验 AI 案例：国风茶寮', sub: '立即进工作台看 6 模块诊断与双轴四象限', tone: 'green', icon: 'film' },
          { id: 'demo-koubo', title: '体验真人案例：干货口播', sub: '立即体验 3 格套壳、提词器与封面工坊', tone: 'amber', icon: 'camera' },
          { id: 'open-archive', title: '从历史存档继续编辑', sub: archiveCount ? `本地已有 ${archiveCount} 条拆解存档` : '拆解完成后会自动存入本地', tone: 'sky', icon: 'archive' },
          { id: 'open-settings', title: '配置视觉模型与接口', sub: hasKey ? `${provLabel} 已就绪` : '未填 Key 也可免费用豆包协同', tone: 'purple', icon: 'settings' }
        ];
        return `
          <div class="vf-hub-sec">
            <div class="vf-hub-sec-hd"><strong>切换默认复刻工作台</strong><span>快捷键 Alt+1 / Alt+2</span></div>
            <div class="vf-hub-grid2">${modeCards.map((c) => cardBtnHtml(c, ico)).join('')}</div>
          </div>
          <div class="vf-hub-sec">
            <div class="vf-hub-sec-hd"><strong>首屏快速进入工作台</strong><span>拖入本地视频或选案例即激活全部 12 项导演工具</span></div>
            <div class="vf-hub-grid2">${startActions.map((c) => cardBtnHtml(c, ico)).join('')}</div>
          </div>`;
      }

      const diagCards = [
        { id: 'open-diagnosis', title: '6 模块深度诊断书', sub: '红利剥离、前 3 秒三轨与逐镜反事实', tone: 'purple', icon: 'film' },
        { id: 'open-audit', title: '流量×转化双轴评估', sub: '4 盏物理灯 + 4 平台冲突四象限图', tone: 'amber', icon: 'shield', kbd: 'D' },
        { id: 'open-director', title: 'Ask Director 问导演', sub: '追问细节并一键 Diff 回写脚本', tone: 'sky', icon: 'spark', kbd: 'A' },
        { id: 'run-ai-roast', title: 'AI 毒舌语义复诊', sub: '按目标受众防备度逐句挑刺改写', tone: 'rose', icon: 'doctor' }
      ];
      const craftCards = [
        { id: 'open-publish', title: '4 平台原生分发', sub: '抖音 / 小红书 / 视频号 / B 站标题首评', tone: 'green', icon: 'send', kbd: 'P' },
        { id: 'open-export', title: '交付件导出中心', sub: '长图 PNG / 离线提词 HTML / SRT', tone: 'sky', icon: 'download', kbd: 'E' },
        { id: 'ai-toggle-board', title: '分镜墙 / 单镜精修', sub: '切换总览分镜墙或单镜提示词精调', tone: 'purple', icon: 'film', kbd: 'G' },
        { id: 'ai-theme-swap', title: '四要素全局换主题', sub: '一键替换主角、场景、光色与运镜', tone: 'amber', icon: 'swap' },
        { id: 'ai-doctor', title: '抽卡翻车急救箱', sub: '8 症急救（塑料味 / 手崩 / 融化）', tone: 'rose', icon: 'doctor' },
        { id: 'open-tp', title: '全屏双模提词器', sub: '逐镜拍摄或全篇滚屏手机提词', tone: 'amber', icon: 'teleprompter', kbd: 'T' },
        { id: 'open-cover', title: '9:16 爆款封面工坊', sub: '4 风格模板与安全区拖拽构图', tone: 'amber', icon: 'image' },
        { id: 'go-home', title: '返回首屏拆新片', sub: '回到投喂舱导入下一条视频', tone: 'rose', icon: 'plus' }
      ];
      return `
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>深度诊断与评估</strong><span>5.1 多维度科学标尺</span></div>
          <div class="vf-hub-grid2">${diagCards.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>制片、套壳与多平台交付</strong><span>支持键盘单键直达</span></div>
          <div class="vf-hub-grid2">${craftCards.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>切换创作台</strong><span>保留同一套抽帧与诊断结果</span></div>
          <div class="vf-hub-grid2">${modeCards.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>`;
    }

    // 频道 4：方言与案例
    if (activeChannel === 'dialects') {
      const curPlat = st.targetPlatform || st.aiPlatform || 'jimeng';
      const dialects = [
        { id: 'plat-jimeng', title: '即梦 AI 中文方言', sub: '中文首帧静帧词 + 动态运镜专属语序', tone: 'purple', icon: 'sliders', badge: curPlat === 'jimeng' ? '当前' : '', badgeOn: curPlat === 'jimeng' },
        { id: 'plat-kling', title: '可灵 AI 方言编译', sub: '含原生负向排除框与真实镜头物理运动', tone: 'sky', icon: 'sliders', badge: curPlat === 'kling' ? '当前' : '', badgeOn: curPlat === 'kling' },
        { id: 'plat-mj', title: 'Midjourney 静帧词', sub: '--no / --ar / --sref 参数规范置尾', tone: 'amber', icon: 'sliders', badge: curPlat === 'mj' ? '当前' : '', badgeOn: curPlat === 'mj' },
        { id: 'plat-runway', title: 'Runway / Sora 英文词', sub: '好莱坞摄影英文与镜头运动精确指令', tone: 'green', icon: 'sliders', badge: curPlat === 'runway_sora' || curPlat === 'runway' ? '当前' : '', badgeOn: curPlat === 'runway_sora' || curPlat === 'runway' }
      ];
      const demos = [
        { id: 'demo-tea', title: '治愈微缩国风茶寮', sub: 'AI 短片 · 移轴微缩 + 2600K 暖炭撞冷雨', tone: 'green', icon: 'film' },
        { id: 'demo-cyber', title: '赛博雨夜咖啡短片', sub: 'AI 短片 · 霓虹雨夜电影级推轨运镜', tone: 'sky', icon: 'film' },
        { id: 'demo-koubo', title: '真人露脸干货口播', sub: '真人实拍 · 3 秒反常识钩子 + 3 格套壳', tone: 'amber', icon: 'camera' },
        { id: 'demo-desk', title: '不露脸桌面演示', sub: '真人实拍 · 1 人俯拍实操 + 节拍画外音', tone: 'purple', icon: 'camera' }
      ];
      return `
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>AI 视频平台方言编译</strong><span>进入 AI 复刻台自动按所选方言输出</span></div>
          <div class="vf-hub-grid2">${dialects.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>4 套完整爆款案例（含 5.1 诊断书）</strong><span>点任意案例秒进工作台</span></div>
          <div class="vf-hub-grid2">${demos.map((c) => cardBtnHtml(c, ico)).join('')}</div>
        </div>`;
    }

    // 频道 5：连接与外观（状态透明 + 真开关原地连调）
    const apiBtnIdx = pushAction({ id: 'open-settings', title: '配置视觉大模型' });
    const pingBtnIdx = pushAction({ id: 'ping-helper', title: '重测本地助手连接', keepOpen: true });
    const bgBtnIdx = pushAction({ id: 'toggle-bg', title: '白日星河互动背景', keepOpen: true });
    const themeBtnIdx = pushAction({ id: 'toggle-theme', title: '夜空暗色主题', keepOpen: true });

    return `
      <div class="vf-hub-sec">
        <div class="vf-hub-sec-hd"><strong>视觉大模型与本地安全助手</strong><span>实时连接状态</span></div>
        <div class="vf-hub-status">
          <div class="vf-hub-status-top">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="vf-cmd-tile-ico sky">${ico('settings', 15)}</span>
              <div>
                <div style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px">
                  <span>${esc(provLabel)}</span>
                  <span class="vf-cmd-pill ${hasKey ? 'on' : ''}">${hasKey ? '已就绪' : '待填 Key'}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-2)">当前模型：${esc(cfg.model || '未选择')} · 仅保存在本地浏览器</div>
              </div>
            </div>
            <button type="button" class="vf-btn secondary sm ${apiBtnIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${apiBtnIdx}">配置接口</button>
          </div>
        </div>
        <div class="vf-hub-status">
          <div class="vf-hub-status-top">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="vf-cmd-tile-ico ${st.helperOnline ? 'green' : 'amber'}">${ico('shield', 15)}</span>
              <div>
                <div style="font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px">
                  <span>本地助手 Helper 5.1</span>
                  <span class="vf-cmd-pill ${st.helperOnline ? 'on' : ''}">${st.helperOnline ? '● 在线 (8788)' : '未启动'}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-2)">支持抖音 / B 站 / 小红书直链解析与本地音频转写</div>
              </div>
            </div>
            <button type="button" class="vf-btn secondary sm ${pingBtnIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${pingBtnIdx}">重测连接</button>
          </div>
        </div>
      </div>

      <div class="vf-hub-sec">
        <div class="vf-hub-sec-hd"><strong>外观与沉浸氛围</strong><span>点击原地切换，不关面板</span></div>
        <button type="button" class="vf-cmd-item ${bgBtnIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${bgBtnIdx}">
          <span class="vf-cmd-item-main">
            <span class="vf-cmd-tile-ico purple">${ico('spark', 15)}</span>
            <span class="vf-cmd-item-txt">
              <span class="vf-cmd-item-title">白日星河互动背景</span>
              <span class="vf-cmd-item-sub">${bgOn ? '已开启 · 晨曦星芒、魔杖星尘与视频 5 色联动' : '已关闭 · 静谧纯色画布，零 GPU 渲染'}</span>
            </span>
          </span>
          <span class="vf-hub-switch ${bgOn ? 'on' : ''}" aria-hidden="true"></span>
        </button>
        <button type="button" class="vf-cmd-item ${themeBtnIdx === activeIdx ? 'active' : ''}" data-cmd-idx="${themeBtnIdx}">
          <span class="vf-cmd-item-main">
            <span class="vf-cmd-tile-ico amber">${ico(isDark ? 'moon' : 'sun', 15)}</span>
            <span class="vf-cmd-item-txt">
              <span class="vf-cmd-item-title">夜空暗色模式</span>
              <span class="vf-cmd-item-sub">${isDark ? '当前：深邃夜空暗房' : '当前：默认亮色白日星河（推荐）'}</span>
            </span>
          </span>
          <span class="vf-hub-switch ${isDark ? 'on' : ''}" aria-hidden="true"></span>
        </button>
      </div>`;
  }

  function matchCatalogItem(item, rawQuery, qLower, tokens) {
    const hay = `${item.title || ''} ${item.sub || ''} ${item.group || ''} ${item.kw || ''}`.toLowerCase();
    if (hay.includes(qLower)) return 2; // 完整短语精确命中
    if (tokens.length > 1 && tokens.every((t) => hay.includes(t.toLowerCase()))) return 1; // 多词组合命中
    return 0;
  }

  function renderSearchPane(ctx, ico, qLower) {
    const rawQuery = String(currentQuery || '').trim();
    const tokens = splitQueryTokens(rawQuery);
    const all = buildSearchCatalog(ctx);
    const hits = [];
    all.forEach((item, orderIdx) => {
      const score = matchCatalogItem(item, rawQuery, qLower, tokens);
      if (score > 0) hits.push({ item, score, orderIdx });
    });

    if (!hits.length) {
      const emptyScope = ctx.inStudio && ctx.shotItems.length ? '分镜、台词、存档或功能' : '存档或功能';
      return `
        <div class="vf-hub-status" style="padding:36px 20px;align-items:center;text-align:center;gap:12px">
          <div style="font-size:14.5px;font-weight:700;color:var(--text-1);overflow-wrap:anywhere">未找到与「${esc(truncateText(rawQuery, 36))}」相关的${emptyScope}</div>
          <div style="font-size:12px;color:var(--text-2)">试试点击下方推荐词，或清空回到分类浏览：</div>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px">
            ${ctx.hotQueries.slice(0, 6).map((w) => `<button type="button" class="vf-cmd-hot" data-hot-kw="${esc(w)}">${esc(w)}</button>`).join('')}
          </div>
          <button type="button" class="vf-btn secondary sm" id="vf-cmd-reset-btn">返回全部推荐</button>
        </div>`;
    }

    // 工作台态下「当前视频分镜与台词」始终第一优先分组展示！
    const groupOrder = ['当前视频分镜与台词', '我的拆解存档', '创作与诊断功能', '方言与爆款案例', '连接与外观设置'];
    const grouped = new Map();
    groupOrder.forEach((g) => grouped.set(g, []));
    hits.forEach((entry) => {
      const grp = entry.item.group;
      if (!grouped.has(grp)) grouped.set(grp, []);
      grouped.get(grp).push(entry);
    });

    const sections = [];
    grouped.forEach((entries, grpName) => {
      if (!entries.length) return;
      // 同组内精确短语命中靠前，保持原始相对顺序
      entries.sort((a, b) => (b.score - a.score) || (a.orderIdx - b.orderIdx));
      sections.push(`
        <div class="vf-hub-sec">
          <div class="vf-hub-sec-hd"><strong>${esc(grpName)}</strong><span>命中 ${entries.length} 项</span></div>
          ${entries
            .map(({ item: c }) => {
              if (c.group === '当前视频分镜与台词') {
                return renderShotRow(c, ico, rawQuery);
              }
              const idx = pushAction(c);
              const badge = c.badge ? `<span class="vf-cmd-pill ${c.badgeOn ? 'on' : ''}">${esc(c.badge)}</span>` : '';
              const kbd = c.kbd ? `<kbd class="vf-kbd">${esc(c.kbd)}</kbd>` : (!c.badge ? `<span class="vf-cmd-pill">打开 ↵</span>` : '');
              return `
                <button type="button" class="vf-cmd-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
                  <span class="vf-cmd-item-main">
                    <span class="vf-cmd-tile-ico ${esc(c.tone || '')}">${ico(c.icon, 15)}</span>
                    <span class="vf-cmd-item-txt" style="overflow:hidden">
                      <span class="vf-cmd-item-title" style="overflow-wrap:anywhere">${highlightMatch(c.title, rawQuery)}</span>
                      <span class="vf-cmd-item-sub" style="overflow-wrap:anywhere">${highlightMatch(c.sub, rawQuery)}</span>
                    </span>
                  </span>
                  <span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0">${badge}${kbd}</span>
                </button>`;
            })
            .join('')}
        </div>`);
    });
    return sections.join('');
  }

  function renderPalette() {
    const paneEl = document.getElementById('vf-cmd-pane');
    const countEl = document.getElementById('vf-cmd-count');
    const clearBtn = document.getElementById('vf-cmd-clear');
    const inp = document.getElementById('vf-cmd-input');
    if (!paneEl) return;

    const ico = window.VF.icon;
    const ctx = getContext();
    const order = getChannelOrder(ctx);
    if (!order.includes(activeChannel)) activeChannel = 'recommend';

    if (inp) {
      inp.placeholder = ctx.inStudio && ctx.shotItems.length ? STUDIO_PLACEHOLDER : HOME_PLACEHOLDER;
    }

    const q = String(currentQuery || '').trim().toLowerCase();
    clearBtn?.classList.toggle('hidden', !q);

    renderSuggestBar(ctx);
    renderNav(ctx);
    flatActions = [];
    paneEl.innerHTML = q ? renderSearchPane(ctx, ico, q) : renderChannelPane(ctx, ico);

    if (activeIdx >= flatActions.length) activeIdx = Math.max(0, flatActions.length - 1);
    syncActiveClassOnly(false);
    if (countEl) {
      countEl.textContent = q ? `全站命中 ${flatActions.length} 项` : `当前分类 ${flatActions.length} 项直达`;
    }
  }

  function syncActiveClassOnly(scrollIntoView) {
    const paneEl = document.getElementById('vf-cmd-pane');
    if (!paneEl) return;
    paneEl.querySelectorAll('[data-cmd-idx]').forEach((el) => {
      const on = Number(el.getAttribute('data-cmd-idx')) === activeIdx;
      el.classList.toggle('active', on);
      if (on && scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    });
  }

  async function refreshProjectsCache() {
    try {
      if (typeof window.VF.storage?.listProjects === 'function') {
        const list = await window.VF.storage.listProjects();
        const nextList = Array.isArray(list) ? list : [];
        const nextSig = nextList
          .slice(0, 12)
          .map((p) => `${p.id}|${p.title || ''}|${p.starred ? 1 : 0}|${p.time || ''}`)
          .join(';;');
        cachedProjects = nextList;
        if (isOpen && nextSig !== cachedProjectsSig) {
          cachedProjectsSig = nextSig;
          renderPalette();
        } else {
          cachedProjectsSig = nextSig;
        }
      }
    } catch {
      // ignore
    }
  }

  function open(runner) {
    if (runner) actionRunner = runner;
    const bd = document.getElementById('vf-cmd-backdrop');
    const inp = document.getElementById('vf-cmd-input');
    if (!bd || !inp) return;
    isOpen = true;
    isComposing = false;
    activeChannel = 'recommend';
    currentQuery = '';
    activeIdx = 0;
    lastMouseX = -1;
    lastMouseY = -1;
    bd.classList.remove('hidden');
    inp.value = '';
    renderPalette();
    refreshProjectsCache();
    inp.focus();
  }

  function close() {
    isOpen = false;
    isComposing = false;
    document.getElementById('vf-cmd-backdrop')?.classList.add('hidden');
  }

  async function runSelected() {
    const cmd = flatActions[activeIdx];
    if (!cmd) return;
    const execId = cmd.aliasId || cmd.id;
    if (!cmd.keepOpen) close();
    if (typeof actionRunner === 'function') {
      try {
        await actionRunner(execId);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) console.error(err);
      }
    }
    if (cmd.keepOpen && isOpen) {
      renderPalette();
      document.getElementById('vf-cmd-input')?.focus();
    }
  }

  function cycleChannel(step) {
    const order = getChannelOrder(getContext());
    const i = Math.max(0, order.indexOf(activeChannel));
    activeChannel = order[(i + step + order.length) % order.length];
    currentQuery = '';
    const inp = document.getElementById('vf-cmd-input');
    if (inp) {
      inp.value = '';
      inp.focus();
    }
    activeIdx = 0;
    renderPalette();
  }

  function applyQuery(kw) {
    const inp = document.getElementById('vf-cmd-input');
    const cleanKw = String(kw || '').trim();
    const next = String(currentQuery || '').trim() === cleanKw ? '' : cleanKw;
    currentQuery = next;
    if (inp) {
      inp.value = next;
      inp.focus();
    }
    activeIdx = 0;
    renderPalette();
  }

  function bind(runner) {
    actionRunner = runner;
    const bd = document.getElementById('vf-cmd-backdrop');
    const inp = document.getElementById('vf-cmd-input');
    const suggestEl = document.getElementById('vf-cmd-suggest');
    const navEl = document.getElementById('vf-cmd-nav');
    const paneEl = document.getElementById('vf-cmd-pane');
    if (!bd || !inp || !navEl || !paneEl) return;

    bd.addEventListener('click', (e) => {
      if (e.target === bd) close();
    });
    document.getElementById('vf-cmd-esc')?.addEventListener('click', close);
    document.getElementById('vf-cmd-clear')?.addEventListener('click', () => {
      inp.value = '';
      currentQuery = '';
      activeIdx = 0;
      renderPalette();
      inp.focus();
    });

    suggestEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hot-kw]');
      if (!btn) return;
      applyQuery(btn.getAttribute('data-hot-kw') || '');
    });

    navEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cmd-ch]');
      if (!btn) return;
      activeChannel = btn.getAttribute('data-cmd-ch') || 'recommend';
      currentQuery = '';
      inp.value = '';
      activeIdx = 0;
      renderPalette();
      inp.focus();
    });

    inp.addEventListener('compositionstart', () => {
      isComposing = true;
    });

    inp.addEventListener('compositionend', (e) => {
      isComposing = false;
      currentQuery = e.target.value || '';
      activeIdx = 0;
      renderPalette();
    });

    inp.addEventListener('input', (e) => {
      currentQuery = e.target.value || '';
      activeIdx = 0;
      renderPalette();
    });

    // 统一在弹窗容器捕获导航按键，避免鼠标切栏后焦点游离导致 ↑↓/Tab/Enter/Esc 失灵
    bd.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (isComposing || e.isComposing || e.keyCode === 229) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!flatActions.length) return;
        activeIdx = (activeIdx + 1) % flatActions.length;
        syncActiveClassOnly(true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!flatActions.length) return;
        activeIdx = (activeIdx - 1 + flatActions.length) % flatActions.length;
        syncActiveClassOnly(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        cycleChannel(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Enter') {
        // 仅在输入框聚焦时回车直接执行选中项，避免焦点在独立按钮（如热搜/关闭）时误触发两次
        if (document.activeElement === inp) {
          e.preventDefault();
          runSelected();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });

    paneEl.addEventListener('mousemove', (e) => {
      if (e.clientX === lastMouseX && e.clientY === lastMouseY) return;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      const btn = e.target.closest('[data-cmd-idx]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-cmd-idx'));
      if (Number.isInteger(idx) && idx >= 0 && idx < flatActions.length && idx !== activeIdx) {
        activeIdx = idx;
        syncActiveClassOnly(false);
      }
    });

    paneEl.addEventListener('click', (e) => {
      const hotBtn = e.target.closest('[data-hot-kw]');
      if (hotBtn) {
        applyQuery(hotBtn.getAttribute('data-hot-kw') || '');
        return;
      }
      if (e.target.closest('#vf-cmd-reset-btn')) {
        inp.value = '';
        currentQuery = '';
        activeChannel = 'recommend';
        activeIdx = 0;
        renderPalette();
        inp.focus();
        return;
      }
      const btn = e.target.closest('[data-cmd-idx]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-cmd-idx'));
      if (!Number.isInteger(idx) || idx < 0 || idx >= flatActions.length) return;
      activeIdx = idx;
      runSelected();
    });
  }

  window.VF.cmdPalette = {
    bind,
    open,
    close,
    refresh: () => { if (isOpen) renderPalette(); },
    isOpen: () => isOpen
  };
})();

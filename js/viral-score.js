/**
 * ViralFrame 5.1 · 科学多维度评估引擎（物理体检灯 + 流量力X×转化力Y双轴 5 档 BARS 四象限 + 4 平台冲突标尺 + 失聪降权守卫）
 * - 彻底废除误导性“单一 0~100 总分 / S-A-B-C 评级”及“物理与语义杂交污染”
 * - 物理指标只亮客观状态灯（绿/黄/红），绝不混入 AI 主观分；双轴 1~5 档行为锚定直出四象限行动指令
 * - 支持顶栏「平台 + 受众」2 键瞬时纠偏重算（零 API 费用），后台隐式注入受众心理反转律与平台冲突扣分规则
 */
(function () {
  window.VF = window.VF || {};

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clamp(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  // ==================== 4 平台冲突标尺 ====================
  const EVAL_PLATFORMS = {
    douyin: {
      key: 'douyin',
      label: '抖音',
      short: '抖音',
      focus: '前3秒破屏(40%) · 筛人与CTA(35%) · 评论争议',
      conflictRule: '单列算法流重前 3 秒即时阻断与节奏密度；高密度大字贴片封面在单列流易致快划。',
      weights: { hook: 0.40, cover: 0.05, trust: 0.20, cta: 0.35 }
    },
    xiaohongshu: {
      key: 'xiaohongshu',
      label: '小红书',
      short: '小红书',
      focus: '封面点击CTR(35%) · 信任干货收藏(35%) · 反硬广',
      conflictRule: '双列搜索种草流重封面标题与收藏清单感；强叫卖、大字报与急促逼单会触发硬广防御并重扣转化。',
      weights: { hook: 0.15, cover: 0.35, trust: 0.35, cta: 0.15 }
    },
    channels: {
      key: 'channels',
      label: '微信视频号',
      short: '视频号',
      focus: '体面共情与转发价值(45%) · 稳健转化(25%)',
      conflictRule: '熟人社交池最看重“点赞推荐给好友不丢面”；极化引战、焦虑叫卖会被熟人圈重扣转发率。',
      weights: { hook: 0.20, cover: 0.10, trust: 0.45, cta: 0.25 }
    },
    bilibili: {
      key: 'bilibili',
      label: 'B 站',
      short: 'B 站',
      focus: '信息增量与逻辑闭环(55%) · 封面预期(25%)',
      conflictRule: '中长干货社区极度反感标题党与情绪注水；必须给足实质干货、清晰章节结构与真诚实测证据。',
      weights: { hook: 0.10, cover: 0.25, trust: 0.55, cta: 0.10 }
    }
  };

  // ==================== 受众语境（后台隐式 3 维心理轴反转映射） ====================
  const EVAL_AUDIENCES = {
    auto: { key: 'auto', label: 'AI 自动反推', short: '自动反推', tip: '系统根据画面包装度、语言锚与节奏自动匹配受众防备度' },
    mass_value: { key: 'mass_value', label: '下沉实用 / 宝妈', short: '下沉实用', tip: '偏爱直给低价、生活原生态实拍与直观对比，反感虚飘概念与绕弯子' },
    urban_skeptic: { key: 'urban_skeptic', label: '都市高防备打工人', short: '都市高防备', tip: '广告防备极高，秒杀叫卖与微商大字报；吃克制实证、反常识与高信息密度' },
    pro_niche: { key: 'pro_niche', label: '垂类硬核老手', short: '垂类老手', tip: '3 秒判水货，厌恶基础常识铺垫；需直丢参数缺陷、反常识实测与避坑细节' },
    silver: { key: 'silver', label: '银发长辈群体', short: '银发长辈', tip: '2 秒快切易造成认知过载；偏爱慢语速、清晰大字幕、温和权威与实在演示' },
    general: { key: 'general', label: '泛娱乐吃瓜路人', short: '泛路人', tip: '追求 0.8s 视觉/动作异质奇观与即时爽感、情绪反差或高槽点互动欲' }
  };

  const BARS_TRAFFIC_LABELS = {
    1: '1档 · 极易秒划（前3s无阻断）',
    2: '2档 · 节奏偏平（缺明显异质钩子）',
    3: '3档 · 及格留存（有痛点但缺爆破点）',
    4: '4档 · 强钩留人（3s破屏+持续增量）',
    5: '5档 · 尖峰爆破（强反差/高互动欲）'
  };

  const BARS_CONV_LABELS = {
    1: '1档 · 无转化链路（纯泛看无筛人）',
    2: '2档 · 信任不足（缺实证或硬广突兀）',
    3: '3档 · 基础闭环（有痛点但临门偏弱）',
    4: '4档 · 高信服力（精准筛人+实证扎实）',
    5: '5档 · 变现母本（痛点→实证→低摩擦CTA）'
  };

  function resolveAudienceKey(evalAudience, diagnosis) {
    if (evalAudience && evalAudience !== 'auto' && EVAL_AUDIENCES[evalAudience]) return evalAudience;
    const inf = String(diagnosis?.inferredAudience?.key || '').trim();
    if (inf && EVAL_AUDIENCES[inf] && inf !== 'auto') return inf;
    const g = String(diagnosis?.genreDetected || '').toLowerCase();
    if (g === 'ecommerce') return 'mass_value';
    if (g === 'koubo') return 'urban_skeptic';
    if (g === 'ai_film' || g === 'story') return 'general';
    return 'general';
  }

  /**
   * 文本特征轻量检测（用于平台冲突 & 受众心理反转提醒，绝不替代大模型语义理解）
   */
  function inspectCopySignals(text) {
    const s = String(text || '');
    const hardSell = /抢购|下单|链接|小黄车|限时|只要\d+|原价|立减|闭眼冲|别犹豫|马上买|点击下方/i.test(s);
    const polarizing = /智商税|割韭菜|全是垃圾|傻瓜才|别再当冤大头|太蠢了|毁三观|骂醒/i.test(s);
    const hasProof = /实测|对比|数据|参数|前后|亲测|拆开|放大看|实验|案例|步骤|第[一二三123]招/i.test(s);
    const hasFilter = /如果你|新手|小白|宝妈|打工人|老板|预算|家里|每天|做.+的/i.test(s);
    const hasCta = /评论区|扣\s*1|收藏|点赞|主页|告诉我|说说|下期|转发给/i.test(s);
    const jargonCount = (s.match(/赋能|闭环|抓手|心智|颗粒度|链路|底层逻辑|私域流量|SKU|ROI|转化率/gi) || []).length;
    return { hardSell, polarizing, hasProof, hasFilter, hasCta, jargonCount };
  }

  function mapQuadrant(xTier, yTier, intent = 'replicate') {
    const highX = xTier >= 3.5;
    const highY = yTier >= 3.5;
    if (highX && highY) {
      return {
        key: 'golden',
        code: '高潜',
        short: '变现母本',
        label: intent === 'audit' ? '高潜直发 · 结构稳健' : '变现母本 · 高潜复刻',
        action: '流量钩子与转化信任双高，保住核心结构直接落地或微调发布。',
        tone: 'cta'
      };
    }
    if (highX && !highY) {
      return {
        key: 'traffic_only',
        code: '补转化',
        short: '泛流量废片',
        label: '泛流量高完播 · 转化断层',
        action: '容易让人“笑完/看完划走”，需在前 5 秒加精准筛人与肉眼实证再补低摩擦 CTA。',
        tone: 'hook'
      };
    }
    if (!highX && highY) {
      return {
        key: 'ad_ready',
        code: '改前3s',
        short: '投流潜质',
        label: '高转化潜质 · 自然流钩子偏弱',
        action: '干货/实证够扎实但自然流难破屏，优先重写前 3 秒动作破冰或可直接作精准投流素材。',
        tone: 'body'
      };
    }
    return {
      key: 'rework',
      code: '重改',
      short: '结构硬伤',
      label: '流量与转化双弱 · 建议重构',
      action: '前 3 秒缺阻断、中段缺新证据且缺筛人闭环，建议先按病灶清掉铺垫重写骨架再拍。',
      tone: 'warn'
    };
  }

  /**
   * 5.1 核心评估入口：物理体检灯（纯客观） + 流量X×转化Y双轴 BARS（受平台/受众反转调节）
   */
  function computeViralAudit({
    mode,
    l0Facts,
    audioFacts,
    diagnosis,
    result,
    globalOverrides,
    shotFixesMap,
    liveShell,
    l0Baseline,
    aiRoast,
    evalPlatform = 'douyin',
    evalAudience = 'auto',
    analysisIntent = 'replicate'
  }) {
    const compliance = window.VF.compliance;
    const isLive = mode === 'live';
    const plat = EVAL_PLATFORMS[evalPlatform] || EVAL_PLATFORMS.douyin;
    const audKey = resolveAudienceKey(evalAudience, diagnosis);
    const aud = EVAL_AUDIENCES[audKey] || EVAL_AUDIENCES.general;
    const diag = diagnosis || result?.deepDiagnosis || null;

    // ==================== 一、纯客观物理体检灯（100% 脱离 AI 主观分，零循环污染） ====================
    const firstSegDur = Number(l0Facts?.shotSegments?.[0]?.durSec ?? 3.0);
    const asl = Number(l0Facts?.asl ?? 3.2);
    const hasAudioWave = Boolean(audioFacts?.ok);
    const hasTranscript = Boolean(
      (Array.isArray(audioFacts?.transcript) && audioFacts.transcript.length > 0) ||
        (Array.isArray(audioFacts?.segments) && audioFacts.segments.length > 0) ||
        String(audioFacts?.transcriptText || '').trim().length >= 8
    );
    const hasHardSubs = Boolean(l0Facts?.hasHardSubtitles);
    const isDeafEval = Boolean(l0Facts && !hasTranscript && !hasHardSubs && !isLive);
    const isDeafLive = Boolean(isLive && l0Facts && !hasTranscript && !hasHardSubs && !(result?.scriptGuide?.lines?.length));
    const deafWarning =
      !hasTranscript && !hasHardSubs && (Boolean(l0Facts) || Boolean(audioFacts))
        ? '当前未听原声且未检出硬字幕，语气情绪、口播停顿与 BGM 踩点类判断仅供参考（建议开启本地助手自动转写或拖入 .srt）。'
        : '';

    // 1. 客观合规扫描
    let hitCount = 0;
    let redHits = 0;
    const allCopyParts = [];
    if (isLive && result) {
      allCopyParts.push(
        result.coverAndTitle?.coverText || '',
        ...(result.coverAndTitle?.titleFormulas || []),
        ...(result.scriptGuide?.lines || []).map((l) => l.spokenText || '')
      );
    } else if (result?.publishKit) {
      allCopyParts.push(
        result.publishKit.coverAbTest?.planA?.coverText || '',
        ...(result.publishKit.commentTraps || []).map((c) => c.text || '')
      );
    }
    if (diag?.hook3s?.audio) allCopyParts.push(diag.hook3s.audio);
    const allCopyText = allCopyParts.join(' ');

    if (compliance && allCopyText.trim()) {
      const hits = compliance.scanText(allCopyText);
      hitCount = hits.length;
      redHits = hits.filter((h) => h.level === 'red').length;
    }

    // 2. 客观原创度扫描
    let originalityPct = 60;
    if (compliance && isLive && result?.scriptGuide?.lines?.length) {
      const curTxt = result.scriptGuide.lines.map((l) => l.spokenText || '').join(' ');
      const origTxt = result.scriptGuide.lines.map((l) => l.originalSpokenText || l.spokenText || '').join(' ');
      originalityPct = compliance.evaluateOriginality(origTxt, curTxt).originalityPct;
    } else {
      const filledOv = Object.values(globalOverrides || {}).filter((v) => String(v || '').trim()).length;
      const totalFixes = Object.values(shotFixesMap || {}).reduce((s, set) => s + (set?.size || 0), 0);
      originalityPct = Math.min(96, 56 + filledOv * 12 + Math.min(12, totalFixes * 6));
    }

    // 3. 客观节奏灯（结合受众反转：银发族怕快切，其他群体怕前3s拖沓）
    let paceLightStatus = 'green';
    let paceLightDetail = `首镜 ${firstSegDur.toFixed(1)}s · 平均 ${asl.toFixed(1)}s/镜`;
    if (audKey === 'silver' && asl < 1.8) {
      paceLightStatus = 'yellow';
      paceLightDetail = `平均 ${asl.toFixed(1)}s/镜 偏快，对银发群体易造成认知过载`;
    } else if (firstSegDur > 4.2 || asl > 5.5) {
      paceLightStatus = 'yellow';
      paceLightDetail = `首镜 ${firstSegDur.toFixed(1)}s / 均镜 ${asl.toFixed(1)}s 偏慢，自然流前 3 秒易划走`;
    }

    // 4 盏纯客观物理体检灯（绿/黄/红，严禁混算语义！）
    const physicalLights = [
      {
        key: 'safety',
        status: redHits > 0 ? 'red' : hitCount > 0 ? 'yellow' : 'green',
        title: '敏感/引流词排雷',
        value: hitCount === 0 ? '零命中' : `${hitCount} 处高危`,
        detail: hitCount === 0 ? '标题、封面与台词未触发本地 5 维限流词库' : `检出 ${hitCount} 处限流/引流词（含 ${redHits} 处红线），点红波浪原地替换`,
        action: isLive ? 'goto-script' : 'open-publish'
      },
      {
        key: 'audio',
        status: hasTranscript ? 'green' : hasHardSubs ? 'green' : hasAudioWave ? 'yellow' : 'yellow',
        title: '声画证据完整度',
        value: hasTranscript ? '已获原声逐字稿' : hasHardSubs ? '已采硬字幕' : hasAudioWave ? '仅波形无逐字稿' : '无原声/仅静帧',
        detail: hasTranscript
          ? '已采集带秒数原话与响度停顿，音画证据完整'
          : hasHardSubs
            ? '已采集画面硬字幕，可核对口播原话'
            : '当前缺少原声逐字稿，语气与 BGM 踩点判断已自动降权',
        action: ''
      },
      {
        key: 'pacing',
        status: paceLightStatus,
        title: '客观切镜节奏 (ASL)',
        value: `${asl.toFixed(1)}s/镜`,
        detail: paceLightDetail,
        action: ''
      },
      {
        key: 'originality',
        status: originalityPct >= 55 ? 'green' : originalityPct >= 30 ? 'yellow' : 'red',
        title: '防搬运原创血肉',
        value: `${originalityPct}%`,
        detail: originalityPct >= 55 ? '差异化替换充分，规避同质化消重风险' : '与原片字面重叠偏高，建议填 3 格套壳或换主题改血肉',
        action: isLive ? 'focus-shell' : 'open-swap'
      }
    ];

    // ==================== 二、语义双轴 5 档行为锚定（X 流量力 × Y 转化力） ====================
    const signals = inspectCopySignals(allCopyText + ' ' + (diag?.hook3s?.audio || '') + ' ' + (diag?.hook3s?.contrast || ''));
    const da = diag?.dualAxisEval && typeof diag.dualAxisEval === 'object' ? diag.dualAxisEval : null;
    const sem = aiRoast && typeof aiRoast === 'object' ? aiRoast.semanticScores : null;
    const hasAiRoast = Boolean(
      sem &&
        Number.isFinite(Number(sem.hook)) &&
        Number.isFinite(Number(sem.logic)) &&
        Number.isFinite(Number(sem.antiScroll))
    );

    // 初始 X（流量力 1~5）与 Y（转化力 1~5）：优先用 AI 深度诊断书的 BARS 评估，无则按客观结构信号保守起评（严禁 48/69 高底分泡沫！）
    let baseX = da && Number.isFinite(Number(da.trafficTier)) ? clamp(da.trafficTier, 1, 5, 3) : 2.6;
    let baseY = da && Number.isFinite(Number(da.conversionTier)) ? clamp(da.conversionTier, 1, 5, 3) : 2.4;

    if (!da) {
      if (firstSegDur <= 3.2) baseX += 0.6;
      if (diag?.hook3s?.contrast) baseX += 0.5;
      if (signals.hasProof) baseY += 0.6;
      if (signals.hasFilter) baseY += 0.5;
      if (signals.hasCta || result?.publishKit?.commentTraps?.length) baseY += 0.4;
      if (isLive && liveShell?.pain?.trim()) baseX += 0.4;
      if (isLive && liveShell?.prop?.trim()) baseY += 0.5;
    } else {
      // 用户填 3 格套壳或换主题并清掉限流词后，对转化与可发安全给温和正向反馈
      if (isLive && liveShell?.pain?.trim() && liveShell?.prop?.trim()) baseY = Math.min(5, baseY + 0.3);
      if (redHits > 0) baseY = Math.max(1, baseY - 0.5);
    }

    // 若跑过 AI 毒舌复诊，用毒舌语义校准双轴（纯语义校准，物理不污染语义）
    if (hasAiRoast) {
      const roastX = clamp((Number(sem.hook) * 0.55 + Number(sem.antiScroll) * 0.45) / 20, 1, 5, baseX);
      const roastY = clamp((Number(sem.logic) * 0.65 + Number(sem.antiScroll) * 0.35) / 20, 1, 5, baseY);
      baseX = Number((baseX * 0.35 + roastX * 0.65).toFixed(1));
      baseY = Number((baseY * 0.35 + roastY * 0.65).toFixed(1));
    }

    // 平台冲突标尺 & 受众心理反转动态修正（零费用瞬时生效！）
    const conflictNotes = [];
    let adjX = baseX;
    let adjY = baseY;

    if (plat.key === 'xiaohongshu') {
      if (signals.hardSell) {
        adjY -= 0.7;
        conflictNotes.push('【小红书冲突】检测到强叫卖/逼单话术，双列种草流极易触发硬广防御，建议改为真实体验+避坑清单口吻。');
      }
      if (isLive && !result?.coverAndTitle?.coverText) {
        adjX -= 0.5;
        conflictNotes.push('【小红书冲突】缺少清晰封面大字，双列流点击率（CTR）会明显吃亏。');
      }
    } else if (plat.key === 'channels') {
      if (signals.polarizing) {
        adjX -= 0.6;
        adjY -= 0.5;
        conflictNotes.push('【视频号冲突】含极化/攻击情绪词，熟人社交池怕丢体面不敢点赞转发，建议改为克制真诚口吻。');
      }
    } else if (plat.key === 'bilibili') {
      if (!signals.hasProof && diag?.genreDetected !== 'ai_film') {
        adjY -= 0.5;
        conflictNotes.push('【B 站冲突】缺少硬核实证/分步拆解信号，B 站社区反感情绪注水，建议补充参数或实测过程。');
      }
    } else if (plat.key === 'douyin') {
      if (firstSegDur > 3.8) {
        adjX -= 0.5;
        conflictNotes.push('【抖音冲突】首镜超 3.8 秒才切，单列信息流前 3 秒流失风险偏高。');
      }
    }

    // 受众心理反转修正
    if (audKey === 'urban_skeptic' && signals.hardSell) {
      adjY -= 0.4;
      conflictNotes.push('【受众反转 · 都市高防备】该群体广告防备极高，直白叫卖会秒判智商税，需先给反常识实证降防备。');
    } else if (audKey === 'pro_niche' && !signals.hasProof) {
      adjX -= 0.4;
      conflictNotes.push('【受众反转 · 垂类老手】泛泛铺垫 3 秒即被判水货，必须直接上硬核实测细节或反常识缺陷。');
    } else if (audKey === 'silver' && asl < 1.8) {
      adjX -= 0.6;
      conflictNotes.push('【受众反转 · 银发长辈】当前快切频率过高易造成认知过载，建议放慢至 3.5s+/镜并放大字幕。');
    } else if (audKey === 'mass_value' && signals.jargonCount >= 2) {
      adjY -= 0.4;
      conflictNotes.push('【受众反转 · 下沉实用】检测到过多抽象黑话（如闭环/赋能/SKU），会直接劝退实用型观众，请换成大白话。');
    }

    if (hitCount > 0) {
      adjY -= Math.min(0.8, redHits * 0.45 + (hitCount - redHits) * 0.2);
    }

    const trafficTier = Number(clamp(adjX, 1, 5, 3).toFixed(1));
    const conversionTier = Number(clamp(adjY, 1, 5, 3).toFixed(1));
    const trafficInt = Math.max(1, Math.min(5, Math.round(trafficTier)));
    const conversionInt = Math.max(1, Math.min(5, Math.round(conversionTier)));
    const quadrant = mapQuadrant(trafficTier, conversionTier, analysisIntent);

    // 真实原片初始双轴锚点（绝不伪造 current - 6）
    const baseAxis = l0Baseline?.dualAxis
      ? {
          trafficTier: clamp(l0Baseline.dualAxis.trafficTier, 1, 5, trafficTier),
          conversionTier: clamp(l0Baseline.dualAxis.conversionTier, 1, 5, conversionTier)
        }
      : { trafficTier, conversionTier };

    // 兼容字段（仅作内部历史数据/对比矩阵与导出兼容，前端主 UI 以双轴象限为准）
    const hardScores = {
      hook: Math.round(trafficTier * 20),
      pacing: firstSegDur <= 3.5 && asl <= 4.2 ? 84 : 62,
      visual: hasHardSubs || hasTranscript ? 82 : 66,
      safety: Math.max(20, 100 - redHits * 28 - (hitCount - redHits) * 14),
      originality: originalityPct
    };
    const current = { ...hardScores };
    const baseline = l0Baseline?.hardScores ? { ...l0Baseline.hardScores } : { ...hardScores };
    const totalScore = Math.round((trafficTier * 0.5 + conversionTier * 0.5) * 20);
    const baselineTotal = Math.round((baseAxis.trafficTier * 0.5 + baseAxis.conversionTier * 0.5) * 20);
    const semanticTotal = hasAiRoast
      ? Math.round(Number(sem.hook) * 0.36 + Number(sem.logic) * 0.32 + Number(sem.antiScroll) * 0.32)
      : null;

    // 6 项发布前预飞自检清单
    const checklist = [
      ...physicalLights.map((l) => ({
        ok: l.status === 'green',
        status: l.status,
        title: `${l.title}（${l.value}）`,
        detail: l.detail,
        action: l.action
      })),
      {
        ok: Boolean(result?.publishKit?.commentTraps?.length),
        status: result?.publishKit?.commentTraps?.length ? 'green' : 'yellow',
        title: '评论区首评互动埋雷',
        detail: '发后 3 分钟抢占首评拉动自然互动与问题承接',
        action: 'open-publish'
      },
      {
        ok: Boolean(isLive ? result?.coverAndTitle?.coverText : result?.visualDna?.consistencyAnchor),
        status: (isLive ? result?.coverAndTitle?.coverText : result?.visualDna?.consistencyAnchor) ? 'green' : 'yellow',
        title: isLive ? '9:16 封面大字与 22% 底部禁区' : '跨镜主角与画风一致性锁定',
        detail: isLive ? '已在安全区预览核对遮挡红线' : '首帧母图锚点与 4 平台方言编译已就绪',
        action: isLive ? 'open-cover' : 'goto-dna'
      }
    ];

    return {
      // 5.1 核心评估输出
      physicalLights,
      deafWarning,
      isDeaf: Boolean(deafWarning || isDeafEval || isDeafLive),
      evalPlatform: plat.key,
      evalPlatformMeta: plat,
      evalAudience: audKey,
      evalAudienceSelected: evalAudience || 'auto',
      evalAudienceMeta: aud,
      analysisIntent,
      conflictNotes,
      dualAxis: {
        trafficTier,
        conversionTier,
        trafficInt,
        conversionInt,
        trafficLabel: BARS_TRAFFIC_LABELS[trafficInt],
        conversionLabel: BARS_CONV_LABELS[conversionInt],
        trafficReason: da?.trafficReason || '',
        conversionReason: da?.conversionReason || '',
        wildBonusNote: da?.wildBonusNote || '',
        baseline: baseAxis,
        quadrant
      },
      // 向后兼容字段
      totalScore,
      grade: { code: quadrant.code, label: quadrant.short, tone: quadrant.tone },
      current,
      baseline,
      hardScores,
      hardTotal: Math.round((hardScores.hook + hardScores.pacing + hardScores.safety + hardScores.originality) / 4),
      semanticTotal,
      baselineTotal,
      deltaFromBaseline: totalScore - baselineTotal,
      scoreMode: hasAiRoast ? 'hybrid' : da ? 'bars' : 'local',
      isInitialBaseline: !l0Baseline,
      hitCount,
      checklist,
      aiRoast: hasAiRoast ? aiRoast : null
    };
  }

  /**
   * 绘制「流量力 X × 转化力 Y 双轴 5 档 BARS 四象限坐标图 SVG」（宽画布零裁切）
   */
  function renderQuadrantSvg(audit) {
    const ax = audit?.dualAxis || { trafficTier: 3, conversionTier: 3, baseline: { trafficTier: 3, conversionTier: 3 } };
    const W = 280;
    const H = 236;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toX = (t) => padL + ((clamp(t, 1, 5, 3) - 1) / 4) * plotW;
    const toY = (t) => padT + plotH - ((clamp(t, 1, 5, 3) - 1) / 4) * plotH;

    // 分界线设在 3.5 档
    const midX = toX(3.5);
    const midY = toY(3.5);
    const curX = toX(ax.trafficTier);
    const curY = toY(ax.conversionTier);
    const baseX = toX(ax.baseline?.trafficTier ?? ax.trafficTier);
    const baseY = toY(ax.baseline?.conversionTier ?? ax.conversionTier);
    const moved = Math.hypot(curX - baseX, curY - baseY) > 4;

    return `
      <svg class="vf-radar-svg vf-quad-svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:272px;height:auto;overflow:visible" aria-label="流量力与转化力双轴四象限评估图">
        <!-- 四象限柔和语义底区 -->
        <rect x="${midX.toFixed(1)}" y="${padT}" width="${(padL + plotW - midX).toFixed(1)}" height="${(midY - padT).toFixed(1)}" fill="var(--sem-cta-soft)" rx="4"/>
        <rect x="${padL}" y="${padT}" width="${(midX - padL).toFixed(1)}" height="${(midY - padT).toFixed(1)}" fill="var(--sem-body-soft)" rx="4"/>
        <rect x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" width="${(padL + plotW - midX).toFixed(1)}" height="${(padT + plotH - midY).toFixed(1)}" fill="var(--sem-hook-soft)" rx="4"/>
        <rect x="${padL}" y="${midY.toFixed(1)}" width="${(midX - padL).toFixed(1)}" height="${(padT + plotH - midY).toFixed(1)}" fill="var(--bg-card)" opacity="0.6" rx="4"/>

        <!-- 外框与象限分割虚线 -->
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="none" stroke="var(--line-2)" stroke-width="1" rx="6"/>
        <line x1="${midX.toFixed(1)}" y1="${padT}" x2="${midX.toFixed(1)}" y2="${padT + plotH}" stroke="var(--line-2)" stroke-width="1" stroke-dasharray="3 3"/>
        <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${padL + plotW}" y2="${midY.toFixed(1)}" stroke="var(--line-2)" stroke-width="1" stroke-dasharray="3 3"/>

        <!-- 象限语义文字 -->
        <text x="${(midX + (padL + plotW - midX) / 2).toFixed(1)}" y="${padT + 14}" text-anchor="middle" fill="var(--sem-cta)" font-size="10" font-weight="700">变现母本</text>
        <text x="${(padL + (midX - padL) / 2).toFixed(1)}" y="${padT + 14}" text-anchor="middle" fill="var(--sem-body)" font-size="10" font-weight="700">投流潜质</text>
        <text x="${(midX + (padL + plotW - midX) / 2).toFixed(1)}" y="${padT + plotH - 7}" text-anchor="middle" fill="var(--sem-hook)" font-size="10" font-weight="700">泛流量废片</text>
        <text x="${(padL + (midX - padL) / 2).toFixed(1)}" y="${padT + plotH - 7}" text-anchor="middle" fill="var(--text-3)" font-size="10" font-weight="600">结构硬伤</text>

        <!-- 坐标刻度 1~5 -->
        ${[1, 2, 3, 4, 5]
          .map(
            (n) => `
          <text x="${toX(n).toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" fill="var(--text-3)" font-size="9.5" font-weight="600">${n}</text>
          <text x="${padL - 8}" y="${(toY(n) + 3).toFixed(1)}" text-anchor="end" fill="var(--text-3)" font-size="9.5" font-weight="600">${n}</text>`
          )
          .join('')}

        <!-- 坐标轴标题 -->
        <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="var(--text-2)" font-size="10.5" font-weight="700">X 流量力（钩子 / 节奏 / 互动欲）→</text>
        <text x="11" y="${(padT + plotH / 2).toFixed(1)}" text-anchor="middle" fill="var(--text-2)" font-size="10.5" font-weight="700" transform="rotate(-90 11 ${(padT + plotH / 2).toFixed(1)})">Y 转化力 →</text>

        <!-- 原片初始锚点与位移连线 -->
        ${
          moved
            ? `<line x1="${baseX.toFixed(1)}" y1="${baseY.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${curY.toFixed(1)}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2" opacity="0.75"/>
               <circle cx="${baseX.toFixed(1)}" cy="${baseY.toFixed(1)}" r="4.5" fill="var(--bg-card)" stroke="var(--text-3)" stroke-width="1.6"/>`
            : ''
        }

        <!-- 当前实测位置高光点 -->
        <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="10" fill="var(--accent-soft)"/>
        <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="5.5" fill="var(--accent)" stroke="var(--bg-card)" stroke-width="2"/>
      </svg>`;
  }

  /**
   * 4 平台一键分发改写器
   */
  function buildMultiPlatformPack({ mode, result, l0Facts, sourceTitle, aiPacks }) {
    const pk = result?.publishKit || {};
    const coverText = result?.coverAndTitle?.coverText || pk.coverAbTest?.planA?.coverText || sourceTitle || '爆款同款复刻';
    const baseTitle =
      result?.coverAndTitle?.titleFormulas?.[0] ||
      result?.meta?.summary ||
      `${coverText} · 保姆级复刻拆解`;
    const firstComment = pk.commentTraps?.[0]?.text || '把核心细节放评论区置顶了，照着做卡在哪一步直接留言！';
    const tagsAll = [...(pk.tagMatrix?.broad || []), ...(pk.tagMatrix?.niche || []), ...(pk.tagMatrix?.longTail || [])];
    const tagsLine = tagsAll.slice(0, 6).join(' ');

    const lines = result?.scriptGuide?.lines || [];
    const shots = result?.shots || result?.filmingGuide?.shots || [];
    const keyPoints =
      mode === 'live' && lines.length
        ? lines.map((l, i) => `${i + 1}. ${l.section}：${(l.spokenText || '').replace(/[【】]/g, '').slice(0, 34)}`).join('\n')
        : shots.map((s, i) => `${i + 1}. ${s.shotNo}（${s.duration}）：${(s.subjectAction || s.visual || '').slice(0, 32)}`).join('\n');

    const biliChapters = (l0Facts?.shotSegments || []).length
      ? l0Facts.shotSegments
          .map((seg, i) => `${window.VF.media.formatTimestamp(seg.startSec)} ${shots[i]?.role || shots[i]?.shotNo || `段落 ${i + 1}`}`)
          .join('\n')
      : shots.map((s, i) => `00:${String(i * 4).padStart(2, '0')} ${s.role || s.shotNo}`).join('\n');

    const defaults = {
      douyin: {
        name: '抖音',
        badge: '短平快强钩子',
        title: `${baseTitle.slice(0, 36)}`,
        body: `${coverText}\n${tagsLine}`,
        comment: firstComment,
        tip: '抖音重前 3 秒完播与评论率：标题越短越不挡画面，发后 3 分钟抢占置顶首评。'
      },
      xiaohongshu: {
        name: '小红书',
        badge: '痛点笔记+搜索流',
        title: `${coverText}｜普通人照着做真的稳`,
        body: `整理了一套直接抄作业的保姆级步骤，零基础也能一次跑通：\n\n${keyPoints}\n\n建议先点赞收藏，免得想拍的时候划走找不到！\n\n${tagsAll.slice(0, 8).join(' ')}`,
        comment: '想要对应参数模板或卡在哪一步的姐妹，评论区敲 1 我逐条回复～',
        tip: '小红书重封面点击率与搜索长尾词：正文拆成清晰清单体，收藏率翻倍。'
      },
      channels: {
        name: '微信视频号',
        badge: '熟人社交+转发推荐',
        title: `${baseTitle.slice(0, 32)}，值得存下来慢慢看`,
        body: `很多人花冤枉钱其实都没抓到重点，把核心几步拆成大白话分享给大家：\n${keyPoints}\n觉得实用顺手转发给身边正需要的朋友！\n${tagsAll.slice(0, 4).join(' ')}`,
        comment: '大家平时做这一块最头疼哪一步？欢迎在评论区聊聊你的经验。',
        tip: '视频号最吃「点赞推荐给微信好友」与转发：口吻真诚克制、少营销感更容易破圈。'
      },
      bilibili: {
        name: 'B 站',
        badge: '硬核干货+章节目录',
        title: `【保姆级拆解】${baseTitle.slice(0, 42)}（附分镜与参数清单）`,
        body: `本期把整条爆款的节奏、光影与实操步骤逐镜拆透，新手直接抄作业：\n\n【章节空降】\n${biliChapters}\n\n觉得有干货记得一键三连支持一下！\n${tagsLine}`,
        comment: '本片核心参数与避坑细节已按时间轴标在简介里，欢迎弹幕补充你的实战经验！',
        tip: 'B 站观众偏爱有逻辑、有章节空降的实在内容，带上真实时间轴目录完播与投币率显著提升。'
      }
    };

    if (!aiPacks || typeof aiPacks !== 'object') return defaults;
    const merged = {};
    for (const k of Object.keys(defaults)) {
      const ai = aiPacks[k];
      merged[k] =
        ai && (ai.title || ai.body)
          ? {
              ...defaults[k],
              ...ai,
              title: ai.title || defaults[k].title,
              body: ai.body || defaults[k].body,
              comment: ai.comment || defaults[k].comment,
              tip: ai.tip || defaults[k].tip,
              aiRewritten: true
            }
          : defaults[k];
    }
    return merged;
  }

  function renderRoastSectionHtml(roast, roastLoading, ico) {
    const hasRoast = Boolean(roast && typeof roast === 'object' && (roast.summary || roast.roastFixes?.length || roast.semanticScores));
    const sem = roast?.semanticScores || {};
    const fixes = Array.isArray(roast?.roastFixes) ? roast.roastFixes : [];

    let bodyHtml = '';
    if (roastLoading) {
      bodyHtml = `
        <div class="vf-well" style="display:flex;align-items:center;gap:10px;padding:14px 12px">
          <span class="vf-status-dot running"></span>
          <div style="font-size:12.5px;color:var(--text-2)">
            <strong style="color:var(--text-1);display:block">AI 毒舌审片官正在做去画质反事实审片...</strong>
            <span>纯文本极速复诊（≤450 tokens），直抓劝退秒点与逐句手术刀改写</span>
          </div>
        </div>`;
    } else if (hasRoast) {
      const dropSec = Number.isFinite(Number(roast.dropOffSec)) ? Number(roast.dropOffSec).toFixed(1) : '--';
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="vf-chip hook tnum">钩子穿透 ${esc(sem.hook ?? '--')}</span>
              <span class="vf-chip body tnum">逻辑实证 ${esc(sem.logic ?? '--')}</span>
              <span class="vf-chip cta tnum">防划走力 ${esc(sem.antiScroll ?? '--')}</span>
            </div>
            <span style="font-size:11.5px;color:var(--text-3)">已校准上方双轴四象限（不污染物理体检灯）</span>
          </div>

          ${
            roast.summary
              ? `<div class="vf-well" style="padding:9px 12px;font-size:12.5px;line-height:1.55;color:var(--text-1)">
                  <strong>毒舌总评：</strong>${esc(roast.summary)}
                </div>`
              : ''
          }

          <div class="vf-well" style="padding:10px 12px;background:var(--sem-danger-soft);border:1px solid var(--sem-danger-line, var(--line-2));display:flex;align-items:flex-start;gap:9px">
            <span style="margin-top:2px;color:var(--sem-danger);flex-shrink:0">${ico('alert', 15)}</span>
            <div style="font-size:12.5px;line-height:1.5">
              <strong class="tnum" style="color:var(--sem-danger)">高危划走节点 · 第 ${esc(dropSec)} 秒</strong>
              <div style="color:var(--text-1);margin-top:2px">${esc(roast.dropOffReason || '此处节奏偏平或无实质增量，路人手指极易划走')}</div>
            </div>
          </div>

          ${
            fixes.length
              ? `<div style="display:flex;flex-direction:column;gap:8px">
                  <strong style="font-size:12px;color:var(--text-2)">逐句手术刀改写（点击原地替换，支持 Ctrl+Z 撤销）</strong>
                  ${fixes
                    .map(
                      (fx, idx) => `
                    <div class="vf-diff-card" style="padding:10px 12px;gap:6px">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <span class="vf-chip accent tnum" style="font-size:11px;padding:1px 7px">第 ${Number(fx.lineIdx ?? idx) + 1} 项</span>
                          <span style="font-size:12px;font-weight:700;color:var(--sem-hook)">${esc(fx.flaw)}</span>
                        </div>
                        <button type="button" class="vf-btn primary sm" data-apply-roast-fix="${idx}" data-roast-line-idx="${Number(fx.lineIdx ?? idx)}" style="height:26px;font-size:11.5px">
                          ${ico('check', 12)} 一键原地替换
                        </button>
                      </div>
                      ${fx.targetText ? `<div class="vf-diff-before">${esc(fx.targetText)}</div>` : ''}
                      <div class="vf-diff-after">${esc(fx.rewrite)}</div>
                    </div>`
                    )
                    .join('')}
                </div>`
              : `<div class="vf-well" style="font-size:12px;color:var(--text-3)">当前成稿未检出必须大改的硬伤句。</div>`
          }
        </div>`;
    } else {
      bodyHtml = `
        <div class="vf-well" style="padding:9px 12px;font-size:12.5px;color:var(--text-2);line-height:1.5">
          点右上「启动 AI 毒舌复诊」（纯文本 ≤450 tokens），按所选平台与受众语境做去画质反事实审片，直抓最易划走秒点并给逐句重写。
        </div>`;
    }

    return `
      <div style="margin-top:2px;padding-top:10px;border-top:1px solid var(--line-1);display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:7px">
            <span class="vf-ico-badge" style="width:24px;height:24px">${ico('doctor', 13)}</span>
            <strong style="font-size:13.5px">AI 毒舌语义复诊（反舔狗 · 仅校准双轴）</strong>
          </div>
          <button type="button" class="vf-btn ${hasRoast ? 'secondary' : 'primary'} sm" id="btn-run-roast-audit" ${roastLoading ? 'disabled' : ''}>
            ${ico('spark', 12)} ${roastLoading ? '审片官挑刺中...' : hasRoast ? '重新毒舌复诊' : '启动 AI 毒舌复诊'}
          </button>
        </div>
        ${bodyHtml}
      </div>`;
  }

  /**
   * 宽模态（680px）物理体检灯 + 流量X×转化Y双轴 BARS 四象限 + 2 键平台/受众瞬时纠偏 + AI 毒舌复诊
   */
  function renderAuditModalHtml(audit, aiRoast, roastLoading) {
    const ico = window.VF.icon || (() => '');
    const activeRoast = aiRoast !== undefined ? aiRoast : audit?.aiRoast || null;
    const ax = audit.dualAxis;
    const q = ax.quadrant;
    const lightColor = (st) => (st === 'green' ? 'var(--sem-cta)' : st === 'red' ? 'var(--sem-danger)' : 'var(--sem-hook)');

    return `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div>
          <h3 style="font-size:16.5px;font-weight:800">物理体检灯 &amp; 流量×转化双轴评估</h3>
          <p style="font-size:12px;color:var(--text-3)">
            物理实测与语义双轴严格解耦（已废除易误判的单一总分）；切换下方平台或受众语境，零费用瞬时重算适配度
          </p>
        </div>
        <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
      </div>

      <!-- 2 键瞬时纠偏条（平台 + 受众语境） -->
      <div class="vf-eval-bar">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span style="font-size:11.5px;font-weight:700;color:var(--text-3)">投放平台</span>
          <div class="vf-seg">
            ${Object.values(EVAL_PLATFORMS)
              .map(
                (p) => `
              <button type="button" class="vf-seg-btn ${audit.evalPlatform === p.key ? 'active' : ''}" data-eval-platform="${p.key}" style="height:24px;padding:0 8px;font-size:11.5px">${esc(p.short)}</button>`
              )
              .join('')}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <span style="font-size:11.5px;font-weight:700;color:var(--text-3)">受众语境</span>
          <select class="vf-select" data-eval-audience style="width:auto;height:28px;padding:0 8px;font-size:12px;font-weight:600">
            ${Object.values(EVAL_AUDIENCES)
              .map(
                (a) => `<option value="${a.key}" ${audit.evalAudienceSelected === a.key ? 'selected' : ''}>${a.key === 'auto' ? `自动反推 (${esc(audit.evalAudienceMeta.short)})` : esc(a.label)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      ${
        audit.deafWarning
          ? `<div class="vf-inline-banner" style="padding:8px 12px;font-size:12px;background:var(--sem-hook-soft);border-color:rgba(217,119,6,0.35)">
              <span><strong>未听原声降权提示：</strong>${esc(audit.deafWarning)}</span>
            </div>`
          : ''
      }

      <div style="display:grid;grid-template-columns:284px 1fr;gap:12px;align-items:start" class="vf-audit-grid">
        <div class="vf-well" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px">
          ${renderQuadrantSvg(audit)}
          <span class="vf-chip ${q.tone}" style="font-size:12px;font-weight:700">${esc(q.label)}</span>
          <div style="width:100%;display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--text-2);padding:6px 8px;border-radius:8px;background:var(--bg-card)">
            <div class="tnum"><strong>X 流量力：</strong>${esc(ax.trafficLabel)}</div>
            <div class="tnum"><strong>Y 转化力：</strong>${esc(ax.conversionLabel)}</div>
            <div style="color:var(--text-3);margin-top:2px;line-height:1.45">${esc(q.action)}</div>
          </div>
          ${
            ax.wildBonusNote
              ? `<div style="width:100%;font-size:11px;color:var(--sem-cta);background:var(--sem-cta-soft);padding:6px 8px;border-radius:8px;line-height:1.45">
                  <strong>反学院派保护：</strong>${esc(ax.wildBonusNote)}
                </div>`
              : ''
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <strong style="font-size:12.5px;color:var(--text-2)">客观物理体检灯（严禁与语义混算）</strong>
            <span class="vf-ev-tag is-fact">端侧实锤</span>
          </div>
          ${audit.checklist
            .map(
              (c) => `
            <div class="vf-well" style="padding:6px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div style="display:flex;align-items:flex-start;gap:8px">
                <span class="vf-light-dot" style="background:${lightColor(c.status || (c.ok ? 'green' : 'yellow'))};margin-top:5px"></span>
                <div>
                  <div style="font-size:12.5px;font-weight:700">${esc(c.title)}</div>
                  <div style="font-size:11.5px;color:var(--text-3)">${esc(c.detail)}</div>
                </div>
              </div>
              ${!c.ok && c.action ? `<button type="button" class="vf-btn secondary sm" data-audit-action="${c.action}" style="height:26px;font-size:11.5px">去优化</button>` : ''}
            </div>`
            )
            .join('')}

          ${
            audit.conflictNotes.length
              ? `<div class="vf-well" style="padding:8px 10px;background:var(--sem-hook-soft);display:flex;flex-direction:column;gap:4px">
                  <strong style="font-size:11.5px;color:var(--sem-hook)">平台冲突与受众心理反转提醒</strong>
                  ${audit.conflictNotes.map((n) => `<div style="font-size:11.5px;color:var(--text-1);line-height:1.45">${esc(n)}</div>`).join('')}
                </div>`
              : `<div class="vf-well" style="padding:7px 10px;font-size:11.5px;color:var(--text-3);line-height:1.45">
                  <strong>${esc(audit.evalPlatformMeta.label)}规则生效中：</strong>${esc(audit.evalPlatformMeta.conflictRule)}
                </div>`
          }
        </div>
      </div>

      ${renderRoastSectionHtml(activeRoast, Boolean(roastLoading), ico)}

      <div style="font-size:11px;color:var(--text-3);text-align:center;padding-top:4px;border-top:1px solid var(--line-1)">
        评估边界声明：仅针对内容本体结构与视听心理因果诊断，不含账号隐形权重、热点时效与付费投流（DOU+/千川）变量。
      </div>`;
  }

  window.VF.viralScore = {
    EVAL_PLATFORMS,
    EVAL_AUDIENCES,
    computeViralAudit,
    renderQuadrantSvg,
    renderRadarSvg: renderQuadrantSvg, // 向后兼容别名
    buildMultiPlatformPack,
    renderAuditModalHtml
  };
})();

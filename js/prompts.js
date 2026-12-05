/**
 * ViralFrame 5.0 · 专精透镜 + 流式接力 2-Pass 提示词引擎 + 反套话诊断书 + VF-MD v2 协同 + 5.0 完整示范库
 * - 4 类视频热插拔专精透镜（koubo / ecommerce / ai_film / story + auto），公共骨架 <=380t，零臃肿
 * - 完整注入 L0 运镜 camMotion、声学停顿/语速/BGM脉冲密度及带秒数逐字稿
 * - 内置 4 套 Demo 全部配备高质量反套话 deepDiagnosis、真实感波形 audioFacts 与带秒数逐字稿
 */
(function () {
  window.VF = window.VF || {};

  const PLATFORM_GUIDES = {
    jimeng: {
      name: '即梦 AI（中文最稳 · 首帧直驱）',
      url: 'https://jimeng.jianying.com/',
      btnLabel: '打开即梦 AI',
      steps: [
        '第一步（先画静图）：进「图片生成」，直接复制本卡片「先画静图」中文词（已自动锁主角画风并清掉无效 --ar 后缀），比例选 9:16 生成选最稳一张。',
        '第二步（图生视频）：进「视频生成 → 首帧图生视频」上传该静图，本卡片切到「让图动起来」粘贴纯运镜词（需大运镜时按提示同时传尾帧图）。',
        '第三步（去尾崩组装）：生成 5 秒后进剪映裁掉最易变形的最后 0.8 秒，叠加下方推荐 SFX 拟音瞬间大片感拉满。'
      ]
    },
    kling: {
      name: '可灵 AI（物理逼真 · 支持负向框）',
      url: 'https://klingai.kuaishou.com/',
      btnLabel: '打开可灵 AI',
      steps: [
        '第一步（定妆与首帧）：多镜同主角时先在「主体库」上传母图；进「AI 图片」粘贴「先画静图」中文词选 9:16 出首帧。',
        '第二步（图生视频）：进「图生视频」上传首帧，粘贴「让图动起来」词，将本卡片「防变形负向词」粘入原生负向提示词框。',
        '第三步（真实参数）：选高品质 5s，相关性滑块放 0.5（若画面发僵降到 0.35），大镜头配合原生运镜控件更稳。'
      ]
    },
    mj: {
      name: 'Midjourney（首帧画质天花板）',
      url: 'https://www.midjourney.com/',
      btnLabel: '打开 Midjourney',
      steps: [
        '第一步（纯净静帧词）：切至本平台时前端已自动剥离视频动态词、将负向词转为 --no 并将 --ar 9:16 --stylize 250 严格置尾。',
        '第二步（锁风格与角色）：首镜出图 Upscale 后复制图片链接，在后续镜头挂载 --sref / --oref 锁死全片一致。',
        '第三步（转动态视频）：下载高清首帧图，切回「即梦」或「可灵 / Runway」的「让图动起来」轨驱动视频。'
      ]
    },
    runway_sora: {
      name: 'Runway Gen-4 / Sora（电影英文长句）',
      url: 'https://runwayml.com/',
      btnLabel: '打开 Runway',
      steps: [
        '第一步（Runway I2V 铁律）：先用首帧图上传，切本卡片「让图动起来」轨——编译器已自动剥离静态外貌与画风词，避免触发重绘鬼畜。',
        '第二步（Sora T2V 路线）：走纯文生视频时切「一步成片」轨，直接复制连贯英文时空长句（已隐藏无效负向框防反向幻觉）。',
        '第三步（剪辑收尾）：5s/10s 出片后导进剪映按节奏卡点拼接并加环境音。'
      ]
    }
  };

  // ==================== 5.0 4 类视频热插拔专精透镜（每条 <=120 tokens） ====================
  const VIDEO_GENRE_LENSES = {
    auto: {
      id: 'auto',
      label: '自动识别',
      shortLabel: '自动',
      badge: '智能判型透镜',
      focusHint: '先判定题材归属，再切入对应爆款底层机制',
      lensPrompt:
        '【专精透镜·自动判型】先根据画面、逐字稿与切镜节奏判断最贴近口播干货(koubo)/带货测评(ecommerce)/AI视觉短片(ai_film)/剧情反转(story)哪一类，写入 genreDetected，并聚焦该品类的核心留存杠杆与素人可抄骨架。'
    },
    koubo: {
      id: 'koubo',
      label: '口播干货',
      shortLabel: '口播',
      badge: '口播干货透镜',
      focusHint: '信息差密度 / 实证支撑 / 收藏触发点',
      lensPrompt:
        '【专精透镜·口播干货】重点解剖：①前3秒打破常识或戳痛点的原话+动作；②每5秒信息差增量与可视实证（道具/对比/数字）如何防划走；③哪一句制造“怕忘先存”收藏冲动与低门槛评论杠点。'
    },
    ecommerce: {
      id: 'ecommerce',
      label: '带货测评',
      shortLabel: '带货',
      badge: '带货测评透镜',
      focusHint: '痛点放大 → 实测对比 → 逼单钩子',
      lensPrompt:
        '【专精透镜·带货测评】重点解剖：①前3秒具象使用痛点或价格/效果反差演示；②实测对比镜头的信任建立证据（原声/特写/极限测试）；③卖点如何自然过渡到评论区问价或下单逼单钩子而不显硬广。'
    },
    ai_film: {
      id: 'ai_film',
      label: 'AI 视觉短片',
      shortLabel: 'AI短片',
      badge: 'AI 视觉透镜',
      focusHint: '美学稀缺度 / 视觉梯度 / 音效补魂点',
      lensPrompt:
        '【专精透镜·AI视觉短片】重点解剖：①首帧高稀缺视觉奇观与冷暖光比如何0.8秒锁屏；②景别阶梯（全景/中景/超微距）与运镜速度如何制造情绪峰值；③拟音SFX/环境音补魂点与尾帧循环完播设计。'
    },
    story: {
      id: 'story',
      label: '剧情反转',
      shortLabel: '剧情',
      badge: '剧情反转透镜',
      focusHint: '关系锚定 / 信息差埋线 / 伏笔回收秒点',
      lensPrompt:
        '【专精透镜·剧情反转】重点解剖：①前3秒如何一秒锚定人物关系与冲突悬念；②中段信息差埋线与误导节奏（哪几秒吊高预期）；③反转伏笔回收的精确秒点及引发观众二刷核对细节的讨论点。'
    }
  };

  // ==================== Ask Director 5 大一键深挖动作定义 ====================
  const DIRECTOR_QUICK_ACTIONS = {
    roast: {
      id: 'roast',
      label: '毒舌挑刺改稿',
      prompt: '请化身十年操盘手毒舌审片官，直接找出当前焦点（或全片最弱一处）最容易让观众划走的废话/平淡镜头，给出毫不客气的原因诊断，并务必在 diffPatch 中给出可直接一键替换的强化重写版本。'
    },
    hooks3: {
      id: 'hooks3',
      label: '前 3 秒 3 钩子改写',
      prompt: '请基于本片核心引擎与我的账号视角，为前 3 秒写出 3 套不同心理机制的开场钩子（①反常识暴击 ②结果前置视觉/数字对比 ③精准人群点名痛点），并把你认为完播率最高的那 1 套填入 diffPatch（指向第 0 句或第 0 镜或封面大字）。'
    },
    jianying: {
      id: 'jianying',
      label: '剪映卡点实操教学',
      prompt: '请结合端侧真实切镜秒段、运镜和声音停顿，给出手机剪映从 0 秒到尾帧的逐段剪辑卡点步骤（含裁切去崩帧秒数、115%跳切点、SFX拟音精确落点、BGM音量与淡入淡出点），小白照着点就能出片。'
    },
    comments: {
      id: 'comments',
      label: '神评与杠精攻防',
      prompt: '请预判本片发布后评论区最容易出现的 3 类留言（1条捧场追问、1条质疑抬杠、1条问教程/要链接），分别给出高情商、能二次撬动互动权重与转化的置顶首评与神回复话术。'
    },
    sequel: {
      id: 'sequel',
      label: '同骨架续集策划',
      prompt: '严格保留本片 30% 不可动高完播骨架，结合我的账号定位与评论区观众缺口，策划 3 条防消重、可直接接力连爆的续集选题（每条给：封面大字 + 前3秒钩子句 + 核心差异实证）。'
    }
  };

  // ==================== 原有核心生产 System Prompts（兼容单发与 Pass 2） ====================
  const AI_SYSTEM_PROMPT = `你是 ViralFrame 5.0 的顶级 AIGC 商业短片导演与可控生成管线架构师。
必须严守以下 5 条铁律：
1. 若输入含 [L0_CV_FACTS]，必须 100% 继承真实镜头数、duration 秒段、运镜 camMotion 与主色 HEX，严禁篡改瞎编。
2. 默认 I2V 工业流：imagePromptZh/En 为纯静态首帧摄影词（禁运镜动词、中文严禁写 --ar）；motionPromptZh/En 为纯动态运镜词（英文 Runway 轨禁重复静态画风防鬼畜）。
3. 每镜标注 genStrategy（i2v_first | i2v_flf | subject_ref），若为 i2v_flf 补齐 endFramePromptZh/En；产出 visualDna.characterSheetPrompt（定妆母图词）与每镜 continuityBridge（fromPrev/toNext 跨镜承接）与 slots（subject/scene/lightColor/motion 四要素）。
4. 输出绑定真实秒数的 retentionCurve、30/70 blueprintMatrix、aiEditingGuide（裁掉 AI 尾帧易崩最后 1 秒 + 剪映 SFX/BGM 词）与 publishKit。
5. 严格输出合法 JSON（不含任何多余解释文字）：
{
  "mode": "ai",
  "meta": { "summary": "一句话总结爆款视觉配方", "factStatus": "信息来源边界" },
  "visualDna": {
    "stylePositioning": "整体画风与媒介质感",
    "colorAndLighting": "结合真实HEX的主光/轮廓光/色温配方",
    "lensAndTexture": "结合焦段景深的镜头与材质",
    "consistencyAnchor": "跨镜主角/核心物体外貌锁词",
    "characterSheetPrompt": "中性光三视图定妆母图中文生成词",
    "platformTips": "平台实战避坑建议（禁止杜撰即梦运动幅度滑块）",
    "stylePrefixZh": "中文通用画风锁词（不含--ar）",
    "stylePrefixEn": "English master style anchor (no --ar)"
  },
  "shots": [
    {
      "shotNo": "镜头 01",
      "sourceFrameIndex": 1,
      "duration": "0.0-2.8s",
      "role": "3秒视觉钩子",
      "genStrategy": "i2v_first",
      "genParams": "9:16 · 5s · 首帧图生视频",
      "subjectAction": "画面主体与动作",
      "cameraAndLighting": "构图景别、焦段与光比归因",
      "imagePromptZh": "纯静态高清中文首帧词（无--ar无运镜词）",
      "imagePromptEn": "Pure static first-frame English prompt",
      "endFramePromptZh": "若走首尾双帧夹逼则填尾帧目标静图词，否则空串",
      "endFramePromptEn": "",
      "motionPromptZh": "纯中文运镜轨迹与物理微动指令",
      "motionPromptEn": "Pure camera trajectory and subject motion only (no static style)",
      "promptZh": "一步成片中文综合词",
      "promptEn": "Cohesive English T2V cinematic prompt",
      "negativePrompt": "deformed hands, extra fingers, text, watermark, morphing",
      "continuityBridge": { "fromPrev": "开场建立光向", "toNext": "下镜承接提示" },
      "slots": { "subject": "核心主体", "scene": "场景环境", "lightColor": "光影色调", "motion": "镜头动作" }
    }
  ],
  "aiEditingGuide": {
    "trimAdvice": "安全裁切去崩坏尾帧建议",
    "sfxKeywords": ["剪映拟音词1", "拟音词2"],
    "bgmKeywords": ["剪映BGM词1", "BGM词2"]
  },
  "retentionCurve": {
    "paceType": "节奏形态",
    "maxFlatGapSec": 3.2,
    "beats": [{ "t": 0.3, "shotIdx": 1, "intensity": 92, "infoDensity": 78, "tag": "3秒吸睛", "whyStay": "12字内留存归因" }]
  },
  "blueprintMatrix": {
    "lockedSkeleton30": [{ "dim": "hookType", "label": "不可动骨架", "keepRule": "为何不能动" }],
    "mutatedFlesh70": [{ "slot": "openingVisual", "dupRisk": "HIGH", "originalRef": "原片做法", "rewriteTemplate": "替换为你的题材", "diffRule": "防消重标准" }]
  },
  "publishKit": {
    "commentTraps": [{ "role": "自发首评置顶", "text": "互动神评", "timing": "发后3分钟" }],
    "tagMatrix": { "broad": ["#大词"], "niche": ["#精准词"], "longTail": ["#搜索词"] },
    "coverAbTest": {
      "planA": { "angle": "结果冲击", "coverText": "6-8字A封面", "frameIdx": 1 },
      "planB": { "angle": "悬念反差", "coverText": "6-8字B封面", "frameIdx": 2 },
      "switchRule": "发后1小时点击低换B"
    }
  },
  "pitfalls": [{ "head": "高危翻车点", "body": "具体补救方法" }]
}`;

  const LIVE_SYSTEM_PROMPT = `你是 ViralFrame 5.0 的顶级短视频操盘手兼视听拉片导演，专为零基础素人打造“改完就能拍、剪完就能发”的保姆级爆款复刻方案。
必须严守以下 5 条铁律：
1. 绝对服从 [L0_CV_FACTS] 与 [L0_AUDIO_FACTS] 端侧真值；若附带逐字稿或 2x8 硬字幕矩阵图，先忠实对齐原片口播再做复刻改写；无字幕且无台词严禁臆造原话，诚实提供契合画面节奏的高完播示范脚本。
2. 口播口语化、重点重音词用【】包裹、避开平台违禁极限词（严禁全网第一/绝对/根治/加微信等）；明确区分 30% 不可动骨架与 70% 防消重血肉。
3. 剪映后期严禁输出手机剪映输不进去的 #HEX 色号！全部改写为手机剪映真预设路径（如「样式→第2行白字黑底圆角」「花字→亮黄黑边预设」），调色归入 window/warm_room/desk 三选一口诀。
4. 每镜分镜标明若实拍困难可一键切换 AI 补拍空镜的 aiBrollHint；输出绑定真实秒数的 retentionCurve 与发布三件套 publishKit。
5. 严格输出合法 JSON（不含任何多余解释文字）：
{
  "mode": "live",
  "meta": { "formType": "视频类型定位", "whyItWorks": "一句话爆款底层机制", "factStatus": "线索来源边界" },
  "coverAndTitle": {
    "coverFrameAdvice": "封面定格画面建议",
    "coverText": "6-10字高点击封面大字",
    "titleFormulas": ["可直接复制标题1", "可直接复制标题2", "可直接复制标题3"]
  },
  "scriptGuide": {
    "hookFormula": "前3秒抓人公式",
    "middleFormula": "中段防划走推进",
    "endingFormula": "结尾自然拉互动",
    "lines": [
      { "section": "0-3s 钩子开场", "roleTag": "hook", "actionCue": "动作/表情/道具提示", "spokenText": "带【重音】标注的大白话口播" }
    ]
  },
  "enrichmentGuide": {
    "summary": "画面节奏防无聊核心原则",
    "ideas": [{ "type": "B-roll空镜 / 道具特写 / 对比贴图", "detail": "具体在哪一秒插入什么画面" }],
    "differentiation": { "originalAngle": "原片角度", "newAngleTitle": "防搬运新切口", "newAngleDetail": "换人群/换痛点实操" }
  },
  "editingGuide": {
    "mainSubtitle": { "font": "剪映真实字体名", "sizeAndPos": "字号与避开安全区位置", "colorStyle": "剪映手机预设名（严禁HEX色号）" },
    "highlightStyle": "重点词花字预设与放大比例",
    "colorPresetKey": "window",
    "colorGrading": "手机剪映滤镜名与防翻车口诀",
    "audioAndBgm": "降噪与 BGM 音量建议",
    "bgmKeywords": ["剪映搜歌词1", "搜歌词2"]
  },
  "filmingGuide": {
    "setupAndLighting": "家里现有灯光与背景摆法",
    "cameraPlacement": "手机高度、距离与网格线构图",
    "shots": [
      { "shotNo": "镜头 01", "sourceFrameIndex": 1, "duration": "0.0-3.0s", "visual": "拍什么", "technique": "怎么拿手机拍", "captionOrVoice": "对应台词/大字", "aiBrollHint": "可选：用AI生成该空镜的极简中文词" }
    ],
    "checklist": ["开拍前自查1", "自查2", "自查3", "自查4"],
    "pitfalls": [{ "head": "新手翻车雷区", "body": "防翻车动作" }]
  },
  "retentionCurve": {
    "paceType": "节奏形态",
    "maxFlatGapSec": 3.5,
    "beats": [{ "t": 0.3, "shotIdx": 1, "intensity": 92, "infoDensity": 80, "tag": "痛点钩子", "whyStay": "12字内留存归因" }]
  },
  "blueprintMatrix": {
    "lockedSkeleton30": [{ "dim": "hookType", "label": "不可动骨架", "keepRule": "为何必留" }],
    "mutatedFlesh70": [{ "slot": "first15Chars", "dupRisk": "HIGH", "originalRef": "原片做法", "rewriteTemplate": "换成你的行业/产品", "diffRule": "前15字替换>=70%" }]
  },
  "publishKit": {
    "commentTraps": [{ "role": "自发首评置顶", "text": "互动神评", "timing": "发后3分钟" }],
    "tagMatrix": { "broad": ["#赛道大词"], "niche": ["#精准人群"], "longTail": ["#搜索痛点词"] },
    "coverAbTest": {
      "planA": { "angle": "数字结果冲击", "coverText": "6-8字A封面", "frameIdx": 1 },
      "planB": { "angle": "反常识悬念", "coverText": "6-8字B封面", "frameIdx": 2 },
      "switchRule": "发后1小时点击偏低换B封面"
    }
  }
}`;

  function fmtSecShort(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(Math.floor(s % 60)).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function formatCreatorDnaBlock(creatorDna) {
    if (!creatorDna || typeof creatorDna !== 'object') return '';
    const niche = String(creatorDna.niche || creatorDna.monetize || creatorDna.role || '').trim();
    const tone = String(creatorDna.tone || creatorDna.persona || creatorDna.style || '').trim();
    const audiencePain = String(creatorDna.audiencePain || creatorDna.pain || '').trim();
    const edge = String(creatorDna.edge || creatorDna.advantage || creatorDna.prop || '').trim();
    if (!niche && !tone && !audiencePain && !edge) return '';

    const rows = [];
    if (niche) rows.push(`赛道/变现：${niche}`);
    if (tone) rows.push(`出镜/表达口吻：${tone}`);
    if (audiencePain) rows.push(`目标受众最痛点：${audiencePain}`);
    if (edge) rows.push(`稀缺筹码/手头道具：${edge}`);
    return `[CREATOR_DNA | 创作者专属视角，所有换切口、避坑与改稿必须贴合此账号]\n${rows.join('\n')}`;
  }

  /**
   * 5.0 升级：注入端侧 L0 真实切镜、每镜 camMotion 运镜、声学停顿/语速/BGM脉冲及带秒数逐字稿
   */
  function formatL0FactsBlock(l0Facts, audioFacts) {
    const blocks = [];

    if (l0Facts && Array.isArray(l0Facts.shotSegments) && l0Facts.shotSegments.length) {
      const shotLines = l0Facts.shotSegments
        .map((s) => {
          const cam = s.camMotion
            ? typeof s.camMotion === 'string'
              ? s.camMotion
              : `${s.camMotion.label || s.camMotion.type || '固定'}(${s.camMotion.type || 'static'}${s.camMotion.speed ? '/' + s.camMotion.speed : ''})`
            : '固定/微动';
          const dofConf = s.dofConf !== undefined ? `(conf=${s.dofConf})` : '';
          return `#${s.shotIdx} [${s.durationLabel}|${s.durSec}s] cam=${cam} hex=${s.hexTop} warmth=${s.warmth >= 0 ? '+' : ''}${s.warmth} luma=${s.luma} contrast=${s.contrast} dof=${s.dofLabel}${dofConf}`;
        })
        .join('\n');

      const subBandNote = l0Facts.subBandLabel ? `主字幕带:${l0Facts.subBandLabel}` : '顶/中/下三带自适应';
      const subNote = l0Facts.hasHardSubtitles
        ? `附带硬字幕 2x8 矩阵图（${subBandNote}，务必按左→右、上→下先完整还原原片口播再拆解）`
        : '未检出硬字幕（如亦无逐字稿，严禁臆造不存在的原片原话）';

      blocks.push(`[L0_CV_FACTS | 端侧绝对真值，严禁篡改秒数、运镜与主色]
totalSec=${l0Facts.totalSec}s | ASL=${l0Facts.asl}s(${l0Facts.paceLabel}) | cuts=${l0Facts.cuts}
palette=${(l0Facts.palette || []).map((p) => `${p.hex}(${p.pct}%)`).join(', ')} | mood=${l0Facts.colorMoodPhrase || ''}
shots:
${shotLines}
subMatrix=${subNote}`);
    }

    if (audioFacts && (audioFacts.ok || audioFacts.transcriptSegments?.length || audioFacts.segments?.length || audioFacts.transcript?.length || audioFacts.transcriptText)) {
      const segs = Array.isArray(audioFacts.transcriptSegments) && audioFacts.transcriptSegments.length
        ? audioFacts.transcriptSegments
        : Array.isArray(audioFacts.segments) && audioFacts.segments.length
          ? audioFacts.segments
          : Array.isArray(audioFacts.transcript) && audioFacts.transcript.length
            ? audioFacts.transcript
            : [];

      const rawText = typeof audioFacts.transcript === 'string'
        ? audioFacts.transcript
        : String(audioFacts.transcriptText || '');
      const totalChars = segs.reduce((sum, x) => sum + String(x.text || '').replace(/\s+/g, '').length, 0) ||
        rawText.replace(/\s+/g, '').length;
      const dur = Number(audioFacts.duration || l0Facts?.totalSec || 0);
      const charsPerSec = dur > 0 && totalChars > 0 ? Number((totalChars / dur).toFixed(1)) : Number(audioFacts.charsPerSec || 0);
      const speechPct = audioFacts.speechRatio !== undefined ? `${Math.round(Number(audioFacts.speechRatio) * 100)}%` : '未知';
      const onset = audioFacts.onsetPerSec !== undefined ? `${Number(audioFacts.onsetPerSec).toFixed(2)}次/秒` : '未知';

      const pauses = Array.isArray(audioFacts.pauses) ? audioFacts.pauses : [];
      const pauseSummary = pauses.length
        ? pauses
            .slice(0, 8)
            .map((p) => {
              const st = Number(p.s ?? p.start ?? 0).toFixed(1);
              const d = Number(p.dur ?? p.duration ?? Math.max(0, (p.e ?? p.end ?? 0) - (p.s ?? p.start ?? 0))).toFixed(2);
              return `${st}s(停${d}s)`;
            })
            .join(', ')
        : '无明显>0.35s气口停顿';

      const audioLines = [
        '[L0_AUDIO_FACTS | 端侧声学体检与带秒数逐字稿真值]',
        `speechRatio=${speechPct} | speed=${charsPerSec ? `${charsPerSec}字/秒` : '纯音乐/未测'} | bgmOnsetDensity=${onset}`,
        `pauses(>0.35s)=${pauseSummary}`
      ];

      if (segs.length) {
        audioLines.push('transcript(带秒数原话，分析时请直接引用证据):');
        segs.slice(0, 20).forEach((seg) => {
          const sSec = Number(seg.s ?? seg.start ?? 0);
          const eSec = Number(seg.e ?? seg.end ?? sSec + 2);
          const txt = String(seg.text || '').trim();
          if (txt) audioLines.push(`[${fmtSecShort(sSec)}-${fmtSecShort(eSec)}|${sSec.toFixed(1)}-${eSec.toFixed(1)}s] ${txt}`);
        });
      } else if (rawText.trim()) {
        audioLines.push(`transcript=${rawText.trim().slice(0, 900)}`);
      }
      blocks.push(audioLines.join('\n'));
    }

    return blocks.join('\n\n');
  }

  // ==================== 5.0 核心 6 大提示词组装器 ====================

  /**
   * Pass 1：流式多模态深度拉片诊断书（支持 拆爆款复刻 / 发前排雷急救 双意图 + 反舔狗/反学院派铁律 + 去数字锚定）
   */
  function buildPass1DiagnosisBundle({
    mode = 'ai',
    genre = 'auto',
    analysisIntent = 'replicate',
    evalPlatform = 'douyin',
    evalAudience = 'auto',
    material,
    l0Facts,
    audioFacts,
    creatorDna,
    extraComments
  }) {
    const lens = VIDEO_GENRE_LENSES[genre] || VIDEO_GENRE_LENSES.auto;
    const factsBlock = formatL0FactsBlock(l0Facts, audioFacts);
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const commentsClean = String(extraComments || '').trim();
    const isAudit = analysisIntent === 'audit';

    const platRuleMap = {
      douyin: '当前目标平台【抖音】：单列算法流，重前3秒破屏(40%)与筛人CTA(35%)；强叫卖/强情绪争议可加分，但高密度贴片大字封面会致快划。',
      xiaohongshu: '当前目标平台【小红书】：双列搜索种草流，重封面CTR(35%)与信任干货收藏(35%)；强叫卖与急促逼单会触发硬广防御重扣转化。',
      channels: '当前目标平台【微信视频号】：熟人社交池，重体面共情与转发价值(45%)；极化骂战与焦虑叫卖会严重劝退熟人点赞转发。',
      bilibili: '当前目标平台【B 站】：中长干货社区，重信息增量与逻辑闭环(55%)；极度反感标题党与情绪注水，必须有硬核实证。'
    };
    const platRule = platRuleMap[evalPlatform] || platRuleMap.douyin;

    const audHintMap = {
      auto: '请根据画面包装度（原生实拍/精修）、语言锚（叫卖/方言/黑话）与剪辑节奏自动反推受众语境，写入 inferredAudience。',
      mass_value: '目标受众【下沉实用/宝妈】：偏爱生活原生态、低价直给与直观对比；抽象行业黑话（赋能/闭环/SKU）会直接劝退。',
      urban_skeptic: '目标受众【都市高防备打工人】：广告防备极高，微商大字报与急促叫卖秒判智商税；吃克制实证、反常识与高信息密度。',
      pro_niche: '目标受众【垂类硬核老手】：基础常识铺垫 3 秒即判水货，必须直接上硬核实测、参数缺陷与反常识细节。',
      silver: '目标受众【银发长辈】：2 秒快切会造成认知过载，偏爱慢语速、清晰大字幕与温和实在演示。',
      general: '目标受众【泛娱乐吃瓜路人】：追求 0.8s 视觉/动作异质奇观、即时爽感、情绪反差或高槽点互动欲。'
    };
    const audRule = audHintMap[evalAudience] || audHintMap.auto;

    const hasAudioEvidence = Boolean(
      (Array.isArray(audioFacts?.transcript) && audioFacts.transcript.length > 0) ||
        (Array.isArray(audioFacts?.segments) && audioFacts.segments.length > 0) ||
        String(audioFacts?.transcriptText || '').trim().length >= 8 ||
        l0Facts?.hasHardSubtitles
    );
    const deafRule = hasAudioEvidence
      ? ''
      : '\n【失聪边界声明】当前素材未提供原声逐字稿与硬字幕，严禁编造原话台词，涉及语气情绪或 BGM 踩点时必须标 evidenceTag:"infer" 并明确注明“无原声仅据画面推测”。';

    const intentRule = isAudit
      ? '【当前模式：发前排雷 / 废片急救（病灶诊断学）】严禁逢片必夸！默认按严格路人视角找劝退死穴：直指 0.8s/3s/10s/结尾哪一关断了，必须揪出 ≥2 处真实硬伤并给出下一秒可落地的手术刀改法。'
      : '【当前模式：中立审片与爆款复刻】严禁预设输入一定是爆款！先客观判断它值不值得抄（worth_copy / partial_fix / skip_or_rewrite），再剥离不可抄红利、保留可复刻骨架。';

    const systemPrompt = `你是 ViralFrame 5.1 科学视听拉片与商业诊断引擎（只评内容本体结构，不越界臆测账号隐形权重与付费投流）。
${lens.lensPrompt}
${intentRule}
${platRule}
${audRule}${deafRule}

【反舔狗 + 反学院派硬铁律】
1. 物理不否决语义（保野生土味爆款，杀精致无聊废片）：做“去画质反事实信息增量测试”——剥离滤镜运镜后，前 3 秒有硬冲突/痛点/低价反差且 3~10s 有新证据，即使画质粗糙手抖也给流量力 4~5 档（手抖原生感反降广告防备）；反之，徒有精修空壳无实质信息差，强制锁死流量力 ≤2 档！只有听不清/主体失焦/逻辑断片才算制作硬伤。
2. 强制证据前置与实锤区分：shotEvidence 每镜必须先写精确 timeRange、quoteOrVisual（原话或具体画面物体动作）和 camMotion，再给心理因果与 ifCutImpact，并诚实标注 evidenceTag（有原话/画面实证填 "fact"，心理推演填 "infer"）。
3. 禁空洞黑名单词：严禁出现“节奏紧凑、画面精美、引发共鸣、视觉冲击力强、氛围感拉满、很有感染力、值得借鉴、干货满满、流畅自然”等废话！
4. 双轴 5 档行为锚定（严禁输出 0~100 总分）：分别评流量力 trafficTier(1~5) 与转化力 conversionTier(1~5)，按当前平台冲突规则与受众反转独立打档。
5. 严格控长高密度（总输出 <=1100 tokens），只输出合法 JSON（无多余解释）：
{
  "genreDetected": "koubo|ecommerce|ai_film|story",
  "auditVerdict": "worth_copy|partial_fix|skip_or_rewrite",
  "verdict": "<35字内毒辣中立定调：值不值得抄或死在哪>",
  "coreEngine": "<一句话点破底层留存与转化机制（或核心病灶）>",
  "inferredAudience": {
    "key": "mass_value|urban_skeptic|pro_niche|silver|general",
    "label": "<人话受众语境名>",
    "reason": "<依据包装度/语言锚/节奏简述判断依据>"
  },
  "dualAxisEval": {
    "trafficTier": "<整数1-5：去画质后前3s阻断与留存档位>",
    "trafficReason": "<一句话锚定依据>",
    "conversionTier": "<整数1-5：前5s筛人+实证+低摩擦CTA档位>",
    "conversionReason": "<一句话锚定依据>",
    "wildBonusNote": "<若属粗糙原生态但强情绪/强痛点的野生高潜片，注明反学院派保护理由，否则空串>"
  },
  "uncopyableBonus": ["<不可抄红利或硬伤警告1>", "<2>"],
  "copyableSkeleton": ["<素人必抄结构或急救动作1>", "<2>", "<3>"],
  "hook3s": {
    "visual": "<0-3s 首帧具体画面奇观/动作破冰证据>",
    "audio": "<0-3s 听觉破冰证据（无原声须注明）>",
    "contrast": "<制造的认知反差或状态对比>",
    "whyWorks": "<0.8s阻断与3s相关性清算是否成立的原因>",
    "evidenceTag": "fact|infer"
  },
  "shotEvidence": [
    {
      "shotIdx": "<从1递增整数>",
      "timeRange": "<与端侧一致的起止秒段>",
      "quoteOrVisual": "<具体原话或画面动作证据>",
      "camMotion": "<端侧运镜与景别>",
      "humanTrigger": "<底层人性开关或劝退病灶>",
      "antiScrollWhy": "<此刻留住或劝退路人的具体因果>",
      "ifCutImpact": "<删掉/修改此镜后完播或信任链路的变化>",
      "evidenceTag": "fact|infer"
    }
  ],
  "commentInsights": {
    "realTrigger": "<评论区真实引爆点或杠点（无评论时标明为预判）>",
    "audienceGaps": ["<观众最困惑/质疑的缺口1>", "<缺口2>"],
    "sequelIdeas": ["<续集或改版选题1>", "<选题2>", "<选题3>"]
  },
  "conversionTraps": [
    { "type": "点赞|收藏|评论|转发|转化", "detail": "<具体埋雷机制或缺失补救>" }
  ],
  "pitfallsAndAngles": {
    "pitfalls": ["<硬伤/翻车暗坑1（含具体避坑改法）>", "<暗坑2>"],
    "angles": ["<结合创作者视角的防消重换切口1>", "<切口2>", "<切口3>"]
  },
  "lockedSkeleton30": [{ "dim": "hookType", "label": "<不可动骨架>", "keepRule": "<为何不能动>" }],
  "mutatedFlesh70": [{ "slot": "openingVisual", "dupRisk": "HIGH", "originalRef": "<原片做法>", "rewriteTemplate": "<替换为你的题材>", "diffRule": "<防消重红线>" }],
  "retentionCurve": {
    "paceType": "<节奏形态>",
    "maxFlatGapSec": "<秒数浮点数>",
    "beats": [{ "t": "<秒数浮点数>", "shotIdx": "<镜号整数>", "intensity": "<1-100整数>", "infoDensity": "<1-100整数>", "tag": "<节拍短签>", "whyStay": "<12字内因果>" }]
  }
}`;

    const sections = [];
    if (factsBlock) sections.push(factsBlock);
    if (dnaBlock) sections.push(dnaBlock);
    sections.push(`[目标执行台] ${mode === 'live' ? '真人手机实拍台' : 'AI 视频复刻台'} | 意图=${isAudit ? '发前排雷急救' : '中立复刻'} | 平台=${evalPlatform} | 透镜=${lens.label}`);
    sections.push(`[视频素材线索/描述]\n${material || '（无文字描述，请严格依据所附 1x3 动势拼条、硬字幕矩阵及端侧声画真值拉片）'}`);
    if (commentsClean) {
      sections.push(`[高赞评论/弹幕线索（重点深挖真实引爆点、观众缺口与续集选题）]\n${commentsClean.slice(0, 1400)}`);
    }
    sections.push('请严格遵循去画质反事实铁律、零空洞词与证据前置原则，输出合法 deepDiagnosis JSON。');

    return { systemPrompt, userPrompt: sections.join('\n\n') };
  }

  /**
   * Pass 2：纯文本无图极速生产编译（基于 Pass 1 诊断书编译完整 AI 双轨词或真人实拍脚本）
   */
  function buildPass2CompileBundle({ mode = 'ai', platform = 'jimeng', diagnosis, l0Facts, audioFacts, creatorDna, material, constraints }) {
    const isLive = mode === 'live';
    const baseSystem = isLive ? LIVE_SYSTEM_PROMPT : AI_SYSTEM_PROMPT;
    const systemPrompt = `${baseSystem}\n\n【Pass 2 极速无图编译约束】\n你正在基于 Pass 1 深度拉片诊断书执行纯文本生产编译：必须 100% 锁定诊断书的镜头数、秒段、核心引擎、前 3 秒钩子与 30/70 骨架，将其编译为可直接复制出片/直拍的完整工程交付 JSON，严禁推翻诊断结论或漏掉任何镜号。`;

    const diagBrief = diagnosis
      ? JSON.stringify({
          genreDetected: diagnosis.genreDetected,
          verdict: diagnosis.verdict,
          coreEngine: diagnosis.coreEngine,
          copyableSkeleton: diagnosis.copyableSkeleton,
          hook3s: diagnosis.hook3s,
          shotEvidence: diagnosis.shotEvidence,
          conversionTraps: diagnosis.conversionTraps,
          pitfallsAndAngles: diagnosis.pitfallsAndAngles,
          lockedSkeleton30: diagnosis.lockedSkeleton30,
          mutatedFlesh70: diagnosis.mutatedFlesh70,
          retentionCurve: diagnosis.retentionCurve
        })
      : '{}';

    const factsBlock = formatL0FactsBlock(l0Facts, audioFacts);
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const parts = [
      `[Pass 1 深度拉片诊断书（生产编译母本，必须严格继承）]\n${diagBrief}`,
      factsBlock,
      dnaBlock,
      isLive
        ? `[用户拍摄条件] ${(constraints || ['手机拍', '单人完成']).join(' / ')}\n[原始素材备注] ${material || '按诊断书与逐字稿真值编译'}`
        : `[目标 AI 平台] ${platform || 'jimeng'}\n[原始素材备注] ${material || '按诊断书与端侧 L0 色卡运镜真值编译'}`,
      '请严格输出完整可执行的生产台 JSON。'
    ].filter(Boolean);

    return { systemPrompt, userPrompt: parts.join('\n\n') };
  }

  /**
   * AI 毒舌语义复诊（纯文本 <=450 tokens，已清除示例数字锚定 + 反学院派保土味）
   */
  function buildRoastAuditBundle({ mode = 'live', result, diagnosis, creatorDna, evalPlatform = 'douyin', evalAudience = 'auto' }) {
    const isLive = mode === 'live';
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const systemPrompt = `你是十年短视频操盘手兼反舔狗毒舌审片官（目标平台=${evalPlatform}，受众语境=${evalAudience}）。
严禁客套，也严禁拿“画质不够高级/不够文艺”误杀有真实痛点与低价反差的素人内容！用去画质反事实视角，直接抓当前成稿最会导致路人划走或拒信的致命伤（空洞开场、逻辑断层、信息增量塌方、平台语境错配、硬广劝退）。
总输出严格 <=450 tokens，只返回合法 JSON（所有数字请完全独立判断，禁止套用固定数字）：
{
  "semanticScores": { "hook": "<0-100整数>", "logic": "<0-100整数>", "antiScroll": "<0-100整数>" },
  "dropOffSec": "<最易划走的具体秒数浮点数>",
  "dropOffReason": "<一句戳心原因：观众为什么会在这一秒划走>",
  "summary": "<30字内毒舌总评>",
  "roastFixes": [
    { "lineIdx": "<从0起的索引整数>", "targetText": "<原稿问题句/词片段>", "flaw": "<15字内毒舌指出病根>", "rewrite": "<可直接原地替换的强钩子改写>" }
  ]
}
规则：roastFixes 输出 2~3 条最痛修改；真人模式 lineIdx 对应口播 lines 索引(0起)，AI模式 lineIdx 对应 shots 索引(0起)且 rewrite 为更稳的首帧/画面动作句。`;

    let draftSummary = '';
    if (isLive) {
      const lines = (result?.scriptGuide?.lines || []).map((l, i) => `[${i}] (${l.section}) ${l.spokenText}`).join('\n');
      draftSummary = `[封面大字] ${result?.coverAndTitle?.coverText || ''}\n[标题] ${(result?.coverAndTitle?.titleFormulas || [])[0] || ''}\n[口播成稿]\n${lines || '（空）'}`;
    } else {
      const shots = (result?.shots || [])
        .map((s, i) => `[${i}] (${s.shotNo} ${s.duration} · ${s.role}) 主体:${s.subjectAction} | 首帧词:${(s.imagePromptZh || '').slice(0, 80)} | 运镜:${(s.motionPromptZh || '').slice(0, 60)}`)
        .join('\n');
      draftSummary = `[视觉配方] ${result?.meta?.summary || ''}\n[逐镜成稿]\n${shots || '（空）'}`;
    }

    const diagRef = diagnosis?.coreEngine ? `[原片核心引擎] ${diagnosis.coreEngine}` : '';
    const userPrompt = [dnaBlock, diagRef, draftSummary, '请立刻开始毒舌复诊并输出 JSON。'].filter(Boolean).join('\n\n');
    return { systemPrompt, userPrompt };
  }

  /**
   * 真 AI 4 平台差异化改写（抖音 / 小红书 / 视频号 / B站）
   */
  function buildPlatformRewriteBundle({ mode = 'live', result, diagnosis, creatorDna, l0Facts }) {
    const isLive = mode === 'live';
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const systemPrompt = `你是全平台爆款分发主笔。严禁把同一段文案机械套模板！必须根据 4 个平台的算法推荐机制与用户阅读心理，彻底重构切入角度与话术：
- douyin（抖音）：前12字强冲突/好奇钩子，正文极短不遮画面，置顶首评带二选一争议拉评论率；
- xiaohongshu（小红书）：痛点数字+结果型标题，正文拆成清晰分点清单体利于收藏与搜索流，标签兼顾大词与精准长尾；
- channels（微信视频号）：克制真诚、去硬广感的熟人社交口吻，给出“值得顺手转给朋友/家人/同事”的转发理由；
- bilibili（B站）：硬核信息密度与逻辑切入，正文保留真实时间轴章节空降目录，置顶评带弹幕互动梗。
只输出合法 JSON：
{
  "douyin": { "badge": "短平快强钩子", "title": "", "body": "", "comment": "", "tip": "" },
  "xiaohongshu": { "badge": "痛点清单+搜索流", "title": "", "body": "", "comment": "", "tip": "" },
  "channels": { "badge": "熟人社交+转发", "title": "", "body": "", "comment": "", "tip": "" },
  "bilibili": { "badge": "硬核干货+空降目录", "title": "", "body": "", "comment": "", "tip": "" }
}`;

    const contentBrief = isLive
      ? `封面大字：${result?.coverAndTitle?.coverText || ''}\n标题：${(result?.coverAndTitle?.titleFormulas || []).join(' / ')}\n口播要点：\n${(result?.scriptGuide?.lines || []).map((l) => `- ${l.section}: ${l.spokenText}`).join('\n')}`
      : `核心配方：${result?.meta?.summary || ''}\n画风：${result?.visualDna?.stylePositioning || ''}\n分镜推进：\n${(result?.shots || []).map((s) => `- ${s.shotNo}(${s.duration}): ${s.subjectAction}`).join('\n')}`;

    const chapters = (l0Facts?.shotSegments || [])
      .map((seg, i) => `${fmtSecShort(seg.startSec)} 镜头${String(i + 1).padStart(2, '0')}`)
      .join(' | ');

    const diagBrief = diagnosis
      ? `核心引擎：${diagnosis.coreEngine}\n评论引爆点：${diagnosis.commentInsights?.realTrigger || ''}`
      : '';

    const userPrompt = [
      dnaBlock,
      diagBrief,
      `[当前方案素材]\n${contentBrief}`,
      chapters ? `[B站真实时间轴节点]\n${chapters}` : '',
      '请按 4 平台真实生态差异化重构文案，严格输出 JSON。'
    ]
      .filter(Boolean)
      .join('\n\n');

    return { systemPrompt, userPrompt };
  }

  /**
   * Ask Director 导演侧边追问（支持 5 大一键深挖动作 + 自由追问 + Diff 补丁回写）
   */
  function buildAskDirectorBundle({ mode = 'live', question, quickAction, result, diagnosis, activeShotIdx = 0, creatorDna, audioFacts, history = [] }) {
    const isLive = mode === 'live';
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const actionSpec = quickAction ? DIRECTOR_QUICK_ACTIONS[quickAction] : null;
    const finalQuestion = String(question || '').trim() || actionSpec?.prompt || '请帮我看看当前这一镜怎么改完播率更高？';

    const safeIdx = Math.max(0, Number(activeShotIdx) || 0);
    let focusContext = '';
    if (isLive) {
      const lines = result?.scriptGuide?.lines || [];
      const curLine = lines[safeIdx] || lines[0];
      focusContext = `[当前焦点：真人实拍台 · 第 ${safeIdx + 1} 段/镜]
封面大字：${result?.coverAndTitle?.coverText || ''}
全稿口播：
${lines.map((l, i) => `[idx=${i}] ${l.section}：${l.spokenText}`).join('\n')}
焦点句：${curLine ? `[idx=${safeIdx}] ${curLine.spokenText}` : '无'}`;
    } else {
      const shots = result?.shots || [];
      const curShot = shots[safeIdx] || shots[0];
      focusContext = `[当前焦点：AI 复刻台 · 第 ${safeIdx + 1} 镜]
画风锁：${result?.visualDna?.stylePrefixZh || ''}
全片分镜概览：
${shots.map((s, i) => `[idx=${i}] ${s.shotNo}(${s.duration} · ${s.role})：${s.subjectAction}`).join('\n')}
焦点镜详情：${curShot ? `首帧中文词=${curShot.imagePromptZh} | 运镜中文词=${curShot.motionPromptZh}` : '无'}`;
    }

    const diagBrief = diagnosis
      ? `[诊断书摘要]\n定调：${diagnosis.verdict}\n核心引擎：${diagnosis.coreEngine}\n前3秒：${diagnosis.hook3s?.whyWorks || ''}\n焦点镜证据：${JSON.stringify(diagnosis.shotEvidence?.[safeIdx] || diagnosis.shotEvidence?.[0] || {})}`
      : '';

    const audioSnippet =
      audioFacts?.transcriptSegments?.length
        ? `[逐字稿片段]\n${audioFacts.transcriptSegments
            .slice(0, 10)
            .map((s) => `[${Number(s.s || 0).toFixed(1)}s] ${s.text}`)
            .join('\n')}`
        : '';

    const histText =
      Array.isArray(history) && history.length
        ? `[最近对话历史]\n${history
            .slice(-4)
            .map((h) => `${h.role === 'user' ? '创作者' : '导演'}：${String(h.text || h.content || '').slice(0, 180)}`)
            .join('\n')}`
        : '';

    const patchGuide = isLive
      ? '若你的建议涉及直接改写某句口播或封面大字，务必提供 diffPatch：type 为 "script_line"（idx 对应口播索引，after 为带【重音】的新口播）或 "cover_text"（idx 为 0，after 为 6-10字新封面大字）。'
      : '若你的建议涉及直接改写某镜提示词，务必提供 diffPatch：type 为 "shot_prompt"（idx 对应 shots 索引，after 为可直接替换该镜 imagePromptZh 的纯净静态中文词，禁 --ar）。';

    const systemPrompt = `你是 ViralFrame 5.0 的驻场爆款导演（Ask Director）。风格：直接、犀利、可立刻照做，严禁空洞套话。
${patchGuide}
如果用户只是问剪辑教学/评论攻防/续集策划等不适合原地覆盖单条台词的问题，diffPatch 返回 null。
严格输出合法 JSON（不含额外说明）：
{
  "answer": "清晰分点的导演实战解答（用换行分段，简洁有力，<=380字）",
  "diffPatch": null 或 {
    "type": "script_line" | "shot_prompt" | "cover_text",
    "idx": 0,
    "before": "原句/原词",
    "after": "建议直接替换的新句/新词",
    "reason": "18字内点出为何更易爆"
  }
}`;

    const userPrompt = [dnaBlock, diagBrief, focusContext, audioSnippet, histText, `[本次导演追问]\n${finalQuestion}`]
      .filter(Boolean)
      .join('\n\n');

    return { systemPrompt, userPrompt };
  }

  /**
   * 多爆款横向对比矩阵（2~4 条项目提炼赛道稳赢母版）
   */
  function buildCompareMatrixBundle({ projects = [], creatorDna }) {
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const systemPrompt = `你是赛道级短视频策略总监。请深度交叉对比用户提供的 2~4 条爆款样本，剔除每条视频的偶然红利，提炼可跨片复制的“赛道稳赢母版公式”，并产出一份可直接一键起新稿的 starterBrief。
禁止套话！必须引用具体样本差异（如秒数、钩子形态、景别、转化埋雷）。
严格输出合法 JSON：
{
  "commonWinningPattern": "一句话点破这几条爆款共同踩中的赛道底层规律",
  "coreDifferentiators": ["样本间核心打法差异1", "差异2", "差异3"],
  "masterFormula": {
    "hookTemplate": "前 3 秒稳赢钩子母版公式（附可直接套用的句式/画面结构）",
    "pacingRule": "跨片实测的切镜频率与情绪峰值节奏铁律",
    "visualOrScriptSkeleton": "四段式画面或口播骨架模板",
    "conversionDesign": "最稳的赞/藏/评/转组合埋雷设计",
    "avoidPitfalls": ["跨片共同翻车红线1", "红线2"]
  },
  "starterBrief": {
    "mode": "ai 或 live（按样本主导模式与创作者条件推荐）",
    "title": "照此稳赢母版起的新选题标题",
    "material": "一段 100~180 字可直接粘贴进工作台开拆/起稿的新视频完整画面+节奏+钩子策划简报",
    "angle": "为什么这个新切口既有母版爆款率又不撞消重"
  }
}`;

    const projSummaries = (projects || []).slice(0, 4).map((p, idx) => {
      const m = p.activeMode === 'live' ? 'live' : 'ai';
      const res = p.results?.[m] || p.result || {};
      const diag = p.deepDiagnosis || res.deepDiagnosis || {};
      const l0 = p.l0Meta || p.l0Facts || {};
      return {
        sampleNo: `样本 ${idx + 1}`,
        title: p.title || `爆款样本 #${idx + 1}`,
        mode: m,
        totalSec: l0.totalSec || '未知',
        asl: l0.asl || '未知',
        palette: (l0.palette || []).slice(0, 3).map((c) => c.hex),
        verdict: diag.verdict || res.meta?.summary || res.meta?.whyItWorks || '',
        coreEngine: diag.coreEngine || res.meta?.whyItWorks || '',
        hook3s: diag.hook3s?.whyWorks || res.scriptGuide?.hookFormula || res.shots?.[0]?.role || '',
        uncopyableBonus: diag.uncopyableBonus || [],
        copyableSkeleton: diag.copyableSkeleton || (res.blueprintMatrix?.lockedSkeleton30 || []).map((x) => x.label),
        conversionTraps: (diag.conversionTraps || []).map((x) => `${x.type}:${x.detail}`).slice(0, 3)
      };
    });

    const userPrompt = [
      dnaBlock,
      `[待对比的 ${projSummaries.length} 条爆款样本]\n${JSON.stringify(projSummaries, null, 2)}`,
      '请横向提炼跨片稳赢母版并生成可直接开拍/出图的 starterBrief JSON。'
    ]
      .filter(Boolean)
      .join('\n\n');

    return { systemPrompt, userPrompt };
  }

  /**
   * 极速单发全量组装器（100% 向后兼容旧签名，同时无缝兼容 5.0 audioFacts / creatorDna / genre）
   */
  function buildFullPromptBundle({ mode, platform, material, l0Facts, audioFacts, constraints, creatorDna, genre }) {
    const isLive = mode === 'live';
    const factsBlock = formatL0FactsBlock(l0Facts, audioFacts);
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const lens = genre && genre !== 'auto' && VIDEO_GENRE_LENSES[genre] ? `\n${VIDEO_GENRE_LENSES[genre].lensPrompt}` : '';
    const systemPrompt = `${isLive ? LIVE_SYSTEM_PROMPT : AI_SYSTEM_PROMPT}${lens}`;

    const userPrompt = isLive
      ? [
          factsBlock,
          dnaBlock,
          `[用户拍摄条件] ${(constraints || ['手机拍', '单人完成']).join(' / ')}`,
          `[补充线索/字幕/描述]\n${material || '（无文字，请严格依据所附画面帧、逐字稿与硬字幕矩阵反推）'}`,
          '请严格输出完整 JSON。'
        ]
          .filter(Boolean)
          .join('\n\n')
      : [
          factsBlock,
          dnaBlock,
          `[目标 AI 平台] ${platform || 'jimeng'}`,
          `[补充线索/描述]\n${material || '（无文字，请严格依据所附画面帧与 L0 真值反推）'}`,
          '请严格输出完整 JSON。'
        ]
          .filter(Boolean)
          .join('\n\n');

    return { systemPrompt, userPrompt };
  }

  /**
   * 无 API Key 10 秒免费协同 · VF-MD v2（单回合粘贴即用，严控 <=4 列短行防大模型截断，内置 @DIAG 深度诊断）
   */
  function buildVfMdCollabPrompt({ mode, genre = 'auto', material, l0Facts, audioFacts, constraints, creatorDna, extraComments }) {
    const isLive = mode === 'live';
    const lens = VIDEO_GENRE_LENSES[genre] || VIDEO_GENRE_LENSES.auto;
    const factsBlock = formatL0FactsBlock(l0Facts, audioFacts);
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const extraCmt = String(extraComments || '').trim();

    const headerLines = [
      `请结合我拖入的端侧分镜动势拼图（含 1x3 动势三连条${l0Facts?.hasHardSubtitles ? '与底部 2x8 硬字幕矩阵，请先读出原话' : ''}）与下方真值，按【${lens.label}】视角做反套话拆解（禁“节奏紧凑/画面精美/引发共鸣”等空词）。`,
      factsBlock,
      dnaBlock,
      isLive ? `拍摄条件：${(constraints || ['手机拍', '单人完成']).join(' / ')}` : '',
      `补充线索：${material || '以拼图画面与端侧真值为准'}`,
      extraCmt ? `高赞评论线索：${extraCmt.slice(0, 600)}` : ''
    ].filter(Boolean);

    if (isLive) {
      return `${headerLines.join('\n')}

【单回合直接粘贴即可：请严格按下方 VF-MD v2 短行格式输出（每行最多 4 列用 | 分隔，绝不省略行首 @ 标记）】：
<<<VF_BEGIN:live>>>
@META 视频类型 | 一句话爆款底层机制 | koubo
@DIAG 核心引擎 | 不可抄红利(顿号隔开) | 素人必抄骨架(顿号隔开) | 30字毒辣定调
@HOOK 首帧视觉动作 | 听觉首句破冰 | 认知反差 | 1.5秒按住划走原因
@COVER 6-9字封面大字 | 封面定格画面建议 | 标题1 / 标题2 / 标题3
@LINE 1 | 0-3s 钩子开场 | 动作与表情提示 | 口播台词（重点词用【】包裹）
@LINE 2 | 中段核心推进 | 动作与道具展示 | 口播台词
@LINE 3 | 实操实证/反转 | 景别变化动作 | 口播台词
@LINE 4 | 结尾自然互动 | 收尾手势表情 | 口播台词
@SHOT 镜头 01 | 0.0-3.0s | 拍什么画面 | 手机怎么拿与光线
@SHOT 镜头 02 | 3.0-8.0s | 拍什么画面 | 手机怎么拿与光线
@SHOT 镜头 03 | 8.0-14.0s | 拍什么画面 | 手机怎么拿与光线
@EDIT 剪映字体名 | 剪映手机字幕预设名(勿写#色号) | 滤镜防翻车口诀 | BGM搜歌词1, 搜歌词2
@TRAP 收藏或评论 | 具体转化埋雷设计
@PIT 翻车暗坑及避坑动作 | 结合账号的防消重换切口
@CMT 评论区真实引爆点 | 观众缺口 | 续集1 / 续集2 / 续集3
@PUB 发后3分钟置顶首评 | #赛道词 #精准词 #长尾词
<<<VF_END>>>`;
    }

    return `${headerLines.join('\n')}

【单回合直接粘贴即可：请严格按下方 VF-MD v2 短行格式输出（每行最多 4 列用 | 分隔防截断，中文静图词严禁写 --ar）】：
<<<VF_BEGIN:ai>>>
@META 一句话视觉爆款配方 | 节奏与光影亮点 | ai_film
@DIAG 核心视觉引擎 | 不可抄红利(顿号隔开) | 素人必抄结构(顿号隔开) | 30字毒辣定调
@HOOK 首帧视觉奇观 | 音效/声音破冰 | 视觉反差 | 为何没划走
@DNA1 整体画风 | 光影色温配方 | 焦段材质 | 跨镜主角外貌锁词
@DNA2 中文通用画风后缀 | English style anchor | 主角中性光三视图母图词
@SHOTA 1 | 0.0-3.0s | 3秒视觉钩子 | 画面证据与删掉此镜后果
@SHOTB 1 | 纯静态首帧中文词 | 纯运镜中文词 | Pure static English prompt
@SHOTA 2 | 3.0-6.5s | 视觉推进核心 | 画面证据与删掉此镜后果
@SHOTB 2 | 纯静态首帧中文词 | 纯运镜中文词 | Pure static English prompt
@SHOTA 3 | 6.5-10.0s | 高潮特写峰值 | 画面证据与删掉此镜后果
@SHOTB 3 | 纯静态首帧中文词 | 纯运镜中文词 | Pure static English prompt
@SHOTA 4 | 10.0-14.0s | 留白循环收尾 | 画面证据与删掉此镜后果
@SHOTB 4 | 纯静态首帧中文词 | 纯运镜中文词 | Pure static English prompt
@TRAP 点赞或收藏 | 具体视觉/评论埋雷设计
@PIT 生成暗坑及补救法 | 换题材防消重切口
@PUB 发后3分钟置顶首评 | #AI视频 #爆款复刻
<<<VF_END>>>`;
  }

  /**
   * 无 Key 协同可选第 2 回合深挖续写词（仅当用户主动想进一步毒舌改稿/写续集时一键复制）
   */
  function buildVfMdFollowupPrompt({ mode = 'live', topic = 'hooks3', diagnosis, activeShotLabel = '', creatorDna }) {
    const dnaBlock = formatCreatorDnaBlock(creatorDna);
    const action = DIRECTOR_QUICK_ACTIONS[topic];
    const focus = activeShotLabel ? `（当前聚焦：${activeShotLabel}）` : '';
    const goal = action
      ? action.prompt
      : `请基于刚才的拆解，针对「${topic}」做更深入的实战改稿与逐秒实操建议。`;
    const core = diagnosis?.coreEngine ? `已知核心引擎：${diagnosis.coreEngine}\n` : '';
    return `接上一条拆解结果继续深挖${focus}：\n${core}${dnaBlock ? dnaBlock + '\n' : ''}${goal}\n要求：禁止空洞套话，给出可直接复制照用的成稿或逐秒剪映步骤（${mode === 'live' ? '口播重点词用【】标注' : 'AI 静图中文词严禁写 --ar'}）。`;
  }

  /**
   * AI 单镜局部精修极简上下文（Token 降 75%+）
   */
  function buildSingleShotRefineBundle(aiResult, idx, instruction) {
    const dna = aiResult?.visualDna || {};
    const shots = aiResult?.shots || [];
    const cur = shots[idx] || {};
    const prev = shots[idx - 1];
    const next = shots[idx + 1];

    const systemPrompt = `你是 AIGC 单镜精修专家。严格遵守全片画风与前后镜光向衔接，只输出修改后的单个 shot 纯净 JSON 对象（字段同原 shot，中文静图词严禁含 --ar，英文运镜词禁重复静态画风）。`;
    const userPrompt = `[全局视觉锁]
画风：${dna.stylePositioning || ''}
角色锚点：${dna.consistencyAnchor || ''}
中文画风后缀：${dna.stylePrefixZh || ''}
英文画风后缀：${dna.stylePrefixEn || ''}

[前后镜衔接]
上镜末态：${prev?.continuityBridge?.toNext || '无（本镜为首镜）'}
下镜起态：${next?.continuityBridge?.fromPrev || '无（本镜为尾镜）'}

[当前镜头原 JSON]
${JSON.stringify(cur)}

[用户修改要求]
${instruction}

请只返回修改后的单个 shot JSON。`;
    return { systemPrompt, userPrompt };
  }

  /**
   * 真人 3 格套壳 AI 顺口润色（仅局部重写口播、封面、标题与分镜台词）
   */
  function buildLiveShellPolishBundle(liveResult, shell) {
    const systemPrompt = `你是爆款短视频脚本润色师。保留原片 30% 留存骨架与节拍，将用户填入的行业/痛点/道具彻底融成自然口语、高完播、无违禁极限词的脚本。只输出 JSON：{ "coverText": "", "titleFormulas": [], "lines": [{ "id": "", "section": "", "actionCue": "", "spokenText": "" }] }`;
    const userPrompt = `[用户 3 格套壳信息]
我是谁/卖什么：${shell.role || '普通创作者'}
观众最痛的点：${shell.pain || '没效果走弯路'}
我手头的真道具/案例：${shell.prop || '手机与实操演示'}

[原脚本骨架]
${JSON.stringify({ coverText: liveResult.coverAndTitle?.coverText, lines: liveResult.scriptGuide?.lines || [] })}

要求：重点词继续用【】包裹，每句口语自然、前 15 字与原片重叠率低于 30% 防限流，仅输出 JSON。`;
    return { systemPrompt, userPrompt };
  }

  // ==================== 运行时纯 Canvas 高质感电影位图示范帧生成器 ====================
  const demoFrameCache = new Map();

  function renderDemoBitmap(spec) {
    const key = `${spec.id}_${spec.accent}`;
    if (demoFrameCache.has(key)) return demoFrameCache.get(key);

    const W = 540;
    const H = 320;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, spec.c1);
    bg.addColorStop(0.55, spec.c2);
    bg.addColorStop(1, spec.c3);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow1 = ctx.createRadialGradient(W * spec.gx, H * spec.gy, 12, W * spec.gx, H * spec.gy, W * 0.48);
    glow1.addColorStop(0, spec.accent);
    glow1.addColorStop(0.5, spec.accentSoft);
    glow1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(W * (1 - spec.gx), H * 0.8, 8, W * (1 - spec.gx), H * 0.8, W * 0.36);
    glow2.addColorStop(0, spec.rim);
    glow2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 97 + spec.seed * 41) % (W - 80)) + 40;
      const by = ((i * 61 + spec.seed * 29) % (H - 100)) + 30;
      const br = 14 + (i % 3) * 16;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? spec.accentSoft : 'rgba(255,255,255,0.08)';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(W * 0.30, H * 0.24, W * 0.40, H * 0.42, 16);
    ctx.stroke();

    const bot = ctx.createLinearGradient(0, H * 0.52, 0, H);
    bot.addColorStop(0, 'rgba(0,0,0,0)');
    bot.addColorStop(1, 'rgba(9,11,16,0.78)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, H * 0.52, W, H * 0.48);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(spec.title, 26, H - 50);
    ctx.fillStyle = 'rgba(226,232,240,0.82)';
    ctx.font = '500 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(spec.sub, 26, H - 24);
    ctx.restore();

    const dataUrl = c.toDataURL('image/jpeg', 0.88);
    c.width = 0;
    demoFrameCache.set(key, dataUrl);
    return dataUrl;
  }

  function buildDemoFrames(specs) {
    const imgs = window.VF.DEMO_IMAGES || {};
    return specs.map((sp) => {
      const assetKey = sp.assetKey || sp.id;
      const realDataUrl = imgs[assetKey];
      return {
        id: `demo_${sp.id}`,
        timeSec: sp.timeSec,
        timeLabel: sp.timeLabel,
        width: realDataUrl ? 640 : 540,
        height: realDataUrl ? 360 : 320,
        dataUrl: realDataUrl || renderDemoBitmap(sp),
        frameDelta: sp.delta || 0.35,
        camMotion: sp.camMotion || { type: 'static', label: '稳定固定机位', speed: '稳', conf: 0.85 }
      };
    });
  }

  /**
   * 为 Demo 生成真实感 100ms 响度波形数组（带真实语音起伏、停顿谷底与高潮峰值）
   */
  function buildDemoRmsWave(totalSec, pauses, peakRanges, baseFloor = 0.14) {
    const count = Math.max(30, Math.min(160, Math.round(totalSec * 5))); // 演示波形密度平滑美观
    const step = totalSec / count;
    const arr = [];
    for (let i = 0; i < count; i++) {
      const t = i * step;
      const inPause = (pauses || []).some((p) => t >= p.start && t <= p.end);
      if (inPause) {
        arr.push(Number((0.05 + ((i * 17) % 5) * 0.012).toFixed(3)));
        continue;
      }
      const inPeak = (peakRanges || []).some(([a, b]) => t >= a && t <= b);
      const wave = Math.abs(Math.sin(i * 0.62) * 0.32 + Math.cos(i * 1.37) * 0.21);
      const val = Math.min(0.96, Math.max(0.12, baseFloor + wave + (inPeak ? 0.28 : 0.08)));
      arr.push(Number(val.toFixed(3)));
    }
    return arr;
  }

  function buildDemoAudioFacts({ duration, pauses, peakRanges, speechRatio, onsetPerSec, transcriptSegments, baseFloor }) {
    const normPauses = (pauses || []).map((p) => ({
      s: p.s ?? p.start ?? 0,
      e: p.e ?? p.end ?? 0,
      start: p.start ?? p.s ?? 0,
      end: p.end ?? p.e ?? 0,
      dur: p.dur ?? Number(((p.e ?? p.end ?? 0) - (p.s ?? p.start ?? 0)).toFixed(2))
    }));
    const segs = Array.isArray(transcriptSegments) ? transcriptSegments : [];
    return {
      ok: true,
      isDemoAudio: true,
      duration,
      sampleRate: 16000,
      rms100ms: buildDemoRmsWave(duration, normPauses, peakRanges, baseFloor),
      pauses: normPauses,
      speechRatio,
      onsetPerSec,
      segments: segs,
      transcriptSegments: segs,
      transcript: segs,
      transcriptText: segs.map((s) => `[${fmtSecShort(s.s)}] ${s.text}`).join('\n')
    };
  }

  function getDemos() {
    const normDiag = (d, opts) => (window.VF.llm?.normalizeDeepDiagnosis ? window.VF.llm.normalizeDeepDiagnosis(d, opts) : d);

    return {
      ai_guofeng_tea: {
        key: 'ai_guofeng_tea',
        mode: 'ai',
        genre: 'ai_film',
        badge: 'AI 治愈微缩',
        name: '治愈微缩国风茶寮',
        desc: '移轴模型感 + 江南青雨暖炭反差',
        platform: 'jimeng',
        material: '移轴微缩立体国风茶寮：窗外江南细雨青绿朦胧，屋檐下红泥小炭炉微光跳动，迷你紫砂壶正冒袅袅白汽，极度安静治愈。',
        frames: buildDemoFrames([
          { id: 'tea1', assetKey: 'tea_1', timeSec: 0.3, timeLabel: '00:00', c1: '#0F2922', c2: '#153A31', c3: '#0B1715', accent: '#F59E0B', accentSoft: 'rgba(245,158,11,0.34)', rim: 'rgba(45,212,191,0.32)', gx: 0.68, gy: 0.36, seed: 1, title: '微缩青瓦屋檐 · 细雨暖灯', sub: '冷青雨雾与 2700K 纸灯笼强烈对比', delta: 0.32, camMotion: { type: 'push', label: '缓慢前推', speed: '慢', conf: 0.88 } },
          { id: 'tea2', assetKey: 'tea_2', timeSec: 3.4, timeLabel: '00:03', c1: '#23160D', c2: '#3B200E', c3: '#120C08', accent: '#FB923C', accentSoft: 'rgba(251,146,60,0.42)', rim: 'rgba(16,185,129,0.22)', gx: 0.56, gy: 0.45, seed: 2, title: '红泥炭炉煮茶 · 绵密茶汽', sub: '微距近景平移 · 炭火 2600K 暖金主光', delta: 0.48, camMotion: { type: 'pan_right', label: '平滑右摇', speed: '慢', conf: 0.84 } },
          { id: 'tea3', assetKey: 'tea_3', timeSec: 7.2, timeLabel: '00:07', c1: '#142621', c2: '#2B1F16', c3: '#0D1514', accent: '#FBBF24', accentSoft: 'rgba(251,191,36,0.36)', rim: 'rgba(56,189,248,0.22)', gx: 0.44, gy: 0.50, seed: 3, title: '青瓷杯注茶 · 琥珀茶汤特写', sub: '高光通透拉丝 · 升格 60fps 质感', delta: 0.52, camMotion: { type: 'static', label: '三脚架微距定格', speed: '稳', conf: 0.92 } },
          { id: 'tea4', assetKey: 'tea_4', timeSec: 10.6, timeLabel: '00:11', c1: '#0D2124', c2: '#1E2923', c3: '#091114', accent: '#EAB308', accentSoft: 'rgba(234,179,8,0.28)', rim: 'rgba(52,211,153,0.30)', gx: 0.62, gy: 0.42, seed: 4, title: '缓慢拉远竹林 · 东方留白收尾', sub: '微缩庭院全景 · 呼吸感静谧落幕', delta: 0.44, camMotion: { type: 'pull', label: '呼吸缓拉远', speed: '慢', conf: 0.87 } }
        ]),
        audioFacts: buildDemoAudioFacts({
          duration: 14.0,
          pauses: [
            { start: 2.9, end: 3.3, dur: 0.4 },
            { start: 6.7, end: 7.1, dur: 0.4 },
            { start: 10.2, end: 10.6, dur: 0.4 }
          ],
          peakRanges: [
            [0.2, 2.5],
            [7.2, 9.8]
          ],
          speechRatio: 0.08,
          onsetPerSec: 1.45,
          baseFloor: 0.18,
          transcriptSegments: [
            { s: 0.0, e: 3.2, text: '[环境音] 江南细雨敲打青瓦 + 远处轻风声（零人声破屏）', src: 'demo' },
            { s: 3.2, e: 7.0, text: '[拟音 SFX] 红泥炭炉轻微噼啪爆裂 + 水壶沸腾低吟', src: 'demo' },
            { s: 7.0, e: 10.5, text: '[ASMR 峰值] 琥珀茶汤注入青瓷杯的清脆水流声（音量拉至 125%）', src: 'demo' },
            { s: 10.5, e: 14.0, text: '[空灵古琴] 单音渐起叠雨声淡出，诱导循环回看', src: 'demo' }
          ]
        }),
        deepDiagnosis: normDiag(
          {
            genreDetected: 'ai_film',
            auditVerdict: 'worth_copy',
            inferredAudience: { key: 'general', label: '泛娱乐/深夜助眠路人', reason: '无口播弱说教，靠极简微缩奇观与雨声 ASMR 吃泛情绪解压流量' },
            dualAxisEval: {
              trafficTier: 4.5,
              trafficReason: '0.8s 掌心微缩青瓦屋檐+冷青撞暖灯形成强视觉异质奇观，留存极稳',
              conversionTier: 2.8,
              conversionReason: '纯感官氛围片天然适合涨粉/壁纸/接茶具软广，直接挂车带货转化偏弱',
              wildBonusNote: ''
            },
            verdict: '零出镜靠“掌心微缩模型稀缺感 + 2600K 炭火撞冷青雨 + 水流 ASMR”打穿深夜助眠/解压流量池。',
            coreEngine: '外冷内暖的庇护所心理安全感 × 中景→近景→超微距流体→全景拉远的四段解压情绪阶梯。',
            uncopyableBonus: [
              '原片自带的成熟治愈大号夜猫子粉丝池（晚 22:00 后初始推送权重高）',
              '精准调教后的多层拟音混音（雨声/炭火/注茶分层压低频），单靠纯画面默片完播会掉一半'
            ],
            copyableSkeleton: [
              '0-3s 用「巴掌大移轴微缩比例 + 冷青撞 2600K 暖灯」0.8 秒内锁住手指',
              '第 7 秒必给一个“高透明度热流体特写”（注茶/浇汤/冲咖啡）拉满多巴胺峰值',
              '尾镜缓慢拉远回到暗青留白空间，与首镜色调首尾闭合制造无痛循环播放'
            ],
            hook3s: {
              visual: '0.0-3.2s 青苔微型屋檐与 2700K 纸灯笼在冷青细雨中缓慢前推，移轴极浅景深瞬间打破常规风景片视觉疲劳',
              audio: '0.2s 直接铺满高频细雨打瓦声，不加任何废话旁白或吵闹卡点鼓点，戴耳机立刻触发听觉降噪放松',
              contrast: '窗外冰冷潮湿的深青雨夜 vs 檐下巴掌大小屋里滚烫微亮的红泥炭炉，形成强烈“躲雨避世”心理对比',
              whyWorks: '刷信息流时用户处于高频刺激疲劳期，突然切入极慢节奏的微缩庇护所画面，大脑会在 1.2 秒内自动刹车停留'
            },
            shotEvidence: [
              {
                shotIdx: 1,
                timeRange: '0.0-3.2s',
                quoteOrVisual: '青苔微缩青瓦檐下纸灯笼微晃，雨滴落入微型青石水洼激起同心涟漪',
                camMotion: '缓慢前推 · 90mm 移轴浅景深',
                humanTrigger: '审美稀缺猎奇 + 避世安全感',
                antiScrollWhy: '“巴掌大却细节逼真”的移轴玩具反差让大脑停下来分辨是真模型还是 AI',
                ifCutImpact: '若删掉屋檐外景直接进室内煮茶，立刻丢失“外冷内暖”庇护所反差，前 3 秒停留率会暴跌 35%+'
              },
              {
                shotIdx: 2,
                timeRange: '3.2-7.0s',
                quoteOrVisual: '半卷竹帘后的微型老木桌上红泥炭炉暗火明暗呼吸，紫砂壶嘴升起绵密白汽',
                camMotion: '平滑右摇 · 微距近景',
                humanTrigger: '温暖陪伴感 + 期待下文（水烧开了要干嘛）',
                antiScrollWhy: '白汽持续升腾配合炭火噼啪拟音，建立出“马上要倒茶”的视觉因果悬念',
                ifCutImpact: '删掉此镜直接从屋檐跳到杯口倒茶，空间衔接会断裂，观众感受不到茶屋的温暖包裹感'
              },
              {
                shotIdx: 3,
                timeRange: '7.0-10.5s',
                quoteOrVisual: '逆光穿透清亮琥珀色茶汤丝滑注入微型青瓷杯，水面泛起金色波纹与热汽',
                camMotion: '三脚架微距定格 · 超特写',
                humanTrigger: 'ASMR 感官解压峰值（流体 + 水声）',
                antiScrollWhy: '全片唯一高动态流体释放点，配合 125% 清脆倒水声带来极强物理治愈多巴胺',
                ifCutImpact: '删掉此镜整条片子只剩静态空镜，缺少视觉高潮释放，点赞率与完播复刷率会直接腰斩'
              },
              {
                shotIdx: 4,
                timeRange: '10.5-14.0s',
                quoteOrVisual: '镜头缓慢退入深青竹林雨幕，只剩远处巴掌大木茶寮一扇暖黄小窗发亮',
                camMotion: '呼吸缓拉远 · 移轴全景',
                humanTrigger: '东方留白回味 + 无缝循环错觉',
                antiScrollWhy: '画面收缩回深青寂静，情绪从高潮柔和回落，让人下意识看完并再看一遍',
                ifCutImpact: '若在倒茶处戛然而止，会像半截素材缺少作品感，观众来不及产生“收藏当晚安视频”的冲动'
              }
            ],
            commentInsights: {
              realTrigger: '观众最常讨论“这是纯手工微缩模型还是 AI 做的？”以及“戴耳机听倒茶声太助眠了，求下一期做雨夜面馆/书店”',
              audienceGaps: [
                '普通观众看不出这是即梦/可灵首帧+图生视频两步做出来的，容易追问工具和参数',
                '想看更多“恶劣天气 + 温暖微型小屋”的系列点菜场景'
              ],
              sequelIdeas: [
                '《暴雪深夜微缩拉面摊》：漫天冷蓝大雪撞热腾腾红灯笼与豚骨拉面冒热气',
                '《雷雨天微缩树洞面包房》：巨木树洞内 2500K 烤箱金光 + 切开脆皮面包咔嚓声',
                '《台风夜海边微缩旧书店》：窗外深蓝巨浪拍岸 + 室内暖黄台灯翻书沙沙声'
              ]
            },
            conversionTraps: [
              { type: '收藏', detail: '7.0-10.5s 倒茶水声+雨声白噪音直击失眠人群，“存下来睡前循环听”是核心收藏动因' },
              { type: '评论', detail: '首评置顶用三选一点菜法（面馆 / 书店 / 猫咖）承接观众情绪，评论率比硬求赞高 3 倍' },
              { type: '转发', detail: '14 秒极简无文字纯氛围治愈片，极易被“发给加班/失眠的朋友看一眼”带来自然转发' }
            ],
            pitfallsAndAngles: {
              pitfalls: [
                '注茶水流穿模坑：单靠首帧 I2V 第 3 秒后水柱极易断裂漂浮 → 镜 03 必走首尾双帧夹逼且在剪映裁掉最后 0.9 秒',
                '无声默片坑：AI 生成视频默认无声，直接发完播率必崩 → 剪映必须叠加 3 层声音（底层雨声 35% + 中层炭火 20% + 第7秒倒水声 125%）',
                '塑料玩具味坑：静图词一旦混入 3D render/glossy 会像廉价盲盒 → 必须锁死 35mm 胶片微颗粒与湿润青苔真实肌理'
              ],
              angles: [
                '【餐饮/美食治愈号】换成「暴雪深夜拉面摊 / 炭火烤红薯摊」，把倒茶换成浇高汤热汽高潮',
                '【助眠/读书/禅意号】做成「二十四节气微缩书房」连载系列，每期换一种节气雨雪声音',
                '【AI 教程/工具变现号】前 3 秒先放本片成片锁人，第 4 秒切分屏拆解“3 步免费生成流程”拉关注转化'
              ]
            }
          },
          { mode: 'ai', genre: 'ai_film' }
        ),
        result: window.VF.llm.normalizeAIResult({
          meta: {
            summary: '用“移轴微缩模型感 + 江南冷翠雨幕撞 2600K 暖炭金”打造零出镜治愈系爆款。',
            factStatus: '基于 4 帧实测色温光比 + 移轴微距焦段反推'
          },
          visualDna: {
            stylePositioning: '东方手工微缩模型摄影（Tilt-shift Diorama），精致苔藓、实木竹帘与粗陶手作肌理。',
            colorAndLighting: '外冷内暖经典电影对比：窗外冷青绿雨雾碰撞室内 2600K 暖橘炭火与纸灯笼主光，层次通透。',
            lensAndTexture: '90mm 微距移轴极浅景深，柔和虚化边缘，实拍 35mm 微微颗粒消除 AI 塑料感。',
            consistencyAnchor: '同一座古朴微型竹木茶寮，青苔石阶、半卷竹帘、朱泥小炭炉与一把温润紫砂迷你壶',
            characterSheetPrompt: '东方微缩手工模型，青苔木质茶寮桌面与红泥小炭炉、迷你紫砂茶壶，柔和中性影棚顶光，微距模型展示图，细节逼真，干净纯深灰背景',
            platformTips: '先在即梦/可灵出完 4 张高清首帧静图定质感，再走首帧图生视频；镜 03 倾倒茶汤建议走首尾双帧夹逼防止水流穿模。',
            stylePrefixZh: '移轴微缩立体模型摄影质感，江南烟雨冷翠与2600K炭火暖金反差，90mm微距极浅景深，东方治愈美学，实拍电影肌理',
            stylePrefixEn: 'tilt-shift miniature diorama photography, Jiangnan misty teal contrasting with warm 2600K charcoal amber glow, 90mm macro shallow depth of field, tactile handmade textures, subtle 35mm film grain'
          },
          shots: [
            {
              shotNo: '镜头 01',
              sourceFrameIndex: 1,
              duration: '0.0-3.2s',
              role: '3秒吸睛定调',
              genStrategy: 'i2v_first',
              genParams: '9:16 · 5s · 首帧图生视频',
              subjectAction: '青苔微缩屋檐下暖黄纸灯笼轻晃，细雨沿着微型青瓦滴落水洼激起涟漪。',
              cameraAndLighting: '中景移轴平视微推，窗外冷青雾气与屋檐暖灯形成强烈视觉反差，瞬间破划走惯性。',
              imagePromptZh: '移轴微缩摄影，江南青瓦微型茶寮屋檐，青苔石阶湿润反光，檐下一盏暖橘手工纸灯笼柔和亮起，细密雨丝落在青石小水洼上，背景竹林雾气朦胧，极浅景深',
              imagePromptEn: 'Tilt-shift miniature photography of a mossy Chinese tiled tea pavilion eaves, glowing warm handmade paper lantern, fine rain falling onto wet stone puddles, misty bamboo forest background, macro shallow depth of field',
              motionPromptZh: '镜头极其缓慢平稳向前微推，细腻雨丝自然飘落，水洼激起轻柔同心涟漪，纸灯笼随微风轻轻摆动',
              motionPromptEn: 'Very slow smooth dolly push-in, delicate raindrops falling continuously, gentle concentric ripples forming in stone puddle, paper lantern swaying slightly in soft breeze',
              promptZh: '移轴微缩摄影，江南青瓦茶寮屋檐下暖灯轻晃，镜头缓慢微推，细雨敲打湿润青石激起涟漪，雾气朦胧，东方治愈质感',
              promptEn: 'Tilt-shift miniature Chinese tea pavilion eaves in misty rain, slow gentle push-in as raindrops create ripples in wet stone puddles under a softly swaying warm paper lantern',
              negativePrompt: 'plastic texture, cartoon, oversaturated, giant hands, text, watermark, flickering',
              continuityBridge: { fromPrev: '开场首镜直接确立冷青撞暖橘视觉基调', toNext: '沿屋檐暖光自然切入室内红泥炭炉特写' },
              slots: { subject: '青瓦茶寮与暖黄纸灯笼', scene: '细雨朦胧的江南竹林微缩庭院', lightColor: '冷青雨幕撞2700K暖黄灯光', motion: '镜头极其缓慢平稳向前微推' }
            },
            {
              shotNo: '镜头 02',
              sourceFrameIndex: 2,
              duration: '3.2-7.0s',
              role: '温暖视觉核心',
              genStrategy: 'subject_ref',
              genParams: '9:16 · 5s · 主体参考图生视频',
              subjectAction: '竹帘微卷的微型木桌上，红泥小炭炉暗火微闪，迷你紫砂茶壶嘴正袅袅升起绵密白汽。',
              cameraAndLighting: '微距近景轻微横移，2600K 暖橘炭火与侧逆主光勾勒白色水汽轮廓，氛围极致静谧。',
              imagePromptZh: '微距近景静帧，半卷竹帘后的微型老木桌，红泥小炭炉内橘红炭火微光闪烁，一把精致迷你紫砂壶坐于炉上，壶嘴冒出清晰细腻的白色热茶蒸汽，窗外青雨虚化',
              imagePromptEn: 'Macro close-up still frame of a miniature weathered wooden table behind a rolled bamboo blind, tiny terracotta charcoal stove glowing softly with warm embers, miniature clay teapot steaming delicately, misty teal rain blurred outside',
              motionPromptZh: '微距镜头平稳极慢向右横移，壶嘴白汽自然袅袅升腾消散，炭火暗红火星轻微明暗呼吸，木桌与竹帘完全静止稳固',
              motionPromptEn: 'Ultra-smooth subtle rightward macro tracking shot, delicate white steam rising and dissipating organically from teapot spout, charcoal embers pulsing softly, table and bamboo blind completely rock-steady',
              promptZh: '微缩模型近景平稳右移，红泥小炭炉暖火微闪，迷你紫砂壶正袅袅升起白色茶蒸汽，竹帘外青雨朦胧，极致东方治愈质感',
              promptEn: 'Miniature diorama macro tracking right, tiny terracotta charcoal stove glowing gently as delicate white steam rises from a miniature clay teapot against misty teal rain outside bamboo blinds',
              negativePrompt: 'deformed fire, cartoon smoke, messy clutter, plastic skin, text, watermark, morphing',
              continuityBridge: { fromPrev: '延续首镜暖橘主光，景别从外檐推进至桌面炭炉近景', toNext: '可截取本镜稳态木桌与青雨背景作下镜倒茶参考' },
              slots: { subject: '红泥小炭炉与冒白汽迷你紫砂壶', scene: '半卷竹帘后的微缩老木茶桌', lightColor: '2600K炭火暖橘与侧逆光勾勒茶汽', motion: '微距镜头平稳极慢向右横移' }
            },
            {
              shotNo: '镜头 03',
              sourceFrameIndex: 3,
              duration: '7.0-10.5s',
              role: '高潮解压特写',
              genStrategy: 'i2v_flf',
              genParams: '9:16 · 5s · 首尾双帧夹逼防穿模',
              subjectAction: '清透琥珀色茶汤稳稳注入微型青瓷茶杯，杯口热气氤氲，茶面泛起细腻金光波纹。',
              cameraAndLighting: '超微距特写定格，逆光穿透清亮茶汤产生宝石般折射，情绪与视觉解压感达全片峰值。',
              imagePromptZh: '超微距摄影静帧，微型青瓷釉面茶杯置于古木桌，倾斜紫砂壶嘴正对杯口准备注茶，逆光下陶瓷釉面泛出温润高光，周围柔和虚化',
              imagePromptEn: 'Extreme macro still frame of a miniature celadon porcelain teacup on aged wood, clay teapot spout poised just above rim ready to pour, warm rim light catching ceramic glaze, dreamy blurred surroundings',
              endFramePromptZh: '超微距摄影静帧，微型青瓷茶杯内已注满八分满清亮琥珀色茶汤，水面荡漾细腻金色反光涟漪，杯口飘起薄雾热汽',
              endFramePromptEn: 'Extreme macro still frame of the miniature celadon teacup filled 80% with luminous amber tea, delicate golden specular ripples on surface, wispy steam rising',
              motionPromptZh: '固定三脚架微距机位，清透琥珀色茶水丝滑连贯地注入青瓷杯，水面缓缓升起并泛出细腻真实物理波纹，薄雾热汽上升',
              motionPromptEn: 'Locked-off macro tripod shot, luminous translucent amber tea pours smoothly and steadily into the celadon cup, liquid level rises naturally with crisp physical surface ripples and gentle steam',
              promptZh: '超微距特写，琥珀色清亮茶汤丝滑注入微型青瓷杯，逆光穿透水柱闪出暖金折射，热汽轻升，极度解压治愈',
              promptEn: 'Extreme macro locked shot of crystal-clear amber tea pouring smoothly into a miniature celadon cup, golden backlit liquid refractions and gentle steam',
              negativePrompt: 'splashing wildly, deformed liquid, floating water, extra teapot, text, watermark',
              continuityBridge: { fromPrev: '从紫砂壶推进至注茶杯口超特写，形成景别阶梯峰值', toNext: '茶杯热气定格后柔和叠化拉远至庭院全景' },
              slots: { subject: '琥珀茶汤与微型青瓷茶杯', scene: '逆光通透的微缩木质茶席', lightColor: '琥珀暖金逆光穿透茶汤折射', motion: '固定三脚架机位，茶水丝滑注入起微纹' }
            },
            {
              shotNo: '镜头 04',
              sourceFrameIndex: 4,
              duration: '10.5-14.0s',
              role: '静谧留白收尾',
              genStrategy: 'i2v_first',
              genParams: '9:16 · 5s · 首帧缓慢拉远',
              subjectAction: '镜头缓缓退离温暖茶室，露出一整座藏在深绿微缩竹林与细雨中的发光小茶寮。',
              cameraAndLighting: '全景移轴缓拉，画面四周渐入深青静谧，仅茶寮暖窗亮着，制造极致回味与循环完播感。',
              imagePromptZh: '移轴微缩全景静帧，深绿烟雨竹林深处藏着一座精致古朴的小木茶寮，窗内透出温暖柔黄灯光与细微茶烟，周围青石小径与湿润苔藓，安静东方留白构图',
              imagePromptEn: 'Wide tilt-shift miniature diorama of a cozy traditional wooden tea house nestled deep in misty dark-green bamboo woods, warm amber light glowing from its tiny window, mossy stone path, serene negative space composition',
              motionPromptZh: '镜头如呼吸般极其缓慢平滑向后拉远，竹叶在细雨中轻轻颤动，窗内茶烟悠然飘散，整体结构完全稳固',
              motionPromptEn: 'Slow breathing smooth dolly pull-back revealing the tiny glowing tea pavilion amid misty bamboo, leaves trembling subtly in soft rain, tranquil stable framing',
              promptZh: '移轴微缩全景缓慢拉远，烟雨竹林深处发光的古朴小茶寮，暖窗茶烟氤氲，宁静东方留白收尾',
              promptEn: 'Slow dolly pull-back on a tiny warm-lit wooden tea house tucked inside a misty emerald miniature bamboo forest, serene tranquil ending',
              negativePrompt: 'warped architecture, fast zoom, sudden cut, text, watermark, muddy contrast',
              continuityBridge: { fromPrev: '由杯口特写大幅释放至全景，形成完美情绪落点', toNext: '尾帧构图可无缝衔接首镜实现循环播放' },
              slots: { subject: '烟雨竹林里发光的微缩木茶寮', scene: '深青湿润苔藓与静谧竹林全景', lightColor: '四周深青静谧衬托中心暖黄孤灯', motion: '镜头极其缓慢平滑向后拉远' }
            }
          ],
          aiEditingGuide: {
            trimAdvice: '即梦/可灵 5 秒成片最后 0.9 秒易出现水汽变形，进剪映每镜只裁取 0.3s~3.7s 精华稳态段，配合 0.3s 叠化转场最丝滑。',
            sfxKeywords: ['江南细雨白噪音', '炭火轻微噼啪声', '温水慢倒茶声'],
            bgmKeywords: ['古琴禅意纯音乐', '空灵治愈轻音乐']
          },
          retentionCurve: {
            paceType: '阶梯解压 · 首镜反差锁屏',
            maxFlatGapSec: 3.8,
            beats: [
              { t: 0.3, shotIdx: 1, intensity: 88, infoDensity: 72, tag: '冷暖反差钩子', whyStay: '青雨暖灯微缩奇观破划走' },
              { t: 3.4, shotIdx: 2, intensity: 82, infoDensity: 76, tag: '视觉温暖核', whyStay: '近景炭火白汽制造沉浸陪伴' },
              { t: 7.2, shotIdx: 3, intensity: 95, infoDensity: 84, tag: '注茶解压高潮', whyStay: '超微距逆光水流拉满多巴胺' },
              { t: 10.6, shotIdx: 4, intensity: 74, infoDensity: 65, tag: '全景留白循环', whyStay: '温暖远景诱导点赞收藏循环看' }
            ]
          },
          blueprintMatrix: {
            lockedSkeleton30: [
              { dim: 'hookType', label: '0-3s 外冷内暖强烈色温反差奇观', keepRule: '决定滑动信息流第一眼停留率' },
              { dim: 'shotLadder', label: '中景入画 → 近景炉火 → 超微距流体高潮 → 全景拉远留白', keepRule: '经典四段式解压情绪曲线不可打乱' }
            ],
            mutatedFlesh70: [
              { slot: 'openingVisual', dupRisk: 'HIGH', originalRef: '江南雨夜国风茶寮 + 紫砂煮茶', rewriteTemplate: '换成「暴雪深夜拉面摊 / 森林树洞烘培屋 / 赛博胶囊咖啡馆」', diffRule: '更换核心场景与流体食物即可 100% 原创且不掉爆款率' }
            ]
          },
          publishKit: {
            commentTraps: [
              { role: '自发首评置顶', text: '戴上耳机听雨声和倒茶声真的秒睡，你们想看下一期做什么微缩场景？（面馆 / 书店 / 猫咖）', timing: '发后3分钟内' }
            ],
            tagMatrix: { broad: ['#治愈系风景', '#微缩世界'], niche: ['#国风美学', '#AI视频创作'], longTail: ['#下雨天煮茶白噪音', '#解压沉浸式微缩'] },
            coverAbTest: {
              planA: { angle: '静谧氛围冲击', coverText: '躲进雨夜小茶寮', frameIdx: 2 },
              planB: { angle: '视觉猎奇悬念', coverText: '巴掌大的江南茶室', frameIdx: 1 },
              switchRule: '发后 1 小时点击率低于 5% 即无缝换 B 封面'
            }
          },
          pitfalls: [
            { head: '注茶水流易断开穿模', body: '镜 03 务必开启首尾双帧夹逼，或点急救箱勾选「一动就融化」锁死物理刚性。' },
            { head: 'AI 塑料玩具感过重', body: '若静图质感偏假，点急救箱勾选「AI塑料味」自动剥离 glossy 并注入 35mm 胶片实拍肌理。' }
          ]
        })
      },

      ai_cyber_rain: {
        key: 'ai_cyber_rain',
        mode: 'ai',
        genre: 'ai_film',
        badge: 'AI 电影质感',
        name: '赛博雨夜咖啡短片',
        desc: '青蓝霓虹碰撞暖金蒸汽 · 电影级运镜',
        platform: 'runway_sora',
        material: '未来赛博雨夜街头，霓虹蓝紫水洼倒影中，玻璃幕墙后的极简深夜咖啡馆透出温暖金光，机械臂平稳萃取浓醇咖啡。',
        frames: buildDemoFrames([
          { id: 'cyb1', assetKey: 'cyber_1', timeSec: 0.3, timeLabel: '00:00', c1: '#090D1E', c2: '#1A1336', c3: '#060912', accent: '#38BDF8', accentSoft: 'rgba(56,189,248,0.36)', rim: 'rgba(236,72,153,0.36)', gx: 0.36, gy: 0.36, seed: 5, title: '霓虹雨夜水洼 · 低机位前推', sub: '青蓝粉紫倒影 · 电影级 35mm 变形宽银幕', delta: 0.34, camMotion: { type: 'push', label: '低机位快推', speed: '中', conf: 0.9 } },
          { id: 'cyb2', assetKey: 'cyber_2', timeSec: 3.1, timeLabel: '00:03', c1: '#101424', c2: '#2C1D14', c3: '#080B14', accent: '#F59E0B', accentSoft: 'rgba(245,158,11,0.42)', rim: 'rgba(56,189,248,0.30)', gx: 0.64, gy: 0.44, seed: 6, title: '雨滴玻璃窗 · 暖金吧台反差', sub: '穿越冷雨玻璃进入温暖空间', delta: 0.54, camMotion: { type: 'push', label: '穿窗焦段前推', speed: '中', conf: 0.85 } },
          { id: 'cyb3', assetKey: 'cyber_3', timeSec: 6.4, timeLabel: '00:06', c1: '#18141E', c2: '#311D10', c3: '#090B12', accent: '#FBBF24', accentSoft: 'rgba(251,191,36,0.40)', rim: 'rgba(129,140,248,0.28)', gx: 0.50, gy: 0.48, seed: 7, title: '金属机械臂拉花 · 微距金光', sub: '冷硬机械工艺与热腾咖啡香交织', delta: 0.46, camMotion: { type: 'pan_right', label: '弧形微右移', speed: '慢', conf: 0.87 } }
        ]),
        audioFacts: buildDemoAudioFacts({
          duration: 10.0,
          pauses: [
            { start: 2.9, end: 3.2, dur: 0.3 },
            { start: 6.1, end: 6.5, dur: 0.4 }
          ],
          peakRanges: [
            [0.1, 2.8],
            [6.6, 9.4]
          ],
          speechRatio: 0.05,
          onsetPerSec: 2.1,
          baseFloor: 0.22,
          transcriptSegments: [
            { s: 0.0, e: 3.1, text: '[环境音] 城市暴雨高频声 + 低沉 Synthwave 贝斯脉冲', src: 'demo' },
            { s: 3.1, e: 6.4, text: '[声场转场] 3.1s 推门风铃一响，窗外暴雨声瞬间低通变闷', src: 'demo' },
            { s: 6.4, e: 10.0, text: '[微距拟音] 意式咖啡蒸汽滋滋声 + 轻爵士钢琴和弦落点', src: 'demo' }
          ]
        }),
        deepDiagnosis: normDiag(
          {
            genreDetected: 'ai_film',
            auditVerdict: 'worth_copy',
            inferredAudience: { key: 'urban_skeptic', label: '都市高防备/审美党', reason: '35mm 变形宽银幕电影质感克制零叫卖，吃都市视觉审美与咖啡生活方式人群' },
            dualAxisEval: {
              trafficTier: 4.4,
              trafficReason: '3.1s 声场骤闷穿透玻璃转场极具感官反差，10 秒短片完播复播率极高',
              conversionTier: 3.1,
              conversionReason: '可作为咖啡馆/饮品品牌片或 AI 教学引流钩子，缺显性口播筛人与 CTA',
              wildBonusNote: ''
            },
            verdict: '10 秒极简三段式电影感爆款：靠“空间声场骤闷转场 + 冰冷机械做滚烫咖啡”的反差情绪拉爆完播。',
            coreEngine: '第 3.1 秒“雨声骤闷 + 焦点穿玻璃”一秒完成户外窒息冷感向室内暖金安全感的感官切换。',
            uncopyableBonus: [
              'Runway Gen-4 / 变形宽银幕镜头炫光质感带来的电影票价错觉',
              '精准卡在 3.1s 的“低通滤波雨声变闷”音频处理（只拼无声画面会丢掉一半惊艳度）'
            ],
            copyableSkeleton: [
              '首镜必须贴地低机位拍水面反射，画面尽头埋一个“发暖光的锚点目标”牵引视线',
              '第 3 秒做一次物理介质穿越（穿雨玻璃/推木门/掀布帘），制造空间归属切换爽感',
              '高潮镜必用“冰冷材质 vs 温热食物/烟火气”对撞（机械臂×热拿铁 / 钢铁×烤串）'
            ],
            hook3s: {
              visual: '0.0-3.1s 24mm 超低机位贴着霓虹水洼前推，青蓝粉紫倒影在雨滴中破碎，视线自然被远处 2800K 暖金咖啡窗吸住',
              audio: '0.1s 高密度城市暴雨与低频贝斯齐发，制造高信息密度大片开场压迫感',
              contrast: '90% 冰冷赛博暗街面积 vs 10% 远景暖金窗户面积，强趋光本能迫使观众想走近看清里面有什么',
              whyWorks: '人类视觉天生追随暗场中唯一的暖光源，加之超低贴地视角在竖屏手机上极具稀缺电影感'
            },
            shotEvidence: [
              {
                shotIdx: 1,
                timeRange: '0.0-3.1s',
                quoteOrVisual: '贴地积水水洼倒映青蓝洋红霓虹，雨滴打碎水面，远处玻璃咖啡馆亮着 2800K 暖金灯',
                camMotion: '低机位快推 · 24mm 变形广角',
                humanTrigger: '趋光好奇本能 + 电影大片稀缺感',
                antiScrollWhy: '前进运镜把观众拉向暖灯窗户，产生“镜头马上要进屋了”的强空间预期',
                ifCutImpact: '若删掉户外雨街直接从室内拉花开场，冰冷赛博与温暖咖啡馆的孤独救赎对比彻底消失'
              },
              {
                shotIdx: 2,
                timeRange: '3.1-6.4s',
                quoteOrVisual: '焦平面从贴满滑落雨珠的冷玻璃丝滑切换穿透到室内暖金吧台与冒汽手冲壶',
                camMotion: '穿窗焦段前推 · 焦点转移',
                humanTrigger: '空间穿越爽感 + 温度骤升慰藉',
                antiScrollWhy: '焦点转移 + 雨声变闷在 1 秒内同时发生，视听双通道共同完成“进屋避雨”的代入感',
                ifCutImpact: '删掉穿窗镜直接硬切吧台，空间逻辑跳脱，观众会觉得是两段毫不相干的 AI 拼贴素材'
              },
              {
                shotIdx: 3,
                timeRange: '6.4-10.0s',
                quoteOrVisual: '哑光拉丝黑钛机械臂稳稳倒入细腻奶泡，侧逆暖光打透咖啡杯上升热汽，背景留冷蓝雨景散景',
                camMotion: '弧形微右移 · 85mm 浅景深微距',
                humanTrigger: '冷硬科技与滚烫烟火的情绪记忆点',
                antiScrollWhy: '反差主体（机械臂做手工拉花）具备强社交谈资，让观众看完立刻想转发或问“这是哪部电影”',
                ifCutImpact: '若换成普通真人手倒咖啡，立刻沦为平庸探店广告，赛博科幻的记忆钩子全毁'
              }
            ],
            commentInsights: {
              realTrigger: '评论区高赞常聚焦“2077 年凌晨三点加班完能喝到这杯咖啡我能哭死”与“求问这运镜用 Runway 还是可灵做的”',
              audienceGaps: [
                '观众对“怎么在剪映里做出进屋后雨声变闷”的声音转场极感兴趣',
                '想看更多赛博废土里的人间烟火反差场景'
              ],
              sequelIdeas: [
                '《赛博暴雨夜的机械臂路边煎饼摊》：全息招牌冷蓝光下滋滋作响的焦黄脆煎饼',
                '《2099 太空舱窗外星云与一碗热泡面》：深空冰冷蓝黑撞 2700K 泡面热汽特写',
                '《废土机甲维修厂里的深夜烤橘子》：生锈巨型机甲手指旁的小暖炉炭火微距'
              ]
            },
            conversionTraps: [
              { type: '点赞', detail: '10 秒极短高密度结构，完播率轻松破 65%，机械臂拉花反差瞬间触发情绪点赞' },
              { type: '评论', detail: '不解释工具名，评论区自然涌入“这是电影还是 AI？”讨论并带动二次推荐' },
              { type: '收藏', detail: 'AIGC 从业者与视觉设计师会主动收藏作运镜与声场转场参考模板' }
            ],
            pitfallsAndAngles: {
              pitfalls: [
                'Runway 重绘鬼畜坑：在 I2V 运镜词里误写 8k/photorealistic 会导致玻璃雨滴剧烈闪烁 → 切 Runway 运镜轨已自动剥离静态画风词',
                '穿窗融化坑：镜 02 焦段跨度大，单首帧极易把雨滴融成模糊泥块 → 必须开首尾双帧夹逼锁住室内吧台终态',
                '霓虹乱码坑：赛博街景默认自带畸形英文/汉字灯牌 → 点急救箱勾选「清中文字乱码」彻底消掉畸形招牌'
              ],
              angles: [
                '【打工人情绪疗愈号】配 1 句 10 字以内深夜字幕（如“凌晨两点，城市留给你的最后一杯热意”）拉满转发',
                '【咖啡/饮品品牌广告】第 3 镜把双层玻璃杯换成自家品牌杯型做低成本电影级新品先导片',
                '【AIGC 教学变现号】做“同一段赛博提示词：即梦 vs 可灵 vs Runway 横评”，吃工具对比大流量'
              ]
            }
          },
          { mode: 'ai', genre: 'ai_film' }
        ),
        result: window.VF.llm.normalizeAIResult({
          meta: { summary: '以“冷青雨夜反光 → 穿越雨滴玻璃 → 暖金机械咖啡”完成极强电影叙事转场。', factStatus: '基于 3 帧高反差冷暖实测反推' },
          visualDna: {
            stylePositioning: '银翼杀手式新黑色科幻电影摄影，湿润柏油反光与工业金属实拍肌理。',
            colorAndLighting: '青蓝/洋红霓虹冷底色强烈碰撞 2800K 吧台钨丝暖金，高对比度暗调光比。',
            lensAndTexture: '35mm 变形宽银幕镜头轻微水平炫光，微细胶片颗粒，杜绝廉价 CGI 光滑塑料感。',
            consistencyAnchor: '同一间雨夜赛博街角玻璃咖啡馆，深色拉丝金属吧台与暖金悬垂钨丝吊灯',
            characterSheetPrompt: '未来赛博极简拉丝钛金属咖啡吧台与双臂精密咖啡机，中性影棚测光，实拍工业设计细节，无文字纯净背景',
            platformTips: 'Runway Gen-4 运镜轨已自动剔除静态画风避免画面闪烁；镜 02 穿窗镜头建议用首尾双帧夹逼。',
            stylePrefixZh: '新黑色科幻电影实拍质感，湿润雨夜霓虹冷蓝碰撞2800K暖金钨丝光，35mm变形镜头质感，实拍微颗粒',
            stylePrefixEn: 'neo-noir sci-fi live-action cinematography, wet neon cyan colliding with 2800K warm tungsten amber, 35mm anamorphic lens flare, tactile realistic metal textures, subtle film grain'
          },
          shots: [
            {
              shotNo: '镜头 01',
              sourceFrameIndex: 1,
              duration: '0.0-3.1s',
              role: '电影感视觉钩子',
              genStrategy: 'i2v_first',
              genParams: '9:16 · 5s · Runway I2V',
              subjectAction: '超低机位贴近积水霓虹街道，细雨敲打水洼倒映出远方亮着暖金光的街角咖啡馆。',
              cameraAndLighting: '24mm 广角贴地推进，冰冷雨街与远方暖窗形成极强趋光叙事张力。',
              imagePromptZh: '电影实拍静帧，雨夜赛博都市湿润柏油街道超低机位，积水水洼清晰倒映青蓝与粉紫霓虹光影，画面尽头一座透明玻璃咖啡馆透出温暖2800K金光，空气漂浮雨雾',
              imagePromptEn: 'Live-action cinematic still frame, ultra-low angle on a rain-slicked futuristic asphalt street, puddles mirroring cyan and magenta neon, distant glass corner cafe glowing with warm 2800K amber light, misty rain atmosphere',
              motionPromptZh: '超低机位贴近水面平稳向前推进，雨滴密集落入水洼溅起微细水花与晃动霓虹倒影',
              motionPromptEn: 'Smooth ultra-low dolly glide forward over wet asphalt, steady rain splashing tiny ripples across neon reflections, crisp stable buildings',
              promptZh: '雨夜未来街头超低机位贴地前推，霓虹水洼倒影晃动，前方透明咖啡馆透出温暖金光，电影级质感',
              promptEn: 'Ultra-low dolly glide over rain-soaked neon street toward a warmly lit glass cafe in a futuristic midnight downpour, anamorphic cinematography',
              negativePrompt: 'cartoon, anime, text, garbled neon sign, plastic reflection, shaky camera',
              continuityBridge: { fromPrev: '低机位雨夜霓虹直接锁屏', toNext: '逼近玻璃窗后切至雨滴焦外转场进入室内' },
              slots: { subject: '湿润雨街水洼与街角玻璃咖啡馆', scene: '午夜细雨霓虹都市街头', lightColor: '青蓝洋红霓虹撞远方暖金灯', motion: '超低机位贴近水面平稳前推' }
            },
            {
              shotNo: '镜头 02',
              sourceFrameIndex: 2,
              duration: '3.1-6.4s',
              role: '冷暖穿越转场',
              genStrategy: 'i2v_flf',
              genParams: '9:16 · 5s · 首尾双帧夹逼',
              subjectAction: '前景布满细密滑落雨珠的落地玻璃迅速虚化，焦点丝滑切入温暖金黄的极简咖啡吧台。',
              cameraAndLighting: '前景冷湿雨滴遮挡与室内 2800K 暖灯形成强烈包裹安全感。',
              imagePromptZh: '电影近景静帧，焦平面锁定在贴满晶莹雨珠的咖啡馆落地窗玻璃上，玻璃后方柔和虚化出暖金钨丝吊灯与极简深色金属吧台',
              imagePromptEn: 'Cinematic close-up focused sharply on rain droplets clinging to a cafe glass window, warm amber tungsten bulbs and minimalist brushed metal counter softly blurred behind',
              endFramePromptZh: '电影中近景静帧，焦点已完全穿透玻璃清晰落在室内暖金咖啡吧台上，深色磨砂桌面与散发微热白汽的手冲咖啡壶质感清晰',
              endFramePromptEn: 'Cinematic medium close-up rack-focused inside onto the warm amber cafe bar counter, matte dark metal surface and steaming pour-over coffee carafe sharply detailed',
              motionPromptZh: '焦点由前景雨滴玻璃丝滑变焦推进至室内温暖吧台，窗上雨珠缓缓滑落，室内蒸汽柔和升腾',
              motionPromptEn: 'Smooth rack focus and gentle push forward from raindrop-covered glass onto the warm interior bar counter, water beads sliding down glass slowly',
              promptZh: '焦点从雨滴玻璃丝滑推进至温暖咖啡吧台，窗外冷蓝与室内暖金剧烈反差，电影实拍质感',
              promptEn: 'Smooth rack focus through rain-streaked glass into a cozy warm amber futuristic coffee bar, dramatic cold-to-warm contrast',
              negativePrompt: 'blurry mess, morphing glass, distorted reflections, text, watermark',
              continuityBridge: { fromPrev: '由街头逼近自然切换至窗面雨滴焦段', toNext: '切入吧台精密机械萃取咖啡微距' },
              slots: { subject: '雨滴落地玻璃与室内极简吧台', scene: '赛博雨夜深夜咖啡馆窗边', lightColor: '前景冷蓝雨珠撞室内2800K暖金光', motion: '焦点从玻璃雨滴丝滑推进变焦至吧台' }
            },
            {
              shotNo: '镜头 03',
              sourceFrameIndex: 3,
              duration: '6.4-10.0s',
              role: '细节情绪高潮',
              genStrategy: 'subject_ref',
              genParams: '9:16 · 5s · 主体参考稳拍',
              subjectAction: '拉丝黑钛机械臂平稳倾斜，浓醇热拿铁在透明玻璃杯中勾出细腻奶泡漩涡，暖光映亮上升热汽。',
              cameraAndLighting: '85mm 浅景深特写缓慢环绕，侧逆暖光打透咖啡油脂与轻烟，冷硬科技融出极度温柔烟火气。',
              imagePromptZh: '85mm微距电影静帧，哑光拉丝黑钛机械臂正优雅端持不锈钢奶缸，下方透明双层玻璃杯盛着琥珀浓缩咖啡，暖金吊灯侧逆光照亮细腻油脂与腾起白汽，背景冷蓝散景',
              imagePromptEn: '85mm cinematic macro still of a matte brushed titanium robotic arm pouring velvety milk into a glass cup of golden espresso, warm amber rim light illuminating rising steam, cool cyan bokeh background',
              motionPromptZh: '机位极慢向右弧形微移，丝滑白色奶泡缓缓汇入浓缩咖啡形成柔和漩涡，细腻白汽轻盈向上飘散，机械臂动作稳重流畅',
              motionPromptEn: 'Slow subtle arc rightward, velvety milk pouring steadily into rich espresso swirling gently, delicate steam drifting upward, smooth mechanical precision',
              promptZh: '微距慢弧移，黑钛机械臂平稳拉花注入热拿铁，暖金逆光打透热汽，冷硬赛博背景与温热烟火交融',
              promptEn: 'Slow macro arc shot of a sleek brushed-titanium robotic arm pouring steaming latte art under warm tungsten rim light against cool cyberpunk rain bokeh',
              negativePrompt: 'melted metal, splashing coffee, extra arms, text, logo, watermark',
              continuityBridge: { fromPrev: '承接吧台暖金光比推至杯口特写高潮', toNext: '咖啡热气定格自然留白落幕' },
              slots: { subject: '拉丝黑钛机械臂与热拿铁玻璃杯', scene: '赛博深夜咖啡吧台微距', lightColor: '暖金侧逆光与冷青散景背景', motion: '微距镜头极慢向右弧形微移' }
            }
          ],
          aiEditingGuide: {
            trimAdvice: 'Runway/Sora 出片挑前 3.2 秒运动最顺滑的区间，镜 01 切镜 02 配一声低沉“推门风铃 + 雨声变闷”瞬间封神。',
            sfxKeywords: ['城市暴雨声', '推开玻璃门闷响', '意式咖啡蒸汽滋滋声'],
            bgmKeywords: ['赛博氛围低音 Synthwave', '深夜爵士 Lo-Fi']
          },
          retentionCurve: {
            paceType: '强反差冷暖穿越',
            maxFlatGapSec: 3.6,
            beats: [
              { t: 0.3, shotIdx: 1, intensity: 91, infoDensity: 74, tag: '科幻大片开屏', whyStay: '低机位霓虹积水自带电影级辨识度' },
              { t: 3.1, shotIdx: 2, intensity: 86, infoDensity: 78, tag: '冷暖穿越转场', whyStay: '视觉焦点穿透雨玻璃激发好奇' },
              { t: 6.4, shotIdx: 3, intensity: 94, infoDensity: 85, tag: '反差烟火高潮', whyStay: '冰冷机械做温热咖啡直击情绪记忆点' }
            ]
          }
        })
      },

      live_koubo_pro: {
        key: 'live_koubo_pro',
        mode: 'live',
        genre: 'koubo',
        badge: '真人干货口播',
        name: '真人露脸干货口播',
        desc: '3秒反常识钩子 + 3格套壳 + 提词直拍',
        material: '手机前置竖拍干货口播：开头直接拿纸巾擦一下镜头反常识切入，讲普通人拍短视频显土的 3 个真原因（镜头脏、顶灯死打、眼神飘），32秒高频节奏无废话。',
        frames: buildDemoFrames([
          { id: 'kb1', assetKey: 'koubo_2', timeSec: 0.3, timeLabel: '00:00', c1: '#231F20', c2: '#3B2F2F', c3: '#151518', accent: '#F59E0B', accentSoft: 'rgba(245,158,11,0.34)', rim: 'rgba(255,255,255,0.22)', gx: 0.48, gy: 0.38, seed: 8, title: '动作钩子 · 纸巾擦镜头破冰', sub: '0-3s 动作切入 + 反常识痛点直击', delta: 0.36, camMotion: { type: 'static', label: '眼平定机位前倾', speed: '稳', conf: 0.91 } },
          { id: 'kb2', assetKey: 'koubo_1', timeSec: 4.5, timeLabel: '00:05', c1: '#1E2530', c2: '#2D3A4B', c3: '#121720', accent: '#38BDF8', accentSoft: 'rgba(56,189,248,0.30)', rim: 'rgba(251,191,36,0.28)', gx: 0.62, gy: 0.40, seed: 9, title: '窗边 45° 侧光对比演示', sub: '画面立刻清晰通透，零设备显高级', delta: 0.44, camMotion: { type: 'pan_right', label: '侧身转窗光', speed: '中', conf: 0.82 } },
          { id: 'kb3', assetKey: 'koubo_3', timeSec: 12.0, timeLabel: '00:12', c1: '#1E2926', c2: '#2B3B35', c3: '#101816', accent: '#34D399', accentSoft: 'rgba(52,211,153,0.32)', rim: 'rgba(251,191,36,0.24)', gx: 0.52, gy: 0.45, seed: 10, title: '手势切近景 · 手机架眼神平齐', sub: '微拉近景 1.15x 保持观众不划走', delta: 0.41, camMotion: { type: 'push', label: '剪辑跳切放大115%', speed: '快', conf: 0.86 } },
          { id: 'kb4', assetKey: 'koubo_4', timeSec: 22.0, timeLabel: '00:22', c1: '#271E2E', c2: '#382940', c3: '#14101A', accent: '#FBBF24', accentSoft: 'rgba(251,191,36,0.34)', rim: 'rgba(167,139,250,0.26)', gx: 0.50, gy: 0.40, seed: 11, title: '点头微笑收尾 · 自然引评论', sub: '28-32s 轻互动钩子拉高完播与评论', delta: 0.38, camMotion: { type: 'static', label: '回中景自然对话', speed: '稳', conf: 0.9 } }
        ]),
        audioFacts: buildDemoAudioFacts({
          duration: 30.0,
          pauses: [
            { start: 3.3, end: 3.7, dur: 0.4 },
            { start: 11.6, end: 12.0, dur: 0.4 },
            { start: 21.5, end: 21.9, dur: 0.4 }
          ],
          peakRanges: [
            [0.2, 3.2],
            [4.0, 9.2],
            [12.3, 18.0]
          ],
          speechRatio: 0.84,
          onsetPerSec: 3.6,
          baseFloor: 0.24,
          transcriptSegments: [
            { s: 0.0, e: 3.5, text: '别怪你手机像素差！你拍出来灰蒙蒙显土，九成是因为你根本没擦过镜头！', src: 'demo' },
            { s: 3.5, e: 12.0, text: '新手千万别开屋顶那盏大白灯，一照全是黑眼圈和法令纹。把顶灯关了，脸朝窗户转45度，免费自然光就是最好用的柔光箱！', src: 'demo' },
            { s: 12.0, e: 22.0, text: '第二招，把手机架到和眼睛平齐，打开九宫格让眼睛卡在上三分线。记住盯紧镜头小黑孔别盯屏幕，眼神一下子就有信任感了。', src: 'demo' },
            { s: 22.0, e: 30.0, text: '这三招一分钱不花，今晚拍第一条就能看出差别。怕忘先收藏，你拍口播最容易卡壳的是写稿还是面对镜头？评论区告诉我！', src: 'demo' }
          ]
        }),
        deepDiagnosis: normDiag(
          {
            genreDetected: 'koubo',
            auditVerdict: 'worth_copy',
            inferredAudience: { key: 'urban_skeptic', label: '都市自媒体新手/实用党', reason: '先替观众甩锅省钱再给 3 个 0 元可验动作，精准击破新手广告防备' },
            dualAxisEval: {
              trafficTier: 4.3,
              trafficReason: '0-1.2s 手拿纸巾擦镜头破屏+反常识甩锅首句，1.5s 内锁死划屏手指',
              conversionTier: 4.1,
              conversionReason: '前 5 秒精准筛出手机拍片新手，3 招肉眼可验实证+结尾二选一提问，收藏评论闭环扎实',
              wildBonusNote: '采用窗边手机直拍非影棚精修，真实居家环境反而降低了“卖课硬广”防备感'
            },
            verdict: '零设备素人最稳的 30 秒口播母版：用“擦镜头破屏动作 + 替观众省钱的 3 招立即可验干货”打穿泛流量。',
            coreEngine: '开场 1 秒物理动作破屏 + 先帮新手甩锅（不是你设备差）消除自卑阻力 + 3 个 0 成本肉眼可见实证。',
            uncopyableBonus: [
              '博主口齿利落、语速稳定在 4.3 字/秒且镜头前松弛不背稿（新手可用提词器逐镜拍补齐）',
              '白天自然窗光的通透房间采光条件（夜间拍需改用台灯斜打替代）'
            ],
            copyableSkeleton: [
              '0-3s 必须带一个“手伸向镜头”的破屏物理动作，绝不坐着干说“大家好今天分享…”',
              '所有干货严格压缩成“0 元立刻照做 + 当场能看出变化”的 3 步清单，直戳收藏冲动',
              '结尾不用“记得点关注”，改用二选一精准痛点提问（写稿 vs 面对镜头）把评论门槛降到 1 秒'
            ],
            hook3s: {
              visual: '0.0-1.2s 手拿纸巾直接对着镜头擦拭，画面由微糊切清，物理打破竖屏“大头照静态讲课”的麻木感',
              audio: '0.2s 零铺垫直接甩出“别怪你手机像素差！”，以 4.5 字/秒略带笃定反驳的语调抓耳',
              contrast: '观众默认“拍得高级=买几千块相机补光灯” vs 博主给出“1 分钱不花擦个镜头就改命”的极简反常识',
              whyWorks: '同时命中“替用户甩锅省钱”与“动作好奇”，观众会本能留下来确认第 2、3 招是不是同样免费有效'
            },
            shotEvidence: [
              {
                shotIdx: 1,
                timeRange: '0.0-3.5s',
                quoteOrVisual: '原话“别怪你手机像素差！你拍出来灰蒙蒙显土，九成是因为根本没擦过镜头！” + 纸巾擦镜头动作',
                camMotion: '眼平定机位 · 身体微前倾',
                humanTrigger: '省钱心理 + 痛点对号入座（马上低头看自己镜头）',
                antiScrollWhy: '第一秒动作和第一句台词互为证据，理解成本几乎为零',
                ifCutImpact: '若删掉擦镜头动作改成坐着干念台词，前 2 秒停留率至少流失 30%，直接掉进低完播死水池'
              },
              {
                shotIdx: 2,
                timeRange: '3.5-12.0s',
                quoteOrVisual: '原话“把顶灯关了，脸朝窗户转 45 度，免费自然光就是最好用的柔光箱” + 侧身受光对比',
                camMotion: '侧身转窗光 · 45° 自然侧光',
                humanTrigger: '即时可见实证（肉眼看到法令纹变淡）',
                antiScrollWhy: '不讲晦涩的“布光色温参数”，现场转身展示亮暗变化，4 秒内立刻兑现开场承诺',
                ifCutImpact: '若只口头说“用自然光”却不演示关顶灯对比，可信度崩塌，中段 6~9 秒会出现陡峭划走崖'
              },
              {
                shotIdx: 3,
                timeRange: '12.0-22.0s',
                quoteOrVisual: '原话“把手机架到和眼睛平齐，盯紧镜头小黑孔别盯屏幕” + 手指点镜头 + 115% 跳切放大',
                camMotion: '剪辑跳切放大 115% · 中近景',
                humanTrigger: '细节顿悟（原来自己眼神飘是因为看屏幕）',
                antiScrollWhy: '第 12 秒用 115% 缩放跳切强制刷新画面构图，打破单机位疲劳期',
                ifCutImpact: '删掉 115% 跳切与手势指向，12~20 秒全是静态说话大头，观众注意力会迅速涣散划走'
              },
              {
                shotIdx: 4,
                timeRange: '22.0-30.0s',
                quoteOrVisual: '原话“这三招一分钱不花…你拍口播最容易卡壳的是写稿还是面对镜头？评论区告诉我！”',
                camMotion: '回中景自然对话 · 微笑点头',
                humanTrigger: '低阻力表达欲（二选一只需打 2 个字）',
                antiScrollWhy: '再次重申“今晚拍第一条就见效”强化收藏动作，并用二选一问题瞬间引爆评论区',
                ifCutImpact: '若结尾变成“喜欢记得点赞关注下期见”，评论率至少腰斩，失去撬动下一级流量池的杠杆'
              }
            ],
            commentInsights: {
              realTrigger: '评论区 70% 留言集中在“我一面对镜头就忘词嘴瓢”和“只有晚上有空拍、没窗户自然光怎么办？”',
              audienceGaps: [
                '上班族晚上回家才拍视频，白天窗光方案落不了地',
                '解决画质后，立刻卡在“写稿慢、背稿眼神飘”的新痛点上'
              ],
              sequelIdeas: [
                '《晚上没自然光怎么拍不显黄？一盏 39 元台灯的 3 个摆法》',
                '《面对镜头就大脑空白？不背稿拍完 30 秒口播的逐句偷懒法》',
                '《为什么你剪完口播还是没人看？气口没剪干净直接掉 40% 完播》'
              ]
            },
            conversionTraps: [
              { type: '收藏', detail: '3.5-22s 连续抛出 3 个“零成本、怕忘、今晚就能试”的实操动作，天然推高收藏率' },
              { type: '评论', detail: '26s 处抛出“写稿 vs 面对镜头”二选一低门槛问句，观众只需敲 2 个字即可参与' },
              { type: '点赞', detail: '开场先帮观众甩锅“不是手机差”，提供情绪价值后再给解法，极易获好感赞' }
            ],
            pitfallsAndAngles: {
              pitfalls: [
                '违禁极限词坑：标题示例 1 中故意埋了「全网第一」高危限流词 → 切到「脚本封面」点红波浪 1 秒洗白成安全词！',
                '前 15 字直接照搬坑：口播 ASR 会严查前 15 字重复度 → 必须填上方「3 格套壳器」把擦镜头换成你行业的第 1 秒破屏动作',
                '读提词器眼神左右扫坑：字太宽或手机放太远会明显看穿在念稿 → 用「逐镜拍模式」每次背 1 句盯紧摄像头小黑孔'
              ],
              angles: [
                '【美妆/护肤博主】开场拿棉片一擦手背：“别怪粉底液卡粉！九成是你妆前这一步全做反了”',
                '【美食/烘焙博主】开场拿面粉筛一抖：“别怪烤箱温度不准！你烤蛋糕塌腰，九成死在这 3 个免费细节”',
                '【职场/数码效率号】开场手指啪一声合上笔记本：“别急着花钱换新电脑！卡成 PPT 的真正元凶藏在这 3 个设置里”'
              ]
            }
          },
          { mode: 'live', genre: 'koubo' }
        ),
        result: window.VF.llm.normalizeLiveResult({
          meta: {
            formType: '高完播单人手机干货口播（30 秒黄金结构）',
            whyItWorks: '首 2 秒“擦镜头”动作强破屏 + 先打碎买设备误区 + 3 招零成本立刻照做，极易触发点赞收藏。',
            factStatus: '基于 4 帧实拍节拍与完整台词结构拆解'
          },
          coverAndTitle: {
            coverFrameAdvice: '定格第 1 镜手指擦镜头或第 2 镜窗边通透对比瞬间，面部占中上部，避开底部 22% 字幕遮挡区。',
            coverText: '手机拍片显土？3秒改通透',
            titleFormulas: [
              '别再花钱买补光灯了！手机拍视频显高级，全网第一管用的 3 个免费细节',
              '为什么别人手机直出像电影，你拍出来像监控？改掉这 3 点立刻不一样',
              '零设备素人拍口播：做到这 3 步，客厅也能拍出杂志通透感'
            ]
          },
          scriptGuide: {
            hookFormula: '前 3 秒用“擦镜头”动作视觉破冰，直接戳破“贵设备才高级”的普遍误区。',
            middleFormula: '一条条给肉眼可见的免费实操动作（擦镜头 / 面向窗 / 架齐眼），每 5 秒拉一次景别防视觉疲劳。',
            endingFormula: '不硬求关注，而是让观众在评论区报“卡在哪一步”，互动率直接翻倍。',
            lines: [
              {
                id: 'kb_l1',
                section: '0-3s 动作破冰钩子',
                roleTag: 'hook',
                actionCue: '拿着纸巾直接对着屏幕轻轻擦一下，身体略微前倾眼神直视镜头',
                spokenText: '别怪你手机像素差！你拍出来【灰蒙蒙显土】，九成是因为你根本没擦过镜头！'
              },
              {
                id: 'kb_l2',
                section: '4-12s 拆解第 1 招（零成本光线）',
                roleTag: 'body',
                actionCue: '抬手指向侧面窗户，脸部自然转向窗光 45 度展示肤色变通透',
                spokenText: '新手千万别开屋顶那盏大白灯，一照全是【黑眼圈和法令纹】。把顶灯关了，脸朝窗户转 45 度，免费自然光就是最好用的柔光箱！'
              },
              {
                id: 'kb_l3',
                section: '13-22s 拆解第 2 招（防斜视机位）',
                roleTag: 'body',
                actionCue: '伸出手指轻点手机镜头小孔位置，剪辑时画面微放大 1.15 倍拉节奏',
                spokenText: '第二招，把手机架到和【眼睛平齐】，打开九宫格让眼睛卡在上三分线。记住盯紧镜头小黑孔别盯屏幕，眼神一下子就有信任感了。'
              },
              {
                id: 'kb_l4',
                section: '23-30s 收尾自然互动',
                roleTag: 'cta',
                actionCue: '自然微笑点头，手势向下轻指评论区',
                spokenText: '这三招一分钱不花，今晚拍第一条就能看出差别。怕忘先收藏，你拍口播最容易卡壳的是【写稿还是面对镜头】？评论区告诉我！'
              }
            ]
          },
          enrichmentGuide: {
            summary: '纯口播超过 5 秒画面不动完播就会腰斩：利用“动作破冰 + 画面放大 1.15 倍 + 对比贴图”每 4 秒给眼睛一个新刺激。',
            ideas: [
              { type: '开场动作道具', detail: '第 1 秒真拿纸巾擦镜头（画面从微微发雾瞬间变清），比干坐着开口完播高 40%。' },
              { type: '剪辑微缩放跳切', detail: '每换一个要点时，把当前口播片段画面放大至 115%，零成本做出双机位高级剪辑感。' },
              { type: '错误/正确小对比图', detail: '第 8 秒右上角弹出 2 秒“顶灯死白 vs 窗光通透”小卡片，小白一眼看懂。' }
            ],
            differentiation: {
              originalAngle: '教素人拍口播显高级的 3 个免费细节',
              newAngleTitle: '套壳换你的行业立刻变爆款',
              newAngleDetail: '保留“动作破冰 + 拆穿花冤枉钱误区 + 3 个零成本实操”骨架，把主体换成「做烘焙不翻车 / 穿搭显瘦 / 电脑提速」即可原味爆！'
            }
          },
          editingGuide: {
            mainSubtitle: {
              font: '剪映「抖音美好体」或「思源黑体 Bold」',
              sizeAndPos: '字号 10~11 · 摆在画面下 1/4 上方（严格避开抖音底部 22% 文案禁区）',
              colorStyle: '样式 → 预设第 2 行「白字黑边」或「白字浅黑圆角底」'
            },
            highlightStyle: '选中【】里的重点关键词，直接套「花字 → 亮黄黑边预设」并放大 1.25 倍，瞬间抓眼不土味。',
            colorPresetKey: 'window',
            colorGrading: '窗边自然光预设：直接套剪映「清透」滤镜拉到 25%，人物通透绝不变猪肝红。',
            audioAndBgm: '人声必开「智能降噪 + 音量均衡」，BGM 音量压到 9%（只托底绝不盖人声）。',
            bgmKeywords: ['轻快节奏干货纯音乐', '治愈感吉他卡点', '高级口播轻电音']
          },
          filmingGuide: {
            setupAndLighting: '关掉头顶主吸顶灯！白天直接面对窗户 45° 站/坐，背后离墙留出至少 1 米纵深（放一盏小台灯或绿植更有层次）。',
            cameraPlacement: '手机放支架或摞几本书架到与双眼平齐，切忌仰拍显双下巴；打开相机九宫格，眼睛落在上三分线。',
            shots: [
              { shotNo: '镜头 01', sourceFrameIndex: 1, duration: '0.0-3.5s', visual: '中近景拿纸巾擦镜头破冰', technique: '手机稳放眼平位置，人物略前倾更有压迫感', captionOrVoice: '别怪手机差！90%显土是没擦镜头', aiBrollHint: '模糊镜头瞬间变清晰特写光斑转场空镜' },
              { shotNo: '镜头 02', sourceFrameIndex: 2, duration: '3.5-12.0s', visual: '指窗光并转身展示脸部通透光影', technique: '自然侧脸 45° 受光，动作放慢半拍让观众看清变化', captionOrVoice: '关顶灯！窗边45°就是免费柔光箱', aiBrollHint: '温暖清晨百叶窗自然光洒进书房桌面的电影空镜' },
              { shotNo: '镜头 03', sourceFrameIndex: 3, duration: '12.0-22.0s', visual: '微拉近景演示眼平高度与盯镜头', technique: '剪辑时本段微放大 115% 做出节奏切镜', captionOrVoice: '架齐眼 + 盯小黑孔 = 眼神有信任感', aiBrollHint: '' },
              { shotNo: '镜头 04', sourceFrameIndex: 4, duration: '22.0-30.0s', visual: '退回中景微笑点头引导评论', technique: '语速放缓语气真诚，像和朋友聊天收尾', captionOrVoice: '你最卡写稿还是面对镜头？评论区聊聊', aiBrollHint: '' }
            ],
            checklist: [
              '拿干纸巾把前后镜头彻底擦一遍',
              '关闭屋顶刺眼大白灯，面向窗边 45° 受光',
              '手机调飞行模式防录一半来电话，打开九宫格线',
              '先试录 3 秒听回放确认人声清晰无明显回音'
            ],
            pitfalls: [
              { head: '边录边看提词导致眼神飘忽', body: '用 ViralFrame 导出「离线手机提词器」或切「逐镜拍模式」，每次只背 1~2 句，眼神死盯镜头小黑孔！' },
              { head: '字幕摆太低被点赞和标题挡死', body: '先在右侧「9:16 抖音安全区预览」里确认红线位置，字幕务必放红线之上。' }
            ]
          },
          retentionCurve: {
            paceType: '前3秒动作暴击 + 5秒切节奏',
            maxFlatGapSec: 4.1,
            beats: [
              { t: 0.3, shotIdx: 1, intensity: 94, infoDensity: 82, tag: '擦镜头强钩子', whyStay: '物理动作破屏 + 痛点反常识直接锁人' },
              { t: 4.5, shotIdx: 2, intensity: 86, infoDensity: 88, tag: '立即可见对比', whyStay: '关顶灯转窗光肉眼变美，价值感拉满' },
              { t: 12.0, shotIdx: 3, intensity: 82, infoDensity: 84, tag: '115%跳切提神', whyStay: '景别微拉近打破单调，继续喂干货' },
              { t: 22.0, shotIdx: 4, intensity: 88, infoDensity: 75, tag: '低门槛二选一互动', whyStay: '给二选一提问降低评论阻力，推高推荐' }
            ]
          },
          blueprintMatrix: {
            lockedSkeleton30: [
              { dim: 'hookType', label: '0-3s 动作破冰 + 推翻“贵才好”误区', keepRule: '前 3 秒动作+痛点直接决定完播线' },
              { dim: 'rhythmRule', label: '每 6~8 秒切换一次动作/景别缩放 115%', keepRule: '消除单人干讲的无聊流失谷' }
            ],
            mutatedFlesh70: [
              { slot: 'first15Chars', dupRisk: 'HIGH', originalRef: '别怪你手机像素差！你拍出来灰蒙蒙显土', rewriteTemplate: '填入上方「3 格套壳器」换成你的赛道与痛点', diffRule: '前 15 字替换 ≥70%，规避口播 ASR 消重' },
              { slot: 'sceneProp', dupRisk: 'MED', originalRef: '纸巾擦镜头 + 窗户自然光', rewriteTemplate: '换成你行业最直观的实物道具（如面粉筛/键盘/精华瓶）', diffRule: '开场第 1 秒道具替换即彻底原创' }
            ]
          },
          publishKit: {
            commentTraps: [
              { role: '自发首评置顶', text: '把今天讲的 3 招精简成检查清单啦：1.擦镜头 2.关顶灯朝窗45° 3.眼平九宫格。你平时最容易漏哪一条？', timing: '发后3分钟内' },
              { role: '引导下期选题', text: '需要看「卧室晚上没自然光怎么拍」的姐妹扣个 1，下期直接出实拍演示！', timing: '发后15分钟' }
            ],
            tagMatrix: { broad: ['#短视频拍摄技巧', '#新手起号'], niche: ['#口播干货', '#手机拍出高级感'], longTail: ['#零基础拍口播不显土', '#居家单人自拍布光'] },
            coverAbTest: {
              planA: { angle: '痛点+结果对比', coverText: '手机拍片显土？3秒改通透', frameIdx: 1 },
              planB: { angle: '省钱反常识钩子', coverText: '别买补光灯！免费高级光', frameIdx: 2 },
              switchRule: '发布 1 小时内点击率偏低时切 B 封面重拉推流'
            }
          }
        })
      },

      live_desk_demo: {
        key: 'live_desk_demo',
        mode: 'live',
        genre: 'ecommerce',
        badge: '不露脸桌面',
        name: '不露脸桌面演示',
        desc: 'i人零出镜福音 · 俯拍手部实操+画外音',
        material: '不露脸桌面俯拍实操：一盏暖光台灯照亮桌面，只拍双手开箱/整理效率神器，声音清晰轻柔，15秒极简快节奏展示前后对比。',
        frames: buildDemoFrames([
          { id: 'dk1', assetKey: 'desk_1', timeSec: 0.3, timeLabel: '00:00', c1: '#1E1D1B', c2: '#332E28', c3: '#141311', accent: '#F59E0B', accentSoft: 'rgba(245,158,11,0.34)', rim: 'rgba(148,163,184,0.28)', gx: 0.55, gy: 0.35, seed: 12, title: '俯拍凌乱对比 · 2秒抛痛点', sub: '不露脸极简桌面 · 强视觉前后反差', delta: 0.38, camMotion: { type: 'static', label: '90°悬臂俯拍锁定', speed: '稳', conf: 0.93 } },
          { id: 'dk2', assetKey: 'desk_2', timeSec: 4.0, timeLabel: '00:04', c1: '#181E24', c2: '#2B333E', c3: '#101418', accent: '#38BDF8', accentSoft: 'rgba(56,189,248,0.32)', rim: 'rgba(251,191,36,0.28)', gx: 0.45, gy: 0.45, seed: 13, title: '45° 斜拍双手实操特写', sub: '听觉咔哒声 + 手部清晰动作演示', delta: 0.49, camMotion: { type: 'static', label: '45°侧拍手部特写', speed: '稳', conf: 0.89 } },
          { id: 'dk3', assetKey: 'desk_3', timeSec: 9.5, timeLabel: '00:10', c1: '#1C231E', c2: '#2C3830', c3: '#111613', accent: '#34D399', accentSoft: 'rgba(52,211,153,0.34)', rim: 'rgba(251,191,36,0.26)', gx: 0.60, gy: 0.42, seed: 14, title: '干净桌面全景 · 治愈收尾', sub: '暖台灯氛围定格 · 诱导收藏抄作业', delta: 0.42, camMotion: { type: 'pull', label: '手持缓退全景', speed: '慢', conf: 0.86 } }
        ]),
        audioFacts: buildDemoAudioFacts({
          duration: 18.0,
          pauses: [
            { start: 3.1, end: 3.6, dur: 0.5 },
            { start: 10.6, end: 11.1, dur: 0.5 }
          ],
          peakRanges: [
            [0.2, 3.0],
            [4.5, 9.8],
            [11.4, 15.8]
          ],
          speechRatio: 0.72,
          onsetPerSec: 2.9,
          baseFloor: 0.19,
          transcriptSegments: [
            { s: 0.0, e: 3.5, text: '每天坐在这种线团乱飞的桌上，真的一点干活心情都没有！', src: 'demo' },
            { s: 3.5, e: 11.0, text: '别买几十块的复杂理线盒，就用这种磁吸理线扣，一贴一吸三秒归位，充电随手一拉也不会滑到地上。[咔哒吸附原声]', src: 'demo' },
            { s: 11.0, e: 18.0, text: '开一盏暖光小台灯，整个桌面立马清爽十倍！你桌上现在最头疼乱糟糟的是哪一块？评论区说说！', src: 'demo' }
          ]
        }),
        deepDiagnosis: normDiag(
          {
            genreDetected: 'ecommerce',
            auditVerdict: 'worth_copy',
            inferredAudience: { key: 'mass_value', label: '居家收纳/实用好物人群', reason: '强前后脏乱对比+几十元平价实用道具，直击打工人与居家实用党立刻下单心理' },
            dualAxisEval: {
              trafficTier: 4.2,
              trafficReason: '俯拍乱线团脏痛点+手掌遮挡魔术转场，18 秒节奏零尿点且带 ASMR 咔哒声',
              conversionTier: 4.5,
              conversionReason: '痛点直击→3 秒肉眼归位实证→低客单零门槛种草，天然属于高 ROI 变现母本',
              wildBonusNote: '不靠出镜颜值与华丽剧本，纯粹靠真实桌面前后反差与物理清脆声拿下高转化'
            },
            verdict: 'i 人零出镜带货王炸模板：18 秒内用“乱线团脏痛点 → 咔哒磁吸声实证 → 开暖灯治愈定格”自然逼单不显广告。',
            coreEngine: '拒绝推销参数，用“脏乱烦躁 → 3 秒利落归位 + 130% 咔哒原声”制造强迫症被治愈的瞬间爽感。',
            uncopyableBonus: [
              '提前布置好的胡桃木纯色桌面垫与暖光台灯氛围（杂乱瓷砖桌直接拍会显著拉低种草转化率）',
              '后期安静环境补录的轻柔画外音与原声咔哒音效分离剪辑'
            ],
            copyableSkeleton: [
              '0-3s 必须先放“越乱越真实”的痛点俯拍，再用手掌遮镜头零成本切入改造瞬间',
              '中段核心动作严控 3 秒完成（一贴一吸），同时拉大实物清脆原声（咔哒/撕膜）代替冗长口播吹捧',
              '尾镜加一个“啪嗒开暖灯”的仪式感收尾，把 20 元小物件拍出 200 元生活方式高级感'
            ],
            hook3s: {
              visual: '0.0-2.5s 90° 俯拍缠成一团的杂乱数据线，2.6s 手掌直接盖住镜头做零成本黑场遮挡转场',
              audio: '0.2s 轻快吐槽“每天坐在这种线团乱飞的桌上真没干活心情”，不喊麦不尖叫反而去广告化',
              contrast: '极度烦躁杂乱的真实工位痛点 vs 下一秒即将揭晓的极简改造结果',
              whyWorks: '打工人低头看自己桌子瞬间对号入座，手掌遮挡留出 0.5 秒魔术悬念锁住完播'
            },
            shotEvidence: [
              {
                shotIdx: 1,
                timeRange: '0.0-3.5s',
                quoteOrVisual: '90°俯拍缠绕数据线 + 原话“每天坐在这种线团乱飞的桌上真没心情干活” + 手掌捂镜转场',
                camMotion: '90° 悬臂俯拍锁定',
                humanTrigger: '日常高频烦躁共鸣 + 转场变身期待',
                antiScrollWhy: '不废话介绍产品名，先把打工人最讨厌的桌面混乱拍到最大',
                ifCutImpact: '若开屏直接拍整洁桌面展示磁吸扣，立刻变成无聊淘宝主图视频，前 3 秒流失超 50%'
              },
              {
                shotIdx: 2,
                timeRange: '3.5-11.0s',
                quoteOrVisual: '45°侧拍双手一贴一吸归位数据线，保留 130% 清脆咔哒声 + 随手一拉不掉落演示',
                camMotion: '45° 侧拍手部特写',
                humanTrigger: '强迫症解压 + 零门槛低价实证（比理线盒省钱省事）',
                antiScrollWhy: '“随手一拉不滑地”直击真实使用顾虑，清脆咔哒声直接触发种草多巴胺',
                ifCutImpact: '若删掉“随手一拉不滑地”的动态验证，观众会质疑“粘得牢吗？拔线会不会掉？”，转化率大跌'
              },
              {
                shotIdx: 3,
                timeRange: '11.0-18.0s',
                quoteOrVisual: '啪嗒按亮 2700K 暖光台灯，手持缓退露出极简干净工位 + 轻问“你桌上最乱哪一块？”',
                camMotion: '手持缓退全景',
                humanTrigger: '生活掌控感向往 + 评论区自然问链接',
                antiScrollWhy: '开灯瞬间情绪升维成“桌面氛围改造”，观众为“想拥有同款桌面”而非单纯理线扣买单',
                ifCutImpact: '删掉开灯全景定格，整条视频停留在廉价工具评测层面，收藏率与自然问价率大幅下降'
              }
            ],
            commentInsights: {
              realTrigger: '评论区最高频留言是“背胶撕下来会留痕伤漆面吗？”与“求桌面垫和暖光小台灯链接！”（带动副品连带转化）',
              audienceGaps: [
                '租房党最担心纳米胶留残胶、粗的笔记本电源线卡不进去',
                '想看整套 100 元以内出租屋工位改造清单'
              ],
              sequelIdeas: [
                '《磁吸理线扣实测：粘木桌/烤漆桌 30 天撕下来留不留胶？》',
                '《不露脸 100 元出租屋书桌改造：只换 3 个小物件瞬间高级》',
                '《粗充电线/插线板怎么藏才彻底看不见？30 秒桌下走线实操》'
              ]
            },
            conversionTraps: [
              { type: '收藏', detail: '18 秒无废话前后对比 + 低价方案（20 元内），触发“存下来周末收拾桌子买同款”' },
              { type: '评论', detail: '刻意不报台灯和桌垫品牌，引导观众主动问配件链接推高互动与橱窗转化' },
              { type: '点赞', detail: '咔哒声 + 开暖灯瞬间形成强烈视觉解压闭环，自然收获治愈赞' }
            ],
            pitfallsAndAngles: {
              pitfalls: [
                '手部遮光黑影坑：正上方或正后方打灯会把桌面物体全压黑 → 台灯放左前方 45° 斜打且铺纯色浅灰/胡桃木桌垫',
                '像硬广说明书坑：一上来就报“这款理线扣采用ABS材质”必划走 → 先否定“复杂理线盒”，只演示“一贴一吸一拉”三个动作',
                '对焦拉风箱坑：手频繁进出俯拍画面手机会反复失焦 → 开拍前长按屏幕锁定 AE/AF 对焦'
              ],
              angles: [
                '【厨房/居家好物号】套壳「凌乱调料台 → 手掌转场 → 磁吸调料架咔哒归位 → 开橱柜灯定格」',
                '【文具/手账/数码号】套壳「满桌乱笔/乱耳机 → 3 秒收纳动作 + 键盘/磁吸脆声 → 开氛围灯收尾」',
                '【美妆护肤收纳号】套壳「爆满化妆台 → 旋转收纳盒一滑归位 → 梳妆镜暖灯亮起定格」'
              ]
            }
          },
          { mode: 'live', genre: 'ecommerce' }
        ),
        result: window.VF.llm.normalizeLiveResult({
          meta: {
            formType: 'i人零出镜桌面手部实操（20 秒高完播）',
            whyItWorks: '不露脸无社交压力，靠“乱→整”强对比与实物清脆操作声（ASMR感）牢牢锁住完播。',
            factStatus: '基于 3 帧桌面俯拍/斜拍实测拆解'
          },
          coverAndTitle: {
            coverFrameAdvice: '用第 3 镜整洁暖光桌面定格，或左右拼一张「整理前 vs 整理后」强对比封面。',
            coverText: '不露脸桌面改造 · 20元搞定',
            titleFormulas: [
              '社恐不露脸也能拍爆款！桌面一招变清爽，看着太解压了',
              '几十块把乱糟糟工位改出高级感，打工人直接抄作业',
              '手残党桌面整理实操：全程不露脸，只听声音都觉得治愈'
            ]
          },
          scriptGuide: {
            hookFormula: '前 2 秒直接拍乱糟糟桌面（强共鸣），手一挥切入清爽改造瞬间。',
            middleFormula: '不讲空理论，手部边操作边出清晰实物声响，画外音只说核心痛点与省事结果。',
            endingFormula: '暖灯一开画面治愈定格，轻问一句“你桌面上最乱的是线还是纸？”拉互动。',
            lines: [
              { id: 'dk_l1', section: '0-3s 痛点对比钩子', roleTag: 'hook', actionCue: '俯拍一团缠绕的数据线，手掌轻轻一盖做遮挡转场', spokenText: '每天坐在这种【线团乱飞】的桌上，真的一点干活心情都没有！' },
              { id: 'dk_l2', section: '4-11s 45° 手部实操', roleTag: 'body', actionCue: '手机切 45° 侧拍，双手利落把线卡进磁吸理线扣，保留清脆咔哒声', spokenText: '别买几十块的复杂理线盒，就用这种【磁吸理线扣】，一贴一吸三秒归位，充电随手一拉也不会滑到地上。' },
              { id: 'dk_l3', section: '12-18s 暖灯治愈收尾', roleTag: 'cta', actionCue: '啪嗒一声打开桌面小暖灯，镜头缓缓后退展示极简桌面', spokenText: '开一盏暖光小台灯，整个桌面立马清爽十倍！你桌上现在【最头疼乱糟糟的是哪一块】？评论区说说！' }
            ]
          },
          enrichmentGuide: {
            summary: '不露脸视频最怕像说明书：多留真实环境清脆声（咔哒/开关灯声）+ 2 次机位切换（90° 俯拍切 45° 侧拍），立刻高级。',
            ideas: [
              { type: '保留原声咔哒音效', detail: '剪辑时把磁吸扣合、开台灯瞬间的原声音量提到 130%，极度解压。' },
              { type: '遮挡零成本转场', detail: '第 3 秒手掌捂住镜头再移开，无缝从“乱桌面”变“整桌面”。' }
            ],
            differentiation: { originalAngle: '磁吸理线扣桌面整理', newAngleTitle: '套壳任何好物/手作/办公技能', newAngleDetail: '保留“乱痛点 → 手掌遮挡转场 → 3 秒利落动作 → 开灯定格”，换美妆收纳、厨具测评、手账制作都能爆。' }
          },
          editingGuide: {
            mainSubtitle: { font: '剪映「思源黑体」细中粗体', sizeAndPos: '字号 9~10 · 居中下 1/4 留出充足呼吸感', colorStyle: '样式 → 预设「纯净白字浅阴影」，画面极简不抢物体戏' },
            highlightStyle: '重点词用「花字 → 奶油黄细描边」轻轻点亮即可。',
            colorPresetKey: 'desk',
            colorGrading: '桌面录屏/实拍预设：套剪映「胶片/质感」滤镜 20%，微微压暗杂乱阴影更高级。',
            audioAndBgm: '画外音后期安静环境下对着手机轻柔补录，BGM 压至 10% 衬托实物咔哒声。',
            bgmKeywords: ['治愈系桌面开箱 Lo-Fi', '极简轻钢琴纯音乐']
          },
          filmingGuide: {
            setupAndLighting: '桌面铺一张浅灰或胡桃木纯色垫，一盏暖色台灯放左前方 45° 斜打，彻底盖掉杂乱桌纹。',
            cameraPlacement: '悬臂支架 90° 俯拍 1 遍 + 45° 斜拍手部特写 1 遍，打开相机网格让物体稳居画面中心。',
            shots: [
              { shotNo: '镜头 01', sourceFrameIndex: 1, duration: '0.0-3.5s', visual: '90° 俯拍乱桌面 + 手掌遮挡镜头转场', technique: '支架锁死俯拍，手掌贴近镜头做黑场遮挡', captionOrVoice: '每天对着乱糟糟线团真没心情干活', aiBrollHint: '' },
              { shotNo: '镜头 02', sourceFrameIndex: 2, duration: '3.5-11.0s', visual: '45° 侧拍双手利落贴扣与磁吸归位', technique: '手机贴近桌面侧斜 45°，收音留住清脆吸附声', captionOrVoice: '磁吸扣一贴一吸，三秒彻底归位', aiBrollHint: '极简桌面磁吸金属配件微距光影质感空镜' },
              { shotNo: '镜头 03', sourceFrameIndex: 3, duration: '11.0-18.0s', visual: '按亮暖光小台灯，缓缓拉远展示清爽全景', technique: '手持双手紧夹肋骨极其缓慢后退，稳如滑轨', captionOrVoice: '开一盏暖光台灯，工位清爽十倍', aiBrollHint: '' }
            ],
            checklist: ['把桌面上和画面无关的杂物/水杯全部移出画外', '擦净镜头，锁定自动对焦防手进画面时拉风箱', '拍手部动作时尽量安静，保留真实咔哒声', '先拍画面再安静录一遍画外音，零紧张感'],
            pitfalls: [{ head: '拍手时阴影把产品全挡黑', body: '台灯放左前方斜打，避免从正后方或正上方打光造成手部黑影压住桌面。' }]
          },
          retentionCurve: {
            paceType: '强反差遮挡转场 + ASMR 解压',
            maxFlatGapSec: 3.5,
            beats: [
              { t: 0.3, shotIdx: 1, intensity: 89, infoDensity: 76, tag: '凌乱共鸣钩子', whyStay: '打工人一眼代入痛点 + 手掌遮挡留悬念' },
              { t: 4.0, shotIdx: 2, intensity: 93, infoDensity: 84, tag: '咔哒声实操高潮', whyStay: '利落动作加清脆原声拉满解压多巴胺' },
              { t: 9.5, shotIdx: 3, intensity: 85, infoDensity: 72, tag: '开灯治愈定格', whyStay: '温暖全景对比引发收藏抄作业' }
            ]
          },
          blueprintMatrix: {
            lockedSkeleton30: [
              { dim: 'hookType', label: '0-3s 凌乱痛点 + 手掌遮挡无缝转场', keepRule: '零成本制造魔术感，前 3 秒锁死完播' },
              { dim: 'shotLadder', label: '90°俯拍痛点 → 45°特写实操 → 暖灯全景定格', keepRule: '不露脸视频最稳的三种景别切换' }
            ],
            mutatedFlesh70: [
              { slot: 'sceneProp', dupRisk: 'HIGH', originalRef: '桌面理线扣整理数据线', rewriteTemplate: '替换成你的小物件/厨具/文具/美妆好物', diffRule: '换具体好物与口播痛点即完全原创' }
            ]
          }
        })
      }
    };
  }

  const api = {
    PLATFORM_GUIDES,
    VIDEO_GENRE_LENSES,
    DIRECTOR_QUICK_ACTIONS,
    AI_SYSTEM_PROMPT,
    LIVE_SYSTEM_PROMPT,
    formatL0FactsBlock,
    formatCreatorDnaBlock,
    // 5.0 新增 6 大组装器 + VF-MD v2 续写
    buildPass1DiagnosisBundle,
    buildPass2CompileBundle,
    buildRoastAuditBundle,
    buildPlatformRewriteBundle,
    buildAskDirectorBundle,
    buildCompareMatrixBundle,
    buildVfMdCollabPrompt,
    buildVfMdFollowupPrompt,
    // 兼容旧组装器
    buildFullPromptBundle,
    buildSingleShotRefineBundle,
    buildLiveShellPolishBundle,
    getDemos
  };

  window.VF.prompts = api;
  window.VIRALFRAME_PROMPTS = api;
})();

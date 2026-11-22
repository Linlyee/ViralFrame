/**
 * ViralFrame · 核心业务逻辑与双路线复刻引擎
 * 严格遵循 prompt/fallback-guard.md、prompt/analyze-technique.md、prompt/reproduce-plan.md
 */
(function () {
  // 当前应用状态
  const state = {
    sourceMaterial: '',
    productionMode: '实拍路线', // '实拍路线' | 'AI 生成路线'
    selectedConstraints: new Set(['手机拍', '单人独立完成']),
    customConstraint: '',
    shotViewMode: 'card', // 'card' | 'table'
    currentResult: null,
    history: JSON.parse(localStorage.getItem('vf_history') || '[]')
  };

  // =========================================================================
  // 1. 异常与低信息输入兜底守卫（严格执行 prompt/fallback-guard.md）
  // =========================================================================
  function evaluateFallbackGuard(rawInput) {
    const text = (rawInput || '').trim();

    // 条件 1：输入为空或无意义内容（仅空格、乱码、纯表情符号、测试字符如 111 / test / 你好）
    if (!text) {
      return {
        triggered: true,
        reasonTag: '触发条件 1：输入为空',
        reasonDetail: '您尚未输入任何爆款素材内容。'
      };
    }

    const normalized = text.toLowerCase();
    const trivialTokens = [
      '111', '222', '333', '123', '123456', 'test', 'testing', 'hello', 'hi',
      '你好', '您好', '测试', '测试一下', '试试', '在吗', '哈哈', '哈哈哈', 'aaa', 'asdf'
    ];
    // 去除标点和表情后如果仅剩重复字符或测试词
    const stripped = text.replace(/[\s\p{P}\p{S}]/gu, '');
    if (
      !stripped ||
      trivialTokens.includes(normalized) ||
      trivialTokens.includes(stripped.toLowerCase()) ||
      /^(.)\1{2,}$/.test(stripped)
    ) {
      return {
        triggered: true,
        reasonTag: '触发条件 1：无实质内容的测试字符或纯符号',
        reasonDetail: `检测到输入为“${text.slice(0, 24)}”，属于测试字符、纯符号或日常打招呼，不包含可拆解的视频/图文素材信息。`
      };
    }

    // 条件 2：仅有一个无法读取内容的纯网址链接且无任何文字说明，或不足 10 字且不包含任何主题、画面或文案线索
    const urlOnlyRegex = /^(https?:\/\/[^\s]+)$/i;
    if (urlOnlyRegex.test(text)) {
      return {
        triggered: true,
        reasonTag: '触发条件 2：纯网址链接且无文字说明',
        reasonDetail: '当前仅提供了一个外部链接，未附带任何视频台词、标题或画面描述，无法直接读取原片细节。'
      };
    }

    if (stripped.length < 10) {
      return {
        triggered: true,
        reasonTag: '触发条件 2：信息量过少（不足 10 个有效字符）',
        reasonDetail: `当前有效字数仅 ${stripped.length} 字，缺少最基本的主题、画面或文案线索，强行拆解会导致编造虚假分镜。`
      };
    }

    // 条件 3：非内容创作类无关输入（纯数学题、报错日志乱粘贴且无创作意图）
    const isMathOnly = /^[\d\s+\-*/=().?？]+$/.test(text) || /^(计算|求|解方程)[:：\s]*\d+/i.test(text);
    const isRawErrorLog =
      /(Traceback \(most recent call last\)|NullPointerException|SyntaxError:|at Object\.<anonymous>|SEGFAULT|ERROR \d{4}:)/i.test(text) &&
      !/视频|口播|镜头|文案|博主|拍摄|画面|标题|复刻|剪辑/.test(text);

    if (isMathOnly || isRawErrorLog) {
      return {
        triggered: true,
        reasonTag: '触发条件 3：非内容创作类无关输入',
        reasonDetail: '检测到输入为纯算式或程序报错日志，未包含任何短视频/自媒体内容创作或脚本拆解意图。'
      };
    }

    return { triggered: false };
  }

  // =========================================================================
  // 2. 爆款拍摄手法拆解引擎（严格执行 prompt/analyze-technique.md 4 点结构）
  // =========================================================================
  function getFullConstraintString() {
    const list = Array.from(state.selectedConstraints);
    const custom = (state.customConstraint || '').trim();
    if (custom) list.push(custom);
    return list.length > 0 ? list.join('、') : '单人轻量化可独立完成';
  }

  function buildTechniqueAnalysis(material) {
    // 若刚好匹配 3 个官方预设样例，直接返回精心打磨的基准拆解并结合实时条件
    for (const key of Object.keys(window.VIRALFRAME_PRESETS)) {
      const preset = window.VIRALFRAME_PRESETS[key];
      if (material.trim() === preset.material.trim()) {
        return JSON.parse(JSON.stringify(preset.analysis));
      }
    }

    // 智能动态拆解用户输入素材（严格遵守：不编造原片细节，未提及项一律标“（推测/待确认）”）
    const text = material.trim();
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const hasCameraWords = /镜头|特写|中景|远景|近景|俯拍|第一人称|POV|画面|切到|分屏|慢动作|空镜/.test(text);
    const hasScreenWords = /录屏|鼠标|光标|屏幕|拖拽|软件|网页|电脑|界面|操作/.test(text);
    const hasTalkingWords = /口播|博主|出镜|说：|旁白|台词|痛点|干货|记住这|别再/.test(text);
    const hasAudioWords = /BGM|音乐|音效|撕纸声|原声|卡点|配音/.test(text);
    const hasSubtitleWords = /字幕|花字|大字|衬线字|标题|关键词|弹窗/.test(text);

    // 1. 内容形态判断
    let formType = '口播/观点干货类短视频（基于文本判断，具体出镜形态待确认）';
    let formDetail = '';
    if (hasScreenWords && hasCameraWords) {
      formType = '无出镜操作演示（桌面/手部实拍 + 屏幕操作录制混剪）';
      formDetail = '素材中同时包含实拍视角与屏幕操作描述，属于“实拍建立真实感 + 录屏展示高密度操作过程”的复合演示形态。';
    } else if (hasScreenWords) {
      formType = '无出镜屏幕操作/工具演示类内容';
      formDetail = '核心信息聚焦于软件/界面具体操作步骤与前后效果对比，无需真人露脸即可完成交付。';
    } else if (!hasTalkingWords && hasCameraWords) {
      formType = '氛围场景实拍 / 图文混剪类内容';
      formDetail = '依靠多组视觉画面切换与简短画面文案推进情绪，重点在于光影细节与画面切点节奏。';
    } else if (hasTalkingWords && hasCameraWords) {
      formType = '真人/半出镜口播 + 动作道具演示';
      formDetail = '素材既包含明确口播话术，又指定了具体肢体或道具动作，通过“视觉动作打样 + 语言逻辑递进”留住观众。';
    } else {
      formType = '口播干货 / 痛点叙事脚本（原片具体画面形态未完全指明，推测可采用出镜口播或实拍配音）';
      formDetail = '当前输入以文案/台词逻辑为主，未完全限定死机位形态，既可采用真人单机位口播，也可搭配桌面实拍画面或 AI 生成画面呈现。';
    }

    // 提炼前3秒、中段、结尾线索
    const firstSegment = lines[0] || text.slice(0, 65);
    const middleSegment = lines.length > 2 ? lines.slice(1, -1).join('；') : text.slice(0, 120);
    const endSegment = lines.length > 1 ? lines[lines.length - 1] : '在结尾处抛出具体行动指令或互动问题';

    // 2. 开篇钩子与留存节奏
    const first3s = hasCameraWords
      ? `【画面动作 + 黄金话术双重钩子】开篇围绕“${firstSegment.slice(0, 48)}”展开，通过具体视觉动作与反常识/痛点开场白同步抓取注意力。`
      : `【话术/痛点钩子（画面动作推测/待确认）】开篇以“${firstSegment.slice(0, 48)}”直接切入痛点或悬念；原片未明确标注前 3 秒肢体动作（推测配合前倾靠近镜头或展示反差道具）。`;

    const middle = `【结构化信息递进】中段围绕“${middleSegment.slice(0, 68)}...”展开推进，通过拆分步骤、前后反差对比或具体案例维持信息密度，避免平铺直叙。`;

    const ending = `【收束与互动锚点】结尾落脚于“${endSegment.slice(0, 50)}”，通过给出最小可执行动作或提问，将完播观众引导至评论区互动或收藏。`;

    // 3. 镜头与视听手法
    const shotAndAngle = hasCameraWords
      ? `输入中已包含明确镜头线索（原片已知事实）：结合素材描述，采用“局部特写抓第一眼细节 + 中近景/录屏讲清核心步骤”的视角交替。`
      : `原片未直接标注机位景别（推测/待确认）：根据文案节奏，推测采用“平视中近景主讲 + 关键句放大景别（跳切）或穿插手部/画面特写”的方式破除单调。`;

    const cutRhythm = `画面切点与节奏：全片按“开篇钩子(0-3s) → 核心推进(3-25s) → 结尾收束(25-35s)”分块推进，预计每 3～5 秒配合一句核心台词切换一次景别或画面重点（推测/待确认）。`;

    const subtitlesAndAudio = `${
      hasSubtitleWords ? '素材已提及画面文字/字幕重点（原片已知事实）；' : '原片未说明字幕样式（推测在数字编号、反常识金句处配合高亮花字弹窗）；'
    }${
      hasAudioWords ? '素材已包含明确声音/音效设计（原片已知事实）。' : '原片未提供 BGM 与音效细节（推测/待确认：建议配清脆转场拟音与低音量节奏垫乐）。'
    }`;

    // 4. 核心看点与信息缺口
    const gaps = [];
    if (!hasCameraWords) {
      gaps.push({
        item: '原片具体机位景别与前 3 秒肢体/道具画面',
        status: '推测/待确认',
        note: '当前输入以文字/台词为主，未描述具体画面运镜，上文景别变化属于基于口播节奏的合理推测'
      });
    }
    if (!hasAudioWords) {
      gaps.push({
        item: '原片 BGM 曲风、环境原声与音效（SFX）卡点',
        status: '推测/待确认',
        note: '输入中未提及背景音乐与拟音细节，复刻时需根据账号调性自行补充'
      });
    }
    if (!hasSubtitleWords) {
      gaps.push({
        item: '屏幕花字排版、重点词高亮与转场特效细节',
        status: '推测/待确认',
        note: '输入未包含字幕视觉描述，建议在复刻时只对每段核心关键词做大字强化'
      });
    }
    gaps.push({
      item: '每镜精确到秒的原始剪辑气口与时长分布',
      status: '推测/待确认',
      note: '基于文本字数与常规爆款语速（约 4.5 字/秒）推算时间轴，实操需按实际口播语速微调'
    });

    return {
      formJudgment: {
        type: formType,
        factStatus: hasCameraWords || hasScreenWords ? '原片已知事实' : '基于文本特征推测/待确认',
        detail: formDetail
      },
      hookAndPacing: {
        first3s,
        middle,
        ending,
        timeline: [
          { phase: '0-3s 开篇钩子', label: firstSegment.slice(0, 22) + '...', percent: 16 },
          { phase: '3-26s 核心推进', label: '分步递进 + 视觉切点维持留存', percent: 66 },
          { phase: '26-34s 结尾收束', label: endSegment.slice(0, 20) + '...', percent: 18 }
        ]
      },
      cameraAndAV: {
        shotAndAngle,
        cutRhythm,
        subtitlesAndAudio
      },
      coreAndGaps: {
        coreHighlight: `切口直接、不绕弯子，用“${firstSegment.slice(0, 28)}”快速建立认知反差或痛点共鸣，并在短时间内给出具体可感知的解决方案。`,
        gaps
      }
    };
  }

  // =========================================================================
  // 3. 双路线复刻执行方案生成器（严格执行 prompt/reproduce-plan.md 3 点结构）
  // =========================================================================
  function buildReproducePlan(material, analysis, productionMode, constraintsText) {
    const isNoFace = /不露脸/.test(constraintsText);
    const isPhone = /手机拍/.test(constraintsText);
    const isColloquial = /偏口语/.test(constraintsText);
    const isSmallDesk = /桌面小空间/.test(constraintsText);

    const deviceNote = isPhone ? '手机（建议开启 4K 30/60帧 + 锁定自动曝光 AE/AF）' : '手机或微单固定机位';
    const faceNote = isNoFace ? '全程不露脸（仅拍手部动作、桌面道具或屏幕特写）' : '半身/桌面近景（眼神看镜头上方1厘米）';
    const toneNote = isColloquial ? '接地气聊天感（去掉书面连接词，像跟朋友当面吐槽/支招）' : '干脆利落、重音清晰';

    // 提炼素材中的核心语句用于生成定制分镜
    const lines = material.trim().split(/\n+/).map((l) => l.replace(/^【.*?】/, '').trim()).filter(Boolean);
    const hookLine = lines[0] || '一上来先抛最具反差感的核心结论';
    const bodyLine1 = lines[1] || '拆解第一个关键动作与前后变化对比';
    const bodyLine2 = lines[2] || '递进展示核心实操步骤与关键细节特写';
    const endLine = lines[lines.length - 1] || '给出今天就能试的一个小动作，引导评论区互动';

    // 分支 A：实拍路线
    const liveShots = [
      {
        shotNo: '镜头 01 · 黄金前3秒钩子',
        duration: '0s - 3s',
        visualContent: isNoFace
          ? `【不露脸手部/道具动作】${isSmallDesk ? '在干净桌面局部' : '第一人称 POV 视角'}，单手拿核心痛点道具（如写满字的旧笔记/反面教材物件）做“果断推开/合上/划掉”动作。`
          : `【人物+动作反差开场】${faceNote}，手里拿一个与主题强相关的实物道具，开场第1秒先做动作（如举起道具或身体前倾半步），瞬间打破静止画面。`,
        cameraMethod: `景别：${isNoFace ? '桌面近景特写（CU）' : '腰部以上中近景（MCU）'}｜角度：${isNoFace ? '45° 俯拍第一人称视角' : '平视略微俯拍 5°'}｜运镜：${deviceNote}固定机位，靠手部/身体向前探制造压迫感。`,
        scriptAndText: `【口播（${toneNote}）】：“${hookLine.slice(0, 46)}”\n【画面文字】：屏幕正中偏下弹出醒目双色大字标题（核心痛点词标亮黄色）。`
      },
      {
        shotNo: '镜头 02 · 痛点对比 / 拆解起手式',
        duration: '3s - 11s',
        visualContent: isNoFace
          ? '手部将“错误示范/混乱原状”与“准备好的工具/清单”左右并排摆在桌面（或切入高清屏幕录制画面，鼠标光标放大高亮）。'
          : '保持机位不变，剪辑时直接将画面裁切放大 15%（形成无痕跳切 Jump Cut），配合手势竖起手指打出第 1 个编号锚点。',
        cameraMethod: `景别：特写（CU）/ 局部放大景别｜角度：正面垂直或 45° 桌面视角｜运镜：硬切跳入（Jump Cut），剪掉两句话之间的吸气停顿。`,
        scriptAndText: `【口播/旁白】：“${bodyLine1.slice(0, 58)}”\n【画面文字】：左上角常驻进度条或角标「Step 01 · 核心破局点」。`
      },
      {
        shotNo: '镜头 03 · 核心步骤高频演示',
        duration: '11s - 22s',
        visualContent: `聚焦最核心的实操过程：${isNoFace ? '手指在屏幕/纸面/道具上精准点按、拖拽或勾选，耗时等待过程做 3~4 倍速快进处理' : '边讲边配合手部实物演示或切入 3 秒 B-roll 特写画面（避免全程干巴巴只看一张脸）'}。`,
        cameraMethod: `景别：微距/极特写（ECU）抓操作细节｜角度：跟随手指或操作焦点移动｜运镜：操作完成后轻微推近定格 0.5 秒突出成果。`,
        scriptAndText: `【口播/旁白】：“${bodyLine2.slice(0, 58)}”\n【画面文字】：在动作触发瞬间同步打上关键词高亮框 + 清脆提示音效。`
      },
      {
        shotNo: '镜头 04 · 成果反差展示与收束引导',
        duration: '22s - 32s',
        visualContent: isNoFace
          ? '切回桌面温暖实拍：单手轻轻点一下整理好的最终成品/清爽界面，画面留出 1/3 干净留白供结尾互动字卡展示。'
          : '景别切回舒展的中景，放下手里的道具，指一下屏幕下方评论区方向，语气放缓但肯定。',
        cameraMethod: `景别：中近景（MS / 桌面全景）｜角度：平视/45°俯视舒展构图｜运镜：固定机位稳住画面，给观众留出看清成品与点收藏的时间。`,
        scriptAndText: `【口播/旁白】：“${endLine.slice(0, 52)}”\n【画面文字】：底部弹出行动指引卡「👉 重点模板/清单见置顶评论，试完来交作业」。`
      }
    ];

    const livePitfalls = [
      {
        issue: `【收音与节奏翻车】${isPhone ? '手机直录容易把房间混响和呼吸喷麦声录进去' : '口播句与句之间停顿过长'}，导致前 3 秒没气势、中段拖泥带水。`,
        fix: '解决办法：拍的时候每句话结尾故意停顿半秒，进剪映后直接用“智能剪口播/剪除静音片段”把所有气口一刀切掉；手机离嘴控制在 25~35cm 或夹百元级领夹麦。'
      },
      {
        issue: `【桌面/背景杂乱抢戏】${isSmallDesk || isNoFace ? '桌面小空间拍特写时，边缘露出充电线、杂物纸巾或手机支架影子' : '身后背景杂物过多、头顶吸顶灯照出眼袋黑眼圈'}。`,
        fix: '解决办法：开拍前把取景框四角以内的无关杂物全部清空；关掉头顶惨白吸顶灯，只留侧前方 45° 一盏台灯或窗户自然光，画面干净度立升一个档次。'
      },
      {
        issue: '【动作与台词脱节】先做完动作才开口说话，或者干讲 15 秒画面一动不动，观众第 4 秒就划走了。',
        fix: '解决办法：严格遵守“动作先于台词 0.3 秒”原则——手刚碰到道具的瞬间立刻吐出第一个重音字，且每 4 秒必须有一次景别缩放或手部动作变化。'
      }
    ];

    // 分支 B：AI 生成路线
    const aiShots = [
      {
        shotNo: '画面 01 · 前3秒视觉强钩子生成',
        duration: '0s - 3s',
        subjectAndAction: `主体：${isNoFace ? '一双质感自然的创作者手部在极简木质桌面上，果断合上一本贴满凌乱便签的厚笔记本并推向画外' : '一位神态自信的年轻创作者在现代感工作台前，双手将一张写满字的纸干脆撕开（或推开旧道具），身体微向前倾'}；动作幅度清晰、干脆利落。`,
        compositionAndCamera: '构图：9:16 竖屏中心偏下构图，顶部预留 25% 干净空间放标题花字；镜头感：50mm 标准镜头中近景（MCU），浅景深背景柔和虚化，开场 2 秒内伴随轻微快速推镜（Fast Push-in）。',
        styleAndLighting: '风格基调：高质感写实生活方式摄影（High-craft Editorial Realism）；光线：侧前方 45° 暖调主光 + 冷调环境轮廓背光，冷暖反差鲜明，杜绝廉价塑料感。',
        audioAndCaption: `配音节奏：0.2秒动作音效（撕纸/合书声）后立即切入紧凑高能量人声：“${hookLine.slice(0, 38)}”；字幕：每屏不超过 9 个字，核心反常识词放大 1.4 倍并配撞色底框。`,
        copyPrompt: `Cinematic 9:16 vertical video, ${isNoFace ? 'first-person POV close-up of hands decisively closing a messy sticky-note covered notebook on a clean minimalist desk' : 'medium close-up of a confident creator at a modern desk leaning forward slightly with expressive hand gesture'}, warm 45-degree key light with cool ambient rim light, shallow depth of field, 50mm lens, crisp natural texture, subtle fast push-in camera movement, 4k editorial quality.`
      },
      {
        shotNo: '画面 02 · 痛点 vs 破局反差画面',
        duration: '3s - 10s',
        subjectAndAction: '主体：桌面核心物件或虚拟信息卡片的视觉转化——从左侧略显繁琐的旧方式画面，平滑过渡到右侧井然有序的三步极简结构卡片（或精致道具特写）。',
        compositionAndCamera: '构图：上下或左右黄金分割对比构图；镜头感：85mm 微距特写镜头（Close-up），焦点锁定在前景高亮物件上，缓慢水平横移摇镜（Smooth Pan）。',
        styleAndLighting: '风格基调：干净现代科技美学与温润桌面质感结合；光线：均匀柔和的漫射顶侧光，桌面带有细腻漫反射高光。',
        audioAndCaption: `配音节奏：语速加快 1.15 倍，配合清脆的“咔哒”切换音效推进：“${bodyLine1.slice(0, 42)}”；字幕：采用左对齐分步清单字幕，随配音逐条点亮。`,
        copyPrompt: `9:16 vertical macro close-up shot, clean minimalist workspace, smooth camera pan from cluttered notes to a sleek organized glowing layout on desk, 85mm macro lens, soft diffused studio lighting, crisp tactile textures, high contrast, modern editorial aesthetic.`
      },
      {
        shotNo: '画面 03 · 核心过程沉浸式微距画面',
        duration: '10s - 22s',
        subjectAndAction: '主体：高审美细节特写（如手指轻触发光触控板、冰块落入玻璃杯激起微澜、或光影在书页/屏幕间流动的动态过程），用强感官画面托住中段高密度干货配音。',
        compositionAndCamera: '构图：三分法特写构图，主体占画面 60%；镜头感：微距镜头（Macro ECU）配合 60fps 丝滑慢动作（Slow-motion）与微呼吸推进感。',
        styleAndLighting: '风格基调：电影级B-roll空镜质感；光线：斜射夕阳暖光或柔和台灯点光源，凸显材质纹理与空气微尘光斑（Bokeh）。',
        audioAndCaption: `配音节奏：中段核心干货逐点拆解：“${bodyLine2.slice(0, 42)}”；字幕：屏幕中央偏下同步浮现「① 关键词 → ② 关键动作 → ③ 关键结果」进度胶囊。`,
        copyPrompt: `Extreme close-up B-roll vertical 9:16 video, warm golden hour beam illuminating a minimalist desk detail, smooth slow-motion movement, creamy bokeh background, tactile surface detail, cinematic color grading, high-craft visual storytelling.`
      },
      {
        shotNo: '画面 04 · 收束全景与互动留白画面',
        duration: '22s - 32s',
        subjectAndAction: '主体：镜头从局部抽离至舒适整洁的工作台/房间一角，桌面上摆放着刚完成的清爽成果清单与一杯热饮，画面安静松弛但充满秩序感。',
        compositionAndCamera: '构图：大留白中远景构图（Negative Space Composition），中央与底部预留充足区域叠加行动指令卡片；镜头感：35mm 镜头缓慢拉远（Gentle Pull-back）。',
        styleAndLighting: '风格基调：温暖治愈且专业的收尾氛围；光线：暖橘色台灯与柔和环境光交融，明暗层次分明。',
        audioAndCaption: `配音节奏：语速微降、重音落定：“${endLine.slice(0, 42)}”；字幕：弹出高辨识度互动尾卡 + 评论区引导箭头。`,
        copyPrompt: `Wide-medium vertical 9:16 shot of a cozy organized creator desk corner, warm desk lamp glowing softly, clean notebook and coffee cup on table, ample negative space for typography overlay, gentle pull-back camera motion, photorealistic 4k.`
      }
    ];

    const aiPitfalls = [
      {
        issue: '【AI 生成画面文字乱码 / 屏幕界面鬼画符】让 AI 直接生成带中文标题、软件界面或笔记本手写字的画面时，极易出现笔画扭曲和假字穿帮。',
        fix: '补救方案：AI 提示词中严禁要求生成具体中文字体（加上 clean blank surface without text）；所有中文大字标题、步骤框一律用剪映/CapCut 后期叠加，软件操作段落直接混剪 5 秒真实手机/电脑高清录屏。'
      },
      {
        issue: '【手部多指变形 / 拿取道具穿模】AI 视频在生成“撕纸、翻书、快速敲击”等复杂手部交互时，容易出现手指弯曲异常或物体凭空穿透。',
        fix: '补救方案：① 抽卡时改为“静态手部轻搭桌面 + 镜头推拉”或“纯道具光影空镜”；② 遇到必须展示快速手部动作的 2 秒镜头，直接用手机在桌面上随手实拍一段手部特写无缝拼进去（AI空镜 + 真手特写混合最省时且零穿帮）。'
      },
      {
        issue: '【多镜头之间画风与人物/色调割裂】4 个镜头分别生成后，第 1 镜是冷白科技风、第 2 镜变成复古油画风，拼在一起像东拼西凑的素材号。',
        fix: '补救方案：固定同一组风格后缀词（如统一锁定 warm 45-degree key light, cool ambient rim light, 50mm editorial realism），或用同一张首帧参考图（Image-to-Video 图生视频）衍生后续镜头，保证全片色调高度统一。'
      }
    ];

    // 二、差异化改写切入点（严格输出 1 个具体可落地的差异化角度）
    const differentiation = {
      originalAngle: `原版切入角度：基于“${hookLine.slice(0, 36)}...”做标准痛点/经验切入，受众面广但同类模仿者容易撞车。`,
      newAngleTitle: '✨ 建议差异化切入：「反面踩坑实录 + 极小场景降维切入」',
      newAngleDetail: `不要照抄原版的宏大开场，改成**“我刚踩完的 1 个具体翻车细节 + 针对特定细分人群（如：下班只有 20 分钟的副业党 / 桌面只有半平米的租房党）的极简替代法”**。例如把开头第一句改成：“别学网上那些花里胡哨的复杂流程了，如果你也受困于【${constraintsText}】，只需要保留这 1 个核心动作就够了”，瞬间在同质化复刻里打出真实人设辨识度。`
    };

    // 三、实操微调提醒（2~3 条开拍/生成前需创作者自行确认的事项）
    const fineTuningList = [
      `【信息缺口自查与补齐】原片拆解中标注了 ${analysis.coreAndGaps.gaps.length} 项“推测/待确认”细节（如 BGM 风格、花字样式与精确气口时长），正式制作前请先确定你账号的固定字体模板与常驻垫乐，不要盲目猜测原片特效。`,
      `【制作条件适配核对】当前已锁定「${productionMode}」+ 补充条件「${constraintsText}」，开拍/生成前请用 30 秒检查第 1 镜头的道具或首帧参考图是否已就位，确保前 3 秒钩子一步到位。`,
      `【口播语速与留白校准】建议按 1.1~1.2 倍自然语速试读一遍分镜台词，把拗口的书面词顺成你的日常口头禅，确保全片总时长控制在 28~40 秒黄金完播区间。`
    ];

    return {
      productionMode,
      constraintsText,
      livePlan: {
        shots: liveShots,
        pitfalls: livePitfalls
      },
      aiPlan: {
        shots: aiShots,
        pitfalls: aiPitfalls
      },
      differentiation,
      fineTuningList
    };
  }

  // =========================================================================
  // 4. 可选在线大模型 API 深度生成支持（OpenAI 兼容接口）
  // =========================================================================
  function getApiConfig() {
    return {
      baseUrl: (localStorage.getItem('vf_api_baseurl') || 'https://coldcoffeeai.com/v1').trim(),
      apiKey: (localStorage.getItem('vf_api_key') || '').trim(),
      model: (localStorage.getItem('vf_api_model') || 'deepseek-chat').trim()
    };
  }

  async function callCustomLLMIfConfigured(material, productionMode, constraintsText) {
    const cfg = getApiConfig();
    if (!cfg.apiKey) return null;

    const systemPrompt = `你同时掌握以下三套核心规则，请严格根据输入执行：
${window.VIRALFRAME_PROMPTS.analyzeTechnique}
---
${window.VIRALFRAME_PROMPTS.reproducePlan}

请输出严格的 JSON 对象（不要用 markdown 代码块包裹之外的多余解释），结构如下：
{
  "analysis": {
    "formJudgment": { "type": "字符串", "factStatus": "原片已知事实 或 推测/待确认", "detail": "字符串" },
    "hookAndPacing": {
      "first3s": "字符串", "middle": "字符串", "ending": "字符串",
      "timeline": [
        { "phase": "0-3s 钩子", "label": "简短描述", "percent": 18 },
        { "phase": "中段推进", "label": "简短描述", "percent": 62 },
        { "phase": "结尾收束", "label": "简短描述", "percent": 20 }
      ]
    },
    "cameraAndAV": { "shotAndAngle": "字符串", "cutRhythm": "字符串", "subtitlesAndAudio": "字符串" },
    "coreAndGaps": {
      "coreHighlight": "字符串",
      "gaps": [ { "item": "缺失项名称", "status": "推测/待确认", "note": "说明" } ]
    }
  },
  "reproduce": {
    "liveShots": [ { "shotNo": "镜头 01", "duration": "0-3s", "visualContent": "...", "cameraMethod": "...", "scriptAndText": "..." } ],
    "livePitfalls": [ { "issue": "...", "fix": "..." } ],
    "aiShots": [ { "shotNo": "画面 01", "duration": "0-3s", "subjectAndAction": "...", "compositionAndCamera": "...", "styleAndLighting": "...", "audioAndCaption": "...", "copyPrompt": "英文或中文AI画面提示词" } ],
    "aiPitfalls": [ { "issue": "...", "fix": "..." } ],
    "differentiation": { "originalAngle": "...", "newAngleTitle": "...", "newAngleDetail": "..." },
    "fineTuningList": [ "提醒1", "提醒2", "提醒3" ]
  }
}`;

    const userPrompt = `【爆款素材】：\n${material}\n\n【当前选定制作路线】：${productionMode}\n【补充条件】：${constraintsText}`;

    const endpoint = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.4
      })
    });

    if (!resp.ok) {
      throw new Error(`API 请求失败 (${resp.status})`);
    }
    const data = await resp.json();
    const rawContent = data.choices?.[0]?.message?.content || '';
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('API 返回格式未能解析为 JSON');
    return JSON.parse(jsonMatch[0]);
  }

  // =========================================================================
  // 5. DOM 渲染与交互绑定
  // =========================================================================
  function showToast(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'vf-toast';
    toast.innerHTML = `<span>${msg}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 280);
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateInputStatus() {
    const textarea = document.getElementById('source-material');
    const countEl = document.getElementById('char-count');
    const guardBadge = document.getElementById('guard-live-badge');
    if (!textarea || !countEl || !guardBadge) return;

    const val = textarea.value;
    state.sourceMaterial = val;
    const len = val.trim().length;
    countEl.textContent = `${len} 字`;

    if (len === 0) {
      guardBadge.className = 'guard-badge neutral';
      guardBadge.textContent = '等待输入爆款素材...';
      return;
    }

    const guard = evaluateFallbackGuard(val);
    if (guard.triggered) {
      guardBadge.className = 'guard-badge warn';
      guardBadge.textContent = `⚠️ 将触发兜底守卫（${guard.reasonTag}）`;
    } else {
      guardBadge.className = 'guard-badge ok';
      guardBadge.textContent = '✅ 素材有效 · 可拆解手法与双路线方案';
    }
  }

  // 渲染兜底守卫拦截视图（严格对齐 prompt/fallback-guard.md 的 3 点输出规则）
  function renderFallbackView(guardResult) {
    const emptyState = document.getElementById('empty-welcome-view');
    const fallbackView = document.getElementById('fallback-guard-view');
    const normalView = document.getElementById('normal-modules-view');

    if (emptyState) emptyState.classList.add('hidden');
    if (normalView) normalView.classList.add('hidden');
    if (fallbackView) {
      fallbackView.classList.remove('hidden');
      document.getElementById('fallback-reason-tag').textContent = guardResult.reasonTag;
      document.getElementById('fallback-reason-detail').textContent = guardResult.reasonDetail;
      fallbackView.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // 渲染常规 4 大模块（严格对齐 analyze-technique.md 4 点 + reproduce-plan.md 3 点）
  function renderNormalModules(result) {
    const emptyState = document.getElementById('empty-welcome-view');
    const fallbackView = document.getElementById('fallback-guard-view');
    const normalView = document.getElementById('normal-modules-view');

    if (emptyState) emptyState.classList.add('hidden');
    if (fallbackView) fallbackView.classList.add('hidden');
    if (normalView) normalView.classList.remove('hidden');

    const { analysis, reproduce } = result;

    // --- 模块一：爆款拍摄手法拆解（形态判断 + 开篇钩子与留存节奏 + 镜头与视听手法） ---
    document.getElementById('res-form-type').textContent = analysis.formJudgment.type;
    document.getElementById('res-form-status').textContent = analysis.formJudgment.factStatus;
    document.getElementById('res-form-detail').textContent = analysis.formJudgment.detail;

    // 节奏波形时间轴
    const timelineBar = document.getElementById('res-pacing-timeline');
    timelineBar.innerHTML = (analysis.hookAndPacing.timeline || [])
      .map(
        (seg, idx) => `
        <div class="timeline-seg seg-${idx + 1}" style="width: ${seg.percent}%" data-target="pacing-item-${idx + 1}">
          <div class="seg-phase">${escapeHtml(seg.phase)}</div>
          <div class="seg-label">${escapeHtml(seg.label)}</div>
        </div>`
      )
      .join('');

    document.getElementById('res-hook-3s').textContent = analysis.hookAndPacing.first3s;
    document.getElementById('res-hook-mid').textContent = analysis.hookAndPacing.middle;
    document.getElementById('res-hook-end').textContent = analysis.hookAndPacing.ending;

    document.getElementById('res-cam-angle').textContent = analysis.cameraAndAV.shotAndAngle;
    document.getElementById('res-cam-rhythm').textContent = analysis.cameraAndAV.cutRhythm;
    document.getElementById('res-cam-av').textContent = analysis.cameraAndAV.subtitlesAndAudio;

    // 绑定时间轴悬停高亮联动
    timelineBar.querySelectorAll('.timeline-seg').forEach((segEl) => {
      segEl.addEventListener('mouseenter', () => {
        const targetId = segEl.getAttribute('data-target');
        const targetCard = document.getElementById(targetId);
        if (targetCard) targetCard.classList.add('pulse-highlight');
      });
      segEl.addEventListener('mouseleave', () => {
        const targetId = segEl.getAttribute('data-target');
        const targetCard = document.getElementById(targetId);
        if (targetCard) targetCard.classList.remove('pulse-highlight');
      });
    });

    // --- 模块二：核心看点与信息缺口清单 ---
    document.getElementById('res-core-highlight').textContent = analysis.coreAndGaps.coreHighlight;
    const gapsContainer = document.getElementById('res-gaps-list');
    gapsContainer.innerHTML = (analysis.coreAndGaps.gaps || [])
      .map(
        (g) => `
        <div class="gap-item-card">
          <div class="gap-item-header">
            <span class="gap-title">${escapeHtml(g.item)}</span>
            <span class="fact-badge speculative">🔍 ${escapeHtml(g.status)}</span>
          </div>
          <p class="gap-note">${escapeHtml(g.note)}</p>
        </div>`
      )
      .join('');

    // --- 模块三：双路线复刻执行方案（实拍路线 / AI 生成路线） ---
    renderReproduceModule(reproduce);

    // --- 模块四：差异化改写切入点 & 实操微调提醒 ---
    document.getElementById('res-diff-orig').textContent = reproduce.differentiation.originalAngle;
    document.getElementById('res-diff-title').textContent = reproduce.differentiation.newAngleTitle;
    document.getElementById('res-diff-detail').textContent = reproduce.differentiation.newAngleDetail;

    const checklistEl = document.getElementById('res-finetune-list');
    checklistEl.innerHTML = (reproduce.fineTuningList || [])
      .map(
        (item, idx) => `
        <label class="checklist-row">
          <input type="checkbox" class="finetune-check" ${idx === 0 ? 'checked' : ''} />
          <span class="check-custom"></span>
          <span class="check-text">${escapeHtml(item)}</span>
        </label>`
      )
      .join('');
  }

  // 单独渲染模块三（支持实拍/AI路线热切换 & 卡片/表格视图热切换）
  function renderReproduceModule(reproduce) {
    const isAI = state.productionMode === 'AI 生成路线';
    const modeTitleBadge = document.getElementById('res-active-route-badge');
    const constraintsBadge = document.getElementById('res-active-constraints-badge');
    const shotsContainer = document.getElementById('res-shots-container');
    const pitfallsContainer = document.getElementById('res-pitfalls-container');
    const pitfallsTitle = document.getElementById('res-pitfalls-title');

    if (modeTitleBadge) {
      modeTitleBadge.textContent = isAI ? '🤖 AI 生成路线 · 逐镜头生成指令思路' : '🎬 实拍路线 · 分镜拍摄清单';
      modeTitleBadge.className = isAI ? 'route-pill ai-pill' : 'route-pill live-pill';
    }
    if (constraintsBadge) {
      constraintsBadge.textContent = `适配条件：${reproduce.constraintsText}`;
    }

    // 同步结果区顶部的双路线快捷切换按钮高亮
    document.querySelectorAll('.result-route-switch').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-route') === state.productionMode);
    });

    const shots = isAI ? reproduce.aiPlan.shots : reproduce.livePlan.shots;
    const pitfalls = isAI ? reproduce.aiPlan.pitfalls : reproduce.livePlan.pitfalls;

    if (state.shotViewMode === 'table') {
      if (!isAI) {
        shotsContainer.innerHTML = `
          <div class="vf-table-wrap">
            <table class="vf-shot-table">
              <thead>
                <tr>
                  <th>镜头 / 时段</th>
                  <th>画面内容</th>
                  <th>拍摄手法（景别/角度/运镜）</th>
                  <th>口播/旁白或画面文字</th>
                </tr>
              </thead>
              <tbody>
                ${shots
                  .map(
                    (s) => `
                  <tr>
                    <td class="td-shot-no"><strong>${escapeHtml(s.shotNo)}</strong><br/><span class="shot-time">${escapeHtml(s.duration)}</span></td>
                    <td>${escapeHtml(s.visualContent)}</td>
                    <td>${escapeHtml(s.cameraMethod)}</td>
                    <td class="td-pre">${escapeHtml(s.scriptAndText)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`;
      } else {
        shotsContainer.innerHTML = `
          <div class="vf-table-wrap">
            <table class="vf-shot-table">
              <thead>
                <tr>
                  <th>画面 / 时段</th>
                  <th>画面主体与动作</th>
                  <th>构图与镜头感</th>
                  <th>风格与光线基调</th>
                  <th>配音/字幕节奏建议</th>
                </tr>
              </thead>
              <tbody>
                ${shots
                  .map(
                    (s) => `
                  <tr>
                    <td class="td-shot-no"><strong>${escapeHtml(s.shotNo)}</strong><br/><span class="shot-time">${escapeHtml(s.duration)}</span></td>
                    <td>${escapeHtml(s.subjectAndAction)}</td>
                    <td>${escapeHtml(s.compositionAndCamera)}</td>
                    <td>${escapeHtml(s.styleAndLighting)}</td>
                    <td>${escapeHtml(s.audioAndCaption)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`;
      }
    } else {
      // 卡片视图（趣味高可读性分镜卡片）
      if (!isAI) {
        shotsContainer.innerHTML = `<div class="shots-card-grid">
          ${shots
            .map(
              (s, i) => `
            <div class="shot-card live-shot-card">
              <div class="shot-card-top">
                <div class="shot-index-wrap">
                  <span class="shot-clapper-badge">🎬 SHOT 0${i + 1}</span>
                  <span class="shot-title-text">${escapeHtml(s.shotNo)}</span>
                </div>
                <span class="shot-duration-tag">⏱️ ${escapeHtml(s.duration)}</span>
              </div>
              <div class="shot-card-body">
                <div class="shot-field">
                  <span class="field-label">🖼️ 画面内容</span>
                  <p>${escapeHtml(s.visualContent)}</p>
                </div>
                <div class="shot-field">
                  <span class="field-label">🎥 拍摄手法（景别/角度/运镜）</span>
                  <p>${escapeHtml(s.cameraMethod)}</p>
                </div>
                <div class="shot-field script-box">
                  <span class="field-label">🎙️ 口播/旁白或画面文字</span>
                  <p class="pre-line">${escapeHtml(s.scriptAndText)}</p>
                </div>
              </div>
            </div>`
            )
            .join('')}
        </div>`;
      } else {
        shotsContainer.innerHTML = `<div class="shots-card-grid">
          ${shots
            .map(
              (s, i) => `
            <div class="shot-card ai-shot-card">
              <div class="shot-card-top">
                <div class="shot-index-wrap">
                  <span class="shot-clapper-badge ai-badge">🤖 FRAME 0${i + 1}</span>
                  <span class="shot-title-text">${escapeHtml(s.shotNo)}</span>
                </div>
                <span class="shot-duration-tag">⏱️ ${escapeHtml(s.duration)}</span>
              </div>
              <div class="shot-card-body">
                <div class="shot-field">
                  <span class="field-label">✨ 画面主体与动作</span>
                  <p>${escapeHtml(s.subjectAndAction)}</p>
                </div>
                <div class="shot-field">
                  <span class="field-label">📐 构图与镜头感</span>
                  <p>${escapeHtml(s.compositionAndCamera)}</p>
                </div>
                <div class="shot-field">
                  <span class="field-label">🎨 风格与光线基调</span>
                  <p>${escapeHtml(s.styleAndLighting)}</p>
                </div>
                <div class="shot-field">
                  <span class="field-label">🎵 配音/字幕节奏建议</span>
                  <p>${escapeHtml(s.audioAndCaption)}</p>
                </div>
                ${
                  s.copyPrompt
                    ? `<div class="dark-prompt-box">
                        <div class="dark-prompt-header">
                          <span>PROMPT · 画面生成参考指令</span>
                          <button type="button" class="copy-single-prompt-btn" data-prompt="${escapeHtml(s.copyPrompt)}" data-index="${i + 1}">📋 一键复制指令</button>
                        </div>
                        <code>${escapeHtml(s.copyPrompt)}</code>
                      </div>`
                    : ''
                }
              </div>
            </div>`
            )
            .join('')}
        </div>`;
      }
    }

    // 绑定单镜头 AI 提示词复制按钮
    shotsContainer.querySelectorAll('.copy-single-prompt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const promptText = btn.getAttribute('data-prompt');
        const idx = btn.getAttribute('data-index');
        navigator.clipboard.writeText(promptText).then(() => {
          showToast(`🎉 画面 #0${idx} 的 AI 生成指令已复制到剪贴板！`);
        });
      });
    });

    // 渲染避坑与补救提示
    if (pitfallsTitle) {
      pitfallsTitle.textContent = isAI
        ? '🛡️ AI 穿帮与补救提示（重抽建议 & 混合录屏/实拍替代方案）'
        : '⚠️ 实拍避坑提示（现场最易翻车细节与解决办法）';
    }
    pitfallsContainer.innerHTML = pitfalls
      .map(
        (p, idx) => `
        <div class="pitfall-card">
          <div class="pitfall-num">0${idx + 1}</div>
          <div class="pitfall-content">
            <div class="pitfall-issue">${escapeHtml(p.issue)}</div>
            <div class="pitfall-fix">${escapeHtml(p.fix)}</div>
          </div>
        </div>`
      )
      .join('');
  }

  // 生成完整 Markdown 报告供用户一键复制/导出
  function buildMarkdownReport() {
    if (!state.currentResult) return '';
    const { analysis, reproduce } = state.currentResult;
    const isAI = state.productionMode === 'AI 生成路线';
    const shots = isAI ? reproduce.aiPlan.shots : reproduce.livePlan.shots;
    const pitfalls = isAI ? reproduce.aiPlan.pitfalls : reproduce.livePlan.pitfalls;

    const lines = [
      `# ViralFrame 爆款拍摄手法拆解与双路线复刻报告`,
      ``,
      `- **制作路线**：${state.productionMode}`,
      `- **补充条件**：${reproduce.constraintsText}`,
      ``,
      `## 模块一：爆款拍摄手法拆解`,
      `### 1. 内容形态判断`,
      `- **形态类型**：${analysis.formJudgment.type}（${analysis.formJudgment.factStatus}）`,
      `- **具体特征**：${analysis.formJudgment.detail}`,
      ``,
      `### 2. 开篇钩子与留存节奏`,
      `- **前 3 秒钩子**：${analysis.hookAndPacing.first3s}`,
      `- **中段推进与留存**：${analysis.hookAndPacing.middle}`,
      `- **结尾收束与互动**：${analysis.hookAndPacing.ending}`,
      ``,
      `### 3. 镜头与视听手法`,
      `- **景别与视角变化**：${analysis.cameraAndAV.shotAndAngle}`,
      `- **画面切点与节奏**：${analysis.cameraAndAV.cutRhythm}`,
      `- **字幕与音效/BGM配合**：${analysis.cameraAndAV.subtitlesAndAudio}`,
      ``,
      `## 模块二：核心看点与信息缺口`,
      `- **核心看点**：${analysis.coreAndGaps.coreHighlight}`,
      `- **信息缺口清单**：`,
      ...analysis.coreAndGaps.gaps.map((g) => `  - **[${g.status}] ${g.item}**：${g.note}`),
      ``,
      `## 模块三：复刻执行方案（${state.productionMode}）`,
      ...shots.map((s) =>
        isAI
          ? `### ${s.shotNo}（${s.duration}）\n- **画面主体与动作**：${s.subjectAndAction}\n- **构图与镜头感**：${s.compositionAndCamera}\n- **风格与光线基调**：${s.styleAndLighting}\n- **配音/字幕节奏建议**：${s.audioAndCaption}\n- **AI提示词参考**：\`${s.copyPrompt || ''}\``
          : `### ${s.shotNo}（${s.duration}）\n- **画面内容**：${s.visualContent}\n- **拍摄手法**：${s.cameraMethod}\n- **口播/画面文字**：${s.scriptAndText}`
      ),
      ``,
      `### ${isAI ? 'AI 穿帮与补救提示' : '实拍避坑提示'}`,
      ...pitfalls.map((p, i) => `${i + 1}. ${p.issue}\n   - ${p.fix}`),
      ``,
      `## 模块四：差异化改写切入点与实操微调提醒`,
      `### 差异化改写切入点`,
      `- ${reproduce.differentiation.originalAngle}`,
      `- **${reproduce.differentiation.newAngleTitle}**：${reproduce.differentiation.newAngleDetail}`,
      ``,
      `### 实操微调提醒`,
      ...reproduce.fineTuningList.map((item, i) => `- [ ] ${i + 1}. ${item}`)
    ];

    return lines.join('\n');
  }

  // 保存到历史记录
  function saveToHistory(material, result) {
    const item = {
      id: Date.now(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      snippet: material.trim().slice(0, 38) + (material.trim().length > 38 ? '...' : ''),
      mode: state.productionMode,
      constraints: result.reproduce.constraintsText,
      material
    };
    state.history = [item, ...state.history.filter((h) => h.material !== material)].slice(0, 12);
    localStorage.setItem('vf_history', JSON.stringify(state.history));
    renderHistoryList();
  }

  function renderHistoryList() {
    const listEl = document.getElementById('history-list');
    const countBadge = document.getElementById('history-count-badge');
    if (countBadge) countBadge.textContent = state.history.length;
    if (!listEl) return;

    if (state.history.length === 0) {
      listEl.innerHTML = `<div class="history-empty">暂无拆解存档，点击左侧预设样例或输入素材即可自动存档。</div>`;
      return;
    }

    listEl.innerHTML = state.history
      .map(
        (h) => `
        <div class="history-card" data-id="${h.id}">
          <div class="history-card-meta">
            <span class="history-mode-tag">${escapeHtml(h.mode)}</span>
            <span class="history-time">${escapeHtml(h.time)}</span>
          </div>
          <div class="history-snippet">${escapeHtml(h.snippet)}</div>
          <div class="history-constraints">条件：${escapeHtml(h.constraints)}</div>
        </div>`
      )
      .join('');

    listEl.querySelectorAll('.history-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = Number(card.getAttribute('data-id'));
        const target = state.history.find((h) => h.id === id);
        if (target) {
          document.getElementById('source-material').value = target.material;
          updateInputStatus();
          runViralFramePipeline();
          document.getElementById('history-modal').classList.add('hidden');
        }
      });
    });
  }

  // 主执行流水线：1. 兜底守卫 -> 2. 拍摄手法拆解 -> 3. 双路线复刻方案
  async function runViralFramePipeline() {
    const textarea = document.getElementById('source-material');
    const runBtn = document.getElementById('run-analyze-btn');
    const material = textarea ? textarea.value : '';

    // 触发场记板打板动效与背景快门涟漪
    if (runBtn) {
      runBtn.classList.add('clapper-snap');
      setTimeout(() => runBtn.classList.remove('clapper-snap'), 420);
    }
    if (window.ViralFrameCanvas) {
      window.ViralFrameCanvas.triggerShutter();
    }

    // 第一步：执行 fallback-guard.md 兜底守卫
    const guardResult = evaluateFallbackGuard(material);
    if (guardResult.triggered) {
      renderFallbackView(guardResult);
      showToast('🛡️ 已触发异常与低信息输入兜底规则');
      return;
    }

    const constraintsText = getFullConstraintString();

    // 检查是否配置了自定义大模型 API Key
    const cfg = getApiConfig();
    if (cfg.apiKey) {
      try {
        if (runBtn) {
          runBtn.disabled = true;
          runBtn.querySelector('.btn-main-text').textContent = 'AI 深度拆解与生成中...';
        }
        const llmData = await callCustomLLMIfConfigured(material, state.productionMode, constraintsText);
        if (llmData && llmData.analysis && llmData.reproduce) {
          state.currentResult = {
            analysis: llmData.analysis,
            reproduce: {
              productionMode: state.productionMode,
              constraintsText,
              livePlan: {
                shots: llmData.reproduce.liveShots || [],
                pitfalls: llmData.reproduce.livePitfalls || []
              },
              aiPlan: {
                shots: llmData.reproduce.aiShots || [],
                pitfalls: llmData.reproduce.aiPitfalls || []
              },
              differentiation: llmData.reproduce.differentiation || {},
              fineTuningList: llmData.reproduce.fineTuningList || []
            }
          };
          renderNormalModules(state.currentResult);
          saveToHistory(material, state.currentResult);
          showToast('✨ AI 大模型已完成爆款拆解与双路线复刻方案！');
          return;
        }
      } catch (err) {
        showToast(`⚠️ 自定义 API 调用失败（${err.message}），已自动切换至内置智能引擎`);
      } finally {
        if (runBtn) {
          runBtn.disabled = false;
          runBtn.querySelector('.btn-main-text').textContent = 'ACTION · 拆解手法并生成复刻方案';
        }
      }
    }

    // 内置零门槛智能规则引擎（开箱即用，无需 API Key）
    const analysis = buildTechniqueAnalysis(material);
    const reproduce = buildReproducePlan(material, analysis, state.productionMode, constraintsText);

    state.currentResult = { analysis, reproduce };
    renderNormalModules(state.currentResult);
    saveToHistory(material, state.currentResult);
    showToast(`🎬 拆解完成！已为您生成【${state.productionMode}】可执行方案`);
  }

  // 加载预设样例
  function loadPreset(presetKey) {
    const textarea = document.getElementById('source-material');
    if (presetKey === 'fallback_demo') {
      textarea.value = '111';
      updateInputStatus();
      runViralFramePipeline();
      return;
    }

    const preset = window.VIRALFRAME_PRESETS[presetKey];
    if (!preset) return;

    textarea.value = preset.material;
    state.selectedConstraints = new Set(preset.constraints || ['手机拍', '单人独立完成']);
    syncConstraintTagsUI();
    updateInputStatus();
    runViralFramePipeline();
  }

  function syncConstraintTagsUI() {
    document.querySelectorAll('.constraint-chip').forEach((chip) => {
      const val = chip.getAttribute('data-constraint');
      chip.classList.toggle('active', state.selectedConstraints.has(val));
    });
  }

  function setProductionMode(mode) {
    state.productionMode = mode;
    document.querySelectorAll('.route-select-card').forEach((card) => {
      card.classList.toggle('active', card.getAttribute('data-mode') === mode);
    });
    if (window.ViralFrameCanvas) {
      window.ViralFrameCanvas.setMode(mode);
    }
    // 若已有结果，无缝热更新模块三与完整结果
    if (state.currentResult) {
      const constraintsText = getFullConstraintString();
      state.currentResult.reproduce = buildReproducePlan(
        state.sourceMaterial,
        state.currentResult.analysis,
        state.productionMode,
        constraintsText
      );
      renderReproduceModule(state.currentResult.reproduce);
      showToast(`已无缝切换至【${mode}】`);
    }
  }

  // 初始化所有事件绑定
  function initApp() {
    const textarea = document.getElementById('source-material');
    if (textarea) {
      textarea.addEventListener('input', updateInputStatus);
    }

    // 清空素材按钮
    const clearBtn = document.getElementById('clear-material-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        textarea.value = '';
        updateInputStatus();
        textarea.focus();
      });
    }

    // 预设样例按钮（含左侧顶部与兜底卡片内的快捷按钮）
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadPreset(btn.getAttribute('data-preset'));
      });
    });

    // 制作路线卡片切换（实拍路线 vs AI 生成路线）
    document.querySelectorAll('.route-select-card').forEach((card) => {
      card.addEventListener('click', () => {
        setProductionMode(card.getAttribute('data-mode'));
      });
    });

    // 结果区内的双路线热切换按钮
    document.querySelectorAll('.result-route-switch').forEach((btn) => {
      btn.addEventListener('click', () => {
        setProductionMode(btn.getAttribute('data-route'));
      });
    });

    // 补充条件乐高胶囊点选
    document.querySelectorAll('.constraint-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-constraint');
        if (state.selectedConstraints.has(val)) {
          state.selectedConstraints.delete(val);
        } else {
          state.selectedConstraints.add(val);
        }
        syncConstraintTagsUI();
        if (state.currentResult) {
          const constraintsText = getFullConstraintString();
          state.currentResult.reproduce = buildReproducePlan(
            state.sourceMaterial,
            state.currentResult.analysis,
            state.productionMode,
            constraintsText
          );
          renderReproduceModule(state.currentResult.reproduce);
        }
      });
    });

    const customConstraintInput = document.getElementById('custom-constraint-input');
    if (customConstraintInput) {
      customConstraintInput.addEventListener('input', (e) => {
        state.customConstraint = e.target.value;
      });
    }

    // 分镜视图切换（卡片视图 / 表格视图）
    document.querySelectorAll('.view-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shotViewMode = btn.getAttribute('data-view');
        document.querySelectorAll('.view-mode-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-view') === state.shotViewMode);
        });
        if (state.currentResult) {
          renderReproduceModule(state.currentResult.reproduce);
        }
      });
    });

    // 主执行按钮
    const runBtn = document.getElementById('run-analyze-btn');
    if (runBtn) {
      runBtn.addEventListener('click', runViralFramePipeline);
    }

    // 复制完整 Markdown 报告
    const copyReportBtn = document.getElementById('copy-markdown-btn');
    if (copyReportBtn) {
      copyReportBtn.addEventListener('click', () => {
        const md = buildMarkdownReport();
        if (!md) return;
        navigator.clipboard.writeText(md).then(() => {
          showToast('📋 完整 4 模块 Markdown 拆解与复刻报告已复制！');
        });
      });
    }

    // 亮色 / 暗色主题切换（默认亮色主基调 Light-First）
    const themeBtn = document.getElementById('theme-toggle-btn');
    const savedTheme = localStorage.getItem('vf_theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    if (themeBtn) {
      themeBtn.textContent = savedTheme === 'dark' ? '☾ 暗色影棚' : '☀ 亮色工作台';
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', cur);
        localStorage.setItem('vf_theme', cur);
        themeBtn.textContent = cur === 'dark' ? '☾ 暗色影棚' : '☀ 亮色工作台';
      });
    }

    // 背景板互动开关
    const bgToggleBtn = document.getElementById('bg-toggle-btn');
    if (bgToggleBtn && window.ViralFrameCanvas) {
      const updateBgBtnText = (on) => {
        bgToggleBtn.textContent = on ? '✨ 互动背景：开' : '✨ 互动背景：关';
        bgToggleBtn.classList.toggle('active', on);
      };
      updateBgBtnText(window.ViralFrameCanvas.isInteractive());
      bgToggleBtn.addEventListener('click', () => {
        const on = window.ViralFrameCanvas.toggleInteractive();
        updateBgBtnText(on);
        showToast(on ? '✨ 导演取景器互动背景已开启（移动或点击背景试试）' : '已切换为静谧专注背景');
      });
    }

    // Prompt 原文规范查看弹窗
    const promptModal = document.getElementById('prompt-modal');
    const openPromptBtn = document.getElementById('open-prompts-btn');
    if (openPromptBtn && promptModal) {
      openPromptBtn.addEventListener('click', () => {
        document.getElementById('prompt-code-fallback').textContent = window.VIRALFRAME_PROMPTS.fallbackGuard;
        document.getElementById('prompt-code-analyze').textContent = window.VIRALFRAME_PROMPTS.analyzeTechnique;
        document.getElementById('prompt-code-reproduce').textContent = window.VIRALFRAME_PROMPTS.reproducePlan;
        promptModal.classList.remove('hidden');
      });
    }

    // 小白向 AI 提需求万能话术弹窗
    const guideModal = document.getElementById('beginner-guide-modal');
    const openGuideBtn = document.getElementById('open-guide-btn');
    if (openGuideBtn && guideModal) {
      openGuideBtn.addEventListener('click', () => {
        guideModal.classList.remove('hidden');
      });
    }

    // 历史存档弹窗
    const historyModal = document.getElementById('history-modal');
    const openHistoryBtn = document.getElementById('open-history-btn');
    if (openHistoryBtn && historyModal) {
      openHistoryBtn.addEventListener('click', () => {
        renderHistoryList();
        historyModal.classList.remove('hidden');
      });
    }

    // AI 接口设置弹窗
    const apiModal = document.getElementById('api-modal');
    const openApiBtn = document.getElementById('open-api-btn');
    if (openApiBtn && apiModal) {
      openApiBtn.addEventListener('click', () => {
        const cfg = getApiConfig();
        document.getElementById('api-baseurl-input').value = cfg.baseUrl;
        document.getElementById('api-key-input').value = cfg.apiKey;
        document.getElementById('api-model-input').value = cfg.model;
        apiModal.classList.remove('hidden');
      });
    }

    const saveApiBtn = document.getElementById('save-api-btn');
    if (saveApiBtn) {
      saveApiBtn.addEventListener('click', () => {
        localStorage.setItem('vf_api_baseurl', document.getElementById('api-baseurl-input').value.trim());
        localStorage.setItem('vf_api_key', document.getElementById('api-key-input').value.trim());
        localStorage.setItem('vf_api_model', document.getElementById('api-model-input').value.trim());
        apiModal.classList.add('hidden');
        showToast('⚙️ AI 接口配置已保存在当前浏览器本地');
      });
    }

    // 通用关闭弹窗绑定
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-close-modal');
        document.getElementById(targetId)?.classList.add('hidden');
      });
    });

    // 一键复制小白提问模板按钮
    document.querySelectorAll('.copy-template-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-template');
        navigator.clipboard.writeText(text).then(() => {
          showToast('💡 提问话术模板已复制，可直接发给 AI！');
        });
      });
    });

    syncConstraintTagsUI();
    renderHistoryList();
    // 首次进入自动装填“口播干货”预设样例，让访问网站的所有用户一打开就看到完整惊艳效果
    loadPreset('koubo');
  }

  document.addEventListener('DOMContentLoaded', initApp);
})();

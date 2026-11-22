/**
 * ViralFrame v1.1.0 · 精简清爽版业务逻辑
 * 严格遵循 prompt/fallback-guard.md、prompt/analyze-technique.md、prompt/reproduce-plan.md
 */
(function () {
  const state = {
    sourceMaterial: '',
    productionMode: '实拍路线',
    selectedConstraints: new Set(['手机拍', '单人完成']),
    customConstraint: '',
    currentResult: null,
    history: JSON.parse(localStorage.getItem('vf_history') || '[]')
  };

  // =========================================================================
  // 1. 兜底守卫规则（严格遵循 prompt/fallback-guard.md）
  // =========================================================================
  function evaluateFallbackGuard(rawInput) {
    const text = (rawInput || '').trim();

    if (!text) {
      return {
        triggered: true,
        reasonDetail: '当前未输入任何内容，请粘贴口播文案、画面描述或点击上方预设样例。'
      };
    }

    const normalized = text.toLowerCase();
    const trivialTokens = [
      '111', '222', '333', '123', '123456', 'test', 'testing', 'hello', 'hi',
      '你好', '您好', '测试', '试试', '在吗', '哈哈', 'aaa', 'asdf'
    ];
    const stripped = text.replace(/[\s\p{P}\p{S}]/gu, '');

    if (
      !stripped ||
      trivialTokens.includes(normalized) ||
      trivialTokens.includes(stripped.toLowerCase()) ||
      /^(.)\1{2,}$/.test(stripped)
    ) {
      return {
        triggered: true,
        reasonDetail: `检测到输入为“${text.slice(0, 20)}”，属于测试字符或纯符号，不包含可拆解的创作素材。`
      };
    }

    if (/^(https?:\/\/[^\s]+)$/i.test(text)) {
      return {
        triggered: true,
        reasonDetail: '当前仅输入了一个网址链接，没有附带文案或画面说明，无法直接读取原片内容。'
      };
    }

    if (stripped.length < 10) {
      return {
        triggered: true,
        reasonDetail: `当前有效字数不足 10 字（仅 ${stripped.length} 字），缺少基本主题或画面线索。`
      };
    }

    const isMathOnly = /^[\d\s+\-*/=().?？]+$/.test(text);
    const isErrorLog =
      /(Traceback \(most recent call last\)|NullPointerException|SyntaxError:)/i.test(text) &&
      !/视频|口播|镜头|文案|拍摄|画面/.test(text);

    if (isMathOnly || isErrorLog) {
      return {
        triggered: true,
        reasonDetail: '输入内容与视频/图文创作无关，请提供需要拆解的爆款文案或画面描述。'
      };
    }

    return { triggered: false };
  }

  function getConstraintsText() {
    const arr = Array.from(state.selectedConstraints);
    const custom = (state.customConstraint || '').trim();
    if (custom) arr.push(custom);
    return arr.length > 0 ? arr.join(' · ') : '单人轻量化可独立完成';
  }

  // =========================================================================
  // 2. 拍摄手法拆解（精炼版，杜绝长篇废话）
  // =========================================================================
  function buildTechniqueAnalysis(material) {
    for (const key of Object.keys(window.VIRALFRAME_PRESETS)) {
      const preset = window.VIRALFRAME_PRESETS[key];
      if (material.trim() === preset.material.trim()) {
        return JSON.parse(JSON.stringify(preset.analysis));
      }
    }

    const text = material.trim();
    const lines = text.split(/\n+/).map((l) => l.replace(/^【.*?】/, '').trim()).filter(Boolean);
    const hasCamera = /镜头|特写|中景|远景|近景|俯拍|第一人称|POV|画面|切到|分屏|慢动作|空镜/.test(text);
    const hasScreen = /录屏|鼠标|光标|屏幕|拖拽|软件|网页|电脑|界面/.test(text);
    const hasTalking = /口播|博主|出镜|说：|旁白|台词|痛点|干货|记住|别再/.test(text);
    const hasAudio = /BGM|音乐|音效|撕纸声|原声|卡点|配音/.test(text);
    const hasSub = /字幕|花字|大字|衬线字|标题|关键词/.test(text);

    let formType = '口播/干货短视频（具体出镜形态待确认）';
    if (hasScreen && hasCamera) formType = '无出镜操作演示（桌面实拍 + 录屏混剪）';
    else if (hasScreen) formType = '无出镜屏幕操作/工具演示';
    else if (!hasTalking && hasCamera) formType = '氛围场景实拍 / 图文混剪';
    else if (hasTalking && hasCamera) formType = '真人/半出镜口播 + 动作道具演示';

    const firstLine = (lines[0] || text).slice(0, 36);
    const midLine = (lines[1] || lines[0] || text).slice(0, 42);
    const endLine = (lines[lines.length - 1] || '抛出行动指令引导互动').slice(0, 36);

    const gaps = [];
    if (!hasCamera) {
      gaps.push({ item: '具体机位与前3秒动作', note: '输入以文字为主，景别切换为基于台词节奏的推测（推测/待确认）' });
    }
    if (!hasAudio) {
      gaps.push({ item: 'BGM 与音效卡点', note: '未提及背景音乐与环境原声，复刻时需按账号风格配乐（推测/待确认）' });
    }
    if (!hasSub) {
      gaps.push({ item: '屏幕花字与重点词样式', note: '未描述字幕外观，建议仅对核心关键词做高亮大字（推测/待确认）' });
    }
    gaps.push({ item: '每镜精确剪辑时长', note: '按常规口播语速推算，实操需按实际说话节奏微调（推测/待确认）' });

    return {
      formJudgment: {
        type: formType,
        factStatus: hasCamera || hasScreen ? '原片已知事实' : '推测/待确认'
      },
      hookAndPacing: {
        first3sTag: hasCamera ? '视觉动作 + 痛点开场' : '痛点/反差话术钩子',
        first3s: `围绕“${firstLine}”直奔主题${hasCamera ? '，配合开场视觉动作抓人' : '（画面动作推测/待确认）'}。`,
        middleTag: '分步递进 + 高频切点',
        middle: `围绕“${midLine}”拆解核心干货或对比前后反差，维持信息密度。`,
        endingTag: '行动指令 + 互动收尾',
        ending: `落脚于“${endLine}”，引导观众评论或收藏。`
      },
      cameraAndAV: {
        shotAndAngle: hasCamera
          ? '局部特写抓细节 + 中近景/录屏讲核心步骤（原片已知事实）。'
          : '平视中近景主讲 + 关键句放大景别跳切或穿插特写（推测/待确认）。',
        cutRhythm: '按“前3秒钩子 → 中段分步推进 → 结尾互动”推进，约3~5秒切换一次重点（推测/待确认）。',
        subtitlesAndAudio: `${hasSub ? '含画面重点文字标注（已知）' : '关键句配醒目花字（推测）'}；${hasAudio ? '含明确原声/音效设计（已知）' : '配轻快节奏垫乐与转场音效（推测）'}。`
      },
      coreAndGaps: {
        coreHighlight: `切口直接不绕弯，用“${firstLine}”制造反差或共鸣，短时间给出可执行方案。`,
        gaps
      }
    };
  }

  // =========================================================================
  // 3. 双路线复刻方案（精炼对齐版，去除大块冗杂文字）
  // =========================================================================
  function buildReproducePlan(material, analysis, productionMode, constraintsText) {
    const isNoFace = /不露脸/.test(constraintsText);
    const isPhone = /手机拍/.test(constraintsText);
    const isColloquial = /偏口语/.test(constraintsText);

    const lines = material.trim().split(/\n+/).map((l) => l.replace(/^【.*?】/, '').trim()).filter(Boolean);
    const hookLine = (lines[0] || '一上来先抛最具反差感的核心结论').slice(0, 40);
    const bodyLine1 = (lines[1] || '拆解第一个关键动作与前后对比').slice(0, 44);
    const bodyLine2 = (lines[2] || lines[1] || '递进展示核心步骤与细节特写').slice(0, 44);
    const endLine = (lines[lines.length - 1] || '给出今天就能试的小动作，引导评论区互动').slice(0, 40);

    // 实拍路线（4个精炼镜头）
    const liveShots = [
      {
        shotNo: '镜头 01 · 前3秒钩子',
        duration: '0 - 3s',
        line1Label: '画面内容',
        line1Text: isNoFace
          ? '第一人称桌面视角（POV），单手将反面教材/旧笔记果断合上推开，瞬间打破静态。'
          : '人物半身中近景，手持核心实物道具，开场第1秒先做动作（如撕纸/举道具/身体前倾）。',
        line2Label: '拍摄手法',
        line2Text: `${isNoFace ? '45°俯拍桌面特写' : '平视中近景（MCU）'}｜${isPhone ? '手机固定机位锁曝光' : '固定机位'}，动作快而干脆。`,
        line3Label: '台词/花字',
        line3Text: `口播${isColloquial ? '（聊天语气）' : ''}：“${hookLine}” ＋ 屏幕弹出双色醒目大字标题。`
      },
      {
        shotNo: '镜头 02 · 破局第一招',
        duration: '3 - 11s',
        line1Label: '画面内容',
        line1Text: isNoFace
          ? '切高清录屏或桌面左右对比摆放，鼠标光标放大高亮指向第 1 个关键操作。'
          : '机位不变，画面后期裁切放大 15%（无痕跳切），配合竖手指打出第 1 个要点。',
        line2Label: '拍摄手法',
        line2Text: '近景特写（CU）｜硬切跳入，直接剪掉两句话之间的吸气停顿。',
        line3Label: '台词/花字',
        line3Text: `口播：“${bodyLine1}” ＋ 左上角常驻步骤角标【Step 01】。`
      },
      {
        shotNo: '镜头 03 · 核心步骤演示',
        duration: '11 - 24s',
        line1Label: '画面内容',
        line1Text: isNoFace
          ? '手指/鼠标精准点按核心步骤，耗时等待过程加速 4 倍，左右分屏展示前后反差。'
          : '边讲边穿插 3 秒手部实操或屏幕特写（B-roll），避免全程只看一张脸。',
        line2Label: '拍摄手法',
        line2Text: '微距极特写（ECU）｜聚焦手部或屏幕结果变化，重点处定格 0.5 秒。',
        line3Label: '台词/花字',
        line3Text: `口播：“${bodyLine2}” ＋ 关键词弹窗配清脆提示音效。`
      },
      {
        shotNo: '镜头 04 · 收尾互动引流',
        duration: '24 - 32s',
        line1Label: '画面内容',
        line1Text: isNoFace
          ? '切回桌面温暖实拍，手指轻轻划过整理好的成品清单，画面留白放引导卡。'
          : '景别切回舒展中景，放下道具指向下方评论区，语气放缓收束。',
        line2Label: '拍摄手法',
        line2Text: '中景 / 桌面全景｜固定机位稳住画面 3 秒，方便观众看清成品并点收藏。',
        line3Label: '台词/花字',
        line3Text: `口播：“${endLine}” ＋ 底部弹出【👉 模板/作业见置顶评论】。`
      }
    ];

    const livePitfalls = [
      { head: '收音混响与气口拖沓', body: '每句结尾故意停半秒，进剪映一键“剪除静音气口”；手机离嘴控制在 30cm 内。' },
      { head: '背景/桌面杂物抢戏', body: '取景框四角内的充电线、纸巾全部清空；关掉头顶惨白吸顶灯，只留侧前方台灯或自然光。' },
      { head: '动作比台词慢半拍', body: '手刚碰到道具的 0.2 秒内立刻吐出第一个字，每 4 秒必须有一次景别缩放或画面变化。' }
    ];

    // AI 生成路线（4个精炼画面）
    const aiShots = [
      {
        shotNo: '画面 01 · 前3秒视觉钩子',
        duration: '0 - 3s',
        line1Label: '主体与动作',
        line1Text: isNoFace
          ? '极简木质桌面上，一双手果断合上贴满杂乱便签的旧笔记本并推向画外。'
          : '现代工作台前，创作者干脆撕开旧草稿纸（或推开反面道具），身体微前倾。',
        line2Label: '构图与光线',
        line2Text: '9:16 竖屏中近景，顶部留白 25% 放标题；50mm 浅景深，侧前方 45° 暖主光 + 冷轮廓光，轻微推镜。',
        line3Label: '配音与字幕',
        line3Text: `0.2秒动作音效后切入高能量配音：“${hookLine}”；字幕每屏不超过 9 字。`
      },
      {
        shotNo: '画面 02 · 反差破局画面',
        duration: '3 - 11s',
        line1Label: '主体与动作',
        line1Text: '镜头从左侧杂乱繁琐的旧方式，平滑横移过渡到右侧井然有序的发光清单/精致道具。',
        line2Label: '构图与光线',
        line2Text: '85mm 微距特写，左右对比构图，柔和漫射顶光，凸显桌面细腻材质纹理。',
        line3Label: '配音与字幕',
        line3Text: `语速加快 1.15 倍配清脆切换音：“${bodyLine1}”；左对齐步骤清单逐条点亮。`
      },
      {
        shotNo: '画面 03 · 沉浸感微距过程',
        duration: '11 - 24s',
        line1Label: '主体与动作',
        line1Text: '高审美感官微距动态（如指尖轻触发光面板、冰块落入气泡水慢动作、光影在书页流动）。',
        line2Label: '构图与光线',
        line2Text: '三分法极特写（ECU）+ 60fps 丝滑慢动作，斜射暖阳或台灯点光源营造柔和光斑。',
        line3Label: '配音与字幕',
        line3Text: `核心干货逐点配音：“${bodyLine2}”；屏幕中央同步浮现【① 关键词 → ② 动作 → ③ 结果】。`
      },
      {
        shotNo: '画面 04 · 全景留白收束',
        duration: '24 - 32s',
        line1Label: '主体与动作',
        line1Text: '镜头从局部拉远至整洁松弛的工作台角落，桌面摆放着清爽成品清单与热饮。',
        line2Label: '构图与光线',
        line2Text: '35mm 中远景大留白构图，缓慢拉镜（Pull-back），暖橘台灯与环境冷光交融。',
        line3Label: '配音与字幕',
        line3Text: `语速微缓落定：“${endLine}”；底部弹出互动提问尾卡引导评论。`
      }
    ];

    const aiPitfalls = [
      { head: 'AI 画面中文乱码鬼画符', body: '严禁让 AI 直接生成带字的画面；生成干净无字底图，所有中文字幕和软件界面用剪映或真实录屏叠加。' },
      { head: '复杂手部动作多指变形', body: '避免生成快速抓握/撕扯动作；改用“静态手搭桌面+推镜”或直接用手机随手拍 2 秒真手特写混剪。' },
      { head: '多镜头画风与色调割裂', body: '4 个镜头统一固定相同的光线与镜头词（如 45°暖主光 + 50mm写实摄影），或用同一张首帧图衍生视频。' }
    ];

    const differentiation = {
      newAngleTitle: '✨ 改用「踩坑反面实录 ＋ 极小场景降维」切入',
      newAngleDetail: `别照搬原片的宏大说教，开头改成“我刚踩完的 1 个真实翻车细节 ＋ 专为【${constraintsText}】定制的偷懒替代法”，在同质化复刻里一眼做出真人辨识度。`,
      originalAngle: `原片切入：从“${hookLine.slice(0, 22)}...”做常规痛点切入，容易与同行撞车。`
    };

    const fineTuningList = [
      `补齐原片 ${analysis.coreAndGaps.gaps.length} 项“推测细节”：提前选定你账号固定的字体模板与常驻垫乐。`,
      `核对【${productionMode} · ${constraintsText}】首镜道具或首帧参考图，确保前 3 秒一步到位。`,
      '按 1.15 倍语速试读一遍台词，把书面词改成你的口头禅，总时长控制在 30~35 秒。'
    ];

    return {
      productionMode,
      constraintsText,
      livePlan: { shots: liveShots, pitfalls: livePitfalls },
      aiPlan: { shots: aiShots, pitfalls: aiPitfalls },
      differentiation,
      fineTuningList
    };
  }

  // =========================================================================
  // 4. DOM 渲染
  // =========================================================================
  function showToast(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'vf-toast';
    toast.textContent = msg;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 240);
    }, 2200);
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
    const badge = document.getElementById('guard-live-badge');
    if (!textarea || !countEl || !badge) return;

    const val = textarea.value;
    state.sourceMaterial = val;
    const len = val.trim().length;
    countEl.textContent = `${len} 字`;

    if (len === 0) {
      badge.className = 'status-dot-text';
      badge.textContent = '等待输入素材';
      return;
    }

    const guard = evaluateFallbackGuard(val);
    if (guard.triggered) {
      badge.className = 'status-dot-text warn';
      badge.textContent = '⚠️ 信息过少，将触发兜底提示';
    } else {
      badge.className = 'status-dot-text ok';
      badge.textContent = '● 素材有效，可拆解';
    }
  }

  function renderFallbackView(guardResult) {
    document.getElementById('normal-modules-view')?.classList.add('hidden');
    const fb = document.getElementById('fallback-guard-view');
    if (fb) {
      fb.classList.remove('hidden');
      document.getElementById('fallback-reason-detail').textContent = guardResult.reasonDetail;
    }
  }

  function renderNormalView(result) {
    document.getElementById('fallback-guard-view')?.classList.add('hidden');
    document.getElementById('normal-modules-view')?.classList.remove('hidden');

    const { analysis, reproduce } = result;

    // 第一张卡：手法拆解
    document.getElementById('res-form-type').textContent = analysis.formJudgment.type;
    document.getElementById('res-form-status').textContent = analysis.formJudgment.factStatus;
    document.getElementById('res-core-highlight').textContent = analysis.coreAndGaps.coreHighlight;

    document.getElementById('res-hook-3s-tag').textContent = analysis.hookAndPacing.first3sTag;
    document.getElementById('res-hook-3s').textContent = analysis.hookAndPacing.first3s;
    document.getElementById('res-hook-mid-tag').textContent = analysis.hookAndPacing.middleTag;
    document.getElementById('res-hook-mid').textContent = analysis.hookAndPacing.middle;
    document.getElementById('res-hook-end-tag').textContent = analysis.hookAndPacing.endingTag;
    document.getElementById('res-hook-end').textContent = analysis.hookAndPacing.ending;

    document.getElementById('res-cam-angle').textContent = analysis.cameraAndAV.shotAndAngle;
    document.getElementById('res-cam-rhythm').textContent = analysis.cameraAndAV.cutRhythm;
    document.getElementById('res-cam-av').textContent = analysis.cameraAndAV.subtitlesAndAudio;

    document.getElementById('res-gaps-list').innerHTML = (analysis.coreAndGaps.gaps || [])
      .map(
        (g) => `
        <li>
          <span class="gap-name">• ${escapeHtml(g.item)}：</span>
          <span class="gap-desc">${escapeHtml(g.note)}</span>
        </li>`
      )
      .join('');

    // 第二张卡：复刻方案
    renderReproduceCard(reproduce);
  }

  function renderReproduceCard(reproduce) {
    const isAI = state.productionMode === 'AI 生成路线';
    const routeBadge = document.getElementById('res-active-route-badge');
    routeBadge.textContent = isAI ? '🤖 AI 生成路线' : '🎬 实拍路线';
    routeBadge.className = isAI ? 'route-badge ai' : 'route-badge';

    document.getElementById('res-active-constraints-badge').textContent = `条件：${reproduce.constraintsText}`;

    const plan = isAI ? reproduce.aiPlan : reproduce.livePlan;
    const shotsEl = document.getElementById('res-shots-container');

    shotsEl.innerHTML = plan.shots
      .map(
        (s) => `
        <div class="shot-row-item">
          <div class="shot-left-meta">
            <span class="shot-num-tag">${escapeHtml(s.shotNo)}</span>
            <span class="shot-time-tag">⏱️ ${escapeHtml(s.duration)}</span>
          </div>
          <div class="shot-right-specs">
            <div class="spec-line">
              <span class="spec-label">${escapeHtml(s.line1Label)}</span>
              <span class="spec-text">${escapeHtml(s.line1Text)}</span>
            </div>
            <div class="spec-line">
              <span class="spec-label">${escapeHtml(s.line2Label)}</span>
              <span class="spec-text">${escapeHtml(s.line2Text)}</span>
            </div>
            <div class="spec-line script-highlight">
              <span class="spec-label">${escapeHtml(s.line3Label)}</span>
              <span class="spec-text">${escapeHtml(s.line3Text)}</span>
            </div>
          </div>
        </div>`
      )
      .join('');

    document.getElementById('res-pitfalls-title').textContent = isAI
      ? '🛡️ AI 穿帮与补救提示'
      : '⚠️ 实拍避坑提示';

    document.getElementById('res-pitfalls-container').innerHTML = plan.pitfalls
      .map(
        (p, idx) => `
        <li>
          <span class="pitfall-head">${idx + 1}. ${escapeHtml(p.head)}：</span>
          <span class="pitfall-body">${escapeHtml(p.body)}</span>
        </li>`
      )
      .join('');

    document.getElementById('res-diff-title').textContent = reproduce.differentiation.newAngleTitle;
    document.getElementById('res-diff-detail').textContent = reproduce.differentiation.newAngleDetail;
    document.getElementById('res-diff-orig').textContent = reproduce.differentiation.originalAngle;

    document.getElementById('res-finetune-list').innerHTML = reproduce.fineTuningList
      .map(
        (item, idx) => `
        <li>
          <label>
            <input type="checkbox" ${idx === 0 ? 'checked' : ''} />
            <span>${escapeHtml(item)}</span>
          </label>
        </li>`
      )
      .join('');
  }

  function buildMarkdownReport() {
    if (!state.currentResult) return '';
    const { analysis, reproduce } = state.currentResult;
    const isAI = state.productionMode === 'AI 生成路线';
    const plan = isAI ? reproduce.aiPlan : reproduce.livePlan;

    return [
      `# ViralFrame 爆款拆解与复刻方案（${state.productionMode}）`,
      `- **内容形态**：${analysis.formJudgment.type}（${analysis.formJudgment.factStatus}）`,
      `- **补充条件**：${reproduce.constraintsText}`,
      `- **核心看点**：${analysis.coreAndGaps.coreHighlight}`,
      ``,
      `## 一、爆款拍摄手法拆解`,
      `- **前 3 秒钩子（${analysis.hookAndPacing.first3sTag}）**：${analysis.hookAndPacing.first3s}`,
      `- **中段推进（${analysis.hookAndPacing.middleTag}）**：${analysis.hookAndPacing.middle}`,
      `- **结尾收束（${analysis.hookAndPacing.endingTag}）**：${analysis.hookAndPacing.ending}`,
      `- **景别与视角**：${analysis.cameraAndAV.shotAndAngle}`,
      `- **切点与节奏**：${analysis.cameraAndAV.cutRhythm}`,
      `- **字幕与视听**：${analysis.cameraAndAV.subtitlesAndAudio}`,
      ``,
      `### 信息缺口清单`,
      ...analysis.coreAndGaps.gaps.map((g) => `- **${g.item}**：${g.note}`),
      ``,
      `## 二、复刻执行方案（${state.productionMode}）`,
      ...plan.shots.map(
        (s) =>
          `### ${s.shotNo}（${s.duration}）\n- **${s.line1Label}**：${s.line1Text}\n- **${s.line2Label}**：${s.line2Text}\n- **${s.line3Label}**：${s.line3Text}`
      ),
      ``,
      `### ${isAI ? 'AI 穿帮与补救提示' : '实拍避坑提示'}`,
      ...plan.pitfalls.map((p, i) => `${i + 1}. **${p.head}**：${p.body}`),
      ``,
      `### 差异化改写切入点`,
      `- **${reproduce.differentiation.newAngleTitle}**：${reproduce.differentiation.newAngleDetail}`,
      ``,
      `### 开拍/生成前微调确认`,
      ...reproduce.fineTuningList.map((t) => `- [ ] ${t}`)
    ].join('\n');
  }

  function runPipeline() {
    const material = document.getElementById('source-material')?.value || '';
    if (window.ViralFrameCanvas) window.ViralFrameCanvas.triggerShutter();

    const guard = evaluateFallbackGuard(material);
    if (guard.triggered) {
      renderFallbackView(guard);
      showToast('🛡️ 素材信息不足，已触发兜底提示');
      return;
    }

    const constraintsText = getConstraintsText();
    const analysis = buildTechniqueAnalysis(material);
    const reproduce = buildReproducePlan(material, analysis, state.productionMode, constraintsText);

    state.currentResult = { analysis, reproduce };
    renderNormalView(state.currentResult);
    saveToHistory(material, constraintsText);
  }

  function saveToHistory(material, constraintsText) {
    const clean = material.trim();
    if (!clean) return;
    const entry = {
      id: Date.now(),
      time: new Date().toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      title: clean.split('\n')[0].replace(/^【.*?】/, '').slice(0, 34) || clean.slice(0, 34),
      mode: state.productionMode,
      constraints: constraintsText,
      material: clean
    };
    state.history = [entry, ...state.history.filter((h) => h.material !== clean)].slice(0, 15);
    localStorage.setItem('vf_history', JSON.stringify(state.history));
    renderHistoryModal();
  }

  function renderHistoryModal() {
    const badge = document.getElementById('history-count-badge');
    if (badge) badge.textContent = state.history.length;
    const box = document.getElementById('history-list');
    if (!box) return;

    if (state.history.length === 0) {
      box.innerHTML = `<p class="muted-text">暂无存档记录，拆解任意素材后将自动保存在此处。</p>`;
      return;
    }

    box.innerHTML = state.history
      .map(
        (h) => `
        <div class="history-item-card" data-id="${h.id}">
          <div class="history-item-top">
            <span class="history-item-route">${escapeHtml(h.mode)} · ${escapeHtml(h.constraints)}</span>
            <span>${escapeHtml(h.time)}</span>
          </div>
          <div class="history-item-title">${escapeHtml(h.title)}</div>
        </div>`
      )
      .join('');

    box.querySelectorAll('.history-item-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = Number(card.getAttribute('data-id'));
        const item = state.history.find((h) => h.id === id);
        if (item) {
          document.getElementById('source-material').value = item.material;
          updateInputStatus();
          runPipeline();
          document.getElementById('history-modal')?.classList.add('hidden');
          showToast('🗂️ 已从存档库恢复拆解方案');
        }
      });
    });
  }

  function loadPreset(key) {
    const preset = window.VIRALFRAME_PRESETS[key];
    if (!preset) return;

    document.querySelectorAll('[data-preset]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-preset') === key);
    });

    const textarea = document.getElementById('source-material');
    textarea.value = preset.material;
    state.selectedConstraints = new Set(preset.constraints || ['手机拍', '单人完成']);
    syncChipsUI();
    updateInputStatus();
    runPipeline();
  }

  function syncChipsUI() {
    document.querySelectorAll('.chip-tag').forEach((chip) => {
      chip.classList.toggle('active', state.selectedConstraints.has(chip.getAttribute('data-constraint')));
    });
  }

  function init() {
    const textarea = document.getElementById('source-material');
    textarea?.addEventListener('input', updateInputStatus);

    document.getElementById('clear-material-btn')?.addEventListener('click', () => {
      textarea.value = '';
      updateInputStatus();
      textarea.focus();
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => loadPreset(btn.getAttribute('data-preset')));
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.productionMode = btn.getAttribute('data-mode');
        document.querySelectorAll('.seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-mode') === state.productionMode);
        });
        if (window.ViralFrameCanvas) window.ViralFrameCanvas.setMode(state.productionMode);
        if (state.currentResult) {
          state.currentResult.reproduce = buildReproducePlan(
            state.sourceMaterial,
            state.currentResult.analysis,
            state.productionMode,
            getConstraintsText()
          );
          renderReproduceCard(state.currentResult.reproduce);
          showToast(`已切换至【${state.productionMode}】`);
        }
      });
    });

    document.querySelectorAll('.chip-tag').forEach((chip) => {
      chip.addEventListener('click', () => {
        const c = chip.getAttribute('data-constraint');
        if (state.selectedConstraints.has(c)) state.selectedConstraints.delete(c);
        else state.selectedConstraints.add(c);
        syncChipsUI();
        if (state.currentResult) {
          state.currentResult.reproduce = buildReproducePlan(
            state.sourceMaterial,
            state.currentResult.analysis,
            state.productionMode,
            getConstraintsText()
          );
          renderReproduceCard(state.currentResult.reproduce);
        }
      });
    });

    document.getElementById('custom-constraint-input')?.addEventListener('input', (e) => {
      state.customConstraint = e.target.value;
    });

    document.getElementById('run-analyze-btn')?.addEventListener('click', () => {
      runPipeline();
      showToast('⚡ 已更新拆解与复刻方案');
    });

    document.getElementById('copy-markdown-btn')?.addEventListener('click', () => {
      const md = buildMarkdownReport();
      if (!md) return;
      navigator.clipboard.writeText(md).then(() => showToast('📋 完整方案已复制到剪贴板'));
    });

    // 亮暗色切换
    const themeBtn = document.getElementById('theme-toggle-btn');
    const savedTheme = localStorage.getItem('vf_theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    if (themeBtn) {
      themeBtn.textContent = savedTheme === 'dark' ? '☾ 暗色' : '☀ 亮色';
      themeBtn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('vf_theme', next);
        themeBtn.textContent = next === 'dark' ? '☾ 暗色' : '☀ 亮色';
      });
    }

    // 存档库弹窗
    document.getElementById('open-history-btn')?.addEventListener('click', () => {
      renderHistoryModal();
      document.getElementById('history-modal')?.classList.remove('hidden');
    });

    // AI 接口弹窗
    const apiModal = document.getElementById('api-modal');
    document.getElementById('open-api-btn')?.addEventListener('click', () => {
      document.getElementById('api-baseurl-input').value = localStorage.getItem('vf_api_baseurl') || '';
      document.getElementById('api-key-input').value = localStorage.getItem('vf_api_key') || '';
      document.getElementById('api-model-input').value = localStorage.getItem('vf_api_model') || 'deepseek-chat';
      apiModal?.classList.remove('hidden');
    });

    document.getElementById('save-api-btn')?.addEventListener('click', () => {
      localStorage.setItem('vf_api_baseurl', document.getElementById('api-baseurl-input').value.trim());
      localStorage.setItem('vf_api_key', document.getElementById('api-key-input').value.trim());
      localStorage.setItem('vf_api_model', document.getElementById('api-model-input').value.trim());
      apiModal?.classList.add('hidden');
      showToast('⚙️ 接口设置已保存');
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.getAttribute('data-close-modal'))?.classList.add('hidden');
      });
    });

    syncChipsUI();
    renderHistoryModal();
    loadPreset('koubo');
  }

  document.addEventListener('DOMContentLoaded', init);
})();

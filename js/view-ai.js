/**
 * ViralFrame 5.0 · AI 复刻专精执行台
 * - 3 Tab 递进：诊断书 (diagnosis) → 逐镜制片 (shots) → 画风组装 (dna) + Pass 2 状态点
 * - 右栏导航集成「问导演」(#open-director-drawer-btn, 快捷键 A) 与五维混合爆款分微标
 * - 保留「分镜墙总览 ↔ 单镜导演精修」双视图、Glass Box 透明改词高亮、4 平台编译与 8 症急救箱
 */
(function () {
  window.VF = window.VF || {};

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const STRATEGY_META = {
    i2v_first: { label: '首帧直驱 I2V', tip: '常规微动与平稳运镜，首帧出图直接图生视频' },
    i2v_flf: { label: '首尾双帧夹逼', tip: '大运镜/长镜/强转场，首尾双帧同时锁定防后半段融化' },
    subject_ref: { label: '主体参考锁定', tip: '跨多镜同主角，挂载母图定妆词防人脸与外观漂移' }
  };

  function highlightDiffHtml(text, addedPhrases, enabled) {
    let html = esc(text);
    if (!enabled || !Array.isArray(addedPhrases) || !addedPhrases.length) return html;
    const uniq = Array.from(new Set(addedPhrases.filter((p) => p && p.length >= 2))).sort((a, b) => b.length - a.length);
    for (const phrase of uniq) {
      const escapedP = esc(phrase);
      if (html.includes(escapedP)) {
        html = html.split(escapedP).join(`<mark class="vf-diff-added" title="已自动注入的修复/新主题词">${escapedP}</mark>`);
      }
    }
    return html;
  }

  function render(container, aiResult) {
    if (!container) return;
    const { state, PROMPT_DOCTORS, compileShotPrompt, renderDualTrackHtml } = window.VF.store;
    const ico = window.VF.icon;
    const hasResult = Boolean(aiResult && typeof aiResult === 'object');
    const diagnosis = state.deepDiagnosis || aiResult?.deepDiagnosis || null;
    if (!hasResult && !diagnosis && state.phase !== 'AI_STREAMING') return;

    if (aiResult?.isRawMarkdown) {
      container.innerHTML = `
        <div class="vf-card">
          <div class="vf-shot-head" style="margin-bottom:12px">
            <div>
              <h3>文档阅读模式</h3>
              <p class="vf-shot-sub">${esc(aiResult.meta?.summary || '')}</p>
            </div>
            <button type="button" class="vf-btn secondary sm" data-copy-raw-md>${ico('copy', 14)} 复制全文</button>
          </div>
          ${(aiResult.extractedBlocks || [])
            .map(
              (b, i) => `
            <div class="vf-stage" style="margin-bottom:10px">
              <div class="vf-stage-head">
                <span style="font-size:12px;color:#CBD5E1">${esc(b.label)}</span>
                <button type="button" class="vf-stage-btn primary" data-copy-raw-blk="${i}">${ico('copy', 13)} 复制此块</button>
              </div>
              <div class="vf-prompt-body">${esc(b.content)}</div>
            </div>`
            )
            .join('')}
          <div class="vf-well" style="white-space:pre-wrap;font-size:13px;line-height:1.7">${esc(aiResult.rawMarkdown || '')}</div>
        </div>`;
      return;
    }

    const res = aiResult || {};
    const shots = res.shots || [];
    const safeIdx = Math.max(0, Math.min(state.activeShotIdx, Math.max(0, shots.length - 1)));
    state.activeShotIdx = safeIdx;
    const shot = shots[safeIdx];
    const dna = res.visualDna || {};
    const subTab = state.aiSubTab || (diagnosis ? 'diagnosis' : 'shots');
    const viewMode = state.aiViewMode || 'focus';
    const pass2Status = state.pass2Status || (shots.length ? 'done' : 'idle');

    let audit = null;
    try {
      if (window.VF.viralScore && (hasResult || state.l0Facts || diagnosis)) {
        audit = window.VF.viralScore.computeViralAudit({
          mode: 'ai',
          l0Facts: state.l0Facts,
          audioFacts: state.audioFacts,
          diagnosis,
          result: res,
          globalOverrides: state.globalOverrides,
          shotFixesMap: state.shotFixesMap,
          l0Baseline: state.l0BaselineAudit,
          aiRoast: state.aiRoast,
          evalPlatform: state.evalPlatform,
          evalAudience: state.evalAudience,
          analysisIntent: state.analysisIntent
        });
      }
    } catch {
      // Pass 1 流式中间态优雅降级
    }
    const q = audit?.dualAxis?.quadrant || { code: '待评', tone: 'accent' };
    const ax = audit?.dualAxis || { trafficTier: '--', conversionTier: '--' };

    // 出片打卡汇总
    let doneImgCnt = 0;
    let doneVidCnt = 0;
    shots.forEach((_, i) => {
      if (state.shotDoneMap[i]?.img) doneImgCnt++;
      if (state.shotDoneMap[i]?.vid) doneVidCnt++;
    });

    const p2DotHtml =
      pass2Status === 'running'
        ? '<span class="vf-status-dot running" title="正在后台静默编译双轨分镜词..."></span>'
        : pass2Status === 'done'
          ? '<span class="vf-status-dot done" title="逐镜生产台已编译就绪"></span>'
          : pass2Status === 'error'
            ? '<span class="vf-status-dot error" title="后台编译未完成，点击进入重试"></span>'
            : '';

    const navHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <nav class="vf-tabs" role="tablist">
          <button type="button" class="vf-tab-btn ${subTab === 'diagnosis' ? 'active' : ''}" data-ai-subtab="diagnosis">
            ${ico('spark', 14)} 诊断书
          </button>
          <button type="button" class="vf-tab-btn ${subTab === 'shots' ? 'active' : ''}" data-ai-subtab="shots">
            ${ico('film', 14)} 逐镜制片 ${shots.length ? `<span class="tnum">(${shots.length})</span>` : ''} ${p2DotHtml}
          </button>
          <button type="button" class="vf-tab-btn ${subTab === 'dna' ? 'active' : ''}" data-ai-subtab="dna">
            ${ico('palette', 14)} 画风组装
          </button>
        </nav>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <button type="button" class="vf-chip ${q.tone}" id="open-viral-audit-btn" title="查看物理体检灯、流量×转化双轴四象限与 AI 毒舌复诊">
            ${ico('shield', 12)} <strong class="tnum">流${ax.trafficTier}·转${ax.conversionTier}</strong> · ${esc(q.code)}
          </button>
          ${
            subTab === 'shots' && shots.length
              ? `<div class="vf-seg">
                  <button type="button" class="vf-seg-btn ${viewMode === 'focus' ? 'active' : ''}" data-ai-view="focus" style="height:26px;padding:0 9px">单镜精修</button>
                  <button type="button" class="vf-seg-btn ${viewMode === 'board' ? 'active' : ''}" data-ai-view="board" style="height:26px;padding:0 9px">分镜墙</button>
                </div>`
              : ''
          }
          <button type="button" class="vf-btn secondary sm" id="ai-open-theme-swap">${ico('swap', 14)} 换主题</button>
          <button type="button" class="vf-btn secondary sm" id="open-publish-drawer-btn">${ico('send', 14)} 4平台分发</button>
          <button type="button" class="vf-btn director-cta sm" id="open-director-drawer-btn" title="打开 Ask Director 导演侧边追问 (快捷键 A)">
            ${ico('spark', 13)} 问导演 <kbd class="vf-kbd">A</kbd>
          </button>
        </div>
      </div>`;

    // ==================== 视图 0：6 模块深度爆款诊断书 ====================
    if (subTab === 'diagnosis') {
      const diagHtml = window.VF.viewDiagnosis
        ? window.VF.viewDiagnosis.renderDiagnosisTab(diagnosis, {
            mode: 'ai',
            pass2Status,
            frames: state.frames,
            audioFacts: state.audioFacts,
            streaming: state.phase === 'AI_STREAMING',
            activeShotIdx: safeIdx,
            l0Facts: state.l0Facts,
            audit
          })
        : '<div class="vf-card">诊断书模块未加载</div>';
      container.innerHTML = `${navHtml}${diagHtml}`;
      return;
    }

    // Pass 2 尚未产出结果时的温和编译等待卡
    if (!hasResult) {
      container.innerHTML = `
        ${navHtml}
        <div class="vf-card" style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="vf-status-dot ${pass2Status === 'running' ? 'running' : pass2Status === 'error' ? 'error' : ''}"></span>
            <strong style="font-size:15px">${pass2Status === 'running' ? '正在后台静默编译 AI 逐镜双轨提示词...' : 'AI 生产台尚未编译'}</strong>
          </div>
          <p style="font-size:13px;color:var(--text-2)">
            ${pass2Status === 'running' ? '纯文本极速编译中（不重复传图），约 5~8 秒自动呈现全部镜头的即梦/可灵/MJ/Runway 双轨词。' : '点击下方按钮立即基于当前深度诊断书编译全片逐镜提示词。'}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${pass2Status !== 'running' ? `<button type="button" class="vf-btn primary sm" data-trigger-pass2="ai">${ico('spark', 13)} 立即编译逐镜生产台</button>` : ''}
            <button type="button" class="vf-btn secondary sm" data-ai-subtab="diagnosis">返回查看诊断书</button>
          </div>
        </div>`;
      return;
    }

    if (subTab === 'dna') {
      const bm = aiResult.blueprintMatrix || {};
      const ed = aiResult.aiEditingGuide || {};
      container.innerHTML = `
        ${navHtml}
        <div class="vf-card" style="display:flex;flex-direction:column;gap:14px">
          <div class="vf-shot-head">
            <div>
              <h3>全片视觉基因与母图定妆</h3>
              <p class="vf-shot-sub">保持全片画风与主角一致的核心资产，可一键收藏进个人弹药夹跨片复用</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${dna.stylePrefixZh ? `<button type="button" class="vf-btn secondary sm" data-save-snippet="style">${ico('bookmark', 13)} 收藏画风</button>` : ''}
              ${dna.stylePrefixZh ? `<button type="button" class="vf-btn primary sm" data-copy-text="${esc(dna.stylePrefixZh)}">${ico('copy', 13)} 复制通用画风</button>` : ''}
            </div>
          </div>

          <div class="vf-notes-duo" style="grid-template-columns:repeat(3,1fr);gap:12px">
            <div><label>整体画风定位</label><p>${esc(dna.stylePositioning)}</p></div>
            <div><label>光影与实测色温</label><p>${esc(dna.colorAndLighting)}</p></div>
            <div><label>焦段与材质肌理</label><p>${esc(dna.lensAndTexture)}</p></div>
          </div>

          ${
            dna.characterSheetPrompt
              ? `<div class="vf-stage">
                  <div class="vf-stage-head">
                    <span style="font-size:12px;color:#CBD5E1;display:inline-flex;align-items:center;gap:6px">${ico('lock', 13)} 主角 / 核心场景定妆母图词（先出这张再挂参考图）</span>
                    <button type="button" class="vf-stage-btn primary" data-copy-text="${esc(dna.characterSheetPrompt)}">${ico('copy', 13)} 复制母图词</button>
                  </div>
                  <div class="vf-prompt-body">${esc(dna.characterSheetPrompt)}</div>
                </div>`
              : ''
          }

          <div class="vf-notes-duo">
            <div>
              <label>30% 不可动爆款骨架（照留）</label>
              ${(bm.lockedSkeleton30 || []).map((x) => `<p style="margin-bottom:4px"><strong>${esc(x.label)}</strong> · ${esc(x.keepRule)}</p>`).join('') || '<p>保持前 3 秒强反差与景别递进节奏</p>'}
            </div>
            <div class="sep"></div>
            <div>
              <label>70% 防限流血肉替换（换掉）</label>
              ${(bm.mutatedFlesh70 || []).map((x) => `<p style="margin-bottom:4px"><strong>建议替换为：</strong>${esc(x.rewriteTemplate)}（${esc(x.diffRule)}）</p>`).join('') || '<p>点右上「换主题」3 秒替换全片主体与场景</p>'}
            </div>
          </div>

          <div class="vf-well" style="display:flex;flex-direction:column;gap:8px">
            <div style="font-size:12px;font-weight:700;color:var(--text-1)">AI 剪映成片组装与去崩坏技巧</div>
            <p style="font-size:13px;color:var(--text-2)">${esc(ed.trimAdvice || '进剪映裁掉 AI 成片最后 0.8 秒易变形尾帧，叠加环境拟音质感飙升。')}</p>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--text-3)">
              <span>剪映搜拟音 SFX：</span>
              ${(ed.sfxKeywords || []).map((k) => `<button type="button" class="vf-chip" data-copy-text="${esc(k)}">${esc(k)}</button>`).join('')}
              <span style="margin-left:6px">搜 BGM：</span>
              ${(ed.bgmKeywords || []).map((k) => `<button type="button" class="vf-chip accent" data-copy-text="${esc(k)}">${esc(k)}</button>`).join('')}
            </div>
          </div>

          ${
            (aiResult.pitfalls || []).length
              ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">
                  ${aiResult.pitfalls
                    .slice(0, 3)
                    .map((p) => `<div class="vf-well"><strong style="font-size:12.5px;display:block;margin-bottom:3px">${esc(p.head)}</strong><p style="font-size:12.5px;color:var(--text-2)">${esc(p.body)}</p></div>`)
                    .join('')}
                </div>`
              : ''
          }
        </div>`;
      return;
    }

    // ==================== 视图 1A：分镜墙总览 Storyboard Grid（一眼纵览全片与打卡进度） ====================
    if (viewMode === 'board') {
      const progressPct = shots.length ? Math.round(((doneImgCnt + doneVidCnt) / (shots.length * 2)) * 100) : 0;
      container.innerHTML = `
        ${navHtml}
        <div class="vf-card compact" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:10px">
            <strong style="font-size:13.5px">全片出片制片进度</strong>
            <span class="vf-chip accent tnum">首帧 ${doneImgCnt}/${shots.length}</span>
            <span class="vf-chip cta tnum">成片 ${doneVidCnt}/${shots.length}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;min-width:180px;flex:0 1 260px">
            <div style="flex:1;height:6px;border-radius:999px;background:var(--bg-well);overflow:hidden">
              <div style="height:100%;width:${progressPct}%;background:var(--accent);transition:width 0.2s var(--ease-out)"></div>
            </div>
            <span class="tnum" style="font-size:12px;font-weight:700;color:var(--text-2)">${progressPct}%</span>
          </div>
        </div>

        <div class="vf-storyboard-grid">
          ${shots
            .map((s, idx) => {
              const refIdx = Math.max(0, Math.min((Number(s.sourceFrameIndex) || idx + 1) - 1, Math.max(0, state.frames.length - 1)));
              const frame = state.frames[refIdx];
              const compiled = compileShotPrompt(s, dna, {
                platform: state.targetPlatform,
                track: state.shotTrackMap[idx] || 'image',
                activeFixes: state.shotFixesMap[idx] || new Set()
              });
              const done = state.shotDoneMap[idx] || {};
              const stMeta = STRATEGY_META[s.genStrategy] || STRATEGY_META.i2v_first;
              return `
                <div class="vf-card compact vf-sb-card ${idx === safeIdx ? 'is-active' : ''}">
                  <div class="vf-sb-thumb" data-open-focus-shot="${idx}" title="点击进入单镜导演精修">
                    ${frame ? `<img src="${frame.dataUrl}" alt="${esc(s.shotNo)}" />` : ''}
                    <span class="vf-monitor-badge tnum">${esc(s.shotNo)} · ${esc(s.duration)}</span>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                    <span class="vf-chip accent" style="font-size:11px">${esc(s.role)}</span>
                    <span style="font-size:11px;color:var(--text-3)">${esc(stMeta.label)}</span>
                  </div>
                  <p class="vf-sb-preview">${esc(compiled.text)}</p>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px solid var(--line-1)">
                    <div style="display:flex;gap:4px">
                      <button type="button" class="vf-chip ${done.img ? 'cta' : ''}" data-toggle-done="${idx}:img" style="font-size:11px;padding:2px 8px">${done.img ? ico('check', 11) : ''} 首帧</button>
                      <button type="button" class="vf-chip ${done.vid ? 'cta' : ''}" data-toggle-done="${idx}:vid" style="font-size:11px;padding:2px 8px">${done.vid ? ico('check', 11) : ''} 成片</button>
                    </div>
                    <div style="display:flex;gap:4px">
                      <button type="button" class="vf-btn ghost sm" style="height:26px;padding:0 8px" data-copy-text="${esc(compiled.text)}">复制词</button>
                      <button type="button" class="vf-btn secondary sm" style="height:26px;padding:0 8px" data-open-focus-shot="${idx}">精修</button>
                    </div>
                  </div>
                </div>`;
            })
            .join('')}
        </div>`;
      return;
    }

    // ==================== 视图 1B：单镜导演精修 Focus Studio ====================
    if (!shot) {
      container.innerHTML = `${navHtml}<div class="vf-card">暂无分镜数据</div>`;
      return;
    }

    const platform = state.targetPlatform || 'jimeng';
    const defaultLang = platform === 'mj' || platform === 'runway_sora' ? 'en' : 'zh';
    const track = state.shotTrackMap[safeIdx] || 'image';
    const lang = state.shotLangMap[safeIdx] || defaultLang;
    const activeFixes = state.shotFixesMap[safeIdx] || new Set();
    const showEndFrame = Boolean(state.shotShowEndFrame[safeIdx] && shot.endFramePromptZh);
    const compiled = compileShotPrompt(shot, dna, {
      platform,
      track,
      lang,
      lockConsistency: state.lockConsistency,
      activeFixes,
      globalOverrides: state.globalOverrides,
      showEndFrame
    });

    const strat = STRATEGY_META[shot.genStrategy] || STRATEGY_META.i2v_first;
    const isEditing = state.editingShotIdx === safeIdx;
    const isRefining = state.refiningShotIdx === safeIdx;
    const hasOverrides = Object.values(state.globalOverrides || {}).some((v) => String(v || '').trim());
    const done = state.shotDoneMap[safeIdx] || {};
    const guides = window.VF.prompts.PLATFORM_GUIDES;
    const curGuide = guides[platform] || guides.jimeng;
    const applicableDoctors = PROMPT_DOCTORS.filter((d) => d.tracks.includes(compiled.track));

    container.innerHTML = `
      ${navHtml}
      ${renderDualTrackHtml({ l0Facts: state.l0Facts, retentionCurve: aiResult.retentionCurve, items: shots, activeIdx: safeIdx, mode: 'ai' })}

      <article class="vf-card" style="display:flex;flex-direction:column;gap:14px">
        <div class="vf-shot-head">
          <div>
            <div class="vf-shot-title">
              <h3>${esc(shot.shotNo)}</h3>
              <span class="vf-chip accent">${esc(shot.role)}</span>
              <button type="button" class="vf-chip" data-cycle-strategy="${safeIdx}" title="${esc(strat.tip)}（点击切换策略）">${esc(strat.label)}</button>
              ${hasOverrides ? `<span class="vf-chip cta">已套新主题</span>` : ''}
            </div>
            <div class="vf-shot-sub tnum">
              <span>${esc(shot.duration)}</span>
              <span>·</span>
              <span>${esc(compiled.uiParams)}</span>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <select id="ai-platform-select" class="vf-select" style="width:auto;height:32px;padding:0 10px;font-size:12.5px;font-weight:600" title="切换目标 AI 平台，静默编译方言与参数">
              <option value="jimeng" ${platform === 'jimeng' ? 'selected' : ''}>即梦 AI</option>
              <option value="kling" ${platform === 'kling' ? 'selected' : ''}>可灵 AI</option>
              <option value="mj" ${platform === 'mj' ? 'selected' : ''}>Midjourney</option>
              <option value="runway_sora" ${platform === 'runway_sora' ? 'selected' : ''}>Runway / Sora</option>
            </select>
            <button type="button" class="vf-chip ${state.lockConsistency ? 'active' : ''}" id="ai-toggle-lock-btn" title="静图/一步成片自动注入主角与全片画风（运镜轨防重绘自动屏蔽）">
              ${ico(state.lockConsistency ? 'lock' : 'unlock', 13)} 锁同款画风
            </button>
          </div>
        </div>

        <div class="vf-notes-duo">
          <div>
            <label>画面主体与动作</label>
            <p>${esc(shot.subjectAction)}</p>
          </div>
          <div class="sep"></div>
          <div>
            <label>构图景别与光影归因</label>
            <p>${esc(shot.cameraAndLighting)}</p>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <div class="vf-seg">
              <button type="button" class="vf-seg-btn ${compiled.track === 'image' ? 'active' : ''}" data-shot-track="image">先画静图</button>
              <button type="button" class="vf-seg-btn ${compiled.track === 'motion' ? 'active' : ''}" data-shot-track="motion">让图动起来</button>
              ${platform !== 'mj' ? `<button type="button" class="vf-seg-btn ${compiled.track === 'full' ? 'active' : ''}" data-shot-track="full">一步成片</button>` : ''}
            </div>
            <div class="vf-seg">
              <button type="button" class="vf-seg-btn ${compiled.lang === 'zh' ? 'active' : ''}" data-shot-lang="zh">中</button>
              <button type="button" class="vf-seg-btn ${compiled.lang === 'en' ? 'active' : ''}" data-shot-lang="en">EN</button>
            </div>
            ${
              shot.genStrategy === 'i2v_flf' && compiled.track === 'image' && shot.endFramePromptZh
                ? `<div class="vf-seg">
                    <button type="button" class="vf-seg-btn ${!showEndFrame ? 'active' : ''}" data-endframe="0">首帧图</button>
                    <button type="button" class="vf-seg-btn ${showEndFrame ? 'active' : ''}" data-endframe="1">尾帧图</button>
                  </div>`
                : ''
            }
          </div>

          <div style="display:flex;align-items:center;gap:5px">
            <button type="button" class="vf-chip ${done.img ? 'cta' : ''}" data-toggle-done="${safeIdx}:img" title="标记本镜首帧已抽到满意图">${done.img ? ico('check', 11) : ''} 首帧已出</button>
            <button type="button" class="vf-chip ${done.vid ? 'cta' : ''}" data-toggle-done="${safeIdx}:vid" title="标记本镜动态视频已出片">${done.vid ? ico('check', 11) : ''} 成片已出</button>
            <button type="button" class="vf-btn ghost sm" id="prev-shot-btn" title="上一镜 (K)">${ico('chevronLeft', 14)}</button>
            <button type="button" class="vf-btn ghost sm" id="next-shot-btn" title="下一镜 (J)">${ico('chevronRight', 14)}</button>
          </div>
        </div>

        <!-- 局部深午夜聚光灯舞台（带 Glass Box 增改词高亮） -->
        <div class="vf-stage">
          <div class="vf-stage-head">
            <span style="font-size:12px;color:#CBD5E1;font-weight:600">${esc(compiled.trackHint)}</span>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${
                compiled.addedPhrases.length
                  ? `<button type="button" class="vf-stage-btn" id="ai-toggle-diff-btn">${state.showPromptDiff ? '隐藏改词高亮' : '高亮增改词'}</button>`
                  : ''
              }
              <button type="button" class="vf-stage-btn" id="ai-toggle-guide-btn">填框小抄</button>
              <button type="button" class="vf-stage-btn" data-refine-shot="${safeIdx}">${ico('refresh', 13)} 重拆</button>
              ${
                isEditing
                  ? `<button type="button" class="vf-stage-btn primary" data-save-shot-edit="${safeIdx}">${ico('check', 13)} 保存</button>
                     <button type="button" class="vf-stage-btn" data-cancel-shot-edit>取消</button>`
                  : `<button type="button" class="vf-stage-btn" data-edit-shot="${safeIdx}">${ico('edit', 13)} 手改</button>
                     <button type="button" class="vf-stage-btn primary" id="copy-compiled-prompt-btn">${ico('copy', 13)} 复制画面词</button>`
              }
            </div>
          </div>

          ${
            isEditing
              ? `<textarea id="ai-shot-edit-input" class="vf-textarea" style="border:none;border-radius:0;background:rgba(255,255,255,0.04);color:#FFF;min-height:112px;padding:14px 18px">${esc(compiled.text)}</textarea>`
              : `<div class="vf-prompt-body" id="ai-compiled-prompt-text" data-raw-prompt="${esc(compiled.text)}">${highlightDiffHtml(compiled.text, compiled.addedPhrases, state.showPromptDiff)}</div>`
          }

          <div class="vf-stage-foot">
            <span>承接：${esc(shot.continuityBridge?.toNext || shot.continuityBridge?.fromPrev || '保持光向连贯')}</span>
            <button type="button" class="vf-stage-btn ${state.doctorOpen || activeFixes.size ? 'primary' : ''}" id="ai-toggle-doctor-btn">
              ${ico('doctor', 13)} 出片翻车？急救${activeFixes.size ? ` (${activeFixes.size})` : ''}
            </button>
          </div>
        </div>

        ${
          state.doctorOpen
            ? `<div class="vf-doctor-panel">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                  <span style="font-size:12px;font-weight:700;color:var(--text-1)">抽卡翻车急救箱（勾选遇到的真实问题，自动剥冲突词并高亮注入物理锚词）</span>
                  ${activeFixes.size ? `<button type="button" class="vf-btn ghost sm" id="ai-clear-doctors">清空修复</button>` : ''}
                </div>
                <div class="vf-doctor-chips">
                  ${applicableDoctors
                    .map(
                      (d) => `
                    <button type="button" class="vf-chip ${activeFixes.has(d.id) ? 'active' : ''}" data-doctor-id="${d.id}">
                      ${activeFixes.has(d.id) ? ico('check', 12) : ico('plus', 12)} ${esc(d.label)}
                    </button>`
                    )
                    .join('')}
                </div>
                ${compiled.doctorTips.length ? `<p style="font-size:12px;color:var(--accent)">实操提示：${esc(compiled.doctorTips.join('；'))}</p>` : ''}
              </div>`
            : ''
        }

        ${
          isRefining
            ? `<div class="vf-well" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <input type="text" id="ai-refine-instruction" class="vf-input" style="flex:1;min-width:220px" placeholder="告诉 AI 这一镜想怎么改（如：改成微距特写、光线更暖、人物换汉服）" />
                <button type="button" class="vf-btn primary sm" id="ai-run-single-refine">${ico('spark', 13)} 仅重拆此镜</button>
                <button type="button" class="vf-btn ghost sm" id="ai-cancel-single-refine">取消</button>
              </div>`
            : ''
        }

        ${
          compiled.showNegativeBox && compiled.negativeText
            ? `<div class="vf-neg-bar">
                <span style="font-weight:700;color:var(--text-3)">可灵负向框</span>
                <code>${esc(compiled.negativeText)}</code>
                <button type="button" class="vf-btn secondary sm" data-copy-text="${esc(compiled.negativeText)}">${ico('copy', 12)} 复制</button>
              </div>`
            : ''
        }

        ${
          state.showPlatformGuide
            ? `<div class="vf-well" style="display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:12.5px">${esc(curGuide.name)} · 填框小抄</strong>
                  <div style="display:flex;gap:6px">
                    <a class="vf-btn secondary sm" href="${curGuide.url}" target="_blank" rel="noopener" style="text-decoration:none">${ico('external', 12)} ${esc(curGuide.btnLabel)}</a>
                    <button type="button" class="vf-btn ghost sm" id="ai-close-guide-btn">收起</button>
                  </div>
                </div>
                <ol style="margin-left:18px;font-size:12.5px;color:var(--text-2);display:flex;flex-direction:column;gap:4px">
                  ${curGuide.steps.map((st) => `<li>${esc(st)}</li>`).join('')}
                </ol>
              </div>`
            : ''
        }
      </article>`;
  }

  window.VF.viewAI = { render };
})();

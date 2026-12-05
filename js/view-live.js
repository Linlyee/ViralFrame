/**
 * ViralFrame 5.0 · 真人实拍专精执行台
 * - 3 Tab 递进：诊断书 (diagnosis) → 脚本封面 (script) → 拍摄剪辑 (filming) + Pass 2 状态点
 * - 右栏导航集成「问导演」(#open-director-drawer-btn, 快捷键 A) 与五维混合爆款分微标
 * - 严守无 >1px 粗左框规范；保留 3 格套壳器、9:16 爆款封面工坊与离线提词器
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

  const COVER_STYLES = [
    { key: 'impact', label: '爆款撞色' },
    { key: 'xhs', label: '小红书胶囊' },
    { key: 'cinema', label: '杂志黑金' },
    { key: 'gallery', label: '极简画廊' }
  ];

  function renderCoverWidgetHtml(liveResult) {
    const { state } = window.VF.store;
    const ico = window.VF.icon;
    const ct = liveResult.coverAndTitle || {};
    const ab = liveResult.publishKit?.coverAbTest || {};
    const activeCoverText = state.coverPlan === 'B' && ab.planB?.coverText ? ab.planB.coverText : ct.coverText || '';
    const compliance = window.VF.compliance;
    const frameCount = Math.max(1, state.frames.length);

    return `
      <div class="vf-card compact" style="display:flex;flex-direction:column;gap:9px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
          <strong style="font-size:12.5px">9:16 封面工坊</strong>
          <div class="vf-seg">
            <button type="button" class="vf-seg-btn ${state.coverPlan === 'A' ? 'active' : ''}" data-cover-plan="A" style="height:24px;padding:0 8px">A</button>
            <button type="button" class="vf-seg-btn ${state.coverPlan === 'B' ? 'active' : ''}" data-cover-plan="B" style="height:24px;padding:0 8px">B</button>
          </div>
        </div>

        <!-- 4 套高颜值爆款封面排版模板 -->
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px">
          ${COVER_STYLES.map(
            (st) => `
            <button type="button" class="vf-chip ${state.coverStyle === st.key ? 'active' : ''}" data-cover-style="${st.key}" style="justify-content:center;font-size:11px;padding:3px 6px">
              ${esc(st.label)}
            </button>`
          ).join('')}
        </div>

        <div class="vf-phone-frame" title="按住鼠标或手指拖动画面，1:1 微调构图位置">
          <canvas id="vf-live-cover-canvas" width="220" height="391" style="cursor:grab;touch-action:none"></canvas>
          <span class="vf-phone-drag-hint">按住拖动构图</span>
        </div>

        <input type="text" id="vf-cover-text-input" class="vf-input" style="padding:6px 9px;font-size:12.5px" value="${esc(activeCoverText)}" placeholder="封面主大字（6~10字）" />

        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:var(--text-3)">
          <span style="white-space:nowrap;flex-shrink:0">字号</span>
          <input type="range" id="vf-cover-fs-range" min="0.78" max="1.24" step="0.04" value="${state.coverFontScale}" style="flex:1;min-width:0;accent-color:var(--accent)" />
          <button type="button" class="vf-btn ghost sm" id="vf-cover-next-frame" style="height:22px;padding:0 6px;font-size:11px;flex-shrink:0" title="切换原片不同帧做封面底图">换帧 ${state.coverFrameIdx + 1}/${frameCount}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap">
          <button type="button" class="vf-chip ${state.coverShowSafeZone ? 'danger' : ''}" id="vf-toggle-safezone-btn" style="font-size:11px;padding:3px 7px">
            ${state.coverShowSafeZone ? '禁区线开' : '禁区线关'}
          </button>
          <button type="button" class="vf-chip" id="vf-toggle-fitmode-btn" style="font-size:11px;padding:3px 7px">
            ${state.coverFitMode === 'blur-pad' ? '模糊留全' : '满屏裁切'}
          </button>
          <button type="button" class="vf-chip" id="vf-cover-upload-btn" style="font-size:11px;padding:3px 7px">传自拍图</button>
          <input type="file" id="vf-cover-upload-input" accept="image/*" class="hidden" />
        </div>

        <button type="button" class="vf-btn primary sm" id="vf-export-cover-png-btn" style="width:100%">
          ${ico('download', 13)} 导出 1080×1920 封面 PNG
        </button>

        <div style="display:flex;flex-direction:column;gap:5px;padding-top:4px;border-top:1px solid var(--line-1)">
          <span style="font-size:11px;font-weight:700;color:var(--text-3)">高点击发布标题（红波浪可点改）</span>
          ${(ct.titleFormulas || [])
            .slice(0, 3)
            .map(
              (t, i) => `
            <div class="vf-title-copy-btn">
              <span>${compliance.highlightHtml(t, `data-risk-scope="title" data-risk-idx="${i}"`)}</span>
              <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(t)}">复制</button>
            </div>`
            )
            .join('')}
        </div>
      </div>`;
  }

  function render(container, liveResult) {
    if (!container) return;
    const { state, LIVE_COLOR_PRESETS, estimateSpeechTiming, estimateFullScriptTiming, renderDualTrackHtml } = window.VF.store;
    const compliance = window.VF.compliance;
    const ico = window.VF.icon;
    const hasResult = Boolean(liveResult && typeof liveResult === 'object');
    const diagnosis = state.deepDiagnosis || liveResult?.deepDiagnosis || null;
    if (!hasResult && !diagnosis && state.phase !== 'AI_STREAMING') return;

    if (liveResult?.isRawMarkdown) {
      container.innerHTML = `
        <div class="vf-card">
          <div class="vf-shot-head" style="margin-bottom:10px">
            <h3>文档阅读模式</h3>
            <button type="button" class="vf-btn secondary sm" data-copy-raw-md>${ico('copy', 13)} 复制全文</button>
          </div>
          <div class="vf-well" style="white-space:pre-wrap;font-size:13.5px;line-height:1.72">${esc(liveResult.rawMarkdown || '')}</div>
        </div>`;
      return;
    }

    const res = liveResult || {};
    const sg = res.scriptGuide || {};
    const lines = sg.lines || [];
    const fg = res.filmingGuide || {};
    const ed = res.editingGuide || {};
    const eg = res.enrichmentGuide || {};
    const subTab = state.liveSubTab || (diagnosis ? 'diagnosis' : 'script');
    const pass2Status = state.pass2Status || (lines.length ? 'done' : 'idle');

    const timing = estimateFullScriptTiming(lines);
    const fullCurrentText = lines.map((l) => l.spokenText || '').join(' ');
    const fullOriginalText = lines.map((l) => l.originalSpokenText || l.spokenText || '').join(' ');
    const origReport = compliance.evaluateOriginality(fullOriginalText, fullCurrentText);

    let audit = null;
    try {
      if (window.VF.viralScore && (hasResult || state.l0Facts || diagnosis)) {
        audit = window.VF.viralScore.computeViralAudit({
          mode: 'live',
          l0Facts: state.l0Facts,
          audioFacts: state.audioFacts,
          diagnosis,
          result: res,
          liveShell: state.liveShell,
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
    const auditHitCount = audit?.hitCount || 0;

    const p2DotHtml =
      pass2Status === 'running'
        ? '<span class="vf-status-dot running" title="正在后台静默编译口播脚本与拍摄单..."></span>'
        : pass2Status === 'done'
          ? '<span class="vf-status-dot done" title="脚本与拍摄单已编译就绪"></span>'
          : pass2Status === 'error'
            ? '<span class="vf-status-dot error" title="后台编译未完成，点击进入重试"></span>'
            : '';

    const navHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <nav class="vf-tabs" role="tablist">
          <button type="button" class="vf-tab-btn ${subTab === 'diagnosis' ? 'active' : ''}" data-live-subtab="diagnosis">
            ${ico('spark', 14)} 诊断书
          </button>
          <button type="button" class="vf-tab-btn ${subTab === 'script' ? 'active' : ''}" data-live-subtab="script">
            ${ico('edit', 14)} 脚本封面 ${p2DotHtml}
          </button>
          <button type="button" class="vf-tab-btn ${subTab === 'filming' ? 'active' : ''}" data-live-subtab="filming">
            ${ico('camera', 14)} 拍摄剪辑 ${(fg.shots || []).length ? `<span class="tnum">(${(fg.shots || []).length})</span>` : ''}
          </button>
        </nav>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <button type="button" class="vf-chip ${q.tone}" id="open-viral-audit-btn" title="查看物理体检灯、流量×转化双轴四象限与 AI 毒舌复诊">
            ${ico('shield', 12)} <strong class="tnum">流${ax.trafficTier}·转${ax.conversionTier}</strong> · ${esc(q.code)}
          </button>
          <button type="button" class="vf-btn secondary sm vf-open-cover-drawer-btn" id="live-open-cover-drawer">
            ${ico('image', 14)} 9:16 封面
          </button>
          <button type="button" class="vf-btn secondary sm" id="open-publish-drawer-btn">
            ${ico('send', 14)} 4平台分发
          </button>
          <button type="button" class="vf-btn secondary sm" id="open-export-modal-btn">
            ${ico('smartphone', 14)} 手机带走
          </button>
          <button type="button" class="vf-btn director-cta sm" id="open-director-drawer-btn" title="打开 Ask Director 导演侧边追问 (快捷键 A)">
            ${ico('spark', 13)} 问导演 <kbd class="vf-kbd">A</kbd>
          </button>
        </div>
      </div>`;

    // ==================== 视图 0：6 模块深度爆款诊断书 ====================
    if (subTab === 'diagnosis') {
      const diagHtml = window.VF.viewDiagnosis
        ? window.VF.viewDiagnosis.renderDiagnosisTab(diagnosis, {
            mode: 'live',
            pass2Status,
            frames: state.frames,
            audioFacts: state.audioFacts,
            streaming: state.phase === 'AI_STREAMING',
            activeShotIdx: state.activeShotIdx,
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
            <strong style="font-size:15px">${pass2Status === 'running' ? '正在后台静默编译真人口播脚本与拍摄单...' : '真人生产台尚未编译'}</strong>
          </div>
          <p style="font-size:13px;color:var(--text-2)">
            ${pass2Status === 'running' ? '纯文本极速编译中（不重复传图），约 5~8 秒即可套壳改稿、预览 9:16 封面与打开提词器。' : '点击下方按钮立即基于当前深度诊断书编译完整口播与拍摄清单。'}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${pass2Status !== 'running' ? `<button type="button" class="vf-btn primary sm" data-trigger-pass2="live">${ico('spark', 13)} 立即编译脚本与拍摄单</button>` : ''}
            <button type="button" class="vf-btn secondary sm" data-live-subtab="diagnosis">返回查看诊断书</button>
          </div>
        </div>`;
      return;
    }

    if (subTab === 'filming') {
      const presetKey = state.liveColorPreset || ed.colorPresetKey || 'window';
      const curPreset = LIVE_COLOR_PRESETS[presetKey] || LIVE_COLOR_PRESETS.window;
      const safeIdx = Math.max(0, Math.min(state.activeShotIdx, Math.max(0, (fg.shots || []).length - 1)));

      container.innerHTML = `
        ${navHtml}
        ${renderDualTrackHtml({ l0Facts: state.l0Facts, retentionCurve: liveResult.retentionCurve, items: fg.shots || [], activeIdx: safeIdx, mode: 'live' })}

        <div class="vf-card" style="display:flex;flex-direction:column;gap:14px">
          <div class="vf-shot-head">
            <div>
              <h3>灯光、手机机位与逐镜照拍清单</h3>
              <p class="vf-shot-sub">某一镜实拍困难时，点行尾「此镜转 AI 补拍词」无缝生成 3 秒空镜 B-roll</p>
            </div>
            <button type="button" class="vf-btn primary sm" id="live-export-sheet-btn">${ico('download', 13)} 生成手机拍摄长图 PNG</button>
          </div>

          <div class="vf-notes-duo">
            <div><label>屋里灯光与背景怎么摆</label><p>${esc(fg.setupAndLighting)}</p></div>
            <div class="sep"></div>
            <div><label>手机机位怎么架</label><p>${esc(fg.cameraPlacement)}</p></div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px">
            ${(fg.shots || [])
              .map(
                (s, i) => `
              <div class="vf-well" style="display:flex;flex-direction:column;gap:6px;border:${i === safeIdx ? '1px solid var(--accent-line)' : '1px solid transparent'}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <div style="display:flex;align-items:center;gap:6px">
                    <button type="button" class="vf-chip ${i === safeIdx ? 'active' : ''}" data-pick-shot="${i}">${esc(s.shotNo)} · <span class="tnum">${esc(s.duration)}</span></button>
                    <span style="font-size:12.5px;font-weight:700">${esc(s.visual)}</span>
                  </div>
                  <button type="button" class="vf-btn ghost sm" data-shot-to-ai="${i}">${ico('spark', 13)} 此镜转 AI 补拍词</button>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12.5px;color:var(--text-2)">
                  <div><strong style="color:var(--text-3)">怎么拍：</strong>${esc(s.technique)}</div>
                  <div><strong style="color:var(--text-3)">对应台词：</strong>${esc(s.captionOrVoice)}</div>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <div class="vf-divider"></div>

          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <strong style="font-size:14px">剪映手机版真预设速查（零 HEX 色号，直接照名点）</strong>
              <div class="vf-seg">
                ${Object.entries(LIVE_COLOR_PRESETS)
                  .map(([k, v]) => `<button type="button" class="vf-seg-btn ${presetKey === k ? 'active' : ''}" data-live-color-preset="${k}">${esc(v.label)}</button>`)
                  .join('')}
              </div>
            </div>
            <div class="vf-notes-duo" style="grid-template-columns:repeat(3,1fr);gap:12px">
              <div><label>主字幕字体与位置</label><p>${esc(ed.mainSubtitle?.font)}；${esc(ed.mainSubtitle?.sizeAndPos)}</p></div>
              <div><label>字幕样式与重点花字</label><p>${esc(ed.mainSubtitle?.colorStyle)}；${esc(ed.highlightStyle)}</p></div>
              <div><label>${esc(curPreset.label)}防翻车调色口诀</label><p>${esc(curPreset.recipe)}</p></div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--text-3)">
              <span>剪映搜 BGM 关键词：</span>
              ${(ed.bgmKeywords || []).map((kw) => `<button type="button" class="vf-chip accent" data-copy-text="${esc(kw)}">${esc(kw)}</button>`).join('')}
              <span style="margin-left:auto">${esc(ed.audioAndBgm)}</span>
            </div>
          </div>

          <div class="vf-notes-duo">
            <div>
              <label>防枯燥画面加分项</label>
              ${(eg.ideas || []).slice(0, 3).map((id) => `<p style="margin-bottom:4px"><strong>${esc(id.type)}：</strong>${esc(id.detail)}</p>`).join('') || `<p>${esc(eg.summary)}</p>`}
            </div>
            <div class="sep"></div>
            <div>
              <label>开拍前 30 秒真实自查（打勾自动保存）</label>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
                ${(fg.checklist || [])
                  .map(
                    (c, idx) => `
                  <label style="display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--text-1);cursor:pointer;font-weight:500">
                    <input type="checkbox" data-check-idx="${idx}" ${state.checklistState[idx] ? 'checked' : ''} />
                    <span style="${state.checklistState[idx] ? 'text-decoration:line-through;color:var(--text-3)' : ''}">${esc(c)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>`;
      return;
    }

    const sh = state.liveShell || {};
    const bm = liveResult.blueprintMatrix || {};

    container.innerHTML = `
      ${navHtml}
      <div class="vf-live-split with-cover">
        <div style="display:flex;flex-direction:column;gap:12px;min-width:0">
          <!-- 顶部 3 格行业套壳器 -->
          <div class="vf-card compact" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div style="display:flex;align-items:center;gap:8px">
                <span class="vf-ico-badge">${ico('swap', 14)}</span>
                <strong style="font-size:13.5px">3 格套壳换成你的行业（留 30% 爆款骨架，实时替换 70% 原创血肉）</strong>
              </div>
              <button type="button" class="vf-btn secondary sm" id="live-ai-polish-btn">${ico('spark', 13)} AI 顺口润色</button>
            </div>
            <div class="vf-shell-grid">
              <div class="vf-field-group">
                <label>1. 我是做什么的 / 卖什么</label>
                <input type="text" class="vf-input" id="shell-role-input" value="${esc(sh.role)}" placeholder="如：社区烘焙 / 宝妈收纳" />
              </div>
              <div class="vf-field-group">
                <label>2. 观众最扎心的痛点</label>
                <input type="text" class="vf-input" id="shell-pain-input" value="${esc(sh.pain)}" placeholder="如：烤出来干硬塌陷" />
              </div>
              <div class="vf-field-group">
                <label>3. 我手头有的真道具 / 案例</label>
                <input type="text" class="vf-input" id="shell-prop-input" value="${esc(sh.prop)}" placeholder="如：面粉筛和刚出炉吐司" />
              </div>
            </div>
          </div>

          <div class="vf-card" style="display:flex;flex-direction:column;gap:12px">
            <div class="vf-meter-bar">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="tnum">预计口播 <strong>${timing.totalSec} 秒</strong>（${timing.totalChars} 字）</span>
                <span class="vf-chip ${timing.statusTone}">${esc(timing.statusText)}</span>
                <span class="vf-chip ${origReport.risk === 'warn' ? 'warn' : 'cta'}" id="live-orig-chip" title="2-gram Jaccard 实时原创血肉检测">${esc(origReport.label)}</span>
                ${
                  auditHitCount > 0
                    ? `<span class="vf-chip danger" title="点击带红波浪线的限流词原地换安全替身">${ico('alert', 12)} ${auditHitCount} 处限流词可点改</span>`
                    : `<span class="vf-chip cta">${ico('shield', 12)} 限流词清零</span>`
                }
              </div>
              <div style="display:flex;align-items:center;gap:6px">
                <button type="button" class="vf-btn ghost sm" id="live-copy-script-btn">${ico('copy', 13)} 复制全稿</button>
                <button type="button" class="vf-btn primary sm" id="open-teleprompter-btn">${ico('teleprompter', 14)} 打开提词器开拍</button>
              </div>
            </div>

            <div id="live-orig-warn-banner" class="vf-inline-banner ${origReport.risk === 'warn' ? '' : 'hidden'}" style="padding:7px 12px;font-size:12px">
              <span>提示：当前口播与原片重叠偏高，填入上方「3 格套壳」即可将原创度拉升至安全区，爆款雷达分同步上涨。</span>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px">
              ${lines
                .map((l, idx) => {
                  const segT = estimateSpeechTiming(l.spokenText);
                  const role = l.roleTag || (idx === 0 ? 'hook' : idx === lines.length - 1 ? 'cta' : 'body');
                  const isEd = state.editingLineIdx === idx;
                  return `
                    <div class="vf-script-row" data-script-row-idx="${idx}">
                      <div class="vf-script-meta">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <span class="vf-sem-dot ${role}"></span>
                          <span class="vf-chip ${role}">${esc(l.section)}</span>
                          <span class="tnum">约 ${segT.sec}s · ${segT.chars}字</span>
                          <span>动作：${esc(l.actionCue)}</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:4px">
                          ${l.userEdited ? `<button type="button" class="vf-btn ghost sm" style="height:24px;font-size:11px" data-reset-line="${idx}">恢复联动</button>` : ''}
                          ${
                            isEd
                              ? `<button type="button" class="vf-btn primary sm" style="height:24px" data-save-line="${idx}">保存</button>
                                 <button type="button" class="vf-btn ghost sm" style="height:24px" data-cancel-line>取消</button>`
                              : `<button type="button" class="vf-btn ghost sm" style="height:24px" data-edit-line="${idx}">${ico('edit', 12)} 改台词</button>`
                          }
                        </div>
                      </div>
                      ${
                        isEd
                          ? `<textarea class="vf-textarea" id="live-line-edit-${idx}" style="min-height:70px">${esc(l.spokenText)}</textarea>`
                          : `<div class="vf-script-text">${compliance.highlightHtml(l.spokenText, `data-risk-scope="line" data-risk-idx="${idx}"`)}</div>`
                      }
                    </div>`;
                })
                .join('')}
            </div>

            ${
              (bm.lockedSkeleton30 || []).length
                ? `<div class="vf-well" style="font-size:12px;color:var(--text-2);display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <strong style="color:var(--text-1)">${ico('lock', 12)} 30% 必留爆款骨架：</strong>
                    ${bm.lockedSkeleton30.map((s) => `<span>${esc(s.label)}</span>`).join(' · ')}
                  </div>`
                : ''
            }
          </div>
        </div>

        <aside class="vf-cover-inline-col">
          ${renderCoverWidgetHtml(liveResult)}
        </aside>
      </div>`;
  }

  window.VF.viewLive = {
    render,
    renderCoverWidgetHtml
  };
})();

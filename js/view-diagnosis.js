/**
 * ViralFrame 5.0 · 温润杂志级深度诊断书 + Ask Director 导演追问抽屉 + 多爆款横向对比矩阵
 * 挂载：window.VF.viewDiagnosis = { renderDiagnosisTab, renderAskDirectorDrawer, renderCompareMatrixModal }
 * 零构建纯静态，严禁 ES Module，100% 兼容 file://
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

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  const GENRE_LABELS = {
    auto: '智能识别',
    koubo: '口播干货',
    ecommerce: '带货测评',
    ai_film: 'AI 视觉短片',
    story: '剧情反转'
  };

  const QUICK_ACTIONS = [
    { key: 'roast', label: '毒舌挑刺改稿' },
    { key: 'hooks3', label: '前3秒3钩子改写' },
    { key: 'jianying', label: '剪映卡点教学' },
    { key: 'comments', label: '神评杠精攻防' },
    { key: 'sequel', label: '同骨架续集' }
  ];

  const PATCH_TYPE_LABELS = {
    script_line: '口播台词回写',
    shot_prompt: '分镜提示词回写',
    cover_text: '封面大字回写'
  };

  function normText(item) {
    if (item == null) return '';
    if (typeof item === 'string') return item.trim();
    if (typeof item === 'object') {
      const head = item.label || item.title || item.head || item.type || item.factor || item.name || item.angle || '';
      const body = item.detail || item.body || item.reason || item.keepRule || item.rewriteTemplate || item.desc || item.text || item.hook || '';
      if (head && body) return `${head}：${body}`;
      return String(head || body || '').trim();
    }
    return String(item).trim();
  }

  function normPair(item) {
    if (item && typeof item === 'object') {
      return {
        head: String(item.type || item.label || item.title || item.head || item.angle || item.name || '').trim(),
        body: String(item.detail || item.body || item.reason || item.keepRule || item.rewriteTemplate || item.desc || item.text || item.hook || '').trim()
      };
    }
    const raw = String(item || '').trim();
    const bm = raw.match(/^【([^】]{1,18})】\s*(.+)$/);
    if (bm) return { head: bm[1].trim(), body: bm[2].trim() };
    const m = raw.match(/^([^：:]{2,14})[：:](.+)$/);
    if (m) return { head: m[1].trim(), body: m[2].trim() };
    return { head: '', body: raw };
  }

  function trapTone(type) {
    const t = String(type || '');
    if (t.includes('藏') || t.includes('收藏')) return 'cta';
    if (t.includes('评') || t.includes('杠')) return 'hook';
    if (t.includes('转') || t.includes('分享')) return 'body';
    return 'accent';
  }

  // ==================== 1. 六模块反套话爆款诊断书 ====================
  function renderDiagnosisTab(diagnosis, opts) {
    const cfg = opts || {};
    const mode = cfg.mode === 'live' ? 'live' : 'ai';
    const pass2Status = cfg.pass2Status || 'idle';
    const frames = Array.isArray(cfg.frames) ? cfg.frames : [];
    const audioFacts = cfg.audioFacts || null;
    const streaming = Boolean(cfg.streaming);
    const activeShotIdx = typeof cfg.activeShotIdx === 'number' ? cfg.activeShotIdx : -1;
    const audit = cfg.audit || null;
    const ico = window.VF.icon || (() => '');
    const targetTab = mode === 'live' ? 'script' : 'shots';
    const prodLabel = mode === 'live' ? '脚本与封面' : '逐镜制片板';

    // 空态 / 流式冷启动降级
    if (!diagnosis || typeof diagnosis !== 'object') {
      return `
        <div class="vf-diag-wrap">
          <div class="vf-card vf-diag-hero">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="vf-status-dot ${streaming ? 'running' : ''}"></span>
              <strong style="font-size:15px">${streaming ? '正在进行 Pass 1 深度拉片诊断...' : '深度爆款诊断书尚未生成'}</strong>
            </div>
            <p class="vf-diag-engine">
              ${
                streaming
                  ? '正在逐秒提取原片画面证词、声学节奏与反事实拷问，生成完毕后后台将静默编译生产台提示词与脚本。'
                  : '完成 AI 深度拆解或加载任意示范案例，即可在此查看 6 模块反套话诊断书（红利剥离 / 前 3 秒三轨 / 逐秒反事实拷问）。'
              }
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="vf-btn secondary sm" data-enter-production="${targetTab}">先看${prodLabel} →</button>
              <button type="button" class="vf-btn director-cta sm" id="diag-empty-ask-director" data-open-director-quick="roast">${ico('spark', 13)} 问导演</button>
            </div>
          </div>
        </div>`;
    }

    const d = diagnosis;
    const genreKey = String(d.genreDetected || '').trim();
    const genreLabel =
      String(d.genreLabel || '').trim() ||
      GENRE_LABELS[genreKey] ||
      (genreKey && genreKey !== 'general' ? genreKey : '') ||
      (mode === 'live' ? '真人实拍' : 'AI 视觉短片');
    const bonusList = Array.isArray(d.uncopyableBonus) ? d.uncopyableBonus.map(normText).filter(Boolean) : [];
    const skelRaw = Array.isArray(d.copyableSkeleton) && d.copyableSkeleton.length
      ? d.copyableSkeleton
      : Array.isArray(d.lockedSkeleton30) ? d.lockedSkeleton30 : [];
    const skelList = skelRaw.map(normText).filter(Boolean);

    const h3 = d.hook3s && typeof d.hook3s === 'object' ? d.hook3s : {};
    const shotEvidence = Array.isArray(d.shotEvidence) ? d.shotEvidence : [];
    const ci = d.commentInsights && typeof d.commentInsights === 'object' ? d.commentInsights : {};
    const audienceGaps = Array.isArray(ci.audienceGaps) ? ci.audienceGaps.map(normText).filter(Boolean) : [];
    const sequelIdeas = Array.isArray(ci.sequelIdeas) ? ci.sequelIdeas : [];
    const hasComments = Boolean(ci.realTrigger || audienceGaps.length || sequelIdeas.length);

    const traps = Array.isArray(d.conversionTraps) ? d.conversionTraps : [];
    const pa = d.pitfallsAndAngles && typeof d.pitfallsAndAngles === 'object' ? d.pitfallsAndAngles : {};
    const pitfalls = (Array.isArray(pa.pitfalls) ? pa.pitfalls : Array.isArray(d.pitfalls) ? d.pitfalls : []).map(normPair).filter((x) => x.head || x.body);
    const angles = (Array.isArray(pa.angles) ? pa.angles : Array.isArray(d.angles) ? d.angles : Array.isArray(d.mutatedFlesh70) ? d.mutatedFlesh70 : [])
      .map(normPair)
      .filter((x) => x.head || x.body);

    // 声学体检胶囊（有音频实测时呈现）
    let audioChipHtml = '';
    if (audioFacts && audioFacts.ok) {
      const pauseCnt = Array.isArray(audioFacts.pauses) ? audioFacts.pauses.length : 0;
      const ratioPct = typeof audioFacts.speechRatio === 'number' ? Math.round(audioFacts.speechRatio * 100) : null;
      const onset = typeof audioFacts.onsetPerSec === 'number' ? audioFacts.onsetPerSec.toFixed(1) : null;
      const parts = [];
      if (ratioPct != null) parts.push(`语音密度 ${ratioPct}%`);
      if (pauseCnt > 0) parts.push(`${pauseCnt} 处换气停顿`);
      if (onset) parts.push(`节拍 ${onset}/s`);
      if (parts.length) {
        audioChipHtml = `<span class="vf-chip body tnum">${ico('sliders', 11)} ${esc(parts.join(' · '))}</span>`;
      }
    }

    // 底部 Pass 2 状态引导条
    let ctaDotCls = 'done';
    let ctaTitle = `后台${prodLabel}已编译就绪，点击直接落地生产`;
    let ctaSub = '所有提示词、分镜参数与口播交付件已完成编译，保留本诊断书随时对照。';
    let ctaBtnText = `进入${prodLabel} →`;
    let ctaBtnCls = 'primary';

    if (pass2Status === 'running') {
      ctaDotCls = 'running';
      ctaTitle = `正在后台静默编译${prodLabel}（纯文本加速，约 5~8 秒）...`;
      ctaSub = '趁现在先细读上方反事实拷问与红利剥离，编译完成顶部 Tab 将亮起翡翠绿点。';
      ctaBtnText = `先预览${prodLabel}`;
      ctaBtnCls = 'secondary';
    } else if (pass2Status === 'error') {
      ctaDotCls = 'error';
      ctaTitle = `后台${prodLabel}编译被中断或超时`;
      ctaSub = '深度诊断已完整保留，可点击右侧进入生产台触发重试或使用免费协同。';
      ctaBtnText = `前往${prodLabel}处理`;
      ctaBtnCls = 'secondary';
    } else if (pass2Status === 'idle' || pass2Status === 'pending') {
      ctaDotCls = '';
      ctaTitle = `看完爆款底牌，进入${prodLabel}直接出片`;
      ctaSub = '可切入生产台套壳改稿、编译四平台提示词，或随时按 A 键唤起导演追问。';
      ctaBtnText = `进入${prodLabel} →`;
      ctaBtnCls = 'primary';
    }

    const vs = window.VF.viralScore || {};
    const evalPlats = vs.EVAL_PLATFORMS || {};
    const evalAuds = vs.EVAL_AUDIENCES || {};
    const isAuditIntent = (audit?.analysisIntent || d.analysisIntent) === 'audit';
    const lightColor = (st) => (st === 'green' ? 'var(--sem-cta)' : st === 'red' ? 'var(--sem-danger)' : 'var(--sem-hook)');
    const evTagHtml = (tag) =>
      tag === 'infer'
        ? '<span class="vf-ev-tag is-infer" title="基于视听与受众心理学推演，不含账号权重与投流变量">AI 心理推测</span>'
        : '<span class="vf-ev-tag is-fact" title="有端侧画面帧、切镜秒数或原话逐字稿直接佐证">画面/原话实锤</span>';

    const evalBarHtml = audit
      ? `<div class="vf-eval-bar">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="font-size:11.5px;font-weight:700;color:var(--text-3)">平台标尺</span>
            <div class="vf-seg">
              ${Object.values(evalPlats)
                .map(
                  (p) => `<button type="button" class="vf-seg-btn ${audit.evalPlatform === p.key ? 'active' : ''}" data-eval-platform="${p.key}">${esc(p.short)}</button>`
                )
                .join('')}
            </div>
            <select class="vf-select" data-eval-audience style="width:auto;min-height:32px;padding:4px 13px;font-size:12px;font-weight:600" title="切换目标受众语境，零费用瞬时重算心理反转与双轴适配">
              ${Object.values(evalAuds)
                .map(
                  (a) => `<option value="${a.key}" ${audit.evalAudienceSelected === a.key ? 'selected' : ''}>${a.key === 'auto' ? `受众：自动(${esc(audit.evalAudienceMeta.short)})` : `受众：${esc(a.label)}`}</option>`
                )
                .join('')}
            </select>
          </div>
          <button type="button" class="vf-btn ghost sm" data-open-audit style="height:28px;padding:0 10px;font-size:12px;color:var(--accent);font-weight:600" title="查看物理体检灯与流量×转化双轴四象限图">
            四象限明细 →
          </button>
        </div>`
      : '';

    const lightsStripHtml =
      audit?.physicalLights?.length
        ? `<div class="vf-lights-strip">
            ${audit.physicalLights
              .map(
                (l) => `<span class="vf-light-pill" title="${esc(l.detail)}"><i class="vf-light-dot" style="background:${lightColor(l.status)}"></i><span>${esc(l.title)}</span><strong class="tnum">${esc(l.value)}</strong></span>`
              )
              .join('')}
          </div>`
        : '';

    const deafBannerHtml = audit?.deafWarning
      ? `<div class="vf-inline-banner" style="padding:8px 12px;font-size:12px;background:var(--sem-hook-soft);border-color:rgba(217,119,6,0.32)">
          <span><strong>未听原声降权提示：</strong>${esc(audit.deafWarning)}</span>
        </div>`
      : '';

    const conflictStripHtml =
      audit?.conflictNotes?.length
        ? `<div class="vf-well" style="padding:9px 12px;background:var(--sem-hook-soft);font-size:12px;display:flex;flex-direction:column;gap:4px">
            <strong style="color:var(--sem-hook)">${esc(audit.evalPlatformMeta.label)} × ${esc(audit.evalAudienceMeta.short)} 适配冲突提醒</strong>
            ${audit.conflictNotes.map((n) => `<div style="color:var(--text-1);line-height:1.5">${esc(n)}</div>`).join('')}
          </div>`
        : '';

    return `
      <div class="vf-diag-wrap">
        ${evalBarHtml}
        ${deafBannerHtml}

        <!-- 模块 ①：顶栏结论定调 + 物理体检灯 + 不可抄红利 vs 素人必抄结构 -->
        <section class="vf-card vf-diag-hero">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="vf-diag-num">01</span>
              <span class="vf-chip accent">${esc(genreLabel)}</span>
              ${isAuditIntent ? '<span class="vf-chip danger">发前排雷/急救视角</span>' : ''}
              ${d.inferredAudience?.label ? `<span class="vf-chip">${esc(d.inferredAudience.label)}</span>` : ''}
              ${audioChipHtml}
              ${streaming ? `<span class="vf-chip hook"><span class="vf-status-dot running"></span> 深度诊断生成中</span>` : ''}
            </div>
            <button type="button" class="vf-btn ghost sm" data-copy-text="${esc([d.verdict, d.coreEngine].filter(Boolean).join('\n'))}">
              ${ico('copy', 12)} 复制结论
            </button>
          </div>
          <h2 class="vf-diag-verdict">${esc(d.verdict || '正在汇总本片核心中立判词...')}</h2>
          ${d.coreEngine ? `<p class="vf-diag-engine"><strong style="color:var(--text-1)">核心机制：</strong>${esc(d.coreEngine)}</p>` : ''}
          ${lightsStripHtml}
          ${conflictStripHtml}
          ${
            audit?.dualAxis?.wildBonusNote
              ? `<div class="vf-well" style="padding:8px 11px;background:var(--sem-cta-soft);font-size:12px;color:var(--sem-cta)">
                  <strong>反学院派保护：</strong>${esc(audit.dualAxis.wildBonusNote)}
                </div>`
              : ''
          }

          <div class="vf-diag-grid">
            <div class="vf-diag-card is-bonus">
              <div class="vf-diag-card-lbl" style="color:var(--sem-danger)">
                ${ico('alert', 13)} ${isAuditIntent ? '劝退硬伤与不可抄因素（须先清除或规避）' : '不可抄红利（别盲学，靠自身筹码难复制）'}
              </div>
              <ul class="vf-diag-list">
                ${
                  bonusList.length
                    ? bonusList.map((txt) => `<li><span class="vf-sem-dot" style="background:var(--sem-danger);margin-top:6px"></span><span>${esc(txt)}</span></li>`).join('')
                    : `<li style="color:var(--text-3)">${streaming ? '正在剥离颜值/大V/热点红利...' : '未检出强不可复制外部红利，结构驱动为主'}</li>`
                }
              </ul>
            </div>

            <div class="vf-diag-card is-skeleton">
              <div class="vf-diag-card-lbl" style="color:var(--sem-cta)">
                ${ico('lock', 13)} ${isAuditIntent ? '立刻可改的救活骨架（下一秒可直接照做）' : '素人必抄结构（留骨换肉，零门槛可直接照搬）'}
              </div>
              <ul class="vf-diag-list">
                ${
                  skelList.length
                    ? skelList.map((txt) => `<li><span class="vf-sem-dot cta" style="margin-top:6px"></span><span>${esc(txt)}</span></li>`).join('')
                    : `<li style="color:var(--text-3)">${streaming ? '正在提炼可复刻结构骨架...' : '保留前 3 秒强反差与每镜递进节奏'}</li>`
                }
              </ul>
            </div>
          </div>
        </section>

        <!-- 模块 ②：前 3 秒三轨解剖 -->
        <section class="vf-card">
          <div class="vf-diag-sec-head">
            <div class="vf-diag-sec-title">
              <span class="vf-diag-num">02</span>
              <span>前 3 秒三轨解剖（0.8s 阻断与 3s 相关性清算）</span>
              ${evTagHtml(h3.evidenceTag || 'fact')}
            </div>
            <button type="button" class="vf-btn ghost sm" data-open-director-quick="hooks3">${ico('spark', 12)} 改写 3 个新钩子</button>
          </div>
          <div class="vf-diag-grid-3">
            <div class="vf-diag-card">
              <div class="vf-diag-card-lbl"><span class="vf-sem-dot hook"></span> 首帧奇观（视觉轨）</div>
              <p>${esc(h3.visual || (streaming ? '解析首帧视觉吸睛点...' : '首帧构图直接切入高反差主体'))}</p>
            </div>
            <div class="vf-diag-card">
              <div class="vf-diag-card-lbl"><span class="vf-sem-dot body"></span> 听觉破冰（声画轨）</div>
              <p>${esc(h3.audio || (streaming ? '解析开场语音/音效抓手...' : '开场 0.5 秒内给出清晰听觉信号'))}</p>
            </div>
            <div class="vf-diag-card">
              <div class="vf-diag-card-lbl"><span class="vf-sem-dot cta"></span> 认知反差（心理轨）</div>
              <p>${esc(h3.contrast || (streaming ? '解析预期违背与悬念...' : '制造常识冲突，迫使观众等待揭晓'))}</p>
            </div>
          </div>
          ${
            h3.whyWorks
              ? `<div class="vf-well" style="margin-top:10px;font-size:12.5px;color:var(--text-2);line-height:1.6">
                  <strong style="color:var(--text-1)">三轨合力归因：</strong>${esc(h3.whyWorks)}
                </div>`
              : ''
          }
        </section>

        <!-- 模块 ③：逐秒留存与反事实拷问 -->
        <section class="vf-card">
          <div class="vf-diag-sec-head">
            <div class="vf-diag-sec-title">
              <span class="vf-diag-num">03</span>
              <span>逐秒留存与反事实拷问</span>
            </div>
            <span style="font-size:11.5px;color:var(--text-3)">点击任意镜号跳播原片核对证据</span>
          </div>
          ${
            shotEvidence.length
              ? `<div style="display:flex;flex-direction:column;gap:10px">
                  ${(() => {
                    const isOneBased = !shotEvidence.some((x) => x && x.shotIdx === 0);
                    return shotEvidence
                      .map((ev, i) => {
                        const rawIdx = typeof ev.shotIdx === 'number' ? ev.shotIdx : isOneBased ? i + 1 : i;
                        const shotIdx = Math.max(0, isOneBased && rawIdx >= 1 ? rawIdx - 1 : rawIdx);
                        const f = frames[shotIdx] || frames[i] || null;
                        const camText = ev.camMotion || f?.camMotion?.label || '';
                        const isAct = activeShotIdx === shotIdx;
                        const timeText = ev.timeRange || f?.timeLabel || `镜 ${pad2(shotIdx + 1)}`;
                        return `
                          <article class="vf-diag-shot-card" data-diag-shot-idx="${shotIdx}" style="${isAct ? 'border-color:var(--accent-line);background:var(--accent-soft)' : ''}">
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                                <button type="button" class="vf-chip ${isAct ? 'active' : 'accent'}" data-pick-shot="${shotIdx}" title="跳播原片第 ${shotIdx + 1} 镜">
                                  ${ico('play', 10)} 镜 ${pad2(shotIdx + 1)} · <span class="tnum">${esc(timeText)}</span>
                                </button>
                                ${camText ? `<span class="vf-chip">${esc(camText)}</span>` : ''}
                                ${ev.humanTrigger ? `<span class="vf-chip hook">${esc(ev.humanTrigger)}</span>` : ''}
                                ${evTagHtml(ev.evidenceTag || 'fact')}
                              </div>
                              ${
                                f && f.dataUrl
                                  ? `<button type="button" data-pick-shot="${shotIdx}" style="width:52px;height:30px;border-radius:6px;overflow:hidden;border:1px solid var(--line-2);padding:0;background:var(--bg-stage);flex-shrink:0" title="点击跳播原片该镜">
                                      <img src="${f.dataUrl}" alt="" style="width:100%;height:100%;object-fit:cover" />
                                    </button>`
                                  : ''
                              }
                            </div>
                            ${ev.quoteOrVisual ? `<div class="vf-diag-quote">${esc(ev.quoteOrVisual)}</div>` : ''}
                            ${ev.antiScrollWhy ? `<p style="font-size:12.5px;color:var(--text-2);line-height:1.6"><strong style="color:var(--text-1)">为什么没划走：</strong>${esc(ev.antiScrollWhy)}</p>` : ''}
                            ${
                              ev.ifCutImpact
                                ? `<div class="vf-counterfactual">
                                    <strong>${ico('alert', 13)} 删掉此镜后果</strong>
                                    <span>${esc(ev.ifCutImpact)}</span>
                                  </div>`
                                : ''
                            }
                          </article>`;
                      })
                      .join('');
                  })()}
                </div>`
              : `<div class="vf-well" style="font-size:12.5px;color:var(--text-3)">${streaming ? '正在逐镜回填画面/原话证词与反事实拷问...' : '暂无逐镜证据卡片，可重新运行深度分析获取逐秒反事实诊断。'}</div>`
          }
        </section>

        <!-- 模块 ④：评论区真相与续集选题 -->
        <section class="vf-card">
          <div class="vf-diag-sec-head">
            <div class="vf-diag-sec-title">
              <span class="vf-diag-num">04</span>
              <span>评论区真相与续集选题</span>
            </div>
            <button type="button" class="vf-btn ghost sm" data-open-director-quick="comments">${ico('spark', 12)} 推演杠精攻防</button>
          </div>
          ${
            hasComments
              ? `<div style="display:flex;flex-direction:column;gap:10px">
                  ${
                    ci.realTrigger
                      ? `<div class="vf-well" style="font-size:13px;line-height:1.6">
                          <strong style="color:var(--text-1)">真实评论引爆点：</strong>
                          <span style="color:var(--text-2)">${esc(ci.realTrigger)}</span>
                        </div>`
                      : ''
                  }
                  ${
                    audienceGaps.length
                      ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <span style="font-size:11.5px;font-weight:700;color:var(--text-3)">观众高频疑问/杠点：</span>
                          ${audienceGaps.map((g) => `<span class="vf-chip warn">${esc(g)}</span>`).join('')}
                        </div>`
                      : ''
                  }
                  ${
                    sequelIdeas.length
                      ? `<div class="vf-diag-grid-3">
                          ${sequelIdeas
                            .slice(0, 3)
                            .map((sq, idx) => {
                              const p = normPair(sq);
                              const fullTxt = normText(sq);
                              return `
                                <div class="vf-diag-card">
                                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                                    <span class="vf-chip accent" style="font-size:11px;padding:2px 8px">续集 ${idx + 1}</span>
                                    <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(fullTxt)}">${ico('copy', 11)} 复制</button>
                                  </div>
                                  ${p.head ? `<strong style="font-size:12.5px;color:var(--text-1)">${esc(p.head)}</strong>` : ''}
                                  <p>${esc(p.body || fullTxt)}</p>
                                </div>`;
                            })
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>`
              : `<div class="vf-well" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;color:var(--text-2)">
                  <span>未附高赞热评线索；可随时点击右侧唤起导演，按当前视频结构推演神评埋雷与 3 条续集选题。</span>
                  <button type="button" class="vf-btn secondary sm" data-open-director-quick="sequel">${ico('spark', 12)} 立即生成续集选题</button>
                </div>`
          }
        </section>

        <!-- 模块 ⑤：赞/藏/评/转互动转化埋雷 -->
        <section class="vf-card">
          <div class="vf-diag-sec-head">
            <div class="vf-diag-sec-title">
              <span class="vf-diag-num">05</span>
              <span>赞 / 藏 / 评 / 转互动转化埋雷</span>
            </div>
          </div>
          ${
            traps.length
              ? `<div class="vf-diag-grid">
                  ${traps
                    .map((t) => {
                      const p = normPair(t);
                      const tone = trapTone(p.head);
                      return `
                        <div class="vf-diag-card">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                            <span class="vf-chip ${tone}">${esc(p.head || '互动机制')}</span>
                            <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(p.body || p.head)}">${ico('copy', 11)}</button>
                          </div>
                          <p>${esc(p.body || p.head)}</p>
                        </div>`;
                    })
                    .join('')}
                </div>`
              : `<div class="vf-well" style="font-size:12.5px;color:var(--text-3)">${streaming ? '正在拆解四维互动转化埋雷...' : '建议在结尾留出明确收藏理由与评论区二选一争议问题。'}</div>`
          }
        </section>

        <!-- 模块 ⑥：暗坑预警 + 3 个定制防消重切口 -->
        <section class="vf-card" style="display:flex;flex-direction:column;gap:12px">
          <div class="vf-diag-sec-head" style="margin-bottom:0">
            <div class="vf-diag-sec-title">
              <span class="vf-diag-num">06</span>
              <span>翻车暗坑预警 &amp; 3 个定制防消重切口</span>
            </div>
          </div>
          ${
            pitfalls.length
              ? `<div class="vf-diag-grid">
                  ${pitfalls
                    .slice(0, 4)
                    .map(
                      (pf) => `
                    <div class="vf-diag-card">
                      <div class="vf-diag-card-lbl" style="color:var(--sem-hook)">${ico('alert', 12)} ${esc(pf.head || '复刻暗坑')}</div>
                      <p>${esc(pf.body)}</p>
                    </div>`
                    )
                    .join('')}
                </div>`
              : ''
          }
          ${
            angles.length
              ? `<div class="vf-diag-grid-3">
                  ${angles
                    .slice(0, 3)
                    .map((ag, idx) => {
                      const txt = ag.head && ag.body ? `${ag.head}：${ag.body}` : ag.body || ag.head;
                      return `
                        <div class="vf-diag-card">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                            <span class="vf-chip cta" style="font-size:11px;padding:2px 8px">切口 ${idx + 1}</span>
                            <button type="button" class="vf-btn ghost sm" style="height:22px;padding:0 6px;font-size:11px" data-copy-text="${esc(txt)}">${ico('copy', 11)} 复制</button>
                          </div>
                          ${ag.head ? `<strong style="font-size:12.5px;color:var(--text-1)">${esc(ag.head)}</strong>` : ''}
                          <p>${esc(ag.body || ag.head)}</p>
                        </div>`;
                    })
                    .join('')}
                </div>`
              : `<div class="vf-well" style="font-size:12.5px;color:var(--text-3)">${streaming ? '正在结合账号档案生成防消重切口...' : '可点击首屏「账号视角」补充赛道与筹码，自动产出更贴身的防消重切口。'}</div>`
          }
        </section>

        <!-- 底部直通生产台引导条 -->
        <div class="vf-diag-cta-bar">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1">
            ${ctaDotCls ? `<span class="vf-status-dot ${ctaDotCls}" style="margin-top:6px"></span>` : ''}
            <div style="min-width:0">
              <strong style="font-size:13.5px;display:block;color:var(--text-1)">${esc(ctaTitle)}</strong>
              <span style="font-size:12px;color:var(--text-2)">${esc(ctaSub)}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <button type="button" class="vf-btn director-cta sm" data-open-director-quick="roast">${ico('spark', 13)} 问导演深挖</button>
            <button type="button" class="vf-btn ${ctaBtnCls}" data-enter-production="${targetTab}">${esc(ctaBtnText)}</button>
          </div>
        </div>
      </div>`;
  }

  // ==================== 2. Ask Director 侧边追问抽屉 ====================
  function renderAskDirectorDrawer(opts) {
    const cfg = opts || {};
    const mode = cfg.mode === 'live' ? 'live' : 'ai';
    const activeShotLabel = cfg.activeShotLabel || '全片诊断视角';
    const messages = Array.isArray(cfg.messages) ? cfg.messages : [];
    const loading = Boolean(cfg.loading);
    const ico = window.VF.icon || (() => '');

    const feedHtml = messages.length
      ? messages
          .map((m, idx) => {
            const isUser = m.role === 'user';
            const bodyText = String(m.text || m.content || '').trim();
            const patch = !isUser && m.diffPatch && typeof m.diffPatch === 'object' ? m.diffPatch : null;
            const patchLabel = patch ? PATCH_TYPE_LABELS[patch.type] || '方案局部修改' : '';
            const patchTarget =
              patch && typeof patch.idx === 'number' && patch.type !== 'cover_text'
                ? `${patchLabel} · 第 ${patch.idx + 1} 项`
                : patchLabel;

            return `
              <div class="vf-chat-msg ${isUser ? 'is-user' : 'is-ai'}">
                <div class="vf-chat-body">${esc(bodyText)}</div>
                ${
                  patch && patch.after
                    ? `<div class="vf-diff-card">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                          <span class="vf-chip accent" style="font-size:11px;padding:2px 8px">${esc(patchTarget)}</span>
                          ${m.applied ? `<span class="vf-chip cta" style="font-size:11px;padding:2px 8px">${ico('check', 11)} 已回写</span>` : ''}
                        </div>
                        ${patch.before ? `<div class="vf-diff-before">${esc(patch.before)}</div>` : ''}
                        <div class="vf-diff-after">${esc(patch.after)}</div>
                        ${patch.reason ? `<p style="font-size:11.5px;color:var(--text-3);line-height:1.45">理由：${esc(patch.reason)}</p>` : ''}
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <button type="button" class="vf-btn ${m.applied ? 'secondary' : 'primary'} sm" data-apply-director-patch="${idx}">
                            ${ico('check', 12)} ${m.applied ? '再次应用回写' : '一键应用回写'}
                          </button>
                          <button type="button" class="vf-btn ghost sm" data-copy-text="${esc(patch.after)}">
                            ${ico('copy', 12)} 复制
                          </button>
                        </div>
                      </div>`
                    : ''
                }
              </div>`;
          })
          .join('')
      : `
        <div class="vf-well" style="display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:var(--text-2);line-height:1.6">
          <strong style="color:var(--text-1)">导演已就位 · 共享全片证据</strong>
          <p>我已同步读取当前视频的切镜数据、逐字稿、深度诊断书与你的账号视角。点上方任意快问胶囊或直接追问，修改建议会生成 <strong>Diff 对比卡</strong>，支持一键回写并用 <kbd class="vf-kbd">Ctrl+Z</kbd> 撤销。</p>
        </div>`;

    return `
      <div class="vf-director-shell">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
          <span class="vf-chip accent" style="max-width:100%;overflow:hidden;text-overflow:ellipsis">
            ${ico('spark', 12)} ${mode === 'live' ? '真人实拍台' : 'AI 复刻台'} · ${esc(activeShotLabel)}
          </span>
          ${messages.length ? `<button type="button" class="vf-btn ghost sm" id="director-clear-btn" style="height:24px;font-size:11.5px">清空对话</button>` : ''}
        </div>

        <div class="vf-director-quicks" aria-label="一键深挖快问">
          ${QUICK_ACTIONS.map(
            (q) => `
            <button type="button" class="vf-chip" data-director-quick="${q.key}" ${loading ? 'disabled' : ''}>
              ${esc(q.label)}
            </button>`
          ).join('')}
        </div>

        <div class="vf-chat-feed" id="director-chat-feed">
          ${feedHtml}
          ${
            loading
              ? `<div class="vf-chat-msg is-ai" style="display:flex;align-items:center;gap:8px;color:var(--text-2)">
                  <span class="vf-status-dot running"></span>
                  <span>导演正在结合全片证词与账号视角推演...</span>
                </div>`
              : ''
          }
        </div>

        <div class="vf-chat-composer">
          <textarea
            id="director-chat-input"
            class="vf-textarea"
            rows="2"
            style="min-height:42px;max-height:110px;padding:8px 10px;font-size:12.5px;flex:1"
            placeholder="追问导演（如：把第1句改成更扎心的反问 / 这一镜剪映怎么卡点）..."
            ${loading ? 'disabled' : ''}
          ></textarea>
          <button type="button" id="director-chat-send" class="vf-btn primary sm" style="height:40px;padding:0 12px" ${loading ? 'disabled' : ''}>
            ${ico('send', 14)} 发送
          </button>
        </div>
      </div>`;
  }

  // ==================== 3. 多爆款横向对比矩阵（杂志级无竖线 + 375px 自动双卡） ====================
  function extractProjectCompareRow(proj, idx) {
    const p = proj || {};
    const mode = p.activeMode === 'live' ? 'live' : 'ai';
    const res = (p.results && (p.results[mode] || p.results.ai || p.results.live)) || {};
    const diag = p.deepDiagnosis || res.deepDiagnosis || {};
    const l0 = p.l0Meta || p.l0Facts || {};
    const palette = Array.isArray(l0.palette) ? l0.palette : [];
    const thumb = p.thumb || (Array.isArray(p.frames) && p.frames[0]?.dataUrl) || '';

    let scoreText = '--';
    let scoreTone = 'accent';
    if (typeof p.auditScore === 'number') {
      scoreText = `${p.auditScore}`;
    } else if (window.VF.viralScore && typeof window.VF.viralScore.computeViralAudit === 'function' && (res.shots || res.scriptGuide || l0.shotSegments)) {
      try {
        const a = window.VF.viralScore.computeViralAudit({ mode, l0Facts: l0, result: res });
        scoreText = `${a.totalScore} · ${a.grade.code}`;
        scoreTone = a.grade.tone || 'accent';
      } catch {
        scoreText = '--';
      }
    }

    const totalSec = l0.totalSec ? `${l0.totalSec}s` : '';
    const asl = l0.asl ? `ASL ${l0.asl}s/镜` : '';
    const pace = l0.paceLabel || res.retentionCurve?.paceType || '';
    const durationAsl = [totalSec, asl, pace].filter(Boolean).join(' · ') || '未测时长';

    const h3 = diag.hook3s || {};
    const hook3s =
      [h3.visual, h3.audio, h3.contrast].filter(Boolean).join(' / ') ||
      res.scriptGuide?.lines?.[0]?.spokenText ||
      res.shots?.[0]?.subjectAction ||
      '未拆前 3 秒钩子';

    const coreEngine = diag.coreEngine || diag.verdict || res.meta?.summary || res.meta?.formType || '—';

    const bonusArr = Array.isArray(diag.uncopyableBonus) ? diag.uncopyableBonus.map(normText).filter(Boolean) : [];
    const uncopyable = bonusArr.length ? bonusArr.slice(0, 2).join('；') : '以通用结构为主（无显著不可抄红利）';

    const skelArr = (Array.isArray(diag.copyableSkeleton) && diag.copyableSkeleton.length
      ? diag.copyableSkeleton
      : Array.isArray(res.blueprintMatrix?.lockedSkeleton30)
        ? res.blueprintMatrix.lockedSkeleton30
        : []
    )
      .map(normText)
      .filter(Boolean);
    const skeleton30 = skelArr.length ? skelArr.slice(0, 2).join('；') : '前3秒反差切入 + 节奏递进';

    const trapArr = (Array.isArray(diag.conversionTraps) && diag.conversionTraps.length
      ? diag.conversionTraps
      : Array.isArray(res.publishKit?.commentTraps)
        ? res.publishKit.commentTraps
        : []
    )
      .map(normText)
      .filter(Boolean);
    const traps = trapArr.length ? trapArr.slice(0, 2).join('；') : '首评置顶互动引导';

    return {
      idx,
      id: p.id,
      title: p.title || res.meta?.summary?.slice(0, 22) || `爆款案例 ${idx + 1}`,
      modeLabel: mode === 'live' ? '真人实拍' : 'AI 复刻',
      thumb,
      palette,
      scoreText,
      scoreTone,
      dims: [
        { label: '时长 / ASL', val: durationAsl },
        { label: '前3秒钩子', val: hook3s },
        { label: '核心引擎', val: coreEngine },
        { label: '不可抄红利', val: uncopyable },
        { label: '必留30%骨架', val: skeleton30 },
        { label: '转化埋雷', val: traps }
      ]
    };
  }

  function renderPaletteStripHtml(palette) {
    if (!palette || !palette.length) return '';
    const sum = palette.reduce((s, x) => s + (x.pct || 20), 0) || 100;
    return `<div class="vf-mini-palette">${palette
      .slice(0, 5)
      .map((sw) => `<i style="flex:${Math.max(8, Math.round(((sw.pct || 20) / sum) * 100))} 1 0%;background:${esc(sw.hex || '#888')}"></i>`)
      .join('')}</div>`;
  }

  function renderMasterSummaryHtml(aiSummary, loading, projectCount, ico) {
    if (loading) {
      return `
        <div class="vf-matrix-master">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="vf-status-dot running"></span>
            <strong style="font-size:13.5px">正在提炼 ${projectCount} 条爆款的「AI 赛道稳赢母版」...</strong>
          </div>
          <p style="font-size:12.5px;color:var(--text-2)">正在交叉比对前 3 秒钩子模式、留存节拍、共性骨架与差异化切口。</p>
        </div>`;
    }

    let bodyHtml = '';
    let copyPayload = '';
    const hasSummary = Boolean(aiSummary);

    if (typeof aiSummary === 'string' && aiSummary.trim()) {
      copyPayload = aiSummary.trim();
      bodyHtml = `<p style="font-size:12.5px;color:var(--text-1);line-height:1.65;white-space:pre-wrap">${esc(copyPayload)}</p>`;
    } else if (aiSummary && typeof aiSummary === 'object') {
      const title = aiSummary.title || aiSummary.formulaName || aiSummary.verdict || '';
      const verdictSub = aiSummary.verdict && aiSummary.verdict !== title ? aiSummary.verdict : '';
      const common = Array.isArray(aiSummary.commonSkeleton)
        ? aiSummary.commonSkeleton.map(normText).filter(Boolean)
        : Array.isArray(aiSummary.sharedLaws)
          ? aiSummary.sharedLaws.map(normText).filter(Boolean)
          : [];
      const hookTpl = aiSummary.hookTemplate || aiSummary.openingFormula || aiSummary.masterFormula?.hookTemplate || '';
      const pacing = aiSummary.pacingRule || aiSummary.rhythmFormula || aiSummary.masterFormula?.pacingRule || '';
      const diffOpp = aiSummary.differentiation || aiSummary.diffOpportunity || aiSummary.winningAngle || '';
      const seed = aiSummary.masterPrompt || aiSummary.newDraftSeed || aiSummary.templateScript || '';

      copyPayload = [title, verdictSub, hookTpl && `前3秒母版：${hookTpl}`, pacing && `节奏法则：${pacing}`, common.length && `共性骨架：${common.join('；')}`, diffOpp && `差异化切口：${diffOpp}`, seed]
        .filter(Boolean)
        .join('\n');

      bodyHtml = `
        ${title ? `<strong style="font-size:14px;color:var(--text-1)">${esc(title)}</strong>` : ''}
        ${verdictSub ? `<p style="font-size:12.5px;color:var(--text-2);line-height:1.6">${esc(verdictSub)}</p>` : ''}
        <div class="vf-diag-grid">
          ${hookTpl ? `<div class="vf-diag-card" style="background:var(--bg-card)"><div class="vf-diag-card-lbl">前 3 秒稳赢母版</div><p>${esc(hookTpl)}</p></div>` : ''}
          ${pacing ? `<div class="vf-diag-card" style="background:var(--bg-card)"><div class="vf-diag-card-lbl">共性节奏法则</div><p>${esc(pacing)}</p></div>` : ''}
        </div>
        ${
          common.length
            ? `<ul class="vf-diag-list">
                ${common.map((c) => `<li><span class="vf-sem-dot cta" style="margin-top:6px"></span><span>${esc(c)}</span></li>`).join('')}
              </ul>`
            : ''
        }
        ${diffOpp ? `<p style="font-size:12.5px;color:var(--text-2)"><strong style="color:var(--text-1)">你的差异化切口：</strong>${esc(diffOpp)}</p>` : ''}`;
    } else {
      bodyHtml = `<p style="font-size:12.5px;color:var(--text-2);line-height:1.6">点击「提炼赛道稳赢母版」，让 AI 跨这 ${projectCount} 条爆款抽取共同高完播公式与差异化切口，再一键照母版起新稿。</p>`;
    }

    return `
      <div class="vf-matrix-master">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:7px">
            <span class="vf-ico-badge" style="width:24px;height:24px">${ico('spark', 13)}</span>
            <strong style="font-size:13.5px">AI 赛道稳赢母版</strong>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            ${copyPayload ? `<button type="button" class="vf-btn ghost sm" data-copy-text="${esc(copyPayload)}">${ico('copy', 12)} 复制母版</button>` : ''}
            <button type="button" class="vf-btn ${hasSummary ? 'secondary' : 'primary'} sm" id="btn-run-compare-ai">
              ${ico('spark', 12)} ${hasSummary ? '重新提炼' : '提炼赛道稳赢母版'}
            </button>
            <button type="button" class="vf-btn ${hasSummary ? 'primary' : 'secondary'} sm" id="btn-apply-master-template">
              ${ico('edit', 12)} 照共性起新稿
            </button>
          </div>
        </div>
        ${bodyHtml}
      </div>`;
  }

  function renderCompareMatrixModal(opts) {
    const cfg = opts || {};
    const projects = Array.isArray(cfg.projects) ? cfg.projects.slice(0, 4) : [];
    const aiSummary = cfg.aiSummary || null;
    const loading = Boolean(cfg.loading);
    const ico = window.VF.icon || (() => '');

    const rows = projects.map(extractProjectCompareRow);
    const dimLabels = ['时长 / ASL', '前3秒钩子', '核心引擎', '不可抄红利', '必留30%骨架', '转化埋雷'];

    if (rows.length < 2) {
      return `
        <div class="vf-matrix-wrap">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
            <strong style="font-size:16px">多爆款横向对比矩阵</strong>
            <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
          </div>
          <div class="vf-well" style="font-size:13px;color:var(--text-2)">请在存档库勾选 2~4 条已拆解项目后开启横向对比矩阵。</div>
        </div>`;
    }

    // 桌面去竖线宽矩阵
    const tableHtml = `
      <div class="vf-matrix-table-scroll">
        <table class="vf-matrix-table">
          <thead>
            <tr>
              <th>对比维度</th>
              ${rows
                .map(
                  (r) => `
                <th>
                  ${r.thumb ? `<div class="vf-matrix-thumb"><img src="${r.thumb}" alt="" /></div>` : ''}
                  <div style="font-size:13px;font-weight:800;line-height:1.35;margin-bottom:4px">${esc(r.title)}</div>
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                    <span class="vf-chip" style="font-size:10.5px;padding:1px 7px">${esc(r.modeLabel)}</span>
                    <span class="vf-chip ${r.scoreTone} tnum" style="font-size:10.5px;padding:1px 7px">分 ${esc(r.scoreText)}</span>
                  </div>
                  ${renderPaletteStripHtml(r.palette)}
                </th>`
                )
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${dimLabels
              .map(
                (lbl, di) => `
              <tr>
                <th>${esc(lbl)}</th>
                ${rows.map((r) => `<td>${esc(r.dims[di]?.val || '—')}</td>`).join('')}
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;

    // 375px 手机竖屏自动折叠紧凑 A vs B 双卡
    const mobilePair = rows.slice(0, 2);
    const mobileHtml = `
      <div class="vf-matrix-mobile-cards">
        <div class="vf-matrix-ab-row">
          ${mobilePair
            .map(
              (r, i) => `
            <div class="vf-diag-card" style="padding:10px">
              ${r.thumb ? `<div class="vf-matrix-thumb"><img src="${r.thumb}" alt="" /></div>` : ''}
              <span class="vf-chip accent" style="align-self:flex-start;font-size:10.5px;padding:1px 7px">样本 ${i === 0 ? 'A' : 'B'} · 分 ${esc(r.scoreText)}</span>
              <strong style="font-size:12px;line-height:1.35">${esc(r.title)}</strong>
              ${renderPaletteStripHtml(r.palette)}
            </div>`
            )
            .join('')}
        </div>
        ${rows.length > 2 ? `<div style="font-size:11px;color:var(--text-3);text-align:center">窄屏已自动折叠为 A vs B 双卡对照（共选 ${rows.length} 条，AI 母版仍综合全部 ${rows.length} 条）</div>` : ''}
        ${dimLabels
          .map(
            (lbl, di) => `
          <div class="vf-diag-card" style="padding:10px">
            <div class="vf-diag-card-lbl">${esc(lbl)}</div>
            <div class="vf-matrix-ab-row">
              <div style="font-size:12px;line-height:1.5;color:var(--text-1)"><strong style="color:var(--accent)">A：</strong>${esc(mobilePair[0]?.dims[di]?.val || '—')}</div>
              <div style="font-size:12px;line-height:1.5;color:var(--text-1)"><strong style="color:var(--sem-body)">B：</strong>${esc(mobilePair[1]?.dims[di]?.val || '—')}</div>
            </div>
          </div>`
          )
          .join('')}
      </div>`;

    return `
      <div class="vf-matrix-wrap">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="font-size:16px">多爆款横向对比矩阵</strong>
            <span class="vf-chip accent tnum">已对标 ${rows.length} 条</span>
          </div>
          <button type="button" class="vf-btn ghost vf-icon-btn" data-close-modal title="关闭 (Esc)" aria-label="关闭" style="background:var(--bg-well);font-size:13px;flex-shrink:0">✕</button>
        </div>
        ${tableHtml}
        ${mobileHtml}
        ${renderMasterSummaryHtml(aiSummary, loading, rows.length, ico)}
      </div>`;
  }

  window.VF.viewDiagnosis = {
    renderDiagnosisTab,
    renderAskDirectorDrawer,
    renderCompareMatrixModal
  };
})();

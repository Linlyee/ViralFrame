/**
 * ViralFrame 3.0 · 0 API 成本本地合规限流词雷达 + 2-gram Jaccard 原创血肉相似度引擎
 * - 5 维高危分级词典（极限词 / 医疗功效 / 站外引流 / 暴富承诺 / 焦虑引战），扫描 <2ms
 * - 命中自动输出精准区间、限流等级、原因与 2~3 个安全替身词，支持点击原地替换
 * - 2-gram Jaccard 相似度实时检测改写稿与原片重叠率，防范抖音/小红书同质化消重限流
 */
(function () {
  window.VF = window.VF || {};

  const RULES = [
    // 1. 红级 · 广告法极限绝对词
    { level: 'red', cat: 'extreme', word: '全网第一', reason: '绝对化排名词极易触发限流或下架', alts: ['实测天花板', '我用过最顺手的', '同价位很能打'] },
    { level: 'red', cat: 'extreme', word: '全网最低', reason: '绝对价格承诺属平台高危违规词', alts: ['性价比拉满', '近期好价', '省心入手价'] },
    { level: 'red', cat: 'extreme', word: '全网唯一', reason: '排他性绝对表述易判虚假宣传', alts: ['很少见的做法', '我自用的宝藏方案', '少有人讲的细节'] },
    { level: 'red', cat: 'extreme', word: '世界第一', reason: '绝对化极限词易限流', alts: ['公认头部水准', '实测顶级表现', '非常能打'] },
    { level: 'red', cat: 'extreme', word: '史上最强', reason: '夸张极限词触发内容审核降权', alts: ['目前最顺手的一版', '非常值得抄作业', '实战超好用'] },
    { level: 'red', cat: 'extreme', word: '100%有效', reason: '绝对效果承诺属红线违规', alts: ['实测提升很明显', '亲测少走很多弯路', '大多数人都能跑通'] },
    { level: 'red', cat: 'extreme', word: '百分之百', reason: '绝对承诺词汇易触发限流', alts: ['绝大多数情况', '基本稳妥', '大概率'] },
    { level: 'red', cat: 'extreme', word: '绝对有效', reason: '绝对化保证词易降权', alts: ['实测非常管用', '亲测很稳', '效果肉眼可见'] },
    { level: 'red', cat: 'extreme', word: '绝对不能', reason: '强绝对词可软化提升完播与合规', alts: ['尽量避开', '千万别轻易', '建议少踩'] },
    { level: 'red', cat: 'extreme', word: '国家级', reason: '涉权威背书极限词属高危词', alts: ['高标准', '专业级', '口碑级'] },
    { level: 'red', cat: 'extreme', word: '顶级配方', reason: '绝对化修饰词易判夸大', alts: ['进阶配方', '口碑好用的搭配', '宝藏配方'] },
    { level: 'red', cat: 'extreme', word: '最好用', reason: '“最”字极限词易降权，建议口语软化', alts: ['我回购最多次的', '目前最顺手的', '实测超省心的'] },
    { level: 'red', cat: 'extreme', word: '最有效', reason: '“最”字极限词建议替换为个人实测口吻', alts: ['我亲测最管用的', '见效很快的', '很省心的'] },
    { level: 'red', cat: 'extreme', word: '零失败', reason: '绝对承诺词容易被判虚假宣传', alts: ['新手友好不容易翻车', '容错率很高', '跟着做基本稳'] },
    { level: 'red', cat: 'extreme', word: '永久有效', reason: '时效绝对承诺属审核红线', alts: ['长期实用', '随时拿来就能用', '不过时的方法'] },
    { level: 'red', cat: 'extreme', word: '一秒见效', reason: '夸张即时效果词高危', alts: ['上手就能看到变化', '很快就能看出差别', '省下大半时间'] },

    // 2. 红级 · 站外导流敏感词
    { level: 'red', cat: 'traffic', word: '加微信', reason: '站外引流属抖音/小红书头号封号限流雷区', alts: ['看主页置顶', '评论区扣1领', '点头像进合集'] },
    { level: 'red', cat: 'traffic', word: '加我微信', reason: '站外私域引流会直接截断推荐流量', alts: ['看主页简介', '评论区留言', '点我合集自取'] },
    { level: 'red', cat: 'traffic', word: '私信我', reason: '强诱导私信易被算法降权', alts: ['评论区敲个1', '看我置顶说明', '去主页合集看'] },
    { level: 'red', cat: 'traffic', word: '微信号', reason: '明确提及站外联系方式高危限流', alts: ['主页置顶', '置顶笔记', '合集资料'] },
    { level: 'red', cat: 'traffic', word: 'V我', reason: '谐音导流已被平台精准拦截', alts: ['评论区扣1', '看主页置顶', '点收藏慢慢看'] },
    { level: 'red', cat: 'traffic', word: '某宝', reason: '跨平台导流词会压低自然流量', alts: ['常用购物平台', '线下或网购', '主页清单里'] },
    { level: 'red', cat: 'traffic', word: '淘宝', reason: '提及竞品电商平台直接降权', alts: ['常规渠道', '线上就能买到', '日常平价渠道'] },
    { level: 'red', cat: 'traffic', word: '拼多多', reason: '提及外部电商平台易被限流', alts: ['平价渠道', '日常网购', '几十块就能搞定'] },
    { level: 'red', cat: 'traffic', word: '公众号', reason: '引导跳出当前 App 属引流红线', alts: ['主页合集', '下期置顶', '笔记清单'] },
    { level: 'red', cat: 'traffic', word: '免费领资料', reason: '高频引流话术易触发风控', alts: ['整理好了清单放评论区', '截图直接照着做', '收藏这条当清单'] },

    // 3. 红级 · 医疗与功效越界词
    { level: 'red', cat: 'medical', word: '根治', reason: '普通账号禁止宣称医疗根治功效', alts: ['日常舒缓改善', '温和护理思路', '帮你少踩坑'] },
    { level: 'red', cat: 'medical', word: '治愈', reason: '涉及皮肤/健康类内容时易误判医疗宣称', alts: ['舒缓维稳', '状态看起来舒服', '温和放松'] },
    { level: 'red', cat: 'medical', word: '消炎', reason: '化妆品/食品不可使用医疗消炎词汇', alts: ['舒缓泛红', '温和维稳', '清爽安抚'] },
    { level: 'red', cat: 'medical', word: '抗衰', reason: '非特证内容宣称抗衰易被审核打回', alts: ['显年轻状态', '紧致饱满感', '日常护理显精神'] },
    { level: 'red', cat: 'medical', word: '暴瘦', reason: '夸张身材焦虑与医疗承诺极易限流', alts: ['轻盈管理', '饮食自律变化', '状态更轻快'] },
    { level: 'red', cat: 'medical', word: '防脱生发', reason: '特妆医疗功效词普通号直接拒审', alts: ['头皮清爽蓬松', '发根显丰盈', '日常护发习惯'] },
    { level: 'red', cat: 'medical', word: '祛斑', reason: '特证功效词易被下架', alts: ['提亮匀净肤色', '看起来更透亮', '修饰暗沉'] },
    { level: 'red', cat: 'medical', word: '抗癌', reason: '严重医疗红线词严禁使用', alts: ['均衡健康饮食', '日常养生习惯', '保持好状态'] },

    // 4. 橙级 · 暴富与收益承诺词
    { level: 'orange', cat: 'money', word: '躺赚', reason: '夸大副业收益易判黑灰产/诱导割韭菜', alts: ['下班副业增收思路', '普通人可跑通的副业', '多一份稳定收入'] },
    { level: 'orange', cat: 'money', word: '日入过万', reason: '夸张收入数字必遭平台重点限流', alts: ['补贴日常开销', '实打实跑出正反馈', '积累稳定变现'] },
    { level: 'orange', cat: 'money', word: '月入十万', reason: '高危暴富承诺易被限流甚至封号', alts: ['做出不错的数据反馈', '打通变现闭环', '拿到超出预期的成果'] },
    { level: 'orange', cat: 'money', word: '稳赚不赔', reason: '违规金融收益承诺词', alts: ['低试错成本', '几乎零硬件投入', '稳妥起步方案'] },
    { level: 'orange', cat: 'money', word: '一夜暴富', reason: '低质暴富导向易被算法压权', alts: ['慢慢滚出雪球', '靠执行力拿到结果', '扎实起号'] },
    { level: 'orange', cat: 'money', word: '实现财富自由', reason: '高危营销词易被用户反感与限流', alts: ['多一条收入退路', '下班多份底气', '靠技能变现'] },
    { level: 'orange', cat: 'money', word: '零成本暴利', reason: '典型割韭菜风控关键词', alts: ['轻量低门槛启动', '一台手机就能起步', '轻资产实操'] },

    // 5. 橙级 · 焦虑引战与负面攻击词
    { level: 'orange', cat: 'sensitive', word: '智商税', reason: '攻击性词易招举报或商单限流', alts: ['容易踩坑的选购误区', '性价比偏低的选择', '新手常交的学费'] },
    { level: 'orange', cat: 'sensitive', word: '割韭菜', reason: '高敏引战词汇易被平台折叠评论与降权', alts: ['花冤枉钱的套路', '不透明的收费坑', '新手容易忽略的陷阱'] },
    { level: 'orange', cat: 'sensitive', word: '全是垃圾', reason: '极端贬损言论触发负能量降权', alts: ['实测不太推荐', '踩过坑的雷区', '效果不如预期'] },
    { level: 'orange', cat: 'sensitive', word: '穷人思维', reason: '制造群体对立焦虑易被限流', alts: ['信息差盲区', '容易忽略的底层逻辑', '换个角度看问题'] },
    { level: 'orange', cat: 'sensitive', word: '赶紧转发', reason: '强诱导互动词易被算法判营销号', alts: ['记得先存下来备用', '怕忘可以先收藏', '发给一起拍片的朋友'] },
    { level: 'orange', cat: 'sensitive', word: '不转不是', reason: '恶性道德绑架诱导词严禁使用', alts: ['觉得有用点个小红心', '评论区聊聊你的做法', '欢迎一起交流'] },
    { level: 'orange', cat: 'sensitive', word: '必火', reason: '绝对流量承诺词容易惹审', alts: ['更容易拿到好完播', '跑出高互动的概率更大', '更抓眼球'] },
    { level: 'orange', cat: 'sensitive', word: '包教包会', reason: '教培类违规承诺词', alts: ['照着步骤拆解很清晰', '零基础也能跟下来', '一步步演示到位'] }
  ];

  // 按长度降序确保长词优先匹配（如“全网第一”优于“最好”）
  const SORTED_RULES = [...RULES].sort((a, b) => b.word.length - a.word.length);

  /**
   * 扫描文本命中所有限流违禁词（返回去重叠、按位置排序的命中列表）
   */
  function scanText(text) {
    const str = String(text || '');
    if (!str) return [];
    const hits = [];
    const occupied = new Uint8Array(str.length);

    for (const rule of SORTED_RULES) {
      let from = 0;
      while (from < str.length) {
        const idx = str.indexOf(rule.word, from);
        if (idx === -1) break;
        let overlap = false;
        for (let k = idx; k < idx + rule.word.length; k++) {
          if (occupied[k]) {
            overlap = true;
            break;
          }
        }
        if (!overlap) {
          for (let k = idx; k < idx + rule.word.length; k++) occupied[k] = 1;
          hits.push({
            start: idx,
            end: idx + rule.word.length,
            word: rule.word,
            level: rule.level,
            cat: rule.cat,
            reason: rule.reason,
            alts: rule.alts
          });
        }
        from = idx + rule.word.length;
      }
    }
    return hits.sort((a, b) => a.start - b.start);
  }

  /**
   * 将文本安全转义后渲染成带红/橙波浪线的可点击 HTML
   */
  function highlightHtml(text, targetAttr = '') {
    const str = String(text || '');
    const esc = (s) =>
      String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const hits = scanText(str);
    if (!hits.length) return esc(str);

    let out = '';
    let cursor = 0;
    hits.forEach((h, i) => {
      if (h.start > cursor) out += esc(str.slice(cursor, h.start));
      out += `<button type="button" class="vf-risk-word level-${h.level}" data-risk-word="${esc(h.word)}" data-risk-start="${h.start}" data-risk-end="${h.end}" ${targetAttr} title="${esc(h.reason)}（点击换安全替身词）">${esc(h.word)}</button>`;
      cursor = h.end;
    });
    if (cursor < str.length) out += esc(str.slice(cursor));
    return out;
  }

  function lookupRule(word) {
    return SORTED_RULES.find((r) => r.word === word) || null;
  }

  function replaceWordAt(text, start, end, replacement) {
    const str = String(text || '');
    const s = Number(start);
    const e = Number(end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e > str.length || e <= s) {
      return str;
    }
    let cleanRepl = String(replacement || '');
    const after = str.slice(e);
    // 防中文叠字（如替身词末尾带“的”且紧跟原文“的”）
    if (cleanRepl.endsWith('的') && after.startsWith('的')) {
      cleanRepl = cleanRepl.slice(0, -1);
    }
    return str.slice(0, s) + cleanRepl + after;
  }

  // ==================== 2-gram Jaccard 原创血肉相似度雷达 ====================
  function to2Grams(text) {
    const clean = String(text || '')
      .toLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, '');
    const set = new Set();
    if (clean.length < 2) {
      if (clean) set.add(clean);
      return set;
    }
    for (let i = 0; i < clean.length - 1; i++) {
      set.add(clean.slice(i, i + 2));
    }
    return set;
  }

  function jaccardSimilarity(textA, textB) {
    const a = to2Grams(textA);
    const b = to2Grams(textB);
    if (a.size === 0 || b.size === 0) return 0;
    let inter = 0;
    a.forEach((g) => {
      if (b.has(g)) inter += 1;
    });
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : inter / union;
  }

  /**
   * 评估当前改写稿相对原片的「原创血肉比例（0~100%）」
   * - 原创度 = (1 - jaccardSimilarity) * 100
   * - 低于 50%（重叠过高）触发同质化限流琥珀警告
   */
  function evaluateOriginality(originalText, currentText) {
    const orig = String(originalText || '').trim();
    const cur = String(currentText || '').trim();
    if (!orig || !cur) {
      return { originalityPct: 72, overlapPct: 28, risk: 'safe', label: '原创血肉 72%' };
    }
    const sim = jaccardSimilarity(orig, cur);
    const overlapPct = Math.round(sim * 100);
    const originalityPct = Math.max(0, Math.min(100, 100 - overlapPct));
    const risk = originalityPct < 50 ? 'warn' : 'safe';
    return {
      originalityPct,
      overlapPct,
      risk,
      label: originalityPct < 50 ? `原创度 ${originalityPct}% · 建议多换血肉` : `原创血肉 ${originalityPct}%`
    };
  }

  window.VF.compliance = {
    RULES: SORTED_RULES,
    scanText,
    highlightHtml,
    lookupRule,
    replaceWordAt,
    jaccardSimilarity,
    evaluateOriginality
  };
})();

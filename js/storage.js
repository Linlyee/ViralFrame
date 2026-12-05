/**
 * ViralFrame 3.0 · 三级降级本地持久化引擎（IndexedDB 双表 -> localStorage -> 内存 Map）
 * - 彻底消灭 localStorage 5MB 静默丢图、无 try/catch 启动白屏、存档仅留 4 帧串图隐患
 * - histories 与 blobs 物理分表：修改文字时仅增量写文本记录，绝不重写二进制图片帧
 * - 幂等冷迁移老版 vf_history_v2（保留原 Key 作回滚备份，绝不丢历史）
 * - 内置「个人爆款弹药夹」：收藏单条神级画风前缀 / 爆款开头钩子跨项目复用
 */
(function () {
  window.VF = window.VF || {};

  const DB_NAME = 'viralframe_studio_v3';
  const DB_VERSION = 1;
  const LEGACY_HISTORY_KEY = 'vf_history_v2';
  const MIGRATED_FLAG = 'vf_migrated_v3';
  const FALLBACK_HIST_KEY = 'vf_v3_histories_lite';
  const SNIPPETS_KEY = 'vf_v3_snippets';
  const MAX_HISTORIES = 40;

  let backendMode = 'memory'; // 'indexeddb' | 'localstorage' | 'memory'
  let dbPromise = null;
  const memHistories = new Map();
  const memBlobs = new Map();
  let memSnippets = [];

  function safeLSGet(key, fallback = '') {
    try {
      const val = window.localStorage.getItem(key);
      return val === null ? fallback : val;
    } catch {
      return fallback;
    }
  }

  function safeLSSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
      return true;
    } catch {
      return false;
    }
  }

  function safeJsonParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function openIDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('IndexedDB open timeout'));
        }
      }, 2500);

      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains('histories')) {
            const store = db.createObjectStore('histories', { keyPath: 'id' });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains('blobs')) {
            db.createObjectStore('blobs', { keyPath: 'assetId' });
          }
          if (!db.objectStoreNames.contains('snippets')) {
            db.createObjectStore('snippets', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(req.result);
          }
        };
        req.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(req.error || new Error('IndexedDB open failed'));
          }
        };
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      }
    });
    return dbPromise;
  }

  async function idbTx(storeNames, mode, fn) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('IDB tx error'));
      tx.onabort = () => reject(tx.error || new Error('IDB tx abort'));
      try {
        result = fn(tx);
      } catch (err) {
        reject(err);
      }
    });
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function init() {
    try {
      const db = await openIDB();
      // 探测写入能力（防止 Safari/Edge 无痕模式打开成功但写入抛 SecurityError）
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['snippets'], 'readwrite');
        tx.objectStore('snippets').get('__probe__');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      backendMode = 'indexeddb';
      await migrateLegacyIfNeeded();
    } catch {
      const lsOk = safeLSSet('__vf_probe__', '1');
      if (lsOk) {
        try {
          window.localStorage.removeItem('__vf_probe__');
        } catch {
          // ignore
        }
        backendMode = 'localstorage';
        await migrateLegacyIfNeeded();
      } else {
        backendMode = 'memory';
      }
    }
    return { mode: backendMode };
  }

  async function migrateLegacyIfNeeded() {
    if (safeLSGet(MIGRATED_FLAG) === '1') return;
    const raw = safeLSGet(LEGACY_HISTORY_KEY, '');
    if (!raw) {
      safeLSSet(MIGRATED_FLAG, '1');
      return;
    }
    const legacyList = safeJsonParse(raw, []);
    if (!Array.isArray(legacyList) || legacyList.length === 0) {
      safeLSSet(MIGRATED_FLAG, '1');
      return;
    }
    for (const item of legacyList.slice(0, 20)) {
      if (!item || !item.result) continue;
      const id = Number(item.id) || Date.now() + Math.floor(Math.random() * 1000);
      const frames = Array.isArray(item.savedFrames) ? item.savedFrames : [];
      const mode = item.mode === 'live' ? 'live' : 'ai';
      const results = { ai: mode === 'ai' ? item.result : null, live: mode === 'live' ? item.result : null };
      await saveProject({
        id,
        starred: Boolean(item.starred),
        createdAt: id,
        updatedAt: id,
        time: item.time || '',
        activeMode: mode,
        title: String(item.title || '历史拆解存档').slice(0, 48),
        material: String(item.material || ''),
        l0Meta: null,
        results
      }, frames);
    }
    // 故意保留原 vf_history_v2 作为回滚安全网，仅打迁移标记
    safeLSSet(MIGRATED_FLAG, '1');
  }

  function getBackendMode() {
    return backendMode;
  }

  /**
   * 仅更新文本元数据和结果对象，绝不重写二进制帧 blobs
   */
  async function saveProjectMetaOnly(record) {
    if (!record || !record.id) return;
    const clean = {
      id: record.id,
      starred: Boolean(record.starred),
      createdAt: record.createdAt || record.id,
      updatedAt: Date.now(),
      time: record.time || new Date().toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
      activeMode: record.activeMode || 'ai',
      title: String(record.title || '未命名拆解').slice(0, 56),
      material: String(record.material || ''),
      l0Meta: record.l0Meta || null,
      frameRefs: Array.isArray(record.frameRefs) ? record.frameRefs : [],
      thumbAssetId: record.thumbAssetId || '',
      results: record.results || { ai: null, live: null }
    };

    if (backendMode === 'indexeddb') {
      await idbTx(['histories'], 'readwrite', (tx) => {
        tx.objectStore('histories').put(clean);
      });
      return clean;
    }

    if (backendMode === 'localstorage') {
      const list = safeJsonParse(safeLSGet(FALLBACK_HIST_KEY, '[]'), []);
      const idx = list.findIndex((x) => x.id === clean.id);
      if (idx >= 0) list[idx] = clean;
      else list.unshift(clean);
      safeLSSet(FALLBACK_HIST_KEY, JSON.stringify(list.slice(0, 15)));
      return clean;
    }

    memHistories.set(clean.id, clean);
    return clean;
  }

  /**
   * 保存完整项目（元信息 + 全量关键帧分别落入 histories 与 blobs）
   */
  async function saveProject(record, frames = []) {
    const id = record.id || Date.now();
    const frameRefs = [];

    if (Array.isArray(frames) && frames.length > 0) {
      for (let i = 0; i < Math.min(frames.length, 8); i++) {
        const f = frames[i];
        if (!f || !f.dataUrl) continue;
        const assetId = `${id}_f${i}`;
        frameRefs.push({
          assetId,
          timeSec: Number(f.timeSec || 0),
          timeLabel: f.timeLabel || `镜头 ${i + 1}`,
          width: f.width || 0,
          height: f.height || 0,
          metrics: f.metrics || null
        });
        if (backendMode === 'indexeddb') {
          await idbTx(['blobs'], 'readwrite', (tx) => {
            tx.objectStore('blobs').put({ assetId, projectId: id, dataUrl: f.dataUrl });
          });
        } else {
          memBlobs.set(assetId, f.dataUrl);
        }
      }
    }

    const saved = await saveProjectMetaOnly({
      ...record,
      id,
      frameRefs: frameRefs.length ? frameRefs : record.frameRefs || [],
      thumbAssetId: frameRefs[0]?.assetId || record.thumbAssetId || ''
    });

    await pruneOldProjects();
    return saved;
  }

  async function pruneOldProjects() {
    const all = await listProjects();
    if (all.length <= MAX_HISTORIES) return;
    const toDelete = all.filter((x) => !x.starred).slice(MAX_HISTORIES);
    for (const item of toDelete) {
      await deleteProject(item.id);
    }
  }

  async function listProjects() {
    let items = [];
    if (backendMode === 'indexeddb') {
      const db = await openIDB();
      const tx = db.transaction(['histories'], 'readonly');
      items = (await reqToPromise(tx.objectStore('histories').getAll())) || [];
    } else if (backendMode === 'localstorage') {
      items = safeJsonParse(safeLSGet(FALLBACK_HIST_KEY, '[]'), []);
    } else {
      items = Array.from(memHistories.values());
    }

    items.sort((a, b) => {
      if (Boolean(b.starred) !== Boolean(a.starred)) return b.starred ? 1 : -1;
      return (b.updatedAt || b.id || 0) - (a.updatedAt || a.id || 0);
    });
    return items;
  }

  async function getBlobDataUrl(assetId) {
    if (!assetId) return '';
    if (backendMode === 'indexeddb') {
      try {
        const db = await openIDB();
        const tx = db.transaction(['blobs'], 'readonly');
        const row = await reqToPromise(tx.objectStore('blobs').get(assetId));
        return row?.dataUrl || '';
      } catch {
        return '';
      }
    }
    return memBlobs.get(assetId) || '';
  }

  async function loadProjectWithFrames(id) {
    const all = await listProjects();
    const record = all.find((x) => x.id === id);
    if (!record) return null;
    const frames = [];
    for (const ref of record.frameRefs || []) {
      const dataUrl = await getBlobDataUrl(ref.assetId);
      if (dataUrl) {
        frames.push({
          id: ref.assetId,
          timeSec: ref.timeSec || 0,
          timeLabel: ref.timeLabel || '截图',
          width: ref.width || 0,
          height: ref.height || 0,
          metrics: ref.metrics || null,
          dataUrl
        });
      }
    }
    return { record, frames };
  }

  async function deleteProject(id) {
    if (backendMode === 'indexeddb') {
      const all = await listProjects();
      const target = all.find((x) => x.id === id);
      const assetIds = (target?.frameRefs || []).map((r) => r.assetId);
      await idbTx(['histories', 'blobs'], 'readwrite', (tx) => {
        tx.objectStore('histories').delete(id);
        const bStore = tx.objectStore('blobs');
        assetIds.forEach((aid) => bStore.delete(aid));
      });
      return;
    }
    if (backendMode === 'localstorage') {
      const list = safeJsonParse(safeLSGet(FALLBACK_HIST_KEY, '[]'), []).filter((x) => x.id !== id);
      safeLSSet(FALLBACK_HIST_KEY, JSON.stringify(list));
      return;
    }
    memHistories.delete(id);
  }

  async function toggleStar(id) {
    const all = await listProjects();
    const target = all.find((x) => x.id === id);
    if (!target) return null;
    target.starred = !target.starred;
    return saveProjectMetaOnly(target);
  }

  // ==================== 个人爆款弹药夹（收藏复用画风前缀 / 爆款开头钩子） ====================
  async function listSnippets() {
    if (backendMode === 'indexeddb') {
      try {
        const db = await openIDB();
        const tx = db.transaction(['snippets'], 'readonly');
        const rows = (await reqToPromise(tx.objectStore('snippets').getAll())) || [];
        return rows.filter((r) => r.id !== '__probe__').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch {
        return [];
      }
    }
    if (backendMode === 'localstorage') {
      return safeJsonParse(safeLSGet(SNIPPETS_KEY, '[]'), []);
    }
    return memSnippets;
  }

  async function saveSnippet({ type, title, content }) {
    const cleanContent = String(content || '').trim();
    if (!cleanContent) return null;
    const item = {
      id: `snp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: type || 'style', // 'style' | 'hook' | 'prompt'
      title: String(title || '收藏片段').slice(0, 36),
      content: cleanContent,
      createdAt: Date.now()
    };
    if (backendMode === 'indexeddb') {
      await idbTx(['snippets'], 'readwrite', (tx) => tx.objectStore('snippets').put(item));
    } else if (backendMode === 'localstorage') {
      const arr = [item, ...safeJsonParse(safeLSGet(SNIPPETS_KEY, '[]'), [])].slice(0, 60);
      safeLSSet(SNIPPETS_KEY, JSON.stringify(arr));
    } else {
      memSnippets = [item, ...memSnippets].slice(0, 60);
    }
    return item;
  }

  async function deleteSnippet(id) {
    if (backendMode === 'indexeddb') {
      await idbTx(['snippets'], 'readwrite', (tx) => tx.objectStore('snippets').delete(id));
    } else if (backendMode === 'localstorage') {
      const arr = safeJsonParse(safeLSGet(SNIPPETS_KEY, '[]'), []).filter((x) => x.id !== id);
      safeLSSet(SNIPPETS_KEY, JSON.stringify(arr));
    } else {
      memSnippets = memSnippets.filter((x) => x.id !== id);
    }
  }

  async function exportAllBackup() {
    const projects = await listProjects();
    const snippets = await listSnippets();
    return {
      version: '3.0',
      exportedAt: new Date().toISOString(),
      projects,
      snippets
    };
  }

  async function importBackup(payload) {
    let count = 0;
    const list = Array.isArray(payload) ? payload : payload?.projects || [];
    for (const p of list.slice(0, 30)) {
      if (!p || (!p.results && !p.result)) continue;
      const results = p.results || { ai: p.mode === 'ai' ? p.result : null, live: p.mode === 'live' ? p.result : null };
      await saveProjectMetaOnly({
        id: Number(p.id) || Date.now() + count,
        starred: Boolean(p.starred),
        activeMode: p.activeMode || p.mode || 'ai',
        title: p.title || '导入存档',
        material: p.material || '',
        l0Meta: p.l0Meta || null,
        results
      });
      count += 1;
    }
    for (const s of payload?.snippets || []) {
      if (s?.content) await saveSnippet(s);
    }
    return count;
  }

  window.VF.storage = {
    init,
    getBackendMode,
    safeLSGet,
    safeLSSet,
    saveProject,
    saveProjectMetaOnly,
    listProjects,
    getBlobDataUrl,
    loadProjectWithFrames,
    deleteProject,
    toggleStar,
    listSnippets,
    saveSnippet,
    deleteSnippet,
    exportAllBackup,
    importBackup
  };
})();

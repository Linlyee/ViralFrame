# ViralFrame 项目常驻规则（Project Rules & Workflow）

## 1. 项目定位与核心 Prompt 规范
- **项目名称**：ViralFrame（爆款拍摄手法拆解与双路线复刻工作台）
- **GitHub 仓库**：`https://github.com/Linlyee/ViralFrame`
- **所有用户可访问的在线网站（GitHub Pages）**：`https://linlyee.github.io/ViralFrame/`
- **三大核心 Prompt 真相源（Source of Truth）**：
  1. `prompt/fallback-guard.md`：异常与低信息输入兜底规则（拦截空输入、测试字符、`<10字`无线索输入、纯链接及无关内容，输出 3 点引导并指向 3 个预设样例）。
  2. `prompt/analyze-technique.md`：爆款拍摄手法拆解与缺口标注（输出 4 点：内容形态判断、开篇钩子与留存节奏、镜头与视听手法、核心看点与信息缺口，严格区分“原片已知事实”与“推测/待确认”）。
  3. `prompt/reproduce-plan.md`：双路线复刻执行方案（严格按 `实拍路线` 或 `AI 生成路线` + `补充条件` 输出：一、复刻执行方案；二、差异化改写切入点；三、实操微调提醒）。
- 任何时候用户修改了 `prompt/*.md`，必须同步更新前端 `js/prompts.js` 与拆解逻辑，保证网页表现与 Prompt 文档 100% 一致。

## 2. 版本存档与 GitHub 同步铁律（Version Archive & GitHub Sync）
**重要原则：本地迭代期间先不发 GitHub，只有当用户明确下达“发 GitHub / 上传更新”指令时，才执行存档与 GitHub 推送！**
每当用户明确要求发布/上传 GitHub 时，执行以下流程：
1. **本地版本存档**：
   - 在 `CHANGELOG.md` 中新增版本号（如 `v1.0.0`、`v1.1.0`）、日期、核心功能变更记录；
   - 在 `versions/` 目录下保存当前版本的快照记录说明（如 `versions/v1.0.0.md`），方便随时回溯。
2. **GitHub 代码与 Tag 同步**：
   - 提交所有变更到 Git，创建对应的版本标签（`git tag vX.Y.Z`），并推送到远端仓库 `https://github.com/Linlyee/ViralFrame`（`git push origin main --tags`）。
3. **确保所有人可直接在线使用网站**：
   - 保持 `.github/workflows/deploy-pages.yml` 自动部署工作流始终有效，推送到 `main` 分支后自动更新 `https://linlyee.github.io/ViralFrame/`；
   - `README.md` 顶部必须始终保留醒目的 **「🌐 在线立即使用 ViralFrame（无需安装）」** 入口按钮与链接，让任何点进 GitHub 的用户一键打开就能用。

## 3. 前端视觉与交互规范（Fun, Convenient, Interactive Light-First UI）
1. **默认亮色高质感主基调（Light-First High-Craft）**：
   - 默认采用温润冷瓷白背景（`#F7F8FB`）配纯白毛玻璃卡片（`#FFFFFF`）、细腻高光边框与柔和阴影；
   - AI 提示词块与代码指令区采用深邃暗色内嵌容器（`#090B10`）凸显对比度；
   - 顶部提供 `☀ 亮色 / ☾ 暗色` 一键切换与 `中 / EN` 双语视觉标签。
2. **趣味互动背景板（Interactive Director's Canvas）**：
   - 底层 Canvas 提供鼠标磁性点阵网格、漂浮取景框、点击快门对焦涟漪，以及随“实拍路线（琥珀胶片金）/ AI 生成路线（极光紫）”自动变色的环境流光；
   - 顶部提供 `✨ 背景互动` 开关，兼顾趣味互动与专注阅读。
3. **极致便捷交互**：
   - 一键装填 3 个官方预设样例（`口播干货`、`无出镜操作/演示`、`图文/混剪`）+ 1 个异常兜底测试样例；
   - 乐高式点击选择补充条件胶囊（`手机拍`、`不露脸`、`单人`、`偏口语` 等）；
   - 结果区支持“实拍路线 / AI 生成路线”秒级无缝热切换、分镜“卡片视图 / 表格视图”切换、单镜头一键复制与整份报告 Markdown 导出。

## 4. 小白友好沟通原则（Beginner-Friendly Communication）
- 用户自述为技术小白，当用户用日常大白话描述需求（如“不好看”、“加个按钮”、“背景动起来”、“改得顺手一点”）时，不要抛晦涩的技术黑话，主动将用户的想法转化为具体好看的交互并直接落地，最后用通俗的“改了哪里 + 怎么体验 + 下一步可以怎么说”向用户汇报。

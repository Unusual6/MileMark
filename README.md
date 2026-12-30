# MileMark · 每一步，都算数

一款移动端优先的运动打卡与里程碑记录应用，覆盖 **游泳、滑雪、引体向上、徒步** 四项核心训练，并支持自定义运动类型。以可安装的 PWA 形式交付，在手机上添加到主屏幕后即可像原生 App 一样全屏、离线使用。

> 在线体验：<https://unusual6.github.io/MileMark/>

## 功能亮点

- **运动打卡**：4 个预设项目各有差异化字段，并支持自定义运动类型（最多 12 个，可选图标、颜色与记录方式：距离 / 次数 / 时长；已有训练记录的自定义项目不可删除）；打卡表单长按运动类型标签可进入排序模式，拖拽调整顺序（如把引体向上放到第一位），排序会同步到打卡默认选中、首页快捷开练、记录筛选与 PB 卡片顺序
  - 游泳：米数 + 泳姿 → 自动计算每 100 米配速
  - 滑雪：距离 + 最高速度 + 垂直落差 + 雪场
  - 引体向上：按组输入每组次数（可增删组），自动汇总本次总量并实时显示当日总量；可选择动作类型「引体向上」或「双力臂」（分别统计当日总量），记录标题、卡片与详情会区分显示
  - 徒步：距离 + 时长 + 累计爬升 → 自动计算配速与消耗
  - 每条记录可标记训练感受（轻松 / 畅快 / 突破 / 燃尽）与 140 字笔记
  - 旧版本留下的跑步 / 骑行记录仍会正常显示与统计，但不再提供新的打卡入口
- **运动里程碑**：27 枚自动解锁徽章
  - 坚持 6 枚、游泳 6 枚、滑雪 6 枚、引体 6 枚、徒步 3 枚
  - 青铜 / 白银 / 黄金 / 钻石 / 特别五档品质
  - 5 个等级：初行者 → 进阶者 → 挑战者 → 突破者 → 传奇
  - 「即将解锁」按完成度排序推荐下一批目标
  - 解锁瞬间触发彩带庆祝弹层；徽章详情展示实时进度与解锁日期（按训练时间回放计算）
- **首页**：本周节奏进度环、连续打卡天数、下一座里程碑、今日打卡、快捷开练
- **记录**：按运动筛选、个人最好成绩（PB）窗口与按月分组记录列表。PB 窗口为每个运动展示最佳成绩卡片（如游泳最远距离 / 最快配速 / 最长时长、滑雪最高速度 / 最远距离 / 最大落差、引体当天总容量 / 单组最多、双力臂当天总容量 / 双力臂单组、徒步最远距离 / 最大爬升 / 最长时长，自定义运动按记录方式展示对应指标），标注达成日期，暂无记录时显示占位；当天有多条引体记录时合并计算当天总容量，旧记录无每组明细时按平均估算单组；每日分组标题显示当天引体 / 双力臂总量；筛选单个运动时仅展示该运动，支持详情查看、编辑与删除
- **我的**：GitHub 头像与 @用户名 / ID 展示，个人名片单行小标签展示打卡次数 / 活跃天数 / 累计时长；训练热力图紧随名片（自动向前扩展到最早打卡并可横向滚动，每格最多显示 3 种运动类型图标；点击单日下方展示当日总次数、总距离、总时长、估算消耗与分项目明细（如「12月25日 周五 · 引体向上 · 50 个 · 18 分钟」））；运动分布环图与各项目累计二合一（同一卡片展示占比环图、各项目打卡次数、时长、累计成绩与占比）；近 6 个月柱状图、自定义运动管理
- **运动海报**：把累计数据（打卡次数、累计时长）、运动 PB（各项目主 PB 与分项摘要）、项目分布、近 26 周热力图与当前连续天数绘制成 1080×1440 高清海报，可保存 PNG 或调起系统分享（Web Share）
- **云端同步**：使用 GitHub 账号一键登录（或 Fine-grained Token 高级方式），把数据备份到自己的 GitHub 私有仓库，自动创建私有仓库，多设备逐条合并、删除同步，登录账号的用户 ID、头像与昵称也会随云端文件同步，打卡后自动防抖同步、定时拉取与失败自动重试，零成本
- **数据管理**：每周目标调整、昵称编辑、运动海报导出、JSON 导出 / 导入（严格校验）、示例数据、清空数据
- **首次引导**：设置昵称、常练项目与每周目标，或一键载入示例数据（67 条记录、解锁 17 枚徽章）
- **离线与安装**：Web App Manifest + Service Worker，支持添加到主屏幕

## 技术栈

- React 19 + TypeScript 7 + Vite 8
- 纯手写 CSS 设计系统（墨蓝黑底 + 荧光青柠品牌色 + 各运动专属色），无 UI 框架
- 全部图表（进度环、环图、柱状图、热力图）为手写 SVG / CSS；运动海报为手写 Canvas 2D 绘制，无第三方绘图库
- 状态管理：`useSyncExternalStore` + localStorage（key：`milemark-state-v1`、`milemark-cloud-v1`）
- 图标：lucide-react；字体：Noto Sans SC Variable + Barlow Condensed（随应用本地打包，离线可用）
- 单元测试：Vitest

## 快速开始

```bash
npm install
npm run dev        # 本地开发，默认 http://localhost:5173
npm run build      # 类型检查 + 生产构建，输出到 dist/
npm run preview    # 预览生产构建
npm test           # 运行单元测试
```

> 仓库内置 `.npmrc` 指向 npmmirror 镜像源，如网络环境不同可自行调整或删除。

## 部署到 GitHub Pages

项目通过 GitHub Actions 自动发布到 GitHub Pages（工作流：`.github/workflows/deploy.yml`）：

- 每次向 `main` 分支 push 源代码，都会自动执行「安装依赖 → 单元测试 → 构建 → 上传并发布」；也可以在仓库 Actions 页面手动运行 `Deploy to GitHub Pages`。
- 线上地址：<https://unusual6.github.io/MileMark/>
- **首次启用**：在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**（仅需设置一次）。之后所有 push 到 `main` 的更新都会自动发布到线上。

构建使用 Vite 相对路径（`base: './'`），Manifest 与 Service Worker 也均使用相对路径，因此可直接运行在 `/<仓库名>/` 子路径下。

若已配置 GitHub 账号一键登录，可在仓库 **Settings → Secrets and variables → Actions → Variables** 中设置 `VITE_GITHUB_CLIENT_ID` 与 `VITE_OAUTH_PROXY_URL`，构建时自动注入（详见下文云同步与 [`worker/README.md`](worker/README.md)）。

## 安装到手机

1. 打开线上地址 <https://unusual6.github.io/MileMark/>（或运行 `npm run preview -- --host` 局域网临时体验）。
2. 手机浏览器打开后：
   - **iOS Safari**：分享 → 添加到主屏幕
   - **Android Chrome**：菜单 → 安装应用 / 添加到主屏幕
3. 安装后以独立窗口全屏运行，Service Worker 缓存应用外壳与静态资源，断网也能打开与记录。

### 打包为原生 App（可选）

本项目是标准静态站点，可直接用 [Capacitor](https://capacitorjs.com/) 封装为 iOS / Android 安装包：

```bash
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap init MileMark com.example.milemark --web-dir dist
npm run build
npx cap add ios && npx cap add android
npx cap sync
```

## 云端同步（GitHub 私有仓库）

本地存储可能因清理浏览器数据或更换设备而丢失。MileMark 内置了零成本的云同步：数据以 JSON 文件保存到**你自己的 GitHub 私有仓库**，多设备打卡会按记录逐条合并，删除也会同步。

### 方式一：GitHub 账号一键登录（推荐）

1. 进入 **我的 → 设置 → 云端同步**，点击「使用 GitHub 账号登录」。
2. 在 GitHub 授权页确认授权（OAuth App 只能申请仓库级别的 `repo` 授权，仅用于创建并读写私有同步仓库）。
3. 授权后会自动回到 MileMark，识别你的账号，查找（或自动创建）私有仓库 `milemark-data` 并完成首次合并同步；之后每次打卡自动同步。

> 一键登录需要一个免费的 Cloudflare Worker 代理来完成 OAuth 换令牌（GitHub 不允许纯前端直接换取 token）。部署与配置步骤见 [`worker/README.md`](worker/README.md)；未配置代理时，界面会自动只显示下方的 Fine-grained Token 方式。

### 方式二：Fine-grained Token（高级备选）

已有私有仓库或希望使用细粒度 Token 时，可展开「改用 Fine-grained Token 连接（高级）」：

1. 在 GitHub 新建一个**私有仓库**（如 `milemark-data`），勾选 **Add a README file** 初始化 `main` 分支。
2. 生成一个 **Fine-grained personal access token**（<https://github.com/settings/personal-access-tokens/new>）：
   - **Repository access**：Only select repositories → 只选刚建的私有仓库
   - **Permissions → Repository permissions → Contents**：Read and write
   - 建议设置较短的有效期，过期后重新生成并在 App 中断开重连即可。
3. 在 App 中进入 **我的 → 设置 → 云端同步**，填写 GitHub 用户名、仓库名、分支（默认 `main`）、同步文件路径（默认 `milemark-state.json`）与 Token，点击「连接并同步」。

### 同步机制

- **首次连接**：拉取云端文件并与本机数据合并，再把合并结果写回仓库；如果仓库里还没有同步文件则直接创建。
- **自动建仓库**：账号登录时如果还没有 `milemark-data` 私有仓库会自动创建；若同名仓库是公开仓库则会拒绝使用，避免训练数据泄露。
- **自动同步**：每次打卡、编辑、删除或修改资料后约 2.5 秒自动同步；恢复网络、从后台回到页面或窗口重新聚焦时自动拉取合并；页面保持打开时每 60 秒静默拉取一次，多设备改动最迟约 1 分钟同步到本机。连接后无需手动点击「立即同步」。
- **失败重试**：遇到网络抖动、限流或 GitHub 服务端错误时，按 15 秒起倍增的退避自动重试（最长间隔 2 分钟），成功后恢复正常；凭证失效、权限或数据格式问题不会盲目重试。
- **多设备合并**：每条记录按 `updatedAt` 保留较新版本，资料按 `profileUpdatedAt` 保留较新版本，账号信息（GitHub 用户 ID、头像、昵称）按 `updatedAt` 取较新一方、一方缺失时保留另一方；删除会写入删除墓碑并同步到其他设备。若仅一方有改动，则直接采用该方结果。
- **冲突处理**：写入时若云端已被其他设备更新（409），会自动重新拉取、合并后重试一次；若请求期间本机又有改动，会在下一轮补同步，不覆盖新数据。
- **错误保护**：云端文件不是有效 JSON 或不是 MileMark 同步数据时会停止同步，避免覆盖；账号登录后若首次同步失败会保留登录状态并提示错误，会继续自动重试（也可点「立即同步」手动重试），无需重新登录。
- **安全**：Token 与登录凭证只保存在本机浏览器的 localStorage（`milemark-cloud-v1`）；点击「断开」仅停止同步并删除本机凭证，本机与云端数据都会保留。使用账号登录时，可在 GitHub 的 <https://github.com/settings/applications> 中彻底撤销 MileMark 的授权；使用 Token 时可在 GitHub 撤销 Token。

## 数据与隐私

- 默认情况下，所有训练记录与个人设置仅保存在本机浏览器的 localStorage 中，不会上传到任何服务器。
- 开启「云端同步」后，数据只会在浏览器与**你自己的 GitHub 私有仓库**之间直接传输，登录凭证仅保存在本机；使用 GitHub 账号登录时，OAuth 代理只负责用一次性授权码换取令牌，不保存任何训练数据；请勿在公共设备上保存凭证。
- 「我的 → 导出运动海报」会在本机用 Canvas 把累计数据、运动 PB、项目分布与近 26 周热力图 绘制成 1080×1440 海报图片（不上传任何数据），可保存 PNG 或调起系统分享；海报页内仍可「导出 JSON 数据备份」（包含同步时间戳与删除墓碑）；「导入数据」会先校验并跳过非法或未来日期的数据。
- 示例数据以「今天」为基准动态生成，任意日期打开都能看到完整的热力图、月趋势与里程碑进度。

## 目录结构

```
.github/workflows/deploy.yml  GitHub Pages 自动部署工作流
public/                  PWA 清单、Service Worker、应用图标与 favicon
scripts/gen_icons.py     应用图标生成脚本（PIL）
worker/                  GitHub OAuth 登录代理（Cloudflare Worker）与部署说明
src/
  types.ts               数据模型
  data/
    sports.ts            预设运动与自定义运动配置、配速 / 消耗估算与展示逻辑
    badges.ts            27 枚徽章、等级与解锁日期回放算法
    demo.ts              示例数据（相对今天生成 67 条记录）
  lib/
    date.ts              本地日期工具（YYYY-MM-DD）
    format.ts            数字 / 配速格式化
    stats.ts             统计、连续天数、月度序列与热力图数据
    pb.ts                各运动个人最好成绩（PB）计算
    sync.ts              云同步合并算法（LWW + 删除墓碑）与云文件封装
    github.ts            GitHub Contents API 客户端（读写私有仓库 JSON）
    oauth.ts             GitHub OAuth 客户端：授权跳转、换码、读账号、自动建私有仓库
    oauthConfig.ts       OAuth Client ID 与代理地址配置
    poster.ts            运动海报数据模型与 1080×1440 Canvas 绘制
  store/
    useAppState.ts       全局状态、持久化、导入导出校验
    cloudSync.ts         云同步引擎：配置、拉取合并推送、自动防抖同步
    githubLogin.ts       GitHub 登录回调处理（换码 → 同步 → 结果提示）
  components/            弹层、徽章、图表、打卡表单、记录卡片、引导、云同步与海报弹层等
  pages/                 首页 / 记录 / 里程碑 / 我的
  styles/                设计系统与页面样式
```

## 测试

`npm test` 覆盖日期工具、统计与连续天数算法、热力图自动扩展与每格运动图标（每日上限 3 种）、未填时长的打卡日按最浅活跃等级展示、单日关键数据汇总（总次数 / 总距离 / 总时长 / 消耗与分项目明细）、各运动 PB 计算与占位（引体按单组最多与当天总容量分开统计、同日多条合并、旧记录按平均估算、双力臂独立统计、平手取更早日期）、27 枚徽章定义与示例数据解锁结果（17 枚、Lv.4 突破者、下一里程碑顺序）、解锁日期回放、等级边界、预设与自定义运动配置及自定义排序、双力臂标题与详情、引体按组明细（每组次数、单组最多、当日总量）的展示与单组估算，以及全局状态的增删改、自定义运动校验、运动排序（setSportOrder 校验补全 / 导出导入 / 删除自定义同步移除 / 重新引导重置）、双力臂动作类型与引体每组明细读写、导入导出与规范化、账号信息（用户 ID / 头像）读写与导入导出校验、云同步合并算法（含运动排序、动作类型与每组明细差异）、GitHub API 客户端、同步引擎（首次连接、合并、冲突重试、失败回滚、账号信息同步）、GitHub 账号登录（授权地址、代理换码与错误映射、自动建私有仓库、回调校验与登录提示）、运动海报模型（含运动 PB 卡片与版式）与 Canvas 绘制流程等 178 个用例。

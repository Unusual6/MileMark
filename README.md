# MileMark · 每一步，都算数

一款移动端优先的运动打卡与里程碑记录应用，覆盖 **跑步、游泳、滑雪、引体向上** 四项核心训练，并支持骑行与徒步。以可安装的 PWA 形式交付，在手机上添加到主屏幕后即可像原生 App 一样全屏、离线使用。

> 在线体验：<https://unusual6.github.io/MileMark/>

## 功能亮点

- **运动打卡**：6 个项目各有差异化字段
  - 跑步 / 徒步：距离 + 时长 → 自动计算配速与消耗
  - 游泳：米数 + 泳姿 → 自动计算每 100 米配速
  - 滑雪：距离 + 最高速度 + 垂直落差 + 雪场
  - 引体向上：总次数 + 组数 → 自动计算每组平均
  - 骑行：距离 + 时长 + 累计爬升
  - 每条记录可标记训练感受（轻松 / 畅快 / 突破 / 燃尽）与 140 字笔记
- **运动里程碑**：36 枚自动解锁徽章
  - 坚持 6 枚、跑步 6 枚、游泳 6 枚、滑雪 6 枚、引体 6 枚、骑行 3 枚、徒步 3 枚
  - 青铜 / 白银 / 黄金 / 钻石 / 特别五档品质
  - 5 个等级：初行者 → 进阶者 → 挑战者 → 突破者 → 传奇
  - 「即将解锁」按完成度排序推荐下一批目标
  - 解锁瞬间触发彩带庆祝弹层；徽章详情展示实时进度与解锁日期（按训练时间回放计算）
- **首页**：本周节奏进度环、连续打卡天数、下一座里程碑、今日打卡、快捷开练
- **记录**：按月分组、按项目筛选、月度概览，支持详情查看、编辑与删除
- **我的**：累计数据、项目分布环图、近 6 个月柱状图、18 周训练热力图、各项目累计
- **数据管理**：每周目标调整、昵称编辑、JSON 导出 / 导入（严格校验）、示例数据、清空数据
- **首次引导**：设置昵称、常练项目与每周目标，或一键载入示例数据（67 条记录、解锁 19 枚徽章）
- **离线与安装**：Web App Manifest + Service Worker，支持添加到主屏幕

## 技术栈

- React 19 + TypeScript 7 + Vite 8
- 纯手写 CSS 设计系统（墨蓝黑底 + 荧光青柠品牌色 + 各运动专属色），无 UI 框架
- 全部图表（进度环、环图、柱状图、热力图）为手写 SVG / CSS
- 状态管理：`useSyncExternalStore` + localStorage（key：`milemark-state-v1`）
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

## 数据与隐私

- 所有训练记录与个人设置仅保存在本机浏览器的 localStorage 中，不会上传到任何服务器。
- 「我的 → 导出数据」可下载 JSON 备份；「导入数据」会先校验并跳过非法或未来日期的数据。
- 示例数据以「今天」为基准动态生成，任意日期打开都能看到完整的热力图、月趋势与里程碑进度。

## 目录结构

```
.github/workflows/deploy.yml  GitHub Pages 自动部署工作流
public/                  PWA 清单、Service Worker、应用图标与 favicon
scripts/gen_icons.py     应用图标生成脚本（PIL）
src/
  types.ts               数据模型
  data/
    sports.ts            6 个运动项目配置、配速 / 消耗估算与展示逻辑
    badges.ts            36 枚徽章、等级与解锁日期回放算法
    demo.ts              示例数据（相对今天生成 67 条记录）
  lib/
    date.ts              本地日期工具（YYYY-MM-DD）
    format.ts            数字 / 配速格式化
    stats.ts             统计、连续天数、月度序列与热力图数据
  store/useAppState.ts   全局状态、持久化、导入导出校验
  components/            弹层、徽章、图表、打卡表单、记录卡片、引导等
  pages/                 首页 / 记录 / 里程碑 / 我的
  styles/                设计系统与页面样式
```

## 测试

`npm test` 覆盖日期工具、统计与连续天数算法、36 枚徽章定义与示例数据解锁结果（19 枚、Lv.3 挑战者、下一里程碑顺序）、解锁日期回放、等级边界，以及全局状态的增删改、导入导出校验等 25 个用例。

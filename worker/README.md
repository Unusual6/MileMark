# MileMark GitHub OAuth 登录代理（Cloudflare Worker）

MileMark 是纯静态站点，而 GitHub OAuth 在「用授权码换 access_token」这一步必须携带 OAuth App 的 `client_secret`，不能放在前端代码里。这个 Worker 负责：

1. 接收前端传来的**一次性授权码** `code`（仅有效一次）；
2. 在服务端用 `client_secret` 向 GitHub 换取 `access_token`；
3. 把 `access_token` 返回给前端（前端随后直接调用 `api.github.com` 读取账号、创建私有仓库并同步数据）。

`client_secret` 只保存在 Cloudflare Worker Secret 中，不会出现在前端代码、浏览器或响应里。Cloudflare Workers 免费套餐每天 10 万次请求，个人使用完全足够。

## 目录文件

- `oauth-proxy.js`：Worker 入口代码（ES Module 格式）
- `wrangler.toml`：Wrangler 部署配置（含 `ALLOWED_ORIGINS` 白名单）

## 第一步：注册 GitHub OAuth App

1. 打开 <https://github.com/settings/developers> → **OAuth Apps** → **New OAuth App**。
2. 填写：
   - **Application name**：`MileMark`
   - **Homepage URL**：`https://unusual6.github.io/MileMark/`
   - **Authorization callback URL**：`https://unusual6.github.io/MileMark/`（必须与线上页面地址完全一致，含末尾 `/`）
3. 点击 **Register application**。
4. 在应用详情页记下 **Client ID**，点击 **Generate a new client secret** 生成并记下 **Client Secret**（只显示一次）。

> 需要本地联调时，可以再注册一个测试用 OAuth App，把回调地址改为 `http://localhost:5173/`（或实际开发端口），并在 Worker 的 `ALLOWED_ORIGINS` 中包含对应来源。

## 第二步：部署 Worker

### 方式 A：Wrangler CLI（推荐）

```bash
cd worker
npx wrangler login            # 首次使用需在浏览器授权 Cloudflare 账号
npx wrangler deploy           # 部署，输出 https://milemark-oauth.<你的子域>.workers.dev
npx wrangler secret put GITHUB_CLIENT_SECRET
```

`GITHUB_CLIENT_ID` 与 `ALLOWED_ORIGINS` 已写入 `wrangler.toml` 的 `[vars]`（均为公开信息），无需再手动配置，只需设置 Secret `GITHUB_CLIENT_SECRET`。

`wrangler.toml` 里 `ALLOWED_ORIGINS` 默认已包含线上地址与本地常用端口：

```
ALLOWED_ORIGINS = "https://unusual6.github.io,http://localhost:5173,http://localhost:4173"
```

如需增删来源，直接修改 `wrangler.toml` 后重新 `npx wrangler deploy`（或在 Cloudflare Dashboard 中修改同名变量）。

### 方式 B：Cloudflare Dashboard 粘贴代码（无需安装工具）

1. 登录 <https://dash.cloudflare.com/> → **Workers & Pages** → **Create** → **Create Worker**（注意是 Worker，不是 Pages）。
2. 命名 `milemark-oauth`，部署后用编辑器打开代码，把 `oauth-proxy.js` 的全部内容粘贴进去并再次部署。
3. 进入该 Worker 的 **Settings → Variables and Secrets**，添加：
   - `GITHUB_CLIENT_ID`（Text）：`Ov23liHtEMKmMj6F3Snl`
   - `GITHUB_CLIENT_SECRET`（类型选 **Secret**）：OAuth App 的 Client Secret
   - `ALLOWED_ORIGINS`（Text）：`https://unusual6.github.io,http://localhost:5173,http://localhost:4173`

部署完成后记下 Worker 地址，形如 `https://milemark-oauth.<你的子域>.workers.dev`。

### 方式 C：绑定 Git 仓库自动部署（Workers Builds，可选）

绑定仓库只是让每次 push 时自动重新部署 Worker，并不是必需的；若使用需注意：

- Worker 名称必须与 `wrangler.toml` 中的 `name = "milemark-oauth"` 一致，否则构建失败。
- **Settings → Build → Root directory** 填 `worker`（Worker 代码在仓库子目录），Build command 留空，Deploy command 用默认的 `npx wrangler deploy`。
- 运行时变量和密钥在 Worker → **Settings → Variables and Secrets** 添加；**不是** Settings → Build 里的「Build variables and secrets」（那个只在构建阶段可用，Worker 运行时读不到）。
- `GITHUB_CLIENT_ID` 与 `ALLOWED_ORIGINS` 已在 `wrangler.toml` 的 `[vars]` 中，部署时自动生效；只需在面板添加一个 **Secret**：`GITHUB_CLIENT_SECRET`（Secret 不会被 `wrangler deploy` 覆盖）。

### 验证代理

在浏览器或终端访问 `https://<Worker 地址>/health`，返回 `{"ok":true,"service":"milemark-oauth-proxy"}` 即部署成功。

## 第三步：配置前端

任选其一：

- **直接写入默认值（最简单）**：编辑 `src/lib/oauthConfig.ts`，填入
  ```ts
  const DEFAULT_CLIENT_ID = '你的 Client ID';
  const DEFAULT_PROXY_URL = 'https://milemark-oauth.<你的子域>.workers.dev';
  ```
- **使用仓库 Actions Variables**：进入 GitHub 仓库 **Settings → Secrets and variables → Actions → Variables**，新建：
  - `VITE_GITHUB_CLIENT_ID`：OAuth App 的 Client ID
  - `VITE_OAUTH_PROXY_URL`：Worker 地址（不要以 `/` 结尾）

  部署工作流 `.github/workflows/deploy.yml` 会在构建时注入这两个变量（未设置时回退到源码内置默认值）。仓库当前已内置线上配置，通常无需额外设置；只有显式把变量置空，才会隐藏一键登录卡片、回退到 Fine-grained Token 方式。

本地开发时，可在项目根目录创建 `.env.local`（已被 `.gitignore` 忽略）：

```
VITE_GITHUB_CLIENT_ID=你的 Client ID
VITE_OAUTH_PROXY_URL=https://milemark-oauth.<你的子域>.workers.dev
```

## 接口说明

| 请求 | 说明 |
| --- | --- |
| `GET /` 或 `GET /health` | 健康检查，返回 `{ "ok": true, "service": "milemark-oauth-proxy" }` |
| `POST /exchange` | 请求体 `{ "code": "...", "redirect_uri": "..." }`；成功返回 `{ access_token, token_type, scope }`，失败返回 `{ error, error_description }` |
| `OPTIONS *` | CORS 预检，仅允许白名单中的 Origin |

校验规则：

- 请求的 `Origin` 必须在 `ALLOWED_ORIGINS` 白名单中，否则返回 403 `origin_not_allowed`；CORS 响应头仅对白名单来源下发。
- `redirect_uri` 的 origin 也必须在白名单中，防止被利用做开放跳转。
- 所有响应带 `Cache-Control: no-store`，不缓存任何令牌。
- 错误只透传 GitHub 的 `error` / `error_description`，不会泄露 `client_secret`。

## 安全说明

- `client_secret` 仅存放在 Worker Secret，不要提交到仓库，也不要写进 `wrangler.toml`（`worker/.wrangler` 与 `worker/.dev.vars` 已加入 `.gitignore`）。
- OAuth App 只能申请 `repo` 范围（GitHub 未提供更细的 OAuth 权限），MileMark 只用它来读取账号名、创建/读写私有同步仓库。
- 换取到的 `access_token` 仅保存在用户浏览器的 localStorage（`milemark-cloud-v1`）；在 App 中「断开」会删除本机凭证，彻底撤销授权请到 <https://github.com/settings/applications> 移除 MileMark。
- 如需轮换密钥：在 GitHub OAuth App 页面重新生成 Client Secret，然后重新执行 `npx wrangler secret put GITHUB_CLIENT_SECRET`（或 Dashboard 更新 Secret）即可，无需重新部署代码。

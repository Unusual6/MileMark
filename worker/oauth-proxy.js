/**
 * MileMark GitHub OAuth 登录代理（Cloudflare Worker）
 *
 * 作用：用 GitHub OAuth App 的 client_secret 在服务端把一次性授权码兑换成
 * access_token，返回给 MileMark 静态站点。client_secret 只保存在 Worker Secret 中，
 * 不会出现在前端代码或响应里。
 *
 * 环境变量：
 *   GITHUB_CLIENT_ID     GitHub OAuth App 的 Client ID（Secret 或 Var 均可）
 *   GITHUB_CLIENT_SECRET GitHub OAuth App 的 Client Secret（必须设为 Secret）
 *   ALLOWED_ORIGINS      允许调用代理的前端来源，逗号分隔，如
 *                        "https://unusual6.github.io,http://localhost:5173"
 *
 * 路由：
 *   GET  / 或 /health   健康检查
 *   POST /exchange      请求体 { code, redirect_uri } → 返回 { access_token, scope, token_type }
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = allowedOrigins(env);
    const allowedOrigin = allowed.includes(origin) ? origin : null;

    const corsHeaders = allowedOrigin
      ? {
          'Access-Control-Allow-Origin': allowedOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        }
      : { Vary: 'Origin' };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: allowedOrigin ? 204 : 403, headers: corsHeaders });
    }

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return json({ ok: true, service: 'milemark-oauth-proxy' }, 200, corsHeaders);
    }

    if (request.method !== 'POST' || url.pathname !== '/exchange') {
      return json({ error: 'not_found', error_description: 'Not found' }, 404, corsHeaders);
    }

    if (!allowedOrigin) {
      return json(
        { error: 'origin_not_allowed', error_description: 'Origin not allowed' },
        403,
        corsHeaders,
      );
    }

    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return json(
        { error: 'proxy_not_configured', error_description: 'OAuth proxy is not configured' },
        500,
        corsHeaders,
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid_request', error_description: 'Invalid JSON body' }, 400, corsHeaders);
    }

    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const redirectUri = typeof body?.redirect_uri === 'string' ? body.redirect_uri.trim() : '';
    if (!code || code.length > 256 || !redirectUri || redirectUri.length > 512) {
      return json(
        { error: 'invalid_request', error_description: 'Missing code or redirect_uri' },
        400,
        corsHeaders,
      );
    }
    try {
      if (!allowed.includes(new URL(redirectUri).origin)) {
        return json(
          { error: 'invalid_request', error_description: 'redirect_uri origin not allowed' },
          400,
          corsHeaders,
        );
      }
    } catch {
      return json({ error: 'invalid_request', error_description: 'Invalid redirect_uri' }, 400, corsHeaders);
    }

    let githubRes;
    try {
      githubRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: redirectUri,
        }),
      });
    } catch {
      return json(
        { error: 'github_unreachable', error_description: 'Failed to reach GitHub' },
        502,
        corsHeaders,
      );
    }

    let data;
    try {
      data = await githubRes.json();
    } catch {
      return json(
        { error: 'github_bad_response', error_description: 'Unexpected response from GitHub' },
        502,
        corsHeaders,
      );
    }

    if (data && typeof data.error === 'string') {
      return json(
        {
          error: data.error,
          error_description:
            typeof data.error_description === 'string' ? data.error_description : undefined,
        },
        400,
        corsHeaders,
      );
    }
    if (!githubRes.ok || !data || typeof data.access_token !== 'string') {
      return json(
        { error: 'github_error', error_description: 'Token exchange failed' },
        502,
        corsHeaders,
      );
    }

    return json(
      {
        access_token: data.access_token,
        token_type: typeof data.token_type === 'string' ? data.token_type : 'bearer',
        scope: typeof data.scope === 'string' ? data.scope : '',
      },
      200,
      corsHeaders,
    );
  },
};

function allowedOrigins(env) {
  const raw = typeof env.ALLOWED_ORIGINS === 'string' ? env.ALLOWED_ORIGINS : '';
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

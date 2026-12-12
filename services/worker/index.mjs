import { Hono } from 'hono';
import { createHash } from 'node:crypto';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createAuth } from '../backend/src/http/middleware/auth.ts';
import { registerAppsRoutes } from '../backend/src/http/routes/apps.ts';
import { registerAuthRoutes } from '../backend/src/http/routes/auth.ts';
import { registerInboundRoutes } from '../backend/src/http/routes/inbound.ts';
import { registerSchemaRoutes } from '../backend/src/http/routes/schema.ts';
import { registerSubmissionsRoutes } from '../backend/src/http/routes/submissions.ts';
import { checkLoginLimit, createRepositories } from './repositories.mjs';

const SUBMIT = '/api/submit';
const SUBMIT_PREFIX = '/api/submit/';
const isSubmitPath = (path) => path.startsWith(SUBMIT_PREFIX);
const LOGIN = '/api/auth/login';

// The shared route handlers use this subset of Fastify's request and reply API.
function mountRoutes(app, services) {
  function register(method) {
    return (path, options, handler) => {
      app.on(method, path, async (c) => {
        let response;
        let status = 200;
        const reply = {
          status(code) { status = code; return this; },
          header(name, value) { c.header(name, value); return this; },
          setCookie(name, value, attributes) { setCookie(c, name, value, attributes); },
          clearCookie(name, attributes) { deleteCookie(c, name, attributes); },
          send(data) {
            response = data === undefined ? c.body(null, status) : c.json(data, status);
            return response;
          },
        };
        const request = {
          params: c.req.param(),
          query: c.req.query(),
          headers: c.req.header(),
          cookies: getCookie(c),
          ip: c.get('clientIp'),
        };

        for (const preHandler of options?.preHandler ?? []) {
          await preHandler(request, reply);
          if (response) return response;
        }

        if (['POST', 'PUT', 'DELETE'].includes(method) && c.req.raw.body) {
          const contentType = c.req.header('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
          if (contentType === 'application/json') {
            try {
              request.body = await c.req.json();
            } catch {
              return c.json({ error: 'Invalid JSON body' }, 400);
            }
          } else if (contentType === 'text/plain') {
            request.body = await c.req.text();
          } else if ((await c.req.text()).length > 0) {
            return c.json({ error: 'Unsupported content type' }, 415);
          }
        }

        const result = await (handler ?? options)(request, reply);
        return response ?? c.json(result);
      });
    };
  }

  const router = {
    get: register('GET'),
    post: register('POST'),
    put: register('PUT'),
    delete: register('DELETE'),
    options: register('OPTIONS'),
  };

  registerAuthRoutes(router, services);
  registerAppsRoutes(router, services);
  registerSchemaRoutes(router, services);
  registerSubmissionsRoutes(router, services);
  registerInboundRoutes(router, services);
}

function submitResponse(c, data, status = 200) {
  const origin = c.req.header('Origin');
  c.header('Access-Control-Allow-Origin', origin || '*');
  if (origin) c.header('Vary', 'Origin', { append: true });
  return c.json(data, status);
}

function createApi(env, context) {
  const app = new Hono();
  app.use('*', secureHeaders());
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    const ip = c.req.header('CF-Connecting-IP') || '127.0.0.1';
    c.set('clientIp', ip);

    const limit = await env.API_LIMIT.limit({ key: `inbounce:${ip}` });
    if (c.req.method === 'POST' && isSubmitPath(c.req.path)) {
      if (!limit.success) return submitResponse(c, { ok: true });
      const key = createHash('sha256').update(c.req.header('Authorization') || '').digest('hex');
      const submissionLimit = await env.SUBMIT_LIMIT.limit({ key: `inbounce:${ip}:${key}` });
      if (!submissionLimit.success) return submitResponse(c, { ok: true });
    } else if (!limit.success) {
      return c.json({ error: 'Too many requests — please slow down' }, 429);
    }

    if (c.req.method === 'POST' && c.req.path === LOGIN) {
      const { allowed, retryAfter } = await checkLoginLimit(env.DB, ip);
      if (!allowed) {
        c.header('Retry-After', String(retryAfter));
        return c.json({ error: 'Too many login attempts — try again in 15 minutes' }, 429);
      }
    }
    await next();
  });
  app.use(`${SUBMIT}/*`, async (c, next) => {
    if (c.req.header('Origin')) c.header('Vary', 'Origin', { append: true });
    await next();
  });
  app.use(`${SUBMIT}/*`, bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => env.DEBUG_INBOUND === '1'
      ? submitResponse(c, { ok: false, error: 'Body too large' }, 413)
      : submitResponse(c, { ok: true }),
  }));
  app.use('*', bodyLimit({
    maxSize: 1024 * 1024,
    onError: (c) => c.json({ error: 'Body too large' }, 413),
  }));

  app.get('/health', async (c) => {
    await env.DB.prepare('SELECT id FROM apps LIMIT 1').first();
    return c.json({ status: 'ok', timestamp: new Date().toISOString() });
  });
  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((error, c) => {
    console.error('Inbounce API error', error);
    return c.json({ error: 'Internal server error' }, 500);
  });
  mountRoutes(app, {
    ...createRepositories(env.DB),
    auth: createAuth({
      adminKey: env.ADMIN_KEY,
      sessionSecret: env.SESSION_SECRET,
      secure: true,
    }),
    logger: console,
    cacheInbound: false,
    atomicSubmissionChecks: true,
    debugInbound: env.DEBUG_INBOUND === '1',
    background: (work) => context.waitUntil(work),
  });
  return app;
}

export default {
  fetch(request, env, context) {
    const url = new URL(request.url);
    const isPublicApi = url.hostname === 'api.inbounce.app';
    const isLegacyWaitlist = env.WAITLIST_PATH && url.pathname === env.WAITLIST_PATH;
    if (url.pathname.startsWith('/submit/')) {
      url.pathname = `/api${url.pathname}`;
    } else if (isLegacyWaitlist) {
      url.pathname = `${SUBMIT_PREFIX}${env.WAITLIST_SLUG}`;
    }
    if (
      !isPublicApi &&
      url.pathname !== '/health' &&
      url.pathname !== '/api' &&
      !url.pathname.startsWith('/api/')
    ) {
      return env.ASSETS.fetch(request);
    }

    if (!env.ADMIN_KEY || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
      return Response.json({ error: 'Backend unavailable' }, { status: 503 });
    }

    let apiRequest = new Request(url, request);
    if (isLegacyWaitlist) {
      if (!env.WAITLIST_API_KEY) {
        return Response.json({ error: 'Waitlist unavailable' }, { status: 503 });
      }
      const headers = new Headers(apiRequest.headers);
      headers.set('Authorization', `Bearer ${env.WAITLIST_API_KEY}`);
      apiRequest = new Request(apiRequest, { headers });
    }
    return createApi(env, context).fetch(apiRequest, env, context);
  },
};

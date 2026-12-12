import type { ISubmissionRepository, UniqueFieldGroup } from '../../repositories/interfaces.js';
import type { RouteServices } from '../services.js';
import { randomUUID } from 'crypto';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  getZodSchema,
  getAppMetadata,
} from '../../core/caches.js';
import { buildZodSchema, getEmptySchema, SchemaField } from '../../core/schema-builder.js';

const MAX_BODY_BYTES = 16 * 1024; // 16KB
const MAX_FIELDS = 50;

const PRIVATE_IP_RE = /^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|::1$|localhost)/;

async function fetchGeo(submissionRepository: ISubmissionRepository, ip: string, submissionId: string, slug: string): Promise<void> {
  if (!ip || PRIVATE_IP_RE.test(ip)) return;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(
      `http://ip-api.com/json/${ip}?fields=status,country,regionName,city,isp`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return;
    const geo = (await res.json()) as {
      status: string;
      country?: string;
      regionName?: string;
      city?: string;
      isp?: string;
    };
    if (geo.status !== 'success') return;
    const sub = await submissionRepository.findById(slug, submissionId);
    if (!sub) return;
    const existing = sub.meta ? JSON.parse(sub.meta) : {};
    await submissionRepository.updateMeta(slug, submissionId, {
      ...existing,
      geo: { city: geo.city, region: geo.regionName, country: geo.country, isp: geo.isp },
    });
  } catch {
    // geo is optional — ignore failures
  }
}

export function registerInboundRoutes(server: FastifyInstance, services: RouteServices): void {
  const { appRepository, schemaRepository, submissionRepository, tableManager, logger, debugInbound,
    cacheInbound, atomicSubmissionChecks, background } = services;
  // Handle CORS preflight for the public endpoint
  // The form slug is part of the path (/api/submit/:slug) so it is clear which form a request targets.
  // The API key still authenticates, and the slug must match the form it belongs to.
  const SUBMIT_PATHS = ['/api/submit/:slug'];
  for (const path of SUBMIT_PATHS) {
    server.options(path, async (_request, reply) => {
      const origin = _request.headers.origin;
      reply.header('Access-Control-Allow-Origin', origin || '*');
      reply.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
      reply.header('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key, Authorization');
      reply.header('Access-Control-Max-Age', '86400');
      return reply.status(204).send();
    });
  }

  // POST /api/submit — public inbound submission endpoint (requires api_key in Authorization header)
  for (const path of SUBMIT_PATHS) server.post<{ Body: Record<string, unknown> }>(
    path,
    {
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
          keyGenerator: (req: any) => `${req.ip}:${req.headers.authorization || 'unknown'}`,  // Rate limit by IP + API key
          errorResponseBuilder: (_req, reply) => {
            reply.statusCode = 200;
            return { ok: true };  // Silent fail for rate-limited requests
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const origin = request.headers.origin;

      // Always set permissive CORS on this public endpoint
      reply.header('Access-Control-Allow-Origin', origin || '*');
      reply.header('Access-Control-Allow-Credentials', 'true');

      // Extract and validate API key from Authorization header
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        if (debugInbound) {
          logger.warn('Inbound: missing or invalid authorization header');
          return reply.status(401).send({ ok: false, error: 'Missing API key' });
        }
        return reply.status(200).send({ ok: true });
      }

      const api_key = authHeader.slice(7); // Remove "Bearer " prefix

      try {
        // Body size guard — silently ok if too large
        const contentLength = parseInt(request.headers['content-length'] || '0', 10);
        if (contentLength > MAX_BODY_BYTES) {
          if (debugInbound && contentLength > MAX_BODY_BYTES) {
            logger.warn({ contentLength }, 'Inbound: body too large, dropped');
            return reply.status(413).send({ ok: false, error: 'Body too large' });
          }
          return reply.status(200).send({ ok: true });
        }

        const body = request.body as Record<string, unknown>;

        // Malformed / missing body — silently ok
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          if (debugInbound && (!body || typeof body !== 'object' || Array.isArray(body))) {
            logger.warn({ body }, 'Inbound: malformed or missing body');
            return reply.status(400).send({ ok: false, error: 'Malformed or missing body' });
          }
          return reply.status(200).send({ ok: true });
        }
        if (Object.keys(body).length > MAX_FIELDS) {
          if (debugInbound && Object.keys(body).length > MAX_FIELDS) {
            logger.warn({ fieldCount: Object.keys(body).length }, 'Inbound: too many fields');
            return reply.status(400).send({ ok: false, error: 'Too many fields' });
          }
          return reply.status(200).send({ ok: true });
        }

        // Honeypot check — fake ok to confuse bots
        if ((body as Record<string, unknown>)._hp) {
          if (debugInbound && (body as Record<string, unknown>)._hp) {
            logger.info({ body }, 'Inbound: honeypot triggered');
            return reply.status(200).send({ ok: true, id: randomUUID(), debug: 'honeypot' });
          }
          return reply.status(200).send({ ok: true, id: randomUUID() });
        }

        // Strip honeypot field before validation
        const { _hp, ...payload } = body as Record<string, unknown>;

        // Get app metadata (cached) — lookup by API key
        const app = cacheInbound
          ? await getAppMetadata(api_key, (key) => appRepository.findByApiKey(key))
          : await appRepository.findByApiKey(api_key);
        const appMetadata = app && {
          slug: app.slug,
          allowed_origins: typeof app.allowed_origins === 'string'
            ? JSON.parse(app.allowed_origins || '[]') as string[]
            : app.allowed_origins,
        };

        if (!appMetadata) {
          if (debugInbound) {
            logger.warn('Inbound: app not found');
            return reply.status(404).send({ ok: false, error: 'App not found' });
          }
          return reply.status(200).send({ ok: true });
        }

        const slug = appMetadata.slug;

        // Path slug must match the form the API key belongs to
        const pathSlug = (request.params as { slug?: string } | undefined)?.slug;
        if (pathSlug !== slug) {
          if (debugInbound) {
            logger.warn({ pathSlug }, 'Inbound: path slug does not match API key');
            return reply.status(404).send({ ok: false, error: 'Form not found' });
          }
          return reply.status(200).send({ ok: true });
        }

        // Per-app CORS origin check — silently ok (don't expose origin config)
        if (appMetadata.allowed_origins.length > 0 && origin && !appMetadata.allowed_origins.includes(origin)) {
          if (debugInbound && appMetadata.allowed_origins.length > 0 && origin && !appMetadata.allowed_origins.includes(origin)) {
            logger.warn({ origin, allowedOrigins: appMetadata.allowed_origins }, 'Inbound: origin not allowed');
            return reply.status(403).send({ ok: false, error: 'Origin not allowed' });
          }
          return reply.status(200).send({ ok: true });
        }

        // Ensure app tables exist (idempotent)
        await tableManager?.ensureAppTables(slug);

        const fieldsArray = await schemaRepository.findByAppSlug(slug) as unknown as SchemaField[];
        const zodSchema = cacheInbound
          ? await getZodSchema(slug, async () => fieldsArray)
          : fieldsArray.length ? buildZodSchema(fieldsArray) : getEmptySchema();
        if (fieldsArray.length === 0) {
          if (debugInbound) {
            logger.warn({ slug }, 'Inbound: no schema fields');
            return reply.status(400).send({ ok: false, error: 'No schema fields' });
          }
          // Allow submission anyway (empty schema accepts any object in strict mode)
        }

        // Validate with Zod — silently ok on failure
        const result = zodSchema.safeParse(payload);
        if (!result.success) {
          if (debugInbound && !result.success) {
            logger.warn({ issues: result.error.issues }, 'Inbound: schema validation failed');
            return reply.status(400).send({ ok: false, error: 'Schema validation failed', details: result.error.issues });
          }
          return reply.status(200).send({ ok: true });
        }

        const validatedData = result.data;

        // Idempotency key check
        const idempotencyKey = (request.headers['idempotency-key'] as string) || null;

        if (idempotencyKey) {
          const existing = await submissionRepository.findByIdempotencyKey(slug, idempotencyKey);
          if (existing) {
            if (debugInbound) {
              logger.info({ idempotencyKey, existingId: existing.id }, 'Inbound: idempotency key hit');
              return reply
                .status(409)
                .send({ ok: false, error: 'Duplicate idempotency key', id: existing.id });
            }
            return reply.status(200).send({ ok: true, id: existing.id });
          }
        }

        const uniqueGroups: UniqueFieldGroup[] = [];
        // Individual unique field checks — duplicates bump a counter
        for (const field of fieldsArray as unknown as SchemaField[]) {
          if (!field.unique || field.compound_key) continue;
          const value = validatedData[field.name];
          if (value === undefined) continue;
          uniqueGroups.push([{ field: field.name, value: String(value) }]);
          if (atomicSubmissionChecks) continue;

          const dupId = await submissionRepository.findUniqueFieldDuplicate(slug, field.name, String(value));
          if (dupId) {
            await submissionRepository.incrementDupCount(slug, dupId);
            if (debugInbound) {
              logger.info({ field: field.name, value }, 'Inbound: unique field duplicate');
              return reply.status(409).send({ ok: false, error: 'Duplicate unique field', field: field.name, value });
            }
            return reply.status(200).send({ ok: true });
          }
        }

        // Compound unique checks
        const compoundGroups: Record<string, SchemaField[]> = {};
        for (const field of fieldsArray as unknown as SchemaField[]) {
          if (!field.compound_key) continue;
          if (!compoundGroups[field.compound_key]) compoundGroups[field.compound_key] = [];
          compoundGroups[field.compound_key].push(field);
        }
        for (const groupFields of Object.values(compoundGroups)) {
          const present = groupFields.filter((f) => validatedData[f.name] !== undefined);
          if (present.length === 0) continue;
          const conditions = present.map((f) => ({ field: f.name, value: String(validatedData[f.name]) }));
          uniqueGroups.push(conditions);
          if (atomicSubmissionChecks) continue;
          const dupId = await submissionRepository.findCompoundUniqueDuplicate(slug, conditions);
          if (dupId) {
            await submissionRepository.incrementDupCount(slug, dupId);
            if (debugInbound) {
              logger.info({ group: groupFields.map((f) => f.name), present }, 'Inbound: compound unique duplicate');
              return reply.status(409).send({
                ok: false,
                error: 'Duplicate compound unique group',
                group: groupFields.map((f) => f.name),
                present,
              });
            }
            return reply.status(200).send({ ok: true });
          }
        }

        // Insert submission
        const id = randomUUID();
        const now = Math.floor(Date.now() / 1000);

        const storedId = await submissionRepository.insert(slug, {
          id,
          data: JSON.stringify(validatedData),
          idempotency_key: idempotencyKey,
          ip: request.ip,
          meta: JSON.stringify({
            ua: request.headers['user-agent'] ?? null,
            referrer: request.headers['referer'] || request.headers['referrer'] || null,
          }),
          dup_count: 0,
          last_seen_at: null,
          created_at: now,
        }, uniqueGroups);

        if (storedId === null) {
          return debugInbound
            ? reply.status(409).send({ ok: false, error: 'Duplicate submission' })
            : reply.status(200).send({ ok: true });
        }
        if (storedId && storedId !== id) return reply.status(200).send({ ok: true, id: storedId });

        logger.info({ slug, submissionId: id }, 'Submission received');
        reply.status(200).send({ ok: true, id });

        // Fire-and-forget geo enrichment (doesn't block response)
        const enrichment = fetchGeo(submissionRepository, request.ip, id, slug);
        background?.(enrichment);
      } catch (err) {
        logger.error({ err }, 'Unhandled error in submission handler');
        reply.status(500).send({ ok: false, error: 'Internal server error' });
      }
    },
  );
}

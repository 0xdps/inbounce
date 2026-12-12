import type { RouteServices } from '../services.js';
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export function registerAuthRoutes(server: FastifyInstance, services: RouteServices): void {
  const { createSession, clearSession, verifyAdminKey, authHook } = services.auth;
  const { logger } = services;
  // POST /api/auth/login
  server.post<{ Body: { key: string } }>(
    '/api/auth/login',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          errorResponseBuilder: () => ({
            error: 'Too many login attempts — try again in 15 minutes',
          }),
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { key } = (request.body as any) || {};
      if (!key || typeof key !== 'string') {
        return reply.status(400).send({ error: 'Missing or invalid key' });
      }

      if (!verifyAdminKey(key)) {
        logger.warn('Failed login attempt');
        return reply.status(401).send({ error: 'Invalid credentials' });
      }

      await createSession(reply);
      logger.info('Admin logged in');
      return { admin: true, message: 'Logged in successfully' };
    }
  );

  // DELETE /api/auth/logout
  server.delete('/api/auth/logout', { preHandler: [authHook] }, async (_request, reply) => {
    clearSession(reply);
    return reply.status(204).send();
  });

  // GET /api/auth/me
  server.get('/api/auth/me', { preHandler: [authHook] }, async () => {
    return { admin: true };
  });
}

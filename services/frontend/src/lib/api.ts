export interface FormApp {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  allowed_origins: string[];
  api_key: string;
  created_at: number;
  updated_at: number;
  submission_count?: number;
}

export type FieldType = 'string' | 'email' | 'number' | 'boolean' | 'url' | 'date';

export interface FieldInput {
  name: string;
  type: FieldType;
  required: boolean;
  unique: boolean;
  compound_key: string | null;
  position: number;
}

export interface SchemaField extends FieldInput {
  id: string;
}

interface SubmissionMetadata {
  ua?: string;
  referrer?: string;
  geo?: { city?: string; region?: string; country?: string; isp?: string };
}

export interface Submission {
  id: string;
  data: Record<string, unknown>;
  created_at: number;
  ip?: string;
  idempotency_key?: string | null;
  dup_count?: number;
  last_seen_at?: number | null;
  meta?: SubmissionMetadata | null;
}

export interface SubmissionList {
  data: Submission[];
  total: number;
  page: number;
  limit: number;
}

export interface Stats {
  total: number;
  today: number;
  week: number;
  month: number;
  daily: { date: string; count: number }[];
}

export interface Distribution {
  field: string;
  total: number;
  data: { value: string; count: number }[];
}

interface AppInput {
  name: string;
  description?: string;
  allowed_origins?: string[];
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 204) return null as T;
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(typeof json.error === 'string' ? json.error : 'Request failed.', res.status);
  }
  return json as T;
}

function pathFor(slug: string) {
  return `/api/apps/${encodeURIComponent(slug)}`;
}

export const api = {
  me: () => req<{ admin: boolean }>('GET', '/api/auth/me'),
  login: (key: string) => req<{ admin: boolean }>('POST', '/api/auth/login', { key }),
  logout: () => req<null>('DELETE', '/api/auth/logout'),
  getApps: () => req<FormApp[]>('GET', '/api/apps'),
  createApp: (data: AppInput) => req<FormApp>('POST', '/api/apps', data),
  getApp: (slug: string) => req<FormApp>('GET', pathFor(slug)),
  updateApp: (slug: string, data: AppInput) => req<FormApp>('PUT', pathFor(slug), data),
  deleteApp: (slug: string) => req<null>('DELETE', pathFor(slug)),
  rotateKey: (slug: string) => req<{ api_key: string }>('POST', `${pathFor(slug)}/rotate-key`),
  getSchema: (slug: string) => req<SchemaField[]>('GET', `${pathFor(slug)}/schema`),
  saveSchema: (slug: string, fields: FieldInput[]) => req<SchemaField[]>('PUT', `${pathFor(slug)}/schema`, { fields }),
  getStats: (slug: string) => req<Stats>('GET', `${pathFor(slug)}/submissions/stats`),
  getFieldDistribution: (slug: string, field: string, after?: number) => req<Distribution>(
    'GET', `${pathFor(slug)}/submissions/distribution?${new URLSearchParams({ field, ...(after ? { after: String(after) } : {}) })}`,
  ),
  getSubmissions: (slug: string, params: Record<string, string | number> = {}) => req<SubmissionList>(
    'GET', `${pathFor(slug)}/submissions?${new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))}`,
  ),
  deleteSubmission: (slug: string, id: string) => req<null>('DELETE', `${pathFor(slug)}/submissions/${encodeURIComponent(id)}`),
  clearSubmissions: (slug: string) => req<null>('DELETE', `${pathFor(slug)}/submissions`, { confirm: true }),
};

const SCHEMA_COLUMNS =
  'id, name, type, required, "unique", position, compound_key, created_at, updated_at';
const SUBMISSION_COLUMNS =
  'id, data, idempotency_key, ip, meta, dup_count, last_seen_at, created_at';
const APP_UPDATE_COLUMNS = ['name', 'description', 'allowed_origins', 'api_key', 'updated_at'];
const FIND_DUPLICATE = `SELECT candidate.id FROM submissions AS candidate
  WHERE candidate.app_slug = ?1 AND EXISTS (
    SELECT 1 FROM json_each(?2) AS field_group WHERE NOT EXISTS (
      SELECT 1 FROM json_each(field_group.value) AS expected
      WHERE (
        CASE json_type(candidate.data, '$.' || json_extract(expected.value, '$.field'))
          WHEN 'true' THEN 'true' WHEN 'false' THEN 'false'
          ELSE CAST(json_extract(candidate.data, '$.' || json_extract(expected.value, '$.field')) AS TEXT)
        END
      ) IS NOT json_extract(expected.value, '$.value')
    )
  ) ORDER BY candidate.created_at, candidate.id LIMIT 1`;

export function createRepositories(db) {
  const statement = (sql, ...params) => db.prepare(sql).bind(...params);
  const first = (sql, ...params) => statement(sql, ...params).first();
  const all = async (sql, ...params) => (await statement(sql, ...params).all()).results;
  const run = (sql, ...params) => statement(sql, ...params).run();
  const count = async (slug) =>
    (await first('SELECT COUNT(*) AS n FROM submissions WHERE app_slug = ?', slug)).n;

  const appRepository = {
    findAll() {
      return all('SELECT * FROM apps ORDER BY created_at DESC');
    },
    findAllWithCounts() {
      return all(`SELECT apps.*, COUNT(submissions.id) AS submission_count
        FROM apps LEFT JOIN submissions ON submissions.app_slug = apps.slug
        GROUP BY apps.id ORDER BY apps.created_at DESC`);
    },
    findBySlug(slug) {
      return first('SELECT * FROM apps WHERE slug = ?', slug);
    },
    findByApiKey(key) {
      return first('SELECT * FROM apps WHERE api_key = ?', key);
    },
    async create(app) {
      await run(`INSERT INTO apps (id, slug, name, description, api_key, allowed_origins, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        app.id, app.slug, app.name, app.description, app.api_key, app.allowed_origins,
        app.created_at, app.updated_at);
    },
    async update(id, data) {
      const columns = APP_UPDATE_COLUMNS.filter((column) => Object.hasOwn(data, column));
      if (!columns.length) return;
      await run(`UPDATE apps SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
        ...columns.map((column) => data[column]), id);
    },
    async delete(id) {
      await run('DELETE FROM apps WHERE id = ?', id);
    },
    submissionCount: count,
  };

  const schemaRepository = {
    findByAppSlug(slug) {
      return all(`SELECT ${SCHEMA_COLUMNS} FROM schema_fields WHERE app_slug = ? ORDER BY position`, slug);
    },
    async replaceAll(slug, rows) {
      await db.batch([
        statement('DELETE FROM schema_fields WHERE app_slug = ?', slug),
        ...rows.map((row) => statement(
          `INSERT INTO schema_fields (app_slug, ${SCHEMA_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          slug, row.id, row.name, row.type, row.required, row.unique, row.position,
          row.compound_key, row.created_at, row.updated_at,
        )),
      ]);
      return rows;
    },
  };

  const submissionRepository = {
    count,
    findById(slug, id) {
      return first(`SELECT ${SUBMISSION_COLUMNS} FROM submissions WHERE app_slug = ? AND id = ?`, slug, id);
    },
    findByIdempotencyKey(slug, key) {
      return first(`SELECT ${SUBMISSION_COLUMNS} FROM submissions WHERE app_slug = ? AND idempotency_key = ?`,
        slug, key);
    },
    async list(slug, options) {
      const { filterField, filterValue, after, page, limit } = options;
      const order = options.order === 'ASC' ? 'ASC' : 'DESC';
      const clauses = ['app_slug = ?'];
      const params = [slug];
      if (filterField && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(filterField)) {
        clauses.push('instr(lower(CAST(json_extract(data, ?) AS TEXT)), lower(?)) > 0');
        params.push(`$.${filterField}`, filterValue ?? '');
      }
      if (Number.isFinite(after)) {
        clauses.push('created_at >= ?');
        params.push(after);
      }
      const where = clauses.join(' AND ');
      const [rows, totals] = await db.batch([
        statement(`SELECT ${SUBMISSION_COLUMNS} FROM submissions WHERE ${where}
          ORDER BY created_at ${order}, id ${order} LIMIT ? OFFSET ?`, ...params, limit, (page - 1) * limit),
        statement(`SELECT COUNT(*) AS n FROM submissions WHERE ${where}`, ...params),
      ]);
      return { data: rows.results, total: totals.results[0].n };
    },
    async insert(slug, row, uniqueGroups = []) {
      const values = [
        row.id, row.data, row.idempotency_key, row.ip, row.meta, row.dup_count, row.last_seen_at, row.created_at,
      ];
      const writes = uniqueGroups.length ? [
        statement(`UPDATE submissions SET dup_count = dup_count + 1, last_seen_at = ?4
          WHERE id = (${FIND_DUPLICATE})
            AND NOT EXISTS (SELECT 1 FROM submissions WHERE app_slug = ?1 AND idempotency_key = ?3)`,
          slug, JSON.stringify(uniqueGroups), row.idempotency_key, row.created_at),
        statement(`INSERT INTO submissions (app_slug, ${SUBMISSION_COLUMNS})
          SELECT ?1, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
          WHERE NOT EXISTS (${FIND_DUPLICATE})
          ON CONFLICT(app_slug, idempotency_key) DO NOTHING`,
          slug, JSON.stringify(uniqueGroups), ...values),
      ] : [
        statement(`INSERT INTO submissions (app_slug, ${SUBMISSION_COLUMNS})
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(app_slug, idempotency_key) DO NOTHING`,
          slug, ...values),
      ];
      // D1 batches these writes and the canonical ID lookup in one transaction.
      const result = await db.batch([
        ...writes,
        statement(`SELECT id FROM submissions WHERE app_slug = ? AND
          (id = ? OR idempotency_key = ?)`, slug, row.id, row.idempotency_key),
      ]);
      return result.at(-1).results[0]?.id ?? null;
    },
    async delete(slug, id) {
      await run('DELETE FROM submissions WHERE app_slug = ? AND id = ?', slug, id);
    },
    async deleteAll(slug) {
      await run('DELETE FROM submissions WHERE app_slug = ?', slug);
    },
    async stats(slug) {
      const now = Math.floor(Date.now() / 1000);
      const monthAgo = now - 30 * 86400;
      const [summary, daily] = await db.batch([
        statement(`SELECT COUNT(*) AS total,
          COUNT(*) FILTER (WHERE created_at >= ?) AS today,
          COUNT(*) FILTER (WHERE created_at >= ?) AS week,
          COUNT(*) FILTER (WHERE created_at >= ?) AS month
          FROM submissions WHERE app_slug = ?`,
          now - now % 86400, now - 7 * 86400, monthAgo, slug),
        statement(`SELECT date(created_at, 'unixepoch') AS date, COUNT(*) AS count
          FROM submissions WHERE app_slug = ? AND created_at >= ? GROUP BY date ORDER BY date`, slug, monthAgo),
      ]);
      return { ...summary.results[0], daily: daily.results };
    },
    async distribution(slug, field, options = {}) {
      const data = await all(`SELECT CAST(json_extract(data, ?1) AS TEXT) AS value, COUNT(*) AS count
        FROM submissions WHERE app_slug = ?2 AND created_at >= ?3 AND json_extract(data, ?1) IS NOT NULL
        GROUP BY value ORDER BY count DESC, value LIMIT ?4`,
        `$.${field}`, slug, Number.isFinite(options.after) ? options.after : 0, options.limit ?? 8);
      return { total: data.reduce((sum, row) => sum + row.count, 0), data };
    },
    async findUniqueFieldDuplicate(slug, field, value) {
      return this.findCompoundUniqueDuplicate(slug, [{ field, value }]);
    },
    async findCompoundUniqueDuplicate(slug, conditions) {
      const result = await first(FIND_DUPLICATE, slug, JSON.stringify([conditions]));
      return result?.id ?? null;
    },
    async incrementDupCount(slug, id) {
      await run('UPDATE submissions SET dup_count = dup_count + 1, last_seen_at = ? WHERE app_slug = ? AND id = ?',
        Math.floor(Date.now() / 1000), slug, id);
    },
    async updateMeta(slug, id, meta) {
      await run('UPDATE submissions SET meta = ? WHERE app_slug = ? AND id = ?', JSON.stringify(meta), slug, id);
    },
  };

  return { appRepository, schemaRepository, submissionRepository };
}

export async function checkLoginLimit(db, ip) {
  const now = Math.floor(Date.now() / 1000);
  const [, result] = await db.batch([
    db.prepare('DELETE FROM login_limits WHERE expires_at <= ?').bind(now),
    db.prepare(`INSERT INTO login_limits (ip, attempts, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(ip) DO UPDATE SET attempts = MIN(attempts + 1, 6)
      RETURNING attempts, expires_at`).bind(ip, now + 900),
  ]);
  const { attempts, expires_at: expiry } = result.results[0];
  return { allowed: attempts <= 5, retryAfter: expiry - now };
}

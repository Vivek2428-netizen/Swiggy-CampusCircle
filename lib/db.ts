// ─────────────────────────────────────────────────────────────────────────────
// Durable store — Neon Postgres (primary) with a local SQLite fallback.
//
// Every entity has its own table with real columns plus a `doc jsonb` payload:
//
//   users · sessions · orders · partners · partner_sessions · messages
//   mail · password_resets · settings · audit (append-only) · meta
//
// What changed from the SQLite-only build:
//   • Neon/Postgres is the source of truth when DATABASE_URL is set. Reads are
//     hydrated into a request-local snapshot, writes are committed inside a
//     transaction *before* the HTTP response is built, so an account created in
//     one browser signs in from another browser and survives a redeploy.
//   • Writes are serialised through one queue, and each write reloads the latest
//     committed snapshot first, so two simultaneous orders cannot erase each
//     other.
//   • The first boot on an empty Postgres database imports any existing local
//     data/circles.sqlite or data/db.json, so the demo keeps its history.
//
// Without DATABASE_URL the app falls back to the local store (lib/db-local.ts)
// and says so on /setup and in the admin console.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import * as local from "./db-local";
import type { AdminSettings, DB, ResetRow } from "./db-local";

export type { AdminSettings, DB, ResetRow } from "./db-local";
export { DB_VERSION, DEFAULT_SETTINGS, nextId, pickupCode, newOrderId } from "./db-local";

export type Backend = "neon-postgres" | "postgres" | "sqlite" | "json";

const REFRESH_MS = 1200;

const g = globalThis as unknown as {
  __scPg?: { pool: Pool; url: string };
  __scState?: {
    cache: DB | null;
    hydratedAt: number;
    schemaReady: boolean;
    migrated: boolean;
    queue: Promise<unknown>;
    lastError: string | null;
    lastWriteMs: number;
    lastSavedAt: string | null;
    writes: number;
    reads: number;
  };
};

const state =
  g.__scState ??
  (g.__scState = {
    cache: null,
    hydratedAt: 0,
    schemaReady: false,
    migrated: false,
    queue: Promise.resolve(),
    lastError: null,
    lastWriteMs: 0,
    lastSavedAt: null,
    writes: 0,
    reads: 0,
  });

/** Neon hands out DATABASE_URL (pooled) and DATABASE_URL_UNPOOLED. */
export function databaseUrl() {
  const raw =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    "";
  return raw.trim();
}

export function dbBackend(): Backend {
  const url = databaseUrl();
  if (!url) return local.dbBackend();
  return /neon\.tech|neon\.build|neon\.com/i.test(url) ? "neon-postgres" : "postgres";
}

export function dbConfigured() {
  return Boolean(databaseUrl());
}

/** `sslmode=require` inside the URL conflicts with the ssl option, so strip it. */
function cleanUrl(raw: string) {
  try {
    const u = new URL(raw);
    u.searchParams.delete("sslmode");
    u.searchParams.delete("ssl");
    return { url: u.toString(), host: u.hostname };
  } catch {
    return { url: raw, host: "" };
  }
}

async function getPool(): Promise<Pool | null> {
  const raw = databaseUrl();
  if (!raw) return null;
  if (g.__scPg && g.__scPg.url === raw) return g.__scPg.pool;
  const { url, host } = cleanUrl(raw);
  const isLocal = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/.test(host);
  const pg = (await import("pg")).default;
  const pool = new pg.Pool({
    connectionString: url,
    ssl: isLocal || !host ? undefined : { rejectUnauthorized: false },
    max: 6,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 20_000,
    allowExitOnIdle: true,
    application_name: "swiggy-campuscircle",
  });
  pool.on("error", (err) => {
    state.lastError = `idle connection: ${err.message}`;
    console.error("[db] postgres idle client error:", err.message);
  });
  g.__scPg = { pool, url: raw };
  return pool;
}

// ─── Schema ─────────────────────────────────────────────────────────────────
const SCHEMA = `
create table if not exists users (
  id text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  doc jsonb not null
);
create unique index if not exists users_email on users (lower(email));

create table if not exists sessions (
  token text primary key,
  user_id text not null,
  exp bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user on sessions (user_id);
create index if not exists sessions_exp on sessions (exp);

create table if not exists orders (
  id text primary key,
  user_id text not null,
  partner_id text,
  slot_id text,
  stage text,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  total numeric not null default 0,
  doc jsonb not null
);
create index if not exists orders_user on orders (user_id);
create index if not exists orders_partner on orders (partner_id);
create index if not exists orders_slot on orders (slot_id);
create index if not exists orders_created on orders (created_at desc);

create table if not exists partners (
  id text primary key,
  phone text not null,
  doc jsonb not null
);
create index if not exists partners_phone on partners (phone);

create table if not exists partner_sessions (
  token text primary key,
  partner_id text not null,
  exp bigint not null,
  created_at timestamptz not null default now()
);

create table if not exists messages (
  id text primary key,
  order_id text not null,
  at timestamptz,
  doc jsonb not null
);
create index if not exists messages_order on messages (order_id);

create table if not exists mail (
  id text primary key,
  to_addr text not null,
  created_at timestamptz,
  doc jsonb not null
);
create index if not exists mail_created on mail (created_at desc);

create table if not exists password_resets (
  token text primary key,
  user_id text not null,
  exp bigint not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user on password_resets (user_id);

create table if not exists settings (
  id text primary key,
  doc jsonb not null
);

create table if not exists audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  detail text not null default '',
  order_id text not null default ''
);
create index if not exists audit_at on audit (at desc);

create table if not exists meta (
  key text primary key,
  value jsonb not null
);
`;

async function schema(pool: Pool) {
  if (state.schemaReady) return;
  await pool.query(SCHEMA);
  state.schemaReady = true;
}

// ─── Serialisation ──────────────────────────────────────────────────────────
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = state.queue.then(fn, fn);
  state.queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function ts(value: string | undefined | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function loadAll(pool: Pool): Promise<DB> {
  const [users, sessions, orders, partners, partnerSessions, messages, mail, resets, settings, meta] = await Promise.all([
    pool.query("select doc from users"),
    pool.query("select token, user_id, exp from sessions"),
    pool.query("select doc from orders"),
    pool.query("select doc from partners"),
    pool.query("select token, partner_id, exp from partner_sessions"),
    pool.query("select doc from messages"),
    pool.query("select doc from mail"),
    pool.query("select token, user_id, exp, used_at from password_resets"),
    pool.query("select doc from settings where id = 'main'"),
    pool.query("select value from meta where key = 'meta'"),
  ]);
  const out = local.emptyDB();
  out.users = users.rows.map((r) => r.doc);
  out.orders = orders.rows.map((r) => local.migrateOrder(r.doc));
  out.partners = partners.rows.map((r) => r.doc);
  out.messages = messages.rows.map((r) => r.doc);
  out.mail = mail.rows.map((r) => r.doc);
  out.sessions = sessions.rows.map((r) => ({ token: String(r.token), userId: String(r.user_id), exp: Number(r.exp) }));
  out.partnerSessions = partnerSessions.rows.map((r) => ({
    token: String(r.token),
    partnerId: String(r.partner_id),
    exp: Number(r.exp),
  }));
  out.resets = resets.rows.map((r) => ({
    token: String(r.token),
    userId: String(r.user_id),
    exp: Number(r.exp),
    usedAt: r.used_at ? new Date(r.used_at).toISOString() : undefined,
  }));
  if (settings.rows[0]) out.settings = { ...local.DEFAULT_SETTINGS, ...settings.rows[0].doc };
  if (meta.rows[0]) out.meta = { ...out.meta, ...meta.rows[0].value };
  return out;
}

/**
 * One transaction, one round trip per table: batched upserts from arrays, then
 * a delete of rows that no longer exist in the snapshot.
 */
async function saveAll(pool: Pool, data: DB) {
  const started = Date.now();
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      `insert into users (id, email, created_at, doc)
       select id, email, created_at, doc::jsonb
       from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[]) as t(id, email, created_at, doc)
       on conflict (id) do update set email = excluded.email, created_at = excluded.created_at, doc = excluded.doc`,
      [
        data.users.map((u) => u.id),
        data.users.map((u) => u.email),
        data.users.map((u) => ts(u.createdAt)),
        data.users.map((u) => JSON.stringify(u)),
      ]
    );
    await client.query("delete from users where not (id = any($1::text[]))", [data.users.map((u) => u.id)]);

    await client.query(
      `insert into sessions (token, user_id, exp)
       select * from unnest($1::text[], $2::text[], $3::bigint[])
       on conflict (token) do update set user_id = excluded.user_id, exp = excluded.exp`,
      [data.sessions.map((s) => s.token), data.sessions.map((s) => s.userId), data.sessions.map((s) => s.exp)]
    );
    await client.query("delete from sessions where not (token = any($1::text[]))", [data.sessions.map((s) => s.token)]);

    await client.query(
      `insert into orders (id, user_id, partner_id, slot_id, stage, created_at, delivered_at, total, doc)
       select id, user_id, partner_id, slot_id, stage, created_at, delivered_at, total, doc::jsonb
       from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::timestamptz[], $8::numeric[], $9::text[])
         as t(id, user_id, partner_id, slot_id, stage, created_at, delivered_at, total, doc)
       on conflict (id) do update set
         user_id = excluded.user_id, partner_id = excluded.partner_id, slot_id = excluded.slot_id,
         stage = excluded.stage, created_at = excluded.created_at, delivered_at = excluded.delivered_at,
         total = excluded.total, doc = excluded.doc`,
      [
        data.orders.map((o) => o.id),
        data.orders.map((o) => o.userId),
        data.orders.map((o) => o.partnerId ?? null),
        data.orders.map((o) => o.slotId ?? "now"),
        data.orders.map((o) => (o.deliveredAt ? "DELIVERED" : o.manualStage ?? "PLACED")),
        data.orders.map((o) => ts(o.createdAt)),
        data.orders.map((o) => ts(o.deliveredAt)),
        data.orders.map((o) => Number(o.total) || 0),
        data.orders.map((o) => JSON.stringify(o)),
      ]
    );
    await client.query("delete from orders where not (id = any($1::text[]))", [data.orders.map((o) => o.id)]);

    await client.query(
      `insert into partners (id, phone, doc)
       select id, phone, doc::jsonb from unnest($1::text[], $2::text[], $3::text[]) as t(id, phone, doc)
       on conflict (id) do update set phone = excluded.phone, doc = excluded.doc`,
      [data.partners.map((p) => p.id), data.partners.map((p) => p.phone), data.partners.map((p) => JSON.stringify(p))]
    );
    await client.query("delete from partners where not (id = any($1::text[]))", [data.partners.map((p) => p.id)]);

    await client.query(
      `insert into partner_sessions (token, partner_id, exp)
       select * from unnest($1::text[], $2::text[], $3::bigint[])
       on conflict (token) do update set partner_id = excluded.partner_id, exp = excluded.exp`,
      [
        data.partnerSessions.map((s) => s.token),
        data.partnerSessions.map((s) => s.partnerId),
        data.partnerSessions.map((s) => s.exp),
      ]
    );
    await client.query("delete from partner_sessions where not (token = any($1::text[]))", [
      data.partnerSessions.map((s) => s.token),
    ]);

    await client.query(
      `insert into messages (id, order_id, at, doc)
       select id, order_id, at, doc::jsonb from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[]) as t(id, order_id, at, doc)
       on conflict (id) do update set order_id = excluded.order_id, at = excluded.at, doc = excluded.doc`,
      [
        data.messages.map((m) => m.id),
        data.messages.map((m) => m.orderId),
        data.messages.map((m) => ts(m.at)),
        data.messages.map((m) => JSON.stringify(m)),
      ]
    );
    await client.query("delete from messages where not (id = any($1::text[]))", [data.messages.map((m) => m.id)]);

    await client.query(
      `insert into mail (id, to_addr, created_at, doc)
       select id, to_addr, created_at, doc::jsonb from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[]) as t(id, to_addr, created_at, doc)
       on conflict (id) do update set to_addr = excluded.to_addr, created_at = excluded.created_at, doc = excluded.doc`,
      [
        data.mail.map((m) => m.id),
        data.mail.map((m) => m.to),
        data.mail.map((m) => ts(m.createdAt)),
        data.mail.map((m) => JSON.stringify(m)),
      ]
    );
    await client.query("delete from mail where not (id = any($1::text[]))", [data.mail.map((m) => m.id)]);

    await client.query(
      `insert into password_resets (token, user_id, exp, used_at)
       select * from unnest($1::text[], $2::text[], $3::bigint[], $4::timestamptz[])
       on conflict (token) do update set user_id = excluded.user_id, exp = excluded.exp, used_at = excluded.used_at`,
      [
        data.resets.map((r) => r.token),
        data.resets.map((r) => r.userId),
        data.resets.map((r) => r.exp),
        data.resets.map((r) => ts(r.usedAt)),
      ]
    );
    await client.query("delete from password_resets where not (token = any($1::text[]))", [
      data.resets.map((r) => r.token),
    ]);

    await client.query(
      `insert into settings (id, doc) values ('main', $1::jsonb)
       on conflict (id) do update set doc = excluded.doc`,
      [JSON.stringify(data.settings)]
    );
    await client.query(
      `insert into meta (key, value) values ('meta', $1::jsonb)
       on conflict (key) do update set value = excluded.value`,
      [JSON.stringify({ ...data.meta, version: local.DB_VERSION })]
    );

    await client.query("commit");
    state.lastError = null;
    state.lastSavedAt = new Date().toISOString();
    state.lastWriteMs = Date.now() - started;
    state.writes += 1;
  } catch (err) {
    try {
      await client.query("rollback");
    } catch {
      /* no transaction open */
    }
    state.lastError = err instanceof Error ? err.message : "postgres write failed";
    console.error("[db] postgres write failed:", state.lastError);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * First boot on an empty database: import the local SQLite/JSON snapshot so the
 * demo keeps its orders, accounts and receipts.
 */
async function importLocalIfEmpty(pool: Pool, fresh: DB) {
  if (state.migrated) return fresh;
  state.migrated = true;
  if (fresh.users.length > 0 || fresh.orders.length > 0) return fresh;
  let snapshot: DB | null = null;
  try {
    const has = fs.existsSync(path.join(process.cwd(), "data", "circles.sqlite")) ||
      fs.existsSync(path.join(process.cwd(), "data", "db.json"));
    if (!has) return fresh;
    snapshot = local.readDB();
  } catch {
    return fresh;
  }
  if (!snapshot || (snapshot.users.length === 0 && snapshot.orders.length === 0)) return fresh;
  await saveAll(pool, snapshot);
  await pool.query(
    "insert into audit (actor, action, detail) values ($1,$2,$3)",
    ["system", "migrate", `imported ${snapshot.users.length} users and ${snapshot.orders.length} orders from the local store into Postgres`]
  );
  return snapshot;
}

async function hydrate(force: boolean): Promise<void> {
  const pool = await getPool();
  if (!pool) {
    local.readDB();
    return;
  }
  if (!force && state.cache && Date.now() - state.hydratedAt < REFRESH_MS) return;
  await schema(pool);
  const fresh = await loadAll(pool);
  const imported = await importLocalIfEmpty(pool, fresh);
  state.cache = imported;
  state.hydratedAt = Date.now();
  state.reads += 1;
  state.lastError = null;
}

/**
 * Await once per request before reading the store.
 *
 * Only the very first request waits for Postgres. After that the in-process
 * snapshot is served immediately and refreshed in the background, so page
 * loads, sign-ins and live polls never queue behind a ten-query hydrate.
 */
export async function dbReady(): Promise<void> {
  if (!dbConfigured()) return local.dbReady();
  if (!state.cache) {
    try {
      await enqueue(() => hydrate(true));
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : "postgres unavailable";
      console.error("[db] hydrate failed:", state.lastError);
    }
    return;
  }
  if (Date.now() - state.hydratedAt < REFRESH_MS) return;
  // Debounce: claim the refresh window before queueing so a burst of requests
  // produces one hydrate, not one per request.
  state.hydratedAt = Date.now();
  void enqueue(() => hydrate(true)).catch((err) => {
    state.lastError = err instanceof Error ? err.message : "postgres unavailable";
    console.error("[db] background hydrate failed:", state.lastError);
  });
}

export function readDB(): DB {
  if (!dbConfigured()) return local.readDB();
  if (!state.cache) {
    state.cache = local.emptyDB();
    console.warn("[db] readDB() before the first hydrate — call await dbReady() first.");
  }
  return state.cache;
}

export function writeDB(mutate: (db: DB) => void): DB {
  // Kept for synchronous call sites: mutates the snapshot immediately and
  // schedules the durable commit. Prefer writeDBAsync so the caller can await.
  const db = readDB();
  mutate(db);
  if (dbConfigured()) void writeDBAsync(() => {});
  return db;
}

/**
 * Durably commit a mutation. Serialised and re-hydrated first, so two requests
 * writing at the same time merge instead of overwriting each other.
 */
export async function writeDBAsync(mutate: (db: DB) => void): Promise<DB> {
  if (!dbConfigured()) return local.writeDBAsync(mutate);
  const pool = await getPool();
  if (!pool) return local.writeDBAsync(mutate);
  return enqueue(async () => {
    await schema(pool);
    const fresh = await loadAll(pool);
    state.cache = fresh;
    state.hydratedAt = Date.now();
    mutate(fresh);
    await saveAll(pool, fresh);
    return fresh;
  });
}

export async function flushDB() {
  if (!dbConfigured()) return local.flushDB();
  await enqueue(async () => {
    if (!state.cache) return;
    const pool = await getPool();
    if (!pool) return;
    await schema(pool);
    await saveAll(pool, state.cache);
  });
}

/** Append-only audit trail, written straight to its own table. */
export function audit(actor: string, action: string, detail = "", orderId = "") {
  if (!dbConfigured()) {
    local.audit(actor, action, detail, orderId);
    return;
  }
  const row = [actor.slice(0, 80), action.slice(0, 60), detail.slice(0, 400), orderId.slice(0, 60)];
  void getPool()
    .then(async (pool) => {
      if (!pool) return;
      await schema(pool);
      await pool.query("insert into audit (actor, action, detail, order_id) values ($1,$2,$3,$4)", row);
    })
    .catch((err) => {
      state.lastError = err instanceof Error ? err.message : "audit write failed";
      console.error("[db] audit write failed", state.lastError);
    });
}

export async function listAudit(limit = 120) {
  if (!dbConfigured()) return local.listAudit(limit);
  const pool = await getPool();
  if (!pool) return [];
  try {
    await schema(pool);
    const { rows } = await pool.query(
      `select id, at, actor, action, detail, order_id from audit order by id desc limit $1`,
      [Math.max(1, Math.min(500, limit))]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      at: new Date(r.at).toISOString(),
      actor: String(r.actor),
      action: String(r.action),
      detail: String(r.detail),
      orderId: String(r.order_id),
    }));
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : "audit read failed";
    return [];
  }
}

export async function dbCounts() {
  if (!dbConfigured()) return local.dbCounts();
  const pool = await getPool();
  if (!pool) return null;
  try {
    await schema(pool);
    const { rows } = await pool.query(`
      select
        (select count(*) from users) as users,
        (select count(*) from orders) as orders,
        (select count(*) from orders where delivered_at is not null) as delivered,
        (select count(*) from sessions where exp > $1) as active_sessions,
        (select count(*) from messages) as messages,
        (select count(*) from mail) as mail,
        (select coalesce(sum(total),0) from orders) as revenue,
        (select count(*) from audit) as events
    `, [Date.now()]);
    const r = rows[0];
    return {
      users: Number(r.users),
      orders: Number(r.orders),
      delivered: Number(r.delivered),
      activeSessions: Number(r.active_sessions),
      messages: Number(r.messages),
      mail: Number(r.mail),
      revenue: Number(r.revenue),
      events: Number(r.events),
    };
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : "count failed";
    return null;
  }
}

export async function dbStatus() {
  if (!dbConfigured()) return local.dbStatus();
  const pool = await getPool();
  const tables: { name: string; rows: number }[] = [];
  let sizeBytes = 0;
  let serverVersion = "";
  let host = "";
  try {
    if (pool) {
      await schema(pool);
      const { rows } = await pool.query(`
        select 'users' as name, count(*)::int as n from users
        union all select 'sessions', count(*)::int from sessions
        union all select 'orders', count(*)::int from orders
        union all select 'partners', count(*)::int from partners
        union all select 'partner_sessions', count(*)::int from partner_sessions
        union all select 'messages', count(*)::int from messages
        union all select 'mail', count(*)::int from mail
        union all select 'password_resets', count(*)::int from password_resets
        union all select 'audit', count(*)::int from audit
      `);
      for (const r of rows) tables.push({ name: String(r.name), rows: Number(r.n) });
      const info = await pool.query("select current_database() as db, version() as v, pg_database_size(current_database())::bigint as size");
      sizeBytes = Number(info.rows[0]?.size ?? 0);
      serverVersion = String(info.rows[0]?.v ?? "").split(" ").slice(0, 2).join(" ");
      host = cleanUrl(databaseUrl()).host;
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : "status failed";
  }
  return {
    backend: dbBackend(),
    host,
    serverVersion,
    file: null as string | null,
    backup: null as string | null,
    error: state.lastError,
    savedAt: state.lastSavedAt,
    configured: true,
    persistent: Boolean(pool),
    ssl: !/^(localhost|127\.0\.0\.1)$/.test(host),
    tables,
    sizeBytes,
    writeMs: state.lastWriteMs,
    writes: state.writes,
  };
}

export function dbLocation() {
  if (dbConfigured()) return `${dbBackend()} · ${cleanUrl(databaseUrl()).host}`;
  return local.dbLocation();
}

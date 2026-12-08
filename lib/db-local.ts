// ─────────────────────────────────────────────────────────────────────────────
// Local fallback store (used only when DATABASE_URL is not set).
//
// Backend: SQLite through Node's built-in `node:sqlite` (Node 22.5+). The file
// lives at data/circles.sqlite and every entity has its own table with an index.
// If the runtime has no `node:sqlite`, the store falls back to a JSON file.
//
// The production store is Neon/Postgres (`lib/db.ts`). This module exists so a
// laptop with no database connection still runs, and so an existing local dataset
// can be imported into Postgres on first boot.
// ─────────────────────────────────────────────────────────────────────────────
import fs from "node:fs";
import path from "node:path";
import type { ChatMessage, DeliveryPartner, MailRecord, StoredOrder, StoredUser } from "./types";

export interface AdminSettings {
  openRuns: boolean;
  /** Charged when a customer joins a run after its kitchen cut-off. */
  lateFee: number;
  maxPerItem: number;
  supportEmail: string;
  announcement: string;
  opsPhone: string;
  /** Copy of every transactional email goes here (the owner's inbox). */
  adminEmail: string;
  /** Every checkout payment is collected on this UPI account. */
  upiId: string;
  /** Payee name shown in the student's UPI app. */
  upiName: string;
}

export const DEFAULT_SETTINGS: AdminSettings = {
  openRuns: true,
  lateFee: 25,
  maxPerItem: 6,
  supportEmail: "campuscircle@campus.edu",
  announcement: "",
  opsPhone: "+91 90000 00000",
  adminEmail: "",
  upiId: "campuscircle@upi",
  upiName: "Swiggy CampusCircle",
};

/** One password-reset grant. `token` is the SHA-256 of the emailed secret. */
export interface ResetRow {
  token: string;
  userId: string;
  exp: number;
  usedAt?: string;
}

export interface DB {
  users: StoredUser[];
  orders: StoredOrder[];
  mail: MailRecord[];
  sessions: { token: string; userId: string; exp: number }[];
  partners: DeliveryPartner[];
  partnerSessions: { token: string; partnerId: string; exp: number }[];
  messages: ChatMessage[];
  resets: ResetRow[];
  settings: AdminSettings;
  meta: { createdAt: string; version: number };
}

export const DB_VERSION = 6;

const DIR = process.env.SC_DB_DIR
  ? process.env.SC_DB_DIR
  : process.env.VERCEL
    ? path.join("/tmp", "swiggy-circles")
    : path.join(process.cwd(), "data");
const FILE = path.join(DIR, "db.json");
const SQLITE_FILE = path.join(DIR, "circles.sqlite");

export function emptyDB(): DB {
  return {
    users: [],
    orders: [],
    mail: [],
    sessions: [],
    partners: [],
    partnerSessions: [],
    messages: [],
    resets: [],
    settings: { ...DEFAULT_SETTINGS },
    meta: { createdAt: new Date().toISOString(), version: DB_VERSION },
  };
}

// ─── Minimal node:sqlite surface (avoids a static import the bundler would
//    have to resolve, so the app also boots on runtimes without the module).
interface SqliteStatement {
  run(...params: unknown[]): unknown;
  all(...params: unknown[]): Record<string, unknown>[];
}
interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}
type SqliteCtor = new (file: string) => SqliteDb;

let sql: SqliteDb | null = null;
let sqlTried = false;
let cache: DB | null = null;
let lastDbError: string | null = null;
let lastSavedAt: string | null = null;
let lastWriteMs = 0;

function openSqlite(): SqliteDb | null {
  if (sqlTried) return sql;
  sqlTried = true;
  try {
    const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
    const mod = getBuiltin?.("node:sqlite") as { DatabaseSync?: SqliteCtor } | undefined;
    if (!mod?.DatabaseSync) return null;
    fs.mkdirSync(DIR, { recursive: true });
    const db = new mod.DatabaseSync(SQLITE_FILE);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
    db.exec(`
      create table if not exists users (
        id text primary key, email text not null, created_at text not null, doc text not null
      );
      create unique index if not exists users_email on users(email);

      create table if not exists sessions (
        token text primary key, user_id text not null, exp integer not null
      );
      create index if not exists sessions_user on sessions(user_id);

      create table if not exists orders (
        id text primary key,
        user_id text not null,
        partner_id text,
        slot_id text,
        stage text,
        created_at text not null,
        delivered_at text,
        total real not null default 0,
        doc text not null
      );
      create index if not exists orders_user on orders(user_id);
      create index if not exists orders_partner on orders(partner_id);
      create index if not exists orders_slot on orders(slot_id);
      create index if not exists orders_created on orders(created_at);

      create table if not exists partners (
        id text primary key, phone text not null, doc text not null
      );
      create index if not exists partners_phone on partners(phone);

      create table if not exists partner_sessions (
        token text primary key, partner_id text not null, exp integer not null
      );

      create table if not exists messages (
        id text primary key, order_id text not null, at text not null, doc text not null
      );
      create index if not exists messages_order on messages(order_id);

      create table if not exists mail (
        id text primary key, to_addr text not null, created_at text not null, doc text not null
      );
      create index if not exists mail_created on mail(created_at);

      create table if not exists password_resets (
        token text primary key, user_id text not null, exp integer not null, used_at text
      );

      create table if not exists settings (id text primary key, doc text not null);

      create table if not exists audit (
        id integer primary key autoincrement,
        at text not null, actor text not null, action text not null,
        detail text not null default '', order_id text not null default ''
      );
      create index if not exists audit_at on audit(at);

      create table if not exists meta (key text primary key, value text not null);
    `);
    sql = db;
    lastDbError = null;
    return db;
  } catch (err) {
    lastDbError = err instanceof Error ? err.message : "sqlite unavailable";
    console.error("[db-local] sqlite open failed — falling back to JSON:", lastDbError);
    sql = null;
    return null;
  }
}

export function dbBackend(): "sqlite" | "json" {
  return openSqlite() ? "sqlite" : "json";
}

export function dbStatus() {
  openSqlite();
  const tables: { name: string; rows: number }[] = [];
  if (sql) {
    for (const name of [
      "users",
      "sessions",
      "orders",
      "partners",
      "partner_sessions",
      "messages",
      "mail",
      "password_resets",
      "audit",
    ]) {
      try {
        const row = sql.prepare(`select count(*) as n from ${name}`).all()[0];
        tables.push({ name, rows: Number(row?.n ?? 0) });
      } catch {
        tables.push({ name, rows: 0 });
      }
    }
  }
  let sizeBytes = 0;
  try {
    sizeBytes = fs.statSync(SQLITE_FILE).size;
  } catch {
    /* not created yet */
  }
  return {
    backend: dbBackend(),
    file: sql ? SQLITE_FILE : FILE,
    backup: FILE,
    error: lastDbError,
    savedAt: lastSavedAt,
    configured: true,
    persistent: Boolean(sql),
    tables,
    sizeBytes,
    writeMs: lastWriteMs,
  };
}

/**
 * v3 stored shared-bill orders (`payments[]`, no OTP, no partner). They are
 * migrated rather than dropped so a real account keeps its history: the first
 * payment becomes the single direct payment and a handover code is generated.
 */
export function migrateOrder(raw: StoredOrder & { payments?: { amount: number; status: string; name: string; vpa: string }[] }) {
  if (raw.payment) return raw;
  const lines = raw.lines ?? [];
  const itemTotal = raw.itemTotal ?? lines.reduce((s, l) => s + l.price * l.qty, 0);
  return {
    ...raw,
    itemTotal,
    deliveryFee: raw.deliveryFee ?? 9,
    platformFee: raw.platformFee ?? 4,
    gst: raw.gst ?? 0,
    discount: raw.discount ?? 0,
    tip: raw.tip ?? 0,
    lateFee: raw.lateFee ?? 0,
    handoverOtp: raw.handoverOtp ?? String(1000 + Math.floor(Math.random() * 9000)),
    payment: raw.payment ?? {
      method: "UPI",
      status: "paid",
      amount: raw.total ?? itemTotal,
      at: raw.createdAt,
      ref: `migrated-${raw.id}`,
    },
  } as StoredOrder;
}

export function normalizeDB(parsed: Partial<DB> | null | undefined): DB {
  return {
    users: Array.isArray(parsed?.users) ? parsed!.users : [],
    orders: Array.isArray(parsed?.orders)
      ? (parsed!.orders as (StoredOrder & { payments?: { amount: number; status: string; name: string; vpa: string }[] })[]).map(migrateOrder)
      : [],
    mail: Array.isArray(parsed?.mail) ? parsed!.mail : [],
    sessions: Array.isArray(parsed?.sessions) ? parsed!.sessions : [],
    partners: Array.isArray(parsed?.partners) ? parsed!.partners : [],
    partnerSessions: Array.isArray(parsed?.partnerSessions) ? parsed!.partnerSessions : [],
    messages: Array.isArray(parsed?.messages) ? parsed!.messages : [],
    resets: Array.isArray(parsed?.resets) ? parsed!.resets : [],
    settings: { ...DEFAULT_SETTINGS, ...(parsed?.settings ?? {}) },
    meta: { ...(parsed?.meta ?? {}), version: DB_VERSION, createdAt: parsed?.meta?.createdAt ?? new Date().toISOString() },
  };
}

function readJsonFile(): DB | null {
  try {
    return normalizeDB(JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<DB>);
  } catch {
    return null;
  }
}

function readAllSql(db: SqliteDb): DB {
  const out = emptyDB();
  const docs = (table: string) => db.prepare(`select doc from ${table}`).all();
  out.users = docs("users").map((r) => JSON.parse(String(r.doc)) as StoredUser);
  out.orders = docs("orders").map((r) => migrateOrder(JSON.parse(String(r.doc)) as StoredOrder));
  out.partners = docs("partners").map((r) => JSON.parse(String(r.doc)) as DeliveryPartner);
  out.messages = docs("messages").map((r) => JSON.parse(String(r.doc)) as ChatMessage);
  out.mail = docs("mail").map((r) => JSON.parse(String(r.doc)) as MailRecord);
  out.sessions = db.prepare("select token, user_id as userId, exp from sessions").all().map((r) => ({
    token: String(r.token),
    userId: String(r.userId),
    exp: Number(r.exp),
  }));
  out.partnerSessions = db.prepare("select token, partner_id as partnerId, exp from partner_sessions").all().map((r) => ({
    token: String(r.token),
    partnerId: String(r.partnerId),
    exp: Number(r.exp),
  }));
  out.resets = db.prepare("select token, user_id as userId, exp, used_at as usedAt from password_resets").all().map((r) => ({
    token: String(r.token),
    userId: String(r.userId),
    exp: Number(r.exp),
    usedAt: r.usedAt ? String(r.usedAt) : undefined,
  }));
  const settings = db.prepare("select doc from settings where id = 'main'").all()[0];
  if (settings) out.settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(String(settings.doc)) as Partial<AdminSettings>) };
  const meta = db.prepare("select value from meta where key = 'meta'").all()[0];
  if (meta) out.meta = { ...out.meta, ...(JSON.parse(String(meta.value)) as Partial<DB["meta"]>) };
  return out;
}

function writeAllSql(db: SqliteDb, data: DB) {
  const started = Date.now();
  db.exec("BEGIN IMMEDIATE");
  try {
    const clear = ["users", "sessions", "orders", "partners", "partner_sessions", "messages", "mail", "password_resets"];
    for (const table of clear) db.exec(`DELETE FROM ${table}`);

    const insUser = db.prepare("insert into users (id, email, created_at, doc) values (?,?,?,?)");
    for (const u of data.users) insUser.run(u.id, u.email, u.createdAt, JSON.stringify(u));

    const insSession = db.prepare("insert into sessions (token, user_id, exp) values (?,?,?)");
    for (const s of data.sessions) insSession.run(s.token, s.userId, s.exp);

    const insPartner = db.prepare("insert into partners (id, phone, doc) values (?,?,?)");
    for (const p of data.partners) insPartner.run(p.id, p.phone, JSON.stringify(p));

    const insPartnerSession = db.prepare("insert into partner_sessions (token, partner_id, exp) values (?,?,?)");
    for (const s of data.partnerSessions) insPartnerSession.run(s.token, s.partnerId, s.exp);

    const insOrder = db.prepare(
      "insert into orders (id, user_id, partner_id, slot_id, stage, created_at, delivered_at, total, doc) values (?,?,?,?,?,?,?,?,?)"
    );
    for (const o of data.orders) {
      insOrder.run(
        o.id,
        o.userId,
        o.partnerId ?? null,
        o.slotId ?? "now",
        o.deliveredAt ? "DELIVERED" : o.manualStage ?? "PLACED",
        o.createdAt,
        o.deliveredAt ?? null,
        o.total,
        JSON.stringify(o)
      );
    }

    const insMessage = db.prepare("insert into messages (id, order_id, at, doc) values (?,?,?,?)");
    for (const m of data.messages) insMessage.run(m.id, m.orderId, m.at, JSON.stringify(m));

    const insMail = db.prepare("insert into mail (id, to_addr, created_at, doc) values (?,?,?,?)");
    for (const m of data.mail) insMail.run(m.id, m.to, m.createdAt, JSON.stringify(m));

    const insReset = db.prepare("insert into password_resets (token, user_id, exp, used_at) values (?,?,?,?)");
    for (const r of data.resets) insReset.run(r.token, r.userId, r.exp, r.usedAt ?? null);

    db.prepare(
      "insert into settings (id, doc) values ('main', ?) on conflict(id) do update set doc = excluded.doc"
    ).run(JSON.stringify(data.settings));
    db.prepare(
      "insert into meta (key, value) values ('meta', ?) on conflict(key) do update set value = excluded.value"
    ).run(JSON.stringify({ ...data.meta, version: DB_VERSION }));

    db.exec("COMMIT");
    lastDbError = null;
    lastSavedAt = new Date().toISOString();
    lastWriteMs = Date.now() - started;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* no transaction open */
    }
    lastDbError = err instanceof Error ? err.message : "sqlite write failed";
    console.error("[db-local] sqlite write failed:", lastDbError);
  }
}

function persistLocal(db: DB) {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  } catch (err) {
    // The backup is best-effort; the SQL database is the source of truth.
    console.error("[db-local] json backup failed", err instanceof Error ? err.message : err);
  }
}

function load(): DB {
  if (cache) return cache;
  const db = openSqlite();
  if (db) {
    cache = readAllSql(db);
    const empty = cache.users.length === 0 && cache.orders.length === 0 && cache.settings.announcement === "";
    if (empty) {
      const fromJson = readJsonFile();
      if (fromJson && (fromJson.users.length > 0 || fromJson.orders.length > 0)) {
        cache = fromJson;
        writeAllSql(db, cache);
      }
    }
    persistLocal(cache);
  } else {
    cache = readJsonFile() ?? emptyDB();
  }
  return cache!;
}

export function dbReady(): Promise<void> {
  load();
  return Promise.resolve();
}

export async function flushDB() {
  if (!cache) return;
  persistLocal(cache);
  const db = openSqlite();
  if (db) writeAllSql(db, cache);
}

export async function writeDBAsync(mutate: (db: DB) => void): Promise<DB> {
  const db = load();
  mutate(db);
  persistLocal(db);
  const sqlDb = openSqlite();
  if (sqlDb) writeAllSql(sqlDb, db);
  return db;
}

export function readDB(): DB {
  return load();
}

export function audit(actor: string, action: string, detail = "", orderId = "") {
  const db = openSqlite();
  if (!db) return;
  try {
    db.prepare("insert into audit (at, actor, action, detail, order_id) values (?,?,?,?,?)").run(
      new Date().toISOString(),
      actor.slice(0, 80),
      action.slice(0, 60),
      detail.slice(0, 400),
      orderId.slice(0, 60)
    );
  } catch (err) {
    console.error("[db-local] audit write failed", err instanceof Error ? err.message : err);
  }
}

export function listAudit(limit = 120) {
  const db = openSqlite();
  if (!db) return [];
  try {
    return db
      .prepare("select id, at, actor, action, detail, order_id as orderId from audit order by id desc limit ?")
      .all(Math.max(1, Math.min(500, limit)))
      .map((r) => ({
        id: Number(r.id),
        at: String(r.at),
        actor: String(r.actor),
        action: String(r.action),
        detail: String(r.detail),
        orderId: String(r.orderId),
      }));
  } catch {
    return [];
  }
}

export function dbCounts() {
  const db = openSqlite();
  if (!db) return null;
  try {
    const one = (sqlText: string) => Number(db.prepare(sqlText).all()[0]?.n ?? 0);
    return {
      users: one("select count(*) as n from users"),
      orders: one("select count(*) as n from orders"),
      delivered: one("select count(*) as n from orders where delivered_at is not null"),
      activeSessions: one("select count(*) as n from sessions where exp > " + Date.now()),
      messages: one("select count(*) as n from messages"),
      mail: one("select count(*) as n from mail"),
      revenue: Number(db.prepare("select coalesce(sum(total),0) as n from orders").all()[0]?.n ?? 0),
      events: one("select count(*) as n from audit"),
    };
  } catch {
    return null;
  }
}

export function nextId(prefix: string) {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${new Date().getFullYear()}-${rand}`;
}

export function pickupCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function newOrderId() {
  return `CC-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;
}

export function dbLocation() {
  return openSqlite() ? SQLITE_FILE : FILE;
}

export function sqliteFile() {
  return SQLITE_FILE;
}

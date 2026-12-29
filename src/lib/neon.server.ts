import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Neon Serverless Postgres client for server functions.
 *
 * Uses the HTTP driver, so it works in edge/worker runtimes with no pool.
 * Set DATABASE_URL (postgresql://...neon.tech/neondb?sslmode=require) in the
 * project secrets. Everything here is server-only: never import it from a
 * component that renders on the client.
 */
let client: NeonQueryFunction<false, false> | null = null;

export function neonConfigured(): boolean {
  return Boolean(process.env["DATABASE_URL"]);
}

export function db(): NeonQueryFunction<false, false> {
  const url = process.env["DATABASE_URL"];
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add the Neon connection string to the project secrets.",
    );
  }
  if (!client) client = neon(url);
  return client;
}

/** Cheap health probe for /api/health and the Settings screen. */
export async function dbHealth(): Promise<{ ok: boolean; error?: string }> {
  if (!neonConfigured()) return { ok: false, error: "DATABASE_URL not set" };
  try {
    const rows = await db()`select 1 as ok`;
    return { ok: rows.length > 0 };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/* ------------------------------------------------------------------ *
 * Tables for the visa workspace (safe to run on every boot: IF NOT
 * EXISTS). Kept in one place so Lovable migrations stay reproducible.
 * ------------------------------------------------------------------ */
export async function ensureNeonSchema(): Promise<void> {
  const sql = db();
  await sql`
    create table if not exists visa_cases (
      id uuid primary key default gen_random_uuid(),
      reference text unique,
      applicant_name text,
      passport_number text,
      nationality text,
      destination_country text,
      visa_category text,
      stage text default 'intake',
      status text default 'open',
      eligibility_score integer,
      metadata jsonb default '{}'::jsonb,
      created_at timestamptz default now(),
      updated_at timestamptz default now()
    )
  `;
  await sql`
    create table if not exists agent_logs (
      id bigserial primary key,
      case_id uuid references visa_cases(id) on delete set null,
      agent_name text,
      kind text,
      prompt text,
      response text,
      provider text,
      latency_ms integer,
      created_at timestamptz default now()
    )
  `;
  await sql`
    create table if not exists knowledge_snapshots (
      id bigserial primary key,
      source_url text,
      title text,
      content text,
      fetched_at timestamptz default now()
    )
  `;
  await sql`
    create table if not exists telemetry_events (
      id bigserial primary key,
      session_id text,
      event text,
      path text,
      properties jsonb default '{}'::jsonb,
      created_at timestamptz default now()
    )
  `;
  await sql`create index if not exists visa_cases_ref_idx on visa_cases (reference)`;
  await sql`create index if not exists agent_logs_case_idx on agent_logs (case_id, created_at desc)`;
}

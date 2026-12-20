// Applies new SQL files from supabase/migrations to the database in SUPABASE_DB_URL.
// Already-applied files are skipped: they are recorded in supabase_migrations.schema_migrations,
// the same table the Supabase CLI uses, so the CLI and this script agree on what has run.
//
//   npm run db:migrate            apply new migrations (asks first)
//   npm run db:migrate -- --dry   show what would be applied, change nothing
//   add -- --yes                  to skip the question (needed where nobody can answer it)
//   npm run db:baseline           once, for a database set up by hand in the SQL Editor:
//                                 marks the migrations that already ran there as applied
//
// It talks to Postgres itself (the `pg` package) rather than through the Supabase CLI, whose
// `db push` kept losing its connection to the pooler ("Connection terminated unexpectedly")
// while a plain connection to the same address worked.
// Each file runs in a transaction of its own, together with its record: a file that fails
// changes nothing and stops the run, and the files before it stay applied. So a migration must
// not use what can't run in a transaction (CREATE INDEX CONCURRENTLY, ALTER TYPE ... ADD VALUE
// before Postgres 12).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import pg from "pg";

const DIR = "supabase/migrations";
// Migrations that were run by hand before this script existed.
const BASELINE = ["20261201000000", "20261201000100"];
const FILE = /^(\d{14})_(.+)\.sql$/;

function loadEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

loadEnvLocal();
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error(
    "SUPABASE_DB_URL is not set. Add it to .env.local:\n" +
      "Supabase Dashboard > Connect > Transaction pooler > URI (put your database password in it).",
  );
  process.exit(1);
}

const argv = process.argv.slice(2);
const dry = argv.includes("--dry");
const yes = argv.includes("--yes");
const baseline = argv.includes("--baseline");

/** Where the database is, without the password, for the messages. */
const target = (() => {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || 5432}`;
  } catch {
    return "the database";
  }
})();

const files = readdirSync(DIR)
  .map((name) => ({ name, m: name.match(FILE) }))
  .filter((f) => f.m)
  .map((f) => ({ file: f.name, version: f.m[1], name: f.m[2] }))
  .sort((a, b) => a.version.localeCompare(b.version));

// Supabase's pooler presents a certificate signed by Supabase's own authority, which Node does
// not know: the connection is still encrypted, the certificate's issuer is just not checked.
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20_000 });

async function ask(question) {
  if (yes) return true;
  if (!process.stdin.isTTY) {
    console.error("Nobody to ask here: run it again with -- --yes to go ahead.");
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

async function main() {
  console.log(`Target: ${target}`);
  await client.connect();

  // A new database has no record yet: made as the Supabase CLI makes it.
  if (!dry) {
    await client.query("create schema if not exists supabase_migrations");
    await client.query(
      "create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text)",
    );
  }
  const { rows } = await client
    .query("select version from supabase_migrations.schema_migrations")
    .catch((e) => (e.code === "42P01" || e.code === "3F000" ? { rows: [] } : Promise.reject(e)));
  const applied = new Set(rows.map((r) => r.version));

  if (baseline) {
    const marks = files.filter((f) => BASELINE.includes(f.version) && !applied.has(f.version));
    if (!marks.length) return console.log("Baseline migrations are already marked as applied.");
    console.log(`${dry ? "Would mark" : "Marking"} as applied (not run):\n${marks.map((f) => ` • ${f.file}`).join("\n")}`);
    if (dry) return;
    for (const f of marks) {
      await client.query("insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)", [f.version, f.name, []]);
    }
    return console.log("Done.");
  }

  const pending = files.filter((f) => !applied.has(f.version));
  if (!pending.length) return console.log("Remote database is up to date.");
  console.log(`${dry ? "Would apply" : "To apply"}:\n${pending.map((f) => ` • ${f.file}`).join("\n")}`);
  if (dry) return;
  if (!(await ask(`Apply ${pending.length} migration${pending.length === 1 ? "" : "s"} to ${target}?`))) {
    process.exitCode = 1;
    return console.log("Nothing changed.");
  }

  for (const f of pending) {
    const sql = readFileSync(`${DIR}/${f.file}`, "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)", [f.version, f.name, [sql]]);
      await client.query("commit");
      console.log(`Applied ${f.file}`);
    } catch (e) {
      await client.query("rollback").catch(() => {});
      console.error(`\n${f.file} failed, nothing of it was applied:\n  ${e.message}${e.position ? ` (at character ${e.position})` : ""}`);
      process.exitCode = 1;
      return;
    }
  }
  console.log("Finished.");
}

main()
  .catch((e) => {
    console.error(`Could not reach ${target}: ${e.message}`);
    process.exitCode = 1;
  })
  .finally(() => client.end().catch(() => {}));

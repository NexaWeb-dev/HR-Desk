// Runs the SQL migrations and database tests against a throwaway local
// PostgreSQL instance (needs initdb, pg_ctl and psql on PATH).
// The instance lives in a temporary folder and is deleted afterwards.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dataDir = mkdtempSync(join(tmpdir(), 'hrdesk-pg-'));
const port = String(54000 + Math.floor(Math.random() * 900));
const env = { ...process.env, PGPORT: port, PGHOST: 'localhost', PGUSER: 'postgres', PGPASSWORD: '' };

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', env, ...opts });
const psqlFile = (db, file) => {
  const r = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', file], { env, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  return { ok: r.status === 0, out };
};

let started = false;
let failed = false;
try {
  run('initdb', ['-D', dataDir, '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
  run('pg_ctl', ['-D', dataDir, '-o', `-p ${port} -c listen_addresses=localhost`, '-w', '-l', join(dataDir, 'server.log'), 'start'], { stdio: 'ignore' });
  started = true;
  run('createdb', ['hrdesk_test']);

  const steps = [
    join(root, 'supabase', 'tests', '00_supabase_mock.sql'),
    ...readdirSync(join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort()
      .map((f) => join(root, 'supabase', 'migrations', f)),
    join(root, 'supabase', 'tests', '10_payroll_tests.sql')
  ];
  for (const file of steps) {
    const { ok, out } = psqlFile('hrdesk_test', file);
    const lines = out.split(/\r?\n/).filter((l) => /PASS|FAIL|ERROR|PASSED/.test(l))
      .map((l) => l.replace(/^.*?NOTICE:\s*/, '  ').replace(/^psql:.*?ERROR:\s*/, '  ERROR: '));
    console.log(`\n▶ ${file.replace(root, '.')}`);
    if (lines.length) console.log(lines.join('\n'));
    if (!ok) {
      failed = true;
      if (!lines.length) console.log(out);
      break;
    }
  }
} finally {
  if (started) spawnSync('pg_ctl', ['-D', dataDir, '-m', 'fast', 'stop'], { env, stdio: 'ignore' });
  rmSync(dataDir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

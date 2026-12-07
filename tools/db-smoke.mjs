#!/usr/bin/env node
/**
 * NagarWatch database smoke test runner.
 *
 * Spins up a disposable local PostgreSQL 17 (bundled binaries from
 * @embedded-postgres/linux-x64), applies:
 *   1. tools/local-auth-stub.sql   (Supabase auth/storage emulation, local only)
 *   2. supabase/migrations/*.sql   (the real project migrations, in order)
 *   3. tools/smoke-tests*.sql      (behaviour + security assertions)
 * then prints a pass/fail table and stops the cluster.
 *
 * Usage: npm run db:smoke
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const toolsDir = path.join(root, 'tools')
const dataDir = path.join(toolsDir, '.pgdata')
const logFile = path.join(toolsDir, 'pglog.txt')
const port = 55432

// Platform-specific packages are optionalDependencies: npm installs only the
// one matching the current OS/arch and skips the others (no --force needed).
const platformPackages = {
  'win32-x64': '@embedded-postgres/windows-x64',
  'linux-x64': '@embedded-postgres/linux-x64',
  'linux-arm64': '@embedded-postgres/linux-arm64',
  'darwin-x64': '@embedded-postgres/darwin-x64',
  'darwin-arm64': '@embedded-postgres/darwin-arm64',
}

async function findBinaries() {
  const key = `${process.platform}-${process.arch}`
  const pkg = platformPackages[key]
  if (!pkg) throw new Error(`no embedded PostgreSQL package for ${key}`)
  const binaries = await import(pkg)
  if (!binaries.initdb || !binaries.pg_ctl) {
    throw new Error(`${pkg} did not export initdb/pg_ctl paths`)
  }
  return { initdb: binaries.initdb, pgCtl: binaries.pg_ctl }
}

function fail(msg) {
  console.error(`\n✗ ${msg}`)
  process.exitCode = 1
}

function run(cmd, args, label, options = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...options })
  if (res.status !== 0) {
    fail(`${label} failed:\n${res.stderr || res.stdout}`)
    return false
  }
  return true
}

async function waitForDb(retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const c = new pg.Client({ connectionString: `postgres://postgres@127.0.0.1:${port}/postgres` })
      await c.connect()
      await c.end()
      return true
    } catch {
      await new Promise((r) => setTimeout(r, 250))
    }
  }
  return false
}

async function runSql(client, sql, label) {
  try {
    await client.query(sql)
    return true
  } catch (err) {
    const firstCode = sql
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('--'))[0]
    fail(`${label}: ${err.message}\n  near: ${firstCode?.slice(0, 160)}`)
    return false
  }
}

async function main() {
  let binaries
  try {
    binaries = await findBinaries()
  } catch (err) {
    fail(`Could not load embedded PostgreSQL for ${process.platform}-${process.arch}: ${err.message}. Run "npm install" first.`)
    return
  }
  const { initdb, pgCtl } = binaries
  for (const b of [initdb, pgCtl]) {
    if (!fs.existsSync(b)) {
      fail(`PostgreSQL binaries not found at ${b}. Run "npm install" first (the platform package is an optionalDependency).`)
      return
    }
  }

  const fresh = true
  if (fresh) {
    fs.rmSync(dataDir, { recursive: true, force: true })
    console.log('· initdb (disposable cluster)')
    if (!run(initdb, ['-D', dataDir, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], 'initdb')) return
  }

  console.log('· starting temporary PostgreSQL on port', port)
  // On Windows the spawned postgres process inherits pg_ctl's stdio pipes;
  // without ignoring them spawnSync waits forever for those pipes to close.
  if (!run(pgCtl, ['-D', dataDir, '-o', `-p ${port} -c listen_addresses=127.0.0.1`, '-l', logFile, '-w', 'start'], 'pg_ctl start', { stdio: 'ignore' })) return

  let exitEarly = false
  try {
    if (!(await waitForDb())) {
      fail('database did not become ready; see tools/pglog.txt')
      return
    }

    const client = new pg.Client({ connectionString: `postgres://postgres@127.0.0.1:${port}/postgres` })
    await client.connect()

    // 1. Supabase emulation stub.
    if (!await runSql(client, fs.readFileSync(path.join(toolsDir, 'local-auth-stub.sql'), 'utf8'), 'auth/storage stub')) {
      exitEarly = true
    }

    // 2. Real migrations, in filename order, each as one atomic transaction.
    if (!exitEarly) {
      const migrations = fs.readdirSync(path.join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort()
      for (const m of migrations) {
        process.stdout.write(`· migration ${m} `)
        const ok = await runSql(client, fs.readFileSync(path.join(root, 'supabase', 'migrations', m), 'utf8'), `migration ${m}`)
        console.log(ok ? 'ok' : 'FAILED')
        if (!ok) {
          exitEarly = true
          break
        }
      }
    }

    // 3. Smoke test chunks, split on "-- @@" markers. Every smoke-tests*.sql
    //    file is picked up; smoke-tests.sql (setup) always runs first.
    if (!exitEarly) {
      const smokeFiles = fs
        .readdirSync(toolsDir)
        .filter((f) => /^smoke-tests.*\.sql$/.test(f))
        .sort((a, b) => (a === 'smoke-tests.sql' ? -1 : b === 'smoke-tests.sql' ? 1 : a.localeCompare(b)))
      for (const f of smokeFiles) {
        const content = fs.readFileSync(path.join(toolsDir, f), 'utf8')
        const chunks = content.split(/^-- @@\s*$/m).map((c) => c.trim()).filter(Boolean)
        for (let i = 0; i < chunks.length; i++) {
          const ok = await runSql(client, chunks[i], `${f} chunk ${i + 1}`)
          if (!ok) {
            exitEarly = true
            break
          }
        }
        if (exitEarly) break
      }
    }

    if (!exitEarly) {
      const { rows } = await client.query('select name, passed, detail from smoke.results order by id')
      const failed = rows.filter((r) => !r.passed)
      console.log('\n—— Database smoke test results ——')
      for (const r of rows) {
        console.log(`${r.passed ? '✓' : '✗'} ${r.name}${r.passed ? '' : `\n    detail: ${r.detail}`}`)
      }
      console.log(`\n${rows.length - failed.length}/${rows.length} assertions passed`)
      if (failed.length > 0) {
        console.error(`${failed.length} FAILED`)
        process.exitCode = 1
      } else {
        console.log('All database smoke tests passed.')
      }
    }
    await client.end().catch(() => {})
  } finally {
    if (process.argv.includes('--keep')) {
      console.log('· --keep: leaving PostgreSQL running on port', port)
    } else {
      run(pgCtl, ['-D', dataDir, '-w', 'stop'], 'pg_ctl stop', { stdio: 'ignore' })
    }
  }
}

main()

#!/usr/bin/env node
/*
 * Full migration via Supabase REST API (works without direct DB access).
 * Set env vars:
 *   SOURCE_URL, SOURCE_KEY, DEST_URL, DEST_KEY
 */
const { createClient } = require('@supabase/supabase-js');

const SOURCE_URL = process.env.SOURCE_URL;
const SOURCE_KEY = process.env.SOURCE_KEY;
const DEST_URL = process.env.DEST_URL;
const DEST_KEY = process.env.DEST_KEY;
const BATCH = parseInt(process.env.BATCH_SIZE || '500');

if (!SOURCE_URL || !SOURCE_KEY || !DEST_URL || !DEST_KEY) {
  console.error('Set SOURCE_URL, SOURCE_KEY, DEST_URL, DEST_KEY');
  process.exit(2);
}

const src = createClient(SOURCE_URL, SOURCE_KEY, { auth: { persistSession: false } });
const dst = createClient(DEST_URL, DEST_KEY, { auth: { persistSession: false } });

async function discoverTables() {
  // Try PostgREST OpenAPI endpoint
  try {
    const res = await fetch(`${SOURCE_URL}/rest/v1/`, {
      headers: { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` },
    });
    if (res.ok) {
      const json = await res.json();
      const names = new Set();
      // paths format: /table_name, /table_name?...
      if (json.paths) {
        for (const p of Object.keys(json.paths)) {
          const seg = p.replace(/^\//, '').split('/')[0].split('?')[0];
          if (seg && seg !== 'rpc') names.add(seg);
        }
      }
      // definitions format
      if (json.definitions) {
        for (const k of Object.keys(json.definitions)) {
          if (k !== 'definitions' && typeof json.definitions[k] === 'object' && json.definitions[k].type === 'object')
            names.add(k);
        }
      }
      const tables = [...names].filter(n => n && !n.startsWith('_'));
      if (tables.length > 0) return tables;
    }
  } catch (e) {
    console.warn('OpenAPI discovery failed, trying alternative...');
  }

  // Try common table names
  const common = ['todos', 'users', 'profiles', 'posts', 'items', 'products', 'orders', 'messages', 'notifications', 'settings', 'categories', 'comments', 'likes', 'bookmarks', 'files', 'contacts'];
  const found = [];
  for (const t of common) {
    const { error } = await src.from(t).select('*', { count: 'exact', head: true });
    if (!error) found.push(t);
    else if (!error.message?.includes('does not exist')) break;
  }
  return found;
}

async function migrateTable(table) {
  console.log(`\n📦 ${table}`);
  // Count
  const { count, error: cntErr } = await src.from(table).select('*', { count: 'exact', head: true });
  if (cntErr) { console.log(`  ⚠ skip: ${cntErr.message}`); return { table, rows: 0, err: cntErr.message }; }
  if (!count) { console.log(`  → 0 rows`); return { table, rows: 0 }; }
  console.log(`  → ${count} rows`);

  let offset = 0, migrated = 0;
  while (offset < count) {
    const { data, error } = await src.from(table).select('*').range(offset, offset + BATCH - 1);
    if (error) { console.error(`  ❌ read: ${error.message}`); return { table, rows: migrated, err: error.message }; }
    if (!data?.length) break;

    const { error: insErr } = await dst.from(table).upsert(data, { ignoreDuplicates: true });
    if (insErr) {
      // try plain insert
      const { error: ins2 } = await dst.from(table).insert(data);
      if (ins2) {
        console.error(`  ❌ insert: ${ins2.message}`);
        return { table, rows: migrated, err: ins2.message };
      }
    }
    migrated += data.length;
    offset += data.length;
    if (offset % (BATCH * 5) === 0) console.log(`  → ${migrated}/${count}`);
  }
  console.log(`  ✅ ${migrated} rows`);
  return { table, rows: migrated };
}

async function main() {
  console.log('╔═══════════════════════════════╗');
  console.log('║  SUPABASE FULL MIGRATION     ║');
  console.log('╚═══════════════════════════════╝');
  console.log(`Source: ${SOURCE_URL}`);
  console.log(`Dest:   ${DEST_URL}\n`);

  // Discover
  console.log('🔍 Discovering tables...');
  const tables = await discoverTables();
  if (!tables.length) {
    console.error('No tables found. Set TABLES=table1,table2 env var.');
    process.exit(2);
  }
  console.log(`Found ${tables.length}: ${tables.join(', ')}`);

  // Migrate
  const results = [];
  let total = 0;
  for (const t of tables) {
    const r = await migrateTable(t);
    results.push(r);
    total += r.rows;
  }

  console.log('\n═══════════════════════════════');
  console.log(`🏁 Done: ${total} rows in ${results.length} tables`);
  for (const r of results) console.log(`  ${r.err ? '❌' : '✅'} ${r.table}: ${r.rows}`);

  // Auth users (if auth tables accessible)
  console.log('\n👤 Auth users...');
  try {
    const authRes = await fetch(`${SOURCE_URL}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` },
    });
    if (authRes.ok) {
      const { users } = await authRes.json();
      console.log(`  Source has auth users accessible (sample: ${users?.length || 0})`);
    } else {
      console.log(`  Auth users not accessible (${authRes.status})`);
    }
  } catch (e) {
    console.log(`  Auth check failed: ${e.message}`);
  }
}

main().catch(e => { console.error('Fatal:', e); process.exit(4); });

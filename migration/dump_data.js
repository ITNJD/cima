#!/usr/bin/env node
/*
 * Dump all data from source as SQL INSERT statements.
 * Outputs SQL ready to run in destination SQL Editor.
 * 
 * Usage:
 *   $env:SOURCE_URL="https://..."
 *   $env:SOURCE_KEY="sb_secret_..."
 *   node migration/dump_data.js > migration/full_export.sql
 */
const { createClient } = require('@supabase/supabase-js');

const SOURCE_URL = process.env.SOURCE_URL;
const SOURCE_KEY = process.env.SOURCE_KEY;

if (!SOURCE_URL || !SOURCE_KEY) {
  console.error('Set SOURCE_URL and SOURCE_KEY');
  process.exit(2);
}

const src = createClient(SOURCE_URL, SOURCE_KEY, { auth: { persistSession: false } });

function pgEscape(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'string') return `'${val.replace(/'/g, "''").replace(/\\/g, '\\\\')}'`;
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'object') {
    if (Array.isArray(val)) {
      const items = val.map(v => pgEscape(v)).join(',');
      return `ARRAY[${items}]::text[]`;
    }
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return String(val);
}

async function dumpTable(table) {
  const { count, error: cntErr } = await src.from(table).select('*', { count: 'exact', head: true });
  if (cntErr) {
    console.log(`-- ERROR: ${table} - ${cntErr.message}`);
    return { table, rows: 0 };
  }
  if (!count) {
    console.log(`-- ${table}: 0 rows, skipping`);
    return { table, rows: 0 };
  }

  console.log(`-- ${table}: ${count} rows`);
  
  // Get one row to know columns
  const { data: sample } = await src.from(table).select('*').limit(1);
  if (!sample || sample.length === 0) {
    console.log(`-- ${table}: no data`);
    return { table, rows: 0 };
  }

  const cols = Object.keys(sample[0]);
  const colList = cols.map(c => `"${c}"`).join(', ');

  const BATCH = 500;
  let offset = 0;

  while (offset < count) {
    const { data, error } = await src.from(table).select('*').range(offset, offset + BATCH - 1);
    if (error) {
      console.log(`-- ERROR fetching ${table} at offset ${offset}: ${error.message}`);
      break;
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      const values = cols.map(c => pgEscape(row[c])).join(', ');
      console.log(`INSERT INTO public."${table}" (${colList}) VALUES (${values}) ON CONFLICT DO NOTHING;`);
    }

    offset += data.length;
  }

  console.log(`-- ${table}: done (${count} rows exported)`);
  return { table, rows: count };
}

async function main() {
  console.log('-- ================================================');
  console.log('-- Supabase Full Data Export');
  console.log('-- Source: ' + SOURCE_URL);
  console.log('-- Generated: ' + new Date().toISOString());
  console.log('-- ================================================');
  console.log('');

  // Discover tables
  const res = await fetch(`${SOURCE_URL}/rest/v1/`, {
    headers: { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` },
  });
  const json = await res.json();
  const tables = new Set();
  if (json.paths) {
    for (const p of Object.keys(json.paths)) {
      const seg = p.replace(/^\//, '').split('/')[0].split('?')[0];
      if (seg && seg !== 'rpc' && !seg.startsWith('_')) tables.add(seg);
    }
  }
  const tableList = [...tables];
  console.log(`-- Tables found: ${tableList.join(', ')}`);
  console.log('');

  for (const t of tableList) {
    await dumpTable(t);
    console.log('');
  }

  console.log('-- ================================================');
  console.log('-- Export complete');
  console.log('-- ================================================');
}

main().catch(e => { console.error('Fatal:', e); process.exit(4); });

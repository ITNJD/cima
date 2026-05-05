#!/usr/bin/env node
/*
 * Full pg-based migration: auto-discovers tables and migrates all data.
 * Usage:
 *   $env:SOURCE_PG="postgresql://..."
 *   $env:DEST_PG="postgresql://..."
 *   node migrate_pg_full.js
 */
const { Client } = require('pg');

const SOURCE_PG = process.env.SOURCE_PG;
const DEST_PG = process.env.DEST_PG;

if (!SOURCE_PG || !DEST_PG) {
  console.error('Missing SOURCE_PG or DEST_PG');
  process.exit(2);
}

async function main() {
  const src = new Client({ connectionString: SOURCE_PG });
  const dst = new Client({ connectionString: DEST_PG });

  await src.connect();
  await dst.connect();
  console.log('Connected to both databases.\n');

  // 1. Discover all user tables
  const { rows: tables } = await src.query(
    `SELECT table_schema, table_name FROM information_schema.tables
     WHERE table_schema NOT IN ('pg_catalog','information_schema','auth','storage','realtime','supabase_functions','supabase_migrations','vault','pgsodium','extensions','graphql','graphql_public','pgtle')
     AND table_type = 'BASE TABLE'
     ORDER BY table_schema, table_name`
  );

  if (tables.length === 0) {
    console.log('No user tables found.');
    await src.end();
    await dst.end();
    return;
  }

  console.log(`Found ${tables.length} tables:`);
  tables.forEach(t => console.log(`  - ${t.table_schema}.${t.table_name}`));

  // 2. Get column info for each table
  const batchSize = 1000;
  let totalRows = 0;

  for (const { table_schema, table_name } of tables) {
    const schema = table_schema;
    const table = table_name;
    const fullName = `${schema}.${table}`;

    // Get columns
    const { rows: cols } = await src.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position`,
      [schema, table]
    );
    if (cols.length === 0) {
      console.log(`  ${fullName}: no columns, skip`);
      continue;
    }
    const colNames = cols.map(c => c.column_name);
    const colQuoted = colNames.map(c => `"${c}"`);

    // Count rows
    const { rows: cnt } = await src.query(`SELECT COUNT(*)::int AS n FROM "${schema}"."${table}"`);
    const rowCount = cnt[0].n;
    console.log(`\n📦 ${fullName} (${rowCount} rows, ${cols.length} cols)`);

    if (rowCount === 0) {
      console.log(`  → empty, skip`);
      continue;
    }

    let offset = 0;
    let migrated = 0;

    while (offset < rowCount) {
      const { rows: batch } = await src.query(
        `SELECT ${colQuoted.join(',')} FROM "${schema}"."${table}" ORDER BY 1 LIMIT ${batchSize} OFFSET ${offset}`
      );
      if (batch.length === 0) break;

      const placeholders = batch.map(
        (_, ri) => '(' + colNames.map((_, ci) => `$${ri * colNames.length + ci + 1}`).join(',') + ')'
      ).join(',');
      const values = batch.flatMap(r => colNames.map(cn => r[cn]));

      const insertSQL = `INSERT INTO "${schema}"."${table}" (${colQuoted.join(',')}) VALUES ${placeholders}`;
      try {
        await dst.query(insertSQL, values);
        migrated += batch.length;
      } catch (e) {
        if (e.code === '23505') {
          // unique violation – try upsert
          console.log(`  ⚠ duplicate key at batch ~${offset}, retrying with ON CONFLICT DO NOTHING`);
          const upsertSQL = `INSERT INTO "${schema}"."${table}" (${colQuoted.join(',')}) VALUES ${placeholders} ON CONFLICT DO NOTHING`;
          const { rowCount: inserted } = await dst.query(upsertSQL, values);
          migrated += parseInt(inserted || 0);
        } else {
          console.error(`  ❌ ${fullName}: insert error at offset ${offset}: ${e.message}`);
          break;
        }
      }

      offset += batch.length;
      if (offset % (batchSize * 5) === 0 || offset >= rowCount) {
        console.log(`  → ${migrated}/${rowCount} rows`);
      }
    }
    totalRows += migrated;
    console.log(`  ✅ ${fullName}: ${migrated} rows done`);
  }

  console.log(`\n🏁 Total: ${totalRows} rows across ${tables.length} tables`);
  await src.end();
  await dst.end();
}

main().catch(e => { console.error('Fatal:', e); process.exit(4); });

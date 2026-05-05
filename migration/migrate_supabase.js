#!/usr/bin/env node
/* Simple data migration scaffold between two Postgres databases (source -> destination).
 * Usage (example):
 *  SOURCE_PG="<source-dsn>" DEST_PG="<dest-dsn>" TABLES="table1,table2" node migration/migrate_supabase.js
 */

const { Client } = require('pg');

async function main() {
  const SOURCE_PG = process.env.SOURCE_PG;
  const DEST_PG = process.env.DEST_PG;
  const TABLES = (process.env.TABLES || '').split(',').map(s => s.trim()).filter(Boolean);
  const SCHEMA = (process.env.TABLE_SCHEMA || 'public');

  if (!SOURCE_PG || !DEST_PG) {
    console.error('SOURCE_PG and DEST_PG environment variables are required.');
    process.exit(2);
  }
  if (TABLES.length === 0) {
    console.error('TABLES environment variable is required and should list comma-separated table names.');
    process.exit(2);
  }

  const src = new Client({ connectionString: SOURCE_PG });
  const dst = new Client({ connectionString: DEST_PG });

  try {
    await src.connect();
    await dst.connect();
  } catch (e) {
    console.error('Failed to connect to databases:', e);
    process.exit(3);
  }

  const batchSize = 1000; // number of rows per insert batch

  async function getColumns(table) {
    const res = await src.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position`,
      [SCHEMA, table]
    );
    return res.rows.map(r => r.column_name);
  }

  async function migrateTable(table) {
    console.log(`Migrating ${SCHEMA}.${table}...`);
    let cols;
    try {
      cols = await getColumns(table);
    } catch (e) {
      console.error(`Failed to get columns for ${SCHEMA}.${table}:`, e);
      return;
    }
    if (cols.length === 0) {
      console.log(`No columns found for ${SCHEMA}.${table}, skipping.`);
      return;
    }

    // Begin transaction on destination for table data migration
    await dst.query('BEGIN');
    try {
      // Copy in batches
      let offset = 0;
      while (true) {
        const query = `SELECT ${cols.map(c => `"${c}"`).join(',')} FROM ${SCHEMA}."${table}" ORDER BY 1 LIMIT $1 OFFSET $2`;
        const batch = await src.query(query, [batchSize, offset]);
        const rows = batch.rows;
        if (rows.length === 0) break;

        // Build multi-row INSERT
        const placeholders = rows.map((_, ri) => '(' + cols.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(',') + ')').join(',');
        const values = rows.flatMap(r => cols.map(c => r[c]));
        const insertSql = `INSERT INTO ${SCHEMA}."${table}" (${cols.map(c => `"${c}"`).join(',')}) VALUES ${placeholders}`;
        await dst.query(insertSql, values);
        offset += rows.length;
        // Optional: log progress occasionally
        if (offset % (batchSize * 5) === 0) {
          console.log(`Migrated ${offset} rows in ${SCHEMA}.${table}`);
        }
      }
      await dst.query('COMMIT');
      console.log(`Finished ${SCHEMA}.${table}`);
    } catch (e) {
      await dst.query('ROLLBACK');
      console.error(`Error migrating ${SCHEMA}.${table}:`, e);
    }
  }

  for (const t of TABLES) {
    try {
      await migrateTable(t);
    } catch (e) {
      console.error(`Unhandled error migrating ${SCHEMA}.${t}:`, e);
    }
  }

  await src.end();
  await dst.end();
}

main().catch((e) => {
  console.error('Migration failed with unexpected error:', e);
  process.exit(4);
});

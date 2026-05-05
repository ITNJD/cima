#!/usr/bin/env node
/*
 * Full Supabase project migration: tables → auth users → storage
 * Requires service_role keys for both source and destination projects.
 *
 * Usage:
 *   npm install
 *   $env:SOURCE_URL="https://xxx.supabase.co"
 *   $env:SOURCE_KEY="eyJh...service_role..."
 *   $env:DEST_URL="https://yyy.supabase.co"
 *   $env:DEST_KEY="eyJh...service_role..."
 *   $env:TABLES="table1,table2"       # optional, auto-discovers if omitted
 *   $env:SKIP_AUTH="1"                # skip auth user migration
 *   $env:SKIP_STORAGE="1"             # skip storage migration
 *   $env:BATCH_SIZE="500"             # rows per batch (default 500)
 *   node migrate_full.js
 */

const { createClient } = require('@supabase/supabase-js');

const SOURCE_URL = process.env.SOURCE_URL;
const SOURCE_KEY = process.env.SOURCE_KEY;
const DEST_URL = process.env.DEST_URL;
const DEST_KEY = process.env.DEST_KEY;
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '500', 10);
const SKIP_AUTH = process.env.SKIP_AUTH === '1';
const SKIP_STORAGE = process.env.SKIP_STORAGE === '1';

if (!SOURCE_URL || !SOURCE_KEY || !DEST_URL || !DEST_KEY) {
  console.error('Missing required env vars: SOURCE_URL, SOURCE_KEY, DEST_URL, DEST_KEY');
  console.error('These must be service_role keys from Project Settings > API.');
  process.exit(2);
}

const srcClient = createClient(SOURCE_URL, SOURCE_KEY, { auth: { persistSession: false } });
const dstClient = createClient(DEST_URL, DEST_KEY, { auth: { persistSession: false } });

// ---------------------------------------------------------------------------
// TABLE DISCOVERY
// ---------------------------------------------------------------------------
async function discoverTables() {
  // Try PostgREST root endpoint for table list
  try {
    const res = await fetch(`${SOURCE_URL}/rest/v1/`, {
      headers: { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.definitions) {
      const tables = Object.keys(data.definitions).filter(
        (k) => k !== 'definitions' && k !== 'paths' && data.definitions[k]?.type === 'object'
      );
      return tables.filter((t) => !t.startsWith('/') && !t.includes('.'));
    }
    if (data.paths) {
      const tables = Object.keys(data.paths)
        .map((p) => p.replace(/^\//, '').split('/')[0])
        .filter((v, i, a) => a.indexOf(v) === i);
      return tables;
    }
  } catch {
    // fallback
  }
  return null;
}

// ---------------------------------------------------------------------------
// DATA MIGRATION (tables)
// ---------------------------------------------------------------------------
async function getRowCount(client, table) {
  const { count, error } = await client.from(table).select('*', { count: 'exact', head: true });
  if (error) {
    console.warn(`  ⚠  count query failed for ${table}: ${error.message}`);
    return null;
  }
  return count;
}

async function migrateTable(table) {
  console.log(`\n📦 Migrating table: ${table}`);

  // Count rows
  const total = await getRowCount(srcClient, table);
  if (total === 0) {
    console.log(`  → 0 rows, skipping.`);
    return { table, rows: 0, status: 'empty' };
  }
  console.log(`  → ${total ?? '?'} rows in source`);

  let migrated = 0;
  let rangeStart = 0;

  // Delete existing rows in destination (optional – remove if you want upsert)
  // await dstClient.from(table).delete().neq('id', '__noop__'); // careful!

  while (true) {
    const rangeEnd = rangeStart + BATCH_SIZE - 1;
    const { data, error } = await srcClient
      .from(table)
      .select('*')
      .range(rangeStart, rangeEnd);
    if (error) {
      console.error(`  ❌ read error at offset ${rangeStart}: ${error.message}`);
      return { table, rows: migrated, status: 'error' };
    }
    if (!data || data.length === 0) break;

    const { error: insErr } = await dstClient.from(table).upsert(data, { onConflict: 'id' });
    if (insErr) {
      // Try simple insert if upsert fails (maybe no 'id' column)
      const { error: insErr2 } = await dstClient.from(table).insert(data);
      if (insErr2) {
        console.error(`  ❌ insert error at offset ${rangeStart}: ${insErr2.message}`);
        return { table, rows: migrated, status: 'error' };
      }
    }

    migrated += data.length;
    rangeStart += data.length;
    if (total && migrated % (BATCH_SIZE * 5) === 0) {
      console.log(`  → migrated ${migrated}/${total} rows...`);
    }
  }

  console.log(`  ✅ ${table}: ${migrated} rows migrated`);
  return { table, rows: migrated, status: 'ok' };
}

async function migrateAllTables(tableList) {
  console.log('\n═══════════════════════════════════════');
  console.log('  TABLE DATA MIGRATION');
  console.log('═══════════════════════════════════════');
  const results = [];
  for (const table of tableList) {
    results.push(await migrateTable(table));
  }
  return results;
}

// ---------------------------------------------------------------------------
// AUTH USER MIGRATION
// ---------------------------------------------------------------------------
async function migrateAuthUsers() {
  console.log('\n═══════════════════════════════════════');
  console.log('  AUTH USER MIGRATION');
  console.log('═══════════════════════════════════════');

  const allUsers = [];
  let page = 1;
  const perPage = 100;

  // Fetch all users from source using Auth Admin API
  while (true) {
    const url = `${SOURCE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`;
    const res = await fetch(url, {
      headers: { apikey: SOURCE_KEY, Authorization: `Bearer ${SOURCE_KEY}` },
    });
    if (!res.ok) {
      console.error(`  ❌ Failed to list source users: ${res.status} ${res.statusText}`);
      const body = await res.text();
      console.error(`     ${body}`);
      return [];
    }
    const data = await res.json();
    if (!data || !data.users || data.users.length === 0) break;
    allUsers.push(...data.users);
    if (data.users.length < perPage) break;
    page++;
  }

  console.log(`  → Found ${allUsers.length} users in source`);

  if (allUsers.length === 0) return [];

  let migrated = 0;
  for (const user of allUsers) {
    const payload = {
      email: user.email,
      email_confirm: user.email_confirmed_at ? true : false,
      phone: user.phone || undefined,
      phone_confirm: user.phone_confirmed_at ? true : false,
      user_metadata: user.raw_user_meta_data || user.user_metadata || {},
      app_metadata: user.raw_app_meta_data || {},
      role: user.role || 'authenticated',
      ban_duration: user.banned_until ? 'none' : undefined,
      password: undefined, // cannot copy password hash – user must reset
    };

    // Remove undefined keys
    Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

    const url = `${DEST_URL}/auth/v1/admin/users`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: DEST_KEY,
        Authorization: `Bearer ${DEST_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      migrated++;
    } else {
      const errBody = await res.text();
      console.warn(`  ⚠  Failed to migrate user ${user.email}: ${res.status} ${errBody.substring(0, 200)}`);
    }

    if (migrated % 50 === 0 && migrated > 0) {
      console.log(`  → migrated ${migrated}/${allUsers.length} users...`);
    }
  }

  console.log(`  ✅ Auth users: ${migrated}/${allUsers.length} migrated`);
  return allUsers;
}

// ---------------------------------------------------------------------------
// STORAGE MIGRATION
// ---------------------------------------------------------------------------
async function migrateStorage() {
  console.log('\n═══════════════════════════════════════');
  console.log('  STORAGE MIGRATION');
  console.log('═══════════════════════════════════════');

  // List buckets in source
  const { data: buckets, error: bucketErr } = await srcClient.storage.listBuckets();
  if (bucketErr) {
    console.error(`  ❌ Failed to list buckets: ${bucketErr.message}`);
    return [];
  }
  if (!buckets || buckets.length === 0) {
    console.log('  → No buckets found.');
    return [];
  }

  const results = [];
  for (const bucket of buckets) {
    console.log(`\n  🪣 Bucket: ${bucket.name} (${bucket.public ? 'public' : 'private'})`);

    // Ensure bucket exists in destination
    const { data: dstBuckets } = await dstClient.storage.listBuckets();
    const exists = dstBuckets?.some((b) => b.name === bucket.name);
    if (!exists) {
      const { error: createErr } = await dstClient.storage.createBucket(bucket.name, {
        public: bucket.public ?? false,
      });
      if (createErr) {
        console.error(`    ❌ Failed to create destination bucket: ${createErr.message}`);
        results.push({ bucket: bucket.name, files: 0, status: 'error' });
        continue;
      }
      console.log(`    → Created bucket in destination`);
    }

    // List all files (recursive)
    let files = [];
    try {
      const { data: fileList, error: listErr } = await srcClient.storage.from(bucket.name).list();
      if (listErr) {
        console.error(`    ❌ List error: ${listErr.message}`);
        results.push({ bucket: bucket.name, files: 0, status: 'error' });
        continue;
      }
      files = fileList || [];
    } catch (e) {
      console.error(`    ❌ List error: ${e.message}`);
      continue;
    }

    if (files.length === 0) {
      console.log(`    → 0 files`);
      results.push({ bucket: bucket.name, files: 0, status: 'ok' });
      continue;
    }

    let copied = 0;
    for (const file of files) {
      const fileName = file.name;
      // Download from source
      const { data: blob, error: dlErr } = await srcClient.storage.from(bucket.name).download(fileName);
      if (dlErr) {
        console.warn(`    ⚠  download failed for ${fileName}: ${dlErr.message}`);
        continue;
      }
      // Upload to destination
      const { error: upErr } = await dstClient.storage.from(bucket.name).upload(fileName, blob, {
        upsert: true,
        contentType: file.metadata?.mimetype || undefined,
      });
      if (upErr) {
        console.warn(`    ⚠  upload failed for ${fileName}: ${upErr.message}`);
      } else {
        copied++;
      }
    }

    console.log(`    ✅ ${copied}/${files.length} files copied`);
    results.push({ bucket: bucket.name, files: copied, status: 'ok' });
  }

  return results;
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function main() {
  console.log('╔═══════════════════════════════════════╗');
  console.log('║   SUPABASE FULL PROJECT MIGRATION    ║');
  console.log('╚═══════════════════════════════════════╝');
  console.log(`Source: ${SOURCE_URL}`);
  console.log(`Dest:   ${DEST_URL}`);

  // 1. Resolve tables
  let tables = process.env.TABLES
    ? process.env.TABLES.split(',').map((s) => s.trim()).filter(Boolean)
    : null;

  if (!tables || tables.length === 0) {
    console.log('\n🔍 Auto-discovering tables...');
    tables = await discoverTables();
    if (!tables || tables.length === 0) {
      console.error('❌ Could not auto-discover tables. Set TABLES env var (comma-separated).');
      process.exit(2);
    }
    console.log(`  → Discovered ${tables.length} tables: ${tables.join(', ')}`);
  }

  // 2. Migrate tables
  const tableResults = await migrateAllTables(tables);

  // 3. Migrate auth users
  let authUsers = [];
  if (!SKIP_AUTH) {
    authUsers = await migrateAuthUsers();
  } else {
    console.log('\n⏭  Skipping auth user migration (SKIP_AUTH=1)');
  }

  // 4. Migrate storage
  let storageResults = [];
  if (!SKIP_STORAGE) {
    storageResults = await migrateStorage();
  } else {
    console.log('\n⏭  Skipping storage migration (SKIP_STORAGE=1)');
  }

  // 5. Summary
  console.log('\n═══════════════════════════════════════');
  console.log('  MIGRATION SUMMARY');
  console.log('═══════════════════════════════════════');
  console.log('Tables:');
  for (const r of tableResults) {
    console.log(`  ${r.status === 'ok' ? '✅' : '❌'} ${r.table}: ${r.rows} rows (${r.status})`);
  }
  console.log(`Auth users: ${authUsers.length} processed`);
  console.log('Storage:');
  for (const r of storageResults) {
    console.log(`  ${r.status === 'ok' ? '✅' : '❌'} ${r.bucket}: ${r.files} files (${r.status})`);
  }
  console.log('\n🏁 Migration complete.');
  console.log('⚠  IMPORTANT: Rotate all exposed keys after migration.');
}

main().catch((e) => {
  console.error('❌ Fatal error:', e);
  process.exit(4);
});

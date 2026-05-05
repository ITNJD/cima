const { Client } = require('pg');

async function test() {
  const c = new Client({ connectionString: 'postgresql://postgres:qrVGzshlOUbNvhhz@db.qgjtopceqcuwjebcfwre.supabase.co:5432/postgres', connectionTimeoutMillis: 10000 });
  try {
    await c.connect();
    console.log('PG CONNECTED!');
    const res = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
    console.log(res.rows.map(r => r.table_name).join(', '));
    await c.end();
  } catch (e) {
    console.log('PG fail:', e.code, e.message.substring(0, 150));
  }
}
test();

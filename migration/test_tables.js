const { createClient } = require('@supabase/supabase-js');

const dst = createClient('https://qgjtopceqcuwjebcfwre.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o',
  { auth: { persistSession: false } });

async function test() {
  const failTables = ['site_content', 'news_ticker', 'artist_articles', 'user_roles', 'artists'];
  for (const t of failTables) {
    // Try select
    const { data, error } = await dst.from(t).select('*').limit(1);
    console.log(`${t}: select -> ${error ? error.message : 'ok, ' + JSON.stringify(data?.length) + ' rows'}`);
    // Try insert one dummy row
    const { error: insErr } = await dst.from(t).insert({});
    console.log(`${t}: insert -> ${insErr ? insErr.message : 'ok'}`);
  }
}
test();

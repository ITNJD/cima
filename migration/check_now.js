const { createClient } = require('@supabase/supabase-js');

const dst = createClient('https://qgjtopceqcuwjebcfwre.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o',
  { auth: { persistSession: false } });

async function main() {
  // Check root to see what PostgREST exposes
  const root = await fetch('https://qgjtopceqcuwjebcfwre.supabase.co/rest/v1/', {
    headers: { apikey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o', Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o' },
  });
  const json = await root.json();
  if (json.paths) {
    const tables = Object.keys(json.paths).map(p => p.replace(/^\//, '').split('/')[0]).filter((v,i,a) => a.indexOf(v)===i && v && v !== 'rpc');
    console.log('PostgREST sees:', tables.length, 'tables:', tables.join(', '));
  } else {
    console.log('No paths in response');
  }

  // Try direct table access
  const tests = ['artists','movies','site_content','news_ticker','user_roles'];
  for (const t of tests) {
    const { data, error } = await dst.from(t).select('*').limit(1);
    console.log(`${t}: ${error ? error.message : data.length + ' rows'}`);
  }
}
main();

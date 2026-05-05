const { createClient } = require('@supabase/supabase-js');

const dst = createClient('https://qgjtopceqcuwjebcfwre.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o',
  { auth: { persistSession: false } });

async function main() {
  // 1. Add admin role for it@newjerseyegypt.com
  const adminUserId = '47e3c326-8de8-4daa-8f2a-6e8b8e27fc4d';
  const { error: roleErr } = await dst.from('user_roles').upsert({ user_id: adminUserId, role: 'admin' }, { onConflict: 'user_id,role' });
  console.log('Admin role:', roleErr ? 'FAIL: ' + roleErr.message : 'OK');

  // 2. Create media bucket
  const { error: bucketErr } = await dst.storage.createBucket('media', { public: true });
  console.log('media bucket:', bucketErr ? (bucketErr.message.includes('exists') ? 'already exists' : 'FAIL: ' + bucketErr.message) : 'created');
  
  // 3. Create favicon bucket if needed
  const { error: favErr } = await dst.storage.createBucket('favicon', { public: true });
  console.log('favicon bucket:', favErr ? (favErr.message.includes('exists') ? 'already exists' : 'FAIL: ' + favErr.message) : 'created');
  
  // 4. List all buckets
  const { data: buckets } = await dst.storage.listBuckets();
  console.log('\nAll buckets:', buckets?.map(b => b.name).join(', '));
}
main();

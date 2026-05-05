const { createClient } = require('@supabase/supabase-js');

const DEST_URL = 'https://qgjtopceqcuwjebcfwre.supabase.co';
const DEST_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnanRvcGNlcWN1d2plYmNmd3JlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Nzg4NjQyNiwiZXhwIjoyMDkzNDYyNDI2fQ.33WSpGx2GNgKEbM1_Rgznkd1_JxtZzyDftssjo4sk9o';

const EMAIL = process.argv[2] || 'it@newjerseyegypt.com';
const NEW_PASSWORD = process.argv[3] || 'Password123!';

async function resetPassword() {
  // 1. Get user ID
  const res = await fetch(`${DEST_URL}/auth/v1/admin/users`, {
    headers: { apikey: DEST_KEY, Authorization: `Bearer ${DEST_KEY}` },
  });
  const { users } = await res.json();
  const user = users.find(u => u.email === EMAIL);
  if (!user) {
    console.log(`User ${EMAIL} not found.`);
    return;
  }
  console.log(`Found user: ${user.id} (${user.email})`);

  // 2. Update password via Admin API
  const updateRes = await fetch(`${DEST_URL}/auth/v1/admin/users/${user.id}`, {
    method: 'PUT',
    headers: {
      apikey: DEST_KEY,
      Authorization: `Bearer ${DEST_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: NEW_PASSWORD, email_confirm: true }),
  });
  
  if (updateRes.ok) {
    const updated = await updateRes.json();
    console.log(`Password updated for: ${updated.email}`);
    console.log(`Email: ${EMAIL}`);
    console.log(`New password: ${NEW_PASSWORD}`);
  } else {
    const err = await updateRes.text();
    console.log(`Failed: ${updateRes.status} - ${err}`);
  }
}

resetPassword();

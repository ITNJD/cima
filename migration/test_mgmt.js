const KEY = process.argv[2];
const REF = process.argv[3];

async function main() {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: "SELECT table_name FROM information_schema.tables WHERE table_schema='public' LIMIT 5"
    })
  });
  console.log('Status:', res.status);
  const txt = await res.text();
  console.log(txt.substring(0, 500));
}
main().catch(e => console.error(e));

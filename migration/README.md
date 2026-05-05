# Supabase Full Project Migration

## What it does
Copies an entire Supabase project:
- **Tables** – auto-discovers and migrates all data
- **Auth users** – copies user accounts (passwords NOT copied, users must reset)
- **Storage** – copies all buckets and files

## Prerequisites
- Node.js installed
- **service_role keys** for both source and destination projects
  - Get them from: Supabase Dashboard → Project Settings → API → `service_role` secret
  - ⚠ Do NOT share these keys. Set them as environment variables only.

## Setup

```powershell
cd migration
npm install
```

## Run

```powershell
# Set credentials (PowerShell)
$env:SOURCE_URL="https://source-project.supabase.co"
$env:SOURCE_KEY="eyJh...source-service-role..."
$env:DEST_URL="https://dest-project.supabase.co"
$env:DEST_KEY="eyJh...dest-service-role..."

# Optional: specify tables (auto-discovers if omitted)
$env:TABLES="posts,comments,profiles"

# Optional: skip parts
$env:SKIP_AUTH="1"       # skip auth user migration
$env:SKIP_STORAGE="1"    # skip storage migration
$env:BATCH_SIZE="500"    # rows per batch (default 500)

# Run migration
node migrate_full.js
```

## Important Notes
- **Schema must match** – destination must have same tables/columns as source. Use Supabase Migrations or `pg_dump --schema-only` first.
- **Auth passwords** – cannot be copied. Migrated users will need to use "Forgot Password" to reset.
- **RLS policies, functions, triggers** – not copied. Use `supabase db dump` + `supabase db push` for schema objects.
- **Rate limits** – large projects may hit API limits. Use smaller BATCH_SIZE if needed.

## After Migration
1. Rotate all exposed keys in Supabase Dashboard
2. Verify data integrity
3. Update application config to point to new project

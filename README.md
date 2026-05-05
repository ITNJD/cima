# Cima App

موقع سينما عربية - أفلام، فنانين، مقالات، ومعرض صور

## المتطلبات
- Node.js & npm
- حساب Supabase

## إعداد البيئة

```sh
npm install
```

انسخ `.env` واضبط المتغيرات:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## تشغيل التطوير

```sh
npm run dev
```

## البناء

```sh
npm run build
```

## التقنيات
- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS
- Supabase

## Edge Functions
- `cinema-chat` — مساعد السينما العربي (Gemini API)
- `extract-text-ocr` — استخراج النصوص من الصور (Google Vision)
- `manage-users` — إدارة المستخدمين والصلاحيات

## المهام الإضافية

أدوات النقل بين مشاريع Supabase موجودة في `migration/`.

-- Fix missing RLS policies for site_content INSERT/UPDATE/DELETE
-- Run this in Supabase Dashboard SQL Editor

DO $$
BEGIN
  -- site_content write policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'site_content' AND policyname = 'Auth can insert site_content') THEN
    CREATE POLICY "Auth can insert site_content" ON public.site_content FOR INSERT TO authenticated WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'site_content' AND policyname = 'Auth can update site_content') THEN
    CREATE POLICY "Auth can update site_content" ON public.site_content FOR UPDATE TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'site_content' AND policyname = 'Auth can delete site_content') THEN
    CREATE POLICY "Auth can delete site_content" ON public.site_content FOR DELETE TO authenticated USING (true);
  END IF;

  -- news_ticker write policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'news_ticker' AND policyname = 'Auth can insert news_ticker') THEN
    CREATE POLICY "Auth can insert news_ticker" ON public.news_ticker FOR INSERT TO authenticated WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'news_ticker' AND policyname = 'Auth can update news_ticker') THEN
    CREATE POLICY "Auth can update news_ticker" ON public.news_ticker FOR UPDATE TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'news_ticker' AND policyname = 'Auth can delete news_ticker') THEN
    CREATE POLICY "Auth can delete news_ticker" ON public.news_ticker FOR DELETE TO authenticated USING (true);
  END IF;
END;
$$;

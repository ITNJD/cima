-- ============================================
-- SUPABASE COMPLETE SCHEMA DUMP
-- Tables: 11 tables + extensions + functions + triggers + policies
-- ============================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "plpgsql" WITH SCHEMA "pg_catalog";
CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";

-- Type: app_role
DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('admin', 'user'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Function: has_role
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
    AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

-- Function: update_updated_at_column
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
    AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ============================================
-- TABLES
-- ============================================

-- 1. artists
CREATE TABLE IF NOT EXISTS public.artists (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    name text NOT NULL,
    image text,
    birth_year integer,
    death_year integer,
    biography text,
    role text[] DEFAULT '{}'::text[],
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- 2. movies
CREATE TABLE IF NOT EXISTS public.movies (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    title text NOT NULL,
    year integer NOT NULL,
    poster text,
    synopsis text,
    genre text[] DEFAULT '{}'::text[],
    duration integer,
    rating numeric(3,1),
    director text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- 3. artist_articles (depends on artists)
CREATE TABLE IF NOT EXISTS public.artist_articles (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    artist_id uuid NOT NULL REFERENCES public.artists(id) ON DELETE CASCADE,
    title text NOT NULL,
    content text,
    source text,
    published_date date,
    image_url text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- 4. artist_gallery (depends on artists)
CREATE TABLE IF NOT EXISTS public.artist_gallery (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    artist_id uuid NOT NULL REFERENCES public.artists(id) ON DELETE CASCADE,
    image_url text NOT NULL,
    caption text,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 5. movie_articles (depends on movies)
CREATE TABLE IF NOT EXISTS public.movie_articles (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
    title text NOT NULL,
    content text,
    source text,
    published_date date,
    image_url text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- 6. movie_artists (depends on movies + artists)
CREATE TABLE IF NOT EXISTS public.movie_artists (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
    artist_id uuid NOT NULL REFERENCES public.artists(id) ON DELETE CASCADE,
    role text NOT NULL,
    CONSTRAINT movie_artists_movie_id_artist_id_role_key UNIQUE (movie_id, artist_id, role)
);

-- 7. movie_gallery (depends on movies)
CREATE TABLE IF NOT EXISTS public.movie_gallery (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
    image_url text NOT NULL,
    caption text,
    created_at timestamptz DEFAULT now() NOT NULL
);

-- 8. user_roles (depends on auth.users)
CREATE TABLE IF NOT EXISTS public.user_roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role public.app_role NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role)
);

-- 9. user_settings (depends on auth.users)
CREATE TABLE IF NOT EXISTS public.user_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    user_id uuid NOT NULL,
    setting_key text NOT NULL,
    setting_value text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT user_settings_user_key UNIQUE (user_id, setting_key)
);

-- 10. site_content (standalone)
CREATE TABLE IF NOT EXISTS public.site_content (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    content_key text NOT NULL,
    content_type text NOT NULL,
    content_value text NOT NULL,
    description text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- 11. news_ticker (standalone)
CREATE TABLE IF NOT EXISTS public.news_ticker (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    content text NOT NULL,
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
);

-- ============================================
-- TRIGGERS (auto-update updated_at)
-- ============================================
CREATE TRIGGER update_artists_updated_at BEFORE UPDATE ON public.artists FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_movies_updated_at BEFORE UPDATE ON public.movies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_artist_articles_updated_at BEFORE UPDATE ON public.artist_articles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_movie_articles_updated_at BEFORE UPDATE ON public.movie_articles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_site_content_updated_at BEFORE UPDATE ON public.site_content FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_news_ticker_updated_at BEFORE UPDATE ON public.news_ticker FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- RLS + POLICIES
-- ============================================
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artist_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artist_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_ticker ENABLE ROW LEVEL SECURITY;

-- Public read access
CREATE POLICY "Anyone can view artists" ON public.artists FOR SELECT USING (true);
CREATE POLICY "Anyone can view movies" ON public.movies FOR SELECT USING (true);
CREATE POLICY "Anyone can view artist_articles" ON public.artist_articles FOR SELECT USING (true);
CREATE POLICY "Anyone can view artist_gallery" ON public.artist_gallery FOR SELECT USING (true);
CREATE POLICY "Anyone can view movie_articles" ON public.movie_articles FOR SELECT USING (true);
CREATE POLICY "Anyone can view movie_artists" ON public.movie_artists FOR SELECT USING (true);
CREATE POLICY "Anyone can view movie_gallery" ON public.movie_gallery FOR SELECT USING (true);
CREATE POLICY "Anyone can view site_content" ON public.site_content FOR SELECT USING (true);
CREATE POLICY "Auth can insert site_content" ON public.site_content FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth can update site_content" ON public.site_content FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth can delete site_content" ON public.site_content FOR DELETE TO authenticated USING (true);
CREATE POLICY "Anyone can view news_ticker" ON public.news_ticker FOR SELECT USING (true);

-- Authenticated write access for galleries/content
CREATE POLICY "Auth users can insert artists" ON public.artists FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth users can update artists" ON public.artists FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth users can delete artists" ON public.artists FOR DELETE TO authenticated USING (true);

CREATE POLICY "Auth users can insert movies" ON public.movies FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth users can update movies" ON public.movies FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth users can delete movies" ON public.movies FOR DELETE TO authenticated USING (true);

CREATE POLICY "Auth users can insert artist_gallery" ON public.artist_gallery FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth users can update artist_gallery" ON public.artist_gallery FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth users can delete artist_gallery" ON public.artist_gallery FOR DELETE TO authenticated USING (true);

CREATE POLICY "Auth users can insert movie_gallery" ON public.movie_gallery FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth users can update movie_gallery" ON public.movie_gallery FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth users can delete movie_gallery" ON public.movie_gallery FOR DELETE TO authenticated USING (true);

CREATE POLICY "Auth users can insert movie_artists" ON public.movie_artists FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Auth users can update movie_artists" ON public.movie_artists FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Auth users can delete movie_artists" ON public.movie_artists FOR DELETE TO authenticated USING (true);

-- Article policies (authenticated can manage)
CREATE POLICY "Auth can insert artist_articles" ON public.artist_articles FOR INSERT WITH CHECK ((auth.role() = 'authenticated'::text));
CREATE POLICY "Auth can update artist_articles" ON public.artist_articles FOR UPDATE USING ((auth.role() = 'authenticated'::text));
CREATE POLICY "Auth can delete artist_articles" ON public.artist_articles FOR DELETE USING ((auth.role() = 'authenticated'::text));

CREATE POLICY "Auth can insert movie_articles" ON public.movie_articles FOR INSERT WITH CHECK ((auth.role() = 'authenticated'::text));
CREATE POLICY "Auth can update movie_articles" ON public.movie_articles FOR UPDATE USING ((auth.role() = 'authenticated'::text));
CREATE POLICY "Auth can delete movie_articles" ON public.movie_articles FOR DELETE USING ((auth.role() = 'authenticated'::text));

-- User roles (admin-only management, self-view)
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING ((auth.uid() = user_id));
CREATE POLICY "Admins can manage roles" ON public.user_roles USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- User settings (self-management)
CREATE POLICY "Users can manage own settings" ON public.user_settings FOR ALL USING (auth.uid() = user_id);

-- ============================================
-- GRANTS
-- ============================================
GRANT ALL ON public.artists, public.movies, public.artist_articles, public.artist_gallery, public.movie_articles, public.movie_artists, public.movie_gallery, public.user_roles, public.user_settings, public.site_content, public.news_ticker TO anon, authenticated, service_role;

-- Refresh PostgREST
NOTIFY pgrst, 'reload schema';

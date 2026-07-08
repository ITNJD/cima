import { supabase } from "@/integrations/supabase/client";

interface SearchResult {
  type: "movie" | "artist" | "article" | "web";
  title: string;
  content: string;
  source: string;
}

function formatMovieContext(movies: any[]): SearchResult[] {
  return movies.map((m) => ({
    type: "movie" as const,
    title: m.title,
    content: `فيلم: ${m.title} (${m.year})
المخرج: ${m.director || "غير معروف"}
التصنيف: ${m.genre?.join("، ") || "غير محدد"}
التقييم: ${m.rating ? `${m.rating}/10` : "غير محدد"}
المدة: ${m.duration ? `${m.duration} دقيقة` : "غير محدد"}
الملخص: ${m.synopsis || "لا يوجد ملخص"}`,
    source: "قاعدة بيانات الموقع",
  }));
}

function formatArtistContext(artists: any[]): SearchResult[] {
  return artists.map((a) => ({
    type: "artist" as const,
    title: a.name,
    content: `فنان: ${a.name}
الأدوار: ${a.role?.join("، ") || "غير محدد"}
سنة الميلاد: ${a.birth_year || "غير معروفة"}
سنة الوفاة: ${a.death_year || "لا يزال على قيد الحياة"}
السيرة: ${a.biography || "لا توجد سيرة ذاتية"}`,
    source: "قاعدة بيانات الموقع",
  }));
}

function formatArticleContext(articles: any[]): SearchResult[] {
  return articles.map((a) => ({
    type: "article" as const,
    title: a.title,
    content: `مقال: ${a.title}
المصدر: ${a.source || "غير محدد"}
التاريخ: ${a.published_date ? new Date(a.published_date).toLocaleDateString("ar-EG") : "غير محدد"}
المحتوى: ${a.content?.substring(0, 500) || "لا يوجد محتوى"}`,
    source: "قاعدة بيانات الموقع",
  }));
}

async function searchDatabase(query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const searchTerm = `%${query}%`;

  const [moviesRes, artistsRes, movieArticlesRes, artistArticlesRes] = await Promise.allSettled([
    supabase
      .from("movies")
      .select("*")
      .or(`title.ilike.${searchTerm},director.ilike.${searchTerm},synopsis.ilike.${searchTerm}`)
      .limit(5),
    supabase
      .from("artists")
      .select("*")
      .or(`name.ilike.${searchTerm},biography.ilike.${searchTerm}`)
      .limit(5),
    supabase
      .from("movie_articles")
      .select("title, content, source, published_date")
      .or(`title.ilike.${searchTerm},content.ilike.${searchTerm}`)
      .limit(3),
    supabase
      .from("artist_articles")
      .select("title, content, source, published_date")
      .or(`title.ilike.${searchTerm},content.ilike.${searchTerm}`)
      .limit(3),
  ]);

  if (moviesRes.status === "fulfilled" && moviesRes.value.data?.length) {
    results.push(...formatMovieContext(moviesRes.value.data));
  }

  if (artistsRes.status === "fulfilled" && artistsRes.value.data?.length) {
    results.push(...formatArtistContext(artistsRes.value.data));
  }

  if (movieArticlesRes.status === "fulfilled" && movieArticlesRes.value.data?.length) {
    results.push(...formatArticleContext(movieArticlesRes.value.data));
  }

  if (artistArticlesRes.status === "fulfilled" && artistArticlesRes.value.data?.length) {
    results.push(...formatArticleContext(artistArticlesRes.value.data));
  }

  return results;
}

async function searchWikipedia(query: string): Promise<SearchResult[]> {
  try {
    const lang = /[\u0600-\u06FF]/.test(query) ? "ar" : "en";
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;

    const res = await fetch(url, {
      headers: { "User-Agent": "CimaApp/1.0" },
    });

    if (!res.ok) {
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=3`;
      const searchRes = await fetch(searchUrl, {
        headers: { "User-Agent": "CimaApp/1.0" },
      });
      const searchData = await searchRes.json();
      const pages = searchData?.query?.search || [];

      const results: SearchResult[] = [];
      for (const page of pages.slice(0, 2)) {
        const pageUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.title)}`;
        const pageRes = await fetch(pageUrl, {
          headers: { "User-Agent": "CimaApp/1.0" },
        });
        if (pageRes.ok) {
          const pageData = await pageRes.json();
          results.push({
            type: "web",
            title: pageData.title || page.title,
            content: pageData.extract || "لا يوجد ملخص",
            source: `${lang === "ar" ? "ويكيبيديا" : "Wikipedia"}`,
          });
        }
      }
      return results;
    }

    const data = await res.json();
    if (data.extract) {
      return [{
        type: "web" as const,
        title: data.title,
        content: data.extract,
        source: lang === "ar" ? "ويكيبيديا" : "Wikipedia",
      }];
    }

    return [];
  } catch {
    return [];
  }
}

async function searchWithCustomApi(query: string, apiUrl: string, apiKey: string): Promise<SearchResult[]> {
  try {
    const url = apiUrl.includes("customsearch")
      ? `${apiUrl}?key=${apiKey}&cx=${new URL(apiUrl).searchParams.get("cx") || ""}&q=${encodeURIComponent(query)}&lr=lang_ar&num=3`
      : apiUrl.includes("serpapi")
      ? `${apiUrl}?q=${encodeURIComponent(query)}&api_key=${apiKey}&hl=ar&num=3`
      : `${apiUrl}?q=${encodeURIComponent(query)}&key=${apiKey}&num=3`;

    const res = await fetch(url);
    if (!res.ok) return [];

    const data = await res.json();
    const items = data.items || data.organic_results || [];

    return items.slice(0, 3).map((item: any) => ({
      type: "web" as const,
      title: item.title,
      content: item.snippet || item.content || "لا يوجد ملخص",
      source: item.displayLink || item.source || "بحث ويب",
    }));
  } catch {
    return [];
  }
}

export type SearchSource = "database" | "web" | "none";

export async function searchChatContext(query: string): Promise<{
  results: SearchResult[];
  contextText: string;
  source: SearchSource;
}> {
  const dbResults = await searchDatabase(query);

  let results: SearchResult[];
  let source: SearchSource;

  if (dbResults.length > 0) {
    results = dbResults;
    source = "database";
  } else {
    const { data: siteContent } = await supabase
      .from("site_content")
      .select("content_key, content_value")
      .in("content_key", ["api_url_search", "api_key_search"])
      .limit(2);

    const contentMap = new Map(
      (siteContent || []).map((c) => [c.content_key, c.content_value])
    );
    const searchUrl = contentMap.get("api_url_search");
    const searchKey = contentMap.get("api_key_search");

    if (searchUrl && searchKey) {
      results = await searchWithCustomApi(query, searchUrl, searchKey);
      source = "web";
    } else {
      results = await searchWikipedia(query);
      source = results.length > 0 ? "web" : "none";
    }
  }

  if (results.length === 0) {
    return { results: [], contextText: "", source: "none" };
  }

  const contextText = results
    .map((r, i) => `[مصدر ${i + 1} - ${r.source}]\n${r.content}`)
    .join("\n\n");

  return { results, contextText, source };
}

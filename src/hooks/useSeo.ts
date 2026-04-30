import { useEffect } from "react";
import { useSiteContent } from "./useSiteContent";

export const useSeo = () => {
  const { data } = useSiteContent();

  useEffect(() => {
    if (!data?.map) return;

    const siteTitle = data.map["site_title"] || "Cima App";
    const siteDescription = data.map["site_description"] || "موقع مشاهدة أفلام ومسلسلات";
    const siteAuthor = data.map["site_author"] || "Cima App";
    const ogTitle = data.map["og_title"] || siteTitle;
    const ogDescription = data.map["og_description"] || siteDescription;
    const twitterSite = data.map["twitter_site"] || "@CimaApp";
    const faviconUrl = data.map["favicon_url"];

    document.title = siteTitle;

    const metaTags: Record<string, string> = {
      description: siteDescription,
      author: siteAuthor,
      "og:title": ogTitle,
      "og:description": ogDescription,
      "twitter:site": twitterSite,
    };

    Object.entries(metaTags).forEach(([name, content]) => {
      let meta = document.querySelector(`meta[name="${name}"]`) || document.querySelector(`meta[property="${name}"]`);
      if (!meta) {
        meta = document.createElement("meta");
        if (name.startsWith("og:") || name === "twitter:site") {
          meta.setAttribute("property", name);
        } else {
          meta.setAttribute("name", name);
        }
        document.head.appendChild(meta);
      }
      meta.setAttribute("content", content);
    });

    if (faviconUrl) {
      let link = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = faviconUrl;
    }
  }, [data]);
};
import { useEffect } from 'react';

const DEFAULT_TITLE = 'CyberForge — Interactive Red & Blue Team Cybersecurity Labs';
const DEFAULT_DESCRIPTION =
  'Hands-on cybersecurity labs across live web, REST/GraphQL API, and AI apps. Break from the source, inspect real code, and verify root-cause fixes in isolated sandboxes.';
const DEFAULT_ROBOTS = 'index, follow';

function getOrCreateMeta(attr, key) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  const created = !tag;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  return { tag, created, prev: tag.getAttribute('content') };
}

/**
 * Lightweight zero-dependency per-route SEO metadata updater for public & auth routes.
 * Captures and restores previous meta/canonical tags on unmount to prevent stale SPA state.
 */
export function usePageSeo({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
  path = '/',
  noIndex = false,
} = {}) {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return undefined;
    const prevTitle = document.title;
    const robotsValue = noIndex ? 'noindex, nofollow' : DEFAULT_ROBOTS;
    const canonicalUrl = `${window.location.origin}${path}`;

    const tracked = [
      { ...getOrCreateMeta('name', 'description'), next: description },
      { ...getOrCreateMeta('name', 'robots'), next: robotsValue },
      { ...getOrCreateMeta('property', 'og:title'), next: title },
      { ...getOrCreateMeta('property', 'og:description'), next: description },
      { ...getOrCreateMeta('name', 'twitter:title'), next: title },
      { ...getOrCreateMeta('name', 'twitter:description'), next: description },
    ];

    let canonical = document.head.querySelector('link[rel="canonical"]');
    const createdCanonical = !canonical;
    const prevCanonical = canonical?.getAttribute('href') || null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }

    document.title = title;
    for (const item of tracked) item.tag.setAttribute('content', item.next);
    canonical.setAttribute('href', canonicalUrl);

    return () => {
      document.title = prevTitle;
      for (const item of tracked) {
        if (item.created) item.tag.remove();
        else if (item.prev !== null) item.tag.setAttribute('content', item.prev);
      }
      if (createdCanonical) canonical.remove();
      else if (prevCanonical !== null) canonical.setAttribute('href', prevCanonical);
    };
  }, [title, description, path, noIndex]);
}

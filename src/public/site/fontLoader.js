const PUBLIC_SITE_FONTS_ID = 'cf-public-site-fonts';
const PUBLIC_SITE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Caprasimo&family=Cinzel:wght@500;600&family=IBM+Plex+Mono:wght@400;500;600&family=Jost:wght@400;500;600;700&display=swap';

/**
 * Lazily injects retro-futuristic public-site Google Fonts ONLY on public & auth routes
 * so index.html and authenticated Warm Archival Vellum pages stay untouched.
 */
export function ensurePublicSiteFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(PUBLIC_SITE_FONTS_ID)) return;
  const link = document.createElement('link');
  link.id = PUBLIC_SITE_FONTS_ID;
  link.rel = 'stylesheet';
  link.href = PUBLIC_SITE_FONTS_HREF;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

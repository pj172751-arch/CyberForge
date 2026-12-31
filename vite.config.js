import crypto from 'node:crypto';
import fs from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

function normalizeSiteOrigin(raw) {
  const fallback = 'http://localhost:8080';
  const candidate = (raw || '').trim().replace(/\/+$/, '');
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildPublicPrerenderRoutes(origin) {
  const imageUrl = `${origin}/assets/art/hero-1-desktop.jpg`;
  return [
    {
      path: '/',
      file: 'index.html',
      title: 'CyberForge — Interactive Red & Blue Team Cybersecurity Labs',
      description:
        'Hands-on cybersecurity labs across live web, REST/GraphQL API, and AI apps. Break from the source, inspect real code, and verify root-cause fixes in isolated sandboxes.',
      noscriptHeading: 'CyberForge — White-Box Cybersecurity Training Platform',
      noscriptBody:
        '28 role-native courses and 24 isolated live labs covering Classic Web, Modern REST/GraphQL APIs, and AI/Agentic security.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'CyberForge',
        url: `${origin}/`,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        description:
          'Interactive white-box cybersecurity training platform with 28 role-native courses and 24 isolated labs across web, REST/GraphQL API, and AI security.',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      imageUrl,
    },
    {
      path: '/curriculum',
      file: 'curriculum.html',
      title: 'Curriculum (28 Courses) | CyberForge',
      description:
        'Explore 28 role-native Red and Blue Team courses including the 4-course Beginner Defense Academy, Classic Web, Modern API, and AI/Agentic security.',
      noscriptHeading: 'CyberForge Curriculum — 28 Courses Across 4 Tracks',
      noscriptBody:
        'Structured Beginner Defense Academy (D00-D00D), Foundations, Classic Web, Modern REST/GraphQL API, and AI/Agentic tracks.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Curriculum', item: `${origin}/curriculum` },
            ],
          },
          {
            '@type': 'Course',
            name: 'CyberForge Beginner Defense Academy',
            description:
              'Four hands-on beginner courses covering trust boundaries, SOC alert triage, allowlist engineering, and secure code patching.',
            provider: { '@type': 'Organization', name: 'CyberForge', url: `${origin}/` },
          },
        ],
      },
      imageUrl,
    },
    {
      path: '/ranges',
      file: 'ranges.html',
      title: 'Live Target Ranges | CyberForge',
      description:
        'Three isolated offline target engines covering Classic Web PHP, Modern REST/GraphQL APIs, and AI/Agentic/MCP security.',
      noscriptHeading: 'CyberForge Live Practice Ranges',
      noscriptBody:
        'Zero-egress isolated sandboxes with real source inspection, benign-traffic regression checks, and grounded Socratic guidance.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Live Ranges', item: `${origin}/ranges` },
        ],
      },
      imageUrl,
    },
    {
      path: '/terms',
      file: 'terms.html',
      title: 'Terms of Service | CyberForge',
      description: 'Demo terms of service for CyberForge learner accounts and authorized practice sandboxes.',
      noscriptHeading: 'CyberForge Terms of Service',
      noscriptBody: 'Review account terms and authorized sandbox usage policies.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Terms', item: `${origin}/terms` },
        ],
      },
      imageUrl,
    },
    {
      path: '/privacy',
      file: 'privacy.html',
      title: 'Privacy Policy | CyberForge',
      description: 'Demo privacy policy covering CyberForge learner accounts, age brackets, and telemetry practices.',
      noscriptHeading: 'CyberForge Privacy Policy',
      noscriptBody: 'Learn how CyberForge handles learner account information and cohort aggregation.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Privacy', item: `${origin}/privacy` },
        ],
      },
      imageUrl,
    },
    {
      path: '/acceptable-use',
      file: 'acceptable-use.html',
      title: 'Acceptable Use Policy | CyberForge',
      description: 'Rules restricting security testing strictly to authorized CyberForge practice environments.',
      noscriptHeading: 'CyberForge Acceptable Use Policy',
      noscriptBody: 'Security exercises are restricted strictly to authorized isolated lab targets.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Acceptable Use', item: `${origin}/acceptable-use` },
        ],
      },
      imageUrl,
    },
  ];
}

function publicSeoAndAssetHygienePlugin(siteOrigin) {
  const origin = normalizeSiteOrigin(siteOrigin);

  return {
    name: 'cyberforge-public-seo-and-asset-hygiene',
    closeBundle() {
      const outDir = resolve(__dirname, 'dist/public');
      if (!fs.existsSync(outDir)) return;

      // Strip Ops-only artwork copied from shared public/assets/art/
      const artDir = resolve(outDir, 'assets', 'art');
      if (fs.existsSync(artDir)) {
        for (const f of fs.readdirSync(artDir)) {
          if (f.startsWith('ops-')) {
            fs.unlinkSync(resolve(artDir, f));
          }
        }
      }

      // Inject build-time absolute origin into public SEO artifacts
      const robotsPath = resolve(outDir, 'robots.txt');
      if (fs.existsSync(robotsPath)) {
        const robots = fs
          .readFileSync(robotsPath, 'utf8')
          .replace(/^# Note: Replace \/sitemap\.xml.*$/m, `# Canonical origin: ${origin}`)
          .replace(/^# AI\/LLM summary: \//m, `# AI/LLM summary: ${origin}/`)
          .replace(/^Sitemap: \//m, `Sitemap: ${origin}/`);
        fs.writeFileSync(robotsPath, robots, 'utf8');
      }

      const sitemapPath = resolve(outDir, 'sitemap.xml');
      if (fs.existsSync(sitemapPath)) {
        const sitemap = fs
          .readFileSync(sitemapPath, 'utf8')
          .replace(/<loc>\/([^<]*)<\/loc>/g, `<loc>${origin}/$1</loc>`);
        fs.writeFileSync(sitemapPath, sitemap, 'utf8');
      }

      const llmsPath = resolve(outDir, 'llms.txt');
      if (fs.existsSync(llmsPath)) {
        const llms = fs.readFileSync(llmsPath, 'utf8').replace(/\]\(\/([^)]*)\)/g, `](${origin}/$1)`);
        fs.writeFileSync(llmsPath, llms, 'utf8');
      }

      // Emit flat prerendered HTML files (zero 301 trailing-slash loops, zero React 19 hydration mismatches)
      const indexPath = resolve(outDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        const baseHtml = fs
          .readFileSync(indexPath, 'utf8')
          .replace(/(property="og:image"\s+content=")\//g, `$1${origin}/`)
          .replace(/(name="twitter:image"\s+content=")\//g, `$1${origin}/`)
          .replace(/(href=")\/llms\.txt(")/g, `$1${origin}/llms.txt$2`);

        for (const route of buildPublicPrerenderRoutes(origin)) {
          const canonical = `${origin}${route.path}`;
          const safeTitle = escapeHtmlAttr(route.title);
          const safeDesc = escapeHtmlAttr(route.description);
          const ldTag = `<script type="application/ld+json">${safeJsonLd(route.jsonLd)}</script>`;
          const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`;
          const ogUrlTag = `<meta property="og:url" content="${escapeHtmlAttr(canonical)}" />`;
          const noscriptBlock = `<noscript><main><h1>${escapeHtmlAttr(route.noscriptHeading)}</h1><p>${escapeHtmlAttr(route.noscriptBody)}</p></main></noscript>`;

          let routeHtml = baseHtml
            .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${safeTitle}</title>`)
            .replace(
              /(<meta name="description" content=")[^"]*(")/,
              (_, a, b) => `${a}${safeDesc}${b}`
            )
            .replace(
              /(<meta property="og:title" content=")[^"]*(")/,
              (_, a, b) => `${a}${safeTitle}${b}`
            )
            .replace(
              /(<meta property="og:description" content=")[^"]*(")/,
              (_, a, b) => `${a}${safeDesc}${b}`
            )
            .replace(
              /(<meta name="twitter:title" content=")[^"]*(")/,
              (_, a, b) => `${a}${safeTitle}${b}`
            )
            .replace(
              /(<meta name="twitter:description" content=")[^"]*(")/,
              (_, a, b) => `${a}${safeDesc}${b}`
            )
            .replace(
              /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
              () => `${canonicalTag}\n    ${ogUrlTag}\n    ${ldTag}`
            )
            .replace(
              '<div id="root"></div>',
              () => `<div id="root"></div>\n    ${noscriptBlock}`
            );

          if (route.path !== '/') {
            // Only preload hero-1 image on the homepage route
            routeHtml = routeHtml.replace(
              /\s*<link\s+rel="preload"\s+as="image"[\s\S]*?\/>/,
              ''
            );
          }

          fs.writeFileSync(resolve(outDir, route.file), routeHtml, 'utf8');
        }
      }
    },
  };
}

function computePublicPlaneSig(env) {
  const gatewaySecret = (env.CYBERFORGE_GATEWAY_SECRET || '').trim();
  if (gatewaySecret) {
    return crypto
      .createHmac('sha256', gatewaySecret)
      .update('cyberforge-plane:public')
      .digest('hex');
  }
  return (env.CYBERFORGE_PUBLIC_PLANE_SIG || '').trim();
}

function publicPlaneDevGuard() {
  const blockedOpsApiRe = /^\/api\/(admin|moderators?|attackers|defenders|activity|reports)(\/|$)/i;
  const guardMiddleware = (req, res, next) => {
    const rawUrl = req.url || '';
    const pathname = rawUrl.split('?')[0].replace(/\/{2,}/g, '/');
    if (blockedOpsApiRe.test(pathname)) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ detail: 'Not found' }));
      return;
    }
    next();
  };

  return {
    name: 'cyberforge-public-plane-guard',
    configureServer(server) {
      server.middlewares.use(guardMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(guardMiddleware);
    },
  };
}

const DEV_SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv('', process.cwd(), ''),
    ...loadEnv(mode, process.cwd(), ''),
  };
  const publicPlaneSig = computePublicPlaneSig(env);

  const attachPublicPlaneHeaders = (proxy) => {
    proxy.on('proxyReq', (proxyReq, req) => {
      const peerIp = req?.socket?.remoteAddress || '127.0.0.1';
      proxyReq.setHeader('X-Real-IP', peerIp);
      proxyReq.removeHeader('X-Forwarded-For');
      proxyReq.setHeader('X-CyberForge-Plane', 'public');
      if (publicPlaneSig) {
        proxyReq.setHeader('X-CyberForge-Gateway-Sig', publicPlaneSig);
      } else {
        proxyReq.removeHeader('X-CyberForge-Gateway-Sig');
      }
    });
  };

  const proxyConfig = {
    '/api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: false,
      configure: attachPublicPlaneHeaders,
    },
    '/health': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: false,
      configure: attachPublicPlaneHeaders,
    },
  };

  return {
    plugins: [react(), publicPlaneDevGuard(), publicSeoAndAssetHygienePlugin(env.VITE_PUBLIC_SITE_URL)],
    define: {
      __CF_PLANE__: JSON.stringify('public'),
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      headers: DEV_SECURITY_HEADERS,
      proxy: proxyConfig,
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
      headers: DEV_SECURITY_HEADERS,
      proxy: proxyConfig,
    },
    build: {
      outDir: 'dist/public',
      emptyOutDir: true,
      modulePreload: {
        resolveDependencies(_filename, deps) {
          return deps.filter(
            (dep) =>
              !dep.includes('three-core') &&
              !dep.includes('three-webgl') &&
              !dep.includes('physics-vendor') &&
              !dep.includes('motion-vendor') &&
              !dep.includes('icons-vendor') &&
              !dep.includes('shared-console') &&
              !dep.includes('public-site')
          );
        },
      },
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler|react-router)/,
                priority: 30,
              },
              {
                name: 'three-core',
                test: /node_modules[\\/]three[\\/]build[\\/]three\.core/,
                priority: 27,
              },
              {
                name: 'three-webgl',
                test: /node_modules[\\/]three/,
                priority: 25,
              },
              {
                name: 'motion-vendor',
                test: /node_modules[\\/](gsap|lenis)/,
                priority: 20,
              },
              {
                name: 'physics-vendor',
                test: /node_modules[\\/]matter-js/,
                priority: 18,
              },
              {
                name: 'icons-vendor',
                test: /node_modules[\\/]@phosphor-icons/,
                priority: 15,
              },
              {
                name: 'shared-console',
                minShareCount: 2,
                minSize: 20000,
                priority: 5,
              },
            ],
          },
        },
      },
    },
  };
});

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

      const indexPath = resolve(outDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        const html = fs
          .readFileSync(indexPath, 'utf8')
          .replace(/(property="og:image"\s+content=")\//g, `$1${origin}/`)
          .replace(/(name="twitter:image"\s+content=")\//g, `$1${origin}/`)
          .replace(/(href=")\/llms\.txt(")/g, `$1${origin}/llms.txt$2`);
        fs.writeFileSync(indexPath, html, 'utf8');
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

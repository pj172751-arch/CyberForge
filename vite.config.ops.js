import crypto from 'node:crypto';
import fs from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

function computeOpsPlaneSig(env) {
  const gatewaySecret = (env.CYBERFORGE_GATEWAY_SECRET || '').trim();
  if (gatewaySecret) {
    return crypto
      .createHmac('sha256', gatewaySecret)
      .update('cyberforge-plane:ops')
      .digest('hex');
  }
  return (env.CYBERFORGE_OPS_PLANE_SIG || '').trim();
}

function opsSpaPlugin() {
  const spaRewrite = (targetHtml) => (req, res, next) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    const accept = req.headers.accept || '';
    const isApiOrInternal =
      pathname.startsWith('/api') ||
      pathname.startsWith('/health') ||
      pathname.startsWith('/src/') ||
      pathname.startsWith('/@') ||
      pathname.startsWith('/node_modules/');
    const hasExtension = /\.[a-z0-9]+$/i.test(pathname);

    if (!isApiOrInternal && !hasExtension && accept.includes('text/html')) {
      req.url = targetHtml;
    }
    next();
  };

  return {
    name: 'cyberforge-ops-spa-entry',
    configureServer(server) {
      server.middlewares.use(spaRewrite('/ops.html'));
    },
    configurePreviewServer(server) {
      server.middlewares.use(spaRewrite('/index.html'));
    },
    closeBundle() {
      const outDir = resolve(__dirname, 'dist/ops');
      if (!fs.existsSync(outDir)) return;
      const opsHtmlPath = resolve(outDir, 'ops.html');
      const indexHtmlPath = resolve(outDir, 'index.html');
      if (fs.existsSync(opsHtmlPath)) {
        fs.copyFileSync(opsHtmlPath, indexHtmlPath);
        fs.unlinkSync(opsHtmlPath);
      }
      // Enforce Ops-plane crawler denial & strip public-only SEO/hero files copied from public/
      fs.writeFileSync(resolve(outDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
      for (const pubOnly of ['sitemap.xml', 'llms.txt']) {
        const p = resolve(outDir, pubOnly);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      const artDir = resolve(outDir, 'assets', 'art');
      if (fs.existsSync(artDir)) {
        for (const f of fs.readdirSync(artDir)) {
          if (
            f.startsWith('hero-') ||
            f.startsWith('retro-') ||
            f.startsWith('ai-') ||
            f.startsWith('bg-') ||
            f.startsWith('archival-') ||
            f.startsWith('darkroom-')
          ) {
            fs.unlinkSync(resolve(artDir, f));
          }
        }
      }
    },
  };
}

const OPS_SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv('', process.cwd(), ''),
    ...loadEnv(mode, process.cwd(), ''),
  };
  const opsPlaneSig = computeOpsPlaneSig(env);

  const attachOpsPlaneHeaders = (proxy) => {
    proxy.on('proxyReq', (proxyReq, req) => {
      const peerIp = req?.socket?.remoteAddress || '127.0.0.1';
      proxyReq.setHeader('X-Real-IP', peerIp);
      proxyReq.removeHeader('X-Forwarded-For');
      proxyReq.setHeader('X-CyberForge-Plane', 'ops');
      if (opsPlaneSig) {
        proxyReq.setHeader('X-CyberForge-Gateway-Sig', opsPlaneSig);
      } else {
        proxyReq.removeHeader('X-CyberForge-Gateway-Sig');
      }
    });
  };

  const proxyConfig = {
    '/api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: false,
      configure: attachOpsPlaneHeaders,
    },
    '/health': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: false,
      configure: attachOpsPlaneHeaders,
    },
  };

  return {
    plugins: [react(), opsSpaPlugin()],
    define: {
      __CF_PLANE__: JSON.stringify('ops'),
    },
    server: {
      host: '127.0.0.1',
      port: 5174,
      strictPort: true,
      headers: OPS_SECURITY_HEADERS,
      proxy: proxyConfig,
    },
    preview: {
      host: '127.0.0.1',
      port: 4174,
      strictPort: true,
      headers: OPS_SECURITY_HEADERS,
      proxy: proxyConfig,
    },
    build: {
      outDir: 'dist/ops',
      emptyOutDir: true,
      modulePreload: {
        resolveDependencies(_filename, deps) {
          return deps.filter((dep) => !dep.includes('charts-vendor') && !dep.includes('ops-charts'));
        },
      },
      rolldownOptions: {
        input: resolve(__dirname, 'ops.html'),
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler|react-router)/,
                priority: 30,
              },
              {
                name: 'charts-vendor',
                test: /node_modules[\\/](recharts|d3-|victory-vendor|decimal\.js-light|@reduxjs|redux|es-toolkit|lodash)/,
                priority: 25,
              },
              {
                name: 'ops-charts',
                test: /src[\\/]ops[\\/]components[\\/]OpsCharts/,
                priority: 20,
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

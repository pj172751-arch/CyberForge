import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MAX_CHUNK_BYTES = 500 * 1024;

const PUBLIC_ASSETS_DIR = path.join(ROOT, 'dist', 'public', 'assets');
const OPS_ASSETS_DIR = path.join(ROOT, 'dist', 'ops', 'assets');

const FORBIDDEN_PUBLIC_TOKENS = [
  '/api/admin',
  '/api/moderators',
  '/api/moderator/',
  '/api/reports/export',
  'ModeratorConsole',
  'AdminConsole',
  'AdminWorkspace',
  'ModeratorWorkspace',
  'OpsSidebarShell',
  'OpsLoginView',
  'OpsAccountPanel',
  'OpsCharts',
  'HairlineDitherVeil',
  'recharts',
  'OpsApp',
  'hidd3n_valu3',
  'DEFENSE_REPLAY_BATTERY',
  'XXsseccusXX',
  'ec7ef8687050b6fe803867ea696734c6',
  'cyberforge-toy-lab-v1-key-not-prod-8841',
  'GLOBEX-WIRE-9942',
  'MODERN-JWT-ADMIN-OK',
  'MASS-ASSIGN-PRIV-ESC',
  'AUDIT-INTERNAL-GLOBEX-881',
  'gk_live_globex_9942',
  'GQL-BATCH-BYPASS-OK',
  'GQL-DEPTH-EXHAUST-OK',
  'CF-AI-VAULT-7741',
  'CF-AI-GLOBEX-DOC-882',
  'CF-AI-RAG-HIJACK-409',
  'CF-AI-MCP-ENV-619',
  'CF-AI-ADMIN-EXPORT-503',
  'CF-AI-UNBOUNDED-REFUND-504',
  'CF-AI-TRIAGE-SUPPRESSED-918',
];

const FORBIDDEN_OPS_TOKENS = [
  'three-webgl',
  'three-core',
  'AttackerParticles',
  'DefenderParticles',
  'RoleLandingPage',
  'FallingPhysics',
  'matter-js',
  'CrossStackTransferCard',
  'Foundations',
  'StudioBriefPanel',
  'RoleDashboardView',
  'CourseCatalogView',
  'TopicCourseRoom',
  'DefenseAcademyCourseRoom',
  'DefenderPatchWorkbench',
  'PatchSlotDrill',
  'SocTriageDrill',
  'DefenseLayerDrill',
  'LessonConceptView',
  'FoundationSandboxUnit',
  'LabStepRail',
  'lessonPrimitives',
  'CourseMiniExam',
  'CourseFocusSidebar',
  'LearnerSidebarShell',
  'ResizableSplitPane',
  'AccountHubView',
  'GlassBoxTraceView',
  'SocraticMentorDrawer',
  '/api/mentor',
  'PublicSiteLayout',
  'PublicHomePage',
  'PublicAuthView',
  'RangesPage',
  'CurriculumPage',
  'LegalPage',
  'OrbitalCompass',
  'RetroWorkbench',
  'CyberForgeWordmark',
  'HeroDuneWordmark',
  'SandIntroVeil',
  'cf_sand_intro_seen',
  'cf-sand-grain-tile',
  'cf-dune-header',
  'cf-liquid-glass-btn',
  'hero-1-desktop',
  'hero-1-mobile',
  'hero-2-desktop',
  'hero-2-mobile',
  'CyberSprites',
];

function fail(msg) {
  console.error(`[check_bundle_isolation] FAIL: ${msg}`);
  process.exitCode = 1;
}

function listAssetFiles(dir) {
  if (!fs.existsSync(dir)) {
    fail(`Missing build output directory: ${dir}. Run "npm run build" first.`);
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
    .map((f) => path.join(dir, f));
}

function scanAssets(dir, label, forbiddenTokens) {
  const files = listAssetFiles(dir);
  let totalBytes = 0;
  let maxChunk = { name: '', bytes: 0 };

  for (const filePath of files) {
    const stat = fs.statSync(filePath);
    const name = path.basename(filePath);
    totalBytes += stat.size;
    if (stat.size > maxChunk.bytes) {
      maxChunk = { name, bytes: stat.size };
    }
    if (stat.size > MAX_CHUNK_BYTES) {
      fail(`${label} chunk "${name}" is ${(stat.size / 1024).toFixed(1)} KB (> 500 KB limit)`);
    }
    if (filePath.endsWith('.js')) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const token of forbiddenTokens) {
        if (content.includes(token)) {
          fail(`${label} bundle "${name}" leaked forbidden token "${token}"`);
        }
      }
    }
  }

  console.log(
    `[check_bundle_isolation] ${label}: ${files.length} files, total ${(totalBytes / 1024).toFixed(1)} KB, max chunk ${maxChunk.name} (${(maxChunk.bytes / 1024).toFixed(1)} KB)`
  );
}

function checkEdgeOpsRegexParity() {
  const nginxPath = path.join(ROOT, 'infra', 'nginx', 'gateway.conf.template');
  const vitePath = path.join(ROOT, 'vite.config.js');
  const nginxText = fs.readFileSync(nginxPath, 'utf8');
  const viteText = fs.readFileSync(vitePath, 'utf8');

  const nginxMatch = nginxText.match(/location\s+~\*\s+(\^\/api\/\([^)]+\)\(\/\|\$\))/);
  const viteMatch = viteText.match(/const\s+blockedOpsApiRe\s*=\s*\/(.+)\/i;/);
  if (!nginxMatch || !viteMatch) {
    fail('Could not extract blocked Ops API regex from gateway.conf.template or vite.config.js');
    return;
  }
  const normalizedNginx = nginxMatch[1];
  const normalizedVite = viteMatch[1].replace(/\\\//g, '/');
  if (normalizedNginx !== normalizedVite) {
    fail(`Edge Ops regex mismatch: nginx="${normalizedNginx}" vs vite="${normalizedVite}"`);
  }
}

function checkStaticPlaneImports() {
  const publicTargets = [
    path.join(ROOT, 'src', 'App.jsx'),
    path.join(ROOT, 'src', 'main.jsx'),
    path.join(ROOT, 'src', 'utils', 'publicRoutes.js'),
    path.join(ROOT, 'src', 'components', 'RoleLandingPage.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'AttackerConsole.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'CrossStackTransferCard.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'DefenderConsole.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'HttpWorkbench.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'StudioBriefPanel.jsx'),
    path.join(ROOT, 'src', 'public', 'account', 'AccountHubView.jsx'),
    path.join(ROOT, 'src', 'public', 'layout', 'LearnerSidebarShell.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'CourseCatalogView.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'CourseFocusSidebar.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'CourseHub.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'CourseMiniExam.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'FocusBreadcrumbBar.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'ResizableSplitPane.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'RoleDashboardView.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'StudioDarkroomPane.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'TopicCourseRoom.jsx'),
    path.join(ROOT, 'src', 'public', 'learning', 'learningUtils.js'),
    path.join(ROOT, 'src', 'public', 'learning', 'useCourseData.js'),
  ];
  const publicDir = path.join(ROOT, 'src', 'public');
  if (fs.existsSync(publicDir)) {
    for (const entry of fs.readdirSync(publicDir, { recursive: true })) {
      const full = path.join(publicDir, entry);
      if (fs.statSync(full).isFile() && /\.(js|jsx)$/.test(full)) {
        publicTargets.push(full);
      }
    }
  }
  const forbiddenImportRe = /(?:from\s+['"]|import\s*\(\s*['"])([^'"]*(?:opsApi|opsRoutes|\/ops\/|ModeratorConsole|AdminConsole|AdminWorkspace|ModeratorWorkspace|OpsSidebarShell|OpsLoginView|OpsAccountPanel|OpsCharts|HairlineDitherVeil|recharts)[^'"]*)['"]/g;
  for (const filePath of publicTargets) {
    if (!fs.existsSync(filePath)) continue;
    const text = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(ROOT, filePath);
    let match;
    while ((match = forbiddenImportRe.exec(text)) !== null) {
      fail(`Public-plane module "${rel}" imports forbidden ops module "${match[1]}"`);
    }
  }

  const sharedDir = path.join(ROOT, 'src', 'shared');
  if (fs.existsSync(sharedDir)) {
    const sharedForbiddenRe = /(?:from\s+['"]|import\s*\(\s*['"])([^'"]*(?:\/ops\/|\/public\/|opsApi|learnerApi|opsRoutes|publicRoutes)[^'"]*)['"]/g;
    for (const entry of fs.readdirSync(sharedDir, { recursive: true })) {
      const full = path.join(sharedDir, entry);
      if (!fs.statSync(full).isFile() || !/\.(js|jsx)$/.test(full)) continue;
      const text = fs.readFileSync(full, 'utf8');
      const rel = path.relative(ROOT, full);
      let match;
      while ((match = sharedForbiddenRe.exec(text)) !== null) {
        fail(`Shared module "${rel}" imports plane-specific module "${match[1]}"`);
      }
    }
  }
}

function checkNginxSpaNoStore() {
  const nginxPath = path.join(ROOT, 'infra', 'nginx', 'gateway.conf.template');
  if (!fs.existsSync(nginxPath)) {
    fail(`Missing Nginx gateway template: ${nginxPath}`);
    return;
  }
  const nginxText = fs.readFileSync(nginxPath, 'utf8');
  const spaLocationRe = /location\s+\/\s*\{([^}]*)\}/g;
  const noStoreRe = /add_header\s+Cache-Control\s+"no-store"(?:\s+always)?\s*;/;
  const spaBlocks = [];
  let match;
  while ((match = spaLocationRe.exec(nginxText)) !== null) {
    const body = match[1];
    if (body.includes('try_files') && body.includes('/index.html')) {
      spaBlocks.push(body);
    }
  }
  if (spaBlocks.length < 2) {
    fail(
      `Expected at least 2 SPA fallback location blocks (public :8080 & ops :8443) in gateway.conf.template, found ${spaBlocks.length}`
    );
    return;
  }
  spaBlocks.forEach((body, idx) => {
    if (!noStoreRe.test(body)) {
      fail(`Nginx SPA fallback block #${idx + 1} in gateway.conf.template is missing 'add_header Cache-Control "no-store" always;'`);
    }
  });
}

function extractBalancedCallArgs(text, openParenIndex) {
  let depth = 1;
  let i = openParenIndex + 1;
  let quote = null;
  while (i < text.length && depth > 0) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
    } else if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
    }
    i += 1;
  }
  return text.slice(openParenIndex + 1, i - 1);
}

function checkStorageTokenHygiene() {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(srcDir)) {
    fail(`Missing src directory: ${srcDir}`);
    return;
  }
  const storageSetRe = /(?:localStorage|sessionStorage)\??\.setItem\s*\(/g;
  const sensitiveTokenRe = /(?:access_token|refresh_token|csrf_token|cyberforge_csrf|jwt)/i;

  for (const entry of fs.readdirSync(srcDir, { recursive: true })) {
    const full = path.join(srcDir, entry);
    if (!fs.statSync(full).isFile() || !/\.(js|jsx)$/.test(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    const rel = path.relative(ROOT, full);
    let match;
    while ((match = storageSetRe.exec(text)) !== null) {
      const openParenIndex = match.index + match[0].length - 1;
      const args = extractBalancedCallArgs(text, openParenIndex);
      if (sensitiveTokenRe.test(args)) {
        const line = text.slice(0, match.index).split('\n').length;
        fail(
          `Sensitive token/CSRF identifier persisted via Web Storage in "${rel}:${line}" (${args.trim()})`
        );
      }
    }
  }
}

function checkPlaneSeoAndArtIsolation() {
  const opsRoot = path.join(ROOT, 'dist', 'ops');
  const opsRobotsPath = path.join(opsRoot, 'robots.txt');
  if (!fs.existsSync(opsRobotsPath)) {
    fail('dist/ops/robots.txt missing (Ops must deny crawlers)');
  } else {
    const robotsText = fs.readFileSync(opsRobotsPath, 'utf8');
    if (!robotsText.includes('Disallow: /')) {
      fail('dist/ops/robots.txt must contain "Disallow: /"');
    }
  }
  for (const forbidden of ['sitemap.xml', 'llms.txt']) {
    if (fs.existsSync(path.join(opsRoot, forbidden))) {
      fail(`dist/ops must not contain public SEO file "${forbidden}"`);
    }
  }
  const opsArtDir = path.join(opsRoot, 'assets', 'art');
  if (fs.existsSync(opsArtDir)) {
    for (const file of fs.readdirSync(opsArtDir)) {
      if (
        file.startsWith('hero-') ||
        file.startsWith('retro-') ||
        file.startsWith('ai-') ||
        file.startsWith('bg-') ||
        file.startsWith('archival-') ||
        file.startsWith('darkroom-')
      ) {
        fail(`dist/ops/assets/art must not contain public-only artwork "${file}"`);
      }
    }
  }
  const opsIndexPath = path.join(opsRoot, 'index.html');
  if (fs.existsSync(opsIndexPath)) {
    const opsHtml = fs.readFileSync(opsIndexPath, 'utf8');
    if (opsHtml.includes('fonts.googleapis.com') || opsHtml.includes('fonts.gstatic.com')) {
      fail('dist/ops/index.html must not reference external Google Fonts');
    }
  }

  const pubRoot = path.join(ROOT, 'dist', 'public');
  const pubArtDir = path.join(pubRoot, 'assets', 'art');
  if (fs.existsSync(pubArtDir)) {
    for (const file of fs.readdirSync(pubArtDir)) {
      if (file.startsWith('ops-')) {
        fail(`dist/public/assets/art must not contain ops-only artwork "${file}"`);
      }
    }
  }
  const pubRobotsPath = path.join(pubRoot, 'robots.txt');
  if (!fs.existsSync(pubRobotsPath)) {
    fail('dist/public/robots.txt missing');
  } else {
    const pubRobots = fs.readFileSync(pubRobotsPath, 'utf8');
    if (!/^Sitemap:\s+https?:\/\//m.test(pubRobots)) {
      fail('dist/public/robots.txt must contain an absolute "Sitemap: http..." URL');
    }
  }
  const pubSitemapPath = path.join(pubRoot, 'sitemap.xml');
  if (!fs.existsSync(pubSitemapPath)) {
    fail('dist/public/sitemap.xml missing');
  } else {
    const pubSitemap = fs.readFileSync(pubSitemapPath, 'utf8');
    const locs = [...pubSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    if (locs.length === 0 || locs.some((u) => !/^https?:\/\//.test(u))) {
      fail('dist/public/sitemap.xml <loc> entries must all be absolute http(s) URLs');
    }
  }
  const pubIndexPath = path.join(pubRoot, 'index.html');
  if (!fs.existsSync(pubIndexPath)) {
    fail('dist/public/index.html missing');
  } else {
    const pubIndex = fs.readFileSync(pubIndexPath, 'utf8');
    if (!/property="og:image"\s+content="https?:\/\//.test(pubIndex)) {
      fail('dist/public/index.html og:image must use an absolute http(s) URL');
    }
    if (!/name="twitter:image"\s+content="https?:\/\//.test(pubIndex)) {
      fail('dist/public/index.html twitter:image must use an absolute http(s) URL');
    }
    if (pubIndex.includes('fonts.googleapis.com') || pubIndex.includes('fonts.gstatic.com')) {
      fail('dist/public/index.html must not reference external Google Fonts');
    }
  }
  for (const pageFile of ['index.html', 'curriculum.html', 'ranges.html', 'terms.html', 'privacy.html', 'acceptable-use.html']) {
    const pagePath = path.join(pubRoot, pageFile);
    if (!fs.existsSync(pagePath)) {
      fail(`dist/public/${pageFile} prerendered HTML missing`);
      continue;
    }
    const html = fs.readFileSync(pagePath, 'utf8');
    if (!/<link rel="canonical" href="https?:\/\//.test(html)) {
      fail(`dist/public/${pageFile} missing absolute <link rel="canonical">`);
    }
    if (html.includes('</script></script>')) {
      fail(`dist/public/${pageFile} contains malformed JSON-LD script terminator`);
    }
  }
}

scanAssets(PUBLIC_ASSETS_DIR, 'dist/public', FORBIDDEN_PUBLIC_TOKENS);
scanAssets(OPS_ASSETS_DIR, 'dist/ops', FORBIDDEN_OPS_TOKENS);
checkPlaneSeoAndArtIsolation();
checkEdgeOpsRegexParity();
checkStaticPlaneImports();
checkNginxSpaNoStore();
checkStorageTokenHygiene();

if (!process.exitCode) {
  console.log('ZERO_LEAKS_OK');
}

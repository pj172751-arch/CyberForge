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
  'OnboardingDojoModal',
  'Foundations',
  'StudioBriefPanel',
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
    path.join(ROOT, 'src', 'components', 'console', 'LearningPathMap.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'OnboardingDojoModal.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'RecallDrillModal.jsx'),
    path.join(ROOT, 'src', 'components', 'console', 'StudioBriefPanel.jsx'),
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
  const forbiddenImportRe = /(?:from\s+['"]|import\s*\(\s*['"])([^'"]*(?:opsApi|opsRoutes|\/ops\/|ModeratorConsole|AdminConsole)[^'"]*)['"]/g;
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

scanAssets(PUBLIC_ASSETS_DIR, 'dist/public', FORBIDDEN_PUBLIC_TOKENS);
scanAssets(OPS_ASSETS_DIR, 'dist/ops', FORBIDDEN_OPS_TOKENS);
checkEdgeOpsRegexParity();
checkStaticPlaneImports();

if (!process.exitCode) {
  console.log('ZERO_LEAKS_OK');
}

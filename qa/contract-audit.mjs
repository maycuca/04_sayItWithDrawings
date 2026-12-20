#!/usr/bin/env node
/**
 * Dilo con Dibujos — Cross-Stack SDD Contract Audit (Node 24, Zero-Dependency)
 *
 * Statically inspects backend/ and frontend/ source files to verify consistency
 * against specs/00-constitution.md, specs/02-architecture-and-data.md,
 * specs/03-api-and-realtime-spec.md, and specs/04-ui-ux-design-spec.md.
 *
 * Usage:
 *   node qa/contract-audit.mjs
 *   ROOT_DIR=/path/to/repo node qa/contract-audit.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = process.env.ROOT_DIR || path.resolve(__dirname, '..');

const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');

// ---------------------------------------------------------------------------
// File Scanning Helpers
// ---------------------------------------------------------------------------

function walkFiles(dir, extensions, excludeDirs = new Set(['node_modules', 'target', 'dist', '.git', 'build'])) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!excludeDirs.has(entry.name)) stack.push(full);
      } else if (entry.isFile()) {
        if (!extensions || extensions.some((ext) => entry.name.endsWith(ext))) {
          out.push(full);
        }
      }
    }
  }
  return out.sort();
}

function readFilesContent(files) {
  return files.map((file) => ({
    file,
    rel: path.relative(ROOT_DIR, file),
    content: fs.readFileSync(file, 'utf8'),
  }));
}

function normalizePath(p) {
  let s = p.trim();
  if (!s.startsWith('/')) s = '/' + s;
  s = s.replace(/\/+/g, '/');
  if (s.length > 1 && s.endsWith('/')) s = s.slice(0, -1);
  // Replace Spring {var} or JS ${var} with {param}
  s = s.replace(/\$\{[^}]+\}/g, '{param}');
  s = s.replace(/\{[^}]+\}/g, '{param}');
  // Strip query string if captured
  const qIdx = s.indexOf('?');
  if (qIdx >= 0) s = s.slice(0, qIdx);
  return s;
}

// ---------------------------------------------------------------------------
// Audit Reporting
// ---------------------------------------------------------------------------

const checks = [];

function record(category, name, status, detail = '') {
  checks.push({ category, name, status, detail });
}

function printReport() {
  const passed = checks.filter((c) => c.status === 'PASS').length;
  const warned = checks.filter((c) => c.status === 'WARN').length;
  const failed = checks.filter((c) => c.status === 'FAIL').length;

  console.log('\n' + '='.repeat(96));
  console.log(' DILO CON DIBUJOS — CROSS-STACK SDD CONTRACT AUDIT');
  console.log('='.repeat(96));
  console.log(`${'STATUS'.padEnd(7)} | ${'CATEGORY'.padEnd(18)} | CHECK`);
  console.log('-'.repeat(96));

  for (const c of checks) {
    console.log(`${c.status.padEnd(7)} | ${c.category.padEnd(18)} | ${c.name}`);
    if (c.detail && (c.status === 'FAIL' || c.status === 'WARN')) {
      console.log(`        └─ ${c.detail}`);
    }
  }

  console.log('='.repeat(96));
  console.log(`TOTAL: ${checks.length} | PASS: ${passed} | WARN: ${warned} | FAIL: ${failed}`);
  console.log('='.repeat(96) + '\n');
  return failed === 0;
}

// ---------------------------------------------------------------------------
// Extractors
// ---------------------------------------------------------------------------

function extractBackendRestEndpoints(javaFiles) {
  const found = new Set(); // "METHOD /normalized/path"
  const mappingRegex = /@(Get|Post|Put|Delete|Patch)Mapping(?:\s*\(([^)]*)\))?/g;
  const reqMappingClassRegex = /@RequestMapping\s*\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']+)["']/;

  for (const { content } of javaFiles) {
    if (!content.includes('@RestController') && !content.includes('@Controller')) continue;

    // Extract class-level prefix if defined before class declaration
    const classIdx = content.search(/\b(class|record)\s+\w+/);
    const headerPart = classIdx > 0 ? content.slice(0, classIdx) : content;
    const prefixMatch = headerPart.match(reqMappingClassRegex);
    const prefix = prefixMatch ? prefixMatch[1] : '';

    let match;
    while ((match = mappingRegex.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      const args = match[2] || '';
      const pathMatch = args.match(/["']([^"']*)["']/);
      const subPath = pathMatch ? pathMatch[1] : '';
      const combined = normalizePath(`${prefix}/${subPath}`);
      found.add(`${method} ${combined}`);
    }
  }
  return found;
}

function extractFrontendApiPaths(tsFiles) {
  const foundPaths = new Set();
  // Match strings or template literals containing /api/...
  const literalRegex = /[`'"]([^`'"]*\/api\/[^`'"]*)[`'"]/g;
  for (const { content } of tsFiles) {
    let m;
    while ((m = literalRegex.exec(content)) !== null) {
      const raw = m[1];
      const apiIdx = raw.indexOf('/api/');
      if (apiIdx >= 0) {
        foundPaths.add(normalizePath(raw.slice(apiIdx)));
      }
    }
    // Also detect `${API_BASE}/games/...` or `${BASE}/settings` patterns where API_BASE = '/api'
    const baseVarRegex = /`(\$\{[^}]+\})(\/[^`]*)`/g;
    if (content.includes('/api')) {
      while ((m = baseVarRegex.exec(content)) !== null) {
        const suffix = m[2];
        if (suffix.startsWith('/games') || suffix.startsWith('/settings') || suffix.startsWith('/system')) {
          foundPaths.add(normalizePath(`/api${suffix}`));
        }
      }
    }
  }
  return foundPaths;
}

function hasIdentifier(files, token) {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`\\b${escaped}\\b`);
  return files.some((f) => rx.test(f.content));
}

function hasStringOrIdentifier(files, token) {
  return files.some((f) => f.content.includes(token));
}

// ---------------------------------------------------------------------------
// Main Audit
// ---------------------------------------------------------------------------

function main() {
  const backendExists = fs.existsSync(path.join(BACKEND_DIR, 'src'));
  const frontendExists = fs.existsSync(path.join(FRONTEND_DIR, 'src'));

  record(
    'Workspace',
    'backend/src directory exists',
    backendExists ? 'PASS' : 'FAIL',
    backendExists ? '' : `Missing ${path.join(BACKEND_DIR, 'src')}`
  );
  record(
    'Workspace',
    'frontend/src directory exists',
    frontendExists ? 'PASS' : 'FAIL',
    frontendExists ? '' : `Missing ${path.join(FRONTEND_DIR, 'src')}`
  );

  if (!backendExists || !frontendExists) {
    const ok = printReport();
    process.exit(ok ? 0 : 1);
  }

  const backendJavaFiles = readFilesContent(
    walkFiles(path.join(BACKEND_DIR, 'src', 'main', 'java'), ['.java'])
  );
  const backendResourceFiles = readFilesContent(
    walkFiles(path.join(BACKEND_DIR, 'src', 'main', 'resources'), ['.sql', '.properties', '.yml', '.yaml', '.json'])
  );
  const frontendSrcFiles = readFilesContent(
    walkFiles(path.join(FRONTEND_DIR, 'src'), ['.ts', '.tsx', '.css'])
  );
  const frontendTypeFiles = readFilesContent(
    walkFiles(path.join(FRONTEND_DIR, 'src', 'types'), ['.ts', '.tsx'])
  );
  const frontendTypeOrAll = frontendTypeFiles.length > 0 ? frontendTypeFiles : frontendSrcFiles;

  // -------------------------------------------------------------------------
  // 1. REST API Endpoints Audit (03-api-and-realtime-spec.md Section 2)
  // -------------------------------------------------------------------------
  const specEndpoints = [
    { method: 'GET', path: '/api/system/network' },
    { method: 'GET', path: '/api/settings' },
    { method: 'PUT', path: '/api/settings' },
    { method: 'POST', path: '/api/games' },
    { method: 'GET', path: '/api/games/{roomCode}' },
    { method: 'POST', path: '/api/games/{roomCode}/players' },
    { method: 'DELETE', path: '/api/games/{roomCode}/players/{playerId}' },
    { method: 'POST', path: '/api/games/{roomCode}/start' },
    { method: 'POST', path: '/api/games/{roomCode}/next-turn' },
    { method: 'POST', path: '/api/games/{roomCode}/skip-turn' },
    { method: 'POST', path: '/api/games/{roomCode}/tiebreaker' },
    { method: 'POST', path: '/api/games/{roomCode}/rematch' },
  ];

  const beEndpoints = extractBackendRestEndpoints(backendJavaFiles);
  const feApiPaths = extractFrontendApiPaths(frontendSrcFiles);

  for (const ep of specEndpoints) {
    const norm = normalizePath(ep.path);
    const beKey = `${ep.method} ${norm}`;
    const beOk = beEndpoints.has(beKey);
    const feOk = feApiPaths.has(norm);

    record(
      'REST Contract',
      `${ep.method} ${ep.path}`,
      beOk && feOk ? 'PASS' : 'FAIL',
      beOk && feOk
        ? ''
        : `Backend: ${beOk ? 'OK' : 'MISSING'} | Frontend: ${feOk ? 'OK' : 'MISSING'} (expected normalized path ${norm})`
    );
  }

  // X-Host-Token header check
  const beHostHeader = hasStringOrIdentifier(backendJavaFiles, 'X-Host-Token');
  const feHostHeader = hasStringOrIdentifier(frontendSrcFiles, 'X-Host-Token');
  record(
    'REST Auth',
    'X-Host-Token header used in Backend and Frontend',
    beHostHeader && feHostHeader ? 'PASS' : 'FAIL',
    `Backend: ${beHostHeader ? 'OK' : 'MISSING'} | Frontend: ${feHostHeader ? 'OK' : 'MISSING'}`
  );

  // -------------------------------------------------------------------------
  // 2. GameSnapshot & DTO Field Audit (03-api-and-realtime-spec.md Section 2 & 3)
  // -------------------------------------------------------------------------
  const dtoFields = [
    // NetworkInfo
    'detectedIp', 'suggestedJoinBaseUrl',
    // Settings
    'turnDurationSeconds', 'maxRounds', 'team1Name', 'team2Name', 'soundEnabled', 'customBaseUrl',
    // CreateGameResponse
    'gameId', 'roomCode', 'hostToken', 'state',
    // JoinGameResponse
    'playerId', 'playerToken',
    // GameSnapshot
    'status', 'settings', 'currentRound', 'scores', 'teams', 'activeTurn', 'nextDrawer',
    // Player
    'connected', 'joinOrder',
    // ActiveTurn
    'turnId', 'roundNumber', 'turnNumber', 'team', 'drawerId', 'drawerName',
    'phase', 'durationSeconds', 'remainingSeconds', 'endsAtEpochMs', 'outcome', 'revealedWord',
    // NextDrawer
    'playerName',
    // WS payloads
    'strokeId', 'color', 'size', 'isEraser', 'point', 'points', 'strokes',
    'word', 'category', 'awardedTeam',
  ];

  const missingBeFields = dtoFields.filter((f) => !hasIdentifier(backendJavaFiles, f));
  const missingFeFields = dtoFields.filter((f) => !hasIdentifier(frontendTypeOrAll, f));

  record(
    'DTO Fields',
    `Backend DTO/Record fields (${dtoFields.length} spec fields)`,
    missingBeFields.length === 0 ? 'PASS' : 'FAIL',
    missingBeFields.length > 0 ? `Missing in backend/src/main/java: ${missingBeFields.join(', ')}` : ''
  );
  record(
    'DTO Fields',
    `Frontend TypeScript fields (${dtoFields.length} spec fields)`,
    missingFeFields.length === 0 ? 'PASS' : 'FAIL',
    missingFeFields.length > 0 ? `Missing in frontend/src/types: ${missingFeFields.join(', ')}` : ''
  );

  // Enums & Error Codes
  const sharedEnums = [
    'LOBBY', 'TURN_READY', 'DRAWING', 'TURN_RESULT', 'GAME_OVER',
    'TEAM_1', 'TEAM_2',
    'GUESSED', 'TIMEOUT', 'SKIPPED',
  ];
  const missingBeEnums = sharedEnums.filter((e) => !hasIdentifier(backendJavaFiles, e));
  const missingFeEnums = sharedEnums.filter((e) => !hasStringOrIdentifier(frontendSrcFiles, e));
  record(
    'Domain Enums',
    'Game statuses, teams & outcomes match across stack',
    missingBeEnums.length === 0 && missingFeEnums.length === 0 ? 'PASS' : 'FAIL',
    `Backend missing: [${missingBeEnums.join(', ')}] | Frontend missing: [${missingFeEnums.join(', ')}]`
  );

  const specErrorCodes = ['TURN_TIME_EXPIRED', 'VALIDATION_ERROR', 'GAME_NOT_FOUND', 'MIN_PLAYERS_REQUIRED'];
  const missingErrCodes = specErrorCodes.filter((c) => !hasStringOrIdentifier(backendJavaFiles, c));
  record(
    'Error Codes',
    'Backend implements spec error codes',
    missingErrCodes.length === 0 ? 'PASS' : 'FAIL',
    missingErrCodes.length > 0 ? `Missing in backend: ${missingErrCodes.join(', ')}` : ''
  );

  // -------------------------------------------------------------------------
  // 3. WebSocket Protocol Audit (03-api-and-realtime-spec.md Section 4)
  // -------------------------------------------------------------------------
  const beWsPath = hasStringOrIdentifier(backendJavaFiles, '"/ws"');
  const feWsPath = hasStringOrIdentifier(frontendSrcFiles, '/ws');
  record(
    'WS Endpoint',
    'WebSocket /ws endpoint configured on Backend & Frontend',
    beWsPath && feWsPath ? 'PASS' : 'FAIL',
    `Backend: ${beWsPath ? 'OK' : 'MISSING'} | Frontend: ${feWsPath ? 'OK' : 'MISSING'}`
  );

  const wsQueryParams = ['roomCode', 'role', 'token', 'HOST', 'PLAYER'];
  const missingBeWsParams = wsQueryParams.filter((p) => !hasStringOrIdentifier(backendJavaFiles, p));
  const missingFeWsParams = wsQueryParams.filter((p) => !hasStringOrIdentifier(frontendSrcFiles, p));
  record(
    'WS Handshake',
    'WS query params (roomCode, role=HOST|PLAYER, token)',
    missingBeWsParams.length === 0 && missingFeWsParams.length === 0 ? 'PASS' : 'FAIL',
    `Backend missing: [${missingBeWsParams.join(', ')}] | Frontend missing: [${missingFeWsParams.join(', ')}]`
  );

  const clientToServerEvents = [
    'START_DRAWING', 'MARK_GUESSED', 'STROKE_START', 'STROKE_POINTS',
    'STROKE_END', 'CANVAS_UNDO', 'CANVAS_CLEAR', 'PING',
  ];
  const serverToClientEvents = [
    'GAME_STATE_UPDATED', 'TIMER_TICK', 'DRAWER_SECRET_WORD',
    'STROKE_START', 'STROKE_POINTS', 'STROKE_END',
    'CANVAS_CLEAR', 'CANVAS_SYNC', 'TURN_FINISHED', 'ERROR', 'PONG',
  ];

  const allWsEvents = Array.from(new Set([...clientToServerEvents, ...serverToClientEvents]));
  for (const ev of allWsEvents) {
    const beOk = hasStringOrIdentifier(backendJavaFiles, ev);
    const feOk = hasStringOrIdentifier(frontendSrcFiles, ev);
    record(
      'WS Events',
      `Event '${ev}'`,
      beOk && feOk ? 'PASS' : 'FAIL',
      `Backend: ${beOk ? 'OK' : 'MISSING'} | Frontend: ${feOk ? 'OK' : 'MISSING'}`
    );
  }

  // -------------------------------------------------------------------------
  // 4. SQLite Schema & Word Seed Audit (02-architecture-and-data.md Section 4)
  // -------------------------------------------------------------------------
  const sqlAndJavaCombined = [...backendResourceFiles, ...backendJavaFiles];
  const requiredTables = ['app_settings', 'words', 'games', 'players', 'turns'];
  const missingTables = requiredTables.filter(
    (t) => !sqlAndJavaCombined.some((f) => new RegExp(`CREATE\\s+TABLE(?:\\s+IF\\s+NOT\\s+EXISTS)?\\s+${t}\\b`, 'i').test(f.content))
  );
  record(
    'SQLite Schema',
    'All 5 spec tables defined (app_settings, words, games, players, turns)',
    missingTables.length === 0 ? 'PASS' : 'FAIL',
    missingTables.length > 0 ? `Missing CREATE TABLE for: ${missingTables.join(', ')}` : ''
  );

  const hasWal = sqlAndJavaCombined.some((f) => /journal_mode\s*=\s*WAL/i.test(f.content));
  record(
    'SQLite Schema',
    'SQLite WAL mode enabled (PRAGMA journal_mode=WAL)',
    hasWal ? 'PASS' : 'WARN',
    hasWal ? '' : 'Could not find journal_mode=WAL in backend resources or Java config'
  );

  // Count seeded Spanish words in SQL seed files (or Java seeders)
  let seededWordCount = 0;
  for (const f of backendResourceFiles) {
    if (f.file.endsWith('.sql') && /words/i.test(f.content)) {
      // Match ('word', 'category'...) tuples
      const tuples = f.content.match(/\(\s*'[^']+'\s*,\s*'[^']+'/g);
      if (tuples) seededWordCount += tuples.length;
    }
  }
  if (seededWordCount < 120) {
    // Fallback: check Java word seed arrays/lists if words are seeded in Java
    for (const f of backendJavaFiles) {
      if (/Word.*Seed|Seed.*Word|words/i.test(f.file) || f.content.includes('Animales')) {
        const pairs = f.content.match(/"[^"]+"\s*,\s*"(Animales|Comida[^"]*|Objetos|Acciones|Lugares|Fantas[^"]*)"/g);
        if (pairs) seededWordCount = Math.max(seededWordCount, pairs.length);
      }
    }
  }
  record(
    'Word Bank (RN-04)',
    `Seeded Spanish word bank has >= 120 words (found ${seededWordCount})`,
    seededWordCount >= 120 ? 'PASS' : 'FAIL',
    seededWordCount >= 120 ? '' : `Spec RN-04 requires at least 120 Spanish words; detected ${seededWordCount}`
  );

  // -------------------------------------------------------------------------
  // 5. Stack Constitution & UI/UX Static Checks (00-constitution & 04-ui-ux)
  // -------------------------------------------------------------------------
  const pomPath = path.join(BACKEND_DIR, 'pom.xml');
  if (fs.existsSync(pomPath)) {
    const pom = fs.readFileSync(pomPath, 'utf8');
    const isJava27 = /<(java\.version|maven\.compiler\.release|release)>27<\//.test(pom);
    const hasLombok = /lombok/i.test(pom);
    const hasSqlite = /sqlite-jdbc/i.test(pom);
    record(
      'Constitution',
      'Backend pom.xml targets Java 27, uses sqlite-jdbc & avoids Lombok',
      isJava27 && !hasLombok && hasSqlite ? 'PASS' : 'FAIL',
      `Java27: ${isJava27} | sqlite-jdbc: ${hasSqlite} | LombokPresent: ${hasLombok}`
    );
  } else {
    record('Constitution', 'backend/pom.xml exists', 'FAIL', 'Missing backend/pom.xml');
  }

  const viteConfigPath = path.join(FRONTEND_DIR, 'vite.config.ts');
  if (fs.existsSync(viteConfigPath)) {
    const vite = fs.readFileSync(viteConfigPath, 'utf8');
    const hasApiProxy = vite.includes('/api');
    const hasWsProxy = vite.includes('/ws') && /ws\s*:\s*true/.test(vite);
    const hasHost = /host\s*:\s*(true|['"]0\.0\.0\.0['"])/.test(vite);
    record(
      'Frontend Proxy',
      'vite.config.ts configures host LAN access & /api + /ws proxies',
      hasApiProxy && hasWsProxy && hasHost ? 'PASS' : 'FAIL',
      `host: ${hasHost} | /api: ${hasApiProxy} | /ws(ws:true): ${hasWsProxy}`
    );
  } else {
    record('Frontend Proxy', 'frontend/vite.config.ts exists', 'FAIL', 'Missing frontend/vite.config.ts');
  }

  const hasTouchActionNone = frontendSrcFiles.some(
    (f) => /touch-action\s*:\s*none|touchAction\s*:\s*['"]none['"]|\btouch-none\b/.test(f.content)
  );
  record(
    'UI/UX Mobile',
    'Mobile canvas disables scroll/zoom (touch-action: none / touch-none)',
    hasTouchActionNone ? 'PASS' : 'FAIL',
    hasTouchActionNone ? '' : 'No touch-action: none or Tailwind touch-none found in frontend/src'
  );

  const hasWebAudio = frontendSrcFiles.some((f) => /AudioContext|webkitAudioContext/.test(f.content));
  record(
    'UI/UX Audio',
    'Synthesized sound effects via Web Audio API',
    hasWebAudio ? 'PASS' : 'WARN',
    hasWebAudio ? '' : 'No AudioContext usage found in frontend/src'
  );

  const ok = printReport();
  process.exit(ok ? 0 : 1);
}

main();

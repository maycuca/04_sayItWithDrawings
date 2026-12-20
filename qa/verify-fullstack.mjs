#!/usr/bin/env node
/**
 * Dilo con Dibujos — Zero-Dependency Full-Stack E2E Verification Suite (Node 24)
 *
 * Exercises a live backend over HTTP REST + multi-client WebSockets covering:
 *   - CA-01: System network info & Settings validation/persistence
 *   - CA-02: Game creation, Lobby, player join/duplicate rejection/kick & live WS updates
 *   - CA-03: Alternating team & cyclic player rotation across rounds (2 vs 3 uneven teams)
 *   - CA-04: Real-time drawing strokes, undo/clear, reconnect CANVAS_SYNC & strict word secrecy
 *   - CA-05: Valid MARK_GUESSED within time (+1 pt, timer stopped, word revealed)
 *   - CA-06: Authoritative timer expiration (TIMEOUT, +0 pts) & late MARK_GUESSED rejection
 *   - CA-07: GAME_OVER at maxRounds, tiebreaker (+1 round), rematch (reset scores, keep players)
 *   - RN-05: Late joiner in active game without disrupting active turn
 *
 * Environment variables:
 *   BASE_URL             Backend base URL (default: http://localhost:8083/sayItWithDrawings)
 *   WS_BASE_URL          Optional WS base URL override (default: derived from BASE_URL)
 *   FRONTEND_URL         Optional frontend URL to smoke-test Vite serving & /api proxy
 *   TEST_SHORT_DURATION  Turn duration seconds used for CA-06 timeout test (default: 15)
 *   RESTORE_SETTINGS     Restore initial settings in finally block (default: "true")
 */

import assert from 'node:assert/strict';

if (typeof fetch !== 'function' || typeof WebSocket !== 'function') {
  console.error('ERROR: Node.js 24+ with built-in fetch and WebSocket is required.');
  process.exit(1);
}

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8083/sayItWithDrawings').replace(/\/+$/, '');
const WS_BASE_URL = (
  process.env.WS_BASE_URL ||
  BASE_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://')
).replace(/\/+$/, '');
const FRONTEND_URL = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.replace(/\/+$/, '')
  : null;
const SHORT_DURATION = Number.parseInt(process.env.TEST_SHORT_DURATION || '15', 10);
const RESTORE_SETTINGS = (process.env.RESTORE_SETTINGS || 'true').toLowerCase() !== 'false';

// ---------------------------------------------------------------------------
// Test Runner & Reporting
// ---------------------------------------------------------------------------

const results = [];

async function test(id, name, fn) {
  const started = Date.now();
  try {
    await fn();
    const ms = Date.now() - started;
    results.push({ id, name, status: 'PASS', ms, detail: '' });
    console.log(`  [PASS] ${id} — ${name} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - started;
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: 'FAIL', ms, detail });
    console.error(`  [FAIL] ${id} — ${name} (${ms}ms)\n         ${detail}`);
  }
}

function printSummaryTable() {
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n' + '='.repeat(88));
  console.log(' DILO CON DIBUJOS — FULL-STACK E2E QA SUMMARY');
  console.log('='.repeat(88));
  console.log(
    `${'STATUS'.padEnd(8)} | ${'ID'.padEnd(10)} | ${'TIME'.padEnd(8)} | TEST CASE`
  );
  console.log('-'.repeat(88));
  for (const r of results) {
    const line = `${r.status.padEnd(8)} | ${r.id.padEnd(10)} | ${(r.ms + 'ms').padEnd(8)} | ${r.name}`;
    console.log(line);
    if (r.status === 'FAIL' && r.detail) {
      console.log(`         └─ ${r.detail}`);
    }
  }
  console.log('='.repeat(88));
  console.log(`TOTAL: ${results.length} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('='.repeat(88) + '\n');

  return failed === 0;
}

// ---------------------------------------------------------------------------
// HTTP Helper
// ---------------------------------------------------------------------------

async function apiRequest(method, path, { body, headers = {}, baseUrl = BASE_URL } = {}) {
  const url = `${baseUrl}${path}`;
  const reqHeaders = { Accept: 'application/json', ...headers };
  let payload;
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers: reqHeaders, body: payload });
  const text = await res.text();
  let json = null;
  if (text.length > 0) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, headers: res.headers, json, text };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// WebSocket Client Helper (Node 24 Built-in WebSocket)
// ---------------------------------------------------------------------------

const openSockets = new Set();

class WsClient {
  constructor(label, url) {
    this.label = label;
    this.url = url;
    this.inbox = [];
    this.waiters = [];
    this.closed = false;
    this.ws = null;
  }

  async connect(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      openSockets.add(this);

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(`WS [${this.label}] connection timed out after ${timeoutMs}ms (${this.url})`));
        }
      }, timeoutMs);

      // Attach message listener immediately so early server messages on connect are never missed
      ws.addEventListener('message', (event) => {
        let parsed = null;
        try {
          parsed = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
        } catch {
          parsed = { type: '__RAW__', payload: event.data };
        }
        const entry = { index: this.inbox.length, receivedAt: Date.now(), msg: parsed };
        this.inbox.push(entry);

        for (let i = this.waiters.length - 1; i >= 0; i--) {
          const waiter = this.waiters[i];
          if (entry.index >= waiter.after && waiter.match(entry.msg)) {
            clearTimeout(waiter.timer);
            this.waiters.splice(i, 1);
            waiter.resolve(entry.msg);
          }
        }
      });

      ws.addEventListener('open', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(this);
        }
      });

      ws.addEventListener('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`WS [${this.label}] connection error: ${err?.message || 'unknown'}`));
        }
      });

      ws.addEventListener('close', () => {
        this.closed = true;
        openSockets.delete(this);
      });
    });
  }

  mark() {
    return this.inbox.length;
  }

  messagesSince(after = 0, type = null) {
    return this.inbox
      .slice(after)
      .map((e) => e.msg)
      .filter((m) => (type ? m.type === type : true));
  }

  waitFor(type, { after = 0, predicate = () => true, timeoutMs = 5000 } = {}) {
    const match = (msg) => msg && msg.type === type && predicate(msg.payload, msg);

    for (let i = after; i < this.inbox.length; i++) {
      if (match(this.inbox[i].msg)) {
        return Promise.resolve(this.inbox[i].msg);
      }
    }

    return new Promise((resolve, reject) => {
      const waiter = {
        after,
        match,
        resolve,
        timer: setTimeout(() => {
          const idx = this.waiters.indexOf(waiter);
          if (idx >= 0) this.waiters.splice(idx, 1);
          const recentTypes = this.inbox
            .slice(Math.max(0, after))
            .map((e) => e.msg?.type)
            .join(', ');
          reject(
            new Error(
              `WS [${this.label}] timed out waiting for '${type}' after ${timeoutMs}ms (received since mark: [${recentTypes}])`
            )
          );
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  send(type, payload = {}) {
    assert.ok(this.ws && this.ws.readyState === WebSocket.OPEN, `WS [${this.label}] is not open`);
    this.ws.send(JSON.stringify({ type, payload }));
  }

  close() {
    if (this.ws && !this.closed) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
    this.closed = true;
    openSockets.delete(this);
  }
}

async function connectHostWs(roomCode, hostToken, label = 'HOST') {
  const url = `${WS_BASE_URL}/ws?roomCode=${encodeURIComponent(roomCode)}&role=HOST&token=${encodeURIComponent(hostToken)}`;
  const client = new WsClient(label, url);
  await client.connect();
  return client;
}

async function connectPlayerWs(roomCode, playerToken, label) {
  const url = `${WS_BASE_URL}/ws?roomCode=${encodeURIComponent(roomCode)}&role=PLAYER&token=${encodeURIComponent(playerToken)}`;
  const client = new WsClient(label, url);
  await client.connect();
  return client;
}

function assertNoSecretLeaks(nonDrawerClientsWithMarks, secretWord, context) {
  for (const { client, mark } of nonDrawerClientsWithMarks) {
    const secretMsgs = client.messagesSince(mark, 'DRAWER_SECRET_WORD');
    assert.equal(
      secretMsgs.length,
      0,
      `${context}: '${client.label}' must NEVER receive DRAWER_SECRET_WORD (got ${secretMsgs.length})`
    );
    const snapshots = client.messagesSince(mark, 'GAME_STATE_UPDATED');
    for (const snap of snapshots) {
      const st = snap.payload?.status;
      if (st === 'TURN_READY' || st === 'DRAWING') {
        assert.equal(
          snap.payload?.activeTurn?.revealedWord ?? null,
          null,
          `${context}: '${client.label}' snapshot in ${st} leaked revealedWord`
        );
      }
      if (st === 'DRAWING' && secretWord) {
        assert.ok(
          !JSON.stringify(snap.payload).includes(`"revealedWord":"${secretWord}"`),
          `${context}: '${client.label}' snapshot payload leaked secret word`
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Main E2E Orchestration
// ---------------------------------------------------------------------------

async function main() {
  console.log(`\nStarting Dilo con Dibujos Full-Stack QA Verification`);
  console.log(`  Backend REST : ${BASE_URL}`);
  console.log(`  Backend WS   : ${WS_BASE_URL}`);
  if (FRONTEND_URL) console.log(`  Frontend URL : ${FRONTEND_URL}`);
  console.log(`  Short Turn   : ${SHORT_DURATION}s\n`);

  let originalSettings = null;

  // Shared game context across suites
  let roomCode = null;
  let hostToken = null;
  let hostWs = null;
  const players = {}; // name -> { playerId, playerToken, team, ws }
  const seenWords = new Set();

  try {
    // =========================================================================
    // SUITE 1 — CA-01: System Network & Settings Validation / Persistence
    // =========================================================================
    console.log('--- Suite 1: CA-01 (Network & Persistent Settings) ---');

    await test('CA-01.1', 'GET /api/system/network returns detectedIp and suggestedJoinBaseUrl', async () => {
      const res = await apiRequest('GET', '/api/system/network');
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
      assert.equal(typeof res.json?.detectedIp, 'string');
      assert.ok(res.json.detectedIp.length > 0, 'detectedIp must not be empty');
      assert.equal(typeof res.json?.suggestedJoinBaseUrl, 'string');
      assert.match(res.json.suggestedJoinBaseUrl, /^https?:\/\//, 'suggestedJoinBaseUrl must be http(s) URL');
    });

    await test('CA-01.2', 'GET /api/settings returns valid default/stored settings', async () => {
      const res = await apiRequest('GET', '/api/settings');
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.text}`);
      assert.equal(typeof res.json?.turnDurationSeconds, 'number');
      assert.equal(typeof res.json?.maxRounds, 'number');
      assert.equal(typeof res.json?.team1Name, 'string');
      assert.equal(typeof res.json?.team2Name, 'string');
      assert.equal(typeof res.json?.soundEnabled, 'boolean');
      originalSettings = { ...res.json };
    });

    await test('CA-01.3', 'PUT /api/settings rejects out-of-range turnDurationSeconds, maxRounds & team names', async () => {
      const baseValid = {
        turnDurationSeconds: 60,
        maxRounds: 5,
        team1Name: 'Equipo Sol',
        team2Name: 'Equipo Ola',
        soundEnabled: true,
        customBaseUrl: null,
      };
      const invalidCases = [
        { label: 'turnDurationSeconds=5 (<15)', patch: { turnDurationSeconds: 5 } },
        { label: 'turnDurationSeconds=181 (>180)', patch: { turnDurationSeconds: 181 } },
        { label: 'maxRounds=0 (<1)', patch: { maxRounds: 0 } },
        { label: 'maxRounds=99 (>20)', patch: { maxRounds: 99 } },
        { label: 'team1Name too short (1 char)', patch: { team1Name: 'A' } },
        { label: 'team2Name too long (25 chars)', patch: { team2Name: 'X'.repeat(25) } },
      ];
      for (const c of invalidCases) {
        const res = await apiRequest('PUT', '/api/settings', { body: { ...baseValid, ...c.patch } });
        assert.equal(res.status, 400, `${c.label}: expected 400, got ${res.status} (${res.text})`);
        assert.equal(typeof res.json?.code, 'string', `${c.label}: expected error.code`);
        assert.equal(typeof res.json?.message, 'string', `${c.label}: expected error.message`);
      }
    });

    await test('CA-01.4', 'PUT /api/settings saves valid settings and persists on subsequent GET', async () => {
      const updated = {
        turnDurationSeconds: 45,
        maxRounds: 3,
        team1Name: 'Equipo Sol QA',
        team2Name: 'Equipo Ola QA',
        soundEnabled: false,
        customBaseUrl: null,
      };
      const putRes = await apiRequest('PUT', '/api/settings', { body: updated });
      assert.equal(putRes.status, 200, `Expected 200, got ${putRes.status}: ${putRes.text}`);
      assert.equal(putRes.json.turnDurationSeconds, 45);
      assert.equal(putRes.json.maxRounds, 3);
      assert.equal(putRes.json.team1Name, 'Equipo Sol QA');
      assert.equal(putRes.json.team2Name, 'Equipo Ola QA');
      assert.equal(putRes.json.soundEnabled, false);

      const getRes = await apiRequest('GET', '/api/settings');
      assert.equal(getRes.status, 200);
      assert.equal(getRes.json.turnDurationSeconds, 45);
      assert.equal(getRes.json.maxRounds, 3);
      assert.equal(getRes.json.team1Name, 'Equipo Sol QA');
      assert.equal(getRes.json.team2Name, 'Equipo Ola QA');
      assert.equal(getRes.json.soundEnabled, false);

      // Prepare E2E game settings: SHORT_DURATION (15s) & 2 rounds
      const e2eSettings = {
        turnDurationSeconds: SHORT_DURATION,
        maxRounds: 2,
        team1Name: 'Equipo Sol',
        team2Name: 'Equipo Ola',
        soundEnabled: true,
        customBaseUrl: null,
      };
      const prepRes = await apiRequest('PUT', '/api/settings', { body: e2eSettings });
      assert.equal(prepRes.status, 200, `Failed to set E2E settings: ${prepRes.text}`);
    });

    // =========================================================================
    // SUITE 2 — CA-02: Lobby Creation, Players, Validation, Kick & Live WS
    // =========================================================================
    console.log('\n--- Suite 2: CA-02 (Lobby, Players, Duplicate Rejection, Kick & Live WS) ---');

    await test('CA-02.1', 'POST /api/games creates LOBBY with 4-char roomCode, hostToken & saved settings', async () => {
      const res = await apiRequest('POST', '/api/games');
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.text}`);
      assert.equal(typeof res.json?.gameId, 'string');
      assert.equal(typeof res.json?.roomCode, 'string');
      assert.equal(res.json.roomCode.length, 4, `roomCode should be 4 chars, got '${res.json.roomCode}'`);
      assert.equal(typeof res.json?.hostToken, 'string');
      assert.ok(res.json.hostToken.length > 0);
      assert.equal(res.json?.state?.status, 'LOBBY');
      assert.equal(res.json?.state?.settings?.turnDurationSeconds, SHORT_DURATION);
      assert.equal(res.json?.state?.settings?.maxRounds, 2);

      roomCode = res.json.roomCode;
      hostToken = res.json.hostToken;
    });

    await test('CA-02.2', 'GET /api/games/{roomCode} returns 200 for active room & 404 GAME_NOT_FOUND for unknown', async () => {
      const ok = await apiRequest('GET', `/api/games/${roomCode}`);
      assert.equal(ok.status, 200);
      assert.equal(ok.json.roomCode, roomCode);
      assert.equal(ok.json.status, 'LOBBY');

      const missing = await apiRequest('GET', '/api/games/ZZZZ');
      assert.equal(missing.status, 404, `Expected 404 for unknown room, got ${missing.status}`);
      assert.equal(missing.json?.code, 'GAME_NOT_FOUND');
    });

    await test('CA-02.3', 'Host connects via WS, receives initial GAME_STATE_UPDATED & supports PING/PONG', async () => {
      hostWs = await connectHostWs(roomCode, hostToken, 'HOST');
      const initMsg = await hostWs.waitFor('GAME_STATE_UPDATED', { after: 0 });
      assert.equal(initMsg.payload.roomCode, roomCode);
      assert.equal(initMsg.payload.status, 'LOBBY');

      const pingMark = hostWs.mark();
      hostWs.send('PING', {});
      await hostWs.waitFor('PONG', { after: pingMark, timeoutMs: 3000 });
    });

    await test('CA-02.4', 'POST /start enforces X-Host-Token and 409 MIN_PLAYERS_REQUIRED', async () => {
      const noAuth = await apiRequest('POST', `/api/games/${roomCode}/start`);
      assert.ok(
        noAuth.status === 401 || noAuth.status === 403,
        `Expected 401/403 without X-Host-Token, got ${noAuth.status}`
      );

      const emptyStart = await apiRequest('POST', `/api/games/${roomCode}/start`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(emptyStart.status, 409, `Expected 409 MIN_PLAYERS_REQUIRED, got ${emptyStart.status}: ${emptyStart.text}`);
      assert.equal(emptyStart.json?.code, 'MIN_PLAYERS_REQUIRED');
    });

    await test('CA-02.5', 'Players join TEAM_1 (Ana, Luis) & TEAM_2 (Sofía, Carlos, Marta) with live WS broadcast & duplicate rejection', async () => {
      const joinPlayer = async (name, team) => {
        const mark = hostWs.mark();
        const res = await apiRequest('POST', `/api/games/${roomCode}/players`, {
          body: { name, team },
        });
        assert.equal(res.status, 201, `Join ${name} failed: ${res.status} ${res.text}`);
        assert.equal(typeof res.json.playerId, 'string');
        assert.equal(typeof res.json.playerToken, 'string');
        assert.equal(res.json.name, name);
        assert.equal(res.json.team, team);
        assert.equal(res.json.roomCode, roomCode);

        const wsUpdate = await hostWs.waitFor('GAME_STATE_UPDATED', {
          after: mark,
          predicate: (p) => (p.teams?.[team] || []).some((pl) => pl.name === name),
          timeoutMs: 2000,
        });
        assert.ok(wsUpdate.payload.teams[team].some((pl) => pl.id === res.json.playerId));

        players[name] = {
          playerId: res.json.playerId,
          playerToken: res.json.playerToken,
          team,
          ws: null,
        };
      };

      await joinPlayer('Ana', 'TEAM_1');

      // Still only TEAM_1 populated -> start must still return 409
      const oneTeamStart = await apiRequest('POST', `/api/games/${roomCode}/start`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(oneTeamStart.status, 409);
      assert.equal(oneTeamStart.json?.code, 'MIN_PLAYERS_REQUIRED');

      // Case-insensitive duplicate name rejection (with whitespace)
      const dupRes = await apiRequest('POST', `/api/games/${roomCode}/players`, {
        body: { name: ' ana ', team: 'TEAM_2' },
      });
      assert.ok(
        dupRes.status === 400 || dupRes.status === 409,
        `Expected 400/409 for duplicate player name ' ana ', got ${dupRes.status}: ${dupRes.text}`
      );

      // Too short name rejected
      const shortName = await apiRequest('POST', `/api/games/${roomCode}/players`, {
        body: { name: 'X', team: 'TEAM_2' },
      });
      assert.equal(shortName.status, 400, `Expected 400 for 1-char name, got ${shortName.status}`);

      await joinPlayer('Luis', 'TEAM_1');
      await joinPlayer('Sofía', 'TEAM_2');
      await joinPlayer('Carlos', 'TEAM_2');
      await joinPlayer('Marta', 'TEAM_2');
    });

    await test('CA-02.6', 'Host kicks a temporary player via DELETE (auth checked) and receives live WS update', async () => {
      const joinTemp = await apiRequest('POST', `/api/games/${roomCode}/players`, {
        body: { name: 'TempKick', team: 'TEAM_1' },
      });
      assert.equal(joinTemp.status, 201);
      const tempId = joinTemp.json.playerId;

      const unauthKick = await apiRequest('DELETE', `/api/games/${roomCode}/players/${tempId}`);
      assert.ok(
        unauthKick.status === 401 || unauthKick.status === 403,
        `Expected 401/403 on unauthorized kick, got ${unauthKick.status}`
      );

      const mark = hostWs.mark();
      const kickRes = await apiRequest('DELETE', `/api/games/${roomCode}/players/${tempId}`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(kickRes.status, 204, `Expected 204 on kick, got ${kickRes.status}: ${kickRes.text}`);

      const wsUpdate = await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: mark,
        predicate: (p) => !(p.teams?.TEAM_1 || []).some((pl) => pl.id === tempId),
        timeoutMs: 2500,
      });
      assert.equal(wsUpdate.payload.teams.TEAM_1.length, 2);
      assert.equal(wsUpdate.payload.teams.TEAM_2.length, 3);
    });

    await test('CA-02.7', 'All 5 players connect over WebSocket and receive initial GAME_STATE_UPDATED', async () => {
      for (const name of ['Ana', 'Luis', 'Sofía', 'Carlos', 'Marta']) {
        const ws = await connectPlayerWs(roomCode, players[name].playerToken, `PLAYER:${name}`);
        const init = await ws.waitFor('GAME_STATE_UPDATED', { after: 0 });
        assert.equal(init.payload.roomCode, roomCode);
        assert.equal(init.payload.status, 'LOBBY');
        players[name].ws = ws;
      }
    });

    // =========================================================================
    // SUITE 3 — CA-03, CA-04, CA-05, CA-06: Game Flow, Drawing, Guess & Timeout
    // =========================================================================
    console.log('\n--- Suite 3: CA-03, CA-04, CA-05, CA-06 (Rotation, Drawing, Secrecy, Guess & Timeout) ---');

    let turn1Word = null;

    await test('CA-03.1', 'POST /start transitions to TURN_READY with Turn 1 = Ana (R1/TEAM_1) & nextDrawer = Sofía', async () => {
      const mark = hostWs.mark();
      const res = await apiRequest('POST', `/api/games/${roomCode}/start`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(res.status, 200, `Expected 200 on start, got ${res.status}: ${res.text}`);
      assert.equal(res.json.status, 'TURN_READY');
      assert.equal(res.json.currentRound, 1);
      assert.equal(res.json.activeTurn.roundNumber, 1);
      assert.equal(res.json.activeTurn.team, 'TEAM_1');
      assert.equal(res.json.activeTurn.drawerName, 'Ana');
      assert.equal(res.json.activeTurn.phase, 'TURN_READY');
      assert.equal(res.json.activeTurn.revealedWord, null);
      assert.equal(res.json.nextDrawer?.playerName, 'Sofía');
      assert.equal(res.json.nextDrawer?.team, 'TEAM_2');

      await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: mark,
        predicate: (p) => p.status === 'TURN_READY' && p.activeTurn?.drawerName === 'Ana',
      });
    });

    await test('CA-04.1', 'Non-drawer cannot START_DRAWING; Ana starts Turn 1 & ONLY Ana receives DRAWER_SECRET_WORD', async () => {
      // Non-drawer Luis attempts START_DRAWING
      const luisErrMark = players.Luis.ws.mark();
      players.Luis.ws.send('START_DRAWING', {});
      await players.Luis.ws.waitFor('ERROR', { after: luisErrMark, timeoutMs: 2500 });

      // Mark all clients before Ana starts drawing
      const hostMark = hostWs.mark();
      const anaMark = players.Ana.ws.mark();
      const nonDrawers = [
        { client: hostWs, mark: hostMark },
        { client: players.Luis.ws, mark: players.Luis.ws.mark() },
        { client: players.Sofía.ws, mark: players.Sofía.ws.mark() },
        { client: players.Carlos.ws, mark: players.Carlos.ws.mark() },
        { client: players.Marta.ws, mark: players.Marta.ws.mark() },
      ];

      players.Ana.ws.send('START_DRAWING', {});

      const secretMsg = await players.Ana.ws.waitFor('DRAWER_SECRET_WORD', {
        after: anaMark,
        timeoutMs: 3000,
      });
      assert.equal(typeof secretMsg.payload?.word, 'string');
      assert.ok(secretMsg.payload.word.trim().length > 0, 'Secret word must be non-empty');
      assert.equal(typeof secretMsg.payload?.category, 'string');
      assert.equal(typeof secretMsg.payload?.turnId, 'string');
      turn1Word = secretMsg.payload.word;
      seenWords.add(turn1Word);

      const drawingSnap = await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: hostMark,
        predicate: (p) => p.status === 'DRAWING',
      });
      assert.equal(drawingSnap.payload.activeTurn.phase, 'DRAWING');
      assert.equal(drawingSnap.payload.activeTurn.revealedWord, null);
      assert.ok(drawingSnap.payload.activeTurn.endsAtEpochMs > Date.now() - 2000);

      // Verify REST GET /api/games/{roomCode} also hides revealedWord during DRAWING
      const restSnap = await apiRequest('GET', `/api/games/${roomCode}`);
      assert.equal(restSnap.status, 200);
      assert.equal(restSnap.json.activeTurn.revealedWord, null, 'REST snapshot leaked revealedWord during DRAWING');

      await sleep(200);
      assertNoSecretLeaks(nonDrawers, turn1Word, 'Turn 1 DRAWING');
    });

    await test('CA-04.2', 'Non-drawer strokes and MARK_GUESSED are strictly rejected during DRAWING', async () => {
      const hostMark = hostWs.mark();
      const luisMark = players.Luis.ws.mark();

      players.Luis.ws.send('STROKE_START', {
        strokeId: 'illegal-stroke',
        color: '#000000',
        size: 0.01,
        isEraser: false,
        point: { x: 0.5, y: 0.5 },
      });
      await players.Luis.ws.waitFor('ERROR', { after: luisMark, timeoutMs: 2500 });

      const luisGuessMark = players.Luis.ws.mark();
      players.Luis.ws.send('MARK_GUESSED', {});
      await players.Luis.ws.waitFor('ERROR', { after: luisGuessMark, timeoutMs: 2500 });

      await sleep(150);
      const illegalRelayed = hostWs
        .messagesSince(hostMark, 'STROKE_START')
        .filter((m) => m.payload?.strokeId === 'illegal-stroke');
      assert.equal(illegalRelayed.length, 0, 'Host must not receive strokes from non-drawer');

      const checkSnap = await apiRequest('GET', `/api/games/${roomCode}`);
      assert.equal(checkSnap.json.status, 'DRAWING');
      assert.equal(checkSnap.json.scores.TEAM_1, 0);
    });

    await test('CA-04.3', 'Drawer strokes, undo, mid-turn reconnect CANVAS_SYNC & clear work in real time', async () => {
      const hostMark = hostWs.mark();

      // Stroke s1
      players.Ana.ws.send('STROKE_START', {
        strokeId: 's1',
        color: '#FF4D6D',
        size: 0.011,
        isEraser: false,
        point: { x: 0.2, y: 0.3 },
      });
      const s1Start = await hostWs.waitFor('STROKE_START', {
        after: hostMark,
        predicate: (p) => p.strokeId === 's1',
      });
      assert.equal(s1Start.payload.color, '#FF4D6D');
      assert.equal(s1Start.payload.size, 0.011);

      players.Ana.ws.send('STROKE_POINTS', {
        strokeId: 's1',
        points: [
          { x: 0.25, y: 0.35 },
          { x: 0.3, y: 0.4 },
        ],
      });
      const s1Pts = await hostWs.waitFor('STROKE_POINTS', {
        after: hostMark,
        predicate: (p) => p.strokeId === 's1',
      });
      assert.equal(s1Pts.payload.points.length, 2);

      players.Ana.ws.send('STROKE_END', { strokeId: 's1' });
      await hostWs.waitFor('STROKE_END', {
        after: hostMark,
        predicate: (p) => p.strokeId === 's1',
      });

      // Stroke s2 then CANVAS_UNDO -> only s1 remains
      players.Ana.ws.send('STROKE_START', {
        strokeId: 's2',
        color: '#00B4D8',
        size: 0.022,
        isEraser: false,
        point: { x: 0.7, y: 0.8 },
      });
      players.Ana.ws.send('STROKE_END', { strokeId: 's2' });
      await hostWs.waitFor('STROKE_END', {
        after: hostMark,
        predicate: (p) => p.strokeId === 's2',
      });

      const undoMark = hostWs.mark();
      players.Ana.ws.send('CANVAS_UNDO', {});
      const syncAfterUndo = await hostWs.waitFor('CANVAS_SYNC', { after: undoMark });
      assert.ok(Array.isArray(syncAfterUndo.payload?.strokes), 'CANVAS_SYNC payload must have strokes array');
      assert.equal(syncAfterUndo.payload.strokes.length, 1, 'Expected 1 stroke after UNDO');
      assert.equal(syncAfterUndo.payload.strokes[0].strokeId, 's1');

      // Reconnect Host mid-turn -> must receive GAME_STATE_UPDATED + CANVAS_SYNC (1 stroke) and NO secret word
      hostWs.close();
      hostWs = await connectHostWs(roomCode, hostToken, 'HOST-RECONNECTED');
      const reState = await hostWs.waitFor('GAME_STATE_UPDATED', { after: 0 });
      assert.equal(reState.payload.status, 'DRAWING');
      assert.equal(reState.payload.activeTurn.revealedWord, null);

      const reSync = await hostWs.waitFor('CANVAS_SYNC', { after: 0 });
      assert.equal(reSync.payload.strokes.length, 1, 'Reconnected Host must receive existing strokes via CANVAS_SYNC');
      assert.equal(reSync.payload.strokes[0].strokeId, 's1');
      assert.equal(hostWs.messagesSince(0, 'DRAWER_SECRET_WORD').length, 0, 'Reconnected Host must NEVER get secret word');

      // Reconnect active drawer Ana mid-turn -> must receive GAME_STATE_UPDATED + CANVAS_SYNC + DRAWER_SECRET_WORD
      players.Ana.ws.close();
      players.Ana.ws = await connectPlayerWs(roomCode, players.Ana.playerToken, 'PLAYER:Ana-RECONNECTED');
      await players.Ana.ws.waitFor('GAME_STATE_UPDATED', { after: 0 });
      const anaSync = await players.Ana.ws.waitFor('CANVAS_SYNC', { after: 0 });
      assert.equal(anaSync.payload.strokes.length, 1);
      const anaReSecret = await players.Ana.ws.waitFor('DRAWER_SECRET_WORD', { after: 0 });
      assert.equal(anaReSecret.payload.word, turn1Word, 'Reconnected drawer must receive same active secret word');

      // CANVAS_CLEAR
      const clearMark = hostWs.mark();
      players.Ana.ws.send('CANVAS_CLEAR', {});
      await hostWs.waitFor('CANVAS_CLEAR', { after: clearMark });
    });

    await test('CA-05.1', 'Ana sends MARK_GUESSED while timer > 0 -> +1 TEAM_1, word revealed, TURN_RESULT', async () => {
      // Confirm TIMER_TICK is firing during DRAWING
      const tickMark = hostWs.mark();
      const tick = await hostWs.waitFor('TIMER_TICK', { after: tickMark, timeoutMs: 2500 });
      assert.ok(tick.payload.remainingSeconds > 0, `Expected remainingSeconds > 0, got ${tick.payload.remainingSeconds}`);
      assert.equal(typeof tick.payload.endsAtEpochMs, 'number');

      const finishMark = hostWs.mark();
      players.Ana.ws.send('MARK_GUESSED', {});

      const finished = await hostWs.waitFor('TURN_FINISHED', { after: finishMark, timeoutMs: 3000 });
      assert.equal(finished.payload.outcome, 'GUESSED');
      assert.equal(finished.payload.awardedTeam, 'TEAM_1');
      assert.equal(finished.payload.revealedWord, turn1Word);
      assert.equal(finished.payload.scores.TEAM_1, 1);
      assert.equal(finished.payload.scores.TEAM_2, 0);

      const resSnap = await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: finishMark,
        predicate: (p) => p.status === 'TURN_RESULT',
      });
      assert.equal(resSnap.payload.activeTurn.revealedWord, turn1Word);
      assert.equal(resSnap.payload.scores.TEAM_1, 1);
    });

    await test('CA-03.2 & CA-05.2', 'Turn 2 (R1/TEAM_2): Sofía draws unique word (secret isolated) and guesses (+1 TEAM_2 -> 1-1)', async () => {
      const nextRes = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(nextRes.status, 200, `next-turn failed: ${nextRes.status} ${nextRes.text}`);
      assert.equal(nextRes.json.status, 'TURN_READY');
      assert.equal(nextRes.json.currentRound, 1);
      assert.equal(nextRes.json.activeTurn.team, 'TEAM_2');
      assert.equal(nextRes.json.activeTurn.drawerName, 'Sofía');
      assert.equal(nextRes.json.nextDrawer?.playerName, 'Luis');
      assert.equal(nextRes.json.nextDrawer?.team, 'TEAM_1');

      const sofiaMark = players.Sofía.ws.mark();
      const nonDrawers = [
        { client: hostWs, mark: hostWs.mark() },
        { client: players.Ana.ws, mark: players.Ana.ws.mark() },
        { client: players.Luis.ws, mark: players.Luis.ws.mark() },
        { client: players.Carlos.ws, mark: players.Carlos.ws.mark() },
        { client: players.Marta.ws, mark: players.Marta.ws.mark() },
      ];

      players.Sofía.ws.send('START_DRAWING', {});
      const secret = await players.Sofía.ws.waitFor('DRAWER_SECRET_WORD', { after: sofiaMark });
      const turn2Word = secret.payload.word;
      assert.ok(!seenWords.has(turn2Word), `RN-04 violation: repeated word '${turn2Word}' in same game`);
      seenWords.add(turn2Word);

      await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: nonDrawers[0].mark,
        predicate: (p) => p.status === 'DRAWING' && p.activeTurn?.drawerName === 'Sofía',
      });
      await sleep(150);
      assertNoSecretLeaks(nonDrawers, turn2Word, 'Turn 2 DRAWING');

      const finMark = hostWs.mark();
      players.Sofía.ws.send('MARK_GUESSED', {});
      const finished = await hostWs.waitFor('TURN_FINISHED', { after: finMark });
      assert.equal(finished.payload.outcome, 'GUESSED');
      assert.equal(finished.payload.awardedTeam, 'TEAM_2');
      assert.equal(finished.payload.revealedWord, turn2Word);
      assert.equal(finished.payload.scores.TEAM_1, 1);
      assert.equal(finished.payload.scores.TEAM_2, 1);
    });

    await test('CA-03.3 & CA-06', `Turn 3 (R2/TEAM_1 = Luis): Timer ticks & expires (${SHORT_DURATION}s) -> TIMEOUT (+0) & late MARK_GUESSED rejected`, async () => {
      const nextRes = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(nextRes.status, 200);
      assert.equal(nextRes.json.status, 'TURN_READY');
      assert.equal(nextRes.json.currentRound, 2);
      assert.equal(nextRes.json.activeTurn.roundNumber, 2);
      assert.equal(nextRes.json.activeTurn.team, 'TEAM_1');
      assert.equal(nextRes.json.activeTurn.drawerName, 'Luis');
      assert.equal(nextRes.json.nextDrawer?.playerName, 'Carlos');
      assert.equal(nextRes.json.nextDrawer?.team, 'TEAM_2');

      const hostMark = hostWs.mark();
      const luisMark = players.Luis.ws.mark();
      players.Luis.ws.send('START_DRAWING', {});

      const secret = await players.Luis.ws.waitFor('DRAWER_SECRET_WORD', { after: luisMark });
      const turn3Word = secret.payload.word;
      assert.ok(!seenWords.has(turn3Word), `RN-04 violation: repeated word '${turn3Word}'`);
      seenWords.add(turn3Word);

      // Verify at least one TIMER_TICK arrives
      const tick1 = await hostWs.waitFor('TIMER_TICK', { after: hostMark, timeoutMs: 2500 });
      assert.equal(typeof tick1.payload.remainingSeconds, 'number');

      console.log(`         ⏳ Waiting ~${SHORT_DURATION}s for authoritative server timeout...`);
      const timeoutMsg = await hostWs.waitFor('TURN_FINISHED', {
        after: hostMark,
        timeoutMs: (SHORT_DURATION + 6) * 1000,
      });
      assert.equal(timeoutMsg.payload.outcome, 'TIMEOUT');
      assert.equal(timeoutMsg.payload.awardedTeam, null);
      assert.equal(timeoutMsg.payload.revealedWord, turn3Word);
      assert.equal(timeoutMsg.payload.scores.TEAM_1, 1, 'TEAM_1 must NOT receive points on TIMEOUT');
      assert.equal(timeoutMsg.payload.scores.TEAM_2, 1);

      await hostWs.waitFor('GAME_STATE_UPDATED', {
        after: hostMark,
        predicate: (p) => p.status === 'TURN_RESULT' && p.activeTurn?.outcome === 'TIMEOUT',
      });

      // Send late MARK_GUESSED after expiration -> MUST be rejected with ERROR & no point awarded
      const lateErrMark = players.Luis.ws.mark();
      players.Luis.ws.send('MARK_GUESSED', {});
      const errMsg = await players.Luis.ws.waitFor('ERROR', { after: lateErrMark, timeoutMs: 3000 });
      assert.equal(
        errMsg.payload?.code,
        'TURN_TIME_EXPIRED',
        `Expected RN-03 error code 'TURN_TIME_EXPIRED' on late MARK_GUESSED, got '${errMsg.payload?.code}' (${errMsg.payload?.message})`
      );

      const postTimeoutSnap = await apiRequest('GET', `/api/games/${roomCode}`);
      assert.equal(postTimeoutSnap.json.scores.TEAM_1, 1, 'Late MARK_GUESSED must not increment TEAM_1 score');
      assert.equal(postTimeoutSnap.json.status, 'TURN_RESULT');
    });

    await test('CA-03.4', 'Turn 4 (R2/TEAM_2 = Carlos): Host skips turn -> TURN_RESULT (SKIPPED, +0 pts, score tied 1-1)', async () => {
      const nextRes = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(nextRes.status, 200);
      assert.equal(nextRes.json.status, 'TURN_READY');
      assert.equal(nextRes.json.currentRound, 2);
      assert.equal(nextRes.json.activeTurn.team, 'TEAM_2');
      assert.equal(nextRes.json.activeTurn.drawerName, 'Carlos');

      const hostMark = hostWs.mark();
      const skipRes = await apiRequest('POST', `/api/games/${roomCode}/skip-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(skipRes.status, 200, `skip-turn failed: ${skipRes.status} ${skipRes.text}`);
      assert.equal(skipRes.json.status, 'TURN_RESULT');
      assert.equal(skipRes.json.activeTurn.outcome, 'SKIPPED');
      assert.equal(skipRes.json.scores.TEAM_1, 1);
      assert.equal(skipRes.json.scores.TEAM_2, 1);

      const skippedEvent = await hostWs.waitFor('TURN_FINISHED', { after: hostMark, timeoutMs: 3000 });
      assert.equal(skippedEvent.payload.outcome, 'SKIPPED');
      assert.equal(skippedEvent.payload.awardedTeam, null);
    });

    // =========================================================================
    // SUITE 4 — CA-07: GAME_OVER, Tiebreaker (+1 Round & Round 3 Rotation) & Rematch
    // =========================================================================
    console.log('\n--- Suite 4: CA-07 (GAME_OVER, Tiebreaker, Uneven Cyclic Round 3 & Rematch) ---');

    await test('CA-07.1', 'Completing maxRounds (Round 2 / TEAM_2) transitions to GAME_OVER', async () => {
      const res = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(res.status, 200);
      assert.equal(res.json.status, 'GAME_OVER');
      assert.equal(res.json.scores.TEAM_1, 1);
      assert.equal(res.json.scores.TEAM_2, 1);
    });

    await test('CA-07.2 & CA-03.5', 'POST /tiebreaker adds +1 round (maxRounds=3) & verifies uneven cyclic rotation: Ana (R3/E1) -> Marta (R3/E2)', async () => {
      const tbRes = await apiRequest('POST', `/api/games/${roomCode}/tiebreaker`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(tbRes.status, 200, `tiebreaker failed: ${tbRes.status} ${tbRes.text}`);
      assert.equal(tbRes.json.status, 'TURN_READY');
      assert.equal(tbRes.json.settings.maxRounds, 3);
      assert.equal(tbRes.json.currentRound, 3);
      assert.equal(tbRes.json.activeTurn.team, 'TEAM_1');
      assert.equal(tbRes.json.activeTurn.drawerName, 'Ana', 'TEAM_1 must cycle back to Ana in Round 3');

      // Ana draws & scores -> 2 - 1
      const anaMark = players.Ana.ws.mark();
      players.Ana.ws.send('START_DRAWING', {});
      await players.Ana.ws.waitFor('DRAWER_SECRET_WORD', { after: anaMark });
      const finMark = hostWs.mark();
      players.Ana.ws.send('MARK_GUESSED', {});
      const fin = await hostWs.waitFor('TURN_FINISHED', { after: finMark });
      assert.equal(fin.payload.scores.TEAM_1, 2);
      assert.equal(fin.payload.scores.TEAM_2, 1);

      // Next turn -> Round 3 / TEAM_2 must be Marta (3rd player in TEAM_2!)
      const turn6Res = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(turn6Res.status, 200);
      assert.equal(turn6Res.json.status, 'TURN_READY');
      assert.equal(turn6Res.json.currentRound, 3);
      assert.equal(turn6Res.json.activeTurn.team, 'TEAM_2');
      assert.equal(turn6Res.json.activeTurn.drawerName, 'Marta', 'TEAM_2 must advance to 3rd player Marta in Round 3');

      // Skip Marta -> score stays 2-1 -> next-turn -> GAME_OVER
      const skip6 = await apiRequest('POST', `/api/games/${roomCode}/skip-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(skip6.status, 200);

      const endRes = await apiRequest('POST', `/api/games/${roomCode}/next-turn`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(endRes.status, 200);
      assert.equal(endRes.json.status, 'GAME_OVER');
      assert.equal(endRes.json.scores.TEAM_1, 2);
      assert.equal(endRes.json.scores.TEAM_2, 1);

      // Tiebreaker when NOT tied must be rejected
      const badTb = await apiRequest('POST', `/api/games/${roomCode}/tiebreaker`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.ok(
        badTb.status === 400 || badTb.status === 409,
        `Expected 400/409 for tiebreaker when scores are not tied (2-1), got ${badTb.status}`
      );
    });

    await test('CA-07.3', 'POST /rematch resets scores to 0-0, currentRound=1, preserves all 5 players & enters TURN_READY', async () => {
      const rematchRes = await apiRequest('POST', `/api/games/${roomCode}/rematch`, {
        headers: { 'X-Host-Token': hostToken },
      });
      assert.equal(rematchRes.status, 200, `rematch failed: ${rematchRes.status} ${rematchRes.text}`);
      assert.equal(rematchRes.json.status, 'TURN_READY');
      assert.equal(rematchRes.json.currentRound, 1);
      assert.equal(rematchRes.json.scores.TEAM_1, 0);
      assert.equal(rematchRes.json.scores.TEAM_2, 0);
      assert.equal(rematchRes.json.teams.TEAM_1.length, 2);
      assert.equal(rematchRes.json.teams.TEAM_2.length, 3);
      assert.equal(rematchRes.json.activeTurn.team, 'TEAM_1');
      assert.equal(rematchRes.json.activeTurn.drawerName, 'Ana');
    });

    // =========================================================================
    // SUITE 5 — RN-05: Late Joiner During Active Game
    // =========================================================================
    console.log('\n--- Suite 5: RN-05 (Late Joiner During Active Game) ---');

    await test('RN-05.1', 'Late player Diego joins TEAM_1 during TURN_READY without disrupting active turn', async () => {
      const joinLate = await apiRequest('POST', `/api/games/${roomCode}/players`, {
        body: { name: 'Diego', team: 'TEAM_1' },
      });
      assert.equal(joinLate.status, 201, `Late join failed: ${joinLate.status} ${joinLate.text}`);

      const snap = await apiRequest('GET', `/api/games/${roomCode}`);
      assert.equal(snap.status, 200);
      assert.equal(snap.json.status, 'TURN_READY');
      assert.equal(snap.json.activeTurn.drawerName, 'Ana', 'Active turn drawer must remain untouched');
      assert.equal(snap.json.teams.TEAM_1.length, 3);
      assert.equal(snap.json.teams.TEAM_1[2].name, 'Diego', 'Late joiner must be appended to end of team queue');
    });

    // =========================================================================
    // SUITE 6 — Optional Frontend Proxy Smoke Check
    // =========================================================================
    if (FRONTEND_URL) {
      console.log('\n--- Suite 6: Frontend Build / Proxy Smoke Check ---');
      await test('FE-01', `Frontend serves app HTML (incl. SPA /join route) and proxies /api/system/network (${FRONTEND_URL})`, async () => {
        const htmlRes = await apiRequest('GET', '/', {
          baseUrl: FRONTEND_URL,
          headers: { Accept: 'text/html' },
        });
        assert.equal(htmlRes.status, 200, `Frontend root returned ${htmlRes.status}`);
        assert.match(htmlRes.text, /<div\s+id=["']root["']/i, 'Frontend HTML should include #root mount element');

        const spaRes = await apiRequest('GET', '/join/TEST', {
          baseUrl: FRONTEND_URL,
          headers: { Accept: 'text/html' },
        });
        assert.equal(spaRes.status, 200, `Frontend SPA /join/TEST returned ${spaRes.status}`);
        assert.match(spaRes.text, /<div\s+id=["']root["']/i, 'Frontend SPA route should serve #root HTML');

        const proxyRes = await apiRequest('GET', '/sayItWithDrawings/api/system/network', { baseUrl: FRONTEND_URL });
        assert.equal(proxyRes.status, 200, `Frontend /api proxy returned ${proxyRes.status}`);
        assert.equal(typeof proxyRes.json?.detectedIp, 'string');
      });
    }
  } finally {
    // Close all open WebSockets
    for (const client of Array.from(openSockets)) {
      client.close();
    }

    // Restore original settings so local DB stays clean
    if (RESTORE_SETTINGS && originalSettings) {
      try {
        await apiRequest('PUT', '/api/settings', { body: originalSettings });
      } catch {
        // ignore cleanup error if server went down
      }
    }
  }

  const allPassed = printSummaryTable();
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error('FATAL UNHANDLED ERROR:', err);
  process.exit(1);
});

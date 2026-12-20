# Plan de Pruebas y Matriz de Trazabilidad SDD — Dilo con Dibujos

> **Propósito**: Documento de verificación QA derivado directamente de `specs/00-constitution.md` a `specs/05-implementation-plan.md`. Cada criterio de aceptación, regla de negocio, contrato REST/WebSocket e invariante de UI/UX se mapea a pruebas automatizadas verificables.

---

## 1. Estrategia de Verificación (Pirámide SDD)

| Nivel | Herramienta / Comando | Alcance | Propiedad |
| --- | --- | --- | --- |
| **1. Pruebas Unitarias e Integración Backend** | `cd backend && ./mvnw test` | SQLite schema/seed, `SettingsService`, `GameEngineService`, reloj autoritativo, concurrencia, `GameController`, `GameWebSocketHandler` | Backend |
| **2. Pruebas de Componentes y Build Frontend** | `cd frontend && npm run test && npm run build` | `HomePage`, `SettingsModal`, `LobbyPage`, `Scoreboard`, `TimerBadge`, `CanvasViewer`, `CanvasDrawer`, `JoinPage`, `PlayerGamePage`, TypeScript strict | Frontend |
| **3. Auditoría Estática de Contratos Cross-Stack** | `node qa/contract-audit.mjs` | Coincidencia exacta de rutas REST, header `X-Host-Token`, campos de `GameSnapshot`/DTOs, eventos WS, esquema SQLite, seed ≥120 palabras, proxy Vite, no-Lombok/Java 27 | QA |
| **4. Verificación E2E Full-Stack en Vivo** | `node qa/verify-fullstack.mjs` | Ejecución real HTTP + múltiples WebSockets simultáneos (Host + 5 jugadores) contra backend vivo (y opcionalmente proxy Frontend), cubriendo `CA-01`..`CA-07` y `RN-01`..`RN-05` | QA |

---

## 2. Matriz de Trazabilidad SDD — Criterios de Aceptación (`CA-01`..`CA-07`)

| ID | Requisito (Fuente: `specs/01-product-spec.md`) | Pruebas Backend | Pruebas Frontend | Verificación E2E (`qa/verify-fullstack.mjs`) |
| --- | --- | --- | --- | --- |
| **CA-01** | **Configuración persistente**: Guardar `turnDurationSeconds` (`15..180`), `maxRounds` (`1..20`), `team1Name`/`team2Name` (`2..24`), `soundEnabled`, `customBaseUrl` en SQLite; reflejarse al recargar y aplicarse a nuevas partidas. | `SettingsServiceTest` / `SettingsControllerIT`: GET/PUT válidos, rechazo `400 VALIDATION_ERROR` fuera de rango, persistencia en SQLite. | `SettingsModal.test.tsx`: validación cliente, presets (`30s`..`120s`), persistencia al recargar. | **Suite 1**: `GET /api/system/network`, `GET /api/settings`, rechazos `400` (`turnDurationSeconds: 5, 181`, `maxRounds: 0, 99`, nombres cortos/largos), `PUT` válido (`45s`, `3` rondas) + `GET` confirmando persistencia + creación de partida heredando settings. |
| **CA-02** | **Lobby con QR único y registro en vivo**: Host crea partida (código 4 chars + 1 solo QR), jugador se une desde celular y aparece en <1s en su columna; expulsión en lobby; bloqueo de inicio si falta jugador en algún equipo. | `GameControllerIT` / `GameWebSocketIT`: `POST /api/games`, `POST /players`, validación nombre duplicado case-insensitive, `DELETE /players/{id}`, `409 MIN_PLAYERS_REQUIRED`. | `LobbyPage.test.tsx`, `JoinPage.test.tsx`: 1 solo QR (`qrcode.react`), actualización en vivo de columnas, botón Iniciar deshabilitado con <1 jugador por equipo. | **Suite 2**: `POST /api/games`, conexión WS Host, `PING`→`PONG`, validación `409 MIN_PLAYERS_REQUIRED`, ingreso de `Ana`, `Luis` (`TEAM_1`) y `Sofía`, `Carlos`, `Marta` (`TEAM_2`), rechazo duplicado `ana`, ingreso+expulsión `TempKick` con `DELETE` y verificación de `GAME_STATE_UPDATED` en <1s. |
| **CA-03** | **Rotación alternada de equipos y jugadores**: 1 ronda = `TEAM_1` → `TEAM_2`; colas circulares independientes por equipo (`Ana (R1) → Sofía (R1) → Luis (R2) → Carlos (R2) → Ana (R3) → Marta (R3)`). | `TurnRotationTest`: equipos simétricos y asimétricos (2 vs 3 jugadores) en múltiples rondas. | `Scoreboard.test.tsx`: indicador de ronda `X / N`, equipo activo y siguiente dibujante (`nextDrawer`). | **Suites 3 & 4**: Equipos `[Ana, Luis]` y `[Sofía, Carlos, Marta]`; verificación exacta de `activeTurn.drawerName`, `team`, `roundNumber` y `nextDrawer` en Turnos 1..4 y Turnos 5..6 (desempate): `Ana → Sofía → Luis → Carlos → Ana → Marta`. |
| **CA-04** | **Dibujo en tiempo real y secreto de palabra**: Trazos normalizados `[0..1]` (`STROKE_START`, `STROKE_POINTS`, `STROKE_END`, `CANVAS_UNDO`, `CANVAS_CLEAR`, `CANVAS_SYNC`) visibles en vivo en Host con misma proporción/color/grosor; palabra secreta NUNCA visible a Host ni espectadores durante `DRAWING`. | `CanvasStoreTest` / `GameWebSocketIT`: almacenamiento en memoria, `UNDO`/`CLEAR`/`SYNC`, aislamiento de `DRAWER_SECRET_WORD`, rechazo de trazos de no-dibujantes. | `CanvasDrawer.test.tsx`, `CanvasViewer.test.tsx`: relación `4:3`, `touch-action: none`, batching 20ms, 8 colores, 3 grosores, borrador/undo/clear. | **Suite 3**: `Ana` dibuja `s1` y `s2` -> Host recibe `STROKE_START`/`POINTS`/`END`; `CANVAS_UNDO` -> Host recibe `CANVAS_SYNC` (1 trazo); reconexión de Host y de `Ana` mid-turn -> `CANVAS_SYNC` + re-entrega de `DRAWER_SECRET_WORD` solo a `Ana`; `CANVAS_CLEAR`; verificación estricta de `0` fugas de palabra en REST y WS. |
| **CA-05** | **Acierto dentro del tiempo**: Dibujante activo pulsa "¡Adivinaron!" con reloj `> 0` → reloj se detiene, `+1` al equipo activo, palabra revelada, transición a `TURN_RESULT` (`outcome: GUESSED`). | `GameEngineServiceTest`: `MARK_GUESSED` válido detiene `ScheduledFuture`, suma `+1`, guarda turno en tabla `turns`, broadcast `TURN_FINISHED` + `GAME_STATE_UPDATED`. | `PlayerGamePage.test.tsx`: botón "¡Adivinaron! (+1)" visible solo al dibujante y activo solo cuando `remainingSeconds > 0`. | **Suite 3**: `Ana` (T1) y `Sofía` (T2) envían `MARK_GUESSED` con `remainingSeconds > 0` → verifica `TURN_FINISHED` (`outcome: "GUESSED"`, `awardedTeam`, `revealedWord` == palabra secreta, marcador `+1`) y `GAME_STATE_UPDATED` (`status: "TURN_RESULT"`). |
| **CA-06** | **Bloqueo al agotarse el tiempo y rechazo de acierto tardío**: Al llegar reloj a `0`, botón se deshabilita inmediatamente, `+0` pts, transición automática a `TURN_RESULT` (`TIMEOUT`) y rechazo autoritativo de `MARK_GUESSED` tardío con `TURN_TIME_EXPIRED`. | `GameTimerConcurrencyTest`: expiración automática del reloj y condición de carrera entre expiración y `MARK_GUESSED` dentro del lock por sala. | `PlayerGamePage.test.tsx`: con `remainingSeconds === 0`, botón renderiza `disabled={true}` y texto `"Tiempo terminado"`. | **Suite 3 (Turno 3 — Luis)**: Verifica recepción de `TIMER_TICK`, espera expiración real del servidor (`15s`), verifica `TURN_FINISHED` (`outcome: "TIMEOUT"`, `awardedTeam: null`, `+0` pts, `revealedWord` poblado), envía `MARK_GUESSED` tardío y confirma respuesta `ERROR` (`TURN_TIME_EXPIRED`) sin sumar puntos. |
| **CA-07** | **Fin de partida por máximo de rondas, desempate y revancha**: Al concluir turno `2 * maxRounds`, `next-turn` lleva a `GAME_OVER`; si empate → `POST /tiebreaker` (`maxRounds + 1`); `POST /rematch` reinicia `0-0` conservando jugadores. | `GameEngineServiceTest`: transición `TURN_RESULT → GAME_OVER`, `tiebreaker` (solo si empate), `rematch` (reset scores/round, mantiene jugadores). | `GameOverPage.test.tsx`: podio con confeti, pantalla de empate con botón Desempate, botón Jugar de Nuevo. | **Suite 4**: Al finalizar T4 con empate `1-1`, `POST /next-turn` → `GAME_OVER`; `POST /tiebreaker` → `maxRounds: 3`, `currentRound: 3`, `TURN_READY`; concluye R3 `2-1` → `GAME_OVER`; rechazo de `POST /tiebreaker` sin empate; `POST /rematch` → `0-0`, `currentRound: 1`, 5 jugadores preservados. |

---

## 3. Matriz de Trazabilidad — Reglas de Negocio (`RN-01`..`RN-05`)

| Regla | Descripción | Verificación Automatizada |
| --- | --- | --- |
| **RN-01** | Exactamente 2 equipos (`TEAM_1`, `TEAM_2`); solo el equipo en turno puntúa (`+1` en `GUESSED`, `+0` en `TIMEOUT`/`SKIPPED`). | Backend `GameEngineServiceTest` + E2E Suites 3 & 4 (`GUESSED` = `+1`, `TIMEOUT` = `+0`, `SKIPPED` = `+0`). |
| **RN-02** | `1 ronda = 2 turnos` (`TEAM_1` luego `TEAM_2`); total `maxRounds * 2`; cola circular por orden de ingreso en cada equipo. | Backend `TurnRotationTest` + E2E Suites 3 & 4 (`Ana → Sofía → Luis → Carlos → Ana → Marta`). |
| **RN-03** | Botón "¡Adivinaron!" exclusivo del dibujante activo en `DRAWING` con `now < turnEndsAt`; validación autoritativa por `playerToken` y reloj servidor; rechazo tardío con `TURN_TIME_EXPIRED`. | Backend `GameEngineServiceTest` + Frontend `PlayerGamePage.test.tsx` + E2E Suite 3 (no-dibujante rechazado + tardío rechazado con `TURN_TIME_EXPIRED`). |
| **RN-04** | Banco de ≥120 palabras en español en SQLite (6 categorías); sin repetición dentro de la misma partida; palabra secreta enviada únicamente al WS del dibujante en `DRAWING` y revelada en `TURN_RESULT`. | `qa/contract-audit.mjs` (conteo ≥120 palabras en seed SQL) + Backend `WordServiceTest` + E2E Suite 3 (unicidad de palabras entre turnos + cero fugas a Host/espectadores/REST). |
| **RN-05** | Reconexión automática con `playerToken` en `localStorage` restaurando estado, canvas (`CANVAS_SYNC`) y palabra secreta (si dibujante); soporte para jugadores tardíos durante `IN_PROGRESS` al final de la cola sin romper turno activo. | Frontend `storage.test.ts` + E2E Suite 3 (reconexión Host y dibujante mid-turn) + E2E Suite 5 (ingreso tardío de `Diego` en `TURN_READY` sin alterar el turno activo). |

---

## 4. Matriz de Contratos REST y WebSocket (`specs/03-api-and-realtime-spec.md`)

### 4.1 Endpoints REST

| Método y Ruta | Auth | Códigos Esperados | Cubierto en `contract-audit.mjs` | Cubierto en `verify-fullstack.mjs` |
| --- | --- | --- | --- | --- |
| `GET /api/system/network` | Pública | `200` | Sí | Suite 1 |
| `GET /api/settings` | Pública | `200` | Sí | Suite 1 |
| `PUT /api/settings` | Pública | `200`, `400 (VALIDATION_ERROR)` | Sí | Suite 1 |
| `POST /api/games` | Pública | `201` | Sí | Suite 2 |
| `GET /api/games/{roomCode}` | Pública | `200`, `404 (GAME_NOT_FOUND)` | Sí | Suites 2 & 3 |
| `POST /api/games/{roomCode}/players` | Pública | `201`, `400`, `404`, `409` | Sí | Suites 2 & 5 |
| `DELETE /api/games/{roomCode}/players/{playerId}` | `X-Host-Token` | `204`, `401/403`, `404` | Sí | Suite 2 |
| `POST /api/games/{roomCode}/start` | `X-Host-Token` | `200`, `401/403`, `409 (MIN_PLAYERS_REQUIRED)` | Sí | Suites 2 & 3 |
| `POST /api/games/{roomCode}/next-turn` | `X-Host-Token` | `200`, `401/403`, `409` | Sí | Suites 3 & 4 |
| `POST /api/games/{roomCode}/skip-turn` | `X-Host-Token` | `200`, `401/403`, `409` | Sí | Suites 3 & 4 |
| `POST /api/games/{roomCode}/tiebreaker` | `X-Host-Token` | `200`, `400/409` (no empatado), `401/403` | Sí | Suite 4 |
| `POST /api/games/{roomCode}/rematch` | `X-Host-Token` | `200`, `401/403`, `409` | Sí | Suite 4 |

### 4.2 Eventos WebSocket (`/ws?roomCode={code}&role={HOST|PLAYER}&token={token}`)

| Dirección | Evento | Verificación |
| --- | --- | --- |
| C → S | `START_DRAWING` | Permitido para dibujante activo (y Host); rechazado para otros jugadores (`ERROR`). |
| C → S | `MARK_GUESSED` | Solo dibujante activo en `DRAWING` con `now < endsAt`; rechazado para no-dibujantes y tras timeout (`TURN_TIME_EXPIRED`). |
| C → S | `STROKE_START`, `STROKE_POINTS`, `STROKE_END` | Solo dibujante activo en `DRAWING`; coordenadas `[0..1]`; retransmitido a Host; rechazado para no-dibujantes. |
| C → S | `CANVAS_UNDO` | Solo dibujante activo en `DRAWING`; elimina último trazo y emite `CANVAS_SYNC`. |
| C → S | `CANVAS_CLEAR` | Solo dibujante activo en `DRAWING`; limpia `CanvasStore` y emite `CANVAS_CLEAR`. |
| C → S | `PING` | Cualquier cliente → recibe `PONG`. |
| S → C | `GAME_STATE_UPDATED` | Al conectar y en cada cambio de estado; `revealedWord === null` fuera de `TURN_RESULT`. |
| S → C | `TIMER_TICK` | Cada ~1s durante `DRAWING` con `{ remainingSeconds, endsAtEpochMs }`. |
| S → C | `DRAWER_SECRET_WORD` | **Exclusivamente** al dibujante activo al iniciar `DRAWING` y al reconectar durante `DRAWING`. |
| S → C | `STROKE_START`, `STROKE_POINTS`, `STROKE_END`, `CANVAS_CLEAR`, `CANVAS_SYNC` | Sincronización de trazos en vivo, tras Undo y al reconectar. |
| S → C | `TURN_FINISHED` | `{ outcome, revealedWord, awardedTeam, scores }` al terminar turno por acierto, timeout o skip. |
| S → C | `ERROR` | `{ code, message }` enviado solo al remitente ante acciones inválidas o no autorizadas. |

---

## 5. Checklist UI/UX (`specs/04-ui-ux-design-spec.md`)

- [ ] **Paleta festiva**: Fondo `#FFF9EC`, Equipo 1 Sol (`#FF8A00` / `#FFF0D6`), Equipo 2 Ola (`#00B4D8` / `#DFF8FF`), éxito `#22C55E`, deshabilitado `#CBD5E1`, urgencia reloj últimos 10s `#EF4444`, tinta `#1E1B4B`.
- [ ] **Tipografía**: `Fredoka` (títulos/marcadores) y `Nunito` (cuerpo) con fallback redondeado offline (`ui-rounded, "SF Pro Rounded", system-ui, sans-serif`).
- [ ] **Lobby 3 columnas**: Equipo 1 | QR Único + Código de sala + "¡Iniciar Partida!" | Equipo 2.
- [ ] **Lienzo 4:3 táctil**: `touch-action: none`, `user-select: none`, suavizado de curvas cuadráticas, batching ~20ms (o ≤8 pts), 8 colores, 3 grosores, borrador, deshacer y limpiar.
- [ ] **Regla visual del botón "¡Adivinaron!"**: Verde activo mientras `remainingSeconds > 0`; deshabilitado (`disabled`, `pointer-events-none`) al llegar a `0`.
- [ ] **Sonidos Web Audio API**: Sintetizados sin MP3 externos, solo en Pantalla Principal y respetando `soundEnabled`.
- [ ] **Sin fugas visuales**: Palabra secreta jamás renderizada en Pantalla Principal ni celulares de espectadores durante `DRAWING`.

---

## 6. Escenarios de Borde, Seguridad y Concurrencia

| Escenario | Comportamiento Esperado | Cómo se Verifica |
| --- | --- | --- |
| **Nombre duplicado** (`"Ana"` vs `" ana "`) | Rechazado con `400` o `409`; no se duplica en equipo. | E2E Suite 2 + Backend test |
| **Acciones de Host sin token o token inválido** | Rechazado con `401`/`403` en `DELETE`, `start`, `next-turn`, `skip-turn`, `tiebreaker`, `rematch`. | E2E Suite 2 + Backend test |
| **No-dibujante intenta dibujar o marcar acierto** | Rechazado (`ERROR`), ningún trazo retransmitido al Host, puntaje intacto. | E2E Suite 3 + Backend test |
| **Carrera reloj vs `MARK_GUESSED`** | Lock por sala (`ReentrantLock` / `synchronized`) garantiza transición única (`GUESSED` o `TIMEOUT`, nunca ambos). | Backend `GameTimerConcurrencyTest` + E2E Suite 3 (late guess) |
| **Fuga de palabra secreta** | `GET /api/games/{roomCode}` y `GAME_STATE_UPDATED` devuelven `revealedWord: null` en `TURN_READY`/`DRAWING`; `DRAWER_SECRET_WORD` solo llega al socket del dibujante. | E2E Suite 3 (auditoría de todos los mensajes recibidos por Host y 4 no-dibujantes) |
| **Reconexión mid-turn (Host y Dibujante)** | Al reconectar WS: Host recibe `GAME_STATE_UPDATED` + `CANVAS_SYNC` (sin palabra); Dibujante recibe `GAME_STATE_UPDATED` + `CANVAS_SYNC` + `DRAWER_SECRET_WORD`. | E2E Suite 3 |
| **Jugador tardío en partida en curso** | Puede unirse por `POST /players` durante `TURN_READY`/`DRAWING`; se añade al final de la cola del equipo sin interrumpir el turno actual. | E2E Suite 5 |
| **Saltar turno (`skip-turn`)** | Desde `TURN_READY` o `DRAWING` → `TURN_RESULT` con `outcome: "SKIPPED"`, `+0` pts, reloj cancelado. | E2E Suites 3 & 4 |
| **Desempate sin empate** | `POST /tiebreaker` cuando `TEAM_1 != TEAM_2` → rechazado (`400`/`409`). | E2E Suite 4 |
| **Restauración limpia de BD** | El script E2E restaura `app_settings` originales en `finally` para no contaminar la configuración local. | E2E `finally` hook |

---

## 7. Guía de Ejecución

```bash
# 1. Auditoría estática de contratos (sin levantar servidores)
node qa/contract-audit.mjs

# 2. Pruebas unitarias e integración Backend
cd backend && ./mvnw test

# 3. Pruebas unitarias y build Frontend
cd frontend && npm run test && npm run build

# 4. Verificación E2E Full-Stack en vivo (requiere backend corriendo en :8080)
node qa/verify-fullstack.mjs

# Opcional: configurar URLs o incluir smoke test del proxy Vite
BASE_URL=http://localhost:8080 FRONTEND_URL=http://localhost:5173 node qa/verify-fullstack.mjs
```

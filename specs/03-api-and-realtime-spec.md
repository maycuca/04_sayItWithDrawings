# Especificación de API REST y Protocolo WebSocket — Dilo con Dibujos

## 1. Convenciones Generales
- Context-path del backend: **`/sayItWithDrawings`** en el puerto **`8083`**.
- Formato: `application/json`, UTF-8, `camelCase`.
- Errores REST estandarizados:
  ```json
  {
    "code": "TURN_TIME_EXPIRED",
    "message": "El tiempo del turno ya se agotó."
  }
  ```
- Autenticación ligera de sesión:
  - **Host**: recibe `hostToken` al crear la partida (`POST /api/games`).
  - **Jugador**: recibe `playerToken` al unirse (`POST /api/games/{roomCode}/players`).

---

## 2. Endpoints REST (`/api`)

### 2.1 Sistema y Red
- **`GET /api/system/network`**
  - Retorna la IP LAN sugerida y la URL base para generar el QR.
  - Respuesta `200 OK`:
    ```json
    {
      "detectedIp": "192.168.1.42",
      "suggestedJoinBaseUrl": "http://192.168.1.42:5173"
    }
    ```

### 2.2 Configuración (`Settings`)
- **`GET /api/settings`**
  - Respuesta `200 OK`:
    ```json
    {
      "turnDurationSeconds": 60,
      "maxRounds": 5,
      "team1Name": "Equipo Sol",
      "team2Name": "Equipo Ola",
      "soundEnabled": true,
      "customBaseUrl": null
    }
    ```
- **`PUT /api/settings`**
  - Validaciones:
    - `turnDurationSeconds`: entero `[15..180]`.
    - `maxRounds`: entero `[1..20]`.
    - `team1Name`, `team2Name`: string no vacío, `2..24` chars.
  - Respuesta `200 OK` con el objeto actualizado (o `400 Bad Request` con código `VALIDATION_ERROR`).

### 2.3 Partidas y Lobby
- **`POST /api/games`**
  - Crea una partida en estado `LOBBY` tomando la configuración actual de `app_settings`.
  - Respuesta `201 Created`:
    ```json
    {
      "gameId": "uuid",
      "roomCode": "K7PM",
      "hostToken": "secret-host-token",
      "state": { "...GameSnapshot..." }
    }
    ```

- **`GET /api/games/{roomCode}`**
  - Devuelve el estado público (`GameSnapshot`, **nunca incluye la palabra secreta** mientras el turno esté en `DRAWING`).
  - Respuesta `200 OK` o `404 Not Found` (`GAME_NOT_FOUND`).

- **`POST /api/games/{roomCode}/players`**
  - Permite a un celular unirse a la sala eligiendo nombre y equipo.
  - Body:
    ```json
    {
      "name": "Ana",
      "team": "TEAM_1"
    }
    ```
  - Validaciones: `name` `2..20` chars, no duplicado (case-insensitive) en la misma partida, `team` en `["TEAM_1", "TEAM_2"]`.
  - Respuesta `201 Created`:
    ```json
    {
      "playerId": "uuid",
      "playerToken": "secret-player-token",
      "name": "Ana",
      "team": "TEAM_1",
      "roomCode": "K7PM"
    }
    ```
  - Efecto secundario: broadcast WebSocket `GAME_STATE_UPDATED` a todos los clientes de la sala.

- **`POST /api/games/{roomCode}/players/{playerId}/reconnect`**
  - Permite a un jugador ya registrado retomar su sesión activa (por ejemplo si cerró la pestaña por error o escaneó el QR en otro navegador).
  - Respuesta `200 OK` con `JoinPlayerResponse` (`playerId`, `playerToken`, `name`, `team`, `roomCode`) o `404 Not Found` (`PLAYER_NOT_FOUND`).

- **`DELETE /api/games/{roomCode}/players/{playerId}`** (requiere header `X-Host-Token`)
  - Expulsa a un jugador en estado `LOBBY`.
  - Respuesta `204 No Content` + broadcast `GAME_STATE_UPDATED`.

- **`POST /api/games/{roomCode}/start`** (requiere header `X-Host-Token`)
  - Inicia la partida (`LOBBY` → `TURN_READY`).
  - Validación: mínimo 1 jugador en `TEAM_1` y 1 jugador en `TEAM_2`; si no, `409 Conflict` (`MIN_PLAYERS_REQUIRED`).
  - Respuesta `200 OK` con `GameSnapshot`.

- **`POST /api/games/{roomCode}/next-turn`** (requiere header `X-Host-Token`)
  - Avanza desde `TURN_RESULT` al siguiente `TURN_READY` o a `GAME_OVER`.

- **`POST /api/games/{roomCode}/skip-turn`** (requiere header `X-Host-Token`)
  - Permite al host saltar un turno atascado (`TURN_READY` o `DRAWING` → `TURN_RESULT` con `outcome: SKIPPED`, `+0` pts).

- **`POST /api/games/{roomCode}/tiebreaker`** (requiere header `X-Host-Token`)
  - En `GAME_OVER` empatado, incrementa `maxRounds` en `+1` y arranca `TURN_READY`.

- **`POST /api/games/{roomCode}/rematch`** (requiere header `X-Host-Token`)
  - En `GAME_OVER`, reinicia marcador a `0-0`, `currentRound = 1`, mantiene jugadores y vuelve a `TURN_READY`.

---

## 3. Estructura `GameSnapshot` (Estado Público Compartido)

```json
{
  "roomCode": "K7PM",
  "status": "DRAWING",
  "settings": {
    "turnDurationSeconds": 60,
    "maxRounds": 5,
    "team1Name": "Equipo Sol",
    "team2Name": "Equipo Ola",
    "soundEnabled": true
  },
  "currentRound": 1,
  "scores": {
    "TEAM_1": 1,
    "TEAM_2": 0
  },
  "teams": {
    "TEAM_1": [
      { "id": "p1", "name": "Ana", "team": "TEAM_1", "connected": true, "joinOrder": 1 }
    ],
    "TEAM_2": [
      { "id": "p2", "name": "Sofía", "team": "TEAM_2", "connected": true, "joinOrder": 1 }
    ]
  },
  "activeTurn": {
    "turnId": "t1",
    "roundNumber": 1,
    "turnNumber": 1,
    "team": "TEAM_1",
    "drawerId": "p1",
    "drawerName": "Ana",
    "phase": "DRAWING",
    "durationSeconds": 60,
    "remainingSeconds": 42,
    "endsAtEpochMs": 1797797000000,
    "outcome": null,
    "revealedWord": null
  },
  "nextDrawer": {
    "team": "TEAM_2",
    "playerId": "p2",
    "playerName": "Sofía"
  }
}
```
> **Seguridad del juego**: `revealedWord` es siempre `null` durante `TURN_READY` y `DRAWING`, y solo contiene la palabra cuando `phase == TURN_RESULT`.

---

## 4. Protocolo WebSocket (`/sayItWithDrawings/ws`)

### Conexión
- URL: `ws://<host>/sayItWithDrawings/ws?roomCode={roomCode}&role=HOST&token={hostToken}`
- O para jugador: `ws://<host>/sayItWithDrawings/ws?roomCode={roomCode}&role=PLAYER&token={playerToken}`
- Al conectarse con éxito, el servidor envía inmediatamente:
  1. `GAME_STATE_UPDATED` (con el `GameSnapshot` actual).
  2. `CANVAS_SYNC` (con todos los trazos acumulados del turno actual, si está en `DRAWING` o `TURN_RESULT`).
  3. `DRAWER_SECRET_WORD` (solo si el cliente conectado es el dibujante activo y el turno está en `DRAWING`).

### Formato de Mensaje (Envelope)
```json
{
  "type": "NOMBRE_DEL_EVENTO",
  "payload": {}
}
```

### 4.1 Eventos Cliente → Servidor

| `type` | Quién puede enviarlo | `payload` | Efecto en Servidor |
| --- | --- | --- | --- |
| `START_DRAWING` | Dibujante activo (o Host) | `{}` | Si `TURN_READY`: elige palabra, fija `endsAtEpochMs`, pasa a `DRAWING`, envía `DRAWER_SECRET_WORD` solo al dibujante y broadcast `GAME_STATE_UPDATED`. |
| `MARK_GUESSED` | **Solo Dibujante activo** | `{}` | Valida `status == DRAWING` y `now < endsAt`. Si es válido: cancela reloj, suma `+1` al equipo activo, guarda turno en SQLite, pasa a `TURN_RESULT` con `outcome: "GUESSED"` y `revealedWord`. Si expiró: responde `ERROR` (`TURN_TIME_EXPIRED`). |
| `STROKE_START` | Solo Dibujante en `DRAWING` | `{ "strokeId": "s1", "color": "#FF4D6D", "size": 0.008, "isEraser": false, "point": { "x": 0.42, "y": 0.31 } }` | Agrega inicio de trazo al `CanvasStore` y retransmite a toda la sala (especialmente Host). |
| `STROKE_POINTS` | Solo Dibujante en `DRAWING` | `{ "strokeId": "s1", "points": [{ "x": 0.43, "y": 0.32 }, ...] }` | Agrega batch de puntos normalizados `[0..1]` y retransmite. |
| `STROKE_END` | Solo Dibujante en `DRAWING` | `{ "strokeId": "s1" }` | Marca trazo finalizado y retransmite. |
| `CANVAS_UNDO` | Solo Dibujante en `DRAWING` | `{}` | Elimina el último trazo en `CanvasStore` y broadcast `CANVAS_SYNC`. |
| `CANVAS_CLEAR` | Solo Dibujante en `DRAWING` | `{}` | Vacía `CanvasStore` y broadcast `CANVAS_CLEAR`. |
| `PING` | Cualquier cliente | `{}` | Responde `PONG` (keep-alive para celulares). |

### 4.2 Eventos Servidor → Cliente

| `type` | Destinatarios | `payload` |
| --- | --- | --- |
| `GAME_STATE_UPDATED` | Toda la sala | `GameSnapshot` |
| `TIMER_TICK` | Toda la sala (cada 1s en `DRAWING`) | `{ "remainingSeconds": 41, "endsAtEpochMs": 1797797000000 }` |
| `DRAWER_SECRET_WORD` | **Exclusivamente el Dibujante activo** | `{ "turnId": "t1", "word": "Pingüino", "category": "Animales" }` |
| `STROKE_START` | Host (y espectadores) | Mismo payload del trazo |
| `STROKE_POINTS` | Host (y espectadores) | Mismo payload de puntos |
| `STROKE_END` | Host (y espectadores) | `{ "strokeId": "s1" }` |
| `CANVAS_CLEAR` | Toda la sala | `{}` |
| `CANVAS_SYNC` | Cliente recién conectado / tras Undo | `{ "strokes": [ ... ] }` |
| `TURN_FINISHED` | Toda la sala | `{ "outcome": "GUESSED" \| "TIMEOUT" \| "SKIPPED", "revealedWord": "Pingüino", "awardedTeam": "TEAM_1" \| null, "scores": { "TEAM_1": 1, "TEAM_2": 0 } }` |
| `ERROR` | Remitente | `{ "code": "...", "message": "..." }` |

---

## 5. Coordenadas del Lienzo (Normalización)
- Relación de aspecto fija del lienzo: **`4:3`** (ej. resolución lógica `1200 × 900`).
- Todos los puntos `(x, y)` se transmiten normalizados en el rango `[0.0, 1.0]`.
- El grosor `size` se transmite como fracción del ancho del lienzo (ej. fino `0.005`, medio `0.011`, grueso `0.022`, borrador `0.035`).
- En el móvil se hace batching de `STROKE_POINTS` cada `20ms` (o máximo 8 puntos por mensaje) para lograr dibujo fluido a ~50fps sin saturar la red Wi-Fi.

# Arquitectura y Modelo de Datos — Dilo con Dibujos

## 1. Arquitectura de Alto Nivel

La aplicación opera en red local (LAN / Wi-Fi) con una arquitectura cliente-servidor ligera:

```mermaid
flowchart LR
    subgraph LAN["Red Local (Wi-Fi)"]
        Host["Pantalla Principal (TV / Laptop)\nReact 19 + Vite"]
        P1["Celular Jugador 1\nReact 19 Mobile View"]
        P2["Celular Jugador N\nReact 19 Mobile View"]
    end

    subgraph Server["Backend Java 27 + Spring Boot 4"]
        REST["REST Controllers\n/api/*"]
        WS["WebSocket Handler\n/ws"]
        Engine["GameEngineService\n(Máquina de Estados + Reloj)"]
        CanvasStore["In-Memory Turn Canvas\n(Trazos del turno activo)"]
        Repo["Spring JDBC Repositories"]
    end

    DB[("SQLite\ndata/dilo-con-dibujos.db")]

    Host <-->|"REST + WebSocket"| REST
    Host <-->|"Eventos en vivo"| WS
    P1 <-->|"REST + WebSocket"| WS
    P2 <-->|"REST + WebSocket"| WS
    REST --> Engine
    WS --> Engine
    WS --> CanvasStore
    Engine --> Repo
    Repo --> DB
```

### Principios Arquitectónicos Clave
- **Estado de Partida Autoritativo en Backend**: `GameEngineService` mantiene el estado activo de la partida en memoria (con sincronización por sala `ReentrantLock` / `synchronized` por `roomCode`) y persiste cambios relevantes (settings, partidas, jugadores, resultados de turnos) en SQLite.
- **Temporizador Autoritativo en el Servidor**: Se usa un `ScheduledExecutorService` (o `TaskScheduler` de Spring) que programa el fin exacto de cada turno (`turnEndsAt = Instant.now().plusSeconds(duration)`) y emite ticks cada `1s` (o sincroniza `endsAtEpochMs` + ticks cada 1s para cero deriva visual).
- **Canvas en Memoria por Turno**: Los trazos de dibujo (`Stroke`) se retransmiten en baja latencia por WebSocket y se guardan en una lista en memoria durante el turno activo (limpiada al iniciar el siguiente turno). Esto evita saturar SQLite con miles de puntos por segundo y permite restaurar el dibujo si la pantalla principal se refresca.
- **Detección Automática de IP LAN**: Un servicio backend (`NetworkInfoService`) inspecciona las interfaces de red IPv4 no-loopback (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) para construir automáticamente la URL del código QR accesible desde cualquier celular en el mismo Wi-Fi.
- **Despliegue / Ejecución Local**:
  - Backend en puerto **`8083`** con context-path **`/sayItWithDrawings`** (`http://localhost:8083/sayItWithDrawings/api/*` y `ws://localhost:8083/sayItWithDrawings/ws`).
  - En desarrollo: Vite corre con `--host 0.0.0.0` (puerto `5173`) haciendo proxy de `/sayItWithDrawings/api` y `/sayItWithDrawings/ws` al backend en `localhost:8083`, por lo que los celulares solo necesitan conectarse al puerto `5173`.

---

## 2. Máquina de Estados de la Partida

```mermaid
stateDiagram-v2
    [*] --> LOBBY: Host crea partida (Start)
    LOBBY --> TURN_READY: Host inicia partida (min 1 jugador/equipo)
    TURN_READY --> DRAWING: Dibujante pulsa "¡Listo!" (arranca reloj)
    DRAWING --> TURN_RESULT: Dibujante pulsa "¡Adivinaron!" (reloj > 0) [+1 pt]
    DRAWING --> TURN_RESULT: Reloj llega a 0 [0 pts]
    DRAWING --> TURN_RESULT: Host salta turno [0 pts]
    TURN_READY --> TURN_RESULT: Host salta turno [0 pts]
    TURN_RESULT --> TURN_READY: Quedan turnos en la partida
    TURN_RESULT --> GAME_OVER: Último turno de maxRounds completado
    GAME_OVER --> TURN_READY: Desempate (+1 ronda) o Jugar de nuevo
    GAME_OVER --> [*]: Volver a Inicio
```

### Invariantes de Estado
1. Solo se acepta `START_DRAWING` cuando `state == TURN_READY` y el actor es el dibujante asignado (o el host como respaldo).
2. Solo se acepta `MARK_GUESSED` cuando `state == DRAWING`, `Instant.now().isBefore(turnEndsAt)` y el actor es el dibujante asignado.
3. Solo se aceptan eventos de dibujo (`STROKE_*`, `CANVAS_*`) cuando `state == DRAWING` y el actor es el dibujante asignado.
4. Al transicionar de `DRAWING` a `TURN_RESULT`, se cancela el timer programado de forma atómica dentro del lock de la sala, evitando condiciones de carrera entre un clic justo en el último milisegundo y la expiración del reloj.

---

## 3. Algoritmo de Rotación de Turnos

Cada partida almacena:
- `currentRound`: entero `1..maxRounds` (empieza en `1`).
- `currentTeam`: `TEAM_1` o `TEAM_2` (empieza en `TEAM_1`).
- `team1Players`: lista ordenada de jugadores de `TEAM_1`.
- `team2Players`: lista ordenada de jugadores de `TEAM_2`.
- `team1Cursor`: índice del siguiente jugador de `TEAM_1` (empieza en `0`).
- `team2Cursor`: índice del siguiente jugador de `TEAM_2` (empieza en `0`).

Al preparar un turno (`prepareNextTurn`):
1. Seleccionar jugador del `currentTeam`:
   - Si `currentTeam == TEAM_1`: `drawer = team1Players.get(team1Cursor % team1Players.size())`, luego `team1Cursor++`.
   - Si `currentTeam == TEAM_2`: `drawer = team2Players.get(team2Cursor % team2Players.size())`, luego `team2Cursor++`.
2. Al concluir el turno (`advanceAfterTurnResult`):
   - Si `currentTeam == TEAM_1`: cambiar `currentTeam = TEAM_2` (misma `currentRound`).
   - Si `currentTeam == TEAM_2`:
     - Si `currentRound < maxRounds`: `currentRound++`, `currentTeam = TEAM_1`.
     - Si `currentRound >= maxRounds`: transicionar a `GAME_OVER`.

---

## 4. Esquema de Base de Datos SQLite

Archivo: `backend/data/dilo-con-dibujos.db` (en modo WAL para concurrencia segura: `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`).

```sql
-- Configuración global persistida desde Pantalla de Inicio
CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    turn_duration_seconds INTEGER NOT NULL DEFAULT 60,
    max_rounds INTEGER NOT NULL DEFAULT 5,
    team1_name TEXT NOT NULL DEFAULT 'Equipo Sol',
    team2_name TEXT NOT NULL DEFAULT 'Equipo Ola',
    sound_enabled INTEGER NOT NULL DEFAULT 1,
    custom_base_url TEXT,
    updated_at TEXT NOT NULL
);

-- Banco de palabras en español
CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'NORMAL' -- EASY, NORMAL, HARD
);

-- Registro de partidas
CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,                      -- UUID
    room_code TEXT NOT NULL UNIQUE,           -- 4 caracteres (ej. K7PM)
    status TEXT NOT NULL,                     -- LOBBY, TURN_READY, DRAWING, TURN_RESULT, GAME_OVER
    turn_duration_seconds INTEGER NOT NULL,
    max_rounds INTEGER NOT NULL,
    current_round INTEGER NOT NULL DEFAULT 1,
    team1_name TEXT NOT NULL,
    team2_name TEXT NOT NULL,
    team1_score INTEGER NOT NULL DEFAULT 0,
    team2_score INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    finished_at TEXT
);

-- Jugadores por partida
CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,                      -- UUID
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,               -- Token secreto para reconexión y auth de acciones
    name TEXT NOT NULL,
    team TEXT NOT NULL CHECK (team IN ('TEAM_1', 'TEAM_2')),
    join_order INTEGER NOT NULL,
    connected INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- Historial de turnos jugados
CREATE TABLE IF NOT EXISTS turns (
    id TEXT PRIMARY KEY,                      -- UUID
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    round_number INTEGER NOT NULL,
    turn_number INTEGER NOT NULL,
    team TEXT NOT NULL CHECK (team IN ('TEAM_1', 'TEAM_2')),
    drawer_player_id TEXT NOT NULL REFERENCES players(id),
    word_id INTEGER NOT NULL REFERENCES words(id),
    outcome TEXT NOT NULL,                    -- GUESSED, TIMEOUT, SKIPPED
    remaining_seconds INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    ended_at TEXT NOT NULL
);
```

### Seed Inicial de Palabras (`words`)
Se precargan **200 palabras en español** equilibradas en 8 categorías (25 por categoría):
- **Animales** (ej. pingüino, pulpo, jirafa, camaleón, murciélago...)
- **Comida y Bebida** (ej. taco, pizza, hamburguesa, aguacate, helado...)
- **Objetos** (ej. paraguas, guitarra, telescopio, despertador, patineta...)
- **Acciones** (ej. surfear, cocinar, pescar, malabarear, patinar...)
- **Lugares** (ej. volcán, castillo, playa, circo, pirámide...)
- **Fantasía y Diversión** (ej. astronauta, pirata, dragón, sirena, robot...)
- **Cine** (ej. Titanic, Harry Potter, Star Wars, El Rey León, Toy Story, Shrek...)
- **Fútbol** (ej. Balón de fútbol, Portería, Tarjeta roja, Copa del Mundo, Chilena, VAR...)

---

## 5. Organización de Paquetes

### Backend (`backend/src/main/java/com/dilocondibujos/`)
```text
com.dilocondibujos
├── DiloConDibujosApplication.java
├── config/          # WebSocketConfig, CorsConfig, DatabaseConfig
├── domain/          # Records y enums puros (GameState, Team, TurnState, Stroke, Settings)
├── repository/      # SettingsRepository, WordRepository, GameRepository, PlayerRepository, TurnRepository
├── service/         # GameEngineService, SettingsService, WordService, NetworkInfoService
└── web/
    ├── rest/        # SettingsController, GameController, SystemController, ErrorHandler
    └── ws/          # GameWebSocketHandler, SessionRegistry, WsEnvelope, payloads
```

### Frontend (`frontend/src/`)
```text
src/
├── api/             # Cliente REST tipado + Hook useGameWebSocket
├── types/           # Tipos TypeScript reflejando exactamente 03-api-and-realtime-spec.md
├── components/      # CanvasViewer, CanvasDrawer, Scoreboard, TimerBadge, QrCard, ConfettiBurst
├── pages/
│   ├── host/        # HomePage, SettingsModal, LobbyPage, HostGamePage, GameOverPage
│   └── mobile/      # JoinPage, PlayerGamePage (Lobby espera, Pre-turno, Dibujante, Espectador)
├── utils/           # soundEffects.ts (Web Audio API), canvasRenderer.ts, storage.ts
└── styles/          # Tokens festivos, tipografía y animaciones
```

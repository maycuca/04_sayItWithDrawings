# Plan de Implementación — Dilo con Dibujos (SDD)

Cada fase sigue el ciclo **Spec → Implementación → Verificación (tests + criterios de aceptación)** antes de pasar a la siguiente.

---

## Fase 0: Preparación del Entorno y Scaffolding
**Objetivo**: Dejar listos ambos proyectos (`backend/` y `frontend/`) compilando y corriendo con el stack especificado.

- **Prerrequisito local**: Instalar **JDK 27** en el equipo (ej. Adoptium Temurin 27 / OpenJDK 27 / SDKMAN) y verificar `java -version`.
- Crear proyecto backend en `backend/` con **Spring Boot 4.x**, Java 27, Maven Wrapper (`./mvnw`), dependencias:
  - `spring-boot-starter-web`
  - `spring-boot-starter-websocket`
  - `spring-boot-starter-jdbc`
  - `spring-boot-starter-validation`
  - `org.xerial:sqlite-jdbc`
  - `spring-boot-starter-test`
- Crear proyecto frontend en `frontend/` con `Vite` (última versión) + `React 19` + `TypeScript` + Tailwind CSS v4 + `qrcode.react` + `canvas-confetti` + Vitest.
- Configurar proxy de desarrollo en `vite.config.ts` (`/api` y `/ws` → `http://localhost:8080`) y `server.host = true` para acceso desde celulares en Wi-Fi.
- **Verificación**: `./mvnw test` pasa en verde y `npm run build` / `npm run test` pasan en verde.

---

## Fase 1: Backend — Base de Datos SQLite, Dominio y Settings
**Objetivo**: Implementar persistencia en SQLite, banco de palabras y configuración persistente (`CA-01`).

- Crear migración/inicialización de esquema SQLite (`schema.sql` + `words-seed.sql` con ≥120 palabras en español).
- Implementar modelos de dominio en Java 27 (`record`, `enum`, `sealed interface`).
- Implementar repositorios Spring JDBC (`SettingsRepository`, `WordRepository`, `GameRepository`, `PlayerRepository`, `TurnRepository`).
- Implementar `SettingsService`, `SettingsController` (`GET/PUT /api/settings`) y `NetworkInfoService` (`GET /api/system/network`).
- **Verificación**: Tests de integración con SQLite temporal validando `CA-01` (lectura, actualización, validación de rangos y seed de palabras).

---

## Fase 2: Backend — Motor de Juego, Rotación, Reloj Autoritativo y WebSockets
**Objetivo**: Implementar toda la lógica de partidas en tiempo real (`CA-02`, `CA-03`, `CA-04`, `CA-05`, `CA-06`, `CA-07`).

- Implementar `GameEngineService`:
  - Creación de sala (`LOBBY`), ingreso/expulsión de jugadores, validación de nombres únicos.
  - Algoritmo de rotación cíclica alternando `TEAM_1` y `TEAM_2` por ronda.
  - Reloj autoritativo en servidor con ticks cada 1s y transición automática a `TURN_RESULT` (`TIMEOUT`) al expirar.
  - Validación estricta de `MARK_GUESSED` (solo dibujante activo, estado `DRAWING`, `now < turnEndsAt`).
  - Manejo de fin de partida (`GAME_OVER`), desempate (`tiebreaker`) y revancha (`rematch`).
- Implementar `CanvasStore` en memoria por sala (`STROKE_START`, `STROKE_POINTS`, `STROKE_END`, `CANVAS_UNDO`, `CANVAS_CLEAR`, `CANVAS_SYNC`).
- Implementar `GameController` (REST) y `GameWebSocketHandler` + `SessionRegistry` (WebSocket).
- Garantizar que `DRAWER_SECRET_WORD` solo se envía al socket del dibujante activo y nunca en `GameSnapshot` durante `DRAWING`.
- **Verificación**: Suite de tests unitarios e integración (incluyendo pruebas de concurrencia del reloj/botón de acierto y rotación exacta de jugadores en múltiples rondas).

---

## Fase 3: Frontend — Sistema Visual Festivo, Pantalla de Inicio, Settings y Lobby QR
**Objetivo**: Construir la identidad visual amigable y todo el flujo previo a la partida en Pantalla Principal.

- Configurar tokens de diseño festivo, tipografía (`Fredoka` + `Nunito`), colores de equipos y animaciones CSS.
- Implementar tipos TypeScript y cliente REST + hook `useGameWebSocket` con reconexión automática.
- Implementar vistas del Host:
  - `HomePage` (logo festivo, botón Start, resumen de settings, acceso a configuración).
  - `SettingsModal` (tiempo por turno, máximo de rondas, nombres de equipos, sonidos, URL de red).
  - `LobbyPage` (código QR único, código de sala, columnas en vivo de Equipo 1 y Equipo 2, botón Iniciar Partida, expulsar jugador).
- **Verificación**: Tests de componentes + prueba manual abriendo Host y viendo actualización en vivo al registrar jugadores.

---

## Fase 4: Frontend — Pantalla Principal de Juego, Canvas Receptor y Podio Final
**Objetivo**: Completar la experiencia de TV/monitor durante la partida.

- Implementar `Scoreboard` (equipos, puntajes, ronda actual `X / N`, indicador de turno activo) y `TimerBadge` (urgencia últimos 10s).
- Implementar `CanvasViewer` (`4:3` responsivo, renderizado suave de trazos normalizados, soporte para `STROKE_*`, `CANVAS_SYNC`, `CANVAS_CLEAR`).
- Implementar estados `TURN_READY`, `DRAWING`, `TURN_RESULT` (confeti + palabra revelada + botón "Siguiente Turno") y `GAME_OVER` (podio, empate/desempate, jugar de nuevo).
- Integrar `soundEffects.ts` (Web Audio API) respetando `soundEnabled`.
- **Verificación**: Tests de renderizado del scoreboard/canvas y simulación de flujo completo de rondas.

---

## Fase 5: Frontend — Experiencia Móvil (Registro, Espera y Lienzo del Dibujante)
**Objetivo**: Construir la vista móvil optimizada para celulares táctiles (`CA-02` a `CA-06`).

- Implementar `JoinPage` (`/join/:roomCode`): ingreso de nombre, selección visual de Equipo 1 o Equipo 2, persistencia de `playerToken` en `localStorage` para reconexión.
- Implementar `PlayerGamePage`:
  - Vista de espera en Lobby y durante turnos de otros jugadores (diferenciando compañero de equipo vs rival).
  - Vista pre-turno (`TURN_READY`) del dibujante con botón **"¡Ver palabra y empezar!"**.
  - Vista de dibujo (`DRAWING`) con `CanvasDrawer` táctil (`touch-action: none`, batching cada 20ms, 8 colores, 3 grosores, borrador, Undo, Clear), palabra secreta visible, reloj sincronizado y botón **"¡Adivinaron! (+1)"** habilitado estrictamente mientras `remainingSeconds > 0`.
- **Verificación**: Pruebas de interacción móvil y verificación estricta del bloqueo del botón al llegar el reloj a `0`.

---

## Fase 6: Integración End-to-End, Empaquetado y Guía de Uso Local
**Objetivo**: Asegurar que todo funcione de punta a punta en red Wi-Fi real con varios celulares.

- Pruebas E2E cubriendo los 7 criterios de aceptación (`CA-01` a `CA-07`).
- Script de arranque sencillo (dev y build integrado donde Spring Boot puede servir el frontend compilado en un solo puerto si se desea).
- `README.md` claro en español explicando cómo arrancar el juego y conectar celulares desde la misma red Wi-Fi.

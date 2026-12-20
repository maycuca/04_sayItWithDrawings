# Especificación Funcional de Producto — Dilo con Dibujos

## 1. Actores y Dispositivos

| Actor | Dispositivo | Responsabilidad |
| --- | --- | --- |
| **Pantalla Principal (Host)** | TV / Proyector / Laptop | Muestra pantalla de inicio, Settings, Lobby con QR, Canvas en vivo, Scoreboard, temporizador y podio final. Controla inicio de partida y avance entre turnos/partidas. |
| **Jugador — Dibujante (en turno)** | Teléfono celular | Ve la palabra secreta, presiona "¡Listo!" para arrancar su reloj, dibuja en el lienzo táctil y presiona **"¡Adivinaron!"** si su equipo acierta mientras queda tiempo. |
| **Jugador — En espera / Adivinando** | Teléfono celular | Adivina en voz alta en la sala (si es su equipo) y ve en su teléfono a quién le toca, qué equipo juega y el marcador actual. |

---

## 2. Flujo Completo de Pantallas

### 2.1 Pantalla de Inicio (Pantalla Principal)
- Muestra el logotipo y título festivo **"Dilo con Dibujos"**.
- Botón principal prominente: **"¡Empezar!" (Start)**.
- Botón/sección visible de **"Configuración" (Settings)** accesible desde la misma pantalla de inicio (modal o panel desplegable limpio).
- Resumen rápido de la configuración activa (ej. `60 seg por turno · 5 rondas`).

### 2.2 Sección de Settings (Pantalla Principal)
Permite configurar y guardar en SQLite:
1. **Tiempo por pregunta/turno (`turnDurationSeconds`)**:
   - Valor por defecto: `60` segundos.
   - Rango permitido: `15` a `180` segundos.
   - Atajos rápidos: `30s`, `45s`, `60s`, `90s`, `120s`, además de control incremental (+/- 5s).
2. **Máximo de rondas (`maxRounds`)**:
   - Valor por defecto: `5` rondas.
   - Rango permitido: `1` a `20` rondas.
   - Aclaración visible en UI: *"1 ronda = 1 turno del Equipo 1 + 1 turno del Equipo 2"*.
3. **Nombres de los equipos**:
   - Equipo 1 por defecto: `"Equipo Sol"` (editable, 2–24 caracteres).
   - Equipo 2 por defecto: `"Equipo Ola"` (editable, 2–24 caracteres).
4. **Efectos de sonido (`soundEnabled`)**: Activado/desactivado (por defecto `true`).
5. **URL base para el QR (Avanzado)**: Auto-detectada con la IP local de la red Wi-Fi (ej. `http://192.168.1.42:5173`), editable manualmente en caso necesario.

### 2.3 Lobby de Conexión con QR (Pantalla Principal)
Al presionar **Start**:
- El sistema crea una nueva partida con un código corto único de 4 caracteres (ej. `K7PM`) y la configuración guardada.
- Se muestra **un único código QR** grande y fácil de escanear en el centro/lateral, junto con la URL corta y el código de sala.
- Dos columnas visibles en tiempo real: **Equipo 1** y **Equipo 2**, mostrando los avatares/chips con los nombres de los participantes conforme se conectan desde sus celulares.
- Controles del Host:
  - Botón **"¡Iniciar Partida!"**: habilitado únicamente cuando **cada equipo tiene al menos 1 jugador conectado** (recomendación visual: ideal 2+ por equipo para que alguien dibuje y alguien adivine, pero permitido desde 1 por equipo para facilitar pruebas o modos rápidos).
  - Opción para expulsar a un jugador del lobby (por si alguien entró con nombre erróneo o duplicado).
  - Botón para volver a Inicio / editar Settings antes de comenzar.

### 2.4 Registro desde el Celular (Flujo Móvil)
Al escanear el código QR:
1. El celular abre `/join/:roomCode`.
2. El jugador escribe su **nombre** (2–20 caracteres, trim automático, no duplicado exacto en la misma sala).
3. El jugador elige su equipo mediante dos tarjetas grandes y coloridas (**Equipo 1** o **Equipo 2**), viendo cuántos jugadores hay actualmente en cada uno.
4. Presiona **"¡Unirme al Juego!"**.
5. Pasa a la **Sala de Espera móvil** mostrando su nombre, su equipo y un mensaje amigable (*"¡Ya estás dentro! Espera a que comience la partida en la pantalla principal"*).

### 2.5 Pantalla Principal de Juego (TV / Monitor)
Compuesta por tres zonas claras:
1. **Barra Superior — Scoreboard y Estado**:
   - Tarjeta de **Equipo 1** (nombre + puntaje actual, resaltado si está en turno).
   - Indicador central: **Ronda `X` de `N`** + **Reloj grande** (cuenta regresiva con animación/color de urgencia en los últimos 10 segundos).
   - Tarjeta de **Equipo 2** (nombre + puntaje actual, resaltado si está en turno).
2. **Zona Central — Lienzo en Vivo (Canvas)**:
   - Muestra en tiempo real y con fluidez cada trazo que realiza el dibujante desde su celular.
   - **Nunca muestra la palabra secreta** mientras el turno está en curso.
   - Durante `TURN_READY`: muestra aviso festivo *"¡Turno de [Equipo]! Prepárate, [Nombre del Jugador] — mira tu celular"*.
   - Durante `TURN_RESULT`: muestra overlay con el resultado (**"¡PUNTO PARA [EQUIPO]!"** con confeti o **"¡SE ACABÓ EL TIEMPO!"**), revela la palabra secreta y muestra una barra de cuenta regresiva breve (~3.5s) antes de **activar automáticamente el siguiente turno** (o pasar al podio final) sin requerir botón manual en la pantalla principal.
3. **Barra Inferior — Información del Turno, QR y Controles**:
   - Quién está dibujando actualmente y quién es el siguiente jugador en la rotación.
   - **Código QR visible de reconexión / ingreso** (con opción de ampliar al hacer clic) para que cualquier jugador que salga por error pueda re-escanear y retomar su sesión activa.
   - Control del host: **"Saltar turno"** y botón claro **"Menú de inicio"** para regresar a la pantalla principal de inicio.

### 2.6 Vista Móvil Durante la Partida
- **Si es el Dibujante en estado `TURN_READY`**:
  - Pantalla vibrante: *"¡ES TU TURNO DE DIBUJAR!"*, muestra su equipo y botón grande **"¡Ver palabra y empezar!"**.
- **Si es el Dibujante en estado `DRAWING`**:
  - Cabecera compacta: **Palabra secreta** bien legible + **reloj sincronizado** en segundos.
  - **Lienzo táctil** grande (bloqueado contra scroll/zoom accidental) con herramientas amigables:
    - Paleta de 8 colores vibrantes (negro, rojo, azul, verde, amarillo, naranja, morado, café).
    - 3 grosores de pincel (fino, medio, grueso).
    - Borrador, Deshacer último trazo (`Undo`) y Limpiar lienzo (`Clear`).
  - **Botón principal de acción: "¡Adivinaron! (+1)"**:
    - **SOLO está habilitado mientras el reloj tenga tiempo restante (`remainingSeconds > 0`)**.
    - Al llegar el reloj a `0`, el botón se desactiva instantáneamente (visualmente bloqueado/inactivo) y la UI pasa a la pantalla de resultado del turno.
- **Si NO es el Dibujante (otros jugadores)**:
  - Muestra qué equipo juega y quién está dibujando.
  - Si es del **mismo equipo** que el dibujante: mensaje animado *"¡Tu equipo está dibujando! ¡Grita tus respuestas mirando la pantalla principal!"*.
  - Si es del **equipo contrario**: mensaje amigable *"Turno del otro equipo — disfruta el dibujo mientras llega tu turno"*.
  - Marcador resumido y posición aproximada en la rotación.

### 2.7 Pantalla de Fin de Partida (Podio)
Al concluir la última ronda (`maxRounds` turnos completados por cada equipo):
- Muestra el equipo ganador con animación festiva (confeti y trofeo) y marcador final.
- Si hay **empate**: muestra pantalla especial de **"¡EMPATE!"** con dos botones:
  - **"¡Ronda de Desempate!"** (agrega 1 ronda extra — 1 turno para cada equipo).
  - **"Volver al Inicio"**.
- Si hay ganador:
  - **"Jugar de Nuevo (mismos jugadores)"**: reinicia puntajes a `0`, mantiene los jugadores conectados y vuelve a empezar en Ronda 1.
  - **"Nueva Partida (Lobby)"**: regresa al inicio para cambiar configuración o jugadores.

---

## 3. Reglas de Negocio

### RN-01: Equipos y Puntuación
- Existen exactamente **2 equipos**: `TEAM_1` y `TEAM_2`.
- Solo el equipo del dibujante en turno adivina y puede ganar punto en ese turno.
- Cada turno acertado suma exactamente **+1 punto** al equipo en turno.
- Si se agota el tiempo o se salta el turno, suma **0 puntos**.

### RN-02: Rondas y Rotación de Turnos
- **1 Ronda = 2 turnos**: Turno 1 (`TEAM_1`) y Turno 2 (`TEAM_2`).
- Total de turnos en una partida estándar = `maxRounds * 2`.
- Cada equipo mantiene su propia cola circular de jugadores registrados (`[J1, J2, J3, ...]`) ordenada por hora de ingreso.
- En el 1er turno del equipo dibuja `J1`; en el 2do turno del equipo dibuja `J2`; al llegar al final vuelve a `J1`.
- Ejemplo con Equipo 1 = `[Ana, Luis]` y Equipo 2 = `[Sofía, Carlos, Marta]`:
  - Ronda 1: Ana (E1) → Sofía (E2)
  - Ronda 2: Luis (E1) → Carlos (E2)
  - Ronda 3: Ana (E1) → Marta (E2)
  - Ronda 4: Luis (E1) → Sofía (E2)

### RN-03: Regla Estricta del Botón "¡Adivinaron!"
- El botón **"¡Adivinaron!"** aparece **exclusivamente** en el celular del jugador que está dibujando.
- Solo está habilitado cuando el turno está en estado `DRAWING` y el tiempo restante es estrictamente mayor que cero (`remainingMs > 0`).
- El servidor valida con su propio reloj autoritativo que `now < turnEndsAt` y que el solicitante posee el `playerToken` del dibujante activo. Cualquier solicitud recibida cuando el reloj ya expiró es rechazada con error `TURN_TIME_EXPIRED`.

### RN-04: Selección de Palabras
- El banco de palabras se almacena en SQLite en español (al menos 120 palabras divertidas, visuales y aptas para toda la familia, organizadas por categoría como Animales, Objetos, Acciones, Comida, Lugares, Películas/Fantasía).
- Una palabra **no se repite** dentro de la misma partida (salvo que se agote todo el banco, en cuyo caso se reinicia el mazo sin repetir la última).
- La palabra secreta se envía **solo** al WebSocket del dibujante activo durante `DRAWING`, y se revela a todos únicamente cuando el turno pasa a `TURN_RESULT`.

### RN-05: Reconexión y Jugadores Tardíos
- Cada jugador recibe un `playerToken` persistido en `localStorage` junto con el `roomCode`. Si recarga la página o re-escanea el QR en el mismo navegador, retoma automáticamente su sesión activa (`/play/:roomCode`).
- Si un jugador salió por error o escaneó el QR en otro navegador/pestaña sin `localStorage`, la pantalla `/join/:roomCode` muestra los jugadores registrados en la sala para que pueda tocar su nombre y recuperar su sesión activa (`POST /api/games/{roomCode}/players/{playerId}/reconnect`), preservando su equipo, turno, lienzo y palabra secreta.
- En el Lobby pueden unirse libremente; una vez iniciada la partida (`IN_PROGRESS`), si alguien escanea el QR puede unirse al final de la cola de un equipo para participar en rondas siguientes (se añade al final sin romper el turno activo).

---

## 4. Criterios de Aceptación (Given / When / Then)

- **CA-01 (Configuración persistente)**:
  - *Given* el host está en la Pantalla de Inicio y abre Settings.
  - *When* cambia el tiempo por turno a `45` segundos y el máximo de rondas a `3` y guarda.
  - *Then* los valores se persisten en SQLite, se reflejan al recargar la página y toda nueva partida usa `45s` y `3` rondas.

- **CA-02 (Lobby con QR único y registro en vivo)**:
  - *Given* el host presiona "Start" y se muestra el Lobby con un solo código QR.
  - *When* "Ana" escanea el QR, escribe su nombre, elige "Equipo Sol" y confirma.
  - *Then* "Ana" aparece en menos de 1 segundo en la columna de "Equipo Sol" en la Pantalla Principal.

- **CA-03 (Rotación alternada de equipos y jugadores)**:
  - *Given* Equipo 1 tiene `[Ana, Luis]` y Equipo 2 tiene `[Sofía, Carlos]`.
  - *When* avanzan 4 turnos consecutivos.
  - *Then* los dibujantes asignados son exactamente: `Ana (R1) → Sofía (R1) → Luis (R2) → Carlos (R2)`.

- **CA-04 (Dibujo en tiempo real)**:
  - *Given* el turno de "Ana" está en estado `DRAWING`.
  - *When* "Ana" dibuja un trazo en su celular con color rojo y grosor medio.
  - *Then* el trazo aparece en tiempo real en la Pantalla Principal con la misma proporción, color y grosor, sin mostrar la palabra secreta.

- **CA-05 (Acierto dentro del tiempo)**:
  - *Given* el turno de "Ana" (Equipo Sol) está en `DRAWING` y quedan `22` segundos en el reloj.
  - *When* "Ana" presiona el botón **"¡Adivinaron!"** en su celular.
  - *Then* el reloj se detiene, "Equipo Sol" suma `+1` punto en el Scoreboard, se revela la palabra y el turno pasa a `TURN_RESULT`.

- **CA-06 (Bloqueo del botón al agotarse el tiempo)**:
  - *Given* el turno de "Ana" está en `DRAWING` y el reloj llega a `0` segundos.
  - *When* expira el tiempo (o llega una petición tardía de acierto al backend).
  - *Then* el botón **"¡Adivinaron!"** se deshabilita inmediatamente en el celular, el backend rechaza cualquier intento tardío, no se suman puntos (`+0`) y el turno pasa a `TURN_RESULT`.

- **CA-07 (Fin de partida por máximo de rondas)**:
  - *Given* `maxRounds = 2` y concluye el 4to turno (Ronda 2, Equipo 2).
  - *When* el host avanza desde `TURN_RESULT`.
  - *Then* la partida transiciona a `GAME_OVER` mostrando el ganador según el Scoreboard (o la pantalla de empate con opción de desempate).

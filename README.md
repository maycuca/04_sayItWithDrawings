# 🎨 DILO CON DIBUJOS — Taller de Pintura en Vivo

![Java 27](https://img.shields.io/badge/Java-27-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2.1-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)
![React 19](https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react&logoColor=1E1B4B)
![Vite 8](https://img.shields.io/badge/Vite-8.4-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL_Mode-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Spec-Driven](https://img.shields.io/badge/Metodología-Spec--Driven-FF5A5F?style=for-the-badge)

**Dilo con Dibujos** es un juego web multijugador en tiempo real estilo **Pictionary** con estética festiva de **taller de pintura, bordes pincelados y caballete artístico**, diseñado para jugarse en grupo usando una **TV o proyector** como pantalla principal y los **celulares** de cada participante como caballete táctil para dibujar en vivo.

Desarrollado bajo la modalidad **Spec-Driven Development (SDD)** con todas las especificaciones funcionales, de arquitectura, contratos REST/WebSocket y pruebas automatizadas en [`/specs`](./specs) y [`/qa`](./qa).

![Pantalla de Inicio TV — Dilo con Dibujos](docs/screenshots/01-inicio-tv.png)

---

## ✨ Características Principales

- **📺 Dos Experiencias Sincronizadas en Tiempo Real**:
  - **Pantalla Principal (TV / Proyector)**: portada animada con pinceladas, panel de **Configuración**, **Lobby con código QR único**, **Scoreboard** en vivo (**Equipo Sol** ☀️ vs **Equipo Ola** 🌊), temporizador sincronizado, lienzo enmarcado en estudio (nunca revela la palabra secreta durante el turno), **QR fijo de reconexión** en el tablero y botón de **Menú de inicio**.
  - **Celular del Jugador (Caballete Táctil)**: escanea el QR, escribe su nombre y elige su equipo. En su turno ve la palabra secreta en privado y pinta sobre un **caballete de madera con lienzo `4:3` auto-ajustable a `100dvh` (sin scroll)**, paleta de 8 gotas orgánicas de pintura, 3 grosores de pincel, borrador, deshacer y limpiar.
- **🔄 Rotación Justa por Equipos y Jugadores**: alterna automáticamente `Equipo 1 → Equipo 2` en cada ronda (1 ronda = 1 turno por equipo) rotando cíclicamente a los integrantes registrados de cada equipo, con soporte para jugadores que se unen tarde.
- **⏱️ Reloj Autoritativo y Regla Estricta de Acierto**:
  - El botón **"🎉 ¡Adivinaron! (+1 punto)"** solo aparece en el celular del dibujante activo y **permanece habilitado únicamente mientras queda tiempo en el reloj (`> 0s`)**.
  - Al llegar a `0s`, el botón se desactiva al instante en la interfaz y el backend rechaza cualquier intento tardío (`TURN_TIME_EXPIRED`).
- **⚡ Avance Automático de Turnos**: al marcar acierto, agotarse el tiempo o saltar turno, se muestra el resultado con confeti y la palabra revelada durante `3.5s` y el servidor activa automáticamente el siguiente turno (o el podio final / desempate) sin necesidad de botones manuales en la pantalla principal.
- **🔁 Reconexión sin Perder la Partida**: si un jugador cierra el navegador por error, puede volver a escanear el QR visible en el tablero principal para retomar automáticamente su sesión (`localStorage`) o tocar su nombre para reconectar (`POST /api/games/{roomCode}/players/{playerId}/reconnect`) conservando equipo, turno, trazos y palabra secreta.
- **🎨 Banco de 200 Palabras en SQLite**: **8 categorías × 25 palabras** populares en español (incluyendo **Cine** y **Fútbol**), sin repeticiones dentro de la misma partida.
- **🔊 Efectos de Sonido Festivos**: sintetizados con **Web Audio API** (cero archivos externos) y configurables (`ON/OFF`) desde Ajustes.
- **🐳 Dockerizado y Listo para AWS**: backend bajo contexto **`/sayItWithDrawings`** en puerto **`8083`**, frontend en **Nginx Alpine** con proxy REST + WebSocket, persistencia SQLite en volumen Docker y detección automática de URL pública para los códigos QR.

---

## 📸 Pantallas de la Aplicación

### 1. Panel de Configuración (persistido en SQLite)
Configura el tiempo por turno (`15s`–`180s`, default `60s`), el máximo de rondas (`1`–`20`, default `5`), los nombres de ambos equipos y los efectos de sonido (`ON`/`OFF`).

![Panel de Configuración](docs/screenshots/02-configuracion.png)

### 2. Lobby TV con Código QR Único y Equipos en Vivo
Un solo código QR y código de sala para que todos se conecten desde sus celulares y aparezcan al instante en **Equipo Sol** o **Equipo Ola**.

![Lobby TV con código QR y equipos](docs/screenshots/03-lobby-tv-qr.png)

### 3. Tablero Principal TV en Vivo (Scoreboard + Lienzo + QR de Reconexión)
Muestra los trazos en tiempo real sin revelar la palabra secreta, marcador por equipo, temporizador sincronizado, QR siempre visible para reingresar y botón de **Menú de inicio**.

![Tablero Principal TV en vivo](docs/screenshots/04-tablero-tv.png)

### 4. Experiencia Móvil (Registro / Reconexión y Caballete del Dibujante)

<table>
  <tr>
    <th width="50%">📱 Registro y Reconexión Rápida</th>
    <th width="50%">🎨 Caballete Táctil del Dibujante</th>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/05-registro-movil.png" alt="Pantalla móvil de registro y selección de equipo" width="320" />
      <br />
      <em>Permite unirse eligiendo nombre y equipo o retomar con un toque una sesión activa si el jugador salió por error.</em>
    </td>
    <td align="center">
      <img src="docs/screenshots/06-caballete-dibujante-movil.png" alt="Pantalla móvil del dibujante con caballete de madera y paleta" width="320" />
      <br />
      <em>Caballete de madera sin scroll (<code>100dvh</code>), palabra secreta privada, 8 gotas de pintura, pinceles y botón <strong>¡Adivinaron! (+1 punto)</strong> activo solo mientras queda tiempo.</em>
    </td>
  </tr>
</table>

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    subgraph Dispositivos["Dispositivos en Vivo (React 19 + Vite 8 + Tailwind v4)"]
        Host["Pantalla Principal (TV / Monitor)\n/ · /host/:roomCode\nScoreboard + Lienzo + QR"]
        Drawer["Celular Dibujante\n/play/:roomCode\nCaballete 4:3 + Palabra Secreta + ¡Adivinaron!"]
        Players["Celulares Jugadores\n/join/:roomCode · /play/:roomCode\nRegistro, Reconexión y Estado"]
    end

    subgraph Frontend["Contenedor Frontend (Nginx 1.27 Alpine)"]
        SPA["React SPA (dist/)"]
        Proxy["Reverse Proxy\n/sayItWithDrawings/api & /ws"]
    end

    subgraph Backend["Contenedor Backend (Java 27 + Spring Boot 4.2.1 · :8083/sayItWithDrawings)"]
        REST["REST API (/sayItWithDrawings/api/*)"]
        WS["WebSocket Handler (/sayItWithDrawings/ws)"]
        Engine["GameEngineService\n(Locks por sala, Rotación, Reloj y Auto-avance)"]
        Canvas["CanvasStore en Memoria\n(Trazos normalizados 4:3 + Sync)"]
    end

    DB[("SQLite WAL\n/app/data/dilo-con-dibujos.db")]

    Host <-->|"HTTP + WS"| Proxy
    Drawer <-->|"HTTP + WS"| Proxy
    Players <-->|"HTTP + WS"| Proxy
    Host --> SPA
    Drawer --> SPA
    Players --> SPA
    Proxy --> REST
    Proxy --> WS
    REST --> Engine
    WS --> Engine
    WS --> Canvas
    Engine --> DB
```

---

## 🎨 Banco de 200 Palabras (8 Categorías × 25 Palabras)

Al iniciar por primera vez, el backend siembra automáticamente **200 palabras en español** desde [`backend/src/main/resources/db/words-seed.sql`](./backend/src/main/resources/db/words-seed.sql):

| Categoría | Cantidad | Ejemplos populares |
| :--- | :---: | :--- |
| **Animales** | 25 | Pingüino, Pulpo, Jirafa, Camaleón, Tiburón, Flamenco, Koala |
| **Comida y Bebida** | 25 | Taco, Pizza, Hamburguesa, Aguacate, Sushi, Churro, Pastel de cumpleaños |
| **Objetos** | 25 | Paraguas, Guitarra, Telescopio, Piñata, Globo aerostático, Brújula |
| **Acciones** | 25 | Surfear, Cocinar, Pescar, Malabarear, Bucear, Tomar una selfie |
| **Lugares** | 25 | Volcán, Castillo, Playa, Montaña rusa, Pirámide, Estación espacial |
| **Fantasía y Diversión** | 25 | Astronauta, Pirata, Dragón, Sirena, Unicornio, Superhéroe, Robot |
| **Cine** | 25 | Titanic, Harry Potter, Star Wars, El Rey León, Toy Story, Shrek, Spider-Man, Batman |
| **Fútbol** | 25 | Balón de fútbol, Portería, Tarjeta roja, Copa del Mundo, Penalti, Chilena, VAR |

---

## 🐳 Despliegue con Docker Compose (Local y AWS)

El proyecto incluye Dockerfiles multi-etapa para ambos servicios y un [`docker-compose.yml`](./docker-compose.yml) listo para producción con healthchecks y volumen persistente para SQLite.

### Requisitos
- **Docker** y **Docker Compose v2+**
- En AWS (EC2 / Lightsail), abrir en el **Security Group** el puerto público configurado para el frontend (`5173` por defecto, o `80` si asignas `FRONTEND_PORT=80`).

### Arranque en 1 comando
```bash
git clone https://github.com/maycuca/03_sayItWithDrawings.git
cd 03_sayItWithDrawings
docker compose up -d --build
```

- **Pantalla Principal (Frontend Nginx)**: `http://<IP-O-HOST>:5173`
- **Backend REST + WS**: `http://<IP-O-HOST>:8083/sayItWithDrawings`
- **Persistencia SQLite**: volumen Docker `dilo_sqlite_data` montado en `/app/data/dilo-con-dibujos.db` (modo WAL).
- **QR automático en la nube**: cuando abres la app desde una IP pública o dominio (ej. AWS), los códigos QR generan automáticamente la URL usando `window.location.origin`.

### Variables opcionales de puertos
```bash
# Ejemplo: exponer el frontend en el puerto 80 en AWS
FRONTEND_PORT=80 BACKEND_PORT=8083 docker compose up -d --build
```

### Operaciones útiles
```bash
docker compose ps          # Verificar estado (healthy)
docker compose logs -f     # Ver logs en tiempo real
docker compose down        # Detener contenedores conservando SQLite
```

---

## 💻 Desarrollo Local (Red Wi-Fi)

### Inicio y detención rápida con scripts
```bash
# Levanta Backend (:8083/sayItWithDrawings) + Frontend Vite (:5173 con acceso LAN)
./start.sh

# Detiene limpiamente ambos procesos y libera los puertos 8083 y 5173
./stop.sh
```
Abre `http://localhost:5173` en la pantalla principal. En red local Wi-Fi, el código QR detecta automáticamente la IP LAN de tu equipo para que los celulares se conecten al instante.

### Pruebas Automatizadas y QA

| Suite | Comando | Cobertura |
| :--- | :--- | :--- |
| **Backend (JUnit 5 · Java 27)** | `mvn -f backend/pom.xml test` | **12 pruebas**: SQLite WAL, 200 palabras / 8 categorías, Settings `CA-01`, rotación de turnos, reconexión, concurrencia `MARK_GUESSED`, timeout `CA-06`, auto-avance y WebSockets |
| **Frontend (Vitest + Build)** | `npm --prefix frontend test && npm --prefix frontend run build` | **17 pruebas**: botón timer-gated `CA-05`/`CA-06`, Settings, Lobby QR, Tablero con QR + Menú de inicio + sin botón manual, Scoreboard, canvas `4:3` y WebSocket |
| **Auditoría de Contratos SDD** | `node qa/contract-audit.mjs` | **43 checks** de paridad REST, DTOs, enums, WebSockets, SQLite y UI móvil |
| **E2E Multi-Cliente en Vivo** | `BASE_URL=http://localhost:5173/sayItWithDrawings FRONTEND_URL=http://localhost:5173 node qa/verify-fullstack.mjs` | **24 escenarios E2E** reales con Host + 5 jugadores vía WebSockets y proxy |

---

## 📄 Especificaciones SDD (`/specs`) y QA (`/qa`)

- [`specs/00-constitution.md`](./specs/00-constitution.md) — Principios SDD, stack (Java 27, Spring Boot 4.2.1, React 19, Vite 8, SQLite) y estructura.
- [`specs/01-product-spec.md`](./specs/01-product-spec.md) — Flujo de pantallas, reglas de negocio (`RN-01`..`RN-05`) y criterios de aceptación (`CA-01`..`CA-07`).
- [`specs/02-architecture-and-data.md`](./specs/02-architecture-and-data.md) — Arquitectura, máquina de estados, rotación cíclica y esquema SQLite.
- [`specs/03-api-and-realtime-spec.md`](./specs/03-api-and-realtime-spec.md) — Contratos REST y protocolo WebSocket bajo `/sayItWithDrawings`.
- [`specs/04-ui-ux-design-spec.md`](./specs/04-ui-ux-design-spec.md) — Diseño de taller de pintura, caballete móvil `100dvh`, animaciones y Web Audio API.
- [`specs/05-implementation-plan.md`](./specs/05-implementation-plan.md) — Plan por fases verificables.
- [`qa/test-plan.md`](./qa/test-plan.md) — Matriz de trazabilidad SDD y estrategia de verificación.

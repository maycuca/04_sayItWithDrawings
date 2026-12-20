# Especificación de Diseño UI/UX — Dilo con Dibujos

## 1. Dirección Visual: Estudio de Pintura Festivo y Muy Amigable
El juego debe sentirse como un **taller de pintura festivo y vibrante** (papel de acuarela cálido con salpicaduras y brochazos de pintura, madera cálida de caballete, paletas con gotas orgánicas de color, tarjetas con bordes tipo trazo de tinta y confeti en celebraciones).

### 1.1 Paleta de Colores
- **Fondo Principal**: Papel de acuarela / lienzo cálido `#FAF4E8` con textura sutil de trama de lienzo y salpicaduras suaves de pintura en las esquinas (alto contraste para el lienzo blanco `#FFFFFF`).
- **Madera de Caballete (Easel Wood)**: Tonos cálidos `#E2A96C` → `#C68344` → `#9B5F2B` con contorno de tinta `#1E1B4B` para el caballete del jugador y el marco/repisa del lienzo principal.
- **Color Primario (Acción / Celebración)**: Coral vibrante `#FF5A5F` / Magenta fiesta `#FF3D7F`.
- **Equipo 1 ("Equipo Sol" ☀️)**:
  - Principal: Naranja cálido `#FF8A00`
  - Acento / fondo suave: `#FFF0D6`
  - Borde / texto fuerte: `#B85800`
- **Equipo 2 ("Equipo Ola" 🌊)**:
  - Principal: Turquesa vibrante `#00B4D8`
  - Acento / fondo suave: `#DFF8FF`
  - Borde / texto fuerte: `#006B84`
- **Éxito ("¡Adivinaron!")**: Verde esmeralda alegre `#22C55E` (con brillo al estar activo y gris neutro `#CBD5E1` deshabilitado al expirar el tiempo).
- **Alerta Reloj (últimos 10s)**: Rojo coral `#EF4444` con pulso suave.
- **Texto Principal**: Azul tinta oscuro `#1E1B4B` (más cálido y amigable que negro puro).

### 1.2 Tipografía
- **Títulos y Marcadores**: `Fredoka` (redondeada, juguetona, excelente legibilidad a distancia en TV).
- **Cuerpo y Controles**: `Nunito` (amigable, clara y limpia en pantallas móviles).
- *Fallback offline*: fuentes redondeadas del sistema (`ui-rounded, "SF Pro Rounded", system-ui, sans-serif`) para que funcione perfectamente incluso sin internet.

---

## 2. Layouts de la Pantalla Principal (TV / Monitor 16:9)

### 2.1 Pantalla de Inicio
- Composición centrada y limpia, cero saturación:
  - Ilustración / ícono animado de lápiz + paleta festiva + título **"Dilo con Dibujos"**.
  - Tarjeta-píldora con la configuración activa (`⏱ 60s por turno · 🏆 5 rondas`).
  - Dos botones claros:
    - Primario gigante: **"¡Empezar!"**
    - Secundario estilizado: **"⚙ Configuración"** (abre modal de Settings).

### 2.2 Modal de Settings
- Sliders / botones táctiles grandes para:
  - Tiempo por pregunta (`30s`, `45s`, `60s`, `90s`, `120s` + ajuste fino).
  - Máximo de rondas (`1` a `20`, con botones `-` y `+`).
  - Inputs para personalizar nombres de Equipo 1 y Equipo 2.
  - Toggle de sonidos festivos.
  - Acordeón "Red / URL del QR" (muestra IP detectada automáticamente).
- Botones: **"Guardar"** y **"Cancelar"**.

### 2.3 Lobby con QR Único
- Layout de 3 columnas en escritorio/TV:
  - **Izquierda**: Tarjeta del **Equipo 1** (color Sol) con contador de jugadores y chips animados que rebotan al entrar cada jugador.
  - **Centro**: Tarjeta blanca con marco festivo mostrando **1 solo código QR** grande, código de sala (`K7PM`) y URL legible, más el botón inferior **"¡Iniciar Partida!"** (muestra aviso amigable si falta al menos 1 jugador en algún equipo).
  - **Derecha**: Tarjeta del **Equipo 2** (color Ola) con sus jugadores en tiempo real.

### 2.4 Pantalla Principal de Juego
- **Header (Scoreboard — ~15% de altura)**:
  - Izquierda: Score Equipo 1 (nombre, puntaje en número grande, badge *"DIBUJANDO"* si tiene el turno).
  - Centro: Badge `Ronda 2 / 5` + Reloj circular/digital gigante.
  - Derecha: Score Equipo 2 (nombre, puntaje en número grande, badge *"DIBUJANDO"* si tiene el turno).
- **Centro (~75% de altura)**:
  - Lienzo blanco con borde colorido del color del equipo activo, aspecto `4:3`, centrado con sombra estilo caballete.
  - En `TURN_READY`: tarjeta superpuesta anunciando al dibujante con animación alegre.
  - En `TURN_RESULT`: tarjeta celebratoria con confeti (si adivinaron) o relojito (si se acabó el tiempo), revelando la palabra en grande y botón **"Siguiente Turno →"**.
- **Footer (~10% de altura)**:
  - Indicador: *"Dibuja: Ana · Siguiente: Sofía (Equipo Ola)"*.
  - Tarjeta/botón QR visible en la pantalla principal (con código QR escaneable en vivo y vista ampliada al hacer clic) para reingresar o reconectar.
  - Botones del host: `Saltar turno` y **`Menú de inicio`** (con confirmación rápida si hay partida en curso).

---

## 3. Layouts Móviles (Touch-First)

### 3.1 Pantalla de Ingreso (`/join/:roomCode`)
- Sin scroll innecesario, teclado amigable:
  - Logo pequeño + código de sala.
  - Campo de texto grande: *"¿Cómo te llamas?"*.
  - Dos botones-tarjeta grandes para elegir equipo (**Equipo Sol** vs **Equipo Ola**) con conteo actual de integrantes.
  - Botón ancho inferior: **"¡Entrar a jugar!"**.

### 3.2 Pantalla del Dibujante (`DRAWING`)
Diseñada para encajar **100% dentro del viewport (`100dvh`, sin scroll)** en cualquier celular (vertical u horizontal):
1. **Barra superior compacta**:
   - Palabra secreta destacada (ej. `🐧 Pingüino` con categoría pequeña) + **Reloj** bien visible.
2. **Lienzo táctil (`4:3` auto-ajustable al alto disponible)**:
   - Contenedor con `container-type: size` para que el lienzo conserve `4:3` y se ajuste automáticamente sin empujar los controles fuera de pantalla.
   - `touch-action: none`, `user-select: none`, `-webkit-user-select: none` para evitar que Safari/Chrome móvil hagan scroll o zoom mientras se dibuja.
   - Suavizado de curvas (curvas cuadráticas entre puntos) para que los dibujos se vean geniales incluso dibujando con el dedo.
3. **Barra de herramientas compacta**:
   - 8 círculos de colores + 3 tamaños de pincel + botones de Borrador, Deshacer y Limpiar.
4. **Botón inferior fijo siempre visible sin scroll**:
   - **"🎉 ¡Adivinaron! (+1 punto)"** en verde brillante cuando `remainingSeconds > 0`, respetando `safe-area-inset-bottom`.
   - Al llegar a `0`, cambia inmediatamente a estado deshabilitado (**"⏱ Tiempo terminado"**, `disabled={true}`, `pointer-events-none`) para hacer visible la regla de negocio.

---

## 4. Efectos de Sonido (Web Audio API)
Sin archivos MP3 pesados ni dependencias externas — sintetizados de forma limpia y alegre con Web Audio API (solo en la Pantalla Principal y respetando `soundEnabled`):
- **Jugador unido al lobby**: "pop" alegre ascendente.
- **Inicio de turno**: tono breve de arranque.
- **Últimos 5 segundos**: "tic-tac" suave de suspenso.
- **¡Adivinaron!**: acorde festivo de victoria.
- **Tiempo agotado**: sonido simpático descendente ("wah-wah" amigable).
- **Ganador final**: fanfarria corta festiva.

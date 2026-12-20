# Constitución del Proyecto — Dilo con Dibujos

## 1. Visión del Producto
**Dilo con Dibujos** es una aplicación web multijugador local estilo *Pictionary* diseñada para reuniones y fiestas. Una **Pantalla Principal** (TV, proyector o computadora) actúa como tablero central y marcador, mientras cada jugador usa su **teléfono celular** escaneando un código QR para unirse a uno de dos equipos y dibujar en tiempo real cuando llega su turno.

## 2. Metodología: Spec-Driven Development (SDD)
Todo el desarrollo sigue estrictamente **Spec-Driven Development**:

1. **Especificación como Fuente Única de Verdad**: Ninguna funcionalidad se implementa sin estar primero definida en `specs/`.
2. **Contratos Explícitos**: Los endpoints REST, mensajes WebSocket, esquema SQLite y máquina de estados son contratos vinculantes entre frontend y backend.
3. **Pruebas Derivadas de Criterios de Aceptación**: Cada criterio *Given / When / Then* de `specs/01-product-spec.md` debe traducirse en pruebas automatizadas (unitarias, de integración o E2E) antes de considerar una fase terminada.
4. **Autoridad del Servidor**: El backend es la única autoridad del reloj, turnos, puntajes, validación de aciertos y asignación de palabras. El cliente nunca puede alterar puntajes ni validar aciertos fuera de tiempo.
5. **Evolución Controlada**: Cualquier cambio de requerimiento actualiza primero el documento correspondiente en `specs/` y luego el código.

## 3. Stack Tecnológico Aprobado

| Capa | Tecnología | Versión / Criterio |
| --- | --- | --- |
| **Frontend** | React + TypeScript + Vite | React `19.x` (última estable), Vite `8.x` (última estable) |
| **Estilos Frontend** | CSS moderno / Tailwind CSS v4 | Diseño festivo, responsivo (TV 16:9 + móvil táctil) |
| **Backend** | Java + Spring Boot | **Java 27** + **Spring Boot 4.x** (Spring Framework 7) |
| **Build Backend** | Maven Wrapper (`./mvnw`) | Sin dependencia de Maven instalado globalmente |
| **Tiempo Real** | Spring WebSocket (JSON tipado) | Comunicación bidireccional de baja latencia |
| **Base de Datos** | SQLite (`sqlite-jdbc`) + Spring JDBC | Base de datos embebida en archivo local (`data/dilo-con-dibujos.db`) |
| **Migraciones DB** | Scripts SQL versionados al arranque / Flyway | Esquema reproducible y seed de palabras en español |
| **QR** | Generación client-side (`qrcode.react`) | URL dinámica basada en IP LAN del servidor |

> **Nota técnica sobre Java 27**: Se utilizarán características nativas de Java 27 (`record`, `sealed interface`, pattern matching, virtual threads si aplica) evitando Lombok para prevenir incompatibilidades de bytecode con class-file version 71.

## 4. Estructura del Repositorio

```text
02_diloConDibujos/
├── specs/                          # Documentación SDD (fuente de verdad)
│   ├── 00-constitution.md
│   ├── 01-product-spec.md
│   ├── 02-architecture-and-data.md
│   ├── 03-api-and-realtime-spec.md
│   ├── 04-ui-ux-design-spec.md
│   └── 05-implementation-plan.md
├── backend/                        # Proyecto Spring Boot (Java 27 + SQLite)
└── frontend/                       # Proyecto React + Vite + TypeScript
```

## 5. Prerrequisitos del Entorno Local
Al momento de la planeación se verificó el entorno:
- **Node.js**: `v24.21.0` y **npm**: `11.19.0` (listos).
- **Java 27 (JDK 27)**: **Pendiente de instalar** en la máquina local antes de compilar y ejecutar el backend (Fase 0).

## 6. Principios de Calidad y UX
- **Cero fricción para invitados**: Unirse desde el celular toma menos de 10 segundos (escanear QR → escribir nombre → elegir equipo).
- **Resiliencia móvil**: Si un jugador bloquea o recarga su teléfono, recupera su sesión automáticamente.
- **Estética festiva y amigable**: Colores vibrantes, tipografía expresiva, feedback visual inmediato y accesibilidad clara en pantalla compartida.

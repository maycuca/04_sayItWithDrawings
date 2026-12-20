#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -x "$ROOT_DIR/.tools/jdk-27/Contents/Home/bin/java" ]]; then
  export JAVA_HOME="$ROOT_DIR/.tools/jdk-27/Contents/Home"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

JAR_PATH="$ROOT_DIR/backend/target/dilo-con-dibujos-backend-0.1.0-SNAPSHOT.jar"
if [[ ! -f "$JAR_PATH" ]]; then
  echo "Compilando backend..."
  "$ROOT_DIR/.tools/maven/bin/mvn" -o -f "$ROOT_DIR/backend/pom.xml" \
    -Dmaven.repo.local="$ROOT_DIR/.tools/m2" package -DskipTests
fi

cleanup() {
  echo ""
  echo "Deteniendo servidores de Dilo con Dibujos..."
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Iniciando Backend (Java 27 + Spring Boot 4.2.1 + SQLite) en http://localhost:8083/sayItWithDrawings ..."
java -jar "$JAR_PATH" --server.port=8083 --server.servlet.context-path=/sayItWithDrawings --app.db.path="$ROOT_DIR/backend/data/dilo-con-dibujos.db" &
BACKEND_PID=$!

echo "Iniciando Frontend (React 19 + Vite 8) en http://localhost:5173 (y red Wi-Fi local) ..."
npm --prefix "$ROOT_DIR/frontend" run dev -- --port 5173 --strictPort --bypass-lock &
FRONTEND_PID=$!

wait "$BACKEND_PID" "$FRONTEND_PID"

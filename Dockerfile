# syntax=docker/dockerfile:1

# ==============================================================================
# Single-container production image for AWS Lightsail (Java 27 + embedded SPA)
# Serves SPA + REST API + WebSockets under http://127.0.0.1:8083/sayItWithDrawings
# ==============================================================================

# --- Stage 1: Build React 19 + Vite 8 + Tailwind v4 frontend ---
FROM node:24-alpine AS frontend-builder

WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Stage 2: Build Spring Boot 4.2.1 (Java 27) JAR with embedded frontend ---
FROM eclipse-temurin:27-jdk AS backend-builder

ARG MAVEN_VERSION=3.9.9
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl tar \
    && curl -fsSL "https://archive.apache.org/dist/maven/maven-3/${MAVEN_VERSION}/binaries/apache-maven-${MAVEN_VERSION}-bin.tar.gz" \
       | tar -xz -C /opt \
    && ln -s "/opt/apache-maven-${MAVEN_VERSION}/bin/mvn" /usr/local/bin/mvn \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /backend
COPY backend/pom.xml .
COPY backend/src ./src
COPY --from=frontend-builder /frontend/dist ./src/main/resources/static

RUN --mount=type=cache,target=/root/.m2 \
    mvn -B package -DskipTests \
    && cp target/dilo-con-dibujos-backend-*.jar /backend/app.jar

# --- Stage 3: Slim Java 27 JRE Runtime (low-memory tuned for Lightsail) ---
FROM eclipse-temurin:27-jre AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system appgroup \
    && useradd --system --gid appgroup --create-home appuser

WORKDIR /app
RUN mkdir -p /app/data && chown -R appuser:appgroup /app

COPY --from=backend-builder --chown=appuser:appgroup /backend/app.jar /app/app.jar

USER appuser

ENV SERVER_PORT=8083 \
    SERVER_SERVLET_CONTEXT_PATH=/sayItWithDrawings \
    APP_DB_PATH=/app/data/dilo-con-dibujos.db \
    JAVA_OPTS="-Xms64m -Xmx224m -XX:+UseSerialGC"

EXPOSE 8083

HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=5 \
  CMD curl -fsS "http://127.0.0.1:${SERVER_PORT}${SERVER_SERVLET_CONTEXT_PATH}/api/settings" > /dev/null || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]

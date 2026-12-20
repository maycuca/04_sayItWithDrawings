# syntax=docker/dockerfile:1

# --- Stage 1: Build with Java 27 + Apache Maven 3.9.9 ---
FROM eclipse-temurin:27-jdk AS builder

ARG MAVEN_VERSION=3.9.9
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl tar \
    && curl -fsSL "https://archive.apache.org/dist/maven/maven-3/${MAVEN_VERSION}/binaries/apache-maven-${MAVEN_VERSION}-bin.tar.gz" \
       | tar -xz -C /opt \
    && ln -s "/opt/apache-maven-${MAVEN_VERSION}/bin/mvn" /usr/local/bin/mvn \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace

# Build executable Spring Boot fat JAR (Java 27) with BuildKit Maven cache
COPY pom.xml .
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B package -DskipTests \
    && cp target/dilo-con-dibujos-backend-*.jar /workspace/app.jar

# --- Stage 2: Lightweight Java 27 JRE Runtime (glibc for sqlite-jdbc native lib) ---
FROM eclipse-temurin:27-jre AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system appgroup \
    && useradd --system --gid appgroup --create-home appuser

WORKDIR /app
RUN mkdir -p /app/data && chown -R appuser:appgroup /app

COPY --from=builder --chown=appuser:appgroup /workspace/app.jar /app/app.jar

USER appuser

ENV SERVER_PORT=8083 \
    SERVER_SERVLET_CONTEXT_PATH=/sayItWithDrawings \
    APP_DB_PATH=/app/data/dilo-con-dibujos.db

EXPOSE 8083

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD curl -fsS "http://127.0.0.1:${SERVER_PORT}${SERVER_SERVLET_CONTEXT_PATH}/api/settings" > /dev/null || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]

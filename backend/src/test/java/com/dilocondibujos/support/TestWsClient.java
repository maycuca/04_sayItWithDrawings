package com.dilocondibujos.support;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;

public final class TestWsClient implements AutoCloseable {

    private final WebSocket webSocket;
    private final ObjectMapper objectMapper;
    private final BlockingQueue<JsonNode> incoming;
    private final CompletableFuture<Integer> closedCode;

    private TestWsClient(
            WebSocket webSocket,
            ObjectMapper objectMapper,
            BlockingQueue<JsonNode> incoming,
            CompletableFuture<Integer> closedCode
    ) {
        this.webSocket = webSocket;
        this.objectMapper = objectMapper;
        this.incoming = incoming;
        this.closedCode = closedCode;
    }

    public static TestWsClient open(String wsUrl, ObjectMapper objectMapper) {
        HttpClient client = HttpClient.newHttpClient();
        BlockingQueue<JsonNode> queue = new LinkedBlockingQueue<>();
        CompletableFuture<Integer> closed = new CompletableFuture<>();
        StringBuilder buffer = new StringBuilder();

        WebSocket.Listener listener = new WebSocket.Listener() {
            @Override
            public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
                buffer.append(data);
                if (last) {
                    String payload = buffer.toString();
                    buffer.setLength(0);
                    queue.offer(objectMapper.readTree(payload));
                }
                webSocket.request(1);
                return CompletableFuture.completedFuture(null);
            }

            @Override
            public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
                closed.complete(statusCode);
                return CompletableFuture.completedFuture(null);
            }
        };

        WebSocket ws = client.newWebSocketBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .buildAsync(URI.create(wsUrl), listener)
                .join();

        return new TestWsClient(ws, objectMapper, queue, closed);
    }

    public void send(String type, Object payload) {
        String json = objectMapper.writeValueAsString(Map.of("type", type, "payload", payload));
        webSocket.sendText(json, true).join();
    }

    public void send(String type) {
        send(type, Map.of());
    }

    public JsonNode awaitEvent(String type, long timeoutMs) throws InterruptedException {
        return awaitMatching(node -> type.equals(node.path("type").asString()), timeoutMs);
    }

    public JsonNode awaitEventMatching(
            String type,
            Predicate<JsonNode> predicate,
            long timeoutMs
    ) throws InterruptedException {
        return awaitMatching(
                node -> type.equals(node.path("type").asString()) && predicate.test(node),
                timeoutMs
        );
    }

    public JsonNode awaitMatching(Predicate<JsonNode> predicate, long timeoutMs) throws InterruptedException {
        long deadline = System.currentTimeMillis() + timeoutMs;
        List<JsonNode> skipped = new ArrayList<>();
        while (System.currentTimeMillis() < deadline) {
            long remaining = Math.max(1, deadline - System.currentTimeMillis());
            JsonNode msg = incoming.poll(remaining, TimeUnit.MILLISECONDS);
            if (msg == null) {
                break;
            }
            if (predicate.test(msg)) {
                return msg;
            }
            skipped.add(msg);
        }
        throw new AssertionError("Timed out waiting for matching WS message. Skipped messages: " + skipped);
    }

    public List<JsonNode> drainEvents(long quietWaitMs) throws InterruptedException {
        Thread.sleep(quietWaitMs);
        List<JsonNode> drained = new ArrayList<>();
        incoming.drainTo(drained);
        return drained;
    }

    public int awaitCloseCode(long timeoutMs) throws Exception {
        return closedCode.get(timeoutMs, TimeUnit.MILLISECONDS);
    }

    @Override
    public void close() {
        try {
            if (!closedCode.isDone()) {
                webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "done")
                        .orTimeout(2, TimeUnit.SECONDS)
                        .join();
            }
        } catch (Exception ignored) {
        }
    }
}

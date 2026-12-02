package io.github.lib0823.devagent.messenger.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import com.sun.net.httpserver.HttpServer;
import io.github.lib0823.devagent.config.TelegramProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Bot API 호출부: 로컬 가짜 HTTP 서버만 쓴다. 실패 예외·toString 에 토큰이 없고 cause 가 없음을 가짜 토큰으로 단언한다. */
class TelegramHttpApiTest {

    private static final String TOKEN = "222222:FAKE-token-for-tests";   // 시험용 가짜 값

    private HttpServer server;
    private final AtomicReference<String> path = new AtomicReference<>();
    private final AtomicReference<String> body = new AtomicReference<>();
    private volatile int status = 200;
    private volatile String reply = "{\"ok\":true,\"result\":[]}";

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", ex -> {
            path.set(ex.getRequestURI().getPath());
            body.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] out = reply.getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private TelegramHttpApi api(String token) {
        return new TelegramHttpApi(new TelegramProperties(token, "1", "http://127.0.0.1:" + server.getAddress().getPort() + "/"));
    }

    @Test
    void postsJsonToBotPathAndReturnsResult() {
        reply = "{\"ok\":true,\"result\":{\"id\":9}}";
        JsonNode r = api(TOKEN).call("getMe", Map.of("a", 1), Duration.ofSeconds(5));
        assertEquals(9, r.path("id").asInt());
        assertEquals("/bot" + TOKEN + "/getMe", path.get());
        assertEquals("{\"a\":1}", body.get());
    }

    @Test
    void apiErrorKeepsStatusAndTruncatedDescriptionWithoutToken() {
        status = 401;
        reply = "{\"ok\":false,\"error_code\":401,\"description\":\"Unauthorized " + TOKEN + " " + "x".repeat(500) + "\"}";
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> api(TOKEN).call("getMe", Map.of(), Duration.ofSeconds(5)));
        assertEquals(401, e.status());
        assertTrue(e.getMessage().startsWith("Telegram getMe 실패: HTTP 401 Unauthorized"));
        assertTrue(e.getMessage().length() < 300);
        assertNoToken(e);
    }

    @Test
    void rateLimitCarriesRetryAfter() {
        status = 429;
        reply = "{\"ok\":false,\"error_code\":429,\"description\":\"Too Many Requests\",\"parameters\":{\"retry_after\":7}}";
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> api(TOKEN).call("sendMessage", Map.of(), Duration.ofSeconds(5)));
        assertEquals(429, e.status());
        assertEquals(7, e.retryAfterSeconds());
    }

    @Test
    void nonJsonBodyFailsWithStatusOnly() {
        status = 502;
        reply = "<html>bad gateway</html>";
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> api(TOKEN).call("getUpdates", Map.of(), Duration.ofSeconds(5)));
        assertEquals("Telegram getUpdates 실패: HTTP 502", e.getMessage());
    }

    @Test
    void connectionFailureReportsClassNameOnlyWithoutCauseOrToken() {
        int port = server.getAddress().getPort();
        server.stop(0);
        TelegramHttpApi dead = new TelegramHttpApi(new TelegramProperties(TOKEN, "1", "http://127.0.0.1:" + port));
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> dead.call("getMe", Map.of(), Duration.ofSeconds(2)));
        assertTrue(e.getMessage().startsWith("Telegram getMe 실패: 연결 실패("), e.getMessage());
        assertNull(e.getCause());
        assertNoToken(e);
    }

    @Test
    void malformedTokenDoesNotLeakThroughException() {
        String bad = "bad token with spaces\n" + TOKEN;
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> api(bad).call("getMe", Map.of(), Duration.ofSeconds(2)));
        assertNull(e.getCause());
        assertFalse(e.toString().contains("FAKE-token"));
    }

    @Test
    void plainHttpToRemoteHostIsRefusedBeforeAnyRequest() {
        TelegramHttpApi remote = new TelegramHttpApi(new TelegramProperties(TOKEN, "1", "http://example.invalid"));
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> remote.call("getMe", Map.of(), Duration.ofSeconds(2)));
        assertTrue(e.getMessage().contains("https"));
        assertNoToken(e);
        assertTrue(TelegramHttpApi.isSafeBase("https://api.telegram.org"));
        assertFalse(TelegramHttpApi.isSafeBase("ftp://x"));
    }

    @Test
    void isSafeBaseRejectsUserinfoQueryAndFragment() {
        assertTrue(TelegramHttpApi.isSafeBase("https://api.telegram.org"));
        assertTrue(TelegramHttpApi.isSafeBase("http://127.0.0.1:8080"));
        assertFalse(TelegramHttpApi.isSafeBase("https://user:pw@api.telegram.org"));
        assertFalse(TelegramHttpApi.isSafeBase("https://evil@api.telegram.org"));
        assertFalse(TelegramHttpApi.isSafeBase("https://api.telegram.org?x=1"));
        assertFalse(TelegramHttpApi.isSafeBase("https://api.telegram.org/?"));
        assertFalse(TelegramHttpApi.isSafeBase("https://api.telegram.org#frag"));
        assertFalse(TelegramHttpApi.isSafeBase("http://127.0.0.1:8080?x"));
        assertFalse(TelegramHttpApi.isSafeBase("http://remote.example.invalid"));
    }

    @Test
    void unsafeBaseWithUserinfoIsRefusedBeforeAnyRequest() {
        TelegramHttpApi api = new TelegramHttpApi(new TelegramProperties(TOKEN, "1", "https://user:pw@api.telegram.org"));
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> api.call("getMe", Map.of(), Duration.ofSeconds(2)));
        assertNoToken(e);
        assertFalse(e.toString().contains("user:pw"));
    }

    @Test
    void responseOverLimitFailsAndExactlyAtLimitSucceeds() {
        String ok = "{\"ok\":true,\"result\":[]}";
        int limit = ok.getBytes(StandardCharsets.UTF_8).length;
        reply = ok;
        TelegramHttpApi atLimit = new TelegramHttpApi(new TelegramProperties(TOKEN, "1", "http://127.0.0.1:" + server.getAddress().getPort()), limit);
        assertTrue(atLimit.call("getUpdates", Map.of(), Duration.ofSeconds(5)).isArray());

        reply = "{\"ok\":true,\"result\":\"" + "z".repeat(100_000) + "\"}";
        TelegramApiException e = assertThrows(TelegramApiException.class, () -> atLimit.call("getUpdates", Map.of(), Duration.ofSeconds(5)));
        assertTrue(e.getMessage().contains("응답이 너무 큽니다"), e.getMessage());
        assertNoToken(e);
    }

    /** TC-038 ③⑤: 헤더는 바로 보내고 본문은 멈춘다 — 요청 시작부터 timeout 안에 실패로 끝나고 연결이 닫힌다. */
    @Test
    void tc038_3_5_stalledBodyFailsWithinTimeoutAndClosesConnection() throws Exception {
        java.util.concurrent.CountDownLatch clientGone = new java.util.concurrent.CountDownLatch(1);
        server.removeContext("/");
        server.createContext("/", ex -> {
            ex.getRequestBody().readAllBytes();
            ex.sendResponseHeaders(200, 1000);
            try {
                java.io.OutputStream out = ex.getResponseBody();
                for (int i = 0; i < 100; i++) {   // 느리게 1바이트씩 — 총 길이를 채우지 못한다
                    out.write('x');
                    out.flush();
                    Thread.sleep(100);
                }
            } catch (IOException | InterruptedException e) {
                clientGone.countDown();   // 클라이언트가 연결을 닫음
            } finally {
                ex.close();
            }
        });
        long t0 = System.nanoTime();
        TelegramApiException e = assertThrows(TelegramApiException.class,
                () -> api(TOKEN).call("getUpdates", Map.of(), Duration.ofSeconds(1)));
        long ms = (System.nanoTime() - t0) / 1_000_000;
        assertTrue(ms < 2_500, "elapsed=" + ms);
        assertEquals("Telegram getUpdates 실패: 응답 본문 시간 초과", e.getMessage());
        assertNull(e.getCause());
        assertNoToken(e);
        assertFalse(e.getMessage().contains("127.0.0.1"));
        assertTrue(clientGone.await(5, java.util.concurrent.TimeUnit.SECONDS), "connection not closed");
    }

    /** TC-038 ④: 본문이 timeout 안에 오면 지금처럼 결과를 돌려준다. */
    @Test
    void tc038_4_bodyWithinTimeoutStillSucceeds() {
        reply = "{\"ok\":true,\"result\":{\"id\":3}}";
        assertEquals(3, api(TOKEN).call("getMe", Map.of(), Duration.ofSeconds(2)).path("id").asInt());
    }

    private static void assertNoToken(Throwable e) {
        assertFalse(e.toString().contains("FAKE-token"), e.toString());
        assertFalse(e.toString().contains("222222"), e.toString());
        assertEquals(0, e.getStackTrace().length);
    }
}

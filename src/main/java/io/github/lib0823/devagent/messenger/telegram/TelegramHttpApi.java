package io.github.lib0823.devagent.messenger.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.lib0823.devagent.config.TelegramProperties;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * JDK HttpClient 로 Bot API 를 부른다(POST JSON). 토큰은 URL 경로에만 쓰이고 예외·로그에 싣지 않는다 —
 * 실패는 메서드 이름·상태·description(200자)·원인 클래스 이름만으로 {@link TelegramApiException} 을 던진다(cause 없음).
 */
class TelegramHttpApi implements TelegramApi {

    static final int CONNECT_TIMEOUT_MS = 5_000;
    static final int MAX_DESCRIPTION_CHARS = 200;
    static final int MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 본문 수신 감시 타이머: 데몬 스레드 1개(호출마다 스레드를 만들지 않는다). 취소된 작업은 큐에서 바로 지운다. */
    private static final ScheduledThreadPoolExecutor WATCHDOG = newWatchdog();

    private static ScheduledThreadPoolExecutor newWatchdog() {
        ScheduledThreadPoolExecutor ex = new ScheduledThreadPoolExecutor(1, r -> {
            Thread t = new Thread(r, "telegram-body-watchdog");
            t.setDaemon(true);
            return t;
        });
        ex.setRemoveOnCancelPolicy(true);
        return ex;
    }

    private final String token;
    private final String base;
    private final HttpClient http;
    private final int maxResponseBytes;

    TelegramHttpApi(TelegramProperties props) {
        this(props, MAX_RESPONSE_BYTES);
    }

    /** 시험용: 응답 크기 상한을 줄여 넣는다. */
    TelegramHttpApi(TelegramProperties props, int maxResponseBytes) {
        this.maxResponseBytes = maxResponseBytes;
        this.token = props.botToken() == null ? "" : props.botToken().strip();
        this.base = props.apiBase();
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(CONNECT_TIMEOUT_MS)).build();
    }

    @Override
    public JsonNode call(String method, Map<String, Object> params, Duration timeout) {
        if (!isSafeBase(base)) {
            throw fail(method, "api-url 은 https 만 허용합니다", 0, 0);
        }
        long deadline = System.nanoTime() + timeout.toNanos();   // 요청 시작부터 헤더+본문 전체의 제한
        int status;
        byte[] body;
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/bot" + token + "/" + method))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(params)))
                    .build();
            HttpResponse<InputStream> res = http.send(req, HttpResponse.BodyHandlers.ofInputStream());
            status = res.statusCode();
            body = readBody(res.body(), deadline);
        } catch (BodyTimeoutException e) {
            throw fail(method, "응답 본문 시간 초과", 0, 0);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw fail(method, "중단됨", 0, 0);
        } catch (IOException | RuntimeException e) {   // 메시지·cause 를 쓰지 않는다 — 클래스 이름만
            throw fail(method, "연결 실패(" + e.getClass().getSimpleName() + ")", 0, 0);
        }
        if (body.length > maxResponseBytes) {
            throw fail(method, "응답이 너무 큽니다(HTTP " + status + ")", status, 0);
        }
        return parse(method, status, body);
    }

    /** 남은 시간 뒤에 스트림을 닫는 감시 타이머를 걸고 읽는다. 닫히면 읽기가 깨어나 시간 초과로 끝난다. */
    private byte[] readBody(InputStream in, long deadline) throws IOException {
        AtomicBoolean timedOut = new AtomicBoolean();
        long remainingNanos = Math.max(0, deadline - System.nanoTime());
        ScheduledFuture<?> guard = WATCHDOG.schedule(() -> {
            timedOut.set(true);
            try {
                in.close();
            } catch (IOException ignored) {
                // 닫기 실패는 무시 — 읽기 쪽이 시간 초과로 끝난다
            }
        }, remainingNanos, TimeUnit.NANOSECONDS);
        try (in) {
            byte[] data = in.readNBytes(maxResponseBytes + 1);   // 상한 + 1 바이트까지만 읽는다
            if (timedOut.get()) {
                throw new BodyTimeoutException();
            }
            return data;
        } catch (IOException e) {
            if (timedOut.get()) {
                throw new BodyTimeoutException();
            }
            throw e;
        } finally {
            guard.cancel(false);
        }
    }

    /** 본문 수신 제한 시간 초과(메시지 없음 — 호출부가 고정 문구로 바꾼다). */
    private static final class BodyTimeoutException extends RuntimeException {
        BodyTimeoutException() {
            super(null, null, false, false);
        }
    }

    private JsonNode parse(String method, int status, byte[] body) {
        JsonNode root;
        try {
            root = JSON.readTree(body);
        } catch (IOException e) {
            root = null;
        }
        if (status == 200 && root != null && root.path("ok").asBoolean(false)) {
            return root.path("result");
        }
        String desc = root == null ? "" : root.path("description").asText("");
        int retry = root == null ? 0 : root.path("parameters").path("retry_after").asInt(0);
        throw fail(method, "HTTP " + status + (desc.isBlank() ? "" : " " + clean(desc)), status, retry);
    }

    private String clean(String desc) {
        String s = token.isEmpty() ? desc : desc.replace(token, "***");
        return s.length() <= MAX_DESCRIPTION_CHARS ? s : s.substring(0, MAX_DESCRIPTION_CHARS) + "…";
    }

    private static TelegramApiException fail(String method, String what, int status, int retryAfter) {
        return new TelegramApiException("Telegram " + method + " 실패: " + what, status, retryAfter);
    }

    /**
     * https 이거나 시험용 loopback http 만 허용(토큰이 평문으로 나가지 않게). userinfo·쿼리·프래그먼트가 있는 주소는 거부한다
     * (토큰 경로를 붙일 때 의미가 바뀌거나 자격증명이 섞이는 것을 막는다).
     */
    static boolean isSafeBase(String base) {
        try {
            URI u = URI.create(base);
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            if (host.isEmpty() || u.getRawUserInfo() != null || u.getRawQuery() != null || u.getRawFragment() != null) {
                return false;
            }
            return "https".equals(scheme) || ("http".equals(scheme) && ("localhost".equals(host) || "127.0.0.1".equals(host)));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}

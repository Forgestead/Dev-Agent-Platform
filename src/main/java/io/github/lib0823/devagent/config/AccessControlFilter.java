package io.github.lib0823.devagent.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 이 서버를 브라우저의 다른 사이트로부터 지키는 공통 관문 둘. 컨트롤러마다 따로 확인하지 않는다.
 * <ul>
 *   <li><b>Host 확인(모든 요청)</b>: 주소의 호스트가 이 PC(localhost·127.0.0.1)·access.allowed-origins 의 호스트·access.allowed-hosts 가
 *       아니면 403. 다른 사이트가 자기 도메인을 127.0.0.1 로 돌려 같은 출처인 척 API 를 읽어 가는 수법(DNS rebinding)을 막는다 —
 *       파일 내용·폴더 구조를 돌려주는 GET(작업 공간)이 있으므로 필요하다. Host 머리글이 없으면(HTTP/1.0 도구) 통과.</li>
 *   <li><b>Origin 확인(상태를 바꾸는 요청 — GET·HEAD·OPTIONS 외 전부, 경로 무관, FR-104)</b>: Origin 이 있으면 루프백(이 서버 포트)
 *       또는 access.allowed-origins 와 정확히 일치해야 하고, 아니면 403. Origin 이 없으면(curl 등 로컬 도구) 통과.</li>
 * </ul>
 */
@Component
public class AccessControlFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AccessControlFilter.class);
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");
    private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]", "::1");
    private static final String REJECT_BODY = "{\"ok\":false,\"result\":\"이 화면에서만 요청할 수 있습니다.\"}";
    private static final String REJECT_HOST_BODY = "{\"ok\":false,\"result\":\"이 주소로는 접속할 수 없습니다(허용되지 않은 호스트).\"}";

    private final List<String> allowedOrigins;
    private final Set<String> allowedHosts;
    private final int serverPort;

    /** serverPort 는 설정값을 쓴다 — 요청의 Host 헤더에서 읽으면 신뢰하는 루프백 Origin 이 요청에 따라 달라진다. */
    public AccessControlFilter(AccessProperties props, @Value("${server.port:8777}") int serverPort) {
        this.allowedOrigins = props.allowedOriginList();
        this.allowedHosts = new HashSet<>(props.allowedHostList());
        this.serverPort = serverPort;
    }

    /**
     * 경로로 거르지 않는다. 필터가 보는 원문 URI 와 Spring MVC 가 매칭하는 경로가 달라서
     * ({@code /api;x/…}, {@code /%61pi/…} 는 컨트롤러에 닿는다) 경로 조건은 우회된다.
     */
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!hostAllowed(req.getHeader("Host"), allowedHosts)) {
            log.warn("허용되지 않은 호스트로 온 요청을 거부했습니다: {} {}", req.getMethod(), req.getRequestURI());
            reject(res, REJECT_HOST_BODY);
            return;
        }
        if (SAFE_METHODS.contains(req.getMethod().toUpperCase(Locale.ROOT))) {
            chain.doFilter(req, res);
            return;
        }
        String origin = req.getHeader("Origin");
        if (origin == null || origin.isBlank() || isTrusted(origin)) {
            chain.doFilter(req, res);
            return;
        }
        // 헤더 값·본문은 남기지 않는다(메서드와 경로만).
        log.warn("신뢰하지 않는 Origin 의 상태 변경 요청을 거부했습니다: {} {}", req.getMethod(), req.getRequestURI());
        reject(res, REJECT_BODY);
    }

    /**
     * 이 서버의 화면(브라우저)이 보낸 요청인가: Origin 이 있다. 상태를 바꾸는 요청은 이 필터가 신뢰하지 않는 Origin 을 이미 걸렀으므로
     * Origin 이 있으면 화면이다. Origin 이 없는 요청(curl 등 로컬 도구)까지 막아야 하는 호출 — 에이전트 세션이 로컬 API 로 스스로 부르면
     * 안 되는 것(작업 공간 실행 전 확인의 허용/거부) — 에 쓴다. 브라우저는 POST 에 항상 Origin 을 붙인다.
     */
    public static boolean fromPage(HttpServletRequest req) {
        String origin = req.getHeader("Origin");
        return origin != null && !origin.isBlank();
    }

    /** Host 머리글의 호스트 이름(포트 제외)이 이 PC 이거나 허용 목록에 있는가. 머리글이 없으면 통과. */
    static boolean hostAllowed(String host, Set<String> extra) {
        if (host == null || host.isBlank()) {
            return true;
        }
        String h = host.strip().toLowerCase(Locale.ROOT);
        if (h.startsWith("[")) {
            int end = h.indexOf(']');
            h = end > 0 ? h.substring(0, end + 1) : h;
        } else {
            int colon = h.lastIndexOf(':');
            if (colon > 0) {
                h = h.substring(0, colon);
            }
        }
        return LOCAL_HOSTS.contains(h) || (extra != null && extra.contains(h));
    }

    private static void reject(HttpServletResponse res, String body) throws IOException {
        res.setStatus(HttpServletResponse.SC_FORBIDDEN);
        res.setContentType("application/json");
        res.setCharacterEncoding(StandardCharsets.UTF_8.name());
        res.getWriter().write(body);
    }

    private boolean isTrusted(String origin) {
        String self = ":" + serverPort;
        return origin.equals("http://127.0.0.1" + self)
                || origin.equals("http://localhost" + self)
                || allowedOrigins.contains(origin);
    }
}

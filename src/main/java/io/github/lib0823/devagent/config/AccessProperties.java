package io.github.lib0823.devagent.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * 접근 제어 설정 (prefix: access).
 * allowedOrigins 는 루프백 외에 상태 변경 요청을 허용할 Origin 목록(쉼표 구분, 정확히 일치).
 * 예: {@code https://<MagicDNS 이름>:8443}. 비우면 루프백 Origin 만 허용한다.
 * allowedHosts 는 이 PC(localhost·127.0.0.1) 외에 받아 줄 Host 이름(쉼표 구분, 포트 제외). allowedOrigins 의 호스트는 적지 않아도 받는다.
 */
@ConfigurationProperties(prefix = "access")
public record AccessProperties(String allowedOrigins, String allowedHosts) {

    /** 쉼표로 나눈 허용 Origin(공백·빈 항목 제외). */
    public List<String> allowedOriginList() {
        return split(allowedOrigins);
    }

    /** 받아 줄 추가 Host 이름(소문자): allowed-hosts + allowed-origins 각 항목의 호스트. */
    public List<String> allowedHostList() {
        List<String> out = new java.util.ArrayList<>(split(allowedHosts).stream().map(s -> s.toLowerCase(Locale.ROOT)).toList());
        for (String o : allowedOriginList()) {
            try {
                String h = URI.create(o).getHost();
                if (h != null && !h.isBlank()) {
                    out.add(h.toLowerCase(Locale.ROOT));
                }
            } catch (IllegalArgumentException ignore) {
                // 잘못 적은 Origin 은 Host 허용에 쓰지 않는다(Origin 확인에서는 그대로 정확히 일치 비교)
            }
        }
        return List.copyOf(out);
    }

    private static List<String> split(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return Arrays.stream(csv.split(","))
                .map(String::strip)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}

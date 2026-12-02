package io.github.lib0823.devagent.config;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-038 ①②: 설정 record 가 문자열로 찍혀도 GitHub 토큰이 새지 않는다(가짜 토큰으로 단언). */
class GitHubPropertiesTest {

    private static final String TOKEN = "ghp_FAKE-token-for-tests-0000";   // 시험용 가짜 값

    @Test
    void tc038_1_toStringMasksTokenButKeepsOtherFields() {
        String s = new GitHubProperties(TOKEN, "http://127.0.0.1:9", false).toString();
        assertFalse(s.contains("FAKE-token") || s.contains(TOKEN), s);
        assertTrue(s.contains("token=***") && s.contains("apiUrl=http://127.0.0.1:9") && s.contains("trustedAuthorsOnly=false"), s);
    }

    @Test
    void tc038_2_toStringShowsEmptyTokenAsEmpty() {
        assertTrue(new GitHubProperties("", "u", true).toString().contains("token=,"));
        assertTrue(new GitHubProperties(null, "u", true).toString().contains("token=,"));
        assertTrue(new GitHubProperties("  ", "u", true).toString().contains("token=,"));
    }
}

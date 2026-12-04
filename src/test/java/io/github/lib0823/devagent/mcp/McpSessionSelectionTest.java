package io.github.lib0823.devagent.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.lib0823.devagent.config.IssueProperties;
import io.github.lib0823.devagent.config.McpProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 세션에 실을 MCP 고르기(작업 공간): 기본은 에이전트 설정대로 전부, 고른 목록이 있으면 그 서버만. */
class McpSessionSelectionTest {

    @TempDir
    Path workDir;

    private static McpServer http(String name, boolean enabled) {
        McpServer s = new McpServer();
        s.setName(name);
        s.setType("http");
        s.setUrl("http://localhost:9/" + name);
        s.setEnabled(enabled);
        s.setDescription(name + " 서버");
        return s;
    }

    private McpConfigService service(boolean agentEnabled, McpServer... servers) {
        IssueProperties issueProps = mock(IssueProperties.class);
        when(issueProps.workDir()).thenReturn(workDir.toString());
        McpServerMapper mapper = mock(McpServerMapper.class);
        when(mapper.findAll()).thenReturn(List.of(servers));
        McpConfigService svc = new McpConfigService(new McpProperties(true, agentEnabled), issueProps, mapper, null);
        svc.init();
        return svc;
    }

    @Test
    void defaultFollowsAgentSetting() {
        assertNotNull(service(true, http("jira", true)).forSession(null));
        assertNull(service(false, http("jira", true)).forSession(null), "agent-enabled=false 면 기본 세션에는 싣지 않는다");
    }

    @Test
    void pickedSubsetGetsItsOwnConfigToolsAndHint() throws Exception {
        McpConfigService svc = service(false, http("jira", true), http("wiki", true), http("off", false));

        McpConfigService.Selection sel = svc.forSession(List.of("wiki", "off", "nope"));

        assertNotNull(sel, "agent-enabled 와 무관하게 고른 서버는 싣는다");
        assertNotEquals(svc.configPath(), sel.config());
        JsonNode servers = new ObjectMapper().readTree(Files.readString(sel.config())).path("mcpServers");
        assertEquals(1, servers.size());
        assertTrue(servers.has("wiki"), "꺼 둔 서버·없는 이름은 빠진다");
        assertEquals(List.of("mcp__wiki"), sel.tools());
        assertTrue(sel.usageHint().contains("wiki"));
        assertFalse(sel.usageHint().contains("jira"));
    }

    @Test
    void pickingAllReusesSharedConfigAndEmptyPicksNothing() {
        McpConfigService svc = service(false, http("jira", true), http("wiki", true));
        assertEquals(svc.configPath(), svc.forSession(List.of("jira", "wiki")).config());
        assertNull(svc.forSession(List.of()));
    }
}

package io.github.lib0823.devagent.agent.claude;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.lib0823.devagent.agent.CodingAgent;
import io.github.lib0823.devagent.agent.CodingAgent.Stage;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClaudeCliAgentTest {

    private static final ObjectMapper M = new ObjectMapper();
    private static final Path CWD = Path.of("C:/work/repo").toAbsolutePath();

    private static JsonNode json(String s) throws Exception {
        return M.readTree(s.replace('\'', '"'));
    }

    @Test
    void verifyStageGetsReadOnlyReviewerNote() {
        String note = ClaudeCliAgent.stageNote(Stage.VERIFY);
        assertTrue(note.contains("독립 리뷰어"));
        assertTrue(note.contains("파일을 수정하지 말고"));
    }

    @Test
    void nonVerifyStagesGetNoReviewerNote() {
        assertEquals("", ClaudeCliAgent.stageNote(Stage.FIX));
        assertEquals("", ClaudeCliAgent.stageNote(Stage.ANALYZE));
    }

    @Test
    void describeToolRelativizesPathsUnderCwd() throws Exception {
        String abs = CWD.resolve("src/main/A.java").toString().replace("\\", "\\\\");
        assertEquals("Read src/main/A.java",
                ClaudeCliAgent.describeTool("Read", json("{'file_path':'" + abs + "'}"), CWD));
        assertEquals("Edit other/B.java",
                ClaudeCliAgent.describeTool("Edit", json("{'file_path':'other/B.java'}"), CWD));
    }

    @Test
    void describeToolSummarizesBashAndGrep() throws Exception {
        assertEquals("Bash gradlew test --tests Foo",
                ClaudeCliAgent.describeTool("Bash", json("{'command':'gradlew test --tests Foo'}"), CWD));
        assertEquals("Grep /userMetric/ in src",
                ClaudeCliAgent.describeTool("Grep", json("{'pattern':'userMetric','path':'src'}"), CWD));
        assertEquals("Glob **/*.java",
                ClaudeCliAgent.describeTool("Glob", json("{'pattern':'**/*.java'}"), CWD));
    }

    @Test
    void describeToolTruncatesLongCommands() throws Exception {
        String cmd = "echo " + "x".repeat(500);
        String d = ClaudeCliAgent.describeTool("Bash", json("{'command':'" + cmd + "'}"), CWD);
        assertTrue(d.length() < 240, d);
        assertTrue(d.endsWith("…"), d);
    }

    // ── 작업 공간 권한 방식 ─────────────────────────────

    @Test
    void permissionModeFollowsWorkspaceSetting() {
        assertEquals("acceptEdits", ClaudeCliAgent.permissionMode(null, false));            // 이슈·리서치·플랫폼 관리
        assertEquals("bypassPermissions", ClaudeCliAgent.permissionMode(CodingAgent.Permission.BYPASS, false));
        assertEquals("manual", ClaudeCliAgent.permissionMode(CodingAgent.Permission.ASK, true));
        assertEquals("acceptEdits", ClaudeCliAgent.permissionMode(CodingAgent.Permission.ASK, false)); // 확인 도구가 없으면 기본으로
    }

    /** 확인 후 실행이면 고른 MCP 도구도 허용 목록에 넣지 않는다 — 넣으면 확인 없이 바로 돈다. */
    @Test
    void askModeKeepsMcpToolsOutOfTheAllowList() {
        java.util.List<String> base = java.util.List.of("Read", "Grep", "Glob", "LS");
        java.util.List<String> mcp = java.util.List.of("mcp__postgres", "mcp__k8s");
        assertEquals(base, ClaudeCliAgent.allowList(base, mcp, true));
        assertTrue(ClaudeCliAgent.allowList(base, mcp, false).containsAll(mcp));
        assertEquals(java.util.List.of("mcp__postgres", "mcp__k8s"), ClaudeCliAgent.allowList(null, mcp, false));
    }

    /** 묻지 않고 실행이어도 금지 목록(로컬 API curl·.env 읽기)은 그대로 — 작업 공간은 FIX 단계라 편집은 허용. */
    @Test
    void workspaceSessionKeepsCommonDenyList() {
        java.util.List<String> d = deny(Stage.FIX, false);
        assertTrue(d.contains("Bash(curl:*)"), d.toString());
        assertTrue(d.contains("Read(**/.env)"), d.toString());
        assertTrue(EDIT_TOOL_NAMES.stream().noneMatch(d::contains), d.toString());
    }

    // ── T-023: --disallowedTools 조립 ─────────────────────────────

    private static java.util.List<String> deny(Stage stage, boolean maintain) {
        return ClaudeCliAgent.disallowedTools(stage, maintain, true, true);
    }

    private static final java.util.List<String> EDIT_TOOL_NAMES =
            java.util.List.of("Edit", "Write", "MultiEdit", "NotebookEdit");

    @Test
    void t023VerifyStageDeniesEditTools() {
        java.util.List<String> d = deny(Stage.VERIFY, false);
        assertTrue(d.containsAll(EDIT_TOOL_NAMES), d.toString());
    }

    // ── T-024: 읽기 전용 세션 편집 금지, 관리 세션 금지 경로 ─────────

    @Test
    void t024AnalyzeStageDeniesEditTools() {
        assertTrue(deny(Stage.ANALYZE, false).containsAll(EDIT_TOOL_NAMES));
    }

    @Test
    void t024FixAndMaintainSessionsKeepEditTools() {
        for (String tool : EDIT_TOOL_NAMES) {
            assertTrue(!deny(Stage.FIX, false).contains(tool), tool);
            assertTrue(!deny(Stage.FIX, true).contains(tool), tool);
        }
    }

    @Test
    void t024MaintainDeniesCredentialWideningApisOnly() {
        java.util.List<String> d = deny(Stage.FIX, true);
        for (String api : java.util.List.of("api/mcp-servers", "api/agent-subagents", "api/agent-teams",
                "api/agent-models", "api/issues-projects", "api/issues-repos")) {
            assertTrue(d.contains("Bash(curl *" + api + "*)"), api + " " + d);
        }
        assertTrue(d.stream().noneMatch(p -> p.contains("api/skills") || p.contains("api/system/status")), d.toString());
    }

    @Test
    void tc026MaintainDenyPatternCoversProjectsSetEndpoint() {
        // 금지 패턴은 부분 문자열("curl *api/issues-projects*")이라 하위 경로 set 도 덮는다
        java.util.List<String> d = deny(Stage.FIX, true);
        String pattern = d.stream().filter(p -> p.contains("api/issues-projects")).findFirst().orElseThrow();
        String needle = pattern.substring(pattern.indexOf("*api/") + 1, pattern.lastIndexOf('*'));
        assertTrue("curl -s -X POST http://localhost:8777/api/issues-projects/set -d path=a/b".contains(needle), pattern);
    }

    @Test
    void tc030_6MaintainDenyPatternCoversIssuesStartAndIssuesList() {
        java.util.List<String> d = deny(Stage.FIX, true);
        for (String api : java.util.List.of("api/issues-start", "api/issues-list")) {
            String pattern = d.stream().filter(p -> p.contains(api)).findFirst().orElseThrow();
            String needle = pattern.substring(pattern.indexOf("*api/") + 1, pattern.lastIndexOf('*'));
            assertTrue(("curl -s -X POST http://localhost:8777/" + api + " -d project=a/b").contains(needle), pattern);
        }
    }

    /** 작업 공간 API 는 통째로 막는다: 허용/거부·접수·되돌리기뿐 아니라 등록 수정(확인 후 → 바로 실행, MCP 추가)도 다음 세션의 권한을 넓힌다. */
    @Test
    void maintainDeniesTheWholeWorkspaceApi() {
        java.util.List<String> d = deny(Stage.FIX, true);
        String pattern = d.stream().filter(p -> p.contains("api/workspaces")).findFirst().orElseThrow();
        String needle = pattern.substring(pattern.indexOf("*api/") + 1, pattern.lastIndexOf('*'));
        for (String cmd : java.util.List.of(
                "curl -s -X POST http://127.0.0.1:8777/api/workspaces -d id=2 -d mode=bypass",
                "curl -s -X POST http://127.0.0.1:8777/api/workspaces/2/delete",
                "curl -s -X POST http://127.0.0.1:8777/api/workspaces/approvals/7 -d allow=true",
                "curl -s -X POST http://127.0.0.1:8777/api/workspaces/turns/3/revert")) {
            assertTrue(cmd.contains(needle), cmd);
        }
        assertTrue(!deny(Stage.FIX, false).contains(pattern), "플랫폼 관리가 아닌 세션은 curl 자체가 막혀 있다");
    }

    @Test
    void t023NonMaintainSessionsDenyCurlAndWget() {
        for (Stage s : Stage.values()) {
            java.util.List<String> d = deny(s, false);
            assertTrue(d.contains("Bash(curl:*)"), s + " " + d);
            assertTrue(d.contains("Bash(wget:*)"), s + " " + d);
        }
    }

    @Test
    void t023MaintainDoesNotDenyAllCurlButDeniesStateChangingApis() {
        java.util.List<String> d = deny(Stage.FIX, true);
        assertTrue(!d.contains("Bash(curl:*)"));
        assertTrue(!d.contains("Bash(wget:*)"));
        for (String api : java.util.List.of("api/maintain", "api/system/restart", "api/system/shutdown",
                "api/system/import", "api/issues-reply", "api/issues-create", "api/issues-command")) {
            assertTrue(d.contains("Bash(curl *" + api + "*)"), api + " " + d);
        }
        // 스킬 등록·삭제와 상태 조회는 막히지 않는다
        assertTrue(d.stream().noneMatch(p -> p.contains("api/skills") || p.contains("api/system/status")), d.toString());
    }

    @Test
    void t023AllSessionsDenyEnvFileReadsButNotExamples() {
        for (Stage s : Stage.values()) {
            for (boolean maintain : new boolean[]{false, true}) {
                java.util.List<String> d = deny(s, maintain);
                assertTrue(d.contains("Read(./.env)"), d.toString());
                assertTrue(d.contains("Read(**/.env)"), d.toString());
                assertTrue(d.contains("Read(//**/.env)"), d.toString());
                assertTrue(d.contains("Bash(cat *.env)"), d.toString());
                assertTrue(d.contains("Bash(grep *.env *)"), d.toString());
                assertTrue(d.stream().noneMatch(p -> p.contains("example") || p.contains("template")), d.toString());
            }
        }
    }

    @Test
    void t023ExistingDenialsArePreserved() {
        java.util.List<String> d = deny(Stage.FIX, true);
        assertTrue(d.contains("PowerShell"));
        assertTrue(d.contains("Bash(git push:*)"));
        assertTrue(!deny(Stage.FIX, false).contains("Bash(git push:*)"));
        assertTrue(!d.contains("Agent"));
        java.util.List<String> off = ClaudeCliAgent.disallowedTools(Stage.FIX, false, false, false);
        assertTrue(off.containsAll(java.util.List.of("Agent", "Task", "SendMessage", "TeamCreate", "TeamDelete")));
    }
}

package io.github.lib0823.devagent.issue;

import io.github.lib0823.devagent.admin.SettingService;
import io.github.lib0823.devagent.agent.CodingAgent;
import io.github.lib0823.devagent.config.IssueProperties;
import io.github.lib0823.devagent.llm.UsageService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.lang.reflect.Method;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * TC-037(T-039): 메신저 `이슈 중단`·대시보드 중단이 대기열(NEW·PREPARING·READY) 세션도 멈춘다.
 * 상태 저장소는 조건부 갱신(claimState·updateIf)을 흉내 내는 메모리 가짜이고, Claude·git·알림은 목이다. 동시 처리 2.
 */
class AbortQueuedSessionTest {

    private final Map<Long, IssueSession> store = new ConcurrentSkipListMap<>();
    private final IssueProperties props = mock(IssueProperties.class, RETURNS_DEEP_STUBS);
    private final IssueSessionMapper sessions = mock(IssueSessionMapper.class);
    private final IssueEventBus events = mock(IssueEventBus.class);
    private final IssueNotifier notifier = mock(IssueNotifier.class);
    private final CodingAgent agent = mock(CodingAgent.class);
    private final GitRunner git = mock(GitRunner.class);
    private final UsageService usage = mock(UsageService.class);
    private final GitHubClient github = mock(GitHubClient.class);
    private final IssueProjects projects = mock(IssueProjects.class);
    private final SettingService settings = mock(SettingService.class, RETURNS_DEEP_STUBS);
    private IssueAgentService service;

    @TempDir
    Path tmp;

    @BeforeEach
    void setUp() {
        when(props.enabled()).thenReturn(true);
        when(props.concurrencyOr()).thenReturn(2);
        wireStore();
        when(git.sessionDir(anyString(), anyLong())).thenReturn(tmp);
        when(git.repoDir(anyString())).thenReturn(tmp);
        service = new IssueAgentService(props, github, git, agent, sessions, null, null, settings, events, null,
                mock(IssueReferences.class), projects, notifier, mock(IssuePrompts.class), usage, 8777);
    }

    @AfterEach
    void tearDown() {
        service.shutdown();
    }

    // ---------------------------------------------------------------- 메모리 저장소

    private static IssueSession copy(IssueSession o) {
        IssueSession c = new IssueSession();
        c.setId(o.getId());
        c.setProjectPath(o.getProjectPath());
        c.setIssueNumber(o.getIssueNumber());
        c.setIssueTitle(o.getIssueTitle());
        c.setState(o.getState());
        c.setClaudeSessionId(o.getClaudeSessionId());
        c.setDesignText(o.getDesignText());
        c.setLastError(o.getLastError());
        return c;
    }

    private IssueSession add(long id, String path, long iid, String state, String claudeSession) {
        IssueSession s = new IssueSession();
        s.setId(id);
        s.setProjectPath(path);
        s.setIssueNumber(iid);
        s.setIssueTitle("title " + id);
        s.setState(state);
        s.setClaudeSessionId(claudeSession);
        store.put(id, s);
        return s;
    }

    private IssueSession first(String... states) {
        List<String> in = List.of(states);
        return store.values().stream().filter(s -> in.contains(s.getState())).findFirst().map(AbortQueuedSessionTest::copy).orElse(null);
    }

    private List<IssueSession> all(boolean includeQueued) {
        return store.values().stream().filter(s -> !List.of("DONE", "ABORTED", "FAILED").contains(s.getState()))
                .filter(s -> includeQueued || !List.of("NEW", "PREPARING", "READY").contains(s.getState()))
                .map(AbortQueuedSessionTest::copy).toList();
    }

    private void wireStore() {
        when(sessions.find(anyLong())).thenAnswer(inv -> {
            IssueSession s = store.get(inv.<Long>getArgument(0));
            return s == null ? null : copy(s);
        });
        when(sessions.findByIssue(anyString(), anyLong())).thenAnswer(inv -> store.values().stream()
                .filter(s -> s.getProjectPath().equals(inv.getArgument(0)) && s.getIssueNumber() == inv.<Long>getArgument(1))
                .findFirst().map(AbortQueuedSessionTest::copy).orElse(null));
        when(sessions.findAbortable()).thenAnswer(inv -> all(true));
        when(sessions.findActiveAll()).thenAnswer(inv -> all(false));
        when(sessions.findReady()).thenAnswer(inv -> first("READY"));
        when(sessions.findPreparing()).thenAnswer(inv -> first("PREPARING"));
        when(sessions.findNextNew()).thenAnswer(inv -> first("NEW"));
        when(sessions.claimState(anyLong(), anyString(), anyString())).thenAnswer(inv -> {
            synchronized (store) {
                IssueSession s = store.get(inv.<Long>getArgument(0));
                if (s == null || !s.getState().equals(inv.getArgument(1))) {
                    return 0;
                }
                s.setState(inv.getArgument(2));
                return 1;
            }
        });
        when(sessions.updateIf(any(), anyString())).thenAnswer(inv -> {
            synchronized (store) {
                IssueSession n = inv.getArgument(0);
                IssueSession s = store.get(n.getId());
                if (s == null || !s.getState().equals(inv.getArgument(1))) {
                    return 0;
                }
                store.put(n.getId(), copy(n));
                return 1;
            }
        });
        when(sessions.update(any())).thenAnswer(inv -> {
            synchronized (store) {
                IssueSession n = inv.getArgument(0);
                store.put(n.getId(), copy(n));
                return 1;
            }
        });
        when(sessions.restartIfFinished(anyLong(), anyString())).thenAnswer(inv -> {
            synchronized (store) {
                IssueSession s = store.get(inv.<Long>getArgument(0));
                if (s == null || !List.of("DONE", "ABORTED", "FAILED").contains(s.getState())) {
                    return 0;
                }
                s.setState(IssueSession.NEW);
                return 1;
            }
        });
    }

    private String state(long id) {
        return store.get(id).getState();
    }

    private void awaitState(long id, String expected) throws InterruptedException {
        for (int i = 0; i < 100 && !expected.equals(state(id)); i++) {
            Thread.sleep(50);
        }
        assertEquals(expected, state(id));
    }

    private void assertAbortedWithNotice(long id, String from, IssueSession ref) {
        assertEquals(IssueSession.ABORTED, state(id));
        verify(events).emit(id, IssueEvent.STATE, from + " → ABORTED", IssueSession.ABORTED);
        verify(git, times(1)).cleanup(ref.getProjectPath(), ref.getIssueNumber());
        verify(notifier, times(1)).sendSelf(contains("중단됨 " + ref.ref()));
        verify(notifier).sendSelf(contains("다시 시작: 이슈 " + ref.ref()));
    }

    // ---------------------------------------------------------------- TC-037

    @Test
    void tc037_1_singleNewSessionIsAbortedByCommand() {
        IssueSession s = add(1, "acme/shop", 1, IssueSession.NEW, null);

        String out = service.command("중단");

        assertTrue(out.contains("중단 요청을 접수"));
        assertAbortedWithNotice(1, "NEW", s);
        assertEquals("사용자 요청", store.get(1L).getLastError());
        verify(agent, never()).kill(any());
    }

    @Test
    void tc037_2_singleReadySessionIsAbortedByCommand() {
        IssueSession s = add(2, "acme/shop", 2, IssueSession.READY, null);

        service.command("중단");

        assertAbortedWithNotice(2, "READY", s);
    }

    @Test
    void tc037_3_preparingAbortKillsPreAnalysisAndLateResultDoesNotOverwrite() throws Exception {
        PreRun run = startPreAnalysis(3);

        service.command("중단 acme/shop#3");

        verify(agent, times(1)).kill(run.sessionId.get());
        assertEquals(IssueSession.ABORTED, state(3));
        run.finishSuccessfully();                      // 프로세스가 이미 끝난 뒤 늦게 성공 결과가 도착
        run.thread.join(5000);

        assertEquals(IssueSession.ABORTED, state(3));  // READY 로 덮이지 않는다
        verify(events).emit(3L, IssueEvent.STATE, "PREPARING → ABORTED", IssueSession.ABORTED);
        verify(events, never()).emit(3L, IssueEvent.STATE, "PREPARING → READY", IssueSession.READY);
        verify(notifier, never()).sendSelf(contains("선분석 완료"));
        verify(notifier, never()).sendSelf(contains("실패"));
        verify(git, times(2)).cleanup("acme/shop", 3L);   // 즉시 중단 1회 + 늦게 끝난 선분석의 잔여 정리 1회
    }

    @Test
    void tc037_3_preparingAbortWhenKillStopsProcessDoesNotFailOrNotify() throws Exception {
        PreRun run = startPreAnalysis(4);
        run.failOnKill = true;

        service.command("중단 #4");
        run.thread.join(5000);

        assertEquals(IssueSession.ABORTED, state(4));
        verify(agent, times(1)).kill(run.sessionId.get());
        verify(notifier, never()).sendSelf(contains("실패"));
        verify(notifier, times(1)).sendSelf(contains("중단됨"));
        verify(events, never()).emit(eq(4L), eq(IssueEvent.STATE), contains("FAILED"), any());
    }

    @Test
    void tc037_4_workingPlusNewWithoutArgAbortsNothingAndListsBoth() {
        add(5, "acme/shop", 5, IssueSession.FIXING, "claude-5");
        add(6, "acme/api", 6, IssueSession.NEW, null);

        String out = service.command("중단");

        assertTrue(out.contains("지정"));
        assertTrue(out.contains("acme/shop#5 (수정 중)"));
        assertTrue(out.contains("acme/api#6 (대기열)"));
        assertEquals(IssueSession.FIXING, state(5));
        assertEquals(IssueSession.NEW, state(6));
        verify(agent, never()).kill(any());
        verify(notifier, never()).sendSelf(anyString());
    }

    @Test
    void tc037_5_abortWithRefTargetsOnlyTheNewSession() {
        add(5, "acme/shop", 5, IssueSession.FIXING, "claude-5");
        IssueSession q = add(6, "acme/api", 6, IssueSession.NEW, null);

        service.command("중단 api#6");

        assertAbortedWithNotice(6, "NEW", q);
        assertEquals(IssueSession.FIXING, state(5));
        verify(agent, never()).kill(any());
    }

    @Test
    void tc037_6_newSessionIsAbortedImmediatelyEvenWhenAllWorkersAreBusy() throws Exception {
        add(11, "acme/shop", 11, IssueSession.FIXING, "claude-11");
        add(12, "acme/shop", 12, IssueSession.FIXING, "claude-12");
        IssueSession q = add(13, "acme/api", 13, IssueSession.NEW, null);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch busy = new CountDownLatch(2);
        for (long id : new long[] {11, 12}) {
            submitToWorker(id, () -> {
                busy.countDown();
                await(release);
            });
        }
        assertTrue(busy.await(5, TimeUnit.SECONDS), "워커 2개가 모두 붙잡혀야 한다");
        try {
            service.command("중단 api#13");

            assertAbortedWithNotice(13, "NEW", q);      // 작업이 끝나기 전에 이미 ABORTED
            assertEquals(1, release.getCount());
        } finally {
            release.countDown();
        }
    }

    @Test
    void tc037_7_dashboardAbortSessionUsesTheSameQueuedPath() {
        IssueSession s = add(7, "acme/shop", 7, IssueSession.NEW, null);

        String out = service.abortSession(7);

        assertTrue(out.contains("중단 요청을 접수했습니다."));
        assertAbortedWithNotice(7, "NEW", s);
    }

    @Test
    void tc037_8_abortedQueuedSessionRestartsAsNewAndIsNotAbortTargetAnymore() {
        add(8, "acme/shop", 8, IssueSession.NEW, null);
        service.command("중단");
        assertEquals(IssueSession.ABORTED, state(8));
        when(usage.isLimited()).thenReturn(true);       // 재시작 직후 워커가 NEW 를 집어 가지 않게(시작 보류)
        when(projects.resolveProject(anyString())).thenReturn("acme/shop");
        when(projects.project("acme/shop")).thenReturn(new GitHubClient.Project(1, "acme/shop", "main", "https://x/y.git", "https://x/y", "User"));
        when(github.issue("acme/shop", 8L)).thenReturn(new GitHubClient.Issue(8, "t", "", "https://x", List.of(), "me", "OWNER", "", "open"));
        when(github.requiresTrustedAuthor()).thenReturn(false);

        String out = service.command("acme/shop#8");

        assertTrue(out.contains("큐에 넣었습니다"), out);
        assertEquals(IssueSession.NEW, state(8));
        assertEquals(1, ((List<?>) sessions.findAbortable()).size());
    }

    @Test
    void tc037_9_onlyFinishedSessionsMeansNothingToAbort() {
        add(9, "acme/shop", 9, IssueSession.DONE, null);
        add(10, "acme/shop", 10, IssueSession.ABORTED, null);

        String out = service.command("중단");

        assertEquals("진행 중인 이슈가 없습니다.", out);
        verify(agent, never()).kill(any());
        verify(notifier, never()).sendSelf(anyString());
    }

    @Test
    void tc037_10_singleWorkingSessionKeepsKillAndWorkerAbort() throws Exception {
        add(14, "acme/shop", 14, IssueSession.FIXING, "claude-14");
        when(agent.kill("claude-14")).thenReturn(true);

        String out = service.command("중단");

        assertTrue(out.contains("실행 중이던 작업을 종료합니다"));
        verify(agent, times(1)).kill("claude-14");
        awaitState(14, IssueSession.ABORTED);           // 워커 abort 가 상태를 바꾼다
        verify(events).emit(14L, IssueEvent.STATE, "FIXING → ABORTED", IssueSession.ABORTED);
    }

    @Test
    void tc037_queueStateLabelsAreHumanReadable() {
        assertEquals("대기열", IssueTexts.abortStateLabel(IssueSession.NEW));
        assertEquals("선분석 중", IssueTexts.abortStateLabel(IssueSession.PREPARING));
        assertEquals("선분석 완료", IssueTexts.abortStateLabel(IssueSession.READY));
        assertFalse(IssueTexts.abortStateLabel(IssueSession.DESIGN_WAIT).isBlank());
    }

    // ---------------------------------------------------------------- 재작업 R4 경합 시험 (T-039 반려 R1~R5)

    /** R4 ㉠: 분석 결과가 나온 뒤 작업 유형을 정하는 도중(props.convention 호출 시점)에 즉시 중단 → ABORTED 유지, READY·「선분석 완료」 없음. */
    @Test
    void tc037_r4a_abortWhileApplyingWorkTypeKeepsAbortedAndNeverReady() throws Exception {
        PreRun run = startPreAnalysis(21);
        when(props.convention()).thenAnswer(inv -> {
            service.command("중단 #21");                 // applyWorkType 한가운데에서 중단이 끼어든다
            return new IssueProperties.Convention(List.of());
        });

        run.finishSuccessfully();
        run.thread.join(5000);

        assertEquals(IssueSession.ABORTED, state(21));
        verify(events, never()).emit(21L, IssueEvent.STATE, "PREPARING → READY", IssueSession.READY);
        verify(notifier, never()).sendSelf(contains("선분석 완료"));
        verify(notifier, never()).sendSelf(contains("실패"));
        assertTrue(abortMarks().isEmpty(), "남은 중단 표시가 없어야 한다");
    }

    /** R4 ㉡: requestAbort 가 NEW 로 읽은 직후 선분석이 NEW→PREPARING 을 선점해도 워커 대기 없이 ABORTED. */
    @Test
    void tc037_r4b_abortRetriesWhenPrefetchClaimsNewBetweenReadAndClaim() throws Exception {
        add(31, "acme/shop", 31, IssueSession.FIXING, "claude-31");
        add(32, "acme/shop", 32, IssueSession.FIXING, "claude-32");
        IssueSession q = add(33, "acme/api", 33, IssueSession.NEW, null);
        java.util.concurrent.atomic.AtomicBoolean flip = new java.util.concurrent.atomic.AtomicBoolean(true);
        when(sessions.find(anyLong())).thenAnswer(inv -> {
            long id = inv.<Long>getArgument(0);
            IssueSession s = store.get(id);
            if (s == null) {
                return null;
            }
            IssueSession read = copy(s);
            if (id == 33 && flip.getAndSet(false)) {
                s.setState(IssueSession.PREPARING);     // 읽은 직후 선분석이 선점
            }
            return read;
        });
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch busy = new CountDownLatch(2);
        for (long id : new long[] {31, 32}) {
            submitToWorker(id, () -> {
                busy.countDown();
                await(release);
            });
        }
        assertTrue(busy.await(5, TimeUnit.SECONDS));
        try {
            service.command("중단 api#33");

            assertEquals(IssueSession.ABORTED, state(33));      // 워커가 풀리기 전에 이미 ABORTED
            assertEquals(1, release.getCount());
            verify(events).emit(33L, IssueEvent.STATE, "PREPARING → ABORTED", IssueSession.ABORTED);
            verify(git, times(1)).cleanup(q.getProjectPath(), q.getIssueNumber());
        } finally {
            release.countDown();
        }
    }

    /** R4 ㉢: 세션 id 저장 뒤·프로세스 생성 전에 온 중단 → 프로세스가 뜨자마자(첫 활동) 종료되고 중단 표시가 남지 않는다. */
    @Test
    void tc037_r4c_abortBeforeProcessSpawnKillsRightAfterSpawnAndLeavesNoMark() throws Exception {
        add(41, "acme/shop", 41, IssueSession.NEW, null);
        when(projects.project("acme/shop")).thenReturn(new GitHubClient.Project(1, "acme/shop", "main", "https://x/y.git", "https://x/y", "User"));
        when(github.issue("acme/shop", 41L)).thenReturn(new GitHubClient.Issue(41, "t", "", "https://x", List.of(), "me", "OWNER", "", "open"));
        when(github.requiresTrustedAuthor()).thenReturn(false);
        when(github.issueNotes(anyString(), anyLong(), org.mockito.ArgumentMatchers.anyInt())).thenReturn(new ArrayList<>());
        org.mockito.Mockito.doAnswer(inv -> {
            service.command("중단 #41");                 // 세션 id 는 저장됐고 agent.run(프로세스 생성) 직전
            return null;
        }).when(events).emit(eq(41L), eq(IssueEvent.CLAUDE), contains("▶"), any());
        java.util.concurrent.atomic.AtomicBoolean spawned = new java.util.concurrent.atomic.AtomicBoolean();
        java.util.concurrent.atomic.AtomicInteger killsAfterSpawn = new java.util.concurrent.atomic.AtomicInteger();
        AtomicReference<String> sid = new AtomicReference<>();
        when(agent.kill(anyString())).thenAnswer(inv -> {
            if (spawned.get()) {
                killsAfterSpawn.incrementAndGet();
            }
            return spawned.get();
        });
        when(agent.run(any(), anyString(), anyBoolean(), any(), any(), any(), any(), anyBoolean())).thenAnswer(inv -> {
            sid.set(inv.getArgument(1));
            spawned.set(true);
            CodingAgent.Listener l = inv.getArgument(6);
            l.onActivity(IssueEvent.TEXT, "첫 활동", null);     // 프로세스가 뜬 뒤 첫 스트림 이벤트
            if (killsAfterSpawn.get() > 0) {
                throw new IllegalStateException("claude 프로세스 종료됨");
            }
            return new CodingAgent.Result("## 설계안\n내용", sid.get(), false, 0, 1, 0, 1, 0, 0, 0, 0);
        });
        Method pre = IssueAgentService.class.getDeclaredMethod("preAnalyze", long.class);
        pre.setAccessible(true);

        pre.invoke(service, 41L);

        assertEquals(1, killsAfterSpawn.get(), "뜨자마자 종료해야 한다");
        verify(agent, times(2)).kill(sid.get());          // 중단 시점(프로세스 없음, false) + 뜬 직후(종료)
        assertEquals(IssueSession.ABORTED, state(41));
        verify(notifier, never()).sendSelf(contains("실패"));
        verify(notifier, never()).sendSelf(contains("선분석 완료"));
        assertTrue(abortMarks().isEmpty(), "abortRequested 에 id 가 남지 않아야 한다");
    }

    /** R5: PREPARING 중단으로 선분석이 끝나면(prefetchBusy 해제 뒤) 다음 NEW 의 선분석이 바로 걸린다. */
    @Test
    void tc037_r5_nextPreAnalysisStartsRightAfterPreparingAbort() throws Exception {
        when(props.prefetch()).thenReturn(true);
        add(51, "acme/shop", 51, IssueSession.FIXING, "claude-51");
        add(52, "acme/shop", 52, IssueSession.FIXING, "claude-52");
        PreRun run = prepareRun(53);
        add(54, "acme/shop", 54, IssueSession.NEW, null);
        when(github.issue("acme/shop", 54L)).thenReturn(new GitHubClient.Issue(54, "t", "", "https://x", List.of(), "me", "OWNER", "", "open"));
        Method prefetch = IssueAgentService.class.getDeclaredMethod("prefetchIfPossible");
        prefetch.setAccessible(true);
        prefetch.invoke(service);                       // 53 선분석(prefetch 스레드)
        assertTrue(run.started.await(5, TimeUnit.SECONDS));

        service.command("중단 acme/shop#53");
        run.finishSuccessfully();                       // 중단 호출이 끝난 뒤에야 선분석이 늦게 끝난다 — 이 시점의 후속은 선분석 종료 쪽 몫

        verify(events, org.mockito.Mockito.timeout(5000)).emit(54L, IssueEvent.STATE, "NEW → PREPARING", IssueSession.PREPARING);
    }

    // ---------------------------------------------------------------- 도우미

    @SuppressWarnings("unchecked")
    private java.util.Set<Long> abortMarks() throws Exception {
        java.lang.reflect.Field f = IssueAgentService.class.getDeclaredField("abortRequested");
        f.setAccessible(true);
        return (java.util.Set<Long>) f.get(service);
    }

    private static void await(CountDownLatch latch) {
        try {
            latch.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void submitToWorker(long id, Runnable task) throws Exception {
        Method m = IssueAgentService.class.getDeclaredMethod("submit", long.class, Runnable.class);
        m.setAccessible(true);
        m.invoke(service, id, task);
    }

    /** 선분석(preAnalyze)을 별도 스레드에서 돌려 Claude 실행 중(agent.run 대기)에서 멈춘 상태를 만든다. */
    private final class PreRun {
        final AtomicReference<String> sessionId = new AtomicReference<>();
        final CountDownLatch released = new CountDownLatch(1);
        final CountDownLatch started = new CountDownLatch(1);
        volatile boolean failOnKill;
        volatile boolean killed;
        Thread thread;

        void finishSuccessfully() {
            released.countDown();
        }
    }

    private PreRun startPreAnalysis(long id) throws Exception {
        PreRun run = prepareRun(id);
        Method pre = IssueAgentService.class.getDeclaredMethod("preAnalyze", long.class);
        pre.setAccessible(true);
        run.thread = new Thread(() -> {
            try {
                pre.invoke(service, id);
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException(e);
            }
        });
        run.thread.start();
        assertTrue(run.started.await(5, TimeUnit.SECONDS), "선분석 Claude 실행이 시작돼야 한다");
        assertNotNull(run.sessionId.get());
        assertEquals(IssueSession.PREPARING, state(id));
        return run;
    }

    /** NEW 세션을 만들고 Claude 실행 목(agent.run 은 released 까지 대기)을 건다. 선분석 호출은 호출측이 한다. */
    private PreRun prepareRun(long id) {
        add(id, "acme/shop", id, IssueSession.NEW, null);
        PreRun run = new PreRun();
        CountDownLatch started = run.started;
        when(projects.project("acme/shop")).thenReturn(new GitHubClient.Project(1, "acme/shop", "main", "https://x/y.git", "https://x/y", "User"));
        when(github.issue("acme/shop", id)).thenReturn(new GitHubClient.Issue(id, "t", "", "https://x", List.of(), "me", "OWNER", "", "open"));
        when(github.requiresTrustedAuthor()).thenReturn(false);
        when(github.issueNotes(anyString(), anyLong(), org.mockito.ArgumentMatchers.anyInt())).thenReturn(new ArrayList<>());
        when(agent.run(any(), anyString(), anyBoolean(), any(), any(), any(), any(), anyBoolean())).thenAnswer(inv -> {
            run.sessionId.set(inv.getArgument(1));
            started.countDown();
            await(run.released);
            if (run.killed && run.failOnKill) {
                throw new IllegalStateException("claude 프로세스 종료됨");
            }
            return new CodingAgent.Result("## 설계안\n내용", run.sessionId.get(), false, 0, 1, 0, 1, 0, 0, 0, 0);
        });
        when(agent.kill(anyString())).thenAnswer(inv -> {
            run.killed = true;
            if (run.failOnKill) {
                run.released.countDown();               // 프로세스가 죽어 agent.run 이 예외로 돌아온다
            }
            return true;
        });
        return run;
    }
}

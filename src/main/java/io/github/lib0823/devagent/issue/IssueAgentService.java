package io.github.lib0823.devagent.issue;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import io.github.lib0823.devagent.admin.SettingService;
import io.github.lib0823.devagent.agent.CodingAgent;
import io.github.lib0823.devagent.config.IssueProperties;
import io.github.lib0823.devagent.messenger.MessengerService;
import io.github.lib0823.devagent.ops.AlertService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static io.github.lib0823.devagent.issue.IssueTexts.*;

/**
 * GitHub 이슈 수정 에이전트 — 상태기계 + 메신저 대화.
 * <pre>
 * 이슈 스캔(라벨) → NEW 큐 → [ANALYZING] 소스 준비 + 원인분석/설계 → 자기방 전송 → DESIGN_WAIT
 *   ↳ 답변 "진행" → [FIXING] 코드 수정 → 변경 요약 전송 → REVIEW_WAIT
 *   ↳ 답변 "진행" → [PUSHING] 컨벤션 브랜치 커밋·푸시 → 이슈 코멘트·Draft PR → DONE
 *   ↳ 그 외 답변 = 피드백 → 같은 Claude 세션에 이어서 재설계/재수정
 *   ↳ "중단" → ABORTED (작업트리 원복)
 * </pre>
 * 동시에 1건만 진행한다. 긴 작업(분석/수정/푸시)은 단일 워커 스레드에서 실행해 폴러를 막지 않는다.
 * 사용자 확인은 <b>자기방에서만</b> 받는다(그룹방 무시).
 */
@Service
public class IssueAgentService {

    private static final Logger log = LoggerFactory.getLogger(IssueAgentService.class);
    private static final String PFX = "[이슈] ";

    private static final String SELF_REPLY_GUIDE = "자기방 답변은 「진행」「중단」「diff」「상태」「검증」(리뷰 대기에서 수정 없이 검증만 다시) 또는 「피드백: …」 만 인정합니다. 그 외 메시지는 무시합니다(상세 피드백은 대시보드에서).";

    static final Pattern REF = Pattern.compile("([A-Za-z0-9_.\\-/]+)?#(\\d+)");
    static final Pattern URL_REF = Pattern.compile("https?://[^/\\s]+/([A-Za-z0-9_.\\-]+/[A-Za-z0-9_.\\-]+)/issues/(\\d+)");

    private final IssueProperties props;
    private final GitHubClient github;
    private final GitRunner git;
    private final CodingAgent agent;
    private final IssueSessionMapper sessions;
    private final MessengerService client;
    private final AlertService alert;
    private final SettingService settings;
    private final IssueEventBus events;
    private final VerifyService verifier;
    /** 분리한 협력 객체: 참고 저장소 / 대상 프로젝트 / 자기방 알림 / 프롬프트. */
    private final IssueReferences refs;
    private final IssueProjects projectReg;
    private final IssueNotifier notifier;
    private final IssuePrompts prompts;
    /** 검증 중인 세션의 리뷰어 Claude 세션 id(중단 시 함께 종료). */
    private final Map<Long, String> reviewerSessions = new ConcurrentHashMap<>();
    private final io.github.lib0823.devagent.llm.UsageService usage;
    /** 사용량 한도로 멈춰 리뷰 대기에 둔 세션 → 리셋 뒤 자동 재개할 작업("FIX"=수정 이어서, "VERIFY"=검증 다시). 재기동하면 비워지므로 그땐 수동 재개. */
    private final Map<Long, String> limitPaused = new ConcurrentHashMap<>();
    private final int adminPort;

    /** 세션 작업 워커 풀(issue.concurrency 개). 같은 세션의 작업은 단일 워커 때처럼 순서대로 처리되도록 세션별 큐로 직렬화한다. */
    private final ExecutorService worker;
    private final int concurrency;
    /** 지금 워커가 작업 중인 세션 id(답변 수신 차단·대시보드 표시). */
    private final Set<Long> busySessions = ConcurrentHashMap.newKeySet();
    /** 세션별 직렬 실행 체인(같은 세션에 답변이 두 번 들어와도 순서 보장). */
    private final Map<Long, java.util.concurrent.CompletableFuture<Void>> sessionChains = new ConcurrentHashMap<>();
    /** 선분석(prefetch) 전용 워커: 메인 파이프라인이 사용자 확인을 기다리는 동안 다음 이슈를 미리 분석한다. */
    private final ExecutorService prefetchWorker = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "issue-prefetch");
        t.setDaemon(true);
        return t;
    });
    private final AtomicBoolean prefetchBusy = new AtomicBoolean(false);
    /** 중단 요청된 세션(HTTP/스케줄러 스레드가 표시, 워커가 Claude 실패를 중단으로 해석). */
    private final Set<Long> abortRequested = ConcurrentHashMap.newKeySet();
    /** 지금 {@link #preAnalyze} 안에 있는 세션 — 선분석 중단 표시를 남겨도 되는지(끝나는 쪽이 지울 것인지) 판단한다. */
    private final Set<Long> preAnalyzing = ConcurrentHashMap.newKeySet();
    /** 대기열 즉시 중단의 재시도 상한(NEW→PREPARING 선점 같은 경합에서 새 상태로 다시 시도, 무한 반복 방지). */
    private static final int ABORT_QUEUED_ATTEMPTS = 3;
    /** 세션별 마지막 확인 리마인더 시각(메모리; 재기동 시 초기화되어 다시 한 번 알림). */
    private final Map<Long, Long> lastRemindAt = new ConcurrentHashMap<>();
    /** 자기방 무시 안내를 보낸 "세션id:상태" — 대기 단계당 1회만 안내. */
    private final Set<String> guidedStates = ConcurrentHashMap.newKeySet();
    /**
     * 세션별 "확인 대기 세대": 대기 상태(DESIGN_WAIT/REVIEW_WAIT)에 들어갈 때마다 1 올라간다. 답변은 접수 때 세대를 붙잡고
     * handleReply 가 비교한다 — 「피드백」 처리가 끝나 같은 대기 상태로 돌아왔을 때, 그 전에 접수된 「진행」이 사용자가 보지 못한
     * 새 결과를 승인하는 것을 막는다(상태 이름만으로는 구분되지 않는다). 메모리에만 둔다: 재기동하면 처리 중이던 답변도 함께 사라지고,
     * 이후 접수되는 답변은 그때의 값을 붙잡으므로 DB 컬럼 없이도 안전하다.
     */
    private final Map<Long, Long> waitGenerations = new ConcurrentHashMap<>();

    public IssueAgentService(IssueProperties props, GitHubClient github, GitRunner git,
                             CodingAgent agent, IssueSessionMapper sessions,
                             MessengerService client, AlertService alert, SettingService settings, IssueEventBus events, VerifyService verifier,
                             IssueReferences refs, IssueProjects projectReg, IssueNotifier notifier, IssuePrompts prompts,
                             io.github.lib0823.devagent.llm.UsageService usage,
                             @org.springframework.beans.factory.annotation.Value("${server.port:8777}") int adminPort) {
        this.usage = usage;
        this.verifier = verifier;
        this.refs = refs;
        this.projectReg = projectReg;
        this.notifier = notifier;
        this.prompts = prompts;
        this.concurrency = props.concurrencyOr();
        java.util.concurrent.atomic.AtomicInteger n = new java.util.concurrent.atomic.AtomicInteger();
        this.worker = Executors.newFixedThreadPool(this.concurrency, r -> {
            Thread t = new Thread(r, "issue-agent-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        });
        this.props = props;
        this.github = github;
        this.git = git;
        this.agent = agent;
        this.sessions = sessions;
        this.client = client;
        this.alert = alert;
        this.settings = settings;
        this.events = events;
        this.adminPort = adminPort;
    }

    @PostConstruct
    void init() {
        projectReg.setOnAdded(() -> submit(this::scan));   // 대상 프로젝트가 추가되면 바로 스캔
        if (!props.enabled()) {
            log.info("GitHub 이슈 에이전트 비활성(issue.enabled=false)");
            return;
        }
        sessions.ensureTable();
        sessions.ensureColumns();
        events.ensureTable();
        // 재기동 시 작업 중(ANALYZING/FIXING/VERIFYING/PUSHING)이던 세션은 중간 상태를 알 수 없으므로 실패 처리 → 재시작 가능
        for (IssueSession active : sessions.findActiveAll()) {
            if (!active.isWaiting()) {
                active.setLastError("봇 재기동으로 중단됨(상태 " + active.getState() + ")");
                events.emit(active.getId(), IssueEvent.ERROR, "봇 재기동으로 중단됨 (상태 " + active.getState() + ")");
                transition(active, IssueSession.FAILED);
                log.warn("이슈 세션 {} 재기동으로 FAILED 처리", active.ref());
                git.cleanup(active.getProjectPath(), active.getIssueNumber());
            } else {
                events.emit(active.getId(), IssueEvent.INFO, "봇 재기동 — 대기 상태 유지, 답변을 계속 받습니다");
            }
        }
        // 선분석 중이던 세션은 아직 사용자에게 보여준 게 없으므로 조용히 NEW 로 되돌린다
        IssueSession preparing = sessions.findPreparing();
        if (preparing != null) {
            git.cleanup(preparing.getProjectPath(), preparing.getIssueNumber());
            events.emit(preparing.getId(), IssueEvent.INFO, "봇 재기동 — 선분석 중단, 큐로 복귀");
            transition(preparing, IssueSession.NEW);
        }
        log.info("GitHub 이슈 에이전트 활성 — projects={} label={} prefetch={}", projectReg.projects(), props.label(), props.prefetch());
    }

    @PreDestroy
    void shutdown() {
        worker.shutdownNow();
        prefetchWorker.shutdownNow();
    }

    public boolean enabled() {
        return props.enabled();
    }

    // ---------------------------------------------------------------- 폴링 진입점

    /** 라벨 이슈 스캔 → NEW 세션 등록 → 유휴면 다음 건 시작. */
    public int scan() {
        if (!props.enabled() || projectReg.projects() == null) {
            return 0;
        }
        if (!hasScanLabel(props.label())) {
            log.warn("스캔 라벨(ISSUE_LABEL)이 비어 있어 이슈를 처리하지 않습니다 — 설치 점검(Doctor)에서 고치는 방법을 확인하세요");
            return 0;
        }
        int added = 0;
        for (String path : projectReg.projects()) {
            if (path == null || path.isBlank()) {
                continue;
            }
            try {
                GitHubClient.Project p = projectReg.project(path.strip());
                for (GitHubClient.Issue is : github.openIssues(p.path(), props.label())) {
                    if (sessions.findByIssue(p.path(), is.iid()) != null) {
                        continue;
                    }
                    String why = untrustedReason(is);
                    if (why != null) {
                        if (untrustedLogged.add(p.path() + "#" + is.iid())) {        // 2분마다 같은 줄이 반복되지 않게 이슈당 한 번
                            log.warn("이슈 {}#{} 는 처리하지 않습니다: {}", p.path(), is.iid(), why);
                        }
                        continue;
                    }
                    IssueSession s = newSession(p, is);
                    if (sessions.insertIgnore(s) > 0) {
                        added++;
                        events.emit(s.getId(), IssueEvent.INFO, "라벨 '" + props.label() + "' 스캔으로 큐 추가");
                        notifier.sendSelf(PFX + "큐 추가: " + s.ref() + " — " + is.title() + "\n" + is.webUrl());
                    }
                }
            } catch (RuntimeException e) {
                log.warn("GitHub 이슈 스캔 실패 project={}: {}", path, e.toString());
            }
        }
        if (added > 0) {
            log.info("이슈 스캔 — {}건 큐 추가", added);
        }
        startNextIfIdle();
        return added;
    }

    /** 신뢰할 수 없는 작성자라 건너뛴 이슈(이슈당 한 번만 로그). */
    private final java.util.Set<String> untrustedLogged = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /**
     * 이슈 본문 작성자가 저장소 쓰기 관계(OWNER/MEMBER/COLLABORATOR)가 아니면 사유를, 처리해도 되면 null 을 돌려준다.
     * 이슈 본문은 에이전트 프롬프트로 들어가는 외부 입력이라 기본으로 확인한다(github.trusted-authors-only=false 로 끌 수 있음).
     */
    private String untrustedReason(GitHubClient.Issue is) {
        if (!github.requiresTrustedAuthor() || GitHubClient.isTrustedAssociation(is.authorAssociation())) {
            return null;
        }
        return "작성자 " + is.author() + " 의 저장소 관계(" + (is.authorAssociation().isBlank() ? "알 수 없음" : is.authorAssociation())
                + ")가 OWNER/MEMBER/COLLABORATOR 가 아닙니다(github.trusted-authors-only)";
    }

    /** 메신저 명령 라우터가 받은 확인 답변 후보의 처리 결과. */
    public enum ReplyOutcome {
        /** 대기 세션에 전달했다(작업은 워커에서 진행). */
        DELIVERED,
        /** 답변 형식이 아니라 무시했다(대기 단계당 1회 안내는 이미 보냈다). */
        IGNORED,
        /** 대기 세션이 2건 이상인데 세션 참조(repo#n)가 없어 전달하지 않았다(안내는 이미 보냈다). */
        NEEDS_REF,
        /** 답변을 기다리는 세션이 없다 — 호출측(라우터)이 명령 안내를 한다. */
        NO_WAITING
    }

    /**
     * 메신저 명령 라우터가 넘긴 글을 확인 답변으로 전달한다(도착하는 순간 — 대시보드 입력과 같은 {@code handleReply} 진입점).
     * 대기 세션이 1건이면 그 세션으로, 2건 이상이면 글 앞에 세션 참조(#1, shop#1, owner/repo#1)가 있어야 한다.
     * 답변으로 인정하는 것은 명령(진행/승인/중단/diff/상태/검증)과 「피드백: …」 뿐이다 — 스티커·잡담이 설계 피드백으로 소비돼
     * 재설계가 돌았던 부작용(2026-11-10) 방지. 무시·참조 누락 안내는 대기 단계당 1회 여기서 보낸다.
     */
    public ReplyOutcome deliverReply(String text) {
        if (!props.enabled()) {
            return ReplyOutcome.NO_WAITING;
        }
        // 세대는 상태 조회보다 먼저 읽는다 — 나중에 읽으면 "옛 상태 + 새 세대"가 검사를 통과한다
        final Map<Long, Long> generations = Map.copyOf(waitGenerations);
        // 워커가 앞선 답변을 처리하는 중인 세션도 대상이다: 세션별 직렬 체인이 순서를 지키고, 그 사이 단계가 바뀌면 handleReply 가 버린다
        List<IssueSession> waiting = sessions.findWaiting();
        if (waiting.isEmpty()) {
            return ReplyOutcome.NO_WAITING;
        }
        String body = text == null ? "" : text.strip();
        IssueSession target = waiting.size() == 1 ? waiting.get(0) : null;
        String rest = body;
        if (waiting.size() > 1) {
            String[] split = splitSessionRef(body, waiting);
            if (split == null) {
                return rejectWithoutTarget(waiting, body);
            }
            target = waiting.stream().filter(w -> w.getId() == Long.parseLong(split[0])).findFirst().orElse(null);
            rest = split[1];
        }
        String accepted = parseSelfReply(rest);
        if (accepted == null || target == null) {
            guideIgnored(waiting.get(0), body);
            return ReplyOutcome.IGNORED;
        }
        dispatchReply(target, accepted, generations.getOrDefault(target.getId(), 0L));
        return ReplyOutcome.DELIVERED;
    }

    /** 대기 세션이 여럿인데 참조가 없는 글: 답변 형식이면 참조를 요청하고, 아니면 무시한다. */
    private ReplyOutcome rejectWithoutTarget(List<IssueSession> waiting, String body) {
        IssueSession first = waiting.get(0);
        if (body.isEmpty() || parseSelfReply(body) == null) {
            guideIgnored(first, body);
            return ReplyOutcome.IGNORED;
        }
        String refs = waiting.stream().map(w -> "#" + w.getIssueNumber() + "(" + w.getProjectPath().substring(w.getProjectPath().lastIndexOf('/') + 1) + ")")
                .collect(Collectors.joining(", "));
        events.emit(first.getId(), IssueEvent.INFO, "대상 세션이 없는 답변 무시: " + abbreviate(body, 160));
        if (guidedStates.add("multi:" + waiting.stream().map(w -> String.valueOf(w.getId())).collect(Collectors.joining(",")))) {
            notifier.sendSelf(PFX + "확인 대기 중인 이슈가 " + waiting.size() + "건이라 답변 앞에 대상을 붙여 주세요. 예) 「shop#1 진행」「#7 피드백: …」 (대기: " + refs + ")"
                    + "\n방금 메시지는 적용하지 않았습니다: 「" + abbreviate(body, 40) + "」");
        }
        return ReplyOutcome.NEEDS_REF;
    }

    /** 답변이 아닌 글을 무시했다는 기록. 문장처럼 보일 때만 대기 단계당 한 번 안내한다(스티커 같은 짧은 것은 조용히 무시). */
    private void guideIgnored(IssueSession first, String body) {
        if (body.isEmpty()) {
            return;
        }
        log.info("자기 대화 메시지 무시(명령/피드백 아님): {}", abbreviate(body, 60));
        events.emit(first.getId(), IssueEvent.INFO, "자기 대화 메시지 무시(명령/피드백: 접두어 아님): " + abbreviate(body, 200));
        String guideKey = first.getId() + ":" + first.getState();
        if (looksLikeSentence(body) && guidedStates.add(guideKey)) {
            notifier.sendSelf(PFX + SELF_REPLY_GUIDE + " 방금 메시지는 적용하지 않았습니다: 「" + abbreviate(body, 40) + "」");
        }
    }

    private void dispatchReply(IssueSession s, String reply, long generation) {
        final long id = s.getId();
        final String expected = s.getState();   // 같은 대기 단계·같은 세대(상태 조회 전에 읽은 값)의 답변만 적용
        log.info("이슈 {} 답변 수신: {}", s.ref(), abbreviate(reply, 80));
        events.emit(id, IssueEvent.REPLY, "자기 대화 답변: " + abbreviate(reply, 200), reply);
        submit(id, () -> handleReply(id, reply, expected, generation, null));
    }

    private long waitGeneration(long id) {
        return waitGenerations.getOrDefault(id, 0L);
    }

    /** 확인 대기 알림(06 §4.2 ④): 지금 대기 상태·세대를 실어 메신저 선택지를 붙인다(버튼을 못 그리면 글만). */
    private void notifyWait(IssueSession s, String text) {
        notifier.sendWait(text, s.getId(), s.ref(), s.getState(), waitGeneration(s.getId()));
    }

    /**
     * 메신저 버튼용: 세션이 버튼을 만든 때의 대기 상태·세대 그대로이면 {@code null}, 아니면 지금 상태(지난 버튼 안내용).
     * 세대는 상태 조회보다 먼저 읽는다({@link #deliverReply} 와 같은 이유).
     */
    public String staleWaitState(long sessionId, String expectedState, long expectedGeneration) {
        long generation = waitGeneration(sessionId);
        IssueSession s = sessions.find(sessionId);
        if (s == null) {
            return "없음";
        }
        if (!s.isWaiting() || !s.getState().equals(expectedState)) {
            return s.getState();
        }
        return generation == expectedGeneration ? null : s.getState() + "(새 결과)";
    }

    /**
     * 메신저 버튼·답장 입력이 만든 답변을 그 세션·그 대기 세대에 전달한다 — 새 처리 경로가 아니라 {@link #dispatchReply} 와 같이
     * 세션 직렬 체인 → {@code handleReply} 로 보낸다(대상 지정 불필요). 대기 상태·세대가 다르면 적용하지 않고 지금 상태를 돌려준다.
     * 앱 로그에는 답변 글을 남기지 않는다(대시보드 이벤트만).
     *
     * @return 전달했으면 null, 아니면 지금 상태
     */
    public String replyFromChoice(long sessionId, String expectedState, long expectedGeneration, String reply) {
        String stale = staleWaitState(sessionId, expectedState, expectedGeneration);
        if (stale != null) {
            return stale;
        }
        events.emit(sessionId, IssueEvent.REPLY, "메신저 버튼 답변: " + abbreviate(reply, 200), reply);
        submit(sessionId, () -> handleReply(sessionId, reply, expectedState, expectedGeneration, null));
        return null;
    }

    /** 메신저 이슈 고르기(06 §4.2 ②): 대상 프로젝트의 열린 이슈 최근 {@code limit}건. 대상 프로젝트가 아니면 빈 목록. 조회 실패는 예외. */
    public List<GitHubClient.Issue> openIssuesForPick(String project, int limit) {
        return projectReg.projects().contains(project) ? github.recentOpenIssues(project, limit) : List.of();
    }

    /** 확인 대기가 길어진 세션을 상기시킨다(스케줄러가 주기적으로 호출). */
    public void remindWaiting() {
        if (!props.enabled()) {
            return;
        }
        sessions.findWaiting().stream().filter(w -> !isBusy(w.getId())).forEach(this::remindIfStale);
    }

    /** 확인 대기가 길어지면(기본 4시간) 주기적으로 자기방에 상기시킨다. 큐가 뒤에서 막히는 것을 사용자가 알 수 있게. */
    private void remindIfStale(IssueSession s) {
        long remindMs = props.waitRemindMs();
        if (remindMs <= 0 || s.getUpdatedAt() == null) {
            return;
        }
        long now = System.currentTimeMillis();
        long waitedMs = now - s.getUpdatedAt().toInstant().toEpochMilli();
        long last = lastRemindAt.getOrDefault(s.getId(), 0L);
        if (waitedMs < remindMs || now - last < remindMs) {
            return;
        }
        lastRemindAt.put(s.getId(), now);
        long hours = Math.max(1, waitedMs / 3_600_000L);
        IssueSession next = nextSession();
        String what = IssueSession.DESIGN_WAIT.equals(s.getState()) ? "설계안 확인" : "변경 내용 리뷰";
        events.emit(s.getId(), IssueEvent.INFO, "확인 대기 " + hours + "시간 경과 — 리마인더 발송");
        notifyWait(s, PFX + "⏰ " + s.ref() + " " + what + "을 " + hours + "시간째 기다리고 있습니다."
                + (next != null ? " 뒤에 " + next.ref() + " 이(가) 대기 중입니다." : "")
                + "\n답변: 진행 / 중단 / 피드백: …  (대시보드 :8777/agent.html#s=" + s.getId() + ")");
    }

    public String injectReply(String text) {
        return injectReply(text, null);
    }

    /**
     * 관리 API/페이지에서 넣는 답변 — 자기방 메시지와 동일하게 처리한다(진행/중단/diff/피드백).
     * sessionId 가 주어지면 화면이 보고 있던 세션과 현재 대기 세션이 같을 때만 받는다(세션이 바뀐 뒤의 오적용 방지).
     * 반환: 접수 결과 메시지.
     */
    public String injectReply(String text, Long sessionId) {
        return injectReply(text, sessionId, null);
    }

    /**
     * note: 「진행」과 함께 보낸 코멘트(대시보드 입력칸에 글을 쓴 채 진행을 누른 경우). 설계 확인에서는 설계대로 수정하되
     * 코멘트를 추가 지시로 넘기고, 리뷰 확인에서는 푸시하지 않고 코멘트를 반영해 추가 수정한다(확인 안 된 변경이 올라가지 않게).
     */
    public String injectReply(String text, Long sessionId, String note) {
        if (!props.enabled()) {
            return "이슈 에이전트가 비활성 상태입니다.";
        }
        final Map<Long, Long> generations = Map.copyOf(waitGenerations);   // 상태 조회보다 먼저 읽는다
        List<IssueSession> waiting = sessions.findWaiting();
        IssueSession s;
        if (sessionId != null) {
            s = sessions.find(sessionId);
            if (s == null || !s.isActive()) {
                return "세션 " + sessionId + " 은(는) 진행 중이 아닙니다. 화면을 새로고침해 주세요.";
            }
            if (!s.isWaiting()) {
                return s.ref() + " 는 지금 " + s.getState() + " 단계라 답변을 받지 않습니다.";
            }
        } else if (waiting.size() == 1) {
            s = waiting.get(0);
        } else if (waiting.isEmpty()) {
            return "확인을 기다리는 세션이 없습니다.";
        } else {
            return "확인 대기 중인 세션이 " + waiting.size() + "건입니다. 대상 세션을 지정해 주세요: "
                    + waiting.stream().map(IssueSession::ref).collect(Collectors.joining(", "));
        }
        if (isBusy(s.getId())) {
            return s.ref() + " 의 이전 답변을 처리하는 중입니다. 잠시 후 다시 시도하세요.";
        }
        final long id = s.getId();
        final String reply = text == null ? "" : text.strip();
        if (reply.isEmpty()) {
            return "답변 내용이 비어 있습니다.";
        }
        final String expected = s.getState();
        final long generation = generations.getOrDefault(id, 0L);   // 상태 조회 전에 읽어 둔 세대
        // 코멘트는 승인(진행)일 때만 따로 다룬다 — 그 외 답변은 본문 자체가 피드백이다
        final String extra = note == null || note.isBlank() || !APPROVE.contains(norm(reply)) ? null : note.strip();
        final String shown = extra == null ? reply : reply + " + 코멘트: " + extra;
        log.info("이슈 {} 답변 주입(관리 API): {}", s.ref(), abbreviate(shown, 80));
        notifier.sendSelf(PFX + "(관리 페이지 답변) " + abbreviate(shown, 200));
        events.emit(id, IssueEvent.REPLY, "모니터 답변: " + abbreviate(shown, 200), shown);
        submit(id, () -> handleReply(id, reply, expected, generation, extra));
        return s.ref() + " 에 답변을 전달했습니다: " + abbreviate(shown, 80);
    }

    /**
     * 에이전트 화면 "이슈 목록": 대상 프로젝트의 열린 이슈(최근 갱신 순 50건)와 각 이슈의 에이전트 세션 상태.
     * 화면이 창을 열 때만 부른다(주기 호출 없음). 반환: ok/project/label/issues 또는 ok=false/result.
     */
    public Map<String, Object> openIssueList(String project) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", false);
        if (!props.enabled()) {
            out.put("result", "이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).");
            return out;
        }
        Located loc = locate(project);
        if (loc.failure() != null) {
            out.put("result", loc.failure());
            return out;
        }
        try {
            // 대상이면 캐시된 저장소 정보로 정규 경로를, 아니면 내 저장소 목록의 경로를 그대로 쓴다(projectCache 에 남기지 않는다)
            String path = loc.target() ? projectReg.project(loc.path()).path() : loc.path();
            List<Map<String, Object>> list = new ArrayList<>();
            for (GitHubClient.Issue is : github.recentOpenIssues(path, 50)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("iid", is.iid());
                m.put("title", is.title());
                m.put("labels", is.labels());
                m.put("author", is.author());
                m.put("webUrl", is.webUrl());
                String blocked = untrustedReason(is);
                if (blocked != null) {
                    m.put("blocked", blocked);
                }
                IssueSession s = sessions.findByIssue(path, is.iid());
                if (s != null) {
                    m.put("sessionId", s.getId());
                    m.put("state", s.getState());
                    m.put("active", s.isActive());
                }
                list.add(m);
            }
            out.put("ok", true);
            out.put("project", path);
            out.put("target", loc.target());
            out.put("archived", loc.archived());
            out.put("label", props.label());
            out.put("issues", list);
        } catch (RuntimeException e) {
            log.warn("GitHub 이슈 목록 조회 실패 project={}: {}", loc.path(), e.toString());
            out.put("result", "이슈 목록 조회 실패: " + e.getMessage());
        }
        return out;
    }

    /** 이슈 목록·시작이 다루는 저장소 판정 결과. failure 가 null 이 아니면 대상도 내 저장소도 아니다. */
    private record Located(String path, boolean target, boolean archived, String failure) {
    }

    /**
     * project 가 대상 프로젝트이면 그 경로, 아니면 내 저장소 목록(60초 캐시)에서 찾은 정규 경로. 둘 다 아니거나 목록을 못 읽으면 failure.
     * 목록에 없는 저장소(다른 사람·조직)는 여기서 끊어 GitHub 이슈 조회를 하지 않는다.
     */
    private Located locate(String project) {
        String p = project == null ? "" : project.strip();
        String resolved = projectReg.resolveProject(p);
        if (resolved != null) {
            return new Located(resolved, true, false, null);
        }
        if (!validRepoPath(p)) {
            return new Located(null, false, false, "대상 프로젝트에서 '" + p + "' 를 찾지 못했습니다. 저장소는 owner/repo 형식이어야 합니다.");
        }
        IssueProjects.OwnRepo own = projectReg.findOwnRepo(p);
        if (!own.found()) {
            return new Located(null, false, false, own.failure());
        }
        return new Located(own.path(), false, own.archived(), null);
    }

    private static boolean validRepoPath(String p) {
        try {
            GitHubClient.ownerRepo(p);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /**
     * 에이전트 화면 「이슈 목록」의 시작·다시 시작(T-032). 순서: ① 대상/내 저장소 판정 ② 보관 저장소 거부(대상 아닐 때)
     * ③ 이슈 조회(없음·닫힘·PR)·신뢰 작성자·진행 중 세션 확인 — 여기까지 실패하면 대상 목록을 바꾸지 않는다 ④ 대상이 아니면 추가
     * (addProject 와 같은 검사) ⑤ 수동 시작. 추가 뒤 스캔은 ⑤가 끝난 다음에 건다: 스캔이 먼저 같은 이슈를 집으면 ⑤가
     * 「이미 진행 중」으로 실패하므로 추가(스캔 보류) → 수동 시작 → 스캔 순서로 하고, 스캔은 기존 세션이 있으면 건너뛴다.
     * 반환: ok(큐에 넣었음)/result/added(이번에 대상에 추가했음)/ref.
     */
    public Map<String, Object> startIssue(String project, long number) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", false);
        out.put("added", false);
        out.put("result", checkAndStart(project, number, out));
        return out;
    }

    private String checkAndStart(String project, long number, Map<String, Object> out) {
        if (!props.enabled()) {
            return "이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).";
        }
        if (number <= 0) {
            return "이슈 번호는 양의 정수여야 합니다.";
        }
        Located loc = locate(project);
        if (loc.failure() != null) {
            return loc.failure();
        }
        if (!loc.target() && loc.archived()) {
            return loc.path() + " 는 보관(archived)된 저장소라 대상 프로젝트로 추가하지 않습니다.";
        }
        String ref = loc.path() + "#" + number;
        GitHubClient.Issue is;
        try {
            is = github.issue(loc.path(), number);
        } catch (RuntimeException e) {
            log.warn("GitHub 이슈 조회 실패 ref={}: {}", ref, e.toString());
            return "이슈 조회 실패: " + e.getMessage();
        }
        String why = rejectionReason(loc.path(), ref, is);
        if (why != null) {
            return why;
        }
        boolean added = false;
        if (!loc.target()) {
            IssueProjects.AddResult ar = projectReg.addProjectChecked(loc.path(), false);
            if (!ar.present()) {
                return ar.message();
            }
            added = ar.added();
        }
        return startAfterAdd(loc.path(), is, ref, added, out);
    }

    /** ③의 이슈 단위 검사: 닫힘·신뢰 작성자·진행 중 세션. 통과하면 null. */
    private String rejectionReason(String path, String ref, GitHubClient.Issue is) {
        if (is.isClosed()) {
            return ref + " 는 닫힌 이슈입니다.";
        }
        String untrusted = untrustedReason(is);
        if (untrusted != null) {
            return ref + " 는 처리하지 않습니다: " + untrusted;
        }
        IssueSession existing = sessions.findByIssue(path, is.iid());
        if (existing != null && existing.isActive()) {
            return existing.ref() + " 는 이미 진행 중입니다 (상태 " + existing.getState() + ").";
        }
        return null;
    }

    /** ⑤ 수동 시작과 그 뒤 스캔. 추가(added)는 시작이 실패해도 남으므로 문구로 알린다. */
    private String startAfterAdd(String path, GitHubClient.Issue is, String ref, boolean added, Map<String, Object> out) {
        out.put("added", added);
        out.put("ref", ref);
        try {
            IssueSession queued = sessions.findByIssue(path, is.iid());
            if (queued != null && IssueSession.NEW.equals(queued.getState())) {
                // ④~⑤ 사이 주기 스캔이 같은 이슈를 먼저 큐에 넣었다 — 이미 의도한 결과이므로 성공으로 알린다
                out.put("ok", true);
                return (added ? path + " 를 대상 프로젝트에 추가했습니다. " : "") + ref + " 는 이미 큐에 있습니다.";
            }
            StartResult r = enqueueManual(projectReg.project(path), is, ref);
            out.put("ok", r.ok());
            return (added ? path + " 를 대상 프로젝트에 추가했습니다. " : "") + r.message();
        } catch (RuntimeException e) {
            log.warn("이슈 시작 실패 ref={}: {}", ref, e.toString());
            return (added ? path + " 는 대상 프로젝트에 추가했지만 " : "") + "시작하지 못했습니다: " + e.getMessage();
        } finally {
            if (added) {
                submit(this::scan);
            }
        }
    }

    /**
     * 플랫폼 화면에서 GitHub 이슈를 등록한다. 대상 프로젝트에 등록된 저장소만 받는다.
     * start 면 스캔 라벨을 붙여 만들고 곧바로 큐에 넣는다(스캔 주기를 기다리지 않음). 반환: ok/result/url/ref.
     */
    public Map<String, Object> createIssue(String project, String title, String description, boolean start) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", false);
        if (!props.enabled()) {
            out.put("result", "이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).");
            return out;
        }
        String t = title == null ? "" : title.strip();
        if (t.isEmpty() || t.length() > 255) {
            out.put("result", t.isEmpty() ? "제목을 입력해 주세요." : "제목은 255자까지입니다.");
            return out;
        }
        String resolved = projectReg.resolveProject(project == null ? "" : project.strip());
        if (resolved == null) {
            out.put("result", "대상 프로젝트에서 '" + project + "' 를 찾지 못했습니다: " + projectReg.projects());
            return out;
        }
        try {
            GitHubClient.Project p = projectReg.project(resolved);
            GitHubClient.Issue is = github.createIssue(p.path(), t, description == null ? "" : description.strip(), start ? props.label() : null);
            String ref = p.path() + "#" + is.iid();
            out.put("ok", true);
            out.put("ref", ref);
            out.put("url", is.webUrl());
            out.put("result", start ? "이슈를 등록했습니다. " + startManual(ref)
                    : ref + " 이슈를 등록했습니다(라벨 없음 — 에이전트는 시작하지 않습니다).");
        } catch (RuntimeException e) {
            log.warn("GitHub 이슈 등록 실패 project={}: {}", resolved, e.toString());
            out.put("result", "이슈 등록 실패: " + e.getMessage());
        }
        return out;
    }

    // ---------------------------------------------------------------- 명령 (이슈 ...)

    /**
     * {@code 이슈 <하위명령>} 처리. 반환 문자열은 호출측이 그대로 전송.
     * 하위명령: 상태 | 중단 | 스캔 | 목록 | &lt;owner/repo#iid | repo#iid | 이슈 URL&gt;
     */
    public String command(String rest) {
        if (!props.enabled()) {
            return "이슈 에이전트가 비활성 상태입니다 (ISSUE_ENABLED=false).";
        }
        String r = rest == null ? "" : rest.strip();
        String key = norm(r);
        if (key.isEmpty() || key.equals("도움말") || key.equals("help")) {
            return help();
        }
        if (STATUS.contains(key)) {
            return statusText();
        }
        if (key.equals("목록") || key.equals("list")) {
            return listText();
        }
        if (key.equals("스캔") || key.equals("scan")) {
            // 워커가 수정/검증 중이어도 기다리지 않도록 호출 스레드에서 바로 돈다(스케줄러 스캔과 같은 경로, 선점은 DB 원자 UPDATE)
            int added = scan();
            return added > 0 ? "이슈 스캔 완료 — " + added + "건 큐 추가." : "이슈 스캔 완료 — 새 이슈 없음(대상 " + projectReg.projects().size() + "개 프로젝트, 라벨 '" + props.label() + "').";
        }
        if (key.equals("프로젝트") || key.equals("projects")) {
            return "대상 프로젝트(" + projectReg.projects().size() + "개): " + String.join(", ", projectReg.projects())
                    + "\n추가: 이슈 프로젝트 추가 owner/repo · 삭제: 이슈 프로젝트 삭제 owner/repo";
        }
        if (r.startsWith("프로젝트 ")) {
            String[] parts = r.substring(5).strip().split("\\s+", 2);
            String sub = norm(parts[0]);
            String arg = parts.length > 1 ? parts[1] : "";
            if (sub.equals("추가") || sub.equals("add")) {
                return addProject(arg);
            }
            if (sub.equals("삭제") || sub.equals("제거") || sub.equals("remove")) {
                return removeProject(arg);
            }
        }
        if (ABORT.contains(key) || r.startsWith("중단 ")) {
            List<IssueSession> targets = sessions.findAbortable();   // 대기열(NEW·PREPARING·READY) 포함
            if (targets.isEmpty()) {
                return "진행 중인 이슈가 없습니다.";
            }
            String[] split = r.startsWith("중단 ") ? splitSessionRef(r.substring(3), targets) : null;
            if (split != null) {
                return requestAbort(Long.parseLong(split[0]), "사용자 요청");
            }
            if (targets.size() == 1) {
                return requestAbort(targets.get(0).getId(), "사용자 요청");
            }
            return abortChooseText(targets);
        }
        return startManual(r);
    }

    private String help() {
        return """
                이슈 에이전트 명령:
                • 이슈 상태 — 진행 중 세션/큐 현황
                • 이슈 목록 — 최근 세션 10건
                • 이슈 <owner/repo#123 | repo#123 | 이슈 URL> — 해당 이슈 수동 시작
                • 이슈 스캔 — 라벨 이슈 즉시 스캔
                • 이슈 프로젝트 [추가|삭제 owner/repo] — 대상 프로젝트 보기/추가/삭제
                • 이슈 중단 [repo#n] — 진행 중·대기열 세션 중단
                확인 대기 중 자기방 답변: 진행 / 중단 / diff / 상태 / 피드백: (문장) — 그 외 메시지는 무시(대시보드에선 접두어 없이 피드백)""";
    }

    private String startManual(String spec) {
        String path = null;
        long iid;
        Matcher u = URL_REF.matcher(spec);
        Matcher m = REF.matcher(spec);
        if (u.find()) {
            path = u.group(1);
            iid = Long.parseLong(u.group(2));
        } else if (m.find()) {
            path = m.group(1);
            iid = Long.parseLong(m.group(2));
        } else {
            return "이슈를 인식하지 못했습니다. 형식: owner/repo#123 또는 이슈 URL\n" + help();
        }
        String resolved = projectReg.resolveProject(path);
        if (resolved == null) {
            return "대상 프로젝트에서 '" + path + "' 를 찾지 못했습니다: " + projectReg.projects() + "\n추가: 이슈 프로젝트 추가 owner/repo (또는 관리 페이지)";
        }
        try {
            GitHubClient.Project p = projectReg.project(resolved);
            GitHubClient.Issue is = github.issue(p.path(), iid);
            String why = untrustedReason(is);
            if (why != null) {
                return p.path() + "#" + iid + " 는 처리하지 않습니다: " + why;
            }
            return enqueueManual(p, is, spec.strip()).message();
        } catch (RuntimeException e) {
            return "이슈 조회 실패: " + e.getMessage();
        }
    }

    /** 수동 시작의 결과. ok=이슈를 큐에 넣었음(문구 정규식 없이 호출측이 구조로 판정). */
    private record StartResult(boolean ok, String message) {
    }

    /**
     * 이미 검사를 통과한 이슈를 큐에 넣는다. 종료된 세션이 있으면 처음부터 다시(NEW), 진행 중이면 거부, 없으면 새로 만든다.
     * 메신저 {@code 이슈 owner/repo#n} 명령(startManual)과 화면 시작(startIssue)이 함께 쓴다.
     */
    private StartResult enqueueManual(GitHubClient.Project p, GitHubClient.Issue is, String spec) {
        IssueSession existing = sessions.findByIssue(p.path(), is.iid());
        if (existing != null) {
            if (existing.isActive()) {
                return new StartResult(false, existing.ref() + " 는 이미 진행 중입니다 (상태 " + existing.getState() + ").");
            }
            // 종료된 세션 재시작: 종료 상태일 때만 바꾸는 조건부 갱신(겹친 요청·그 사이 시작된 세션을 덮어쓰지 않는다)
            String from = existing.getState();
            if (sessions.restartIfFinished(existing.getId(), is.title()) == 0) {
                return new StartResult(false, existing.ref() + " 는 이미 진행 중입니다 (다른 요청이 먼저 시작했습니다).");
            }
            events.clear(existing.getId());
            events.emit(existing.getId(), IssueEvent.INFO, "수동 재시작 (이슈 " + spec + ")");
            events.emit(existing.getId(), IssueEvent.STATE, from + " → " + IssueSession.NEW, IssueSession.NEW);
        } else {
            IssueSession ns = newSession(p, is);
            sessions.insertIgnore(ns);
            if (ns.getId() > 0) {
                events.emit(ns.getId(), IssueEvent.INFO, "수동 시작 (이슈 " + spec + ")");
            }
        }
        submit(this::startNextIfIdle);
        int active = activeCount();
        return new StartResult(true, p.path() + "#" + is.iid() + " (" + is.title() + ") 를 큐에 넣었습니다."
                + (active >= concurrency ? " 현재 " + active + "건 진행 중(동시 " + concurrency + "건)이라 자리가 나면 시작합니다." : " 곧 분석을 시작합니다."));
    }

    public String statusText() {
        List<IssueSession> active = sessions.findActiveAll();
        StringBuilder sb = new StringBuilder();
        if (active.isEmpty()) {
            sb.append("진행 중인 이슈: 없음 (동시 ").append(concurrency).append("건)");
        } else {
            sb.append("진행 중 ").append(active.size()).append("/").append(concurrency).append("건");
            for (IssueSession s : active) {
                sb.append("\n• ").append(s.ref()).append(" — ").append(abbreviate(s.getIssueTitle(), 50))
                  .append("\n  상태: ").append(s.getState()).append(isBusy(s.getId()) ? " (작업 중)" : "")
                  .append(" · 피드백 ").append(s.getFeedbackRounds()).append("회");
                if (s.getBranchName() != null) {
                    sb.append(" · 브랜치 ").append(s.getBranchName());
                }
            }
        }
        IssueSession ready = sessions.findReady();
        IssueSession preparing = sessions.findPreparing();
        IssueSession next = ready != null ? ready : preparing != null ? preparing : sessions.findNextNew();
        sb.append("\n다음 대기: ").append(next == null ? "없음" : next.ref() + " — " + next.getIssueTitle()
                + (ready != null ? " (설계 준비됨)" : preparing != null ? " (선분석 중)" : ""));
        return sb.toString();
    }

    private String listText() {
        List<IssueSession> list = sessions.recent(10);
        if (list.isEmpty()) {
            return "세션 이력이 없습니다.";
        }
        StringBuilder sb = new StringBuilder("최근 세션:");
        for (IssueSession s : list) {
            sb.append("\n• ").append(s.ref()).append(" [").append(s.getState()).append("] ").append(s.getIssueTitle());
            if (s.getPrUrl() != null && !s.getPrUrl().isBlank()) {
                sb.append("\n   PR: ").append(s.getPrUrl());
            }
        }
        return sb.toString();
    }

    public List<IssueSession> recent(int limit) {
        return sessions.recent(limit);
    }

    /** 목록용(본문 제외). */
    public List<IssueSession> recentLight(int limit) {
        return sessions.recentLight(limit);
    }

    // ---------------------------------------------------------------- 상태 전이 (워커 스레드)

    /**
     * 메인 파이프라인이 비어 있으면 다음 건을 시작한다. 선분석이 끝난(READY) 세션이 있으면 분석 없이 바로 설계안을 제시하고,
     * 없으면 NEW 세션을 분석한다. 그 다음 선분석 가능 여부를 본다.
     */
    /** 자리(동시 처리 수)가 남으면 READY → NEW 순으로 다음 건을 시작한다. present/analyze 가 claimState 로 다시 선점 확인하므로 중복 시작은 없다. */
    private void startNextIfIdle() {
        if (usage.isLimited()) {
            log.info("Claude 사용량 한도(리셋 {}) — 새 세션 시작 보류", usage.limitUntilText());
            return;                                   // 리셋 뒤 스캔 주기(2분)에서 다시 시도한다
        }
        resumeAfterLimit();                           // 한도로 멈춰 둔 세션부터 이어간다(자리 계산 전에 — 재개된 세션도 활성 건)
        int slots = concurrency - activeCount();
        for (int i = 0; i < slots; i++) {
            IssueSession ready = sessions.findReady();
            if (ready != null) {
                final long id = ready.getId();
                submit(id, () -> present(id));
                break;                                    // READY 는 1건뿐이고 제시 직후 상태가 바뀌므로 다음 루프에서 다시 본다
            }
            IssueSession next = sessions.findNextNew();
            if (next == null) {
                break;
            }
            final long id = next.getId();
            if (sessions.claimState(id, IssueSession.NEW, IssueSession.ANALYZING) != 1) {
                break;
            }
            submit(id, () -> analyze(id));
        }
        prefetchIfPossible();
    }

    /**
     * 선분석: 메인 파이프라인이 한 건을 진행(특히 사용자 확인 대기) 중이고 큐에 NEW 가 있으면, 다음 1건을 백그라운드에서
     * 미리 분석해 READY 로 둔다. 사용자에게는 한 번에 1건만 확인을 요청하므로 READY 는 앞 건이 끝난 뒤 제시된다.
     */
    private void prefetchIfPossible() {
        if (!props.prefetch() || prefetchBusy.get() || usage.isLimited()) {
            return;
        }
        if (activeCount() < concurrency) {
            return;                                   // 자리가 남아 있으면 워커가 직접 처리한다
        }
        if (sessions.findReady() != null || sessions.findPreparing() != null) {
            return;                                   // 선분석은 1건만 앞서 간다
        }
        IssueSession next = sessions.findNextNew();
        if (next == null) {
            return;
        }
        final long id = next.getId();
        prefetchWorker.submit(() -> {
            prefetchBusy.set(true);
            boolean abortedMidway = false;
            try {
                abortedMidway = preAnalyze(id);
            } catch (RuntimeException e) {
                log.error("선분석 작업 오류: {}", e.toString(), e);
            } finally {
                prefetchBusy.set(false);
            }
            if (abortedMidway) {
                prefetchIfPossible();                 // 중단으로 비워진 선분석 자리 — 다음 스캔·사용자 동작을 기다리지 않고 다음 건
            }
        });
    }

    private void analyze(long id) {
        IssueSession s = sessions.find(id);
        if (s == null || !IssueSession.ANALYZING.equals(s.getState())) {
            return;                                   // startNextIfIdle 이 선점(NEW→ANALYZING)하지 못했거나 그 사이 중단됨
        }
        events.emit(id, IssueEvent.STATE, IssueSession.NEW + " → " + IssueSession.ANALYZING, IssueSession.ANALYZING);
        notifier.sendSelf(PFX + "분석 시작: " + s.ref() + " — " + s.getIssueTitle() + "\n소스를 받아 원인/설계를 정리합니다. (수 분 소요)");
        try {
            CodingAgent.Result r = analyzeCore(s, "분석");
            s.setDesignText(r.text());
            toWait(s, IssueSession.DESIGN_WAIT);
            notifyWait(s, designMessage(s, r.text()));
        } catch (CodingAgent.UsageLimitException e) {
            // 한도: 실패가 아니라 큐로 되돌려 리셋 뒤 다시 분석한다
            notifier.notifyLimit(e);
            events.emit(id, IssueEvent.ERROR, e.getMessage() + " — 큐(NEW)로 되돌립니다. 리셋 후 자동 재시작", String.valueOf(e));
            transition(s, IssueSession.NEW);
        } catch (RuntimeException e) {
            fail(s, "분석 단계", e);
        }
    }

    /**
     * 선분석(prefetch 워커). 성공하면 READY, 실패하면 FAILED(메시지 발송).
     * 반환: 중단되어 끝났으면 true(호출측이 다음 선분석을 건다). 선점한 경우 끝날 때 이 세션의 중단 표시를 지운다(성공·실패·중단 모두).
     */
    private boolean preAnalyze(long id) {
        preAnalyzing.add(id);                         // 선점 전에 등록 — 중단 표시를 남겨도 되는지의 기준
        boolean claimed = false;
        try {
            if (sessions.findReady() != null || sessions.findPreparing() != null) {
                return false;                         // 선분석은 1건만 앞서 간다(제출 시점과 실행 시점 사이 변화 재확인)
            }
            if (sessions.claimState(id, IssueSession.NEW, IssueSession.PREPARING) != 1) {
                return false;
            }
            claimed = true;
            return runPreAnalysis(id);
        } finally {
            preAnalyzing.remove(id);                  // 먼저 등록 해제 → 그 뒤 표시 제거(markPreAnalysisAbort 의 확인 순서와 맞물림)
            if (claimed) {
                abortRequested.remove(id);            // 남은 표시가 같은 id 의 수동 재시작을 막지 않게
            }
        }
    }

    private boolean runPreAnalysis(long id) {
        IssueSession s = sessions.find(id);
        events.emit(id, IssueEvent.STATE, IssueSession.NEW + " → " + IssueSession.PREPARING, IssueSession.PREPARING);
        log.info("이슈 {} 선분석 시작", s.ref());
        try {
            CodingAgent.Result r = analyzeCore(s, "선분석");
            s.setDesignText(r.text());
            s.setState(IssueSession.READY);
            if (sessions.updateIf(s, IssueSession.PREPARING) != 1) {      // 그 사이 중단됐으면(ABORTED) 덮어쓰지 않는다
                log.info("이슈 {} 선분석 결과 폐기(상태가 PREPARING 이 아님)", s.ref());
                git.cleanup(s.getProjectPath(), s.getIssueNumber());
                return true;
            }
            events.emit(id, IssueEvent.STATE, IssueSession.PREPARING + " → " + IssueSession.READY, IssueSession.READY);
            notifier.sendSelf(PFX + "다음 이슈 선분석 완료: " + s.ref() + " — " + s.getIssueTitle()
                    + "\n현재 건이 끝나면 바로 설계안을 보여드립니다.");
        } catch (RuntimeException e) {
            IssueSession now = sessions.find(id);
            if (abortRequested.contains(id) || now == null || !IssueSession.PREPARING.equals(now.getState())) {
                log.info("이슈 {} 선분석 종료(중단됨): {}", s.ref(), e.getMessage());
                if (now != null && IssueSession.ABORTED.equals(now.getState())) {
                    git.cleanup(s.getProjectPath(), s.getIssueNumber());   // 즉시 중단이 정리한 뒤에 만들어진 작업트리가 남지 않게
                }
                return true;                        // 중단 정리는 abortQueued(또는 워커 abort)가 담당
            }
            if (e instanceof CodingAgent.UsageLimitException le) {
                notifier.notifyLimit(le);
                if (sessions.claimState(id, IssueSession.PREPARING, IssueSession.NEW) == 1) {
                    events.emit(id, IssueEvent.STATE, IssueSession.PREPARING + " → " + IssueSession.NEW + " (사용량 한도, 리셋 후 재시도)", IssueSession.NEW);
                }
                return false;
            }
            fail(s, "선분석 단계", e);
            return false;
        }
        startNextIfIdle();                            // 메인이 비어 있으면 즉시 제시
        return false;
    }

    /** READY 세션을 사용자에게 제시(DESIGN_WAIT). */
    private void present(long id) {
        if (activeCount() >= concurrency || sessions.claimState(id, IssueSession.READY, IssueSession.DESIGN_WAIT) != 1) {
            return;
        }
        IssueSession s = sessions.find(id);
        s.setState(IssueSession.READY);               // transition 로그용 from 상태
        toWait(s, IssueSession.DESIGN_WAIT);
        events.emit(id, IssueEvent.INFO, "선분석 결과 제시 — 사용자 확인 대기");
        notifyWait(s, designMessage(s, s.getDesignText()));
        prefetchIfPossible();
    }

    /** 분석 공통: 세션 worktree 준비 → 이슈/코멘트 수집 → Claude 분석. */
    private CodingAgent.Result analyzeCore(IssueSession s, String label) {
        final long id = s.getId();
        GitHubClient.Project p = projectReg.project(s.getProjectPath());
        GitHubClient.Issue is = github.issue(p.path(), s.getIssueNumber());
        String untrusted = untrustedReason(is);
        if (untrusted != null) {
            throw new IllegalStateException("신뢰할 수 없는 작성자의 이슈라 분석하지 않습니다: " + untrusted);
        }
        // 컨벤션: 작업 유형과 관계없이 항상 저장소 기본 브랜치 기준으로 작업트리를 만든다(브랜치 {유형}/{이슈번호}, PR 대상도 기본 브랜치).
        String base = p.defaultBranch();
        s.setBaseBranch(base);
        saveIfStateUnchanged(s);
        events.emit(id, IssueEvent.GIT, "소스 준비: fetch → origin/" + base + " 기준 세션 worktree 생성 (이슈 #" + s.getIssueNumber() + ")");
        git.prepare(p.path(), p.httpUrl(), base, s.getIssueNumber());
        refs.ensureReferences(s, is.description());
        List<String> notes = safeNotes(p.path(), s.getIssueNumber());

        s.setClaudeSessionId(UUID.randomUUID().toString());
        saveIfStateUnchanged(s);                      // 실행 중에도 DB 의 세션 id 로 runInfo·중단 kill 이 찾을 수 있게 바로 저장
        if (abortRequested.contains(id)) {
            throw new IllegalStateException("중단 요청됨");   // 세션 id 저장 전에 온 중단 — 프로세스를 띄우지 않는다
        }
        CodingAgent.Result r = runClaude(s, label, false, props.agent().analyzeTools(), prompts.analyzePrompt(is, notes));
        if (r.error()) {
            throw new IllegalStateException(label + " 실패: " + abbreviate(r.text(), 300));
        }
        applyWorkType(s, r.text(), null);             // 값만 정한다(저장 없음) — 저장은 아래 조건부 한 번뿐
        saveIfStateUnchanged(s);                      // 끝난 사이 중단(ABORTED)됐으면 상태를 되살리지 않고 멈춘다
        return r;
    }

    /** 분석 도중 저장: DB 상태가 메모리와 같을 때만 쓴다. 다르면(대기열 즉시 중단 등) 덮어쓰지 않고 예외로 분석을 끝낸다. */
    private void saveIfStateUnchanged(IssueSession s) {
        if (sessions.updateIf(s, s.getState()) != 1) {
            throw new IllegalStateException("세션 상태가 바뀌어 분석을 멈춥니다(중단됨)");
        }
    }

    /**
     * 분석/재설계 결과의 "## 작업 유형" 으로 유형을 정한다. 사용자가 피드백으로 지정한 유형(forcedType)이 있으면 그것이 우선.
     * 세션 객체의 값만 바꾸고 저장하지 않는다 — 저장은 호출부가 한다(선분석 경로는 조건부 저장, 상태를 되살리지 않게).
     */
    private void applyWorkType(IssueSession s, String design, String forcedType) {
        String type = forcedType != null ? forcedType : parseWorkType(design, conv().prefixesOr());
        if (type == null) {
            type = s.getWorkType() != null ? s.getWorkType() : "fix";
        }
        s.setWorkType(type);
        events.emit(s.getId(), IssueEvent.INFO, "작업 유형 " + type + " → 브랜치 " + git.branchName(type, s.getIssueNumber())
                + " (" + projectReg.project(s.getProjectPath()).defaultBranch() + " 기준, PR → 같은 브랜치)");
    }

    private IssueProperties.Convention conv() {
        IssueProperties.Convention c = props.convention();
        return c != null ? c : new IssueProperties.Convention(List.of());
    }

    private String designMessage(IssueSession s, String design) {
        return PFX + "설계안 " + s.ref() + " — " + s.getIssueTitle() + "\n" + s.getIssueUrl()
                + "\n\n" + design + "\n\n" + branchPlan(s) + "\n\n" + askDesign();
    }

    /** 승인 때 확인할 브랜치 계획 한 줄(컨벤션). */
    private String branchPlan(IssueSession s) {
        GitHubClient.Project p = projectReg.project(s.getProjectPath());
        String type = s.getWorkType() == null ? "fix" : s.getWorkType();
        return "## 브랜치 계획\n" + git.branchName(type, s.getIssueNumber()) + " ← " + p.defaultBranch() + " 기준, PR → " + p.defaultBranch()
                + "\n유형을 바꾸려면 피드백으로 '작업 유형: refactor' 처럼 알려 주세요.";
    }

    private String dashboardUrl(IssueSession s) {
        return "http://localhost:" + adminPort + "/agent.html#s=" + s.getId();
    }

    /** 세션 작업 디렉터리. worktree 도입 전(기준 clone 에서 분석된) 세션은 기준 clone 으로 폴백한다. */
    private Path dirOf(IssueSession s) {
        Path dir = git.sessionDir(s.getProjectPath(), s.getIssueNumber());
        if (Files.exists(dir.resolve(".git"))) {
            return dir;
        }
        Path base = git.repoDir(s.getProjectPath());
        return Files.isDirectory(base.resolve(".git")) && s.getClaudeSessionId() != null ? base : dir;
    }

    /** 특정 세션 중단(대시보드). 활성/선분석/대기열 어느 상태든 가능. */
    public String abortSession(long id) {
        IssueSession s = sessions.find(id);
        if (s == null) {
            return "세션을 찾을 수 없습니다.";
        }
        if (!s.isActive()) {
            return s.ref() + " 는 이미 종료된 세션입니다 (" + s.getState() + ").";
        }
        return requestAbort(id, "사용자 요청(대시보드)");
    }

    /**
     * 중단 요청(HTTP/스케줄러 스레드). 실행 중인 Claude 프로세스는 즉시 종료하고, 상태 전이는 워커에서 처리한다:
     * 대기 중이면 큐의 abort 가 바로 실행되고, 작업 중이면 Claude 실패를 {@link #fail} 이 중단으로 해석한다.
     */
    private String requestAbort(long id, String reason) {
        IssueSession s = sessions.find(id);
        if (s == null || !s.isActive()) {
            return "진행 중인 이슈가 아닙니다.";
        }
        for (int attempt = 1; ; attempt++) {
            if (abortQueued(s, reason)) {             // 대기열은 워커 자리를 기다리지 않고 바로 끝낸다
                return s.ref() + " 중단 요청을 접수했습니다.";
            }
            s = sessions.find(id);                    // 그 사이 상태가 바뀌었으면 최신 값으로 다시 본다
            if (s == null || !s.isActive()) {
                return "진행 중인 이슈가 아닙니다.";
            }
            if (!isQueuedState(s.getState()) || attempt >= ABORT_QUEUED_ATTEMPTS) {
                break;                                // 대기열이 아니게 됐다(선점되어 작업 중) — 작업 중 경로
            }                                         // 아직 대기열(NEW→PREPARING 선점 등 경합)이면 새 상태로 다시 시도
        }
        abortRequested.add(id);
        boolean killed = agent.kill(s.getClaudeSessionId());
        String reviewer = reviewerSessions.get(id);
        if (reviewer != null) {
            killed |= agent.kill(reviewer);
        }
        if (killed) {
            events.emit(id, IssueEvent.INFO, "중단 요청 — 실행 중인 Claude 프로세스 종료");
        }
        submit(id, () -> abort(id, reason));
        return s.ref() + " 중단 요청을 접수했습니다." + (killed ? " (실행 중이던 작업을 종료합니다)" : "");
    }

    /**
     * 대기열(NEW·PREPARING·READY) 세션을 호출 스레드에서 즉시 ABORTED 로 만든다(조건부 상태 바꾸기 — 선분석·제시와 경합해도 한쪽만 이김).
     * 상태가 그 사이 바뀌었으면 false(호출측이 작업 중 경로로 넘긴다). PREPARING 이면 선분석 Claude 프로세스도 종료한다.
     */
    private boolean abortQueued(IssueSession s, String reason) {
        String from = s.getState();
        if (!isQueuedState(from)) {
            return false;
        }
        long id = s.getId();
        boolean preparing = IssueSession.PREPARING.equals(from);
        if (preparing) {
            markPreAnalysisAbort(id);                 // 상태를 바꾸기 전에 표시 — 선분석의 실패·종료 분기가 중단으로 읽는다
        }
        if (sessions.claimState(id, from, IssueSession.ABORTED) != 1) {
            if (preparing) {
                abortRequested.remove(id);            // 중단이 성립하지 않았다 — 표시를 남기지 않는다
            }
            return false;
        }
        events.emit(id, IssueEvent.STATE, from + " → " + IssueSession.ABORTED, IssueSession.ABORTED);
        IssueSession cur = sessions.find(id);
        if (cur == null) {
            log.warn("이슈 세션 {} 중단 직후 조회 실패 — 정리·알림 생략", id);
            return true;
        }
        if (preparing && agent.kill(cur.getClaudeSessionId())) {
            events.emit(id, IssueEvent.INFO, "중단 요청 — 실행 중인 선분석 Claude 프로세스 종료");
        }
        cur.setLastError(reason);
        if (sessions.updateIf(cur, IssueSession.ABORTED) != 1) {
            log.warn("이슈 세션 {} 중단 사유 저장 실패(상태가 ABORTED 가 아님)", cur.ref());
            events.emit(id, IssueEvent.INFO, "중단 사유 저장 생략 — 상태가 그 사이 바뀜");
        }
        git.cleanup(cur.getProjectPath(), cur.getIssueNumber());
        events.emit(id, IssueEvent.INFO, "중단 (" + reason + ") — 세션 작업트리 제거");
        notifier.sendSelf(PFX + "중단됨 " + cur.ref() + " (" + reason + "). 작업트리를 정리했습니다. 다시 시작: 이슈 " + cur.ref());
        startNextIfIdle();
        return true;
    }

    private static boolean isQueuedState(String state) {
        return IssueSession.NEW.equals(state) || IssueSession.PREPARING.equals(state) || IssueSession.READY.equals(state);
    }

    /**
     * 선분석 중단 표시. 선분석이 실제로 돌고 있을 때만 남긴다(끝나는 쪽 finally 가 지운다) — 돌고 있지 않은데 남으면
     * 같은 id 의 수동 재시작을 막으므로, 표시한 뒤 돌고 있지 않음이 확인되면 바로 지운다.
     */
    private void markPreAnalysisAbort(long id) {
        abortRequested.add(id);
        if (!preAnalyzing.contains(id)) {
            abortRequested.remove(id);
        }
    }

    /** note: 「진행」과 함께 온 코멘트(없으면 null) — {@link #injectReply(String, Long, String)} 참고. */
    private void handleReply(long id, String reply, String expectedState, long expectedGeneration, String note) {
        IssueSession s = sessions.find(id);
        if (s == null || !s.isWaiting()) {
            return;
        }
        if (expectedState != null && !expectedState.equals(s.getState())) {
            // 같은 대기 단계에 답변이 두 번 들어온 경우(더블클릭, 메신저+대시보드 동시): 앞 답변으로 단계가 이미 바뀌었으므로 무시
            events.emit(id, IssueEvent.INFO, "답변 무시 — 대상 단계(" + expectedState + ")가 이미 " + s.getState() + " 로 바뀜: " + abbreviate(reply, 80));
            notifier.sendSelf(PFX + "앞선 답변으로 단계가 바뀌어 이 답변은 적용하지 않았습니다: 「" + abbreviate(reply, 60) + "」\n현재 " + s.getState()
                    + " — 필요하면 다시 답해 주세요.");
            return;
        }
        if (expectedGeneration != waitGeneration(id)) {
            // 앞 답변(피드백 등) 처리가 끝나 같은 대기 상태로 돌아왔다: 이 답변은 새 결과를 보기 전에 접수된 것이라 적용하지 않는다
            events.emit(id, IssueEvent.INFO, "답변 무시 — 앞 답변 처리 뒤 새 결과가 나옴: " + abbreviate(reply, 80));
            notifier.sendSelf(PFX + "앞 답변을 처리하는 사이 새 결과가 나와 이 답변은 적용하지 않았습니다: 「" + abbreviate(reply, 60) + "」\n"
                    + s.ref() + " 새 결과를 확인하고 다시 답해 주세요.");
            return;
        }
        String raw = reply.strip();
        String key = norm(raw);

        // 대시보드 입력이 「이슈 …」 로 시작하면 명령으로 처리(메신저의 이슈 명령은 라우터가 먼저 받아 여기로 오지 않는다)
        if (raw.startsWith("이슈 ") || raw.equals("이슈")) {
            notifier.sendSelf(PFX + command(raw.substring(2).strip()));
            return;
        }
        if (STATUS.contains(key)) {
            notifier.sendSelf(PFX + statusText());
            return;
        }
        if (DIFF.contains(key)) {
            Path dir = dirOf(s);
            String d = IssueSession.REVIEW_WAIT.equals(s.getState()) ? git.diff(dir, 6000) : "(아직 수정 전입니다)";
            notifier.sendSelf(PFX + s.ref() + " diff\n" + (d.isBlank() ? "(변경 없음)" : d));
            return;
        }
        if (ABORT.contains(key)) {
            abort(s.getId(), "사용자 요청");
            return;
        }
        if (IssueSession.REVIEW_WAIT.equals(s.getState()) && isVerifyOnly(raw)) {
            // 수정 없이 검증만 다시: 봇 검사 + 독립 리뷰어(새 세션). FAIL 이면 평소처럼 자동 재수정으로 이어진다
            events.emit(id, IssueEvent.INFO, "검증 재실행 요청(코드 수정 없음): " + abbreviate(raw, 80));
            try {
                verify(s);
            } catch (RuntimeException e) {
                fail(s, "검증 단계(재실행)", e);
            }
            return;
        }
        boolean approve = APPROVE.contains(key);
        try {
            if (IssueSession.DESIGN_WAIT.equals(s.getState())) {
                if (approve) {
                    fix(s, null, note);
                } else {
                    reviseDesign(s, raw);
                }
            } else { // REVIEW_WAIT
                if (approve && note != null) {
                    // 코멘트가 붙은 진행: 반영되지 않은 요청을 둔 채 푸시하지 않는다 → 추가 수정 후 다시 리뷰 확인
                    events.emit(id, IssueEvent.INFO, "진행과 함께 온 코멘트 — 푸시 전에 반영합니다(수정·검증 뒤 다시 리뷰 확인)");
                    fix(s, note);
                } else if (approve) {
                    push(s);
                } else {
                    fix(s, raw);
                }
            }
        } catch (RuntimeException e) {
            fail(s, s.getState() + " 단계", e);
        }
    }

    private void reviseDesign(IssueSession s, String feedback) {
        s.setFeedbackRounds(s.getFeedbackRounds() + 1);
        transition(s, IssueSession.ANALYZING);
        notifier.sendSelf(PFX + "피드백 반영해 설계를 다시 정리합니다…");
        CodingAgent.Result r = runClaude(s, "설계 수정 " + s.getFeedbackRounds(), true, props.agent().analyzeTools(),
                "사용자 피드백:\n" + feedback + "\n\n피드백을 반영해 설계안을 수정하고, 같은 출력 형식(## 작업 유형 / ## 원인 / ## 수정 설계 / ## 영향/위험 / ## 검증 방법 / ## 확인 필요)으로 전체를 다시 작성하세요. "
                        + "피드백이 질문이면 먼저 '## 답변' 절에 답한 뒤 설계안을 이어서 쓰세요. 코드는 아직 수정하지 마세요.");
        if (r.error()) {
            throw new IllegalStateException("설계 수정 실패: " + abbreviate(r.text(), 300));
        }
        s.setDesignText(r.text());
        // 사용자가 피드백에서 "작업 유형: refactor" 처럼 직접 지정하면 그것이 우선, 아니면 설계안
        String forced = parseWorkType("## 작업 유형\n" + feedbackTypeLine(feedback), conv().prefixesOr());
        applyWorkType(s, r.text(), forced);
        sessions.update(s);                           // 재설계 경로: 이전과 같이 호출부가 저장(상태는 곧 toWait 가 갱신)
        toWait(s, IssueSession.DESIGN_WAIT);
        notifyWait(s, PFX + "설계안(수정 " + s.getFeedbackRounds() + ") " + s.ref() + "\n\n" + r.text() + "\n\n" + branchPlan(s) + "\n\n" + askDesign());
    }

    private void fix(IssueSession s, String feedback) {
        fix(s, feedback, null);
    }

    /** approveNote: 설계 승인(첫 수정)과 함께 온 코멘트 — 설계안에 더해 따를 추가 지시로 프롬프트에 붙인다. */
    private void fix(IssueSession s, String feedback, String approveNote) {
        boolean first = feedback == null;
        if (!first) {
            s.setFeedbackRounds(s.getFeedbackRounds() + 1);
        }
        transition(s, IssueSession.FIXING);
        notifier.sendSelf(PFX + (first ? "설계 승인 — 코드 수정을 시작합니다. (수 분 소요)" : "피드백 반영해 코드를 추가 수정합니다…"));
        refs.ensureReferences(s, null);                    // 재기동 뒤 피드백 라운드여도 참고 저장소 worktree·안내를 복원

        Path dir = dirOf(s);
        String rebased = null;
        if (first) {
            // 기준 브랜치(저장소 기본 브랜치)가 분석 때와 달라졌으면(저장소의 기본 브랜치 변경 등) 작업트리를 그 기준으로 다시 받는다
            GitHubClient.Project p = projectReg.project(s.getProjectPath());
            String want = p.defaultBranch();
            if (s.getBaseBranch() == null || !want.equals(s.getBaseBranch())) {
                events.emit(s.getId(), IssueEvent.GIT, "기준 브랜치 변경 " + s.getBaseBranch() + " → " + want + " (작업 유형 " + s.getWorkType() + "): 작업트리 재생성");
                git.prepare(p.path(), p.httpUrl(), want, s.getIssueNumber());
                s.setBaseBranch(want);
                sessions.update(s);
                rebased = want;
            }
        }
        String prompt = first ? prompts.fixPrompt(s) + (rebased == null ? "" : "\n\n참고: 작업트리를 origin/" + rebased + " 기준으로 새로 받았습니다(분석 때와 기준 브랜치가 다름). 파일 내용이 분석 때와 다를 수 있으니 수정 전 다시 읽으세요.")
                + (approveNote == null ? "" : "\n\n사용자가 설계를 승인하면서 남긴 추가 지시(설계안과 어긋나면 이 지시가 우선):\n" + approveNote) :
                "사용자 피드백:\n" + feedback + "\n\n피드백을 반영해 코드를 추가 수정하고, 같은 출력 형식(## 변경 요약 / ## 검증 결과 / ## 커밋 메시지)으로 전체 변경 기준으로 다시 출력하세요. "
                        + "피드백이 질문이면 먼저 '## 답변' 절에 답하세요. git 명령으로 커밋/브랜치를 만들지 마세요.";
        CodingAgent.Result r;
        try {
            r = runClaude(s, first ? "코드 수정" : "추가 수정 " + s.getFeedbackRounds(), true, props.agent().fixTools(), prompt, true);
        } catch (CodingAgent.AgentTimeoutException e) {
            if (timeoutToReview(s, e)) {
                return;
            }
            throw e;
        } catch (CodingAgent.UsageLimitException e) {
            notifier.notifyLimit(e);
            if (interruptedToReview(s, e.getMessage())) {
                limitPaused.put(s.getId(), "FIX");   // 리셋 뒤 자동으로 「이어서 진행」
                return;
            }
            // 아직 아무것도 못 고쳤으면 설계 확인 대기로 되돌려 리셋 뒤 「진행」으로 다시 시작할 수 있게
            events.emit(s.getId(), IssueEvent.ERROR, e.getMessage() + " — 변경 없음, 설계 확인 대기로 되돌립니다", String.valueOf(e));
            toWait(s, IssueSession.DESIGN_WAIT);
            notifyWait(s, PFX + "사용량 한도로 수정을 시작하지 못했습니다 " + s.ref() + ". 리셋(" + usage.limitUntilText() + ") 후 「진행」으로 다시 시작하세요.");
            return;
        }
        afterFix(s, r);
    }

    /**
     * 검증 실패 → 자동 재수정(사용자 피드백 라운드로 세지 않는다). 같은 Claude 세션을 이어가므로 맥락이 유지된다.
     */
    private void fixAuto(IssueSession s, String failureReport) {
        transition(s, IssueSession.FIXING);
        notifier.sendSelf(PFX + "검증 실패 → 자동 재수정 " + s.getVerifyRounds() + "/" + verifier.cfg().maxRetries() + " (" + s.ref() + ")");
        String prompt = "자동 검증에서 실패했습니다. 아래 검사 결과와 리뷰어의 수정 요청을 반영해 코드를 고치세요.\n\n" + failureReport
                + "\n\n같은 출력 형식(## 변경 요약 / ## 검증 결과 / ## 커밋 메시지)으로 전체 변경 기준으로 다시 출력하세요. "
                + "git 명령으로 커밋/브랜치를 만들지 마세요.";
        CodingAgent.Result r;
        try {
            r = runClaude(s, "검증 반영 수정 " + s.getVerifyRounds(), true, props.agent().fixTools(), prompt, true);
        } catch (CodingAgent.AgentTimeoutException e) {
            if (timeoutToReview(s, e)) {
                return;
            }
            throw e;
        } catch (CodingAgent.UsageLimitException e) {
            notifier.notifyLimit(e);
            if (interruptedToReview(s, e.getMessage())) {
                limitPaused.put(s.getId(), "FIX");
                return;
            }
            throw e;
        }
        afterFix(s, r);
    }

    /**
     * 사용량 한도가 풀리면(리셋 시각 경과) 한도 때문에 리뷰 대기에 멈춰 둔 세션을 자동 재개한다 — "FIX" 는 같은 수정 세션을
     * 「이어서 진행」으로, "VERIFY" 는 검증을 다시. 사용자가 그 사이 직접 답했거나(상태가 바뀜) 작업 중이면 건너뛴다.
     */
    private void resumeAfterLimit() {
        if (limitPaused.isEmpty() || usage.isLimited()) {
            return;
        }
        for (Map.Entry<Long, String> en : new ArrayList<>(limitPaused.entrySet())) {
            final long id = en.getKey();
            IssueSession s = sessions.find(id);
            if (s == null || !IssueSession.REVIEW_WAIT.equals(s.getState())) {
                limitPaused.remove(id);               // 이미 사람이 진행/중단했거나 끝남
                continue;
            }
            if (busySessions.contains(id)) {
                continue;
            }
            limitPaused.remove(id);
            final String kind = en.getValue();
            events.emit(id, IssueEvent.REPLY, "자동 재개: 사용량 한도 리셋 → " + ("VERIFY".equals(kind) ? "검증 다시 실행" : "수정 이어서 진행"));
            notifier.sendSelf(PFX + "사용량 한도가 풀려 " + s.ref() + " 을(를) 자동으로 이어갑니다 (" + ("VERIFY".equals(kind) ? "검증 재실행" : "수정 계속") + ").");
            submit(id, () -> {
                IssueSession cur = sessions.find(id);
                if (cur == null || !IssueSession.REVIEW_WAIT.equals(cur.getState())) {
                    return;
                }
                try {
                    if ("VERIFY".equals(kind)) {
                        verify(cur);
                    } else {
                        fix(cur, "이어서 진행 — 사용량 한도로 중단됐던 작업을 중단 지점부터 계속하세요. 이미 반영된 변경은 다시 하지 말고, 남은 항목을 마저 처리한 뒤 전체 기준으로 보고하세요.");
                    }
                } catch (RuntimeException e) {
                    fail(cur, cur.getState() + " 단계(자동 재개)", e);
                }
            });
        }
    }

    /** 수정 세션 결과 처리: diff 기록 → (검증 단계) → 리뷰 대기. */
    private void afterFix(IssueSession s, CodingAgent.Result r) {
        if (r.error()) {
            // 사용량 한도·API 오류 등으로 세션이 끊겨도 작업트리에 변경이 있으면 버리지 않고 리뷰 대기로(「피드백: 이어서 진행」으로 재개)
            if (interruptedToReview(s, "수정 세션 오류: " + abbreviate(r.text(), 200))) {
                return;
            }
            throw new IllegalStateException("수정 실패: " + abbreviate(r.text(), 300));
        }
        Path dir = dirOf(s);
        String stat = git.diffStat(dir);
        events.emit(s.getId(), IssueEvent.GIT, "git diff --stat: " + abbreviate(lastLine(stat), 120), stat);
        s.setChangeSummary(r.text());
        sessions.update(s);
        if (verifier.enabled() && !stat.isBlank()) {
            verify(s);
            return;
        }
        toReviewWait(s, null);
    }

    /**
     * 검증 단계: 봇이 직접 돌리는 결정적 검사(JS 문법·빌드) + 독립 리뷰어 세션(새 Claude 세션, 읽기 전용).
     * 실패면 실패 보고를 피드백으로 자동 재수정(상한 issue.verify.max-retries), 그래도 실패면 보고와 함께 리뷰 대기로 올린다.
     */
    private void verify(IssueSession s) {
        final long id = s.getId();
        transition(s, IssueSession.VERIFYING);
        s.setVerifyRounds(s.getVerifyRounds() + 1);
        sessions.update(s);
        int round = s.getVerifyRounds();
        Path dir = dirOf(s);
        notifier.sendSelf(PFX + "수정 완료 — 검증 " + round + "회차 (" + s.ref() + "): 빌드·정적검사 후 독립 리뷰어가 확인합니다. (수 분)");

        // 1) 결정적 검사
        List<String> changed = git.changedFiles(dir);
        events.emit(id, IssueEvent.INFO, "검증 " + round + "회차 시작 — 변경 파일 " + changed.size() + "개", String.join("\n", changed));
        List<VerifyService.Check> checks = verifier.runChecks(dir, s.getProjectPath(), changed, () -> abortRequested.contains(id));
        for (VerifyService.Check c : checks) {
            events.emit(id, c.ok() || c.skipped() ? IssueEvent.INFO : IssueEvent.ERROR,
                    "[" + c.status() + "] " + c.name() + (c.skipped() ? "" : " (" + c.elapsedMs() / 1000 + "s)"), c.output());
        }
        if (abortRequested.contains(id)) {
            throw new IllegalStateException("검증 중 중단 요청");
        }
        boolean checksOk = VerifyService.allOk(checks);

        // 2) 독립 리뷰어
        VerifyService.Verdict verdict = VerifyService.Verdict.UNKNOWN;
        String reviewText = "";
        if (verifier.cfg().reviewer()) {
            String desc = "";
            try {
                desc = github.issue(s.getProjectPath(), s.getIssueNumber()).description();
            } catch (RuntimeException e) {
                log.debug("이슈 본문 재조회 실패(무시): {}", e.toString());
            }
            String prompt = verifier.reviewerPrompt(s, desc, git.diff(dir, 20000), checks, round);
            String reviewerSession = UUID.randomUUID().toString();
            reviewerSessions.put(id, reviewerSession);
            SettingService.AgentModels am = settings.getAgentModels();
            String model = am.verifyModel() + "/" + am.verifyEffort();
            events.emit(id, IssueEvent.CLAUDE, "▶ 독립 리뷰 시작 (" + model + ", 새 세션" + ")", prompt);
            CodingAgent.Result r = null;
            try {
                r = agent.run(dir, reviewerSession, false, verifier.cfg().tools(), prompts.systemPrompt(s), prompt,
                        (kind, message, detail) -> events.emit(id, kind, message, detail),
                        CodingAgent.Stage.VERIFY);
            } catch (CodingAgent.UsageLimitException e) {
                notifier.notifyLimit(e);                       // 리뷰어는 생략하고(판정 없음) 봇 검사 결과만으로 리뷰 대기로 올린다
                events.emit(id, IssueEvent.ERROR, "독립 리뷰 생략: " + e.getMessage() + " — 리셋 뒤 검증을 자동으로 다시 돌립니다", String.valueOf(e));
                limitPaused.put(id, "VERIFY");
            } finally {
                reviewerSessions.remove(id);
            }
            if (r == null) {
                reviewText = "(리뷰어 실행 불가 — 사용량 한도 도달, 판정 없음. 리셋 " + usage.limitUntilText() + ")";
            } else {
                events.emit(id, IssueEvent.CLAUDE, String.format("■ 독립 리뷰 완료 · %d턴 · 도구 %d회 · %s · %ds%s", r.turns(), r.toolCalls(),
                        r.tokens(), r.elapsedMs() / 1000, r.error() ? " · 오류" : ""), r.text());
                if (r.error()) {
                    if (abortRequested.contains(id)) {
                        throw new IllegalStateException("검증 중 중단 요청");
                    }
                    reviewText = "(리뷰어 실행 오류 — 판정 없음) " + abbreviate(r.text(), 300);
                } else {
                    reviewText = r.text();
                    verdict = VerifyService.parseVerdict(r.text());
                }
            }
        }

        // 3) 종합
        boolean pass = checksOk && verdict != VerifyService.Verdict.FAIL;
        String report = "## 봇 검사\n" + (checks.isEmpty() ? "(없음)" : VerifyService.report(checks))
                + (verifier.cfg().reviewer() ? "\n\n## 독립 리뷰" + (verdict == VerifyService.Verdict.UNKNOWN ? " (판정 불명)" : "") + "\n" + reviewText : "");
        String head = (pass ? "✅ 검증 통과" : "❌ 검증 실패") + " (" + round + "회차)";
        s.setVerifyResult(head + "\n\n" + report);
        sessions.update(s);
        events.emit(id, pass ? IssueEvent.INFO : IssueEvent.ERROR, head + (checksOk ? "" : " — 봇 검사 실패") + (verdict == VerifyService.Verdict.FAIL ? " — 리뷰어 FAIL" : ""), report);

        if (pass) {
            toReviewWait(s, head + (verdict == VerifyService.Verdict.UNKNOWN && verifier.cfg().reviewer() ? " — 리뷰어 판정을 읽지 못해 봇 검사 결과만 반영" : ""));
            return;
        }
        if (round <= verifier.cfg().maxRetries()) {
            fixAuto(s, report);
            return;
        }
        toReviewWait(s, head + " — 자동 재수정 상한(" + verifier.cfg().maxRetries() + "회) 도달. 실패 내역을 보고 피드백을 주거나 중단해 주세요.");
    }

    /** 리뷰 대기로 전이 + 자기방 보고(변경 요약 · 검증 결과 · diff stat). */
    private void toReviewWait(IssueSession s, String verifyLine) {
        Path dir = dirOf(s);
        String stat = git.diffStat(dir);
        toWait(s, IssueSession.REVIEW_WAIT);
        String verifyBlock = "";
        if (verifyLine != null) {
            String review = section(s.getVerifyResult(), "독립 리뷰");
            String reason = section(review, "근거");
            verifyBlock = "\n\n## 검증\n" + verifyLine
                    + (reason.isBlank() || reason.equals(review.strip()) ? "" : "\n리뷰어 근거: " + abbreviate(reason.strip(), 600))
                    + "\n자세한 검사 결과: " + dashboardUrl(s) + " (검증 탭)";
        }
        notifyWait(s, PFX + "수정 완료 " + s.ref() + "\n\n" + s.getChangeSummary()
                + verifyBlock
                + "\n\n## git diff --stat\n" + (stat.isBlank() ? "(변경 없음)" : stat.strip())
                + "\n\n" + askReview());
    }

    private void push(IssueSession s) {
        Path dir = dirOf(s);
        if (!git.hasChanges(dir)) {
            toWait(s, IssueSession.REVIEW_WAIT);
            notifyWait(s, PFX + "작업트리에 변경이 없어 푸시할 내용이 없습니다. 피드백을 주시거나 '중단'해 주세요.");
            return;
        }
        transition(s, IssueSession.PUSHING);
        GitHubClient.Project p = projectReg.project(s.getProjectPath());
        String workType = s.getWorkType() == null ? "fix" : s.getWorkType();
        String branch = git.branchName(workType, s.getIssueNumber());        // 컨벤션: {유형}/{이슈번호}
        String prBase = p.defaultBranch();                                // PR 대상 = 기본 브랜치(작업트리 기준과 같다)
        if (s.getBaseBranch() == null) {
            s.setBaseBranch(p.defaultBranch());
        }
        ensureChangeSummary(s);                       // 중단·한도로 보고가 없으면 diff 로 요약·커밋 메시지를 새로 만든다
        String commitMsg = commitMessage(s);
        String sha;
        try {
            // 사람이 같은 이슈 브랜치를 이미 쓰고 있거나 재실행: 덮지 않고 -ai(-r시각) 로 구분
            branch = uniqueBranch(branch, b -> git.remoteBranchExists(dir, b), java.time.LocalDateTime.now());
            events.emit(s.getId(), IssueEvent.GIT, "브랜치 " + branch + " 생성 · 커밋 · 푸시", commitMsg);
            sha = git.commitAndPush(dir, branch, commitMsg);
        } catch (RuntimeException e) {
            // 푸시 실패(네트워크/권한)는 세션을 죽이지 않는다 — 변경은 작업트리에 그대로 있으니 리뷰 대기로 돌아가 다시 시도할 수 있게
            events.emit(s.getId(), IssueEvent.ERROR, "푸시 실패: " + abbreviate(e.getMessage(), 300), String.valueOf(e));
            toWait(s, IssueSession.REVIEW_WAIT);
            notifyWait(s, PFX + "⚠️ 푸시 실패 " + s.ref() + "\n" + abbreviate(e.getMessage(), 500)
                    + "\n변경은 보존되어 있습니다. 「진행」으로 다시 시도하거나 「중단」해 주세요.");
            return;
        }
        s.setBranchName(branch);
        s.setCommitSha(sha);
        sessions.update(s);
        events.emit(s.getId(), IssueEvent.GIT, "푸시 완료 " + sha + " → origin/" + branch);

        String branchUrl = p.webUrl() + "/tree/" + branch;
        String summary = section(s.getChangeSummary(), "변경 요약");
        String prUrl = null;
        StringBuilder extra = new StringBuilder();
        if (props.createPr()) {
            try {
                String title = "Draft: " + firstLine(commitMsg);
                String verify = section(s.getChangeSummary(), "검증 결과");
                // FR-305 가정: PR 본문에는 이슈를 닫는 참조를 쓰지 않는다(이슈 번호 언급만). 닫기는 커밋 메시지의 Resolves 가 기본 브랜치 병합 때 한다.
                String desc = "이슈: #" + s.getIssueNumber()
                        + "\n브랜치 `" + branch + "` (" + s.getBaseBranch() + " 기준) → `" + prBase + "`"
                        + "\n\n## 변경 요약\n" + summary
                        + (verify.isBlank() || verify.equals(s.getChangeSummary().strip()) ? "" : "\n\n## 검증 결과\n" + verify)
                        + "\n\n---\n_" + agentName() + " 이슈 에이전트가 생성한 PR입니다. 리뷰 후 Draft 를 해제하세요._";
                prUrl = github.createPullRequest(p.path(), branch, prBase, title, desc);
                s.setPrUrl(prUrl);
                sessions.update(s);
                events.emit(s.getId(), IssueEvent.REMOTE, "Draft PR 생성: " + prUrl);
            } catch (RuntimeException e) {
                events.emit(s.getId(), IssueEvent.ERROR, "PR 생성 실패: " + abbreviate(e.getMessage(), 200));
                log.warn("PR 생성 실패 {}: {}", s.ref(), e.toString());
                extra.append("\n⚠️ PR 생성 실패: ").append(e.getMessage());
            }
        }
        if (props.commentOnIssue()) {
            try {
                String body = ":robot: 수정 브랜치를 푸시했습니다: `" + branch + "` (" + sha + ")\n\n"
                        + "## 변경 요약\n" + summary
                        + (prUrl != null && !prUrl.isBlank() ? "\n\nPR: " + prUrl : "\n\n브랜치: " + branchUrl)
                        + "\n\n_" + agentName() + " 이슈 에이전트_";
                github.comment(p.path(), s.getIssueNumber(), body);
                events.emit(s.getId(), IssueEvent.REMOTE, "이슈 #" + s.getIssueNumber() + " 에 코멘트 남김");
            } catch (RuntimeException e) {
                events.emit(s.getId(), IssueEvent.ERROR, "이슈 코멘트 실패: " + abbreviate(e.getMessage(), 200));
                log.warn("이슈 코멘트 실패 {}: {}", s.ref(), e.toString());
                extra.append("\n⚠️ 이슈 코멘트 실패: ").append(e.getMessage());
            }
        }
        transition(s, IssueSession.DONE);
        git.cleanup(s.getProjectPath(), s.getIssueNumber());
        notifier.sendSelf(PFX + "완료 " + s.ref() + " — " + s.getIssueTitle()
                + "\n브랜치: " + branch + " (" + sha + ")\n" + branchUrl
                + (prUrl != null && !prUrl.isBlank() ? "\nPR: " + prUrl : "")
                + extra);
        startNextIfIdle();
    }

    private void abort(long id, String reason) {
        abortRequested.remove(id);
        IssueSession s = sessions.find(id);
        if (s == null || !s.isActive()) {
            return;
        }
        git.cleanup(s.getProjectPath(), s.getIssueNumber());
        s.setLastError(reason);
        events.emit(s.getId(), IssueEvent.INFO, "중단 (" + reason + ") — 세션 작업트리 제거");
        transition(s, IssueSession.ABORTED);
        notifier.sendSelf(PFX + "중단됨 " + s.ref() + " (" + reason + "). 작업트리를 정리했습니다. 다시 시작: 이슈 " + s.ref());
        startNextIfIdle();
    }

    private void fail(IssueSession s, String stage, Exception e) {
        if (abortRequested.contains(s.getId())) {   // 사용자가 중단을 눌러 Claude 가 죽은 것 → 실패가 아니라 중단
            log.info("이슈 세션 {} {} 중 사용자 중단", s.ref(), stage);
            abort(s.getId(), "사용자 요청");
            return;
        }
        log.error("이슈 세션 {} {} 실패: {}", s.ref(), stage, e.toString(), e);
        s.setLastError(stage + ": " + abbreviate(e.getMessage(), 500));
        events.emit(s.getId(), IssueEvent.ERROR, stage + " 실패: " + abbreviate(e.getMessage(), 300), String.valueOf(e));
        transition(s, IssueSession.FAILED);
        git.cleanup(s.getProjectPath(), s.getIssueNumber());
        notifier.sendSelf(PFX + "실패 " + s.ref() + " (" + stage + ")\n" + abbreviate(e.getMessage(), 600)
                + "\n다시 시작: 이슈 " + s.ref());
        alert.alert("이슈 에이전트 " + s.ref() + " " + stage, e);
        startNextIfIdle();
    }

    /** 대기 상태로 전환. 답변은 도착하는 순간 라우터가 {@link #deliverReply} 로 전달한다. */
    private void toWait(IssueSession s, String state) {
        transition(s, state);
        prefetchIfPossible();                         // 사용자 확인을 기다리는 동안 다음 이슈를 미리 분석
    }

    /** 상태 전이 + DB 저장 + STATE 이벤트(모니터 스테퍼/타임라인 원천). */
    void transition(IssueSession s, String state) {
        String from = s.getState();
        if (IssueSession.DESIGN_WAIT.equals(state) || IssueSession.REVIEW_WAIT.equals(state)) {
            waitGenerations.merge(s.getId(), 1L, Long::sum);   // 상태를 저장하기 전에 올린다 — 새 대기 상태를 본 답변은 새 세대를 본다
        }
        s.setState(state);
        sessions.update(s);
        events.emit(s.getId(), IssueEvent.STATE, from + " → " + state, state);
    }

    /** Claude 실행을 감싸 시작/종료/도구 활동을 이벤트로 남긴다. */
    private CodingAgent.Result runClaude(IssueSession s, String label, boolean resume, List<String> tools,
                                               String prompt) {
        return runClaude(s, label, resume, tools, prompt, false);
    }

    private CodingAgent.Result runClaude(IssueSession s, String label, boolean resume, List<String> tools,
                                               String prompt, boolean fixStage) {
        final long id = s.getId();
        SettingService.AgentModels am = settings.getAgentModels();
        String modelLabel = fixStage ? am.devModel() + "/" + am.devEffort() : am.designModel() + "/" + am.designEffort();
        events.emit(id, IssueEvent.CLAUDE, "▶ " + label + " 시작 (" + modelLabel
                + (resume ? ", 세션 이어서" : ", 새 세션") + ")", prompt);
        CodingAgent.Result r;
        try {
            r = agent.run(dirOf(s), s.getClaudeSessionId(), resume, tools,
                    prompts.systemPrompt(s), prompt, (kind, message, detail) -> {
                        events.emit(id, kind, message, detail);
                        killIfAbortRequested(id, s.getClaudeSessionId());
                    }, fixStage);
        } finally {
            refs.guardReferences(id);                      // 타임아웃·실패로 끝나도 참고 저장소는 되돌린다
        }
        events.emit(id, IssueEvent.CLAUDE, String.format("■ %s 완료 · %d턴 · 도구 %d회 · %s · %ds%s", label, r.turns(),
                r.toolCalls(), r.tokens(), r.elapsedMs() / 1000, r.error() ? " · 오류" : ""), r.text());
        return r;
    }

    /**
     * 중단 요청이 프로세스 생성 전(kill 이 찾을 프로세스가 아직 없을 때)에 왔다면, 프로세스가 뜬 뒤 첫 활동에서 바로 종료한다.
     * 프로세스가 이미 중단 표시를 받은 뒤 뜨는 경우의 안전망이다(이미 죽였다면 kill 은 false 를 돌려줄 뿐).
     */
    private void killIfAbortRequested(long id, String claudeSessionId) {
        if (abortRequested.contains(id) && agent.kill(claudeSessionId)) {
            events.emit(id, IssueEvent.INFO, "중단 요청 — 뒤늦게 뜬 Claude 프로세스 종료");
        }
    }

    // ---------------------------------------------------------------- 모니터 조회

    public boolean isBusy() {
        return !busySessions.isEmpty();
    }

    /** 지금 Claude 가 돌고 있는 세션의 실행 정보(모델·노력·단계·시작 시각) — 대시보드 "실행 중인 모델" 표시용. 선분석 세션 포함. */
    public Map<Long, CodingAgent.RunInfo> runningInfo() {
        Map<Long, CodingAgent.RunInfo> out = new LinkedHashMap<>();
        if (!props.enabled()) {
            return out;
        }
        List<IssueSession> all = new ArrayList<>(sessions.findActiveAll());
        IssueSession pre = sessions.findPreparing();
        if (pre != null) {
            all.add(pre);
        }
        for (IssueSession s : all) {
            CodingAgent.RunInfo ri = agent.runInfo(s.getClaudeSessionId());
            if (ri == null) {
                ri = agent.runInfo(reviewerSessions.get(s.getId()));
            }
            if (ri != null) {
                out.put(s.getId(), ri);
            }
        }
        return out;
    }

    /** 워커가 작업 중인 세션 id 들(대시보드가 해당 세션의 답변 버튼을 잠근다). */
    public Set<Long> busySessionIds() {
        return Set.copyOf(busySessions);
    }

    public int concurrency() {
        return concurrency;
    }

    /** 활성 세션 전부(오래된 순). */
    public List<IssueSession> activeSessions() {
        return props.enabled() ? sessions.findActiveAll() : List.of();
    }

    /** 대표 활성 세션: 확인 대기 중인 것이 있으면 그중 첫 건, 없으면 첫 활성 건. */
    public IssueSession activeSession() {
        List<IssueSession> a = activeSessions();
        return a.stream().filter(IssueSession::isWaiting).findFirst().orElse(a.isEmpty() ? null : a.get(0));
    }

    public IssueSession nextSession() {
        if (!props.enabled()) {
            return null;
        }
        IssueSession r = sessions.findReady();
        if (r == null) {
            r = sessions.findPreparing();
        }
        return r != null ? r : sessions.findNextNew();
    }

    public IssueSession session(long id) {
        return sessions.find(id);
    }

    public List<IssueEvent> events(long sessionId, long afterId, int limit) {
        return events.events(sessionId, afterId, limit);
    }

    public IssueEvent event(long id) {
        return events.event(id);
    }

    /**
     * 세션의 변경 내용. 수정 중/리뷰 대기면 작업트리 diff, 푸시 후면 커밋 diff. 그 외엔 null.
     * 작업트리는 활성 세션 1건만 쓰므로 다른 세션이 진행 중이면 과거 세션의 작업트리 diff 는 보여주지 않는다.
     */
    public String diffFor(long id, int maxChars) {
        IssueSession s = sessions.find(id);
        if (s == null) {
            return null;
        }
        try {
            if (s.getCommitSha() != null && !s.getCommitSha().isBlank()) {
                Path base = git.repoDir(s.getProjectPath());  // 커밋 객체는 기준 clone 과 공유되므로 worktree 제거 후에도 조회 가능
                return Files.isDirectory(base.resolve(".git")) ? git.show(base, s.getCommitSha(), maxChars) : null;
            }
            Path dir = dirOf(s);
            if (!Files.exists(dir.resolve(".git"))) {
                return null;
            }
            if (IssueSession.FIXING.equals(s.getState()) || IssueSession.REVIEW_WAIT.equals(s.getState())
                    || IssueSession.PUSHING.equals(s.getState())) {
                return git.diff(dir, maxChars);
            }
        } catch (RuntimeException e) {
            return "(diff 조회 실패) " + e.getMessage();
        }
        return null;
    }

    // ---------------------------------------------------------------- 프롬프트

    // ---------------------------------------------------------------- 참고 저장소(다른 프로젝트 읽기 전용)

    /**
     * 수정 단계가 실행 상한(전체/무응답)에 걸렸을 때: 작업트리에 변경이 있으면 버리지 않고 리뷰 대기로 넘겨
     * 사용자가 diff 를 보고 「피드백: 이어서 진행」으로 같은 Claude 세션을 계속할 수 있게 한다. 변경이 없으면 false(→ 실패 처리).
     */
    private boolean timeoutToReview(IssueSession s, CodingAgent.AgentTimeoutException e) {
        return interruptedToReview(s, e.getMessage());
    }

    /** 수정 세션이 비정상 종료(상한·한도·오류)했을 때 작업트리 변경이 있으면 보존한 채 리뷰 대기로. 변경이 없으면 false(→ 실패 처리). */
    private boolean interruptedToReview(IssueSession s, String reason) {
        if (abortRequested.contains(s.getId())) {
            return false;
        }
        String stat;
        try {
            stat = git.diffStat(dirOf(s));
        } catch (RuntimeException ex) {
            return false;
        }
        if (stat.isBlank()) {
            return false;
        }
        events.emit(s.getId(), IssueEvent.ERROR, "수정 단계 중단: " + reason + " — 작업트리 변경을 보존하고 리뷰 대기로 넘깁니다", stat);
        // 이전 라운드의 진짜 요약(## 변경 요약/## 커밋 메시지)이 있으면 지우지 않는다 — 안내문이 커밋 제목·PR 본문으로 올라간 사고(11-13 MR !2)
        String note = "## 중단 안내\n⏱ " + reason + "\n세션이 중간에 끊겨 이번 라운드의 보고가 없습니다. 아래 diff --stat 과 대시보드 diff 로 확인하세요.\n"
                + "이어서 하려면 「피드백: 이어서 진행」(같은 세션을 재개해 남은 작업을 계속), 이대로 올리려면 「진행」(푸시 전에 변경 요약을 다시 생성합니다).";
        String prev = s.getChangeSummary();
        s.setChangeSummary(hasRealSummary(prev) ? prev.strip() + "\n\n" + note : note);
        sessions.update(s);
        toReviewWait(s, null);
        return true;
    }
    // ---------------------------------------------------------------- 대상 프로젝트(위임 — 구현은 IssueProjects)

    public List<Map<String, Object>> projectList() {
        return projectReg.projectList();
    }

    public String addProject(String path) {
        return projectReg.addProject(path);
    }

    public String removeProject(String path) {
        return projectReg.removeProject(path);
    }

    public Map<String, Object> repoList(boolean refresh) {
        return projectReg.repoList(refresh);
    }

    public Map<String, Object> setProjects(List<String> paths) {
        return projectReg.setProjects(paths);
    }

    // ---------------------------------------------------------------- 유틸

    /**
     * 푸시 직전: 변경 요약에 에이전트의 진짜 보고가 없으면(중단·한도로 끊김) 읽기 전용 Claude 세션이 작업트리 diff 를 보고
     * "## 변경 요약 / ## 커밋 메시지" 를 새로 쓴다. 실패하면 기존 내용 그대로(커밋 메시지는 폴백 제목).
     */
    private void ensureChangeSummary(IssueSession s) {
        if (hasRealSummary(s.getChangeSummary())) {
            return;
        }
        final long id = s.getId();
        Path dir = dirOf(s);
        String stat = git.diffStat(dir);
        String diff = git.diff(dir, 60_000);
        String prompt = "작업트리의 변경을 보고 보고서를 작성하세요(코드를 수정하지 마세요). 이 변경은 이슈 '" + s.getIssueTitle() + "' 에 대한 것입니다.\n\n"
                + "--- git diff --stat ---\n" + stat + "\n\n--- git diff (앞부분, 생략될 수 있음) ---\n" + diff
                + "\n\n다음 형식으로만 출력하세요(전체 1500자 이내):\n## 변경 요약\n(모듈/파일 묶음별 한 줄씩, 무엇을 왜 바꿨는지)\n"
                + "## 커밋 메시지\n(첫 줄은 `feat|fix|docs|style|refactor|test|chore: 제목`(50자 이내, 이 작업은 " + commitTypeFor(s.getWorkType())
                + " 권장), 빈 줄, 본문 2~5줄. 마지막 줄에 'Resolves #" + s.getIssueNumber() + "')";
        events.emit(id, IssueEvent.INFO, "변경 요약이 없어 diff 로 다시 생성합니다(읽기 전용 세션)");
        try {
            CodingAgent.Result r = agent.run(dir, UUID.randomUUID().toString(), false, props.agent().analyzeTools(), prompts.systemPrompt(s), prompt,
                    (kind, message, detail) -> events.emit(id, kind, message, detail), CodingAgent.Stage.ANALYZE);
            events.emit(id, IssueEvent.CLAUDE, String.format("■ 변경 요약 생성 · %d턴 · %s · %ds%s", r.turns(), r.tokens(), r.elapsedMs() / 1000,
                    r.error() ? " · 오류" : ""), r.text());
            if (!r.error() && hasRealSummary(r.text())) {
                String prev = s.getChangeSummary();
                String note = prev == null ? "" : section(prev, "중단 안내");
                s.setChangeSummary(r.text().strip() + (note.isBlank() || note.equals(prev.strip()) ? "" : "\n\n## 중단 안내\n" + note));
                sessions.update(s);
            }
        } catch (RuntimeException e) {
            events.emit(id, IssueEvent.ERROR, "변경 요약 생성 실패(기존 내용으로 진행): " + abbreviate(e.getMessage(), 200));
        }
    }

    private String commitMessage(IssueSession s) {
        String summary = s.getChangeSummary();
        // "## 커밋 메시지" 절이 없으면 section() 이 본문 전체를 돌려준다 → 그대로 쓰면 보고서 전체가 커밋 제목이 된다(11-13 실측) → 폴백
        boolean hasCommitSection = summary != null && Pattern.compile("(?m)^##\\s*커밋 메시지\\s*$").matcher(summary).find();
        String sec = hasCommitSection ? section(summary, "커밋 메시지") : "";
        String msg = sec.replaceAll("(?m)^```.*$", "").strip();
        if (msg.isBlank() || msg.length() < 8) {
            msg = commitTypeFor(s.getWorkType()) + ": " + abbreviate(s.getIssueTitle(), 60) + " (#" + s.getIssueNumber() + ")\n\nResolves #" + s.getIssueNumber();
        } else if (!closesIssue(msg, s.getIssueNumber())) {
            // 이슈는 GitHub 정책으로 닫는다: 이 커밋이 기본 브랜치에 병합되면 닫는 키워드(Resolves)가 이슈를 닫는다(PR 본문에는 닫기 참조를 두지 않는다)
            msg = msg + "\n\nResolves #" + s.getIssueNumber();
        }
        // 첫 줄을 컨벤션 타입 접두어로 정규화(모델이 빠뜨렸을 때)
        int nl = msg.indexOf('\n');
        String head = nl < 0 ? msg : msg.substring(0, nl);
        String rest = nl < 0 ? "" : msg.substring(nl);
        return conventionalTitle(head, s.getWorkType()) + rest;
    }

    /** PR 본문·이슈 코멘트 서명에 쓰는 에이전트 이름 — 커밋 author(`issue.git-user-name`)와 같게. */
    private String agentName() {
        String n = props.gitUserName();
        return n == null || n.isBlank() ? "dev-agent" : n.strip();
    }

    private IssueSession newSession(GitHubClient.Project p, GitHubClient.Issue is) {
        IssueSession s = new IssueSession();
        s.setProjectPath(p.path());
        s.setIssueNumber(is.iid());
        s.setIssueTitle(is.title());
        s.setIssueUrl(is.webUrl());
        s.setDefaultBranch(p.defaultBranch());
        s.setState(IssueSession.NEW);
        return s;
    }

    private List<String> safeNotes(String projectPath, long iid) {
        try {
            return github.issueNotes(projectPath, iid, 30);
        } catch (RuntimeException e) {
            log.debug("이슈 노트 조회 실패(무시): {}", e.toString());
            return new ArrayList<>();
        }
    }

    /** 세션에 속하지 않는 작업(스캔, 다음 건 시작). */
    private void submit(Runnable task) {
        worker.submit(() -> {
            try {
                task.run();
            } catch (RuntimeException e) {
                log.error("이슈 에이전트 작업 오류: {}", e.toString(), e);
            }
        });
    }

    /**
     * 세션 작업: 같은 세션의 작업은 체인으로 직렬화(답변 두 번 → 순서대로), 다른 세션끼리는 워커 풀에서 병렬.
     * 실행 중엔 busySessions 에 올려 답변 수신을 막고 대시보드에 "작업 중" 으로 보인다.
     */
    private void submit(long sessionId, Runnable task) {
        sessionChains.compute(sessionId, (id, prev) -> {
            java.util.concurrent.CompletableFuture<Void> base = prev == null ? java.util.concurrent.CompletableFuture.completedFuture(null) : prev;
            return base.handle((v, e) -> null).thenRunAsync(() -> {
                busySessions.add(sessionId);
                try {
                    task.run();
                } catch (RuntimeException e) {
                    log.error("이슈 세션 {} 작업 오류: {}", sessionId, e.toString(), e);
                } finally {
                    busySessions.remove(sessionId);
                }
            }, worker);
        });
    }

    private boolean isBusy(long sessionId) {
        return busySessions.contains(sessionId);
    }

    private int activeCount() {
        return sessions.findActiveAll().size();
    }

}

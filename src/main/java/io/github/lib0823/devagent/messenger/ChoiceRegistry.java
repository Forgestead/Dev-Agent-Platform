package io.github.lib0823.devagent.messenger;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/**
 * 선택지(버튼) 등록부(06 §4.2 규칙 1~3). 코어가 만든 버튼 id 와 그 뜻(동작 종류 + 문자열 인자)을 메모리에만 보관한다.
 * <p>
 * 이 클래스는 <b>메신저 중립 데이터만</b> 다룬다 — 뜻의 해석·실행은 {@code command/} 가 한다(확인 대기 버튼은 {@code issue/} 가 만들고
 * 처리는 {@code command/} 가 하므로, 둘이 모두 참조할 수 있도록 {@code messenger/} 에 둔다. {@code messenger} 는 {@code issue}·{@code research} 를 모른다).
 * <ul>
 *   <li>id: {@link SecureRandom} 12바이트 → base64url(패딩 없음) 16자. 충돌하면 다시 만든다.</li>
 *   <li>수명: 메뉴 30분 · 답장 입력 10분 · 확인 대기 72시간. 개수 상한 300(넘으면 만료 → 사용됨 → 가장 오래된 순으로 버린다).</li>
 *   <li>한 번만 쓰는 항목은 {@link #claim} 이 확인과 사용 표시를 한 번에(원자적으로) 한다 — 수신 루프와 워커가 동시에 부른다.</li>
 *   <li>저장하지 않는다: 재시작하면 모두 사라진다(OI-52).</li>
 * </ul>
 */
@Component
public class ChoiceRegistry {

    // ---- 동작 종류(코어 내부 약속. 어댑터는 모른다)
    public static final String ASK_PROJECT = "ask.project";
    public static final String ISSUE_REPO = "issue.repo";
    public static final String ISSUE_PICK = "issue.pick";
    public static final String REMOVE_PICK = "remove.pick";
    public static final String REMOVE_CONFIRM = "remove.confirm";
    public static final String REMOVE_CANCEL = "remove.cancel";
    public static final String WAIT_APPROVE = "wait.approve";
    public static final String WAIT_DIFF = "wait.diff";
    public static final String WAIT_VERIFY = "wait.verify";
    public static final String WAIT_FEEDBACK = "wait.feedback";
    public static final String WAIT_ABORT = "wait.abort";
    public static final String WAIT_ABORT_CONFIRM = "wait.abort.confirm";
    public static final String WAIT_ABORT_CANCEL = "wait.abort.cancel";
    public static final String INPUT_ASK = "input.ask";
    public static final String INPUT_FEEDBACK = "input.feedback";

    // ---- 인자 이름
    public static final String ARG_PROJECT = "project";
    public static final String ARG_NUMBER = "number";
    public static final String ARG_SESSION = "session";
    public static final String ARG_STATE = "state";
    public static final String ARG_GENERATION = "generation";
    public static final String ARG_REF = "ref";
    public static final String ARG_MESSAGE = "message";

    // ---- 수명·상한(설정으로 빼지 않는다)
    public static final long MENU_TTL_MS = 30L * 60_000;
    public static final long INPUT_TTL_MS = 10L * 60_000;
    public static final long WAIT_TTL_MS = 72L * 3_600_000;
    public static final int MAX_ENTRIES = 300;

    private static final int ID_BYTES = 12;   // base64url 16자

    /** 조회 결과 구분. */
    public enum Status { UNKNOWN, EXPIRED, USED, VALID }

    /** 등록된 선택지의 뜻(중립 데이터). */
    public record Entry(String id, String kind, Map<String, String> args, long expiresAtMs, boolean once) {
        public String arg(String name) {
            return args.get(name);
        }
    }

    /** 조회 결과. {@code entry} 는 {@code UNKNOWN} 이면 null. */
    public record Lookup(Status status, Entry entry) {
    }

    private static final class Slot {
        final Entry entry;
        final String group;   // 짝 버튼 묶음(없으면 null)
        boolean used;

        Slot(Entry entry, String group) {
            this.entry = entry;
            this.group = group;
        }
    }

    private final SecureRandom random = new SecureRandom();
    private final LongSupplier clock;
    /** 등록 순서(오래된 것이 앞). 모든 접근은 {@code this} 로 동기화한다. */
    private final Map<String, Slot> slots = new LinkedHashMap<>();

    @Autowired
    public ChoiceRegistry() {
        this(System::currentTimeMillis);
    }

    /** 시험용: 시각(밀리초)을 주입한다. */
    public ChoiceRegistry(LongSupplier clock) {
        this.clock = clock;
    }

    /** 새 선택지를 등록하고 id 를 돌려준다. 상한을 넘으면 {@link #makeRoom} 순서로 버린다. */
    public String register(String kind, Map<String, String> args, long ttlMs, boolean once) {
        return register(kind, args, ttlMs, once, null);
    }

    /**
     * 묶음(group)에 속한 선택지를 등록한다. 같은 묶음의 항목 하나를 {@link #claim} 하면 묶음 전체가 사용 표시된다
     * ([빼기]/[취소]처럼 둘 중 하나만 처리돼야 하는 짝 버튼). 묶음 이름은 {@link #newGroup()} 으로 받는다.
     */
    public synchronized String register(String kind, Map<String, String> args, long ttlMs, boolean once, String group) {
        String id = newId();
        while (slots.containsKey(id)) {
            id = newId();
        }
        makeRoom();
        slots.put(id, new Slot(new Entry(id, kind, Map.copyOf(args), clock.getAsLong() + ttlMs, once), group));
        return id;
    }

    /** 새 묶음 이름(추측할 필요 없는 내부 표지). */
    public String newGroup() {
        return newId();
    }

    /** 상한이면 만료된 것을 모두, 그래도 가득이면 사용 표시된 것, 그다음 가장 오래된 것 순으로 한 칸씩 비운다. */
    private void makeRoom() {
        if (slots.size() < MAX_ENTRIES) {
            return;
        }
        slots.values().removeIf(s -> clock.getAsLong() >= s.entry.expiresAtMs());
        while (slots.size() >= MAX_ENTRIES) {
            String victim = slots.entrySet().stream().filter(en -> en.getValue().used).map(Map.Entry::getKey).findFirst()
                    .orElseGet(() -> slots.keySet().iterator().next());
            slots.remove(victim);
        }
    }

    /** 사용 표시 없이 조회(답장 입력이 {@code /} 명령인지 판단하기 전처럼 소모하면 안 될 때). */
    public synchronized Lookup peek(String id) {
        Slot slot = id == null ? null : slots.get(id);
        if (slot == null) {
            return new Lookup(Status.UNKNOWN, null);
        }
        return new Lookup(statusOf(slot), slot.entry);
    }

    /** 조회하고, 한 번만 쓰는 항목이 유효하면 같은 임계 구역에서 사용 표시를 한다(두 스레드가 동시에 눌러도 하나만 VALID). */
    public synchronized Lookup claim(String id) {
        Lookup found = peek(id);
        if (found.status() == Status.VALID && found.entry().once()) {
            Slot slot = slots.get(id);
            slot.used = true;
            if (slot.group != null) {
                slots.values().stream().filter(s -> slot.group.equals(s.group)).forEach(s -> s.used = true);
            }
        }
        return found;
    }

    public synchronized int size() {
        return slots.size();
    }

    private Status statusOf(Slot slot) {
        if (clock.getAsLong() >= slot.entry.expiresAtMs()) {
            return Status.EXPIRED;
        }
        return slot.used ? Status.USED : Status.VALID;
    }

    private String newId() {
        byte[] bytes = new byte[ID_BYTES];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}

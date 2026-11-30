package io.github.lib0823.devagent.messenger;

import io.github.lib0823.devagent.messenger.ChoiceRegistry.Lookup;
import io.github.lib0823.devagent.messenger.ChoiceRegistry.Status;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-035 ⑥ 등록부: id 형식·수명 경계·301번째 등록·한 번만 쓰기(동시 포함). */
class ChoiceRegistryTest {

    private static final Pattern URL_SAFE_16 = Pattern.compile("[A-Za-z0-9_-]{16}");
    private static final Map<String, String> ARGS = Map.of("project", "acme/shop");

    private final AtomicLong now = new AtomicLong(1_000_000);
    private final ChoiceRegistry registry = new ChoiceRegistry(now::get);

    @Test
    void tc035_idsAreSixteenUrlSafeCharsAndDistinct() {
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < 200; i++) {
            String id = registry.register(ChoiceRegistry.ASK_PROJECT, ARGS, ChoiceRegistry.MENU_TTL_MS, true);
            assertTrue(URL_SAFE_16.matcher(id).matches(), id);
            ids.add(id);
        }
        // 상한 300 안이라 하나도 버려지지 않았다
        assertEquals(200, ids.size());
        assertEquals(200, registry.size());
    }

    @Test
    void tc035_unknownIdIsUnknown() {
        assertEquals(Status.UNKNOWN, registry.claim("nope").status());
        assertEquals(Status.UNKNOWN, registry.peek(null).status());
    }

    @Test
    void tc035_lifetimeBoundaries_menu30m_input10m_wait72h() {
        String menu = registry.register(ChoiceRegistry.ISSUE_REPO, ARGS, ChoiceRegistry.MENU_TTL_MS, false);
        String input = registry.register(ChoiceRegistry.INPUT_ASK, ARGS, ChoiceRegistry.INPUT_TTL_MS, true);
        String wait = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);

        now.addAndGet(10 * 60_000 - 1);
        assertEquals(Status.VALID, registry.peek(input).status());
        now.addAndGet(1);
        assertEquals(Status.EXPIRED, registry.peek(input).status());
        assertEquals(Status.VALID, registry.peek(menu).status());

        now.addAndGet(20 * 60_000 - 1);   // 총 30분 - 1ms
        assertEquals(Status.VALID, registry.peek(menu).status());
        now.addAndGet(1);
        assertEquals(Status.EXPIRED, registry.peek(menu).status());

        now.addAndGet(72L * 3_600_000 - 30 * 60_000 - 1);   // 총 72시간 - 1ms
        assertEquals(Status.VALID, registry.peek(wait).status());
        now.addAndGet(1);
        assertEquals(Status.EXPIRED, registry.peek(wait).status());
    }

    @Test
    void tc035_onceEntryIsUsedAfterFirstClaim_butRepeatableEntryIsNot() {
        String once = registry.register(ChoiceRegistry.WAIT_APPROVE, ARGS, ChoiceRegistry.WAIT_TTL_MS, true);
        String many = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);

        assertEquals(Status.VALID, registry.peek(once).status());   // peek 는 소모하지 않는다
        assertEquals(Status.VALID, registry.claim(once).status());
        assertEquals(Status.USED, registry.claim(once).status());
        assertEquals(Status.VALID, registry.claim(many).status());
        assertEquals(Status.VALID, registry.claim(many).status());
    }

    @Test
    void tc035_entryCarriesKindAndArgs() {
        String id = registry.register(ChoiceRegistry.ISSUE_PICK, Map.of("project", "acme/shop", "number", "12"), 1000, true);

        Lookup l = registry.claim(id);

        assertEquals(ChoiceRegistry.ISSUE_PICK, l.entry().kind());
        assertEquals("12", l.entry().arg("number"));
    }

    @Test
    void tc035_301stRegistrationDropsTheOldest() {
        String first = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        String second = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        for (int i = 2; i < ChoiceRegistry.MAX_ENTRIES; i++) {
            registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        }
        assertEquals(ChoiceRegistry.MAX_ENTRIES, registry.size());
        assertEquals(Status.VALID, registry.peek(first).status());

        registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);   // 301번째

        assertEquals(ChoiceRegistry.MAX_ENTRIES, registry.size());
        assertEquals(Status.UNKNOWN, registry.peek(first).status());
        assertEquals(Status.VALID, registry.peek(second).status());
    }

    @Test
    void tc035_twoThreadsClaimingTheSameOnceEntry_onlyOneIsValid() throws Exception {
        String id = registry.register(ChoiceRegistry.WAIT_APPROVE, ARGS, ChoiceRegistry.WAIT_TTL_MS, true);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<Status> a = pool.submit(() -> { go.await(); return registry.claim(id).status(); });
            Future<Status> b = pool.submit(() -> { go.await(); return registry.claim(id).status(); });
            go.countDown();
            assertEquals(Set.of(Status.VALID, Status.USED), Set.of(a.get(), b.get()));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void tc035_registerAtCapacity_dropsExpiredFirst_soLongLivedEntriesSurvive() {
        String longLived = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        for (int i = 1; i < ChoiceRegistry.MAX_ENTRIES; i++) {
            registry.register(ChoiceRegistry.ISSUE_REPO, ARGS, ChoiceRegistry.MENU_TTL_MS, false);
        }
        now.addAndGet(ChoiceRegistry.MENU_TTL_MS + 1);   // 메뉴 항목만 만료

        registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);   // 301번째

        assertEquals(Status.VALID, registry.peek(longLived).status());
        assertEquals(2, registry.size());
    }

    @Test
    void tc035_registerAtCapacity_dropsUsedBeforeOldestWhenNothingExpired() {
        String oldest = registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        String used = registry.register(ChoiceRegistry.WAIT_APPROVE, ARGS, ChoiceRegistry.WAIT_TTL_MS, true);
        for (int i = 2; i < ChoiceRegistry.MAX_ENTRIES; i++) {
            registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);
        }
        registry.claim(used);

        registry.register(ChoiceRegistry.WAIT_DIFF, ARGS, ChoiceRegistry.WAIT_TTL_MS, false);

        assertEquals(Status.VALID, registry.peek(oldest).status());
        assertEquals(Status.UNKNOWN, registry.peek(used).status());
    }

    @Test
    void tc035_claimingOneOfAGroup_marksTheWholeGroupUsed() {
        String group = registry.newGroup();
        String yes = registry.register(ChoiceRegistry.REMOVE_CONFIRM, ARGS, ChoiceRegistry.MENU_TTL_MS, true, group);
        String no = registry.register(ChoiceRegistry.REMOVE_CANCEL, ARGS, ChoiceRegistry.MENU_TTL_MS, true, group);
        String other = registry.register(ChoiceRegistry.REMOVE_CANCEL, ARGS, ChoiceRegistry.MENU_TTL_MS, true, registry.newGroup());

        assertEquals(Status.VALID, registry.claim(no).status());

        assertEquals(Status.USED, registry.claim(yes).status());
        assertEquals(Status.VALID, registry.claim(other).status());
    }

    @Test
    void tc035_twoThreadsClaimingPairedButtons_onlyOneIsValid() throws Exception {
        String group = registry.newGroup();
        String yes = registry.register(ChoiceRegistry.REMOVE_CONFIRM, ARGS, ChoiceRegistry.MENU_TTL_MS, true, group);
        String no = registry.register(ChoiceRegistry.REMOVE_CANCEL, ARGS, ChoiceRegistry.MENU_TTL_MS, true, group);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<Status> a = pool.submit(() -> { go.await(); return registry.claim(yes).status(); });
            Future<Status> b = pool.submit(() -> { go.await(); return registry.claim(no).status(); });
            go.countDown();
            assertEquals(Set.of(Status.VALID, Status.USED), Set.of(a.get(), b.get()));
        } finally {
            pool.shutdownNow();
        }
    }
}

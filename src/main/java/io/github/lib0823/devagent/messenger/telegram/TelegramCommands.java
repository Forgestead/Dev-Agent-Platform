package io.github.lib0823.devagent.messenger.telegram;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Telegram {@code /} 명령 메뉴(06 §4.2, T-035): 명령 표 하나에서 ① {@code setMyCommands} 등록 목록 ② {@code /명령 → 한글 명령}
 * 변환 ③ {@code /help} 답이 모두 나온다. 순수 함수만 둔다(HTTP·로그 없음). 변환 결과는 코어 라우터가 이미 아는 한글 문장이다.
 */
final class TelegramCommands {

    /** 명령 한 줄: 이름(소문자), 메뉴 설명(한글 1~256자), 인자 표기(도움말용, 없으면 ""), 변환 방식. */
    record Command(String name, String description, String usage, Kind kind, String korean) {
    }

    /** SIMPLE: 인자 없이 고정 문장 / ARGS: 고정 접두 + 인자 / REPLY: 확인 대기 답(앞에 repo#n 가능) / STOP: 이슈 중단 [ref] / FEEDBACK / HELP. */
    enum Kind { SIMPLE, ARGS, REPLY, STOP, FEEDBACK, HELP }

    /** 변환 결과: 라우터로 넘길 글(forward) 또는 어댑터가 자기 대화로 답할 글(reply) 중 하나. */
    record Result(String forward, String reply) {
        static Result forward(String text) {
            return new Result(text, null);
        }

        static Result reply(String text) {
            return new Result(null, text);
        }
    }

    /** 메뉴에 등록하는 명령 표(06 §4.2). */
    static final List<Command> TABLE = List.of(
            new Command("scan", "라벨 이슈 즉시 스캔", "", Kind.SIMPLE, "이슈 스캔"),
            new Command("status", "이슈 진행 현황", "", Kind.SIMPLE, "이슈 상태"),
            new Command("list", "최근 이슈 세션 10건", "", Kind.SIMPLE, "이슈 목록"),
            new Command("issue", "이슈 하나 시작 (owner/repo#n 또는 URL)", " <owner/repo#n · URL>", Kind.ARGS, "이슈"),
            new Command("ask", "리서치 질문 접수 (프로젝트: 질문)", " <프로젝트>: <질문>", Kind.ARGS, "질문"),
            new Command("work", "작업 공간 요청·상태·허용/거부·중단", " [작업 공간: 요청 | 상태 | 허용 | 거부 <이유> | 중단]", Kind.ARGS, "작업"),
            new Command("work_new", "작업 공간에 새 대화로 요청", " <작업 공간>: <요청>", Kind.ARGS, "새작업"),
            new Command("go", "확인 대기 진행(승인)", " [repo#n]", Kind.REPLY, "진행"),
            new Command("diff", "확인 대기 변경 내용 보기", " [repo#n]", Kind.REPLY, "diff"),
            new Command("verify", "리뷰 대기에서 검증만 다시", " [repo#n]", Kind.REPLY, "검증"),
            new Command("feedback", "확인 대기 피드백 보내기", " [repo#n] <글>", Kind.FEEDBACK, "피드백:"),
            new Command("stop", "이슈 세션 중단", " [repo#n]", Kind.STOP, "이슈 중단"),
            new Command("projects", "대상 프로젝트 보기", "", Kind.SIMPLE, "이슈 프로젝트"),
            new Command("project_add", "대상 프로젝트 추가", " <owner/repo>", Kind.ARGS, "이슈 프로젝트 추가"),
            new Command("project_remove", "대상 프로젝트 삭제", " <owner/repo>", Kind.ARGS, "이슈 프로젝트 삭제"),
            new Command("help", "명령 목록", "", Kind.HELP, null));

    static final String UNKNOWN_REPLY = "알 수 없는 명령입니다. /help 로 명령 목록을 확인하세요.";
    static final String FEEDBACK_USAGE = "사용법: /feedback [repo#n] <글> — 확인 대기 중인 이슈에 피드백을 보냅니다.";

    private static final Pattern SLASH = Pattern.compile("^/([A-Za-z0-9_]{1,32})(@\\S+)?(?:\\s+(.*))?$", Pattern.DOTALL);
    private static final Pattern REF = Pattern.compile("^[A-Za-z0-9_.\\-/]*#\\d+$");

    private TelegramCommands() {
    }

    /** {@code setMyCommands} 의 commands 인자(이름·설명 쌍 목록). */
    static List<Map<String, String>> menu() {
        List<Map<String, String>> out = new ArrayList<>();
        for (Command c : TABLE) {
            out.add(Map.of("command", c.name(), "description", c.description()));
        }
        return out;
    }

    /** {@code /help}·{@code /start} 답: 표의 명령과 설명 목록. */
    static String helpText() {
        StringBuilder sb = new StringBuilder("사용 가능한 / 명령:\n");
        for (Command c : TABLE) {
            sb.append('/').append(c.name()).append(c.usage()).append(" — ").append(c.description()).append('\n');
        }
        return sb.append("한글 명령(이슈 스캔, 질문 …, 진행 등)도 그대로 쓸 수 있습니다.").toString();
    }

    /**
     * 본문이 {@code /} 로 시작하면 변환한다(아니면 null — 호출한 쪽이 원문 그대로 넘긴다).
     *
     * @param botUsername getMe 의 username({@code @} 없이, 모르면 null) — {@code /명령@이름} 확인용
     */
    static Result translate(String body, String botUsername) {
        if (body == null || !body.startsWith("/")) {
            return null;
        }
        Matcher m = SLASH.matcher(body);
        if (!m.matches()) {
            return Result.reply(UNKNOWN_REPLY);
        }
        String suffix = m.group(2);
        if (suffix != null && (botUsername == null || !suffix.substring(1).equalsIgnoreCase(botUsername))) {
            return Result.reply(UNKNOWN_REPLY);
        }
        String name = m.group(1).toLowerCase(Locale.ROOT);
        String arg = m.group(3) == null ? "" : m.group(3).strip();
        if (name.equals("start")) {
            return Result.reply(helpText());
        }
        for (Command c : TABLE) {
            if (c.name().equals(name)) {
                return convert(c, arg);
            }
        }
        return Result.reply(UNKNOWN_REPLY);
    }

    private static Result convert(Command c, String arg) {
        return switch (c.kind()) {
            case HELP -> Result.reply(helpText());
            case SIMPLE -> Result.forward(c.korean());
            case ARGS -> Result.forward(join(c.korean(), arg));
            case REPLY, STOP -> withRef(c, arg);
            case FEEDBACK -> feedback(c, arg);
        };
    }

    /** 확인 대기 답·중단: 인자가 없거나 첫 토큰만 repo#n 이어야 한다(그 밖의 글은 사용법 답 — 엉뚱한 세션을 건드리지 않게). */
    private static Result withRef(Command c, String arg) {
        boolean stop = c.kind() == Kind.STOP;
        if (arg.isEmpty()) {
            return Result.forward(c.korean());
        }
        if (!REF.matcher(arg).matches()) {
            return Result.reply("사용법: /" + c.name() + c.usage());
        }
        return Result.forward(stop ? c.korean() + " " + arg : arg + " " + c.korean());
    }

    private static Result feedback(Command c, String arg) {
        if (arg.isEmpty()) {
            return Result.reply(FEEDBACK_USAGE);
        }
        String[] parts = arg.split("\\s+", 2);
        if (REF.matcher(parts[0]).matches()) {
            String rest = parts.length > 1 ? parts[1].strip() : "";
            return rest.isEmpty() ? Result.reply(FEEDBACK_USAGE) : Result.forward(parts[0] + " " + c.korean() + " " + rest);
        }
        return Result.forward(c.korean() + " " + arg);
    }

    private static String join(String prefix, String arg) {
        return arg.isEmpty() ? prefix : prefix + " " + arg;
    }
}

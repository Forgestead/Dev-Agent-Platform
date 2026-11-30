package io.github.lib0823.devagent.command;

import io.github.lib0823.devagent.admin.SettingService;
import io.github.lib0823.devagent.messenger.Choice;
import io.github.lib0823.devagent.messenger.ChoiceRegistry;
import io.github.lib0823.devagent.messenger.MessengerService;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 인자 없는 명령(질문·이슈·이슈 프로젝트 삭제)에 붙이는 대상 프로젝트 고르기 메뉴(06 §4.2 ①~③의 첫 단계).
 * 메신저가 버튼을 못 그리거나 대상 프로젝트가 없으면 아무것도 보내지 않고 false — 호출측이 지금과 같은 글만 보낸다.
 */
@Component
public class MessengerMenus {

    static final int MAX_PROJECTS = 20;
    static final int PER_ROW = 2;

    private final MessengerService messenger;
    private final ChoiceRegistry registry;
    private final SettingService settings;

    public MessengerMenus(MessengerService messenger, ChoiceRegistry registry, SettingService settings) {
        this.messenger = messenger;
        this.registry = registry;
        this.settings = settings;
    }

    /**
     * 글 + 대상 프로젝트 버튼(최대 20개, 한 줄에 2개)을 보낸다.
     *
     * @param kind 프로젝트를 눌렀을 때의 동작 종류({@link ChoiceRegistry#ASK_PROJECT} 등)
     * @return 버튼과 함께 보냈으면 true. 보내지 않았으면(미지원·대상 없음) false
     */
    public boolean sendWithProjects(String text, String kind) {
        if (!messenger.supportsChoices()) {
            return false;
        }
        List<String> projects = settings.getIssueProjects();
        if (projects == null || projects.isEmpty()) {
            return false;
        }
        List<List<Choice>> rows = new ArrayList<>();
        List<Choice> row = new ArrayList<>();
        for (String project : projects.subList(0, Math.min(MAX_PROJECTS, projects.size()))) {
            String id = registry.register(kind, Map.of(ChoiceRegistry.ARG_PROJECT, project), ChoiceRegistry.MENU_TTL_MS, true);
            row.add(new Choice(id, project));
            if (row.size() == PER_ROW) {
                rows.add(row);
                row = new ArrayList<>();
            }
        }
        if (!row.isEmpty()) {
            rows.add(row);
        }
        messenger.sendToSelf(text, rows);
        return true;
    }
}

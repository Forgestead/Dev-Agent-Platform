import type { Context, Hono } from 'hono';
import { basename } from 'node:path';

import { InputError } from '../platform/input-error.ts';
import { imageType } from '../workspace/files.ts';
import type { WorkspaceService } from '../workspace/service.ts';
import { fromPage } from './access-control.ts';
import { Params, pathId } from './params.ts';

/** 파일을 덮어쓰거나 실행을 허용하는 호출을 화면 밖(Origin 없음)에서 받았을 때의 답. */
const FOREIGN = '이 화면에서만 요청할 수 있습니다.';

/** 받을 수 없는 입력({@link InputError})은 `{ok:false, result}`. 나머지 오류는 그대로 던진다(500). */
async function action(c: Context, call: () => Promise<Record<string, unknown>> | Record<string, unknown>): Promise<Response> {
  try {
    return c.json({ ok: true, ...(await call()) });
  } catch (e) {
    if (e instanceof InputError) {
      return c.json({ ok: false, result: e.message });
    }
    throw e;
  }
}

/** 보기(폴더·파일·변경분): 받을 수 없는 입력은 400 `{error}`. */
async function view(c: Context, call: () => Promise<unknown> | unknown): Promise<Response> {
  try {
    return c.json(await call());
  } catch (e) {
    if (e instanceof InputError) {
      return c.json({ error: e.message }, 400);
    }
    throw e;
  }
}

/**
 * 작업 공간(「작업 공간」 탭) API. 경로·요청·응답은 Java `WorkspaceController` 와 같다 — 지금 화면(`workspace.html`)이 그대로 부른다.
 * 요청은 사용자의 폴더에서 파일을 고치고 명령을 돌리는 Claude 세션으로 이어진다. 다른 사이트로부터의 보호(Host·Origin)는 라우터 앞의
 * 접근 보호가 맡고, 파일을 덮어쓰는 되돌리기와 「확인 후 실행」의 허용/거부는 Origin 없는 호출(세션이 돌리는 로컬 도구)도 받지 않는다(`fromPage`).
 *
 * Java 의 MCP 확인 서버(`/mcp/approval/{token}`)는 없다 — 엔진이 도구마다 서비스의 확인 콜백을 부른다.
 * 고정 경로(`recent`·`browse`·`threads/…`·`turns/…`·`approvals/…`)는 `:id` 경로와 모양이 달라 순서와 무관하다.
 */
export function workspaceRoutes(service: WorkspaceService): (app: Hono) => void {
  return (app) => {
    /** 작업 공간 목록·실행 중 여부·모델 선택지(가볍다). */
    app.get('/api/workspaces', (c) => c.json(service.overview()));

    /** 모든 작업 공간의 최근 대화(홈 화면 요약). */
    app.get('/api/workspaces/recent', async (c) => c.json(service.recent((await Params.of(c.req.raw)).int('limit', 6))));

    /** 등록할 폴더 고르기: 이 PC 의 폴더 한 단계(하위 폴더 이름만). */
    app.get('/api/workspaces/browse', async (c) => {
      const dir = (await Params.of(c.req.raw)).text('dir') ?? '';
      return view(c, () => service.browse(dir));
    });

    /** 등록(id 없음) 또는 수정. */
    app.post('/api/workspaces', async (c) => {
      const params = await Params.of(c.req.raw);
      const id = params.optionalInt('id');
      const input = {
        name: params.text('name'),
        path: params.required('path'),
        mode: params.text('mode'),
        mcp: params.text('mcp'),
        skills: params.text('skills'),
      };
      return action(c, async () => {
        const w = await service.save(id, input);
        return { id: w.id, result: `「${w.name}」 작업 공간을 저장했습니다.` };
      });
    });

    /** 대화 상세. afterId 는 활동 로그 증분 조회용. 없으면 404. */
    app.get('/api/workspaces/threads/:threadId', async (c) => {
      const t = service.thread(pathId(c.req.param('threadId'), 'threadId'), (await Params.of(c.req.raw)).int('afterId', 0));
      return t === null ? c.body(null, 404) : c.json(t);
    });

    /** 「확인 후 실행」: 대기 중인 도구 실행을 허용/거부한다. remember = 같은 도구는 이번 요청이 끝날 때까지 다시 묻지 않음. */
    app.post('/api/workspaces/approvals/:id', async (c) => {
      const id = pathId(c.req.param('id'));
      const params = await Params.of(c.req.raw);
      params.required('allow');
      const allow = params.bool('allow', false);
      const remember = params.bool('remember', false);
      // 화면에서 온 요청만: Origin 없는 호출(세션이 돌리는 명령)로 자기 확인을 스스로 허용하지 못하게 한다
      if (!fromPage(c.req.raw)) {
        return c.json({ ok: false, result: FOREIGN });
      }
      const ok = service.decide(id, allow, remember, params.text('message'));
      return c.json({ ok, result: ok ? (allow ? '허용했습니다.' : '거부했습니다.') : '이미 처리되었거나 끝난 확인입니다.' });
    });

    /** 그 차례에서 이 파일이 바뀐 내용(요청 전 → 요청 후, 되돌리기 지점에서). */
    app.get('/api/workspaces/turns/:id/diff', async (c) => {
      const id = pathId(c.req.param('id'));
      const path = (await Params.of(c.req.raw)).required('path');
      return view(c, () => service.turnDiff(id, path));
    });

    /** 그 차례가 바꾼 파일을 요청 전 상태로 되돌린다(이후에 또 바뀐 파일은 건너뛴다). */
    app.post('/api/workspaces/turns/:id/revert', async (c) => {
      const id = pathId(c.req.param('id'));
      // 파일을 덮어쓰는 일이라 화면에서 온 요청만 받는다(세션이 로컬 API 로 스스로 부르지 못하게)
      if (!fromPage(c.req.raw)) {
        return c.json({ ok: false, result: FOREIGN });
      }
      return action(c, async () => ({ result: await service.revert(id) }));
    });

    app.post('/api/workspaces/turns/:id/abort', (c) => c.json({ ok: true, result: service.abort(pathId(c.req.param('id'))) }));

    app.get('/api/workspaces/:id/threads', async (c) => {
      const id = pathId(c.req.param('id'));
      return c.json(service.threads(id, (await Params.of(c.req.raw)).int('limit', 100)));
    });

    // ── 폴더 보기(읽기 전용, 작업 공간 루트 안만)

    /** 폴더 한 단계 목록. dir 은 루트 기준 상대 경로(비우면 루트). */
    app.get('/api/workspaces/:id/tree', async (c) => {
      const id = pathId(c.req.param('id'));
      const dir = (await Params.of(c.req.raw)).text('dir') ?? '';
      return view(c, () => service.tree(id, dir));
    });

    /** 파일 내용(글·그림 여부·크기). ifMtime 이 지금 수정 시각과 같으면 내용 없이 unchanged. */
    app.get('/api/workspaces/:id/file', async (c) => {
      const id = pathId(c.req.param('id'));
      const params = await Params.of(c.req.raw);
      const path = params.required('path');
      const ifMtime = params.int('ifMtime', 0);
      return view(c, () => service.file(id, path, ifMtime));
    });

    /** 마지막 커밋 대비 변경분(git 저장소일 때). */
    app.get('/api/workspaces/:id/diff', async (c) => {
      const id = pathId(c.req.param('id'));
      const path = (await Params.of(c.req.raw)).required('path');
      return view(c, () => service.diff(id, path));
    });

    /** 폴더 전체의 파일 경로(「파일 찾기」가 한 번 받아 이름으로 거른다). */
    app.get('/api/workspaces/:id/names', (c) => {
      const id = pathId(c.req.param('id'));
      return view(c, () => service.names(id));
    });

    /** 그림 파일 바이트(png·jpg·gif·webp 만 — 문서 미리보기의 그림용). svg 는 스크립트를 담을 수 있어 내보내지 않는다. */
    app.get('/api/workspaces/:id/raw', async (c) => {
      const id = pathId(c.req.param('id'));
      const path = (await Params.of(c.req.raw)).required('path');
      let file: string;
      try {
        file = service.image(id, path);
      } catch (e) {
        if (e instanceof InputError) {
          return c.body(null, 404);
        }
        throw e;
      }
      return new Response(Bun.file(file), {
        headers: {
          'Content-Type': imageType(basename(file)) ?? 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-cache',
        },
      });
    });

    /** 등록 해제(대화 기록만 지운다 — 폴더는 그대로). */
    app.post('/api/workspaces/:id/delete', async (c) => {
      const id = pathId(c.req.param('id'));
      return action(c, async () => ({ result: await service.delete(id) }));
    });

    /** 요청 접수. threadId 가 있으면 그 대화에 이어 붙인다. */
    app.post('/api/workspaces/:id/ask', async (c) => {
      const id = pathId(c.req.param('id'));
      const params = await Params.of(c.req.raw);
      const question = params.required('question');
      const threadId = params.optionalInt('threadId');
      const model = params.text('model');
      return action(c, () => {
        const t = service.submit(id, question, threadId, model);
        return { id: t.id, threadId: t.threadId };
      });
    });
  };
}

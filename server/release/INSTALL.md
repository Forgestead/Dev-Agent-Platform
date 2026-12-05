# Dev Agent 설치 (실행 파일)

Dev Agent 는 이 PC 에서 도는 에이전트 운용 플랫폼입니다. 실행 파일 하나를 받아 실행하면 브라우저 화면(`http://127.0.0.1:8777/`)이 뜹니다. 앱 자체는 JDK·Node.js·DB 서버가 필요 없습니다(이슈 에이전트가 빌드하는 대상 저장소의 도구는 아래 「준비」).

## 1. 받기

릴리스 페이지에서 내 PC 에 맞는 파일 하나를 받습니다.

| PC | 파일 |
|---|---|
| Windows (x64) | `dev-agent-windows-x64.exe` |
| macOS (Apple Silicon — M1 이후) | `dev-agent-macos-arm64` |
| macOS (Intel) | `dev-agent-macos-x64` |
| Linux (x64) | `dev-agent-linux-x64` |
| Linux (ARM64) | `dev-agent-linux-arm64` |

macOS·Linux 는 터미널로 받아도 됩니다. 파일 이름은 판마다 같습니다. 터미널로 받으면 macOS 의 격리 표시가 붙지 않아, 아래 3절의 「확인되지 않은 개발자」 창이 뜨지 않습니다.

```sh
curl -fLO https://github.com/Forgestead/Dev-Agent-Platform/releases/latest/download/dev-agent-macos-arm64   # 내 PC 에 맞는 이름으로
```

받은 파일이 온전한지는 `SHA256SUMS.txt` 로 확인할 수 있습니다.

```sh
# macOS·Linux (받은 파일과 SHA256SUMS.txt 가 같은 폴더에 있을 때)
shasum -a 256 -c SHA256SUMS.txt --ignore-missing
```

```powershell
# Windows PowerShell — 출력한 값이 SHA256SUMS.txt 의 그 파일 줄과 같아야 합니다
(Get-FileHash .\dev-agent-windows-x64.exe -Algorithm SHA256).Hash.ToLower()
```

## 2. 준비

- **Claude Code**: 에이전트가 Claude Code 를 씁니다. 설치한 뒤 터미널에서 `claude` 를 한 번 실행해 **구독 계정으로 로그인**해 둡니다. API 키로 쓰려면 앱을 띄우는 환경에 `ANTHROPIC_API_KEY` 를 둡니다(README 「Claude 계정과 약관」).
- **Git**: 이슈 에이전트·작업 공간이 씁니다. `git --version` 이 답하면 됩니다.
- Windows 는 **Git Bash** 도 필요합니다(Git for Windows 에 들어 있습니다). Claude Code 가 명령을 실행할 때 씁니다.
- Node.js 는 없어도 됩니다. 있으면 화면 스크립트 문법 검사(`node --check`)와 npx 로 띄우는 MCP 서버를 쓸 수 있습니다.
- **대상 저장소의 빌드 도구**: 이슈 에이전트가 고친 뒤 대상 저장소를 이 PC 에서 직접 빌드해 확인합니다. 그 저장소가 쓰는 도구(JDK·Maven·Gradle·Node 등)를 설치해 둡니다. Maven 저장소는 오프라인(`mvn -o`)으로 빌드하므로, 앱을 돌릴 계정으로 한 번 빌드해 의존성 캐시를 채워 둡니다.

## 3. 실행

실행 파일을 둘 폴더를 하나 정합니다. 그 폴더가 **홈**입니다. 설정(`.env`)·데이터(`dev-agent.db`)·로그(`logs/dev-agent.log`)가 그 폴더에 생깁니다.

macOS·Linux:

```sh
mkdir -p ~/dev-agent && cd ~/dev-agent
mv ~/Downloads/dev-agent-macos-arm64 ./dev-agent   # 받은 파일 이름에 맞게
chmod +x ./dev-agent
./dev-agent
```

Windows(PowerShell):

```powershell
mkdir $HOME\dev-agent; cd $HOME\dev-agent
Move-Item $HOME\Downloads\dev-agent-windows-x64.exe .\dev-agent.exe
.\dev-agent.exe
```

브라우저에서 `http://127.0.0.1:8777/` 을 엽니다. 끌 때는 실행한 창에서 Ctrl+C 를 누르거나 화면의 「종료」를 누릅니다.

창에 나오는 로그는 홈의 `logs/dev-agent.log` 에도 남습니다. 예상하지 못한 오류로 멈췄을 때의 오류 내용도 이 파일에 남습니다. 창을 닫은 뒤에 문제를 볼 때 이 파일을 엽니다. 10MB 를 넘으면 `dev-agent.log.1`~`.5` 로 밀어 두고 더 오래된 것은 지웁니다.

- **macOS 에서 「확인되지 않은 개발자」라며 열리지 않으면**: 서명(공증)하지 않은 파일을 브라우저로 받아서 그렇습니다. 받은 파일의 격리 표시를 지운 뒤 다시 실행합니다.
  ```sh
  xattr -d com.apple.quarantine ./dev-agent
  ```
- **Windows 에서 「PC 보호」 창이 뜨면**: 「추가 정보」 → 「실행」을 누릅니다.
- 포트 8777 을 이미 쓰고 있으면 `.env` 의 `ADMIN_PORT` 를 바꿉니다.

## 4. 설정

처음 실행하면 홈에 `.env` 틀이 생깁니다. 틀에는 자주 쓰는 키와 설명이 있습니다. 필요한 값을 채운 뒤 다시 실행합니다.

- 이슈 에이전트: `ISSUE_ENABLED=true` 와 `GITHUB_TOKEN`
- 메신저(선택): `PLATFORM_MESSENGER=telegram` 과 `TELEGRAM_BOT_TOKEN`·`TELEGRAM_CHAT_ID`
- 에이전트 작업 디렉터리(`ISSUE_WORK_DIR`): 대상 저장소를 받아 두는 곳입니다. 기본은 홈 안의 `work/` 이고, 바꿀 때만 넣습니다. 상대 경로는 홈 기준입니다.

`.env` 에는 토큰이 들어가니 남과 나누지 않습니다. 설정이 맞는지는 화면 「설정」 탭(시스템 구획)의 **설치 점검**에서 봅니다. 실행 파일만으로 확인하려면 다음 명령을 씁니다. 임시 폴더에서 한 번 띄워 상태 API 와 첫 화면이 답하는지 본 뒤 끝냅니다.

```sh
./dev-agent --check
```

## 5. 옛 판(Java)에서 옮기기

예전 판(`dev-agent.jar`)을 쓰던 데이터는 명령 하나로 옮깁니다. 이슈 세션·질의·작업 공간·스킬·루틴·알림 등이 대상입니다. 옛 앱을 끈 뒤에 합니다.

```sh
# 옛 판을 실행하던 폴더에서 바로 바꿀 때
./dev-agent --import .
# 다른 폴더의 옛 설치를 옮길 때(그다음 옛 .env 를 이 폴더에 복사합니다)
./dev-agent --import /path/to/old-home
# 2.x 서버 배포(Docker PostgreSQL)처럼 옛 홈에 DB 주소가 없을 때
PGPASSWORD=… ./dev-agent --import postgres://<사용자>@<DB 주소>:5432/<DB>
```

- **`.env` 는 옮기지 않습니다.** 키 이름이 같으니 옛 홈의 `.env` 를 새 홈에 복사합니다(같은 폴더에서 바꾸면 그대로 씁니다). `DB_*` 줄은 더 쓰지 않습니다.
- **루틴 시각은 이 PC 의 시간대로 읽습니다**(옛 판은 늘 한국 시간). 시간대가 한국이 아닌 서버면 유닛에 `Environment=TZ=Asia/Seoul` 을 더하거나 루틴 시각을 다시 맞춥니다.
- 옛 서버 배포의 systemd 유닛은 새 유닛으로 바꿉니다(아래 6). 옛 유닛의 DB 주소 조회 스크립트(`/usr/local/libexec/dev-agent/resolve-db.sh`)와 `After=docker.service` 는 더 필요 없습니다.
- `ISSUE_WORK_DIR` 를 옛 판과 같은 곳으로 두면 첨부·되돌리기 지점·세션을 이어서 씁니다.
- 새 판을 이미 한 번 띄웠다면 `--replace` 를 붙입니다. 지금 데이터의 사본(`dev-agent.db.before-import-<시각>`)을 떠 둔 뒤 바꿉니다.

## 6. 서비스로 띄우기 (Linux, systemd)

PC 를 켤 때 자동으로 뜨게 하고, 화면의 「재시작」 버튼도 쓰려면 systemd 서비스로 둡니다. 릴리스의 `dev-agent.service` 를 받아 `<...>` 자리를 채웁니다. 자리마다 설명이 파일 안에 있습니다.

```sh
sudo cp dev-agent.service /etc/systemd/system/dev-agent.service
sudo systemctl daemon-reload
sudo systemctl enable --now dev-agent
journalctl -u dev-agent -f        # 로그(홈의 logs/dev-agent.log 에도 남습니다)
```

- `User=` 계정으로 `claude` 에 로그인해 두어야 합니다. 로그인 정보는 그 계정의 `~/.claude` 에 있습니다.
- `<TOOLS_PATH>` 에는 `claude`·`git` 과 함께 **대상 저장소를 빌드할 도구가 있는 폴더**(JDK 의 `bin`·Maven·Gradle·Node)도 넣습니다. 서비스는 로그인 셸의 PATH 를 물려받지 않습니다. JDK 가 여럿이면 `Environment=JAVA_HOME=…` 도 줍니다.
- 화면의 「재시작」은 종료 코드 10 으로 끝나고, systemd 가 다시 띄웁니다. 「종료」는 다시 띄우지 않습니다.
- 감시자 없이 직접 실행했을 때는 「재시작」을 거부합니다. 끄고 다시 실행하면 됩니다.

macOS·Windows 는 아직 서비스 등록 파일을 주지 않습니다. 직접 실행합니다.

## 7. 다른 기기에서 접속하기 (선택)

앱은 이 PC(`127.0.0.1`)에서만 받습니다. **로그인이 없으므로 공개 인터넷에 열지 않습니다.** 휴대폰·다른 PC 에서 쓰려면 Tailscale 같은 사설망으로 엽니다.

```sh
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8777
tailscale serve status        # 8443 → 127.0.0.1:8777 이 보여야 합니다
```

- 접속 주소는 `https://<MagicDNS 이름>:8443` 입니다. 이 주소를 `.env` 의 `ACCESS_ALLOWED_ORIGINS` 에 적고 다시 실행합니다. 적지 않으면 그 주소로 온 요청은 화면까지 모두 거부됩니다(다른 사이트가 이 PC 의 앱을 부르는 것을 막는 보호).
- tailnet 의 HTTPS 인증서가 꺼져 있으면 Tailscale 관리 콘솔 → DNS → 「HTTPS Certificates」를 켭니다.
- 공개 인터넷에 여는 `tailscale funnel` 은 쓰지 않습니다.

## 8. 새 버전으로 바꾸기

1. 앱을 끕니다. 서비스면 `sudo systemctl stop dev-agent` 입니다.
2. 실행 파일을 새 것으로 바꿉니다. 이름은 그대로 둡니다. 받은 파일은 처음 설치 때처럼 실행 권한을 주고, macOS 면 격리 표시도 지웁니다.
   ```sh
   mv ~/Downloads/dev-agent-linux-x64 ./dev-agent   # 받은 파일 이름에 맞게
   chmod +x ./dev-agent
   xattr -d com.apple.quarantine ./dev-agent        # macOS 만
   ```
3. 다시 실행합니다. 서비스면 `sudo systemctl start dev-agent` 입니다.

DB 는 새 버전이 처음 뜰 때 알아서 올립니다. 올리기 전 사본은 `dev-agent.db.before-upgrade` 에 남습니다.

## 라이선스

Dev Agent 는 Apache License 2.0 입니다(`LICENSE.txt`, `NOTICE.txt`). 함께 배포하는 서드파티 소프트웨어와 그 라이선스는 `THIRD_PARTY_NOTICES.md` 에 있습니다.

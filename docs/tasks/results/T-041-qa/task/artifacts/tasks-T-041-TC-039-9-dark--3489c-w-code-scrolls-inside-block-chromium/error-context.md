# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tasks\T-041.spec.ts >> TC-039 (9) dark 1440px no page overflow, code scrolls inside block
- Location: tasks\T-041.spec.ts:257:5

# Error details

```
Error: page scrollWidth

expect(received).toBeLessThanOrEqual(expected)

Expected: <= 1440
Received:    1442
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - link "Dev Agent 에이전트 대시보드" [ref=e4] [cursor=pointer]:
      - /url: /home.html
      - generic [ref=e9]:
        - generic [ref=e10]: Dev Agent
        - generic [ref=e11]: 에이전트 대시보드
    - navigation [ref=e12]:
      - link "홈" [ref=e13] [cursor=pointer]:
        - /url: /home.html
        - generic [ref=e17]: Alt+1
      - link "에이전트" [ref=e18] [cursor=pointer]:
        - /url: /agent.html
        - generic [ref=e23]: Alt+2
      - link "리서치" [ref=e24] [cursor=pointer]:
        - /url: /research.html
        - generic [ref=e29]: Alt+3
      - link "메신저" [ref=e30] [cursor=pointer]:
        - /url: /messenger.html
        - generic [ref=e34]: Alt+4
      - link "플랫폼" [ref=e35] [cursor=pointer]:
        - /url: /platform.html
        - generic [ref=e42]: Alt+5
    - generic [ref=e43]:
      - generic "에이전트 대시보드로 이동" [ref=e44]: 설계 확인 대기 · qa-group/qa-sample#9001 외 1건
      - generic [ref=e47]: 실시간 연결됨
    - generic [ref=e50]:
      - link "v2.7.4" [ref=e51] [cursor=pointer]:
        - /url: /platform.html
      - link "~100% 추정" [ref=e52] [cursor=pointer]:
        - /url: /home.html
      - button "알림 (Alt+N)" [ref=e57] [cursor=pointer]
      - button "테마 전환 (Alt+T)" [ref=e61] [cursor=pointer]
  - generic [ref=e65]:
    - complementary [ref=e66]:
      - generic [ref=e67]:
        - button "새 이슈" [ref=e68] [cursor=pointer]
        - button "이슈 목록" [ref=e70] [cursor=pointer]
        - button "가져오기" [ref=e74] [cursor=pointer]
      - generic [ref=e78]:
        - generic [ref=e79]: 세션80
        - combobox "프로젝트로 거르기" [ref=e80] [cursor=pointer]:
          - option "전체 프로젝트 (80)" [selected]
          - option "qa-sample (4)"
          - option "qa-bulk (74)"
          - option "qa-boundary (2)"
      - generic [ref=e81]:
        - generic [ref=e82] [cursor=pointer]:
          - generic [ref=e83]:
            - generic [ref=e84]: "qa-bulk #500"
            - generic [ref=e85]: 완료
          - generic "대량 세션 500" [ref=e86]
          - generic [ref=e87]: 방금
        - generic [ref=e89] [cursor=pointer]:
          - generic [ref=e90]:
            - generic [ref=e91]: "qa-bulk #501"
            - generic [ref=e92]: 완료
          - generic "대량 세션 501" [ref=e93]
          - generic [ref=e94]:
            - generic [ref=e95]: 1분 전
            - generic [ref=e96]: ·PR
        - generic [ref=e97] [cursor=pointer]:
          - generic [ref=e98]:
            - generic [ref=e99]: "qa-bulk #1"
            - generic [ref=e100]: 완료
          - generic "대량 세션 1" [ref=e101]
          - generic [ref=e102]: 1분 전
        - generic [ref=e104] [cursor=pointer]:
          - generic [ref=e105]:
            - generic [ref=e106]: "qa-sample #9001"
            - generic [ref=e107]: 설계 확인 대기
          - generic "설계 확인 대기 이슈" [ref=e108]
          - generic [ref=e109]: 1분 전
        - generic [ref=e111] [cursor=pointer]:
          - generic [ref=e112]:
            - generic [ref=e113]: "qa-sample #9002"
            - generic [ref=e114]: 리뷰 확인 대기
          - generic "변경 확인 대기 이슈 PR 있음" [ref=e115]
          - generic [ref=e116]:
            - generic [ref=e117]: 2분 전
            - generic [ref=e118]: ·피드백 1
            - generic [ref=e119]: ·PR
        - generic [ref=e120] [cursor=pointer]:
          - generic [ref=e121]:
            - generic [ref=e122]: "qa-bulk #2"
            - generic [ref=e123]: 완료
          - generic "대량 세션 2" [ref=e124]
          - generic [ref=e125]: 2분 전
        - generic [ref=e127] [cursor=pointer]:
          - generic [ref=e128]:
            - generic [ref=e129]: "qa-bulk #502"
            - generic [ref=e130]: 완료
          - generic "대량 세션 502" [ref=e131]
          - generic [ref=e132]:
            - generic [ref=e133]: 2분 전
            - generic [ref=e134]: ·PR
        - generic [ref=e135] [cursor=pointer]:
          - generic [ref=e136]:
            - generic [ref=e137]: "qa-bulk #503"
            - generic [ref=e138]: 완료
          - generic "대량 세션 503" [ref=e139]
          - generic [ref=e140]: 3분 전
        - generic [ref=e142] [cursor=pointer]:
          - generic [ref=e143]:
            - generic [ref=e144]: "qa-sample #9003"
            - generic [ref=e145]: 완료
          - generic "완료된 이슈 이벤트 많음" [ref=e146]
          - generic [ref=e147]:
            - generic [ref=e148]: 3분 전
            - generic [ref=e149]: ·PR
        - generic [ref=e150] [cursor=pointer]:
          - generic [ref=e151]:
            - generic [ref=e152]: "qa-bulk #3"
            - generic [ref=e153]: 완료
          - generic "대량 세션 3" [ref=e154]
          - generic [ref=e155]:
            - generic [ref=e156]: 3분 전
            - generic [ref=e157]: ·PR
        - generic [ref=e158] [cursor=pointer]:
          - generic [ref=e159]:
            - generic [ref=e160]: "qa-bulk #4"
            - generic [ref=e161]: 완료
          - generic "대량 세션 4" [ref=e162]
          - generic [ref=e163]:
            - generic [ref=e164]: 4분 전
            - generic [ref=e165]: ·PR
        - generic [ref=e166] [cursor=pointer]:
          - generic [ref=e167]:
            - generic [ref=e168]: "qa-bulk #504"
            - generic [ref=e169]: 완료
          - generic "대량 세션 504" [ref=e170]
          - generic [ref=e171]:
            - generic [ref=e172]: 4분 전
            - generic [ref=e173]: ·PR
        - generic [ref=e174] [cursor=pointer]:
          - generic [ref=e175]:
            - generic [ref=e176]: "qa-sample #9004"
            - generic [ref=e177]: 실패
          - generic "실패한 이슈 PR 없음" [ref=e178]
          - generic [ref=e179]: 4분 전
        - generic [ref=e181] [cursor=pointer]:
          - generic [ref=e182]:
            - generic [ref=e183]: "qa-bulk #5"
            - generic [ref=e184]: 완료
          - generic "대량 세션 5" [ref=e185]
          - generic [ref=e186]: 5분 전
        - generic [ref=e188] [cursor=pointer]:
          - generic [ref=e189]:
            - generic [ref=e190]: "qa-boundary #9005"
            - generic [ref=e191]: 완료
          - generic "🚀 긴 제목 가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가 <b>&\"'" [ref=e192]
          - generic [ref=e193]:
            - generic [ref=e194]: 5분 전
            - generic [ref=e195]: ·PR
        - generic [ref=e196] [cursor=pointer]:
          - generic [ref=e197]:
            - generic [ref=e198]: "qa-bulk #505"
            - generic [ref=e199]: 완료
          - generic "대량 세션 505" [ref=e200]
          - generic [ref=e201]:
            - generic [ref=e202]: 5분 전
            - generic [ref=e203]: ·PR
        - generic [ref=e204] [cursor=pointer]:
          - generic [ref=e205]:
            - generic [ref=e206]: "qa-bulk #6"
            - generic [ref=e207]: 완료
          - generic "대량 세션 6" [ref=e208]
          - generic [ref=e209]:
            - generic [ref=e210]: 6분 전
            - generic [ref=e211]: ·PR
        - generic [ref=e212] [cursor=pointer]:
          - generic [ref=e213]:
            - generic [ref=e214]: "qa-bulk #506"
            - generic [ref=e215]: 완료
          - generic "대량 세션 506" [ref=e216]
          - generic [ref=e217]:
            - generic [ref=e218]: 6분 전
            - generic [ref=e219]: ·PR
        - generic [ref=e220] [cursor=pointer]:
          - generic [ref=e221]:
            - generic [ref=e222]: "qa-boundary #9006"
            - generic [ref=e223]: 중단됨
          - generic [ref=e224]: (제목 없음)
          - generic [ref=e225]: 6분 전
        - generic [ref=e227] [cursor=pointer]:
          - generic [ref=e228]:
            - generic [ref=e229]: "qa-bulk #507"
            - generic [ref=e230]: 완료
          - generic "대량 세션 507" [ref=e231]
          - generic [ref=e232]: 7분 전
        - generic [ref=e234] [cursor=pointer]:
          - generic [ref=e235]:
            - generic [ref=e236]: "qa-bulk #7"
            - generic [ref=e237]: 완료
          - generic "대량 세션 7" [ref=e238]
          - generic [ref=e239]: 7분 전
        - generic [ref=e241] [cursor=pointer]:
          - generic [ref=e242]:
            - generic [ref=e243]: "qa-bulk #8"
            - generic [ref=e244]: 완료
          - generic "대량 세션 8" [ref=e245]
          - generic [ref=e246]:
            - generic [ref=e247]: 8분 전
            - generic [ref=e248]: ·PR
        - generic [ref=e249] [cursor=pointer]:
          - generic [ref=e250]:
            - generic [ref=e251]: "qa-bulk #508"
            - generic [ref=e252]: 완료
          - generic "대량 세션 508" [ref=e253]
          - generic [ref=e254]: 8분 전
        - generic [ref=e256] [cursor=pointer]:
          - generic [ref=e257]:
            - generic [ref=e258]: "qa-bulk #509"
            - generic [ref=e259]: 완료
          - generic "대량 세션 509" [ref=e260]
          - generic [ref=e261]:
            - generic [ref=e262]: 9분 전
            - generic [ref=e263]: ·PR
        - generic [ref=e264] [cursor=pointer]:
          - generic [ref=e265]:
            - generic [ref=e266]: "qa-bulk #9"
            - generic [ref=e267]: 완료
          - generic "대량 세션 9" [ref=e268]
          - generic [ref=e269]:
            - generic [ref=e270]: 9분 전
            - generic [ref=e271]: ·PR
        - generic [ref=e272] [cursor=pointer]:
          - generic [ref=e273]:
            - generic [ref=e274]: "qa-bulk #510"
            - generic [ref=e275]: 완료
          - generic "대량 세션 510" [ref=e276]
          - generic [ref=e277]:
            - generic [ref=e278]: 10분 전
            - generic [ref=e279]: ·PR
        - generic [ref=e280] [cursor=pointer]:
          - generic [ref=e281]:
            - generic [ref=e282]: "qa-bulk #10"
            - generic [ref=e283]: 완료
          - generic "대량 세션 10" [ref=e284]
          - generic [ref=e285]:
            - generic [ref=e286]: 10분 전
            - generic [ref=e287]: ·PR
        - generic [ref=e288] [cursor=pointer]:
          - generic [ref=e289]:
            - generic [ref=e290]: "qa-bulk #11"
            - generic [ref=e291]: 완료
          - generic "대량 세션 11" [ref=e292]
          - generic [ref=e293]:
            - generic [ref=e294]: 11분 전
            - generic [ref=e295]: ·PR
        - generic [ref=e296] [cursor=pointer]:
          - generic [ref=e297]:
            - generic [ref=e298]: "qa-bulk #511"
            - generic [ref=e299]: 완료
          - generic "대량 세션 511" [ref=e300]
          - generic [ref=e301]: 11분 전
        - generic [ref=e303] [cursor=pointer]:
          - generic [ref=e304]:
            - generic [ref=e305]: "qa-bulk #12"
            - generic [ref=e306]: 완료
          - generic "대량 세션 12" [ref=e307]
          - generic [ref=e308]: 12분 전
        - generic [ref=e310] [cursor=pointer]:
          - generic [ref=e311]:
            - generic [ref=e312]: "qa-bulk #512"
            - generic [ref=e313]: 완료
          - generic "대량 세션 512" [ref=e314]
          - generic [ref=e315]:
            - generic [ref=e316]: 12분 전
            - generic [ref=e317]: ·PR
        - generic [ref=e318] [cursor=pointer]:
          - generic [ref=e319]:
            - generic [ref=e320]: "qa-bulk #513"
            - generic [ref=e321]: 완료
          - generic "대량 세션 513" [ref=e322]
          - generic [ref=e323]:
            - generic [ref=e324]: 13분 전
            - generic [ref=e325]: ·PR
        - generic [ref=e326] [cursor=pointer]:
          - generic [ref=e327]:
            - generic [ref=e328]: "qa-bulk #13"
            - generic [ref=e329]: 완료
          - generic "대량 세션 13" [ref=e330]
          - generic [ref=e331]: 13분 전
        - generic [ref=e333] [cursor=pointer]:
          - generic [ref=e334]:
            - generic [ref=e335]: "qa-bulk #14"
            - generic [ref=e336]: 완료
          - generic "대량 세션 14" [ref=e337]
          - generic [ref=e338]:
            - generic [ref=e339]: 14분 전
            - generic [ref=e340]: ·PR
        - generic [ref=e341] [cursor=pointer]:
          - generic [ref=e342]:
            - generic [ref=e343]: "qa-bulk #514"
            - generic [ref=e344]: 완료
          - generic "대량 세션 514" [ref=e345]
          - generic [ref=e346]:
            - generic [ref=e347]: 14분 전
            - generic [ref=e348]: ·PR
        - generic [ref=e349] [cursor=pointer]:
          - generic [ref=e350]:
            - generic [ref=e351]: "qa-bulk #15"
            - generic [ref=e352]: 완료
          - generic "대량 세션 15" [ref=e353]
          - generic [ref=e354]:
            - generic [ref=e355]: 15분 전
            - generic [ref=e356]: ·PR
        - generic [ref=e357] [cursor=pointer]:
          - generic [ref=e358]:
            - generic [ref=e359]: "qa-bulk #515"
            - generic [ref=e360]: 완료
          - generic "대량 세션 515" [ref=e361]
          - generic [ref=e362]: 15분 전
        - generic [ref=e364] [cursor=pointer]:
          - generic [ref=e365]:
            - generic [ref=e366]: "qa-bulk #16"
            - generic [ref=e367]: 완료
          - generic "대량 세션 16" [ref=e368]
          - generic [ref=e369]: 16분 전
        - generic [ref=e371] [cursor=pointer]:
          - generic [ref=e372]:
            - generic [ref=e373]: "qa-bulk #516"
            - generic [ref=e374]: 완료
          - generic "대량 세션 516" [ref=e375]
          - generic [ref=e376]: 16분 전
        - generic [ref=e378] [cursor=pointer]:
          - generic [ref=e379]:
            - generic [ref=e380]: "qa-bulk #17"
            - generic [ref=e381]: 완료
          - generic "대량 세션 17" [ref=e382]
          - generic [ref=e383]: 17분 전
        - generic [ref=e385] [cursor=pointer]:
          - generic [ref=e386]:
            - generic [ref=e387]: "qa-bulk #517"
            - generic [ref=e388]: 완료
          - generic "대량 세션 517" [ref=e389]
          - generic [ref=e390]: 17분 전
        - generic [ref=e392] [cursor=pointer]:
          - generic [ref=e393]:
            - generic [ref=e394]: "qa-bulk #18"
            - generic [ref=e395]: 완료
          - generic "대량 세션 18" [ref=e396]
          - generic [ref=e397]: 18분 전
        - generic [ref=e399] [cursor=pointer]:
          - generic [ref=e400]:
            - generic [ref=e401]: "qa-bulk #518"
            - generic [ref=e402]: 완료
          - generic "대량 세션 518" [ref=e403]
          - generic [ref=e404]: 18분 전
        - generic [ref=e406] [cursor=pointer]:
          - generic [ref=e407]:
            - generic [ref=e408]: "qa-bulk #519"
            - generic [ref=e409]: 완료
          - generic "대량 세션 519" [ref=e410]
          - generic [ref=e411]:
            - generic [ref=e412]: 19분 전
            - generic [ref=e413]: ·PR
        - generic [ref=e414] [cursor=pointer]:
          - generic [ref=e415]:
            - generic [ref=e416]: "qa-bulk #19"
            - generic [ref=e417]: 완료
          - generic "대량 세션 19" [ref=e418]
          - generic [ref=e419]:
            - generic [ref=e420]: 19분 전
            - generic [ref=e421]: ·PR
        - generic [ref=e422] [cursor=pointer]:
          - generic [ref=e423]:
            - generic [ref=e424]: "qa-bulk #520"
            - generic [ref=e425]: 완료
          - generic "대량 세션 520" [ref=e426]
          - generic [ref=e427]: 20분 전
        - generic [ref=e429] [cursor=pointer]:
          - generic [ref=e430]:
            - generic [ref=e431]: "qa-bulk #20"
            - generic [ref=e432]: 완료
          - generic "대량 세션 20" [ref=e433]
          - generic [ref=e434]: 20분 전
        - generic [ref=e436] [cursor=pointer]:
          - generic [ref=e437]:
            - generic [ref=e438]: "qa-bulk #21"
            - generic [ref=e439]: 완료
          - generic "대량 세션 21" [ref=e440]
          - generic [ref=e441]: 21분 전
        - generic [ref=e443] [cursor=pointer]:
          - generic [ref=e444]:
            - generic [ref=e445]: "qa-bulk #521"
            - generic [ref=e446]: 완료
          - generic "대량 세션 521" [ref=e447]
          - generic [ref=e448]: 21분 전
        - generic [ref=e450] [cursor=pointer]:
          - generic [ref=e451]:
            - generic [ref=e452]: "qa-bulk #22"
            - generic [ref=e453]: 완료
          - generic "대량 세션 22" [ref=e454]
          - generic [ref=e455]: 22분 전
        - generic [ref=e457] [cursor=pointer]:
          - generic [ref=e458]:
            - generic [ref=e459]: "qa-bulk #522"
            - generic [ref=e460]: 완료
          - generic "대량 세션 522" [ref=e461]
          - generic [ref=e462]: 22분 전
        - generic [ref=e464] [cursor=pointer]:
          - generic [ref=e465]:
            - generic [ref=e466]: "qa-bulk #23"
            - generic [ref=e467]: 완료
          - generic "대량 세션 23" [ref=e468]
          - generic [ref=e469]: 23분 전
        - generic [ref=e471] [cursor=pointer]:
          - generic [ref=e472]:
            - generic [ref=e473]: "qa-bulk #523"
            - generic [ref=e474]: 완료
          - generic "대량 세션 523" [ref=e475]
          - generic [ref=e476]:
            - generic [ref=e477]: 23분 전
            - generic [ref=e478]: ·PR
        - generic [ref=e479] [cursor=pointer]:
          - generic [ref=e480]:
            - generic [ref=e481]: "qa-bulk #524"
            - generic [ref=e482]: 완료
          - generic "대량 세션 524" [ref=e483]
          - generic [ref=e484]:
            - generic [ref=e485]: 24분 전
            - generic [ref=e486]: ·PR
        - generic [ref=e487] [cursor=pointer]:
          - generic [ref=e488]:
            - generic [ref=e489]: "qa-bulk #24"
            - generic [ref=e490]: 완료
          - generic "대량 세션 24" [ref=e491]
          - generic [ref=e492]:
            - generic [ref=e493]: 24분 전
            - generic [ref=e494]: ·PR
        - generic [ref=e495] [cursor=pointer]:
          - generic [ref=e496]:
            - generic [ref=e497]: "qa-bulk #525"
            - generic [ref=e498]: 완료
          - generic "대량 세션 525" [ref=e499]
          - generic [ref=e500]: 25분 전
        - generic [ref=e502] [cursor=pointer]:
          - generic [ref=e503]:
            - generic [ref=e504]: "qa-bulk #25"
            - generic [ref=e505]: 완료
          - generic "대량 세션 25" [ref=e506]
          - generic [ref=e507]:
            - generic [ref=e508]: 25분 전
            - generic [ref=e509]: ·PR
        - generic [ref=e510] [cursor=pointer]:
          - generic [ref=e511]:
            - generic [ref=e512]: "qa-bulk #526"
            - generic [ref=e513]: 완료
          - generic "대량 세션 526" [ref=e514]
          - generic [ref=e515]: 26분 전
        - generic [ref=e517] [cursor=pointer]:
          - generic [ref=e518]:
            - generic [ref=e519]: "qa-bulk #26"
            - generic [ref=e520]: 완료
          - generic "대량 세션 26" [ref=e521]
          - generic [ref=e522]:
            - generic [ref=e523]: 26분 전
            - generic [ref=e524]: ·PR
        - generic [ref=e525] [cursor=pointer]:
          - generic [ref=e526]:
            - generic [ref=e527]: "qa-bulk #527"
            - generic [ref=e528]: 완료
          - generic "대량 세션 527" [ref=e529]
          - generic [ref=e530]: 27분 전
        - generic [ref=e532] [cursor=pointer]:
          - generic [ref=e533]:
            - generic [ref=e534]: "qa-bulk #27"
            - generic [ref=e535]: 완료
          - generic "대량 세션 27" [ref=e536]
          - generic [ref=e537]:
            - generic [ref=e538]: 27분 전
            - generic [ref=e539]: ·PR
        - generic [ref=e540] [cursor=pointer]:
          - generic [ref=e541]:
            - generic [ref=e542]: "qa-bulk #528"
            - generic [ref=e543]: 완료
          - generic "대량 세션 528" [ref=e544]
          - generic [ref=e545]:
            - generic [ref=e546]: 28분 전
            - generic [ref=e547]: ·PR
        - generic [ref=e548] [cursor=pointer]:
          - generic [ref=e549]:
            - generic [ref=e550]: "qa-bulk #28"
            - generic [ref=e551]: 완료
          - generic "대량 세션 28" [ref=e552]
          - generic [ref=e553]:
            - generic [ref=e554]: 28분 전
            - generic [ref=e555]: ·PR
        - generic [ref=e556] [cursor=pointer]:
          - generic [ref=e557]:
            - generic [ref=e558]: "qa-bulk #529"
            - generic [ref=e559]: 완료
          - generic "대량 세션 529" [ref=e560]
          - generic [ref=e561]:
            - generic [ref=e562]: 29분 전
            - generic [ref=e563]: ·PR
        - generic [ref=e564] [cursor=pointer]:
          - generic [ref=e565]:
            - generic [ref=e566]: "qa-bulk #29"
            - generic [ref=e567]: 완료
          - generic "대량 세션 29" [ref=e568]
          - generic [ref=e569]: 29분 전
        - generic [ref=e571] [cursor=pointer]:
          - generic [ref=e572]:
            - generic [ref=e573]: "qa-bulk #530"
            - generic [ref=e574]: 완료
          - generic "대량 세션 530" [ref=e575]
          - generic [ref=e576]: 30분 전
        - generic [ref=e578] [cursor=pointer]:
          - generic [ref=e579]:
            - generic [ref=e580]: "qa-bulk #30"
            - generic [ref=e581]: 완료
          - generic "대량 세션 30" [ref=e582]
          - generic [ref=e583]: 30분 전
        - generic [ref=e585] [cursor=pointer]:
          - generic [ref=e586]:
            - generic [ref=e587]: "qa-bulk #531"
            - generic [ref=e588]: 완료
          - generic "대량 세션 531" [ref=e589]
          - generic [ref=e590]:
            - generic [ref=e591]: 31분 전
            - generic [ref=e592]: ·PR
        - generic [ref=e593] [cursor=pointer]:
          - generic [ref=e594]:
            - generic [ref=e595]: "qa-bulk #31"
            - generic [ref=e596]: 완료
          - generic "대량 세션 31" [ref=e597]
          - generic [ref=e598]:
            - generic [ref=e599]: 31분 전
            - generic [ref=e600]: ·PR
        - generic [ref=e601] [cursor=pointer]:
          - generic [ref=e602]:
            - generic [ref=e603]: "qa-bulk #532"
            - generic [ref=e604]: 완료
          - generic "대량 세션 532" [ref=e605]
          - generic [ref=e606]: 32분 전
        - generic [ref=e608] [cursor=pointer]:
          - generic [ref=e609]:
            - generic [ref=e610]: "qa-bulk #32"
            - generic [ref=e611]: 완료
          - generic "대량 세션 32" [ref=e612]
          - generic [ref=e613]: 32분 전
        - generic [ref=e615] [cursor=pointer]:
          - generic [ref=e616]:
            - generic [ref=e617]: "qa-bulk #533"
            - generic [ref=e618]: 완료
          - generic "대량 세션 533" [ref=e619]
          - generic [ref=e620]: 33분 전
        - generic [ref=e622] [cursor=pointer]:
          - generic [ref=e623]:
            - generic [ref=e624]: "qa-bulk #33"
            - generic [ref=e625]: 완료
          - generic "대량 세션 33" [ref=e626]
          - generic [ref=e627]:
            - generic [ref=e628]: 33분 전
            - generic [ref=e629]: ·PR
        - generic [ref=e630] [cursor=pointer]:
          - generic [ref=e631]:
            - generic [ref=e632]: "qa-bulk #534"
            - generic [ref=e633]: 완료
          - generic "대량 세션 534" [ref=e634]
          - generic [ref=e635]: 34분 전
        - generic [ref=e637] [cursor=pointer]:
          - generic [ref=e638]:
            - generic [ref=e639]: "qa-bulk #34"
            - generic [ref=e640]: 완료
          - generic "대량 세션 34" [ref=e641]
          - generic [ref=e642]: 34분 전
        - generic [ref=e644] [cursor=pointer]:
          - generic [ref=e645]:
            - generic [ref=e646]: "qa-bulk #35"
            - generic [ref=e647]: 완료
          - generic "대량 세션 35" [ref=e648]
          - generic [ref=e649]:
            - generic [ref=e650]: 35분 전
            - generic [ref=e651]: ·PR
        - generic [ref=e652] [cursor=pointer]:
          - generic [ref=e653]:
            - generic [ref=e654]: "qa-bulk #535"
            - generic [ref=e655]: 완료
          - generic "대량 세션 535" [ref=e656]
          - generic [ref=e657]:
            - generic [ref=e658]: 35분 전
            - generic [ref=e659]: ·PR
        - generic [ref=e660] [cursor=pointer]:
          - generic [ref=e661]:
            - generic [ref=e662]: "qa-bulk #36"
            - generic [ref=e663]: 완료
          - generic "대량 세션 36" [ref=e664]
          - generic [ref=e665]:
            - generic [ref=e666]: 36분 전
            - generic [ref=e667]: ·PR
        - generic [ref=e668] [cursor=pointer]:
          - generic [ref=e669]:
            - generic [ref=e670]: "qa-bulk #536"
            - generic [ref=e671]: 완료
          - generic "대량 세션 536" [ref=e672]
          - generic [ref=e673]:
            - generic [ref=e674]: 36분 전
            - generic [ref=e675]: ·PR
        - generic [ref=e676] [cursor=pointer]:
          - generic [ref=e677]:
            - generic [ref=e678]: "qa-bulk #37"
            - generic [ref=e679]: 완료
          - generic "대량 세션 37" [ref=e680]
          - generic [ref=e681]:
            - generic [ref=e682]: 37분 전
            - generic [ref=e683]: ·PR
    - main [ref=e684]:
      - generic [ref=e685]:
        - generic [ref=e686]:
          - generic [ref=e687]:
            - generic [ref=e688]: qa-group/qa-sample
            - generic [ref=e689]: "이슈 #9002"
            - generic [ref=e690]: 리뷰 확인 대기
          - heading "변경 확인 대기 이슈 PR 있음" [level=1] [ref=e691]
          - generic [ref=e692]:
            - link "이슈" [ref=e693] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/issues/9002
            - link [ref=e696] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/tree/fix/9002
              - code [ref=e702]: fix/9002
            - link "Pull Request" [ref=e703] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/pull/9002
          - generic [ref=e706]:
            - generic [ref=e707]:
              - generic [ref=e708]: 경과
              - generic [ref=e709]: 1m 00s
            - generic [ref=e710]:
              - generic [ref=e711]: 피드백
              - generic [ref=e712]: 1회
            - generic [ref=e713]:
              - generic [ref=e714]: Claude 실행
              - generic [ref=e715]: 0회
            - generic [ref=e716]:
              - generic [ref=e717]: 도구 호출
              - generic [ref=e718]: 1회
            - generic "입력(캐시 포함) ↑ · 출력 ↓" [ref=e719]:
              - generic [ref=e720]: 토큰
              - generic [ref=e721]: —
            - generic [ref=e722]:
              - generic [ref=e723]: 시작
              - generic [ref=e724]: 12. 01. 08:55
        - generic [ref=e725]:
          - generic [ref=e726]:
            - generic [ref=e728]:
              - generic [ref=e729]: ✓
              - generic [ref=e730]: 분석
            - generic [ref=e732]:
              - generic [ref=e733]: ✓
              - generic [ref=e734]: 설계 확인
            - generic [ref=e736]:
              - generic [ref=e737]: ✓
              - generic [ref=e738]: 코드 수정
            - generic [ref=e740]:
              - generic [ref=e741]: ✓
              - generic [ref=e742]: 검증
            - generic [ref=e744]:
              - generic [ref=e745]: "5"
              - generic [ref=e746]: 리뷰 확인
            - generic [ref=e748]:
              - generic [ref=e749]: "6"
              - generic [ref=e750]: 푸시 · PR
            - generic [ref=e752]:
              - generic [ref=e753]: "7"
              - generic [ref=e754]: 완료
          - generic "opus — 리뷰 확인 대기" [ref=e756]:
            - img [aria-hidden] [ref=e757]:
              - generic [ref=e769]: z
        - generic [ref=e771]:
          - generic [ref=e777]:
            - text: 변경 내용을 확인해 주세요. 「진행」이면 이슈 브랜치(
            - code [ref=e778]: fix/이슈번호
            - text: 등)로 커밋·푸시하고 Draft PR을 만듭니다. 입력칸에 글을 쓴 채 「진행」을 누르면 푸시하지 않고 그 내용부터 반영합니다. 피드백을 보내면 추가 수정하고, 「검증」「재검증」이라고만 보내면 수정 없이 검증만 다시 돌립니다.
          - textbox "피드백을 쓰면 설계/수정에 반영됩니다. Enter 보내기 · Shift+Enter 줄바꿈" [ref=e779]
          - generic [ref=e780]:
            - button "진행" [ref=e781] [cursor=pointer]
            - button "피드백 보내기 ⏎" [ref=e784] [cursor=pointer]:
              - text: 피드백 보내기
              - generic [ref=e787]: ⏎
            - button "중단" [ref=e788] [cursor=pointer]
            - generic [ref=e791]: "동시 진행 중: 자기방에서는 「repo#1 진행」처럼 대상을 앞에 붙여 답합니다"
        - tablist [ref=e792]:
          - button "활동 로그 10" [ref=e793] [cursor=pointer]:
            - text: 활동 로그
            - generic [ref=e794]: "10"
          - button "설계안" [ref=e795] [cursor=pointer]
          - button "변경 요약" [ref=e796] [cursor=pointer]
          - button "검증" [ref=e797] [cursor=pointer]
          - button "Diff" [ref=e798] [cursor=pointer]
          - button "서브 에이전트" [ref=e799] [cursor=pointer]
          - button "타임라인 7" [ref=e800] [cursor=pointer]:
            - text: 타임라인
            - generic [ref=e801]: "7"
        - generic [ref=e803]:
          - generic [ref=e804]:
            - generic [ref=e805]: 파일 12개
            - generic [ref=e806]: "+2025"
            - generic [ref=e807]: −10
            - textbox "파일 이름으로 거르기" [ref=e808]
            - button "모두 펼치기" [ref=e809] [cursor=pointer]
            - button "모두 접기" [ref=e810] [cursor=pointer]
          - generic [ref=e811]:
            - group [ref=e812]:
              - generic "▾ Demo.javasrc/main/java/demo/ +7 −2" [active] [ref=e813] [cursor=pointer]:
                - text: ▾
                - generic "src/main/java/demo/Demo.java" [ref=e814]: Demo.javasrc/main/java/demo/
                - generic [ref=e815]:
                  - generic [ref=e816]: "+7"
                  - generic [ref=e817]: −2
              - generic [ref=e819]:
                - generic [ref=e820]: "@@ -10,12 +10,14 @@ class Demo"
                - generic [ref=e821]:
                  - generic [ref=e822]: "10"
                  - generic [ref=e823]: "10"
                  - text: "public class Demo {"
                - generic [ref=e824]:
                  - generic [ref=e825]: "11"
                  - generic [ref=e826]: "11"
                  - text: /* block comment starts here
                - generic [ref=e827]:
                  - generic [ref=e828]: "12"
                  - generic [ref=e829]: "12"
                  - text: "* middle line one"
                - generic [ref=e830]:
                  - generic [ref=e831]: "13"
                  - generic [ref=e832]: "13"
                  - text: "* middle line two */"
                - generic [ref=e833]:
                  - generic [ref=e834]: "14"
                  - text: "- int old = 1;"
                - generic [ref=e835]:
                  - generic [ref=e836]: "14"
                  - text: + String text = "hello";
                - generic [ref=e837]:
                  - generic [ref=e838]: "15"
                  - text: + int count = 42;
                - generic [ref=e839]:
                  - generic [ref=e840]: "15"
                  - generic [ref=e841]: "16"
                  - text: // tail comment
                - generic [ref=e842]:
                  - generic [ref=e843]: "17"
                  - text: + String block = """
                - generic [ref=e844]:
                  - generic [ref=e845]: "18"
                  - text: + multi line text
                - generic [ref=e846]:
                  - generic [ref=e847]: "19"
                  - text: + """;
                - generic [ref=e848]:
                  - generic [ref=e849]: "20"
                  - text: + String longLine = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
                - generic [ref=e850]:
                  - generic [ref=e851]: "16"
                  - generic [ref=e852]: "21"
                  - text: "public static void main(String[] args) {"
                - generic [ref=e853]:
                  - generic [ref=e854]: "17"
                  - text: "- return;"
                - generic [ref=e855]:
                  - generic [ref=e856]: "22"
                  - text: + System.out.println(true);
                - generic [ref=e857]:
                  - generic [ref=e858]: "18"
                  - generic [ref=e859]: "23"
                  - text: "}"
            - group [ref=e860]:
              - generic "▸ app.tsweb/ +2 −1" [ref=e861] [cursor=pointer]:
                - text: ▸
                - generic "web/app.ts" [ref=e862]: app.tsweb/
                - generic [ref=e863]:
                  - generic [ref=e864]: "+2"
                  - generic [ref=e865]: −1
            - group [ref=e866]:
              - generic "▸ q.sqldb/ +1 −1" [ref=e867] [cursor=pointer]:
                - text: ▸
                - generic "db/q.sql" [ref=e868]: q.sqldb/
                - generic [ref=e869]:
                  - generic [ref=e870]: "+1"
                  - generic [ref=e871]: −1
            - group [ref=e872]:
              - generic "▸ app.ymlconf/ +2 −1" [ref=e873] [cursor=pointer]:
                - text: ▸
                - generic "conf/app.yml" [ref=e874]: app.ymlconf/
                - generic [ref=e875]:
                  - generic [ref=e876]: "+2"
                  - generic [ref=e877]: −1
            - group [ref=e878]:
              - generic "▸ s.cssweb/ +2 −1" [ref=e879] [cursor=pointer]:
                - text: ▸
                - generic "web/s.css" [ref=e880]: s.cssweb/
                - generic [ref=e881]:
                  - generic [ref=e882]: "+2"
                  - generic [ref=e883]: −1
            - group [ref=e884]:
              - generic "▸ readme.mddocs/ +2 −1" [ref=e885] [cursor=pointer]:
                - text: ▸
                - generic "docs/readme.md" [ref=e886]: readme.mddocs/
                - generic [ref=e887]:
                  - generic [ref=e888]: "+2"
                  - generic [ref=e889]: −1
            - group [ref=e890]:
              - generic "▸ View.tsxweb/ +2 −1" [ref=e891] [cursor=pointer]:
                - text: ▸
                - generic "web/View.tsx" [ref=e892]: View.tsxweb/
                - generic [ref=e893]:
                  - generic [ref=e894]: "+2"
                  - generic [ref=e895]: −1
            - group [ref=e896]:
              - generic "▸ page.htmlweb/ +2" [ref=e897] [cursor=pointer]:
                - text: ▸
                - generic "web/page.html" [ref=e898]: page.htmlweb/
                - generic [ref=e899]: "+2"
            - group [ref=e901]:
              - generic "▸ Makefile +1 −1" [ref=e902] [cursor=pointer]:
                - text: ▸
                - generic "Makefile" [ref=e903]
                - generic [ref=e904]:
                  - generic [ref=e905]: "+1"
                  - generic [ref=e906]: −1
            - group [ref=e907]:
              - generic "▸ blob.xyzdata/ +1 −1" [ref=e908] [cursor=pointer]:
                - text: ▸
                - generic "data/blob.xyz" [ref=e909]: blob.xyzdata/
                - generic [ref=e910]:
                  - generic [ref=e911]: "+1"
                  - generic [ref=e912]: −1
            - group [ref=e913]:
              - generic "▸ Big.javagen/ 신규 +2000" [ref=e914] [cursor=pointer]:
                - text: ▸
                - generic "gen/Big.java" [ref=e915]: Big.javagen/
                - generic [ref=e916]: 신규
                - generic [ref=e917]: "+2000"
            - group [ref=e919]:
              - generic "▸ evil.jsweb/ +3" [ref=e920] [cursor=pointer]:
                - text: ▸
                - generic "web/evil.js" [ref=e921]: evil.jsweb/
                - generic [ref=e922]: "+3"
    - generic "끌어서 폭 조절 · 더블클릭하면 기본 폭" [ref=e924]
```

# Test source

```ts
  167 |   expect(await box.locator('.dfb .hljs-comment .l').count()).toBe(0);
  168 |   const lineHtml = await lines.evaluateAll((els) => els.map((e) => e.outerHTML));
  169 |   for (const h of lineHtml) {
  170 |     expect((h.match(/<span/g) ?? []).length).toBe((h.match(/<\/span>/g) ?? []).length);
  171 |   }
  172 | 
  173 |   // (2) theme switch to dark: same DOM node, different color, no redraw
  174 |   await box.locator('.hljs-keyword').first().evaluate((el) => { (window as unknown as { __n: Element }).__n = el; });
  175 |   await page.locator('#themeBtn').click();
  176 |   await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  177 |   const same = await box.locator('.hljs-keyword').first().evaluate((el) => (window as unknown as { __n: Element }).__n === el && el.isConnected);
  178 |   expect(same).toBe(true);
  179 |   const kwDark = await colorOf(box.locator('.hljs-keyword'));
  180 |   expect(kwDark).not.toBe(kw);
  181 |   const [r, , b] = kwDark.match(/\d+/g)!.map(Number);
  182 |   expect(b).toBeGreaterThan(r); // Dark+ keyword is blue
  183 |   await shot(page, testInfo, 'java-dark');
  184 |   expect(w.errors).toEqual([]);
  185 |   expect(w.external).toEqual([]);
  186 | });
  187 | 
  188 | test('TC-039 (4) ts sql yml css md tsx html are highlighted', TAG, async ({ page }, testInfo) => {
  189 |   const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  190 |   await openDiff(page, 'light');
  191 |   for (const n of ['app.ts', 'q.sql', 'app.yml', 's.css', 'readme.md', 'View.tsx', 'page.html']) {
  192 |     const box = await expand(page, n);
  193 |     expect(await box.locator('.dfb [class*="hljs-"]').count(), `${n} has hljs spans`).toBeGreaterThan(0);
  194 |   }
  195 |   // JSX tag and script/style code are coloured, not plain
  196 |   const tsx = fileBox(page, 'View.tsx');
  197 |   expect(await tsx.locator('.dfb .hljs-tag, .dfb .hljs-name').count()).toBeGreaterThan(0);
  198 |   const html = fileBox(page, 'page.html');
  199 |   expect(await html.locator('.dfb .language-javascript .hljs-keyword').count()).toBeGreaterThan(0);
  200 |   expect(await html.locator('.dfb .language-css [class*="hljs-"]').count()).toBeGreaterThan(0);
  201 |   await html.scrollIntoViewIfNeeded();
  202 |   await shot(page, testInfo, 'tsx-html-highlighted');
  203 |   expect(w.errors).toEqual([]);
  204 |   expect(w.external).toEqual([]);
  205 | });
  206 | 
  207 | test('TC-039 (5) no extension and unknown extension stay plain', TAG, async ({ page }, testInfo) => {
  208 |   const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  209 |   await openDiff(page, 'light');
  210 |   for (const n of ['Makefile', 'blob.xyz']) {
  211 |     const box = await expand(page, n);
  212 |     expect(await box.locator('.dfb [class*="hljs-"]').count(), `${n} plain`).toBe(0);
  213 |     expect(await box.locator('.dfb .l.add').count()).toBeGreaterThan(0);
  214 |   }
  215 |   await expect(fileBox(page, 'blob.xyz').locator('.dfb')).toContainText('String b');
  216 |   await shot(page, testInfo, 'plain-files');
  217 |   expect(w.errors).toEqual([]);
  218 | });
  219 | 
  220 | test('TC-039 (6)(8) 2001-line file is plain with a notice, collapsed files are not drawn', TAG, async ({ page }, testInfo) => {
  221 |   const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  222 |   await openDiff(page, 'light');
  223 |   // (8) nothing drawn before opening
  224 |   expect(await fileBox(page, 'Big.java').locator('.dfb').innerHTML()).toBe('');
  225 |   expect(await fileBox(page, 'Demo.java').locator('.dfb').innerHTML()).toBe('');
  226 |   expect(await page.locator('#diff [class*="hljs-"]').count()).toBe(0);
  227 |   // (6)
  228 |   const big = await expand(page, 'Big.java');
  229 |   expect(await big.locator('.dfb [class*="hljs-"]').count()).toBe(0);
  230 |   await expect(big.locator('.dfb')).toContainText('문법 강조 생략');
  231 |   expect(await big.locator('.dfb .l.add').count()).toBe(BIG_LINES);
  232 |   await shot(page, testInfo, 'big-file-plain');
  233 |   expect(w.errors).toEqual([]);
  234 | });
  235 | 
  236 | test('TC-039 (7) malicious strings stay literal text and never run', TAG, async ({ page }, testInfo) => {
  237 |   const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  238 |   await openDiff(page, 'light');
  239 |   const box = await expand(page, 'evil.js');
  240 |   await expect(box.locator('.dfb')).toContainText('<img src=x onerror=alert(1)>');
  241 |   await expect(box.locator('.dfb')).toContainText('</span><script>window.__x=1</script>');
  242 |   await expect(box.locator('.dfb')).toContainText('"><svg onload=window.__y=1>');
  243 |   expect(await page.locator('#diff img, #diff script, #diff svg').count()).toBe(0);
  244 |   const flags = await page.evaluate(() => {
  245 |     const g = window as unknown as { __x?: unknown; __y?: unknown };
  246 |     return { x: typeof g.__x, y: typeof g.__y };
  247 |   });
  248 |   expect(flags).toEqual({ x: 'undefined', y: 'undefined' });
  249 |   expect(w.dialogs).toEqual([]);
  250 |   await box.scrollIntoViewIfNeeded();
  251 |   await shot(page, testInfo, 'evil-literal');
  252 |   expect(w.errors).toEqual([]);
  253 | });
  254 | 
  255 | for (const theme of ['light', 'dark'] as const) {
  256 |   for (const width of [390, 1440]) {
  257 |     test(`TC-039 (9) ${theme} ${width}px no page overflow, code scrolls inside block`, TAG, async ({ page }, testInfo) => {
  258 |       const w = watch(page, new URL(testInfo.project.use.baseURL ?? 'http://127.0.0.1:8778').origin);
  259 |       await page.setViewportSize({ width, height: 900 });
  260 |       await openDiff(page, theme);
  261 |       const box = await expand(page, 'Demo.java');
  262 |       await box.scrollIntoViewIfNeeded();
  263 |       const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  264 |       const offenders = await page.evaluate((iw) => Array.from(document.querySelectorAll('body *')).filter((el) => !el.closest('.dfb') && el.getBoundingClientRect().right > iw + 0.5).slice(0, 6).map((el) => el.tagName + '.' + String((el as HTMLElement).className).slice(0, 40) + (el.closest('#diff') ? ' [in #diff]' : ' [outside #diff]')), m.iw);
  265 |       console.log('OVERFLOW-CHECK ' + JSON.stringify({ sw: m.sw, iw: m.iw, offenders }));
  266 |       expect(offenders.filter((o) => o.includes('[in #diff]'))).toEqual([]);
> 267 |       expect.soft(m.sw, 'page scrollWidth').toBeLessThanOrEqual(m.iw);
      |                                             ^ Error: page scrollWidth
  268 |       const inner = await box.locator('.dfb').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX }));
  269 |       expect(inner.ox).toBe('auto');
  270 |       if (width === 390) expect(inner.sw).toBeGreaterThan(inner.cw);
  271 |       expect(await box.locator('.dfb [class*="hljs-"]').count()).toBeGreaterThan(5);
  272 |       await shot(page, testInfo, `java-${theme}-${width}`);
  273 |       expect(w.errors).toEqual([]);
  274 |       expect(w.external).toEqual([]);
  275 |     });
  276 |   }
  277 | }
  278 | 
```
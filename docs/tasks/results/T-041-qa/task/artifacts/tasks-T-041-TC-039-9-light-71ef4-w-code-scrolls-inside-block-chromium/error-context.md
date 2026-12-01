# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tasks\T-041.spec.ts >> TC-039 (9) light 1440px no page overflow, code scrolls inside block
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
  - generic [ref=e64]:
    - complementary [ref=e65]:
      - generic [ref=e66]:
        - button "새 이슈" [ref=e67] [cursor=pointer]
        - button "이슈 목록" [ref=e69] [cursor=pointer]
        - button "가져오기" [ref=e73] [cursor=pointer]
      - generic [ref=e77]:
        - generic [ref=e78]: 세션80
        - combobox "프로젝트로 거르기" [ref=e79] [cursor=pointer]:
          - option "전체 프로젝트 (80)" [selected]
          - option "qa-sample (4)"
          - option "qa-bulk (74)"
          - option "qa-boundary (2)"
      - generic [ref=e80]:
        - generic [ref=e81] [cursor=pointer]:
          - generic [ref=e82]:
            - generic [ref=e83]: "qa-bulk #500"
            - generic [ref=e84]: 완료
          - generic "대량 세션 500" [ref=e85]
          - generic [ref=e86]: 방금
        - generic [ref=e88] [cursor=pointer]:
          - generic [ref=e89]:
            - generic [ref=e90]: "qa-bulk #501"
            - generic [ref=e91]: 완료
          - generic "대량 세션 501" [ref=e92]
          - generic [ref=e93]:
            - generic [ref=e94]: 1분 전
            - generic [ref=e95]: ·PR
        - generic [ref=e96] [cursor=pointer]:
          - generic [ref=e97]:
            - generic [ref=e98]: "qa-bulk #1"
            - generic [ref=e99]: 완료
          - generic "대량 세션 1" [ref=e100]
          - generic [ref=e101]: 1분 전
        - generic [ref=e103] [cursor=pointer]:
          - generic [ref=e104]:
            - generic [ref=e105]: "qa-sample #9001"
            - generic [ref=e106]: 설계 확인 대기
          - generic "설계 확인 대기 이슈" [ref=e107]
          - generic [ref=e108]: 1분 전
        - generic [ref=e110] [cursor=pointer]:
          - generic [ref=e111]:
            - generic [ref=e112]: "qa-sample #9002"
            - generic [ref=e113]: 리뷰 확인 대기
          - generic "변경 확인 대기 이슈 PR 있음" [ref=e114]
          - generic [ref=e115]:
            - generic [ref=e116]: 2분 전
            - generic [ref=e117]: ·피드백 1
            - generic [ref=e118]: ·PR
        - generic [ref=e119] [cursor=pointer]:
          - generic [ref=e120]:
            - generic [ref=e121]: "qa-bulk #2"
            - generic [ref=e122]: 완료
          - generic "대량 세션 2" [ref=e123]
          - generic [ref=e124]: 2분 전
        - generic [ref=e126] [cursor=pointer]:
          - generic [ref=e127]:
            - generic [ref=e128]: "qa-bulk #502"
            - generic [ref=e129]: 완료
          - generic "대량 세션 502" [ref=e130]
          - generic [ref=e131]:
            - generic [ref=e132]: 2분 전
            - generic [ref=e133]: ·PR
        - generic [ref=e134] [cursor=pointer]:
          - generic [ref=e135]:
            - generic [ref=e136]: "qa-bulk #503"
            - generic [ref=e137]: 완료
          - generic "대량 세션 503" [ref=e138]
          - generic [ref=e139]: 3분 전
        - generic [ref=e141] [cursor=pointer]:
          - generic [ref=e142]:
            - generic [ref=e143]: "qa-sample #9003"
            - generic [ref=e144]: 완료
          - generic "완료된 이슈 이벤트 많음" [ref=e145]
          - generic [ref=e146]:
            - generic [ref=e147]: 3분 전
            - generic [ref=e148]: ·PR
        - generic [ref=e149] [cursor=pointer]:
          - generic [ref=e150]:
            - generic [ref=e151]: "qa-bulk #3"
            - generic [ref=e152]: 완료
          - generic "대량 세션 3" [ref=e153]
          - generic [ref=e154]:
            - generic [ref=e155]: 3분 전
            - generic [ref=e156]: ·PR
        - generic [ref=e157] [cursor=pointer]:
          - generic [ref=e158]:
            - generic [ref=e159]: "qa-bulk #4"
            - generic [ref=e160]: 완료
          - generic "대량 세션 4" [ref=e161]
          - generic [ref=e162]:
            - generic [ref=e163]: 4분 전
            - generic [ref=e164]: ·PR
        - generic [ref=e165] [cursor=pointer]:
          - generic [ref=e166]:
            - generic [ref=e167]: "qa-bulk #504"
            - generic [ref=e168]: 완료
          - generic "대량 세션 504" [ref=e169]
          - generic [ref=e170]:
            - generic [ref=e171]: 4분 전
            - generic [ref=e172]: ·PR
        - generic [ref=e173] [cursor=pointer]:
          - generic [ref=e174]:
            - generic [ref=e175]: "qa-sample #9004"
            - generic [ref=e176]: 실패
          - generic "실패한 이슈 PR 없음" [ref=e177]
          - generic [ref=e178]: 4분 전
        - generic [ref=e180] [cursor=pointer]:
          - generic [ref=e181]:
            - generic [ref=e182]: "qa-bulk #5"
            - generic [ref=e183]: 완료
          - generic "대량 세션 5" [ref=e184]
          - generic [ref=e185]: 5분 전
        - generic [ref=e187] [cursor=pointer]:
          - generic [ref=e188]:
            - generic [ref=e189]: "qa-boundary #9005"
            - generic [ref=e190]: 완료
          - generic "🚀 긴 제목 가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가가 <b>&\"'" [ref=e191]
          - generic [ref=e192]:
            - generic [ref=e193]: 5분 전
            - generic [ref=e194]: ·PR
        - generic [ref=e195] [cursor=pointer]:
          - generic [ref=e196]:
            - generic [ref=e197]: "qa-bulk #505"
            - generic [ref=e198]: 완료
          - generic "대량 세션 505" [ref=e199]
          - generic [ref=e200]:
            - generic [ref=e201]: 5분 전
            - generic [ref=e202]: ·PR
        - generic [ref=e203] [cursor=pointer]:
          - generic [ref=e204]:
            - generic [ref=e205]: "qa-bulk #6"
            - generic [ref=e206]: 완료
          - generic "대량 세션 6" [ref=e207]
          - generic [ref=e208]:
            - generic [ref=e209]: 6분 전
            - generic [ref=e210]: ·PR
        - generic [ref=e211] [cursor=pointer]:
          - generic [ref=e212]:
            - generic [ref=e213]: "qa-bulk #506"
            - generic [ref=e214]: 완료
          - generic "대량 세션 506" [ref=e215]
          - generic [ref=e216]:
            - generic [ref=e217]: 6분 전
            - generic [ref=e218]: ·PR
        - generic [ref=e219] [cursor=pointer]:
          - generic [ref=e220]:
            - generic [ref=e221]: "qa-boundary #9006"
            - generic [ref=e222]: 중단됨
          - generic [ref=e223]: (제목 없음)
          - generic [ref=e224]: 6분 전
        - generic [ref=e226] [cursor=pointer]:
          - generic [ref=e227]:
            - generic [ref=e228]: "qa-bulk #507"
            - generic [ref=e229]: 완료
          - generic "대량 세션 507" [ref=e230]
          - generic [ref=e231]: 7분 전
        - generic [ref=e233] [cursor=pointer]:
          - generic [ref=e234]:
            - generic [ref=e235]: "qa-bulk #7"
            - generic [ref=e236]: 완료
          - generic "대량 세션 7" [ref=e237]
          - generic [ref=e238]: 7분 전
        - generic [ref=e240] [cursor=pointer]:
          - generic [ref=e241]:
            - generic [ref=e242]: "qa-bulk #8"
            - generic [ref=e243]: 완료
          - generic "대량 세션 8" [ref=e244]
          - generic [ref=e245]:
            - generic [ref=e246]: 8분 전
            - generic [ref=e247]: ·PR
        - generic [ref=e248] [cursor=pointer]:
          - generic [ref=e249]:
            - generic [ref=e250]: "qa-bulk #508"
            - generic [ref=e251]: 완료
          - generic "대량 세션 508" [ref=e252]
          - generic [ref=e253]: 8분 전
        - generic [ref=e255] [cursor=pointer]:
          - generic [ref=e256]:
            - generic [ref=e257]: "qa-bulk #509"
            - generic [ref=e258]: 완료
          - generic "대량 세션 509" [ref=e259]
          - generic [ref=e260]:
            - generic [ref=e261]: 9분 전
            - generic [ref=e262]: ·PR
        - generic [ref=e263] [cursor=pointer]:
          - generic [ref=e264]:
            - generic [ref=e265]: "qa-bulk #9"
            - generic [ref=e266]: 완료
          - generic "대량 세션 9" [ref=e267]
          - generic [ref=e268]:
            - generic [ref=e269]: 9분 전
            - generic [ref=e270]: ·PR
        - generic [ref=e271] [cursor=pointer]:
          - generic [ref=e272]:
            - generic [ref=e273]: "qa-bulk #510"
            - generic [ref=e274]: 완료
          - generic "대량 세션 510" [ref=e275]
          - generic [ref=e276]:
            - generic [ref=e277]: 10분 전
            - generic [ref=e278]: ·PR
        - generic [ref=e279] [cursor=pointer]:
          - generic [ref=e280]:
            - generic [ref=e281]: "qa-bulk #10"
            - generic [ref=e282]: 완료
          - generic "대량 세션 10" [ref=e283]
          - generic [ref=e284]:
            - generic [ref=e285]: 10분 전
            - generic [ref=e286]: ·PR
        - generic [ref=e287] [cursor=pointer]:
          - generic [ref=e288]:
            - generic [ref=e289]: "qa-bulk #11"
            - generic [ref=e290]: 완료
          - generic "대량 세션 11" [ref=e291]
          - generic [ref=e292]:
            - generic [ref=e293]: 11분 전
            - generic [ref=e294]: ·PR
        - generic [ref=e295] [cursor=pointer]:
          - generic [ref=e296]:
            - generic [ref=e297]: "qa-bulk #511"
            - generic [ref=e298]: 완료
          - generic "대량 세션 511" [ref=e299]
          - generic [ref=e300]: 11분 전
        - generic [ref=e302] [cursor=pointer]:
          - generic [ref=e303]:
            - generic [ref=e304]: "qa-bulk #12"
            - generic [ref=e305]: 완료
          - generic "대량 세션 12" [ref=e306]
          - generic [ref=e307]: 12분 전
        - generic [ref=e309] [cursor=pointer]:
          - generic [ref=e310]:
            - generic [ref=e311]: "qa-bulk #512"
            - generic [ref=e312]: 완료
          - generic "대량 세션 512" [ref=e313]
          - generic [ref=e314]:
            - generic [ref=e315]: 12분 전
            - generic [ref=e316]: ·PR
        - generic [ref=e317] [cursor=pointer]:
          - generic [ref=e318]:
            - generic [ref=e319]: "qa-bulk #513"
            - generic [ref=e320]: 완료
          - generic "대량 세션 513" [ref=e321]
          - generic [ref=e322]:
            - generic [ref=e323]: 13분 전
            - generic [ref=e324]: ·PR
        - generic [ref=e325] [cursor=pointer]:
          - generic [ref=e326]:
            - generic [ref=e327]: "qa-bulk #13"
            - generic [ref=e328]: 완료
          - generic "대량 세션 13" [ref=e329]
          - generic [ref=e330]: 13분 전
        - generic [ref=e332] [cursor=pointer]:
          - generic [ref=e333]:
            - generic [ref=e334]: "qa-bulk #14"
            - generic [ref=e335]: 완료
          - generic "대량 세션 14" [ref=e336]
          - generic [ref=e337]:
            - generic [ref=e338]: 14분 전
            - generic [ref=e339]: ·PR
        - generic [ref=e340] [cursor=pointer]:
          - generic [ref=e341]:
            - generic [ref=e342]: "qa-bulk #514"
            - generic [ref=e343]: 완료
          - generic "대량 세션 514" [ref=e344]
          - generic [ref=e345]:
            - generic [ref=e346]: 14분 전
            - generic [ref=e347]: ·PR
        - generic [ref=e348] [cursor=pointer]:
          - generic [ref=e349]:
            - generic [ref=e350]: "qa-bulk #15"
            - generic [ref=e351]: 완료
          - generic "대량 세션 15" [ref=e352]
          - generic [ref=e353]:
            - generic [ref=e354]: 15분 전
            - generic [ref=e355]: ·PR
        - generic [ref=e356] [cursor=pointer]:
          - generic [ref=e357]:
            - generic [ref=e358]: "qa-bulk #515"
            - generic [ref=e359]: 완료
          - generic "대량 세션 515" [ref=e360]
          - generic [ref=e361]: 15분 전
        - generic [ref=e363] [cursor=pointer]:
          - generic [ref=e364]:
            - generic [ref=e365]: "qa-bulk #16"
            - generic [ref=e366]: 완료
          - generic "대량 세션 16" [ref=e367]
          - generic [ref=e368]: 16분 전
        - generic [ref=e370] [cursor=pointer]:
          - generic [ref=e371]:
            - generic [ref=e372]: "qa-bulk #516"
            - generic [ref=e373]: 완료
          - generic "대량 세션 516" [ref=e374]
          - generic [ref=e375]: 16분 전
        - generic [ref=e377] [cursor=pointer]:
          - generic [ref=e378]:
            - generic [ref=e379]: "qa-bulk #17"
            - generic [ref=e380]: 완료
          - generic "대량 세션 17" [ref=e381]
          - generic [ref=e382]: 17분 전
        - generic [ref=e384] [cursor=pointer]:
          - generic [ref=e385]:
            - generic [ref=e386]: "qa-bulk #517"
            - generic [ref=e387]: 완료
          - generic "대량 세션 517" [ref=e388]
          - generic [ref=e389]: 17분 전
        - generic [ref=e391] [cursor=pointer]:
          - generic [ref=e392]:
            - generic [ref=e393]: "qa-bulk #18"
            - generic [ref=e394]: 완료
          - generic "대량 세션 18" [ref=e395]
          - generic [ref=e396]: 18분 전
        - generic [ref=e398] [cursor=pointer]:
          - generic [ref=e399]:
            - generic [ref=e400]: "qa-bulk #518"
            - generic [ref=e401]: 완료
          - generic "대량 세션 518" [ref=e402]
          - generic [ref=e403]: 18분 전
        - generic [ref=e405] [cursor=pointer]:
          - generic [ref=e406]:
            - generic [ref=e407]: "qa-bulk #519"
            - generic [ref=e408]: 완료
          - generic "대량 세션 519" [ref=e409]
          - generic [ref=e410]:
            - generic [ref=e411]: 19분 전
            - generic [ref=e412]: ·PR
        - generic [ref=e413] [cursor=pointer]:
          - generic [ref=e414]:
            - generic [ref=e415]: "qa-bulk #19"
            - generic [ref=e416]: 완료
          - generic "대량 세션 19" [ref=e417]
          - generic [ref=e418]:
            - generic [ref=e419]: 19분 전
            - generic [ref=e420]: ·PR
        - generic [ref=e421] [cursor=pointer]:
          - generic [ref=e422]:
            - generic [ref=e423]: "qa-bulk #520"
            - generic [ref=e424]: 완료
          - generic "대량 세션 520" [ref=e425]
          - generic [ref=e426]: 20분 전
        - generic [ref=e428] [cursor=pointer]:
          - generic [ref=e429]:
            - generic [ref=e430]: "qa-bulk #20"
            - generic [ref=e431]: 완료
          - generic "대량 세션 20" [ref=e432]
          - generic [ref=e433]: 20분 전
        - generic [ref=e435] [cursor=pointer]:
          - generic [ref=e436]:
            - generic [ref=e437]: "qa-bulk #21"
            - generic [ref=e438]: 완료
          - generic "대량 세션 21" [ref=e439]
          - generic [ref=e440]: 21분 전
        - generic [ref=e442] [cursor=pointer]:
          - generic [ref=e443]:
            - generic [ref=e444]: "qa-bulk #521"
            - generic [ref=e445]: 완료
          - generic "대량 세션 521" [ref=e446]
          - generic [ref=e447]: 21분 전
        - generic [ref=e449] [cursor=pointer]:
          - generic [ref=e450]:
            - generic [ref=e451]: "qa-bulk #22"
            - generic [ref=e452]: 완료
          - generic "대량 세션 22" [ref=e453]
          - generic [ref=e454]: 22분 전
        - generic [ref=e456] [cursor=pointer]:
          - generic [ref=e457]:
            - generic [ref=e458]: "qa-bulk #522"
            - generic [ref=e459]: 완료
          - generic "대량 세션 522" [ref=e460]
          - generic [ref=e461]: 22분 전
        - generic [ref=e463] [cursor=pointer]:
          - generic [ref=e464]:
            - generic [ref=e465]: "qa-bulk #23"
            - generic [ref=e466]: 완료
          - generic "대량 세션 23" [ref=e467]
          - generic [ref=e468]: 23분 전
        - generic [ref=e470] [cursor=pointer]:
          - generic [ref=e471]:
            - generic [ref=e472]: "qa-bulk #523"
            - generic [ref=e473]: 완료
          - generic "대량 세션 523" [ref=e474]
          - generic [ref=e475]:
            - generic [ref=e476]: 23분 전
            - generic [ref=e477]: ·PR
        - generic [ref=e478] [cursor=pointer]:
          - generic [ref=e479]:
            - generic [ref=e480]: "qa-bulk #524"
            - generic [ref=e481]: 완료
          - generic "대량 세션 524" [ref=e482]
          - generic [ref=e483]:
            - generic [ref=e484]: 24분 전
            - generic [ref=e485]: ·PR
        - generic [ref=e486] [cursor=pointer]:
          - generic [ref=e487]:
            - generic [ref=e488]: "qa-bulk #24"
            - generic [ref=e489]: 완료
          - generic "대량 세션 24" [ref=e490]
          - generic [ref=e491]:
            - generic [ref=e492]: 24분 전
            - generic [ref=e493]: ·PR
        - generic [ref=e494] [cursor=pointer]:
          - generic [ref=e495]:
            - generic [ref=e496]: "qa-bulk #525"
            - generic [ref=e497]: 완료
          - generic "대량 세션 525" [ref=e498]
          - generic [ref=e499]: 25분 전
        - generic [ref=e501] [cursor=pointer]:
          - generic [ref=e502]:
            - generic [ref=e503]: "qa-bulk #25"
            - generic [ref=e504]: 완료
          - generic "대량 세션 25" [ref=e505]
          - generic [ref=e506]:
            - generic [ref=e507]: 25분 전
            - generic [ref=e508]: ·PR
        - generic [ref=e509] [cursor=pointer]:
          - generic [ref=e510]:
            - generic [ref=e511]: "qa-bulk #526"
            - generic [ref=e512]: 완료
          - generic "대량 세션 526" [ref=e513]
          - generic [ref=e514]: 26분 전
        - generic [ref=e516] [cursor=pointer]:
          - generic [ref=e517]:
            - generic [ref=e518]: "qa-bulk #26"
            - generic [ref=e519]: 완료
          - generic "대량 세션 26" [ref=e520]
          - generic [ref=e521]:
            - generic [ref=e522]: 26분 전
            - generic [ref=e523]: ·PR
        - generic [ref=e524] [cursor=pointer]:
          - generic [ref=e525]:
            - generic [ref=e526]: "qa-bulk #527"
            - generic [ref=e527]: 완료
          - generic "대량 세션 527" [ref=e528]
          - generic [ref=e529]: 27분 전
        - generic [ref=e531] [cursor=pointer]:
          - generic [ref=e532]:
            - generic [ref=e533]: "qa-bulk #27"
            - generic [ref=e534]: 완료
          - generic "대량 세션 27" [ref=e535]
          - generic [ref=e536]:
            - generic [ref=e537]: 27분 전
            - generic [ref=e538]: ·PR
        - generic [ref=e539] [cursor=pointer]:
          - generic [ref=e540]:
            - generic [ref=e541]: "qa-bulk #528"
            - generic [ref=e542]: 완료
          - generic "대량 세션 528" [ref=e543]
          - generic [ref=e544]:
            - generic [ref=e545]: 28분 전
            - generic [ref=e546]: ·PR
        - generic [ref=e547] [cursor=pointer]:
          - generic [ref=e548]:
            - generic [ref=e549]: "qa-bulk #28"
            - generic [ref=e550]: 완료
          - generic "대량 세션 28" [ref=e551]
          - generic [ref=e552]:
            - generic [ref=e553]: 28분 전
            - generic [ref=e554]: ·PR
        - generic [ref=e555] [cursor=pointer]:
          - generic [ref=e556]:
            - generic [ref=e557]: "qa-bulk #529"
            - generic [ref=e558]: 완료
          - generic "대량 세션 529" [ref=e559]
          - generic [ref=e560]:
            - generic [ref=e561]: 29분 전
            - generic [ref=e562]: ·PR
        - generic [ref=e563] [cursor=pointer]:
          - generic [ref=e564]:
            - generic [ref=e565]: "qa-bulk #29"
            - generic [ref=e566]: 완료
          - generic "대량 세션 29" [ref=e567]
          - generic [ref=e568]: 29분 전
        - generic [ref=e570] [cursor=pointer]:
          - generic [ref=e571]:
            - generic [ref=e572]: "qa-bulk #530"
            - generic [ref=e573]: 완료
          - generic "대량 세션 530" [ref=e574]
          - generic [ref=e575]: 30분 전
        - generic [ref=e577] [cursor=pointer]:
          - generic [ref=e578]:
            - generic [ref=e579]: "qa-bulk #30"
            - generic [ref=e580]: 완료
          - generic "대량 세션 30" [ref=e581]
          - generic [ref=e582]: 30분 전
        - generic [ref=e584] [cursor=pointer]:
          - generic [ref=e585]:
            - generic [ref=e586]: "qa-bulk #531"
            - generic [ref=e587]: 완료
          - generic "대량 세션 531" [ref=e588]
          - generic [ref=e589]:
            - generic [ref=e590]: 31분 전
            - generic [ref=e591]: ·PR
        - generic [ref=e592] [cursor=pointer]:
          - generic [ref=e593]:
            - generic [ref=e594]: "qa-bulk #31"
            - generic [ref=e595]: 완료
          - generic "대량 세션 31" [ref=e596]
          - generic [ref=e597]:
            - generic [ref=e598]: 31분 전
            - generic [ref=e599]: ·PR
        - generic [ref=e600] [cursor=pointer]:
          - generic [ref=e601]:
            - generic [ref=e602]: "qa-bulk #532"
            - generic [ref=e603]: 완료
          - generic "대량 세션 532" [ref=e604]
          - generic [ref=e605]: 32분 전
        - generic [ref=e607] [cursor=pointer]:
          - generic [ref=e608]:
            - generic [ref=e609]: "qa-bulk #32"
            - generic [ref=e610]: 완료
          - generic "대량 세션 32" [ref=e611]
          - generic [ref=e612]: 32분 전
        - generic [ref=e614] [cursor=pointer]:
          - generic [ref=e615]:
            - generic [ref=e616]: "qa-bulk #533"
            - generic [ref=e617]: 완료
          - generic "대량 세션 533" [ref=e618]
          - generic [ref=e619]: 33분 전
        - generic [ref=e621] [cursor=pointer]:
          - generic [ref=e622]:
            - generic [ref=e623]: "qa-bulk #33"
            - generic [ref=e624]: 완료
          - generic "대량 세션 33" [ref=e625]
          - generic [ref=e626]:
            - generic [ref=e627]: 33분 전
            - generic [ref=e628]: ·PR
        - generic [ref=e629] [cursor=pointer]:
          - generic [ref=e630]:
            - generic [ref=e631]: "qa-bulk #534"
            - generic [ref=e632]: 완료
          - generic "대량 세션 534" [ref=e633]
          - generic [ref=e634]: 34분 전
        - generic [ref=e636] [cursor=pointer]:
          - generic [ref=e637]:
            - generic [ref=e638]: "qa-bulk #34"
            - generic [ref=e639]: 완료
          - generic "대량 세션 34" [ref=e640]
          - generic [ref=e641]: 34분 전
        - generic [ref=e643] [cursor=pointer]:
          - generic [ref=e644]:
            - generic [ref=e645]: "qa-bulk #35"
            - generic [ref=e646]: 완료
          - generic "대량 세션 35" [ref=e647]
          - generic [ref=e648]:
            - generic [ref=e649]: 35분 전
            - generic [ref=e650]: ·PR
        - generic [ref=e651] [cursor=pointer]:
          - generic [ref=e652]:
            - generic [ref=e653]: "qa-bulk #535"
            - generic [ref=e654]: 완료
          - generic "대량 세션 535" [ref=e655]
          - generic [ref=e656]:
            - generic [ref=e657]: 35분 전
            - generic [ref=e658]: ·PR
        - generic [ref=e659] [cursor=pointer]:
          - generic [ref=e660]:
            - generic [ref=e661]: "qa-bulk #36"
            - generic [ref=e662]: 완료
          - generic "대량 세션 36" [ref=e663]
          - generic [ref=e664]:
            - generic [ref=e665]: 36분 전
            - generic [ref=e666]: ·PR
        - generic [ref=e667] [cursor=pointer]:
          - generic [ref=e668]:
            - generic [ref=e669]: "qa-bulk #536"
            - generic [ref=e670]: 완료
          - generic "대량 세션 536" [ref=e671]
          - generic [ref=e672]:
            - generic [ref=e673]: 36분 전
            - generic [ref=e674]: ·PR
        - generic [ref=e675] [cursor=pointer]:
          - generic [ref=e676]:
            - generic [ref=e677]: "qa-bulk #37"
            - generic [ref=e678]: 완료
          - generic "대량 세션 37" [ref=e679]
          - generic [ref=e680]:
            - generic [ref=e681]: 37분 전
            - generic [ref=e682]: ·PR
    - main [ref=e683]:
      - generic [ref=e684]:
        - generic [ref=e685]:
          - generic [ref=e686]:
            - generic [ref=e687]: qa-group/qa-sample
            - generic [ref=e688]: "이슈 #9002"
            - generic [ref=e689]: 리뷰 확인 대기
          - heading "변경 확인 대기 이슈 PR 있음" [level=1] [ref=e690]
          - generic [ref=e691]:
            - link "이슈" [ref=e692] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/issues/9002
            - link [ref=e695] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/tree/fix/9002
              - code [ref=e701]: fix/9002
            - link "Pull Request" [ref=e702] [cursor=pointer]:
              - /url: http://127.0.0.1:9/qa-group/qa-sample/pull/9002
          - generic [ref=e705]:
            - generic [ref=e706]:
              - generic [ref=e707]: 경과
              - generic [ref=e708]: 48s
            - generic [ref=e709]:
              - generic [ref=e710]: 피드백
              - generic [ref=e711]: 1회
            - generic [ref=e712]:
              - generic [ref=e713]: Claude 실행
              - generic [ref=e714]: 0회
            - generic [ref=e715]:
              - generic [ref=e716]: 도구 호출
              - generic [ref=e717]: 1회
            - generic "입력(캐시 포함) ↑ · 출력 ↓" [ref=e718]:
              - generic [ref=e719]: 토큰
              - generic [ref=e720]: —
            - generic [ref=e721]:
              - generic [ref=e722]: 시작
              - generic [ref=e723]: 12. 01. 08:55
        - generic [ref=e724]:
          - generic [ref=e725]:
            - generic [ref=e727]:
              - generic [ref=e728]: ✓
              - generic [ref=e729]: 분석
            - generic [ref=e731]:
              - generic [ref=e732]: ✓
              - generic [ref=e733]: 설계 확인
            - generic [ref=e735]:
              - generic [ref=e736]: ✓
              - generic [ref=e737]: 코드 수정
            - generic [ref=e739]:
              - generic [ref=e740]: ✓
              - generic [ref=e741]: 검증
            - generic [ref=e743]:
              - generic [ref=e744]: "5"
              - generic [ref=e745]: 리뷰 확인
            - generic [ref=e747]:
              - generic [ref=e748]: "6"
              - generic [ref=e749]: 푸시 · PR
            - generic [ref=e751]:
              - generic [ref=e752]: "7"
              - generic [ref=e753]: 완료
          - generic "opus — 리뷰 확인 대기" [ref=e755]:
            - img [aria-hidden] [ref=e756]:
              - generic [ref=e768]: z
        - generic [ref=e770]:
          - generic [ref=e776]:
            - text: 변경 내용을 확인해 주세요. 「진행」이면 이슈 브랜치(
            - code [ref=e777]: fix/이슈번호
            - text: 등)로 커밋·푸시하고 Draft PR을 만듭니다. 입력칸에 글을 쓴 채 「진행」을 누르면 푸시하지 않고 그 내용부터 반영합니다. 피드백을 보내면 추가 수정하고, 「검증」「재검증」이라고만 보내면 수정 없이 검증만 다시 돌립니다.
          - textbox "피드백을 쓰면 설계/수정에 반영됩니다. Enter 보내기 · Shift+Enter 줄바꿈" [ref=e778]
          - generic [ref=e779]:
            - button "진행" [ref=e780] [cursor=pointer]
            - button "피드백 보내기 ⏎" [ref=e783] [cursor=pointer]:
              - text: 피드백 보내기
              - generic [ref=e786]: ⏎
            - button "중단" [ref=e787] [cursor=pointer]
            - generic [ref=e790]: "동시 진행 중: 자기방에서는 「repo#1 진행」처럼 대상을 앞에 붙여 답합니다"
        - tablist [ref=e791]:
          - button "활동 로그 10" [ref=e792] [cursor=pointer]:
            - text: 활동 로그
            - generic [ref=e793]: "10"
          - button "설계안" [ref=e794] [cursor=pointer]
          - button "변경 요약" [ref=e795] [cursor=pointer]
          - button "검증" [ref=e796] [cursor=pointer]
          - button "Diff" [ref=e797] [cursor=pointer]
          - button "서브 에이전트" [ref=e798] [cursor=pointer]
          - button "타임라인 7" [ref=e799] [cursor=pointer]:
            - text: 타임라인
            - generic [ref=e800]: "7"
        - generic [ref=e802]:
          - generic [ref=e803]:
            - generic [ref=e804]: 파일 12개
            - generic [ref=e805]: "+2025"
            - generic [ref=e806]: −10
            - textbox "파일 이름으로 거르기" [ref=e807]
            - button "모두 펼치기" [ref=e808] [cursor=pointer]
            - button "모두 접기" [ref=e809] [cursor=pointer]
          - generic [ref=e810]:
            - group [ref=e811]:
              - generic "▾ Demo.javasrc/main/java/demo/ +7 −2" [active] [ref=e812] [cursor=pointer]:
                - text: ▾
                - generic "src/main/java/demo/Demo.java" [ref=e813]: Demo.javasrc/main/java/demo/
                - generic [ref=e814]:
                  - generic [ref=e815]: "+7"
                  - generic [ref=e816]: −2
              - generic [ref=e818]:
                - generic [ref=e819]: "@@ -10,12 +10,14 @@ class Demo"
                - generic [ref=e820]:
                  - generic [ref=e821]: "10"
                  - generic [ref=e822]: "10"
                  - text: "public class Demo {"
                - generic [ref=e823]:
                  - generic [ref=e824]: "11"
                  - generic [ref=e825]: "11"
                  - text: /* block comment starts here
                - generic [ref=e826]:
                  - generic [ref=e827]: "12"
                  - generic [ref=e828]: "12"
                  - text: "* middle line one"
                - generic [ref=e829]:
                  - generic [ref=e830]: "13"
                  - generic [ref=e831]: "13"
                  - text: "* middle line two */"
                - generic [ref=e832]:
                  - generic [ref=e833]: "14"
                  - text: "- int old = 1;"
                - generic [ref=e834]:
                  - generic [ref=e835]: "14"
                  - text: + String text = "hello";
                - generic [ref=e836]:
                  - generic [ref=e837]: "15"
                  - text: + int count = 42;
                - generic [ref=e838]:
                  - generic [ref=e839]: "15"
                  - generic [ref=e840]: "16"
                  - text: // tail comment
                - generic [ref=e841]:
                  - generic [ref=e842]: "17"
                  - text: + String block = """
                - generic [ref=e843]:
                  - generic [ref=e844]: "18"
                  - text: + multi line text
                - generic [ref=e845]:
                  - generic [ref=e846]: "19"
                  - text: + """;
                - generic [ref=e847]:
                  - generic [ref=e848]: "20"
                  - text: + String longLine = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
                - generic [ref=e849]:
                  - generic [ref=e850]: "16"
                  - generic [ref=e851]: "21"
                  - text: "public static void main(String[] args) {"
                - generic [ref=e852]:
                  - generic [ref=e853]: "17"
                  - text: "- return;"
                - generic [ref=e854]:
                  - generic [ref=e855]: "22"
                  - text: + System.out.println(true);
                - generic [ref=e856]:
                  - generic [ref=e857]: "18"
                  - generic [ref=e858]: "23"
                  - text: "}"
            - group [ref=e859]:
              - generic "▸ app.tsweb/ +2 −1" [ref=e860] [cursor=pointer]:
                - text: ▸
                - generic "web/app.ts" [ref=e861]: app.tsweb/
                - generic [ref=e862]:
                  - generic [ref=e863]: "+2"
                  - generic [ref=e864]: −1
            - group [ref=e865]:
              - generic "▸ q.sqldb/ +1 −1" [ref=e866] [cursor=pointer]:
                - text: ▸
                - generic "db/q.sql" [ref=e867]: q.sqldb/
                - generic [ref=e868]:
                  - generic [ref=e869]: "+1"
                  - generic [ref=e870]: −1
            - group [ref=e871]:
              - generic "▸ app.ymlconf/ +2 −1" [ref=e872] [cursor=pointer]:
                - text: ▸
                - generic "conf/app.yml" [ref=e873]: app.ymlconf/
                - generic [ref=e874]:
                  - generic [ref=e875]: "+2"
                  - generic [ref=e876]: −1
            - group [ref=e877]:
              - generic "▸ s.cssweb/ +2 −1" [ref=e878] [cursor=pointer]:
                - text: ▸
                - generic "web/s.css" [ref=e879]: s.cssweb/
                - generic [ref=e880]:
                  - generic [ref=e881]: "+2"
                  - generic [ref=e882]: −1
            - group [ref=e883]:
              - generic "▸ readme.mddocs/ +2 −1" [ref=e884] [cursor=pointer]:
                - text: ▸
                - generic "docs/readme.md" [ref=e885]: readme.mddocs/
                - generic [ref=e886]:
                  - generic [ref=e887]: "+2"
                  - generic [ref=e888]: −1
            - group [ref=e889]:
              - generic "▸ View.tsxweb/ +2 −1" [ref=e890] [cursor=pointer]:
                - text: ▸
                - generic "web/View.tsx" [ref=e891]: View.tsxweb/
                - generic [ref=e892]:
                  - generic [ref=e893]: "+2"
                  - generic [ref=e894]: −1
            - group [ref=e895]:
              - generic "▸ page.htmlweb/ +2" [ref=e896] [cursor=pointer]:
                - text: ▸
                - generic "web/page.html" [ref=e897]: page.htmlweb/
                - generic [ref=e898]: "+2"
            - group [ref=e900]:
              - generic "▸ Makefile +1 −1" [ref=e901] [cursor=pointer]:
                - text: ▸
                - generic "Makefile" [ref=e902]
                - generic [ref=e903]:
                  - generic [ref=e904]: "+1"
                  - generic [ref=e905]: −1
            - group [ref=e906]:
              - generic "▸ blob.xyzdata/ +1 −1" [ref=e907] [cursor=pointer]:
                - text: ▸
                - generic "data/blob.xyz" [ref=e908]: blob.xyzdata/
                - generic [ref=e909]:
                  - generic [ref=e910]: "+1"
                  - generic [ref=e911]: −1
            - group [ref=e912]:
              - generic "▸ Big.javagen/ 신규 +2000" [ref=e913] [cursor=pointer]:
                - text: ▸
                - generic "gen/Big.java" [ref=e914]: Big.javagen/
                - generic [ref=e915]: 신규
                - generic [ref=e916]: "+2000"
            - group [ref=e918]:
              - generic "▸ evil.jsweb/ +3" [ref=e919] [cursor=pointer]:
                - text: ▸
                - generic "web/evil.js" [ref=e920]: evil.jsweb/
                - generic [ref=e921]: "+3"
    - generic "끌어서 폭 조절 · 더블클릭하면 기본 폭" [ref=e923]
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
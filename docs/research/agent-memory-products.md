# 에이전트의 기억이 되는 개인 기록 공간 조사: Notion · Obsidian · Basic Memory · Mem0 · Supermemory · MCP

- 조사 날짜: **2026-12-30**. 아래 모든 출처는 이 날 직접 열어 읽었다. 출처 옆에 다른 날짜가 있으면 그 페이지가 적은 게시일이나 갱신일이다.
- 질문: "개인 기록 공간을 에이전트의 기억으로 쓰게 하는 제품은 지금 무엇을 주는가." 다섯으로 나눴다.
  1. Notion은 에이전트에게 무엇을 주는가.
  2. Obsidian은 어떤가.
  3. 같은 자리를 노리는 다른 제품은 무엇을 주인의 것으로 남기는가.
  4. 원격 MCP 서버와 로컬 MCP 서버는 인증과 쓰임에서 무엇이 다른가.
  5. 이 제품들은 에이전트 접근에 돈을 어떻게 받는가.
- 왜 조사했나: [ADR 0038](../adr/0038-artisan-is-a-solo-creators-workroom.md)과 [사업 방향](../business.md)은 "2026-12-29에 Notion 커넥터의 도구 설명에서 Notion이 에이전트에게 메모리, 스킬, 사용자 지시문을 준다는 것을 보았다. 따로 조사하지는 않았다"고만 적었다. 이 문서가 그 빈칸을 채운다. 두 문서는 2026-12-30 기준 `docs/product-direction` 브랜치에 있고 `main`에는 아직 없다.
- 범위: 근거는 1차 자료만 썼다. 공식 문서, 공식 도움말, 공식 요금 페이지, 공식 저장소(README, LICENSE, 릴리스), MCP 명세다. 블로그 요약이나 기억으로 쓴 문장은 없다.
- 방법: Notion, Obsidian, 다른 제품 셋, MCP 네 갈래로 나눠 읽었다. 요금, 요금제 조건, 라이선스, 별 수, 따옴표로 옮긴 원문은 받아 둔 원문 사본이나 공식 API로 한 번 더 맞춰 보았다. 계정을 만들거나 로그인하지 않았다.
- 표기
  - 각 항목 끝의 `[출처]`가 근거다. 따옴표 안의 영문은 그 페이지의 원문 조각이다.
  - **(판단)**은 읽은 사실에서 끌어낸 해석이다. 출처가 그렇게 말한 것이 아니다.
  - **(관찰)**은 문서가 아니라 이 조사 세션에 붙어 있던 커넥터가 보낸 도구 설명에서 본 것이다.
  - 읽지 못했거나 찾지 못한 것은 [확인하지 못한 것](#확인하지-못한-것)에 모았다.
- 값은 미국 달러다.

## 한눈에

1. **Notion은 메모리와 스킬을 바깥 에이전트에게도 준다.** 호스팅된 원격 MCP 서버(`https://mcp.notion.com/mcp`)는 모든 요금제에서 되고 따로 값을 받지 않는다. OAuth로 연결한 Claude, ChatGPT, Cursor 같은 다른 회사의 에이전트가 Notion Agent와 같은 메모리(개인 Memories 데이터베이스와 About 페이지)를 읽고 쓰고, 같은 스킬(Agent Skills의 `SKILL.md`와 호환되는 Notion 페이지)을 불러온다. 사용자 지시문은 Notion Agent에 항상 적용되지만, 바깥 에이전트에 전달된다고 적은 공식 문서는 찾지 못했다. 돈을 받는 곳은 Notion이 직접 돌리는 AI(Notion Agent, Custom Agents)이고 Business 이상이다.
2. **Obsidian은 MCP 서버가 아니라 파일과 스킬을 준다.** vault가 주인 컴퓨터의 Markdown 폴더라서, 파일에 닿는 에이전트는 MCP 없이 읽고 쓴다. 공식으로 나온 것은 CLI(앱이 켜져 있어야 한다), Headless(Sync 구독이 있어야 한다), 에이전트용 스킬 묶음이다. 공식 MCP 서버는 로드맵의 진행 중 항목이고, 지금 쓰이는 MCP 연결은 모두 커뮤니티가 만든 로컬 서버다. 그래서 웹과 모바일의 챗 앱이 vault에 닿는 공식 길은 아직 없다.
3. **다른 세 제품은 원본을 두는 곳이 갈린다.** Basic Memory는 주인 디스크의 Markdown이 원본이고(AGPL-3.0, 로컬 무료) 클라우드가 호스팅된 MCP와 공개 링크를 판다. Mem0와 Supermemory는 회사 서버의 메모리 레코드가 원본이고 파일이 아니다. 둘은 스스로 LLM을 불러 기억을 뽑는다.
4. **로컬 MCP 서버는 그 컴퓨터의 데스크톱 앱과 코딩 에이전트만 쓰고, 웹과 모바일의 챗 앱은 공개 HTTPS로 닿는 원격 서버만 쓴다.** 명세에서 인가는 OPTIONAL이지만 클라이언트마다 다르다. Claude의 커스텀 커넥터, Claude Code, VS Code는 정적 토큰 헤더로 붙는다. ChatGPT는 정적 API 키를 받지 않아서 인증을 걸려면 OAuth 인가 서버가 있어야 한다.
5. **다섯 제품 가운데 MCP 접근 자체에 값을 매긴 곳은 없다.** 돈을 받는 자리는 셋으로 갈린다. 제품이 직접 돌리는 AI(Notion), 호스팅과 동기화와 공개(Obsidian, Basic Memory), 넣고 찾는 양(Mem0, Supermemory)이다.

---

## (1) Notion: 메모리, 스킬, 지시문, MCP 서버

용어부터 적는다. Notion 문서는 MCP 연결을 둘로 나눈다. 사용자가 OAuth로 승인한 **user-backed connection**과, 관리자가 도구 목록을 골라 둔 **workspace-owned connection**(MCP 토큰)이다.

### 1.1 MCP 서버

- **호스팅된 원격 서버가 기본이다.** 주소는 `https://mcp.notion.com/mcp`, 전송은 Streamable HTTP다. 예전 SSE 주소(`https://mcp.notion.com/sse`)는 2027-02-23에 끝난다. 원격 HTTP를 지원하지 않는 클라이언트는 `npx -y mcp-remote https://mcp.notion.com/mcp`로 stdio 다리를 놓으라고 안내한다.
  [출처] https://developers.notion.com/guides/mcp/get-started-with-mcp.md , https://developers.notion.com/page/changelog.md (2026-11-11 항목)
- **인증은 OAuth 2.0 Authorization Code + PKCE가 기본이다.** 인증 없는 요청은 401과 `WWW-Authenticate`를 받고 거기서 protected resource metadata를 찾는다. 클라이언트 등록은 Client ID Metadata Document나 dynamic client registration을 쓴다. Business와 Enterprise는 워크스페이스 소유자가 만든 MCP 토큰(bearer)도 쓴다. Enterprise에 SAML SSO가 있으면 enterprise-managed authorization도 된다. 게스트는 연결할 수 없다.
  [출처] https://developers.notion.com/guides/mcp/build-mcp-client.md , https://developers.notion.com/guides/mcp/get-started-with-mcp.md , https://developers.notion.com/guides/mcp/enterprise-managed-authorization.md
- **연결된 에이전트는 사용자의 권한 그대로 읽고 고친다.** "MCP tools act with your full Notion permissions."
  [출처] https://www.notion.com/help/notion-mcp
- **공식 도구 표에는 68개가 있다.** 검색과 읽기, 페이지, 데이터베이스와 뷰, 댓글과 제안과 버전, 파일, 스킬 5개, 메모리 1개(`notion-memory-search`), Custom Agent 세션 10개, 캘린더 8개다. 실제로 보이는 도구는 연결 종류, 권한, 요금제에 따라 달라진다고 적는다. workspace-owned connection에는 메모리, 스킬 내려받기와 켜기, 세션, 캘린더 도구가 없다.
  [출처] https://developers.notion.com/guides/mcp/tools-faqs.md , https://developers.notion.com/guides/mcp/tools-search-reference.md
- **오픈소스 로컬 서버는 유지되지 않는다.** `makenotion/notion-mcp-server`(MIT)의 README 맨 위가 "no longer actively maintained or supported"라고 적고 원격 서버를 쓰라고 한다. 앞으로 저장소를 닫을 수 있다고도 적는다. 보관 상태는 아니고 마지막 push는 2026-12-18이다. 이 서버는 OAuth가 아니라 internal integration 토큰을 설정에 넣고, Notion API에서 파생한 기본 도구만 준다. README에 메모리, 스킬, 세션 도구는 없다.
  [출처] https://github.com/makenotion/notion-mcp-server (README) , https://api.github.com/repos/makenotion/notion-mcp-server
- **요청 한도는 일반 API 한도를 그대로 쓴다.** 연결당 Business와 Enterprise는 분당 600회, 그 밖의 요금제는 분당 180회다. 넘으면 429와 `Retry-After`를 받는다.
  [출처] https://developers.notion.com/guides/mcp/rate-limits.md , https://developers.notion.com/reference/request-limits.md

### 1.2 메모리

- **무엇인가.** AI 어시스턴트가 사용자의 선호, 정정, 결정을 Notion에 저장하고 다음 세션에서 다시 불러오는 기능이다. 저장하는 곳은 사용자 개인의 **Memories 데이터베이스**와 그것을 요약한 **About 페이지**다. 둘 다 첫 메모리를 저장할 때 생긴다. 항목의 `Type`은 `Profile`, `Preference`, `Work`, `People`, `Notes` 다섯이다.
  [출처] https://developers.notion.com/guides/mcp/tools-skills-agents.md , https://developers.notion.com/guides/mcp/tools-skills-agents-reference.md
- **메모리는 Notion 페이지다.** 그래서 주인이 Notion에서 읽고 고치고 지운다. 본인에게만 보인다.
  [출처] https://developers.notion.com/guides/mcp/tools-skills-agents.md
- **에이전트와 채팅하는 동안에만 생긴다.** "it doesn't build Memories from your other pages, comments, or connected apps"
  [출처] https://www.notion.com/help/view-your-notion-agent-memories
- **바깥 에이전트도 같은 메모리를 읽고 쓴다.** "An agent connected through the Notion MCP can create and read your Memories directly" 도움말은 Claude Code, ChatGPT, Codex를 예로 든다. 같은 계정에 연결된 클라이언트끼리 메모리를 함께 쓰지만, 다른 클라이언트의 대화 기록이 넘어오지는 않는다.
  [출처] https://www.notion.com/help/view-your-notion-agent-memories , https://developers.notion.com/guides/mcp/overview.md
- **MCP로는 이렇게 쓴다.** 찾기는 `notion-memory-search`, 읽기는 `notion-fetch`에 `id: "memory"`, 저장은 `notion-create-pages`에 `parent: "memory"`, 고치기는 `notion-update-page`다. user-backed connection에서만 되고, 사용자와 워크스페이스 양쪽에서 메모리가 켜져 있어야 보인다.
  [출처] https://developers.notion.com/guides/mcp/tools-skills-agents-reference.md
- **Custom Agent의 메모리는 따로다.** 에이전트마다 자기 메모리가 있고 기본은 꺼짐이다. "The agent doesn't share Memories with other Custom Agents."
  [출처] https://www.notion.com/help/custom-agents
- **에이전트의 내장 메모리를 대신하지 않는다.** Notion이 바깥 에이전트에게 주는 setup prompt는 Notion 메모리가 에이전트의 내장 메모리를 대체하지 않고 더한다고 설명하라고 적는다.
  [출처] https://developers.notion.com/prompts/setup.md (버전 0.0.7, 게시 2026-12-07)
- **언제 나왔나.** 개발자 changelog의 2026-10-06 항목이 MCP 메모리를 알린다. 제품 릴리스 노트는 2026-10-19에 "Memory sync is live today, with skills via MCP coming soon"이라고 적는다.
  [출처] https://developers.notion.com/page/changelog.md , https://www.notion.com/releases

### 1.3 스킬

- **무엇인가.** 반복하는 일의 지시문을 담은 Notion 페이지다. "A Notion Skill is a page of instructions your AI assistant can follow" 페이지이므로 권한, 버전 기록, 댓글이 그대로 붙는다. 한 번 쓰면 Notion Agent와 연결된 에이전트 양쪽에서 쓴다.
  [출처] https://developers.notion.com/guides/mcp/notion-skills.md , https://www.notion.com/help/create-and-manage-skills
- **형식은 Agent Skills 표준과 호환된다.** "Each skill's main `SKILL.md` file is a Notion page." 보조 파일은 페이지의 Files 속성에 붙는다. 올릴 때는 `tar.gz` 안에 `SKILL.md`가 있고 YAML frontmatter에 `name`과 `description`이 있어야 한다.
  [출처] https://developers.notion.com/guides/agent-skills/overview.md , https://developers.notion.com/guides/mcp/tools-skills-agents-reference.md
- **Notion 밖으로 나가는 길이 넷이다.**
  - 연결된 에이전트(MCP): 세션마다 켜 둔 스킬 목록을 불러와 읽는다. 고친 것이 바로 반영된다.
  - GitHub sync: 한 시간마다 GitHub 저장소로 복사한다(`makenotion/notion-skills-github-sync`).
  - 로컬로 내려받기: Notion 데스크톱 앱에서 `SKILL.md` 파일로 저장한다. Claude Code, Codex, Cursor, Gemini, Grok Build를 든다.
  - Agent Skills API(REST): `GET https://api.notion.com/v1/ai/plugins`로 목록을 보고 `tar.gz`로 받는다.
  [출처] https://www.notion.com/help/create-and-manage-skills , https://developers.notion.com/guides/agent-skills/overview.md
- **접근과 켜기는 다르다.** 접근은 페이지 공유로 정해지고 켜기는 개인 설정이다. 스킬마다 연결된 에이전트에서만 끌 수 있다. 워크스페이스 소유자는 기본 스킬을 전원이나 특정 그룹에 설치할 수 있다.
  [출처] https://www.notion.com/help/create-and-manage-skills
- **언제 나왔나.** 릴리스 노트 2026-09-15의 "Notion 3.7"이 스킬 라이브러리와 `SKILL.md` 내려받기를, 2026-10-13의 "Notion 3.8"이 Skills API를 알린다.
  [출처] https://www.notion.com/releases

### 1.4 사용자 지시문

- **무엇인가.** Notion Agent의 동작을 정하는 주인의 지침이고, 이것도 Notion 페이지다. 새로 만들면 "My Notion AI"라는 비공개 페이지가 열린다. 도움말의 비교표는 지시문을 "Always on for Notion Agent"로, 스킬을 부를 때 쓰는 것으로 가른다. 지시문은 주인이 직접 쓰고 메모리는 에이전트가 배워 가는 것이라고 구분한다. Custom Agent는 에이전트마다 자기 지시문을 가진다.
  [출처] https://www.notion.com/help/create-and-manage-skills , https://www.notion.com/help/notion-agent , https://www.notion.com/help/custom-agents
- **바깥 에이전트에 전달된다고 적은 공식 문서는 찾지 못했다.** 개발자 문서 전체 색인(`llms-full.txt`)에 Notion Agent의 지시문을 MCP로 돌려준다는 설명이 없다.
  [출처] https://developers.notion.com/llms-full.txt (문자열 검색 0건)
- **문서가 적는 길은 반대 방향이다.** setup prompt는 바깥 에이전트가 Notion에 비공개 Agent Operating Guide 페이지를 만들게 하고, 주인에게 1,500자 안쪽의 문구를 그 AI 앱 자체의 custom instructions 칸에 붙여 넣게 한다. 그 문구가 세션마다 가이드를 읽고 `notion-get-enabled-skills`로 스킬을 찾으라고 시킨다. 에이전트마다 한 번씩 따로 돌리라고 한다.
  [출처] https://developers.notion.com/prompts/setup.md , https://www.notion.com/help/notion-mcp
- **(관찰) 커넥터의 도구 설명은 지시문을 준다고 적는다.** 이 조사 세션에 붙어 있던 Notion 커넥터의 도구 목록에 `notion-get-context`가 있었다. 그 설명은 이 도구가 Notion AI가 이 사용자에게 따르는 custom instructions(본인 것과 워크스페이스 것), 켜 둔 스킬, 메모리(About 페이지와 일에 맞는 저장 메모리), 관련 페이지를 돌려준다고 적는다. ADR 0038이 "보았다"고 적은 것이 이것이다. 이 도구 이름은 공식 도구 표와 `llms-full.txt` 어디에도 없다. 주인의 워크스페이스를 건드리지 않으려고 도구를 불러 보지는 않았다. 그래서 실제로 무엇이 돌아오는지는 확인하지 못했다.

### 1.5 다른 회사의 에이전트

- **쓸 수 있다.** "Any AI app that supports the Model Context Protocol can connect to Notion." 문서는 정해진 허용 목록을 두지 않는다. 수동 설정 안내가 있는 클라이언트는 Codex, Claude Code, Cursor, fx, Hermes, Devin, Pi, VS Code, Antigravity다. 도움말은 흔히 쓰는 앱으로 Claude Desktop, Claude.ai, Cursor, ChatGPT를 든다.
  [출처] https://www.notion.com/help/notion-mcp , https://developers.notion.com/guides/mcp/get-started-with-mcp.md
- **Enterprise 관리자는 연결할 수 있는 MCP 클라이언트를 승인 목록으로 막을 수 있다.**
  [출처] https://www.notion.com/help/notion-mcp
- **Notion의 에이전트와 바깥 에이전트가 받는 것**

  | | Notion Agent | Custom Agent | MCP로 연결한 바깥 에이전트 |
  | --- | --- | --- | --- |
  | 요금제 | Business, Enterprise. Free와 Plus는 제한된 체험 | Business, Enterprise | 모든 요금제 |
  | AI 비용 | 좌석에 든 크레딧 | 소유자의 크레딧, 그 뒤 Notion credits | Notion 크레딧을 쓰지 않는다. 모델 값은 바깥 앱에 낸다 |
  | 지시문 | 지시문 페이지가 항상 적용 | 에이전트별 지시문 | 전달된다는 문서 없음([1.4](#14-사용자-지시문)) |
  | 메모리 | 개인 Memories와 About 페이지 | 에이전트별로 따로, 기본 꺼짐 | Notion Agent와 같은 개인 메모리를 읽고 쓴다 |
  | 스킬 | `/`로 부르거나 알아서 쓴다 | 도구로 더한다 | 세션마다 켜 둔 목록을 불러와 읽는다 |

  [출처] https://www.notion.com/help/notion-ai-faqs , https://www.notion.com/help/custom-agents , https://www.notion.com/help/view-your-notion-agent-memories , https://www.notion.com/help/create-and-manage-skills
- **바깥 에이전트가 Notion의 Custom Agent에게 일을 넘길 수도 있다.** `notion-search-agents`로 찾고 `notion-spawn-session`으로 세션을 연다. 이때는 Notion AI와 Custom Agents 접근이 필요하다.
  [출처] https://developers.notion.com/guides/mcp/tools-skills-agents.md
- **반대 방향도 있다.** 도움말에 "External Agents" 분류가 있고 "Use Claude agents in Notion (beta)" 같은 문서가 올라 있다. 제목만 확인했다.
  [출처] https://www.notion.com/help/category/external-agents

### 1.6 요금제

- **값(좌석당 월)**

  | 요금제 | 월 결제 | 연 결제 |
  | --- | --- | --- |
  | Free | $0 | $0 |
  | Plus | $12 | $10 |
  | Business | $24 | $20 |
  | Enterprise | 문의 | 문의 |

  접속 지역 때문에 요금 페이지가 원화로 떠서, 페이지의 통화 선택기를 USD로 바꿔 읽고 영문 페이지 HTML에 든 요금 데이터와 맞춰 보았다.
  [출처] https://www.notion.com/pricing
- **무엇이 어느 요금제에서 되나**

  | | Free | Plus | Business | Enterprise |
  | --- | --- | --- | --- | --- |
  | MCP 접속 | 됨 | 됨 | 됨 | 됨 |
  | MCP로 메모리 읽고 쓰기 | 됨 | 됨 | 됨 | 됨 |
  | Skills library(요금표 행) | ✓ | ✓ | ✓ | ✓ |
  | 요청 한도(분당) | 180 | 180 | 600 | 600 |
  | MCP 토큰(브라우저 없는 인증) | – | – | 됨 | 됨 |
  | "Advanced MCP tools"(요금표 행) | – | – | ✓ | ✓ |
  | Notion Agent | 체험 | 체험 | ✓ | ✓ |
  | Custom Agents | – | – | ✓ | ✓ |
  | 포함 크레딧(좌석당 월) | 체험 | 체험 | Standard 1,500, Select 500 | 문의 |

  근거가 된 문장은 "Notion MCP works on every plan."과 메모리의 "available on all plans through user-backed connections"다. "Advanced MCP tools"는 교차 데이터베이스 분석, 캘린더, 회의록, Enterprise Search, 더 높은 한도라고 적는다.
  [출처] https://developers.notion.com/guides/mcp/get-started-with-mcp.md , https://developers.notion.com/guides/mcp/tools-skills-agents.md , https://www.notion.com/pricing , https://www.notion.com/help/notion-ai-faqs
- **MCP 접속에는 값을 받지 않는다.** 크레딧 FAQ는 Notion Agent나 Custom Agent를 돌리지 않고 연결 앱이나 API를 쓰는 것만으로는 크레딧을 쓰지 않는다고 적는다. 연결 앱을 거쳐 Notion Agent나 Custom Agent를 돌리면 크레딧을 쓴다.
  [출처] https://www.notion.com/help/category/notion-credits
- **AI 사용량은 크레딧으로 받는다.** 포함 크레딧을 넘는 사용은 워크스페이스가 사는 Notion credits로 낸다. 1,000 크레딧에 월 단위 $10, 연 단위 $13이고 Business와 Enterprise만 살 수 있다. Notion의 추정으로 단순한 일은 약 5, 복잡한 일은 약 25 크레딧을 쓴다. 이 체계는 2026-10-19에 발표됐다.
  [출처] https://www.notion.com/help/what-are-notion-credits , https://www.notion.com/help/category/notion-credits , https://www.notion.com/blog/notion-ai-more-for-less

### 1.7 데이터가 있는 곳과 공개

- **모두 Notion 서버에 있다.** 메모리, 스킬, 지시문은 워크스페이스 안의 페이지다. Notion은 AWS에서 돌고 데이터는 기본으로 미국에 있다. 저장 지역을 고르는 것은 Enterprise만 된다. 백업 문서는 "Everything is stored in the cloud"라고 적는다.
  [출처] https://www.notion.com/help/data-residency , https://www.notion.com/help/back-up-your-data
- **내보내기는 되지만 되돌려 넣지 못한다.** 페이지와 워크스페이스 전체를 Markdown, CSV, HTML로 내보내는 것은 모든 요금제에서 된다. 콜아웃 블록은 Markdown에 맞는 것이 없어 HTML로 나온다. "You can’t instantly recreate your workspace by reuploading your exported workspace content." 자동 백업 예약은 없다고 FAQ가 적는다.
  [출처] https://www.notion.com/help/export-your-content , https://www.notion.com/help/back-up-your-data
- **Notion 제품을 직접 호스팅한다는 공식 문장은 찾지 못했다.** 된다는 문장도 안 된다는 문장도 없었다.
- **MCP로 나간 내용은 Notion 밖에 있다.** 보안 문서는 연결된 클라이언트가 받은 내용을 Notion 밖의 시스템으로 보낼 수 있다고 경고한다.
  [출처] https://developers.notion.com/guides/mcp/mcp-security-best-practices.md
- **페이지를 웹에 공개하는 기능이 있다(Notion Sites).** 페이지를 웹에 발행하고, `notion.site` 도메인 하나를 받고, 검색 엔진 노출을 켠다. 유료 요금제는 검색 최적화, 테마, Google Analytics가 더해지고, 자기 도메인은 추가 구매다. 값과 요금제별 범위는 이번에 읽지 않았다.
  [출처] https://www.notion.com/help/public-pages-and-web-publishing

---

## (2) Obsidian: 파일이 주인의 컴퓨터에 있다

### 2.1 Obsidian이 직접 내놓은 것

| 항목 | 누가 냈나 | 상태 |
| --- | --- | --- |
| Obsidian CLI(`obsidian` 명령) | 공식 | 나왔다. 로드맵에 2026년 2월, 1.12로 적혀 있다 |
| Obsidian Headless(`ob` 명령) | 공식 | open beta |
| Connectors와 Agent Skills(`obsidianmd/obsidian-skills`) | 공식 | 나왔다. 로드맵에 2026년 11월 "Skills"로 적혀 있다 |
| MCP 서버 | 공식은 아직 없다 | 로드맵의 "Active" 항목 |
| 앱 안의 AI 기능 | 찾지 못했다 | Web Clipper의 Interpreter만 주인이 넣은 모델을 쓴다 |
| Local REST API 플러그인과 여러 MCP 서버 | 커뮤니티 | [2.3](#23-널리-쓰이는-mcp-연결은-모두-커뮤니티가-만들었다) |

[출처] https://obsidian.md/roadmap/ , https://obsidian.md/help/cli , https://obsidian.md/help/headless , https://obsidian.md/help/connectors

- **CLI는 앱을 터미널에서 조종한다.** "Obsidian CLI requires the Obsidian app to be running." 파일 읽기와 쓰기, 검색, 속성, 일일 노트, Bases 조회, Sync와 Publish 명령이 있다. 제품 소개는 "Give agentic tools the ability to interact with your vault."라고 적는다.
  [출처] https://obsidian.md/help/cli , https://obsidian.md/cli
- **Headless는 앱 없이 도는 Sync와 Publish 클라이언트다.** 도움말이 드는 쓰임 가운데 하나가 "Give agentic tools access to a vault without access to your full computer."다. Sync 구독이 있어야 한다. "You must have an active Obsidian Sync subscription."
  [출처] https://obsidian.md/help/headless , https://obsidian.md/help/sync/headless
- **Connectors는 에이전트에게 Obsidian 쓰는 법을 가르치는 스킬 묶음이다.** "Connectors let you easily give agents access to Obsidian, while keeping total ownership of your data." 대상으로 Claude, ChatGPT, Antigravity, Cursor, GitHub Copilot, Grok Bot, Hermes, Kiro, Muse, OpenClaw, OpenCode를 든다. 스킬은 일곱이고 Agent Skills 규격을 따른다. 저장소는 조직 `obsidianmd` 아래에 있고 MIT, 별 60,281개다. `kepano/obsidian-skills` 주소도 지금은 이 조직 저장소로 응답한다.
  [출처] https://obsidian.md/help/connectors , https://github.com/obsidianmd/obsidian-skills , https://api.github.com/repos/kepano/obsidian-skills
- **이 공식 플러그인에는 MCP 서버가 없다.** "This plugin contains skills only, with no MCP server, hooks, or background processes." ChatGPT용 매니페스트는 "In the future we will add MCP so you can interact with your vault remotely"라고 적고 `requires_local_executor`를 `true`로 둔다.
  [출처] https://github.com/obsidianmd/obsidian-skills/blob/main/plugins/obsidian/README.md , https://github.com/obsidianmd/obsidian-skills/blob/main/plugins/obsidian/plugin.json
- **공식 MCP는 만드는 중이다.** 로드맵의 "Active"에 MCP 항목이 있고 대상을 "for agents that don’t support Obsidian CLI or Obsidian Headless"라고 적는다. 공식 조직의 공개 저장소 21개에 MCP 서버는 없고, 도움말 원문에 MCP라는 낱말이 없다.
  [출처] https://obsidian.md/roadmap/ , https://github.com/orgs/obsidianmd/repositories , https://github.com/obsidianmd/obsidian-help

### 2.2 파일이 주인의 컴퓨터에 있어서 달라지는 것

- **vault는 로컬 폴더의 Markdown 파일이다.** "A vault is a folder on your local file system, including any subfolders." 다른 편집기로 고쳐도 되고, 바깥에서 바뀐 것은 앱이 따라 읽는다. 소개 페이지는 "your data is stored on your device, inaccessible to us"라고 적는다.
  [출처] https://obsidian.md/help/data-storage , https://obsidian.md/about
- **파일에 닿는 에이전트는 MCP가 없어도 읽고 쓴다.** 도움말은 Markdown, Bases, Canvas 스킬이 파일 형식만 설명하므로 "they work in any agent that can read and write files in your vault"라고 적는다. 공식 스킬은 앱 없이 노트를 바꾸려면 파일을 직접 고치라고 안내한다. 터미널에서 도는 코딩 에이전트가 이 경우다.
  [출처] https://obsidian.md/help/connectors , https://github.com/obsidianmd/obsidian-skills/blob/main/plugins/obsidian/skills/obsidian-headless/SKILL.md
- **주인의 컴퓨터 밖에 있는 에이전트에게 공식 문서가 적는 길은 하나다.** 에이전트가 도는 환경에 Headless를 깔고, 거기서 Obsidian 계정으로 로그인해 vault를 그 환경의 폴더로 내려받는다. Sync 구독이 있어야 한다. 도움말은 "Muse runs in Meta's cloud, so the `obsidian-cli` skill doesn't work there."라는 예를 든다.
  [출처] https://obsidian.md/help/connectors , https://obsidian.md/help/sync/headless
- **Obsidian 서버가 에이전트에게 노트를 내주는 길은 공식 문서에 없다.** 호스팅된 MCP 끝점, 노트용 웹 API, 웹 앱 어느 것도 도움말 원문에서 찾지 못했다. 한편 Sync는 종단간 암호화가 기본이고 "no one — not even the Obsidian team — can access your notes"라고 적는다. 두 사실을 인과로 이은 공식 문장은 찾지 못했다.
  [출처] https://obsidian.md/help/sync/security , https://github.com/obsidianmd/obsidian-help
- **(판단) 그래서 웹과 모바일의 챗 앱은 지금 공식 길로는 Obsidian vault에 닿지 못한다.** [4.3](#43-클라이언트마다-닿는-곳이-다르다)에 적었듯 그 앱들은 공개 HTTPS의 원격 MCP 서버만 쓰는데, Obsidian에는 그런 서버가 아직 없다. 공식 매니페스트가 원격과 모바일을 MCP를 더한 뒤의 일로 적은 것과 맞는다.

### 2.3 널리 쓰이는 MCP 연결은 모두 커뮤니티가 만들었다

GitHub 별 수와 공식 커뮤니티 플러그인 통계의 내려받기 수로 골랐다. 두 수치는 얼마나 쓰이는지를 어림하는 값일 뿐이다.

| 도구 | vault에 닿는 길 | 전송 | 인증 | 앱이 켜져 있어야 하나 | 라이선스 | 별 |
| --- | --- | --- | --- | --- | --- | --- |
| `coddingtonbear/obsidian-local-rest-api`(플러그인) | 앱 안의 플러그인이 REST API와 MCP 서버를 낸다 | Streamable HTTP, `127.0.0.1` | API 키(Bearer) | 그렇다 | MIT | 3,338 |
| `MarkusPfundstein/mcp-obsidian` | 위 플러그인을 거친다 | stdio | 플러그인의 API 키 | 그렇다 | MIT | 4,596 |
| `bitbonsai/mcpvault` | 파일을 직접 읽고 쓴다 | stdio | 없음. vault 경로를 넘긴다 | 아니다 | MIT | 1,779 |
| `cyanheads/obsidian-mcp-server` | 위 플러그인을 거친다 | stdio 또는 HTTP | 플러그인의 API 키. MCP 쪽은 없음, jwt, oauth 가운데 고른다 | 그렇다 | Apache-2.0 | 737 |

[출처] https://github.com/coddingtonbear/obsidian-local-rest-api , https://github.com/MarkusPfundstein/mcp-obsidian , https://github.com/bitbonsai/mcpvault , https://github.com/cyanheads/obsidian-mcp-server

- **길이 둘로 갈린다.** 앱 안의 플러그인을 거치는 길은 앱이 켜져 있어야 한다. 파일을 직접 다루는 길은 앱도 플러그인도 필요 없다. "Obsidian does not need to be running, and no Obsidian plugin is required."
  [출처] https://github.com/bitbonsai/mcpvault/blob/main/README.md
- **네 가지 모두 주인의 컴퓨터에서 돈다.** 주소가 `127.0.0.1`이거나 로컬 stdio 프로세스다. Local REST API 플러그인은 내려받기 939,979회로 MCP 관련 플러그인 가운데 가장 많다.
  [출처] https://github.com/coddingtonbear/obsidian-local-rest-api/blob/main/README.md , https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugin-stats.json
- **공식 플러그인 목록에 올랐다고 공식 제품은 아니다.** 목록의 12,476개 가운데 MCP와 닿는 것은 88개이고 그 가운데 85개에 "This plugin has not been manually reviewed by Obsidian staff."가 붙어 있다. 도움말은 커뮤니티 플러그인이 앱의 접근 수준을 그대로 물려받는다고 적는다.
  [출처] https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json , https://obsidian.md/help/plugin-security

### 2.4 요금과 공개

- **에이전트 접근이나 MCP에 따로 받는 값은 없다.** 요금 페이지의 항목은 다섯뿐이다. 앱은 무료, Sync는 사용자당 월 $5(연 결제 $4), Publish는 사이트당 월 $10(연 결제 $8), Catalyst는 한 번에 $25, 상업 라이선스는 사용자당 연 $50이고 필수가 아니다. Sync Plus는 월 $10(연 결제 $8)이다.
  [출처] https://obsidian.md/pricing , https://obsidian.md/sync
- **간접으로 드는 값은 Sync다.** 주인의 컴퓨터 밖에서 Headless로 vault에 닿으려면 Sync 구독이 있어야 한다.
  [출처] https://obsidian.md/help/sync/headless
- **Publish는 고른 노트를 그대로 웹에 낸다.** "Only the notes you choose to publish are sent to Obsidian's servers" 사이트는 `publish.obsidian.md/<사이트>`에 생기고 4GB까지다. 자기 도메인은 Cloudflare나 프록시로 잇는다. 비밀번호는 사이트 단위로만 건다. CLI의 `publish:*`와 Headless의 `ob publish`로도 낼 수 있어서 에이전트가 발행을 시작할 수 있다. 공식 스킬은 먼저 `--dry-run`으로 바뀔 것을 주인에게 보이라고 적는다.
  [출처] https://obsidian.md/publish , https://obsidian.md/help/publish/security , https://github.com/obsidianmd/obsidian-skills/blob/main/plugins/obsidian/skills/obsidian-headless/SKILL.md

---

## (3) 같은 자리를 노리는 제품 셋

세 제품을 골랐다. 로컬 Markdown을 지식으로 삼는 Basic Memory, 에이전트용 메모리 계층인 Mem0, "universal memory"를 내세우는 Supermemory다. 세 저장소 모두 보관 상태가 아니고 2026-12-29~30에 push가 있었다.

### 3.1 Basic Memory

- **무엇을 내세우나.** AI가 다시는 잊지 않게 한다는 것, 그리고 지식이 사람과 AI가 함께 읽고 쓰는 Markdown 파일로 산다는 것이다. 문서 첫 장은 주인이 소유하는 지식 베이스라고 적는다.
  [출처] https://github.com/basicmachines-co/basic-memory/blob/main/README.md , https://docs.basicmemory.com/raw/start-here/what-is-basic-memory.md
- **원본은 주인 디스크의 Markdown이다.** 기본 위치는 `~/basic-memory`이고 로컬 SQLite는 색인이다. 문법은 frontmatter, `## Observations`의 `- [분류] 사실` 줄, `## Relations`의 `- 관계 [[대상]]` 줄이 전부다. 주인이 Obsidian이나 편집기로 직접 고치면 AI가 그 변경을 본다고 적는다.
  [출처] https://github.com/basicmachines-co/basic-memory/blob/main/README.md , https://docs.basicmemory.com/raw/reference/technical-information.md
- **클라우드판의 원본은 회사가 호스팅한다.** README 표는 저장 위치를 Tigris S3로 적는다. 프로젝트를 ZIP으로 받거나 `bm cloud pull`과 `bm cloud push`로 로컬 폴더와 맞춘다.
  [출처] https://github.com/basicmachines-co/basic-memory/blob/main/README.md , https://docs.basicmemory.com/raw/cloud/cloud-guide.md
- **라이선스는 AGPL-3.0이다.** README 표는 클라우드와 로컬의 소스가 둘 다 AGPL-3.0이라고 적는다. 별 5,158개, 최근 릴리스는 v1.1.0(2026-12-06)이다.
  [출처] https://github.com/basicmachines-co/basic-memory/blob/main/LICENSE , https://api.github.com/repos/basicmachines-co/basic-memory
- **MCP는 로컬과 원격 둘 다 있다.** 로컬은 stdio가 기본이다(`uvx basic-memory mcp`). 원격은 `https://cloud.basicmemory.com/mcp`이고 OAuth가 기본이며 API 키를 `Authorization: Bearer`로 보낼 수도 있다. 공식 Docker 이미지도 있지만, 컨테이너의 HTTP 끝점은 Basic Memory가 보호하지 않으니 인증과 TLS를 앞에 두라고 경고한다.
  [출처] https://docs.basicmemory.com/raw/reference/cli-reference.md , https://docs.basicmemory.com/raw/cloud/api-keys.md , https://docs.basicmemory.com/raw/reference/docker.md
- **한 회사의 AI에 묶이지 않는다.** Claude의 커넥터 디렉터리와 ChatGPT의 플러그인 목록에 올라 있다고 적고, README 표에는 Claude Desktop, Claude Code, Codex, Cursor, VS Code, ChatGPT가 있다. ChatGPT 연결에는 클라우드가 필수다.
  [출처] https://docs.basicmemory.com/raw/cloud/cloud-guide.md , https://docs.basicmemory.com/raw/integrations/chatgpt.md
- **노트는 연결된 에이전트가 쓴다.** 로컬판이 내용을 뽑으려고 스스로 LLM을 부른다는 설명은 찾지 못했다. 임베딩은 기본이 로컬에서 도는 FastEmbed다. 클라우드에는 회사가 모델을 부르는 Basic Memory 에이전트(베타)가 있고 크레딧으로 값을 낸다.
  [출처] https://docs.basicmemory.com/raw/concepts/observations-and-relations.md , https://docs.basicmemory.com/raw/concepts/semantic-search.md , https://docs.basicmemory.com/raw/agents/about.md
- **공개 기능이 있다(클라우드만).** Shared Notes가 노트 하나를 읽기 전용 웹 페이지로, 프로젝트 전체를 읽기 전용 위키로 낸다. 링크를 가진 사람은 계정 없이 읽는다. 프로젝트 링크는 `X-Robots-Tag: noindex`로 나가서 검색 엔진에 잡히지 않는다. 자기 도메인, RSS, 블로그 형식은 이 문서에서 찾지 못했다.
  [출처] https://docs.basicmemory.com/raw/cloud/shared-notes.md
- **요금.** 로컬은 무료다. 클라우드는 워크스페이스당 Cloud 월 $19, Pro 월 $99, Business 월 $249이고 7일 체험이 있다. 좌석이 아니라 정액에 사용량 크레딧이 붙는다(1크레딧 $0.01). 크레딧은 읽기와 쓰기와 검색, 색인, 에이전트 실행, 파일 저장에 쓰인다. 한도에 닿으면 하루 뒤 호스팅된 MCP와 공유 노트가 멈춘다. 연 결제 값은 찾지 못했다.
  [출처] https://basicmemory.com/pricing , https://docs.basicmemory.com/raw/cloud/usage-and-credits.md , https://docs.basicmemory.com/raw/teams/seats-and-billing.md

### 3.2 Mem0

- **무엇을 내세우나.** AI 에이전트를 위한 메모리 계층이다. 개인의 노트 도구가 아니라 개발자가 자기 제품에 붙이는 인프라로 소개한다.
  [출처] https://api.github.com/repos/mem0ai/mem0 , https://mem0.ai/
- **로컬에서 돌던 OpenMemory는 없어졌다.** 2026-07-29에 합쳐진 PR이 `openmemory/` 디렉터리를 저장소에서 지웠다. PR은 OpenMemory가 sunset됐고 유지할 길이 없다고 적는다. 문서의 옛 OpenMemory 주소는 소개 페이지로 넘어간다. `mem0.ai/openmemory` 페이지는 남아 있지만 버튼이 호스팅된 MCP 문서로 간다.
  [출처] https://github.com/mem0ai/mem0/pull/6530 , https://docs.mem0.ai/llms.txt , https://mem0.ai/openmemory
- **지금 MCP는 원격뿐이다.** 주소는 `https://mcp.mem0.ai/mcp`다. 문서는 주인의 기기에서는 아무것도 돌지 않는다고 적고, 이 길로 저장한 기억은 "live in your Mem0 account, not on your computer"라고 적는다. 인증은 브라우저 로그인(OAuth)이 기본이고 API 키를 Bearer로 보낼 수도 있다. 문서가 드는 클라이언트는 Claude Desktop, Claude.ai, Claude Code, Codex, Cursor, Windsurf, VS Code, OpenCode다.
  [출처] https://docs.mem0.ai/platform/mem0-mcp.md , https://docs.mem0.ai/integrations/claude-ai.md
- **형식은 파일이 아니다.** LLM이 대화에서 뽑은 짧은 기억 문장이 벡터 저장소의 레코드로 들어간다.
  [출처] https://github.com/mem0ai/mem0/blob/main/README.md , https://docs.mem0.ai/open-source/overview.md
- **셀프호스팅이 된다(Apache-2.0).** 라이브러리와 Docker 서버 두 가지다. 핵심 동작은 플랫폼과 같지만 Graph Memory, Memory Export, 웹훅 같은 것은 플랫폼에만 있다. 셀프호스팅 서버가 MCP를 내준다는 설명은 찾지 못했다. 별 71,170개다.
  [출처] https://docs.mem0.ai/platform/platform-vs-oss.md , https://docs.mem0.ai/open-source/setup.md , https://api.github.com/repos/mem0ai/mem0
- **Mem0가 스스로 LLM을 부른다.** README는 add 한 번이 LLM 호출 한 번이라고 적는다. 플랫폼에서는 가입 뒤 30일 동안 Mem0가 모델 값을 내고, 그 뒤에는 주인의 LLM 키를 연결해야 새 기억을 넣을 수 있다. 권장 모델로 add 1,000건에 약 $3.55~5.34라고 적는다.
  [출처] https://github.com/mem0ai/mem0/blob/main/README.md , https://docs.mem0.ai/platform/pricing.md
- **요금.** 2026-10-26부터 새 계정이 고를 수 있는 것은 Free와 Custom(문의)뿐이다. Free는 첫 30일에 월 add 10,000건과 검색 1,000건이고, 자기 키를 연결하면 월 add 50,000건과 검색 10,000건이다. 과금 단위는 호출 수다. MCP 접근에 따로 붙는 값은 찾지 못했다.
  [출처] https://mem0.ai/pricing , https://docs.mem0.ai/platform/pricing.md
- **공개 기능은 공식 문서에서 찾지 못했다.**

### 3.3 Supermemory

- **무엇을 내세우나.** AI를 위한 메모리와 컨텍스트 엔진이다. MCP 페이지는 원격 끝점 하나로 Claude, ChatGPT, Cursor가 세션과 도구를 넘어 기억을 찾고 더하고 지운다고 소개한다.
  [출처] https://github.com/supermemoryai/supermemory/blob/main/README.md , https://supermemory.ai/mcp/
- **MCP는 원격뿐이다.** 주소는 `https://mcp.supermemory.ai/mcp`이고 OAuth로 붙는다. 로그인한 뒤 그 클라이언트가 볼 수 있는 space를 고른다. 로컬 stdio 서버는 없다. MCP 페이지는 아무것도 기기 밖으로 나가면 안 되는 경우에는 다른 로컬 MCP 메모리 서버가 더 맞다고 스스로 적는다.
  [출처] https://supermemory.ai/docs/supermemory-mcp/setup.md , https://supermemory.ai/mcp/
- **원본은 회사 클라우드에 있고 파일이 아니다.** 넣은 것은 문서로, 엔진이 뽑은 사실은 메모리 항목으로 그래프에 들어간다. 내보내기 전용 기능은 문서 색인에서 찾지 못했다.
  [출처] https://supermemory.ai/pricing , https://supermemory.ai/docs/concepts/how-it-works.md , https://supermemory.ai/docs/llms.txt
- **저장소는 MIT이지만 엔진은 공개가 아니다.** 요금 페이지는 로컬판을 두고 "it runs on your machine and is not open source"라고 답한다. 로컬 바이너리는 문서 10,000개까지 무료이고, 모델은 주인이 가져오며, MCP 서버를 내주지 않는다. 별 32,380개다.
  [출처] https://github.com/supermemoryai/supermemory/blob/main/LICENSE , https://supermemory.ai/pricing , https://supermemory.ai/docs/self-hosting/local-vs-enterprise.md
- **Supermemory가 스스로 모델을 부른다.** 대화에서 사실을 뽑고 사용자 프로필을 만든다. 호스팅에서는 회사의 모델로 돌고 그 값이 요금에 들어 있다.
  [출처] https://github.com/supermemoryai/supermemory/blob/main/README.md , https://supermemory.ai/pricing
- **요금.** Free는 월 $5어치 크레딧, Pro 월 $19, Max 월 $100, Scale 월 $399, Enterprise는 문의다. 요금제가 주는 크레딧에서 사용량만큼 깎는다. 글을 넣는 것은 토큰 100만 개에 $5, 검색은 100만 건에 $5다. Free에 검색과 메모리 API 전체가 들어 있다고 적는다. MCP 접근에 따로 붙는 값은 찾지 못했다.
  [출처] https://supermemory.ai/docs/overview/billing.md , https://supermemory.ai/pricing
- **공개 기능은 공식 문서에서 찾지 못했다.**

### 3.4 나란히 놓으면

| | Basic Memory | Mem0 | Supermemory |
| --- | --- | --- | --- |
| 원본 | 주인 디스크의 Markdown. 클라우드판은 회사가 호스팅하는 같은 Markdown | 회사 서버의 메모리 레코드. 셀프호스팅하면 주인의 벡터 저장소 | 회사 클라우드의 문서와 메모리 그래프 |
| 주인이 직접 고치기 | 아무 편집기로 | 도구, CLI, SDK로 | 저장하기 전에만 확인 |
| 셀프호스팅과 라이선스 | 전부 AGPL-3.0, 로컬 무료 | Apache-2.0, 플랫폼 전용 기능 있음 | 저장소는 MIT, 엔진은 비공개 |
| MCP | 로컬 stdio와 원격 | 원격만 | 원격만 |
| 원격 인증 | OAuth 또는 API 키 | OAuth 또는 API 키 | OAuth |
| AI를 누가 부르나 | 연결된 에이전트 | Mem0(30일 뒤에는 주인의 키로) | Supermemory(값에 포함) |
| 공개 | 읽기 전용 링크와 위키(클라우드) | 찾지 못함 | 찾지 못함 |

---

## (4) 원격 MCP 서버와 로컬 MCP 서버

### 4.1 명세가 정한 전송

- **현재 명세는 `2026-07-28`이고 표준 전송은 stdio와 Streamable HTTP 둘이다.**
  [출처] https://modelcontextprotocol.io/specification/versioning.md , https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/index.md
- **stdio는 클라이언트가 서버를 하위 프로세스로 띄운다.** 서버는 `stdin`으로 읽고 `stdout`으로 쓴다. 문서는 이런 서버를 흔히 로컬 서버라고 부르고 대개 클라이언트 하나를 상대한다고 적는다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio.md , https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture.md
- **Streamable HTTP는 서버가 독립 프로세스로 돌며 여러 클라이언트를 받는다.** POST를 받는 끝점 하나를 내야 한다(MUST). 문서는 이런 서버를 흔히 원격 서버라고 부른다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md
- **`2026-07-28`에서 프로토콜이 stateless가 됐다.** `initialize` 핸드셰이크와 `Mcp-Session-Id` 세션이 없어지고 모든 요청이 프로토콜 버전과 클라이언트 capabilities를 싣는다. 옛 방식만 아는 클라이언트는 새 방식만 아는 서버에 붙지 못한다. 서버는 두 방식을 한 끝점에서 함께 받아도 된다(MAY).
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/changelog.md , https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning.md
- **예전 HTTP+SSE 전송은 Deprecated다.** 가장 이른 제거 시점은 "2026-09-03 이후에 나오는 첫 개정"이다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/deprecated.md

### 4.2 명세가 정한 인증

- **인가는 OPTIONAL이다.** 지원한다면 HTTP 전송은 이 명세를 따라야 한다(SHOULD).
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md
- **stdio는 OAuth 명세를 따르지 않는다(SHOULD NOT).** 그 대신 "retrieve credentials from the environment"라고 적는다. 로컬 서버는 환경 변수로 받은 토큰을 쓴다는 뜻이다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md
- **HTTP 전송에서 명세는 정적 토큰 헤더를 막지 않는다.** 아키텍처 문서는 Streamable HTTP가 bearer 토큰, API 키, 사용자 정의 헤더를 지원하고, 토큰을 얻는 데는 OAuth를 권한다고 적는다.
  [출처] https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture.md
- **OAuth를 쓴다면 요구가 많다.** MCP 서버는 OAuth 2.1의 resource server다. Protected Resource Metadata(RFC 9728)를 내야 하고(MUST), 인가 서버는 OAuth 2.1을 구현하고(MUST) RFC 8414 메타데이터나 OIDC Discovery를 내야 한다(MUST). 클라이언트는 PKCE를 쓰고(MUST) `resource` 매개변수를 보낸다(MUST). 인가 서버의 모든 끝점은 HTTPS여야 한다(MUST).
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md , https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations.md
- **클라이언트 등록의 순서가 있다.** 사전 등록된 정보, Client ID Metadata Documents(CIMD), Dynamic Client Registration(DCR), 사용자 입력 순이다. CIMD는 SHOULD다. DCR은 MAY이면서 `2026-07-28`부터 Deprecated이고, 가장 이른 제거 시점은 "2027-07-28 이후에 나오는 첫 개정"이다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration.md , https://modelcontextprotocol.io/specification/2026-07-28/deprecated.md
- **액세스 토큰을 URL 쿼리에 넣으면 안 된다(MUST NOT).** MCP 서버는 자기에게 발급되지 않은 토큰을 받으면 안 된다(MUST NOT).
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md , https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices.md
- **로컬에서 HTTP로 도는 서버에도 규정이 있다.** `Origin` 헤더를 검증해야 하고(MUST) localhost에만 묶어야 한다(SHOULD). 보안 문서는 127.0.0.1에 묶는 것이 인증 경계가 아니라고 적는다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md , https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/local-server-security.md

### 4.3 클라이언트마다 닿는 곳이 다르다

| 클라이언트 | 로컬 stdio 서버 | 원격 HTTP 서버 | 원격에서 정적 토큰만으로 | 휴대폰 |
| --- | --- | --- | --- | --- |
| Claude 웹과 모바일(커스텀 커넥터) | 안 된다 | 된다. Anthropic 인프라에서 접속하므로 공개 인터넷의 443 포트여야 한다 | 된다. 인증 없음도 된다 | 된다 |
| Claude Desktop | 된다(설정 파일, `.mcpb` 확장) | 된다. 커스텀 커넥터는 웹과 같은 길로 접속한다 | 웹과 같다 | – |
| Claude Code | 된다 | 된다. 그 컴퓨터에서 접속하므로 `localhost`도 된다 | 된다(`--header`) | 읽지 않았다 |
| ChatGPT 웹(커스텀 MCP 서버) | 직접은 안 된다 | 된다. 공개 HTTPS나 Secure MCP Tunnel | **안 된다.** 인증하려면 OAuth뿐이다 | 연결 설정은 웹에서만 |
| VS Code(GitHub Copilot) | 된다 | 된다 | 된다(`headers`) | 문서에 언급 없음 |

- **Claude의 커스텀 커넥터.** Free, Pro, Max, Ultra, Team, Enterprise에서 된다. Free는 하나까지다. "Claude connects to the server from Anthropic's infrastructure"라서 서버가 공개 인터넷에서 443 포트로 닿아야 한다. 사설망이나 주인 컴퓨터의 서버는 연결되지 않는다. 로그인 방식은 OAuth, API key(요청 헤더), No sign-in 셋이다. OAuth 콜백은 `https://claude.ai/api/mcp/auth_callback` 하나다. 웹이나 Desktop에서 연결한 커넥터는 모바일 앱에서도 쓴다.
  [출처] https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp.md , https://claude.com/docs/connectors/custom/add-unlisted.md , https://claude.com/docs/connectors/building/authentication.md , https://claude.com/docs/connectors/getting-started.md
- **Claude Desktop의 로컬 서버.** `claude_desktop_config.json`에 `command`와 `args`를 적으면 앱이 켜질 때 그 서버를 띄운다. `.mcpb` 확장은 로컬 서버를 한 번의 클릭으로 설치한다. 이렇게 더한 로컬 서버는 claude.ai와 클라우드에서 도는 세션에서는 쓸 수 없다.
  [출처] https://modelcontextprotocol.io/docs/2026-07-28/develop/connect-local-servers.md , https://claude.com/docs/connectors/building/mcpb.md , https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp.md
- **Claude Code.** `claude mcp add`가 stdio, http, sse를 받는다. 정적 토큰은 `--header`로, stdio 서버의 자격 증명은 `--env`로 넣는다. 원격 서버가 401을 주면 브라우저 OAuth를 돈다. claude.ai 구독 계정으로 로그인하면 claude.ai에 더한 커넥터가 Claude Code에도 나타난다.
  [출처] https://code.claude.com/docs/en/mcp.md , https://claude.com/docs/connectors/building/quickstart.md
- **ChatGPT.** 도움말은 로컬 MCP 서버에 직접 연결하지 못한다고 답한다. 커스텀 MCP 서버 연결은 "available for ChatGPT Business and Enterprise/Edu customers on ChatGPT web"이라고 적는다. 인증 선택지는 OAuth, 인증 없음, 둘의 혼합이다. 개발자 문서는 ChatGPT가 사용자 정의 API 키를 제시하지 못하고 기계 대 기계 그랜트도 지원하지 않는다고 적는다. 쓰기 도구를 지원하고 기본으로 확인을 요구한다. 모바일에서 연결할 수 있느냐는 물음에는 "No - web only"라고 답한다.
  [출처] https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt , https://developers.openai.com/plugins/build/auth.md , https://developers.openai.com/api/docs/guides/custom-mcp-server.md
- **VS Code.** 서버를 명령(stdio)이나 URL(HTTP)로 더한다. `headers`로 정적 토큰을, `oauth`로 OAuth를 쓴다.
  [출처] https://code.visualstudio.com/docs/agents/reference/mcp-configuration

### 4.4 쓰임의 차이

- **로컬 서버는 기기마다 설치해야 하고, 원격 서버는 인터넷에 닿는 어떤 클라이언트에서든 쓴다.** MCP 문서가 둘을 그렇게 대비한다. Claude 문서는 앱별로 웹은 원격, 데스크톱은 원격과 로컬, 모바일은 원격이라고 적는다.
  [출처] https://modelcontextprotocol.io/docs/2026-07-28/develop/connect-remote-servers.md , https://claude.com/docs/connectors/getting-started.md
- **(판단) 로컬 서버는 주인의 컴퓨터가 켜져 있고 그 컴퓨터에서 도는 클라이언트일 때만 쓸 수 있다.** 이 문장 그대로 적은 공식 문서는 찾지 못했다. stdio 명세(클라이언트가 서버를 하위 프로세스로 띄운다)와 위 앱별 지원에서 따라 나오는 결론이다.
- **원격 API를 감싸는 것은 로컬로 돌릴 이유가 아니라고 MCP 보안 문서가 적는다.** 원격판이 있으면 그것을 쓰라고 권한다. 이유로 주인의 컴퓨터에서 코드를 돌리지 않는다는 것, 설정 파일의 토큰 대신 인가 흐름을 쓴다는 것, 한곳에서 고쳐진다는 것을 든다. 같은 문서는 stdio 클라이언트를 원격 서버에 잇는 로컬 다리에 치명적인 결함이 있었다고 적는다.
  [출처] https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/local-server-security.md
- **"원격 서버에는 OAuth가 있어야 한다"는 명세의 문장이 아니다.** 클라이언트마다 갈린다([4.3](#43-클라이언트마다-닿는-곳이-다르다)). 정적 토큰에 대해 Claude 문서는 URL이 아니라 요청 헤더로 받고, 사용자를 가리는 데는 쓰지 말라고 적는다.
  [출처] https://claude.com/docs/connectors/building/authentication.md

### 4.5 직접 호스팅하는 서버에 OAuth가 뜻하는 것

- **인가 서버는 MCP 서버와 함께 있어도 되고 따로 있어도 된다.** 명세는 인가 서버의 구현을 범위 밖에 둔다. 튜토리얼은 기존 ID 제공자나 인가 서버 제품을 쓰라고 권한다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/index.md , https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/authorization.md
- **클라이언트가 사전 등록 없이 붙으려면** 인가 서버가 CIMD를 지원하고 메타데이터에 `client_id_metadata_document_supported: true`를 알리거나, DCR을 지원하고 `registration_endpoint`를 알려야 한다. 둘 다 없으면 주인이 클라이언트 정보를 손으로 넣는다.
  [출처] https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration.md
- **Claude와 ChatGPT의 문서도 CIMD를 먼저 권한다.** Claude는 CIMD나 DCR을 지원하라고 적고, ChatGPT는 CIMD를 선호하고 DCR도 계속 지원한다고 적는다. Claude가 따른다고 적은 인가 명세 버전은 `2025-11-25`까지다.
  [출처] https://claude.com/docs/connectors/building/authentication.md , https://claude.com/docs/connectors/building/index.md , https://developers.openai.com/plugins/build/auth.md

---

## (5) 에이전트 접근에 돈을 어떻게 받나

| 제품 | MCP나 에이전트 접근 자체 | 돈을 받는 자리 | 값 |
| --- | --- | --- | --- |
| Notion | 모든 요금제에서 되고 값이 없다 | 좌석, Notion이 돌리는 AI(Business 이상과 크레딧), Business부터 주는 높은 한도와 MCP 토큰 | Plus 월 $12(연 결제 $10), Business 월 $24(연 결제 $20), 추가 크레딧 1,000개에 $10~13 |
| Obsidian | 스킬과 CLI는 무료다. 공식 MCP는 아직 없다 | Sync(컴퓨터 밖에서 닿으려면 필요), Publish | Sync 월 $5(연 결제 $4), Publish 사이트당 월 $10(연 결제 $8) |
| Basic Memory | 로컬 MCP는 무료다. 호스팅된 MCP는 구독이 있어야 한다 | 호스팅, 동기화, 웹 앱, 공개 링크. 정액에 사용량 크레딧 | 워크스페이스당 월 $19, $99, $249 |
| Mem0 | 따로 붙는 값을 찾지 못했다 | 호출 수 한도. 30일 뒤에는 주인의 LLM 키가 있어야 넣는다 | Free 또는 문의 |
| Supermemory | 따로 붙는 값을 찾지 못했다 | 넣는 양과 검색 수 | Free(월 $5어치), 월 $19, $100, $399 |

근거는 [1.6](#16-요금제), [2.4](#24-요금과-공개), [3.1](#31-basic-memory)~[3.3](#33-supermemory)의 출처와 같다. 아래는 표에서 읽은 것이다.

- **(판단) MCP 접근에 값을 매긴 곳은 없고, 돈 받는 자리는 셋이다.** 제품이 직접 돌리는 AI(Notion), 호스팅과 동기화와 공개(Obsidian, Basic Memory), 넣고 찾는 양(Mem0, Supermemory)이다.
- **(판단) 호스팅된 MCP 서버를 유료 문턱으로 삼은 곳은 Basic Memory 하나다.** 로컬에서는 전부 무료이고, 어느 기기에서나 닿는 끝점과 동기화와 공개 링크를 클라우드 구독에 넣었다. Notion은 같은 것을 모든 요금제에 무료로 준다.
- **(판단) 스스로 모델을 부르는 제품에는 사용량 과금이 따라온다.** Notion의 크레딧, Mem0의 호출 수와 주인의 LLM 키, Supermemory의 토큰 단가, Basic Memory 클라우드 에이전트의 크레딧이 그렇다. 에이전트가 쓴 것을 저장만 하는 Obsidian과 Basic Memory 로컬판에는 사용량 과금이 없다.
- **에이전트 쪽 요금제도 문턱이 된다.** Claude의 커스텀 커넥터는 Free에서 하나까지다. ChatGPT의 커스텀 MCP 서버 연결은 도움말이 Business와 Enterprise/Edu만 적는다([4.3](#43-클라이언트마다-닿는-곳이-다르다)).

---

## 확인하지 못한 것

조사 방법의 한계부터 적는다. 갈래별로 읽은 메모를 엮었고, 그 가운데 요금, 요금제 조건, 라이선스, 별 수, 따옴표로 옮긴 원문은 원문 사본이나 공식 API로 다시 맞춰 보았다. 나머지 문장은 다시 열지 않았다. 로그인해야 보이는 화면은 어느 제품도 보지 않았다.

**Notion**

- `notion-get-context`가 실제로 무엇을 돌려주는지. 도구 설명만 보았고 부르지 않았다. 그래서 Notion Agent의 지시문이 MCP로 바깥 에이전트에 가는지는 문서로도 실행으로도 확인하지 못했다.
- 워크스페이스 단위 지시문을 설명하는 공식 페이지. 도움말에서 찾지 못했다.
- 연결된 에이전트가 세션마다 불러오는 스킬 수. 도움말은 50, 개발자 레퍼런스는 30이라고 적어 서로 다르다.
- Free와 Plus에서 Notion Agent 체험의 한도, 그리고 그 요금제에서 Notion Agent가 메모리를 쓰는지. "MCP로는 모든 요금제, Notion Agent는 Business 이상"으로 읽히지만 그렇게 정리한 문장은 없다.
- Enterprise의 값. 요금 페이지는 문의로만 적는다.
- 요금 페이지의 영문 USD 화면. 접속 지역 때문에 원화 화면으로 넘어가서 통화 선택기로 읽었다.
- Notion 제품을 직접 호스팅할 수 있는지 적은 문장. `https://www.notion.com/help/security-and-privacy`는 다른 사이트로 넘어가 읽지 못했다.
- "External Agents" 도움말의 본문. 제목만 보았다.
- Notion Sites의 값과 요금제별 범위, 블로그로서 무엇이 되는지(글 목록, RSS). 공개 기능이 있다는 것만 읽었다.

**Obsidian**

- 공식 MCP의 모양. 로드맵의 한 줄 말고는 적힌 곳이 없어서, 호스팅되는지 로컬에서 도는지와 값과 시기를 알 수 없다.
- changelog 2쪽부터 26쪽. 첫 쪽(2026-10-05~12-22)만 읽었다. CLI와 Headless가 나온 때는 로드맵의 "2026년 2월"로 적었다.
- 도움말 가운데 열세 쪽은 라이브 페이지가 스크립트로 그려져서 공식 저장소 `obsidianmd/obsidian-help`의 원문으로 읽었다. 일곱 쪽은 라이브와 원문이 같음을 확인했다.
- 주인의 컴퓨터 밖에서 닿게 해 준다는 커뮤니티 원격 MCP와, 로컬 서버를 터널로 바깥에 여는 방법. README를 읽지 않았다.
- Obsidian Headless의 라이선스 조건. `package.json`에 `UNLICENSED`라고만 있다.
- 앱 안에 공식 AI 기능이 없다는 것은 도움말 원문 검색과 로드맵으로만 확인했다. 앱을 깔아 보지는 않았다.

**Basic Memory, Mem0, Supermemory**

- 세 제품 모두 연 결제 값. 월 값만 적혀 있다.
- Basic Memory의 체험 크레딧 수와 Pro 인원. 요금 페이지와 문서가 서로 다르게 적는다(500과 1,900, 10명과 5명).
- Mem0의 무료 한도를 넘을 때의 단가와 Custom의 값. 단가는 대시보드에 보인다고만 적혀 있다.
- Mem0의 셀프호스팅 서버가 MCP를 내주는지. 문서와 `server/`에서 찾지 못했을 뿐이고 없다고 적은 문장을 본 것은 아니다.
- Supermemory의 내보내기 기능과, 공개된 MCP 서버 소스를 직접 띄우는 공식 안내.
- Mem0와 Supermemory에 공개 기능이 없다는 것은 문서 색인과 공개 페이지에서 찾지 못했다는 뜻이다.

**MCP와 클라이언트**

- ChatGPT의 개인 요금제(Free, Plus, Pro)에서 커스텀 MCP 서버를 더할 수 있는지. 도움말은 Business와 Enterprise/Edu만 적고, 개발자 문서는 요금제를 적지 않는다.
- 웹에서 만든 커스텀 MCP 연결을 ChatGPT 모바일 앱에서 쓸 수 있는지. 연결 설정이 웹에서만 된다는 것만 확인했다.
- Cursor의 공식 MCP 문서. 시도한 두 주소가 다른 사이트로 넘어가거나 404였다. 그래서 다섯째 클라이언트를 VS Code로 채웠다.
- Claude Desktop의 설정 파일이 원격 URL 항목을 직접 받는지.
- Claude가 `2026-07-28` 인가 명세를 따르는지. 문서는 `2025-11-25`까지만 적는다.
- Claude Code를 휴대폰에서 쓰는 길(클라우드 세션, 원격 제어).
- RFC 원문(9728, 8414, 7591, 8707). MCP 명세가 그 RFC를 어떻게 쓰라고 적었는지만 읽었다.

---

## Artisan에 주는 뜻

ADR 0038과 사업 방향이 내세운 차별점 세 가지를 위 사실에 하나씩 대 본다. 여기 적은 것은 모두 **(판단)**이고, 맞는지 어긋나는지만 본다. 무엇을 내세울지는 정하지 않는다.

### 주인의 것이다 (셀프호스팅, Markdown 거울, MIT)

- **맞는 곳.** Notion은 메모리, 스킬, 지시문이 모두 Notion 서버의 페이지이고, 직접 호스팅한다는 문장을 찾지 못했고, 내보낸 것을 되돌려 넣지 못한다([1.7](#17-데이터가-있는-곳과-공개)). Mem0의 호스팅된 MCP와 Supermemory도 원본이 회사 서버의 레코드다. 이 셋과는 구별된다.
- **어긋나는 곳.** Obsidian과 Basic Memory는 원본 자체가 주인 디스크의 Markdown이다([2.2](#22-파일이-주인의-컴퓨터에-있어서-달라지는-것), [3.1](#31-basic-memory)). Artisan은 원본이 서버에 있고 파일은 거울이다(ADR 0039). 소유를 내 컴퓨터의 파일로 따지는 사람에게는 이 둘이 더 앞에 있어서, 이 둘과는 "주인의 것"만으로 구별되지 않는다.
- **함께 보이는 사실.** 파일이 원본인 두 제품은 컴퓨터 밖에서 닿는 길이 약하다. Obsidian은 공식 원격 길이 아직 없고, Basic Memory는 원본을 클라우드로 올려야 원격 MCP가 된다. ADR 0039가 서버를 원본으로 둔 까닭(늘 켜진 서버가 있어야 도는 일)과 같은 맞바꿈이다.
- 라이선스는 Basic Memory가 AGPL-3.0, Mem0가 Apache-2.0이고 Supermemory는 저장소만 MIT다. MIT라는 점은 사실로 다르다. 그 차이가 주인에게 무엇을 뜻하는지는 조사하지 않았다.

### 어떤 에이전트든 쓸 수 있다 (한 회사의 AI에 묶이지 않는다)

- **어긋나는 곳.** 조사한 다섯 제품이 모두 그렇다. 특히 Notion은 MCP가 모든 요금제에서 무료이고, MCP를 말하는 어떤 앱이든 붙고, 바깥 에이전트가 Notion Agent와 같은 메모리와 스킬을 쓴다([1.2](#12-메모리), [1.3](#13-스킬), [1.5](#15-다른-회사의-에이전트)). ADR 0038은 Notion이 같은 방향으로 오는 위험을 두고 이 세 가지를 잡았는데, 조사한 사실에서 이 항목은 Notion과의 차이가 되지 않는다.
- **Notion에서 Notion의 AI에 묶여 있는 것은 따로 있다.** 지시문이 항상 적용되는 것, Custom Agents, AI 크레딧이다. 바깥 에이전트에 지시문이 가는지는 확인하지 못했다([1.4](#14-사용자-지시문)).
- **이 말이 성립하려면 채워야 하는 조건이 있다.** CLI와 로컬 MCP 서버로는 그 컴퓨터의 데스크톱 앱과 코딩 에이전트까지만 닿는다. Claude의 웹과 모바일은 공개 인터넷의 443 포트로 닿는 원격 서버여야 한다. ChatGPT는 거기에 OAuth 인가 서버가 더 있어야 하고 정적 키로는 붙지 못한다([4.3](#43-클라이언트마다-닿는-곳이-다르다), [4.5](#45-직접-호스팅하는-서버에-oauth가-뜻하는-것)).
- **사업 방향의 표와 닿는 곳.** 표는 셀프호스팅에서 "에이전트가 닿는 서버"를 "주인의 서버가 켜져 있어야 한다"고 적었다. 사실에 비추면 켜져 있는 것으로는 모자란다. 공개 HTTPS로 닿아야 하고, ChatGPT까지 받으려면 CIMD나 DCR을 지원하는 인가 서버가 있어야 한다.

### 쌓은 것을 그대로 공개한다 (블로그)

- **맞는 곳.** Mem0와 Supermemory에서는 공개 기능을 찾지 못했다. Basic Memory의 공개는 읽기 전용 링크와 위키이고, 프로젝트 링크는 검색에 잡히지 않게 나가며, 자기 도메인과 RSS는 찾지 못했다([3.1](#31-basic-memory)). 이 셋과는 구별된다.
- **어긋나는 곳.** Notion과 Obsidian은 쌓은 노트를 옮기지 않고 웹에 내는 기능이 이미 있다. Notion Sites는 `notion.site` 도메인과 검색 노출을 주고, Obsidian Publish는 사이트당 월 $8~10에 자기 도메인을 잇는다([1.7](#17-데이터가-있는-곳과-공개), [2.4](#24-요금과-공개)). "그대로 공개"라는 말만으로는 이 둘과 구별되지 않는다.
- 구별이 남는다면 "블로그"의 모양(글 목록, RSS, 발행 흐름)에서인데, 두 공개 기능이 블로그로서 어디까지 되는지는 이번에 읽지 않았다. [블로그 디자인 참고 조사](blog-design-references.md)가 Notion Sites의 화면을 다룬다.

### 셋을 함께 보면

- **셋을 다 갖춘 곳은 다섯 가운데 없었고, 가장 가까운 것은 Basic Memory다.** Notion은 에이전트와 공개가 있고 소유가 없다. Obsidian은 소유와 공개가 있고 에이전트는 주인의 컴퓨터 안에서만 닿는다. Basic Memory는 소유와 에이전트가 있고 공개는 링크까지다. 사업 방향이 "세 가지를 함께 내세운다"고 적은 것은 이 사실과 어긋나지 않는다.
- **"Notion이 같은 방향으로 온다면"은 이미 온 일이다.** 스킬은 2026-09, 메모리는 2026-10에 나왔고 둘 다 MCP로 바깥 에이전트에 열려 있다. ADR 0038이 "AI 컨텍스트 공간"이라는 말을 내세우지 않기로 한 판단은 이 사실과 맞는다.
- **AI 세팅의 형식은 Agent Skills로 모이고 있다.** Notion의 스킬과 Obsidian의 Connectors가 둘 다 `SKILL.md` 규격을 따른다. ADR 0038이 아직 정하지 않은 "AI 세팅을 공유하는 모양"과 닿는 사실이다.
- **돈 낼 이유의 후보 "늘 켜져 있는 서버"에는 양쪽 예가 다 있다.** Basic Memory는 바로 그것을 월 $19부터 판다. Notion은 같은 것을 무료로 준다([(5)](#5-에이전트-접근에-돈을-어떻게-받나)).
- **"AI 비용을 지지 않는다"는 사실과 맞는다.** 스스로 모델을 부르는 제품에는 모두 사용량 과금이나 주인의 키가 따라왔다.

---
status: accepted
---

# 에이전트 길은 CLI가 먼저이고, MCP는 그 뒤에 서버의 원격 MCP로 둔다

> 서버 실행 파일의 이름은 2026-12-31에 `artisan-server`로 바꿨다(#73). 아래의 "지금 `artisan`인 서버 실행 파일"은 그 전의 이야기다.

[ADR 0001](0001-core-does-not-call-ai.md)은 기능을 MCP로 먼저 연다고 적었고, Ferry 시절의 MCP는 broco의 Mac에서 로컬 서버로 돌았다([ADR 0010](0010-claude-asks-artisan-on-my-mac-does-the-rest.md)). 지금 Artisan은 공개 HTTPS 주소를 가진 서버이고([ADR 0036](0036-one-server-with-compose-set-up-by-ansible.md)), [ADR 0038](0038-artisan-is-a-solo-creators-workroom.md)은 에이전트가 CLI로 작업실을 읽고 쓴다고 정하면서 MCP를 언제 어디에 둘지를 남겨 두었다.

## 결정

- **CLI를 먼저 만든다.** 에이전트 길(읽고 쓰기)과 AI 세팅 보관이 같은 CLI에 붙는다.
- **CLI의 이름은 `artisan`이고 서버와 다른 실행 파일이다.** 지금 `artisan`인 서버 실행 파일은 `artisan-server`로 바꾼다.
- **MCP는 그 뒤에 만든다.** CLI와 AI 세팅 보관 다음이다.
- **MCP는 서버에 원격 MCP로 둔다.** Artisan 서버가 공개 주소에서 받는다. CLI와 같은 열쇠로 들어온다([ADR 0041](0041-cli-enters-with-an-undivided-key.md)).
- **주인 컴퓨터에서 도는 로컬 MCP는 만들지 않는다.**

## 검토한 대안

- MCP를 먼저 만들기: 서버의 원격 MCP는 주인 컴퓨터에 설치할 것이 없고 claude.ai에서도 닿는다. 하지만 broco는 CLI로 만든다고 정했고, 거울 폴더([ADR 0039](0039-server-holds-the-original-files-are-a-mirror.md))와 AI 세팅을 올리고 내려받는 일은 파일을 다뤄야 해서 어차피 CLI가 있어야 한다.
- 실행 파일 하나에 서버와 CLI를 함께 두기: 나눠 줄 것이 하나로 준다. 하지만 주인의 컴퓨터에 서버까지 통째로 깔게 된다.
- 로컬 MCP(stdio)를 두기: ADR 0010의 방식이다. 닿는 곳이 CLI와 같아서(주인 컴퓨터의 에이전트) 따로 만들 까닭이 없다. 휴대폰과 웹의 채팅에는 닿지 않는다.

## 결과

- 서버의 원격 MCP는 고정된 열쇠를 요청 헤더로 받는 것만으로 Claude Code, Codex CLI, claude.ai 웹과 데스크톱 채팅에 닿는다. ChatGPT 웹은 고정된 열쇠를 받지 않아서, 붙이려면 브라우저에서 허락하는 로그인(OAuth)을 만들어야 한다([MCP 인증 조사](../research/mcp-authentication.md) 7).
- claude.ai에 열쇠를 넣으면 Anthropic이 그 열쇠를 보관하고, 요청은 Anthropic의 서버에서 온다(같은 조사 2-2, 2-5). MCP를 만들 때 주인에게 알릴 것이다.
- CLI는 MCP와 달리 에이전트가 스스로 알아채지 못한다. 쓰는 법은 CLI와 함께 주는 에이전트용 스킬이 알려 준다([ADR 0042](0042-nothing-is-blocked-everything-can-be-put-back.md)).
- 주인과 에이전트가 날마다 치는 이름이 짧아진다. 서버 실행 파일의 이름이 바뀌므로 Docker 이미지, 배포 설정, `reset-password` 안내([로그인과 세션](../design/login-and-sessions.md))를 함께 고쳐야 한다.
- ADR 0001이 적은 순서(기능을 MCP로 먼저 열고 화면은 그 위에 얹는다)는 이 결정으로 바뀐다. 코어가 AI를 부르지 않는다는 결정은 그대로다. CLI, 관리 화면, 나중의 MCP가 같은 서버 API를 쓴다.
- 원격 MCP는 서버가 켜져 있어야 닿는다. 그래서 원격 MCP가 생기면 늘 켜져 있는 서버의 쓸모가 커진다. 이것을 사업에서 어떻게 볼지는 저장소에 두지 않는 사업 방향에서 다룬다([ADR 0045](0045-repo-keeps-what-code-and-decisions-lean-on.md)).

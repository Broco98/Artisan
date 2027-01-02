# 코어는 AI를 부르지 않는다

> [ADR 0043](0043-cli-first-then-a-remote-mcp-on-the-server.md)에서 에이전트 길은 CLI를 먼저 만들고 MCP는 그 뒤에 두기로 했다. 아래의 "기능을 MCP로 먼저 열고"는 더 이상 맞지 않는다. 코어가 AI를 부르지 않는다는 결정은 그대로다.

Artisan 코어는 LLM API를 직접 부르지 않는다. 피드백이나 나르기용 요약 같은 AI 작업은 broco가 쓰는 AI 채팅(Claude, Codex 등)이 MCP로 Artisan 도구를 불러서 한다. 그래서 글쓰기 화면에는 "AI 피드백 받기" 버튼이 없고, 글이나 고른 부분의 위치를 복사해 채팅에 붙여 넣는 버튼만 둔다. 기능을 MCP로 먼저 열고 화면은 그 위에 얹는다는 Artisan의 방향을 따르며, API 키·비용·모델 선택을 Artisan이 따로 떠안지 않는다.

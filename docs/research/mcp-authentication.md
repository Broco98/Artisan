# 원격 MCP 서버의 인증 조사: Claude · Codex · ChatGPT · MCP 명세 · rmcp

- 조사 날짜: **2026-12-30** (아래 모든 출처의 접속일도 같다)
- 범위: Artisan 서버에 에이전트가 들어오는 길을 정하는 데 필요한 사실. 에이전트 도구마다 원격 MCP 서버에 어떤 인증으로 붙는지, MCP 명세가 무엇을 요구하는지, Rust 공식 SDK가 어디까지 해 주는지를 본다. 이 문서는 결정을 내리지 않는다. 결정은 [ADR 0041](../adr/0041-cli-enters-with-an-undivided-key.md)과 [ADR 0043](../adr/0043-cli-first-then-a-remote-mcp-on-the-server.md)에 있다.
- 방법: 공식 문서를 그 자리에서 읽었다. 기억으로 채운 항목은 없다.
- 표기: 「」 안은 문서 원문 인용. "확인 못 함"은 문서에서 찾지 못했거나 읽지 못한 것.
- 한계: 일부 페이지(support.claude.com, OpenAI 문서, rust-sdk의 `docs/OAUTH_SUPPORT.md`·예제 소스)는 WebFetch가 원문 대신 요약을 돌려줬다. 그런 항목에는 **[요약 경유]** 를 붙였다. 원문 그대로 받은 페이지는 code.claude.com/docs/en/mcp(후반부), claude.com/docs/connectors/* , modelcontextprotocol.io/specification/2026-07-28/* 이다.

---

## 1. Claude Code(CLI / 데스크톱 Code 탭) — 원격 HTTP MCP + 고정 Bearer 토큰

### 1-1. 고정 Bearer 헤더로 붙을 수 있다

- 원격 서버는 HTTP(Streamable HTTP) 전송이 권장이다. 「HTTP servers are the recommended option for connecting to remote MCP servers.」 SSE는 「deprecated」. `type`은 `http`이고 `streamable-http`가 별칭이다.
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- 명령:
  ```bash
  claude mcp add --transport http secure-api https://api.example.com/mcp \
    --header "Authorization: Bearer your-token"
  ```
  JSON으로 넣는 방법:
  ```bash
  claude mcp add-json weather-api '{"type":"http","url":"https://api.weather.com/mcp","headers":{"Authorization":"Bearer token"}}'
  ```
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- `.mcp.json`(프로젝트 범위) 형식과 환경 변수 치환:
  ```json
  {
    "mcpServers": {
      "api-server": {
        "type": "http",
        "url": "${API_BASE_URL:-https://api.example.com}/mcp",
        "headers": { "Authorization": "Bearer ${API_KEY}" }
      }
    }
  }
  ```
  `${VAR}`, `${VAR:-default}` 두 형식을 `command`, `args`, `env`, `url`, `headers`에서 쓸 수 있다. `url`은 있는데 `type`이 없으면 stdio로 읽혀 설정 오류다.
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- 치환되지 않는 변수 이름이 있다. 「In a remote server's `url` and `headers`, Claude Code reads credential variables from your environment as empty rather than expanding them.」 대상은 Claude Code 자신의 자격 증명(`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`), 클라우드 공급자 자격 증명(`AWS_BEARER_TOKEN_BEDROCK`), 그 밖에 `HTTPS_PROXY`, `NPM_TOKEN` 같은 것. 「A name outside this set, such as `API_KEY`, expands as written.」 정의되지 않은 변수는 경고와 함께 `${VAR}` 글자 그대로 쓰인다.
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- 동적 헤더: 서버 항목의 `headersHelper`에 명령을 넣으면 연결할 때마다 실행해 stdout의 JSON 객체를 헤더로 합친다(10초 제한, 캐시 없음, 401/403이면 한 번 다시 실행 후 재시도). 프로젝트 `.mcp.json`이나 local 범위의 helper는 그 폴더의 신뢰 대화상자를 수락한 뒤에만 실행된다.
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- `Authorization` 헤더를 설정하면 그것이 그 서버의 자격 증명이고 OAuth로 넘어가지 않는다. 「If you configure an `Authorization` header, Claude Code uses it as the server's credential and doesn't fall back to OAuth for that server.」 / 「For a server that rejects your configured `Authorization` header while connecting, you see a failed connection with no OAuth fallback.」
  출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- `claude mcp add`는 자격 증명을 검증하지 않고 저장만 한다. 「The `claude mcp add` command saves the configuration without validating credentials」
  출처: https://code.claude.com/docs/en/mcp (2026-12-30) [요약 경유]

### 1-2. 설정 범위와 저장 위치

| 범위 | 적용 | 공유 | 저장 |
| - | - | - | - |
| Local(기본) | 현재 프로젝트 | 아니오 | `~/.claude.json` |
| Project | 현재 프로젝트 | 예(버전 관리) | 프로젝트 루트 `.mcp.json` |
| User | 모든 프로젝트 | 아니오 | `~/.claude.json` |

우선순위: Local → Project → User → 플러그인 제공 서버 → claude.ai 커넥터. 프로젝트 범위 서버는 대화형 세션에서 사용 전 승인을 묻는다.
출처: https://code.claude.com/docs/en/mcp (2026-12-30) [요약 경유]

### 1-3. 데스크톱 앱 Code 탭

- 「MCP servers configured in `~/.claude.json` or `.mcp.json` work in both」(CLI와 데스크톱 공유 설정 목록).
- 「The Desktop app loads MCP servers from `claude_desktop_config.json` into local Code tab sessions, alongside servers from `~/.claude.json` and `.mcp.json`.」 반대로 독립 CLI는 `claude_desktop_config.json`을 읽지 않는다(`claude mcp add-from-claude-desktop`으로 복사).
- 비교표: MCP 서버는 CLI에서 「`claude mcp add` command or a `.mcp.json` file」, 데스크톱에서 「Connectors UI for local and SSH sessions, or the shared configuration files」.
- claude.ai 커넥터는 데스크톱 로컬·SSH 세션에 「The desktop app delivers them in-process」.
출처: https://code.claude.com/docs/en/desktop , https://code.claude.com/docs/en/mcp (2026-12-30)

### 1-4. OAuth로 붙는 경우의 요구 사항

- 로그인: `/mcp`(세션 안) 또는 `claude mcp login <name>`(셸, `--no-browser` 가능). 서버가 `401` 또는 `403`을 돌려주면 인증이 필요한 서버로 표시된다. 토큰은 저장되고 자동 갱신된다. 「Authentication tokens are stored securely and refreshed automatically」
- 발견 순서: 「By default, Claude Code first checks RFC 9728 Protected Resource Metadata at `/.well-known/oauth-protected-resource`, then falls back to RFC 8414 authorization server metadata at `/.well-known/oauth-authorization-server`.」 「A custom server that returns a `WWW-Authenticate` header pointing to its authorization server gets the same automatic discovery as any other remote server.」 `oauth.authServerMetadataUrl`(https 필수)로 발견을 덮어쓸 수 있다.
- 클라이언트 등록: DCR을 쓰고, CIMD도 자동으로 찾는다. 「Claude Code also supports servers that use a Client ID Metadata Document (CIMD) instead of Dynamic Client Registration, and discovers these automatically.」 둘 다 안 되면 사전 등록 자격 증명: `--client-id`, `--client-secret`(마스킹 입력 또는 `MCP_CLIENT_SECRET`), `--callback-port`, 또는 JSON의 `oauth: { clientId, callbackPort, scopes, authServerMetadataUrl }`. 비밀이 없는 공개 클라이언트면 `--client-id`만.
- 리디렉트: 루프백. 등록 폼이 redirect URI를 물으면 `http://localhost:PORT/callback`. (v2.1.229는 `127.0.0.1`을 보냈고 v2.1.231에서 `localhost`로 복원.)
- 범위: `oauth.scopes`로 고정 가능. AS 메타데이터가 `offline_access`를 광고하면 덧붙인다.
- v2 런타임(v2.1.323 이상): MCP TypeScript SDK 2.x 기반, 프로토콜 2026-07-28 지원. 예상과 다른 issuer를 담은 인가 응답은 로그인 실패. 토큰 엔드포인트는 HTTPS 또는 `localhost`/`*.localhost`/`127.0.0.1`/`::1`이어야 자격 증명을 보낸다.
출처: https://code.claude.com/docs/en/mcp (2026-12-30)
- 서버 쪽 요구(Claude Code용 리디렉트 매칭): 「For Claude Code, accept a loopback redirect on any port.」 Claude Code의 CIMD(`https://claude.ai/oauth/claude-code-client-metadata`)는 `http://localhost/callback`과 `http://127.0.0.1/callback`을 선언하므로 포트를 무시하고 둘 다 맞춰야 한다.
  출처: https://claude.com/docs/connectors/building/authentication.md (2026-12-30). CIMD 문서 자체: https://claude.ai/oauth/claude-code-client-metadata (2026-12-30) [요약 경유: native, token auth `none`, grant `authorization_code`+`refresh_token`]

### 1-5. claude.ai 커넥터가 Claude Code에 나타나는 경로

- claude.ai 구독 로그인으로 Claude Code를 쓰면 claude.ai에 추가한 커넥터가 자동으로 보인다. `ANTHROPIC_API_KEY`·`ANTHROPIC_AUTH_TOKEN`·`apiKeyHelper`·서드파티 공급자·`CLAUDE_CODE_OAUTH_TOKEN`이 활성이면 불러오지 않는다.
- Claude Code에 직접 추가한 서버가 같은 URL의 claude.ai 커넥터보다 우선한다.
- `claude mcp add --web <name> <https-url>`로 터미널에서 claude.ai 계정에 커넥터를 추가할 수 있다(v2.1.330 이상, Pro/Max/Ultra; Team/Enterprise는 v2.1.332 이상). URL에 비밀이 들어 있어 보이면 거부한다(「That address looks like it has a secret」).
출처: https://code.claude.com/docs/en/mcp (2026-12-30)

---

## 2. claude.ai(웹·데스크톱 채팅·모바일) 커스텀 커넥터의 인증

### 2-1. 지원 인증 유형 — OAuth는 필수가 아니다

「A remote MCP server can let Claude in one of three ways: OAuth 2.0 … A static credential: Claude sends an API key or bearer token in a request header on every call. On a custom connector, the person who adds the connector enters it once … No authentication: the server accepts requests from anyone who has its URL」

| 유형 | 설명 | 가용성 |
| - | - | - |
| `oauth_dcr` | OAuth 2.0 + DCR(RFC 7591) | 기본 지원 |
| `oauth_cimd` | OAuth 2.0 + Client ID Metadata Document | 기본 지원 |
| `oauth_anthropic_creds` | Anthropic이 클라이언트 자격 증명 보관 | 디렉터리 등재용(개발자 포털) |
| `custom_connection` | 연결 시 URL·OAuth 클라이언트 입력 | `mcp-review@anthropic.com` 문의 |
| `static_headers` | 고정 자격 증명(API 키·bearer 토큰)을 요청 헤더로 | 「Custom connectors on Free, Pro, Max, Ultra, Team, and Enterprise plans」 |
| `none` | 인증 없음 | 기본 지원 |

출처: https://claude.com/docs/connectors/building/authentication.md (2026-12-30)

### 2-2. 고정 토큰(헤더)

- 헤더 이름: 「standard authentication header names such as `authorization`, `x-api-key`, and `x-auth-token` work for every connector.」 다른 이름은 Anthropic 승인 필요.
- 입력한 값이 그대로 전송된다. `Authorization`에는 스킴까지 적는다(`Bearer your-token`). 대화상자에 **Send as**가 있으면 **Authorization: Bearer**가 `Bearer `를 붙여 준다.
- 「Claude stores each header value securely, doesn't show it again after you save, and sends it on every request to your server.」 최대 4개.
- 대화상자의 선택지: **OAuth/Sign in now**, **Sign in when needed**, **API key**, **No sign-in**, (조직) **Auto-connect**. 「If the dialog doesn't offer **API key**, choose **No sign-in** and add the key under **Request headers**」
- OAuth 연결에서는 `Authorization`을 요청 헤더로 설정할 수 없다(OAuth가 그 헤더를 씀). 다른 헤더는 OAuth와 함께 쓸 수 있다.
- 추가한 뒤에는 인증 설정을 바꿀 수 없다. 「You can't change authentication settings after you add a connector.」 바꾸려면 제거 후 다시 추가.
- Team/Enterprise에서는 Owner가 넣은 한 값을 조직 전원이 쓴다.
출처: https://claude.com/docs/connectors/custom/add-unlisted , https://claude.com/docs/connectors/building/authentication.md (2026-12-30)

### 2-3. URL에 넣는 토큰

- 「Never accept it in the URL: don't read tokens from query parameters such as `?token=` or `?apiKey=`. URLs end up in server logs, proxies, and browser history, and the MCP authorization specification prohibits access tokens in the query string」
  출처: https://claude.com/docs/connectors/building/authentication.md (2026-12-30)
- 명세: 「Access tokens **MUST NOT** be included in the URI query string」
  출처: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md (2026-12-30)
- claude.ai UI가 비밀이 든 URL을 기술적으로 막는지는 **확인 못 함**. (`claude mcp add --web`은 막는다 — 1-5.)

### 2-4. OAuth를 쓸 때 Claude 쪽 요구 사항

- 따르는 명세 버전: 「Claude follows the 2025-03-26, 2025-06-18, and 2025-11-25 authorization specifications」
  출처: https://claude.com/docs/connectors/building (2026-12-30)
- 클라이언트 신원(커스텀 커넥터 대화상자의 **OAuth client**): ① Claude's OAuth client (CIMD) — 권장, ② Automatic registration (DCR), ③ Your own OAuth client(직접 등록한 client ID 입력, secret은 선택). **즉 DCR·CIMD 둘 다 없어도 ③으로 붙을 수 있다.**
  출처: https://claude.com/docs/connectors/custom/add-unlisted (2026-12-30)
- CIMD 선택 조건: 「Claude normally selects CIMD only when your authorization server metadata advertises both `"client_id_metadata_document_supported": true` and `"none"` in `token_endpoint_auth_methods_supported`, and otherwise falls back to DCR.」 DCR은 `registration_endpoint`가 있어야 한다.
- DCR의 부작용: 「DCR causes Claude to register a new client on every fresh connection」
- 리디렉트 URI(호스팅 표면: 웹·데스크톱·모바일·Cowork): 정확히 `https://claude.ai/api/mcp/auth_callback`.
- PKCE: 모든 인가 요청에 `code_challenge_method=S256`. AS는 S256을 지원해야 하고 메타데이터에 `"code_challenge_methods_supported": ["S256"]`.
- 발견: 인증 없는 요청에 `401` + `WWW-Authenticate: Bearer resource_metadata="…"`. 「The `401` status is required, because Claude doesn't honor a `WWW-Authenticate` header on a `200` response.」 포인터가 없으면 `/.well-known/oauth-protected-resource/<mcp-path>` → `/.well-known/oauth-protected-resource` 순으로 탐색. PRM의 `resource`는 사용자가 입력한 MCP URL과 정확히 같아야 하고, `authorization_servers`는 첫 항목만 쓴다. AS는 RFC 8414 또는 OIDC Discovery 메타데이터를 `/.well-known/`에서 제공.
- 범위: `401`의 `scope` → 없으면 PRM `scopes_supported`. AS 메타데이터에 `offline_access`가 있으면 덧붙인다.
- 토큰 엔드포인트: `application/x-www-form-urlencoded` 수용(`/register`는 `application/json`). 갱신 실패는 `invalid_grant`. 공개 클라이언트 연결에서는 refresh token 회전. Claude는 `401`에 반응해 갱신하고, 만료 5분 전부터 미리 갱신한다.
- 지연 한도: 발견·등록·토큰 엔드포인트 10초, refresh 30초.
- 지원 안 함: 머신 간 `client_credentials` 그랜트.
- 발견 문서는 URL별로 약 5분 캐시된다.
출처: https://claude.com/docs/connectors/building/authentication.md , https://claude.com/docs/connectors/building/lazy-authentication.md (2026-12-30)

### 2-5. 네트워크

- 「Claude connects to the server from Anthropic's infrastructure, so make sure that Claude can reach it from the public internet on port 443.」 데스크톱 앱을 써도 원격 커넥터는 Anthropic 클라우드에서 나간다. 방화벽이면 Anthropic 아웃바운드 IP 대역 허용: https://platform.claude.com/docs/en/api/ip-addresses
- 전송: Streamable HTTP 사용. 레거시 HTTP+SSE도 지원하지만 deprecated.
- 한도(claude.ai·Desktop): 도구 결과 약 150,000자, 도구 호출 240초.
- 초기화 실패의 흔한 원인으로 「Strict `Origin`-header validation」과 방화벽/WAF가 꼽힌다.
출처: https://claude.com/docs/connectors/custom/add-unlisted , https://claude.com/docs/connectors/building , https://claude.com/docs/connectors/building/testing.md (2026-12-30)

### 2-6. 요금제

- URL로 추가하는 커스텀 커넥터: 「Free, Pro, Max, Ultra, Team, and Enterprise plans」. 「On the Free plan, you can add one custom connector.」
- Team/Enterprise: Owner가 조직에 추가하고 구성원이 각자 Connect.
출처: https://claude.com/docs/connectors/custom/add-unlisted (2026-12-30)

### 2-7. 모바일

- 사용: 「A connected connector is available in your conversations on the web, desktop, and mobile.」 「Claude mobile app: remote connectors」
  출처: https://claude.com/docs/connectors/getting-started.md (2026-12-30)
- 추가: 「You can connect Claude to a new service on Claude, Claude Desktop, and Claude for iOS and Android. Installing connectors on mobile is currently in beta—Claude Desktop and web remain the primary path for custom connectors.」 「Once you connect to a service on Claude or Claude Desktop, it will be available to use the next time you log in... to your account on Claude for iOS or Android.」
  커스텀 커넥터 가용 표면은 「Custom connectors using remote MCP are available on Claude, Cowork, and Claude Desktop」으로 모바일이 빠져 있다.
  출처: https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities (2026-12-30) [요약 경유]
- **확인 못 함**: 모바일 앱 안에서 URL로 커스텀 커넥터를 새로 추가할 수 있는지. 문서는 "웹·데스크톱이 커스텀 커넥터의 주 경로"라고만 한다. 웹에서 추가한 *커스텀* 커넥터가 모바일에서 쓰인다는 문장은 일반 커넥터에 대한 문장(위)으로만 확인했다.
- 읽지 못한 문서: https://support.claude.com/en/articles/11503834-building-custom-connectors-via-remote-mcp-servers → HTTP 404 (2026-12-30).

---

## 3. OpenAI Codex CLI / ChatGPT

### 3-1. Codex CLI (및 ChatGPT 데스크톱 앱·IDE 확장)

- 서버 종류: STDIO, Streamable HTTP. 「The ChatGPT desktop app, Codex CLI, and IDE extension share this configuration.」
- `config.toml`의 Streamable HTTP 키: `url`(필수), `bearer_token_env_var`(「Environment variable name for a bearer token to send in `Authorization`」), `http_headers`(고정 헤더), `env_http_headers`(환경 변수에서 읽는 헤더), `auth`(`oauth` 기본 | `chatgpt`; 「Authentication to try after configured bearer tokens and authorization headers」).
  ```toml
  [mcp_servers.figma]
  url = "https://mcp.figma.com/mcp"
  bearer_token_env_var = "FIGMA_OAUTH_TOKEN"
  http_headers = { "X-Figma-Region" = "us-east-1" }
  ```
- OAuth: 「OAuth authentication, including Client ID Metadata Documents (CIMD) and Dynamic Client Registration (DCR)」. `codex mcp login <server>`(`--no-browser`, `--scopes`, `--oauth-client-registration cimd|dcr`, 기본 `auto`). 사전 등록 클라이언트: `codex mcp add example --url https://mcp.example.com --oauth-client-id my-client`(+ `--oauth-client-secret`). 설정 키 `mcp_servers.<id>.oauth.{client_id,client_secret,callback_port,callback_url}`, `scopes`, `oauth_resource`, 전역 `mcp_oauth_callback_port`, `mcp_oauth_callback_url`, `mcp_oauth_credentials_store`(`auto|file|keyring`).
- 자격 증명이 하나도 해석되지 않으면 인증 없이 연결할 수 있다.
- `codex mcp add`에 bearer용 CLI 플래그가 있는지는 **확인 못 함**(문서 페이지에는 `config.toml` 키만 보였다).
출처: https://learn.chatgpt.com/docs/extend/mcp?surface=cli (developers.openai.com/codex/mcp 가 308으로 넘어가는 주소), https://learn.chatgpt.com/docs/config-file/config-reference (2026-12-30) [요약 경유]

### 3-2. ChatGPT(웹) 커스텀 MCP 서버

- 원격 MCP 지원. 「Supported MCP protocols: SSE and streaming HTTP.」 추가 경로: ChatGPT Plugins → + → "Add custom MCP server" → URL(또는 Secure MCP Tunnel) → 인증 설정 → 위험 경고 확인 → "Create as a plugin".
  출처: https://developers.openai.com/api/docs/guides/developer-mode (2026-12-30) [요약 경유]
- 인증 선택지: 「Authentication options include OAuth, No authentication, and OAuth or no authentication.」 OAuth에서는 고정 클라이언트 자격 증명이 있으면 그것을, 없으면 CIMD 또는 DCR.
  출처: 같은 페이지 (2026-12-30) [요약 경유]
- **고정 API 키·bearer 토큰은 지원하지 않는다.** 지원 안 함 목록: API 키 또는 커스텀 bearer 자격 증명 / client credentials·서비스 계정·JWT bearer assertion / 고객 제공 mTLS 인증서.
- OAuth 요구: PRM(`/.well-known/oauth-protected-resource` 또는 401의 `WWW-Authenticate`), AS 메타데이터(`issuer`, `authorization_endpoint`, `token_endpoint`, `code_challenge_methods_supported`), PKCE S256 필수(광고 안 하면 미지원), `resource` 파라미터 전송, 등록은 CIMD(선호)·DCR·사전 정의 클라이언트. RFC 9207 `iss` 지원 시 리디렉트 `https://chatgpt.com/connector_platform_oauth_redirect`, 아니면 `https://chatgpt.com/connector/oauth/{callback_id}`.
  출처: https://developers.openai.com/plugins/build/auth.md (2026-12-30) [요약 경유]
- 요금제·플랫폼: 「ChatGPT Business and Enterprise/Edu customers on ChatGPT web」. Business는 admin/owner만 생성·게시. 모바일 FAQ 답: 「No - web only.」 Developer Mode를 먼저 켤 필요 없음(서버마다 위험 경고 확인).
  출처: https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt (2026-12-30) [요약 경유]
- **확인 못 함**: Plus/Pro 개인 요금제에서 커스텀 MCP를 추가할 수 있는지. 검색 요약은 "Pro 가능"이라는 다른 문서를 언급했지만 해당 문서(https://help.openai.com/en/articles/11487775-connectors-in-chatgpt)를 직접 읽었을 때는 그 내용이 없었다.

---

## 4. MCP 명세 최신판의 HTTP 인증 규정

### 4-1. 버전

- 최신 명세 날짜 버전: **2026-07-28** (`/specification/latest`가 이 버전을 가리킴). 직전 개정은 2025-11-25.
  출처: https://modelcontextprotocol.io/specification/latest , https://modelcontextprotocol.io/specification/2026-07-28/changelog.md (2026-12-30)

### 4-2. 인증 자체는 선택

「Authorization is **OPTIONAL** for MCP implementations. When supported:
- Implementations using an HTTP-based transport **SHOULD** conform to this specification.
- Implementations using an STDIO transport **SHOULD NOT** follow this specification, and instead retrieve credentials from the environment.
- Implementations using alternative transports **MUST** follow established security best practices for their protocol.」
출처: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md (2026-12-30)

### 4-3. 인증을 구현할 때의 MUST / SHOULD / MAY

| 항목 | 수준 | 원문 요지 |
| - | - | - |
| OAuth 2.1 (draft-ietf-oauth-v2-1-13) | AS **MUST** | 「Authorization servers **MUST** implement OAuth 2.1 with appropriate security measures for both confidential and public clients.」 |
| Protected Resource Metadata (RFC 9728) | MCP 서버 **MUST**, 클라이언트 **MUST** 사용 | PRM 문서에 `authorization_servers` 1개 이상 **MUST**. 발견은 ① 401의 `WWW-Authenticate`의 `resource_metadata` ② well-known URI(경로형 → 루트형) 중 하나를 서버가 **MUST** 구현. 클라이언트는 둘 다 **MUST** 지원. |
| AS 메타데이터 | AS는 RFC 8414 또는 OIDC Discovery 중 **적어도 하나 MUST**, 클라이언트는 둘 다 **MUST** | 경로 없는 issuer: `/.well-known/oauth-authorization-server` → `/.well-known/openid-configuration`. `issuer`가 조회에 쓴 식별자와 다르면 클라이언트는 **MUST NOT** 사용. |
| Client ID Metadata Document | AS·클라이언트 **SHOULD** | AS는 URL형 client_id를 만나면 문서를 **SHOULD** fetch, `client_id` 일치·redirect URI·JSON 구조 **MUST** 검증. `client_id_metadata_document_supported: true`로 광고. |
| Dynamic Client Registration (RFC 7591) | **MAY**, 그리고 **deprecated** | 「Dynamic Client Registration is deprecated as of protocol version `2026-07-28`」, 최소 12개월 유지 후 제거 대상. 하위 호환용. |
| 사전 등록 | 클라이언트 **SHOULD** 옵션 지원 | 클라이언트 우선순위(SHOULD): 사전 등록 → CIMD → DCR → 사용자에게 입력 요청. |
| PKCE | 클라이언트 **MUST** (S256) | AS 메타데이터에 `code_challenge_methods_supported`가 없으면 클라이언트는 **MUST** 진행 거부. OIDC Discovery를 쓰는 AS는 이 필드를 **MUST** 포함. |
| Resource Indicators (RFC 8707) | 클라이언트 **MUST** | 인가·토큰 요청 모두에 `resource`(MCP 서버의 canonical URI). |
| 토큰 전달 | **MUST** | `Authorization: Bearer <token>` 헤더, 모든 HTTP 요청에. 쿼리 문자열 **MUST NOT**. |
| 토큰 검증 | MCP 서버 **MUST** | 자신을 대상으로 발급됐는지(audience) 검증. 무효·만료는 **MUST** 401. 다른 토큰을 받거나 넘기면 **MUST NOT**. |
| `iss` (RFC 9207) | AS **SHOULD**, 클라이언트 검증 **MUST** | 향후 MUST로 올릴 예정이라고 명시. |
| 범위 | 서버 `WWW-Authenticate`에 `scope` **SHOULD** | 범위 부족은 403 + `insufficient_scope` **SHOULD**. |
| 오류 코드 | **MUST** | 401(인증 필요·토큰 무효), 403(범위·권한 부족), 400(잘못된 요청). |
| 통신 보안 | **MUST** | AS 엔드포인트는 HTTPS. redirect URI는 `localhost` 또는 HTTPS. |
| refresh token | 공개 클라이언트에 대해 AS **MUST** 회전 | access token은 짧게 **SHOULD**. 서버는 `offline_access`를 challenge·PRM에 **SHOULD NOT**. |
| redirect URI 검증 | AS **MUST** 정확 일치 | 클라이언트는 `state` **SHOULD**. |

출처: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md , …/authorization/client-registration.md , …/authorization/authorization-server-discovery.md , …/authorization/security-considerations.md (2026-12-30)

### 4-4. 2026-07-28에서 바뀐 것(인증·전송 관련)

- DCR deprecated(CIMD 권장). `iss` 검증 추가. 클라이언트 자격 증명은 issuer별로 묶음. DCR 시 `application_type` 지정 MUST.
- 전송: 프로토콜 수준 세션과 `Mcp-Session-Id` 제거, `initialize` 핸드셰이크 제거(stateless), `server/discover` 추가(서버 MUST), HTTP GET 엔드포인트를 `subscriptions/listen`으로 대체, POST에 `Mcp-Method`/`Mcp-Name` 헤더 필수. HTTP+SSE는 Deprecated.
- AS는 명세 범위 밖이며 MCP 서버와 같이 둘 수도, 따로 둘 수도 있다. 「It may be hosted with the resource server or a separate entity.」
출처: https://modelcontextprotocol.io/specification/2026-07-28/changelog.md , …/basic/authorization.md (2026-12-30)

### 4-5. 고정 Bearer 토큰과 명세의 관계

- 명세는 "고정(사전 공유) bearer 토큰" 방식을 별도로 정의하지 않는다. 명세가 정의하는 것은 OAuth 흐름이고, 그 자체가 OPTIONAL이다. 고정 토큰이 "명세 준수"인지에 대한 직접 문장은 **확인 못 함**.

---

## 5. Rust 공식 SDK `rmcp` (modelcontextprotocol/rust-sdk)

- 현재 버전: **3.17.1** (crates.io `updated_at` 2026-12-28). 최근 릴리스: 3.17.0(12-22), 3.16.0(12-17), 3.15.0(12-15), 3.14.0(12-14). 저장소 https://github.com/modelcontextprotocol/rust-sdk/
  출처: https://crates.io/api/v1/crates/rmcp (2026-12-30)
- 상태: MCP 공식 Rust 구현, tokio 기반. 명세 `2026-07-28` 구현, `2025-11-25` 이하와 호환. 3.x 마이그레이션 가이드 있음(discussion #969). 크레이트: `rmcp`, `rmcp-macros`.
  출처: https://raw.githubusercontent.com/modelcontextprotocol/rust-sdk/main/README.md (2026-12-30) [요약 경유]
- feature 목록(3.17.1): `auth`, `auth-client-credentials-jwt`, `auth-enterprise-managed`, `client`, `client-side-sse`, `elicitation`, `local`, `macros`, `request-state`, `reqwest`(+tls 변형), `schemars`, `server`, `server-side-http`, `skill-digest`, `skills-fs`, `tower`, `transport-async-rw`, `transport-child-process`, `transport-io`, `transport-streamable-http-client`(+reqwest, unix-socket), `transport-streamable-http-server`, `transport-streamable-http-server-session`, `transport-worker`, `which-command`.
  출처: https://crates.io/api/v1/crates/rmcp (2026-12-30)

### 5-1. axum에 Streamable HTTP 서버 올리기 — 있다

- feature `transport-streamable-http-server`. Tower 서비스라서 axum·hyper 라우터에 얹는다(예: `route_service("/mcp", service)`). stateless Streamable HTTP 제공. 2024-11-05의 독립 HTTP+SSE 전송은 의도적으로 제공하지 않는다.
  출처: README (2026-12-30) [요약 경유]
- 예제: `examples/servers/src/counter_streamhttp.rs` — `StreamableHttpService` + `LocalSessionManager`를 axum 라우터의 `/mcp`에 마운트. hyper 판 `counter_hyper_streamable_http.rs`, 2026-07-28 stateless 구독 예제 `subscriptions_streamhttp.rs`.
  출처: https://raw.githubusercontent.com/modelcontextprotocol/rust-sdk/main/examples/servers/README.md , …/examples/servers/src/counter_streamhttp.rs (2026-12-30) [요약 경유]

### 5-2. stdio 서버 — 있다

- feature `transport-io`(클라이언트·서버). 예제 `counter_stdio.rs`, `memory_stdio.rs` 등.
  출처: README, examples/servers/README.md (2026-12-30) [요약 경유]

### 5-3. OAuth 지원 범위

- **클라이언트 쪽은 구현돼 있다**(feature `auth`): PKCE S256 인가 코드 흐름, RFC 8707 `resource`, PRM(RFC 9728)·AS 메타데이터(RFC 8414/OIDC) 발견, 등록 우선순위(사전 등록 → CIMD → DCR), 403 `insufficient_scope` 범위 상향, 자동 토큰 갱신, RFC 9207 `iss` 검사, 선택적 엔터프라이즈 관리 인증.
  출처: https://raw.githubusercontent.com/modelcontextprotocol/rust-sdk/main/docs/OAUTH_SUPPORT.md (2026-12-30) [요약 경유]
- **서버 쪽(리소스 서버 토큰 검증 미들웨어, 인가 서버 구현, PRM 핸들러)은 크레이트에 보이지 않는다.** `rmcp::transport::auth` 모듈(3.17.1)의 항목은 `AuthClient`, `AuthorizationManager`, `AuthorizationSession`, `AuthorizedHttpClient`, `CredentialStore`, `OAuthState` 등 클라이언트용이고, 서버에서 재사용할 수 있는 것은 데이터 타입(`AuthorizationMetadata`, `ClientRegistrationResponse`, `OAuthClientConfig`) 정도다. 모듈 인덱스만 읽었으므로 크레이트 다른 곳에 서버용 코드가 있는지는 **확인 못 함**.
  출처: https://docs.rs/rmcp/latest/rmcp/transport/auth/index.html (2026-12-30) [요약 경유]
- 서버 예제 두 개:
  - `simple_auth_streamhttp.rs` — Authorization 헤더의 bearer 토큰으로 `/mcp` 보호. `/api/token/{id}`가 데모 토큰 발급.
  - `complex_auth_streamhttp.rs` — OAuth 인가 서버를 예제 안에서 손으로 작성. 라우트: `GET /oauth/authorize`, `POST /oauth/approve`, `GET /.well-known/oauth-protected-resource/mcp`, `GET /.well-known/oauth-authorization-server`, `POST /oauth/token`, `POST /oauth/register`, `/mcp`(토큰 검증 미들웨어, 401에 `WWW-Authenticate: Bearer resource_metadata=…`). **이 예제는 PKCE를 검증하지 않는다**(메타데이터에 S256을 광고하지만 `code_challenge`를 저장·검사하지 않고, `client_secret`도 확인하지 않음).
  출처: https://raw.githubusercontent.com/modelcontextprotocol/rust-sdk/main/examples/servers/README.md , …/examples/servers/src/complex_auth_streamhttp.rs (2026-12-30) [요약 경유]

### 5-4. 제3자 Rust 크레이트(공식 아님)

- `mcp-oauth` 0.3.1(2026-10-30, 개인 저장소 pecheriere/mcp-oauth, 총 다운로드 733): 「Reusable OAuth 2.1 layer for MCP servers, compatible with Claude.ai」. axum 라우터를 감싸는 `build_oauth_router(mcp_routes, config)`. 엔드포인트: `GET /.well-known/oauth-protected-resource`, `GET /.well-known/oauth-authorization-server`, `POST /register`(선택, DCR), `GET /authorize`(패스키 승인 페이지), `POST /token`(`authorization_code`, `refresh_token`). PKCE S256 강제, WebAuthn/패스키 로그인, 인메모리 상태. CIMD 언급 없음.
  출처: https://crates.io/api/v1/crates/mcp-oauth , https://raw.githubusercontent.com/pecheriere/mcp-oauth/main/README.md (2026-12-30) [요약 경유]

---

## 6. 단일 사용자가 자기 서버에 OAuth 인가 서버를 직접 구현하는 경우

### 6-1. 공식 가이드가 말하는 것

- Anthropic 문서의 예제 서버는 자기 자신이 인가 서버다. 「The example server acts as its own authorization server with stub `/authorize` and `/token` handlers.」 단, 그 핸들러는 스텁이고 실제 issuer로 바꾸라고 한다. CIMD를 쓰면 「you don't register Claude ahead of time, keep a client database, or run a Dynamic Client Registration (DCR) endpoint.」
  출처: https://claude.com/docs/connectors/building/lazy-authentication.md (2026-12-30)
- MCP 공식 튜토리얼은 직접 구현보다 기존 제품을 쓰라고 한다. 「Use an existing identity provider or authorization server product.」 「Don't write your own token validation.」 AS는 「a separate service or be hosted together with the MCP server」일 수 있다. 로컬 stdio 서버는 OAuth 대신 환경의 자격 증명을 쓴다.
  출처: https://modelcontextprotocol.io/docs/tutorials/security/authorization.md (2026-12-30)
- "개인 단일 사용자가 자체 AS로 claude.ai 커넥터를 붙였다"는 **Anthropic 공식 사례 문서는 확인 못 함**. 찾은 것은 위 예제 서버, rmcp의 `complex_auth_streamhttp.rs`, 제3자 크레이트 `mcp-oauth`다.
- 자체 호스팅 서버에서 claude.ai OAuth가 실패했다는 GitHub 이슈들(anthropics/claude-ai-mcp #82, #212, #215, #227 등)이 검색에 나왔으나 **이슈 본문은 직접 읽지 않았다(확인 못 함)**.

### 6-2. 문서에서 도출되는 최소 엔드포인트 목록 (claude.ai 커넥터 + OAuth)

문서가 요구하는 것을 모으면 다음과 같다. (출처: https://claude.com/docs/connectors/building/authentication.md , …/lazy-authentication.md , https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization.md 및 하위 문서, 2026-12-30)

1. **MCP 엔드포인트**(예: `POST /mcp`) — 토큰 없거나 무효면 `401` + `WWW-Authenticate: Bearer resource_metadata="https://…/.well-known/oauth-protected-resource/mcp"`. 유효 토큰이면 통과. 토큰이 자기 서버용인지(audience) 검증.
2. **`GET /.well-known/oauth-protected-resource/mcp`** 와 **`GET /.well-known/oauth-protected-resource`** — `resource`(= 사용자가 입력하는 MCP URL과 정확히 일치), `authorization_servers`(= issuer, 첫 항목만 쓰임), 예제는 `bearer_methods_supported: ["header"]`도 포함.
3. **`GET /.well-known/oauth-authorization-server`** — 예제의 필드: `issuer`, `authorization_endpoint`, `token_endpoint`, `scopes_supported`, `response_types_supported: ["code"]`, `grant_types_supported: ["authorization_code","refresh_token"]`, `token_endpoint_auth_methods_supported: ["none"]`, `code_challenge_methods_supported: ["S256"]`, `client_id_metadata_document_supported: true`.
4. **`GET /authorize`** — 사용자 로그인·동의 화면. `client_id`, `redirect_uri`(정확 일치 검증), `code_challenge`(S256), `state`, `resource`, `scope`를 받고 `code`(+`state`, 가능하면 `iss`)로 리디렉트. 동의 화면에 redirect URI 호스트명을 표시.
5. **`POST /token`** — `application/x-www-form-urlencoded`. `authorization_code`(PKCE `code_verifier` 검증)와 `refresh_token` 그랜트. 공개 클라이언트면 refresh token 회전, 만료된 refresh에는 `invalid_grant`. 10초 안에 응답.
6. **클라이언트 신원 — 아래 셋 중 하나**
   - CIMD: 엔드포인트 추가 없음. `/authorize`에서 URL형 `client_id`를 fetch해 문서의 `client_id`가 URL과 같은지, `redirect_uri`가 `redirect_uris`에 있는지 검증. 3번 메타데이터에 `client_id_metadata_document_supported: true`와 `"none"` 둘 다 있어야 Claude가 CIMD를 고른다.
   - DCR: **`POST /register`**(`application/json`, RFC 7591) + 메타데이터의 `registration_endpoint`. 새 연결마다 클라이언트가 등록된다.
   - 사전 등록: 엔드포인트 추가 없음. 서버가 정한 client ID를 커넥터 추가 대화상자의 "Your own OAuth client"에 입력.
7. **리디렉트 URI 허용 목록** — claude.ai(웹·데스크톱·모바일·Cowork): `https://claude.ai/api/mcp/auth_callback`. Claude Code도 OAuth로 붙일 거면 `http://localhost/callback`·`http://127.0.0.1/callback`을 포트 무시로 허용.

선택 사항: 토큰 폐기(revocation) 엔드포인트(Claude Code는 AS가 지원하면 로그아웃 때 폐기를 요청), `jwks_uri`(JWT를 외부에서 검증할 때. 같은 프로세스가 발급·검증하면 문서상 요구 없음 — 예제 메타데이터에도 없음).

---

## 7. 사실 기반 정리: 개인 서버가 가장 적은 구현으로 지원하려면

### (가) Claude Code만

문서가 말하는 최소 구성은 고정 bearer 헤더다.

- 서버: `/mcp`에서 `Authorization: Bearer <토큰>`을 검사한다. OAuth 엔드포인트는 필요 없다(명세상 인증은 OPTIONAL — 4-2).
- 클라이언트: `claude mcp add --transport http <name> <url> --header "Authorization: Bearer …"`(범위 local/user는 `~/.claude.json`에 저장) 또는 `.mcp.json`의 `headers`에 `${내가_정한_변수}`, 또는 `headersHelper`(1-1).
- 데스크톱 Code 탭도 `~/.claude.json`·`.mcp.json`의 서버를 읽는다(1-3).
- 같은 서버·같은 토큰으로 Codex CLI도 붙는다: `config.toml`의 `bearer_token_env_var` 또는 `http_headers`(3-1).
- 대안인 로컬 stdio 서버: 명세는 stdio에서 OAuth를 쓰지 말고 환경에서 자격 증명을 가져오라고 한다(4-2). rmcp에 stdio 전송(`transport-io`)이 있다(5-2).

### (나) claude.ai 웹·모바일까지

문서상 길이 셋이다.

1. **요청 헤더의 고정 토큰(`static_headers`)** — 커스텀 커넥터 추가 대화상자에서 API key 또는 Request headers에 `authorization` 값을 넣는다. Free 포함 모든 요금제에서 가능(Free는 커스텀 커넥터 1개). 서버 구현은 (가)와 같다. 다른 점: 요청이 Anthropic 클라우드에서 오므로 공용 인터넷 443으로 닿아야 하고, 토큰을 Anthropic이 보관하며, 추가 후에는 인증 설정을 못 바꾼다(제거 후 재추가)(2-2, 2-5).
2. **OAuth** — 6-2의 엔드포인트(1~5 + 클라이언트 신원 하나 + 리디렉트 허용). rmcp에는 서버 쪽 OAuth 구현이 없어 직접 작성하거나 제3자 크레이트를 쓰게 된다(5-3, 5-4).
3. **인증 없음(`none`)** — URL을 아는 누구나 호출 가능(2-1).

모바일: 웹·데스크톱에서 연결한 커넥터는 모바일 대화에서 쓸 수 있다고 문서가 말한다. 모바일 앱 안에서 커스텀 커넥터를 URL로 추가할 수 있는지는 확인 못 함(2-7).

claude.ai에 커넥터를 추가하면 claude.ai 구독 로그인 상태의 Claude Code에도 자동으로 나타난다(1-5).

### ChatGPT까지 포함하면

- ChatGPT 웹은 고정 API 키·bearer를 지원하지 않는다. OAuth 또는 인증 없음만 가능하다(3-2).
- 커스텀 MCP는 Business·Enterprise/Edu의 웹 전용으로 문서화돼 있고 모바일은 「No - web only」. 개인 요금제(Plus/Pro) 가능 여부는 확인 못 함(3-2).

### 클라이언트별 요약표

| 클라이언트 | 고정 Bearer 헤더 | OAuth | 인증 없음 | 비고 |
| - | - | - | - | - |
| Claude Code CLI / Code 탭 | 예 (`--header`, `headers`, `headersHelper`) | 예 (DCR·CIMD·사전 등록, 루프백 리디렉트) | 예 | Authorization 헤더가 있으면 OAuth로 넘어가지 않음 |
| claude.ai 웹·데스크톱 채팅 | 예 (Request headers, 모든 요금제) | 예 (CIMD·DCR·직접 등록, `https://claude.ai/api/mcp/auth_callback`) | 예 | Anthropic 클라우드에서 접속 |
| Claude 모바일 | 연결된 커넥터 사용 가능 | 같음 | 같음 | 모바일에서 커스텀 추가 가능 여부 확인 못 함 |
| Codex CLI (+ ChatGPT 데스크톱·IDE 공유 설정) | 예 (`bearer_token_env_var`, `http_headers`) | 예 (CIMD·DCR·사전 등록) | 예 | |
| ChatGPT 웹 | 아니오 | 예 (CIMD 선호·DCR·사전 정의) | 예 | Business·Enterprise/Edu, 웹 전용 |

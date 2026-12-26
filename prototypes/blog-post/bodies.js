const bodies = (() => {
  const code = (language, text) => ({ code: text, language })
  const h1 = (text) => ({ heading: 2, text })
  const h2 = (text) => ({ heading: 3, text })
  const h3 = (text) => ({ heading: 4, text })
  const p = (html) => `<p>${html}</p>`
  const quote = (...lines) => `<blockquote>${lines.map(p).join('')}</blockquote>`
  const callout = (...lines) => `<aside data-callout>${lines.map(p).join('')}</aside>`
  const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${p(cell)}</${tag}>`).join('')}</tr>`
  const table = (head, ...rows) => `<div data-table><table>${head ? `<thead>${row(head, 'th')}</thead>` : ''}<tbody>${rows.map((cells) => row(cells, 'td')).join('')}</tbody></table></div>`
  const image = (src, width, height, caption = '') => `<figure><img src="${src}" width="${width}" height="${height}" loading="lazy" alt="">${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`
  const drawn = (width, height, inside) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`)}`
  const phone = drawn(1170, 2532, `<rect width="1170" height="2532" fill="#f4f6f5"/><rect width="1170" height="260" fill="#2b6b45"/>${Array.from({ length: 11 }, (_, place) => `<rect x="70" y="${340 + place * 196}" width="1030" height="150" rx="28" fill="#fff" stroke="#dfe6e2" stroke-width="3"/><rect x="120" y="${385 + place * 196}" width="${420 + ((place * 137) % 400)}" height="26" rx="13" fill="#33413a"/><rect x="120" y="${431 + place * 196}" width="${640 + ((place * 91) % 240)}" height="18" rx="9" fill="#a9b8af"/>`).join('')}`)
  const tiny = drawn(40, 40, '<rect width="40" height="40" rx="8" fill="#2b6b45"/><path d="m11 20 6 6 12-13" fill="none" stroke="#fff" stroke-width="4"/>')
  const lake = '../../apps/server/static/covers/lake.svg'
  const forest = '../../apps/server/static/covers/forest.svg'

  const plain = [
    p('서버를 다시 띄웠는데도 휴대폰은 로그인된 채였다. 분명히 모든 세션을 지웠다고 생각했는데, 지난주 백업을 되살리면서 그 안에 있던 세션까지 함께 돌아온 것이었다.'),
    p('백업은 글만 담는 상자가 아니었다. 되살린 뒤에 무엇을 한 번 더 지워야 하는지, 하나씩 확인한 과정을 적어 둔다.'),
    h1('무슨 일이 있었나'),
    p('시험 삼아 데이터베이스를 지우고 일주일 전 백업으로 되돌렸다. 글은 잘 돌아왔다. 그런데 로그아웃해 둔 휴대폰에서 관리 화면이 그대로 열렸다.'),
    p('세션은 <code>sessions</code> 테이블에 있고, 백업은 그 테이블까지 담는다. 그날 로그아웃하며 지운 줄이 <strong>백업 안에는 아직 있었다.</strong>'),
    code('sql', "SELECT id, created_at, expires_at\nFROM sessions\nWHERE expires_at > now()\nORDER BY created_at DESC;"),
    h1('되살린 뒤에 지울 것'),
    p('되살리는 순서 끝에 한 줄을 더했다. 모든 기기에서 다시 로그인해야 하지만, 언제 만든 세션인지 모르는 것보다 낫다.'),
    code('bash', 'docker compose exec -T db pg_restore --clean --if-exists -U artisan -d artisan < backup.dump\ndocker compose exec db psql -U artisan -d artisan -c "DELETE FROM sessions;"'),
    callout('<strong>비밀번호도 예전 것으로 돌아온다.</strong> 백업한 뒤에 비밀번호를 바꿨다면, 되살린 다음에는 옛 비밀번호로 로그인된다.'),
    h2('확인하는 순서'),
    '<ol><li>로그인된 휴대폰을 그대로 둔다.</li><li>백업을 되살리고 세션을 지운다.</li><li>휴대폰에서 글을 고쳐 본다. 로그인 창이 떠야 한다.</li></ol>',
    table(['무엇', '백업에 있나', '되살린 뒤 할 일'], ['글과 카테고리', '있다', '없다'], ['세션', '있다', '모두 지운다'], ['올린 그림', '없다', '따로 옮긴다']),
    h1('남은 생각'),
    p('되살리기는 과거로 돌아가는 일이다. 그사이에 <em>일부러 없앤 것</em>까지 돌아온다는 걸 이번에 알았다.'),
    quote('지운 것을 기억하는 곳은 백업이 아니라 지금의 데이터베이스다.'),
  ]

  const wide = 'thread \'main\' panicked at apps/server/src/reading/store.rs:142:9: called `Result::unwrap()` on an `Err` value: Database(PgDatabaseError { severity: Error, code: "23505", message: "duplicate key value violates unique constraint \\"posts_number\\"", detail: Some("Key (blog_id, number)=(018f0c1e-7b1d-7c3a-9e52-4b6f0a1d2c3e, 128) already exists.") })'
  const messy = [
    p(''),
    p('안녕하세요!! ㅎㅎ 오늘은 https://docs.rs/sqlx/latest/sqlx/postgres/types/index.html#rust_decimal-numeric-and-something-that-never-ends-because-people-paste-whole-addresses 를 보고 따라 해 봤습니다'),
    h2('두 번째 단계 제목으로 시작하는 글'),
    p('줄을<br>이렇게<br>엔터로<br>나눈<br>문단'),
    p('띄어쓰기없이계속이어지는문장은어디서줄을바꿔야할지브라우저도모르기때문에화면밖으로나가기쉽고특히휴대폰에서는더그렇습니다'),
    h1('[해결] error[E0277]: the trait bound `chrono::NaiveDate: sqlx::Type&lt;sqlx::Postgres&gt;` is not satisfied 라는 아주 긴 제목'),
    code('text', wide),
    code('이름이 아주 긴 언어 (직접 적은 이름이라 무엇이든 들어온다)', '\tif (탭으로 들여쓴 코드) {\n\t\treturn "한글이 섞인 줄";\n\t}'),
    code('', 'x'),
    h1(''),
    p('바로 위에는 글자가 없는 제목이 있다.'),
    h1('정리'),
    h1('정리'),
    p('같은 제목이 두 번 나온다.'),
    table(['이름', '초당 요청', 'p50', 'p95', 'p99', '메모리', 'CPU', '오류', '비고'], ['axum', '48,210', '1.2ms', '3.8ms', '9.1ms', '38MB', '71%', '0', '기본 설정 그대로, 연결 256개'], ['spring-boot-starter-webflux', '21,904', '2.9ms', '11.4ms', '42.0ms', '412MB', '88%', '3', 'https://example.com/benchmarks/2026/spring-boot-webflux-reactor-netty-results.html'], ['express', '9,120', '6.1ms', '22.7ms', '91.3ms', '121MB', '100%', '17', '']),
    table(null, ['머리 줄이 없는 표', '값'], ['', '']),
    image(phone, 1170, 2532, '휴대폰 화면을 그대로 올린 세로로 긴 그림'),
    image(tiny, 40, 40),
    image(lake, 546, 210, '설명이 긴 그림이다. 찍은 날과 장소, 왜 이 그림을 골랐는지까지 적다 보면 설명이 두세 줄로 길어지는 일이 흔하다. 출처: https://example.com/photos/2026/12/lake-in-the-morning'),
    image(forest, 546, 210),
    '<ul><li>첫째<ul><li>둘째<ul><li>셋째<ul><li>넷째<ul><li>다섯째 단계까지 들어간 목록에서 줄이 길어지면 휴대폰에서는 글자가 몇 개 남지 않는다</li></ul></li></ul></li></ul></li></ul></li><li></li></ul>',
    '<ol start="998"><li>998부터 시작하는 번호</li><li>번호가 세 자리를 넘으면</li><li>왼쪽으로 삐져나간다</li></ol>',
    quote('인용 안의 긴 주소 https://example.com/a/very/long/path/that/keeps/going/and/going/without/any/space', ''),
    callout('<a href="https://example.com">링크</a>, <code>let 아주_긴_이름을_가진_변수 = some_module::another_module::function_name(argument);</code>, <s>지운 글자</s>, <u>밑줄</u>, <strong><em>굵고 기운 글자</em></strong>'),
    '<hr>',
    '<hr>',
    h3('셋째 단계 제목'),
    p('🎉🎉🎉 مرحبا テスト Ω≈ç√∫˜µ'),
    p(''),
    p(''),
  ]

  const chapters = ['설치', '설정', '첫 실행', '연결', '조회', '저장', '트랜잭션', '오류', '테스트', '배포', '되돌리기', '로그', '알림', '정리']
  const long = chapters.flatMap((name, place) => [
    h1(`${place + 1}. ${name}`),
    ...['왜 필요한가', '해 본 것', place % 4 === 1 ? '생각대로 되지 않아서 처음부터 다시 살펴본 부분과 그때 남긴 기록' : '남은 문제'].flatMap((title) => [
      h2(title),
      p('처음에는 간단해 보였다. 문서에 적힌 대로 따라 했고, 내 컴퓨터에서는 바로 됐다. 문제는 다른 곳에서 돌렸을 때 나왔다. 무엇이 다른지 하나씩 지워 가며 찾았고, 그 과정에서 당연하다고 여긴 것 몇 가지가 틀렸다는 걸 알았다.'),
      p('다음에 같은 일을 할 때 바로 꺼내 볼 수 있도록 순서대로 적어 둔다. 먼저 상태를 확인하고, 하나만 바꾸고, 다시 확인한다.'),
    ]),
  ])

  const only = [
    code('rust', Array.from({ length: 30 }, (_, place) => `pub async fn step_${place + 1}(pool: &PgPool) -> Result<u32, sqlx::Error> {\n    let row = sqlx::query!("SELECT ${place + 1} AS value").fetch_one(pool).await?;\n    // 값이 없으면 0으로 본다\n    Ok(row.value.unwrap_or(0) as u32)\n}`).join('\n\n')),
  ]

  return { plain, messy, long, code: only, short: [p('일단 적어 둔다.')], empty: [] }
})()

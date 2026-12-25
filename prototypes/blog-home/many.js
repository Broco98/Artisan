const many = (() => {
  let seed = 20261225
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
  const pick = (list) => list[Math.floor(random() * list.length)]
  const number = (from, to) => from + Math.floor(random() * (to - from + 1))

  const names = [
    ['개발', ['백엔드', '프론트엔드', '데이터베이스', 'Rust', 'Kotlin & Spring Boot 3.x 마이그레이션 기록', '알고리즘', '인프라', '테스트', '디버깅', 'CS', '책 정리']],
    ['회고', ['주간', '월간', '연간']],
    ['사이드 프로젝트 (진행 중인 것과 그만둔 것을 전부 모아 두는 곳)', ['Artisan', 'ferry', '이름 못 정함']],
    ['에세이', []],
    ['독서', ['소설', '비문학']],
    ['AI/ML', []],
    ['여행', ['제주', '교토', '리스본']],
    ['요리', []],
    ['English', []],
    ['2023 부트캠프', ['과제', '팀 프로젝트']],
    ['러닝', []],
    ['사진', []],
    ['Etc.', []],
    ['임시', []],
  ]
  const topics = names.map(([name, children], place) => ({
    id: `t${place}`,
    name,
    children: children.map((child, inside) => ({ id: `t${place}-${inside}`, name: child })),
  }))

  const plain = {
    t0: ['커넥션 풀이 말라 버린 날', '인덱스를 걸었는데 더 느려졌다', '캐시를 지우는 일은 왜 어려운가', '타임아웃은 어디에 두어야 하나', '에러 메시지를 고쳐 쓰기', '트랜잭션 격리 수준 다시 정리', '배포가 새벽에 실패했다', 'N+1 문제를 테스트로 막기'],
    t2: ['저장 버튼을 없애고 나서', '이름을 세 번 바꿨다', '그만두기로 한 이유', '첫 사용자는 나였다'],
    t3: ['산책에서 돌아오는 길', '제목 없는 메모의 쓸모', '비 오는 날의 작업실', '일찍 일어난 날', '오래된 의자'],
    t4: ['다 읽지 못한 책', '밑줄만 다시 읽기', '여름에 읽은 것들'],
    t6: ['버스를 놓치고 본 것', '골목이 많은 동네', '비행기 안에서 쓴 글'],
  }
  const others = ['정리', '메모', '다시 해 보기', '처음 해 본 것', '기록']
  const messy = [
    '[해결] error[E0502]: cannot borrow `*self` as mutable because it is also borrowed as immutable',
    'Vec<T>와 &[T]의 차이, 그리고 <T: AsRef<[u8]>>를 쓰는 이유',
    '회고',
    '회고',
    '제목 수정 예정',
    '🚀🚀🚀 드디어 배포!!!!!!!! 🎉🎉',
    'https://github.com/launchbadge/sqlx/issues/3150#issuecomment-2024099231',
    '스프링부트에서제이피에이를쓸때영속성컨텍스트가언제비워지는지정리한글입니다',
    'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ',
    '',
    '   ',
    'a',
    '(임시) (수정중) ★중요★ 면접 준비 1탄 - 운영체제, 네트워크, 데이터베이스, 자료구조, 알고리즘, 디자인 패턴 총정리 [2024년 최신판] (계속 업데이트 예정입니다)',
    'How I accidentally deleted the staging database on a Friday afternoon, and everything we changed afterwards',
    'テストが時々だけ失敗するとき',
    'مرحبا: 오른쪽에서 왼쪽으로 쓰는 글자 넣어 보기',
    'TIL',
    'TIL',
    'TIL 2 (진짜 최종) (2)',
  ]
  const openings = [
    '열 번에 한 번 실패하는 테스트를 다시 돌리기만 하며 사흘을 보냈다. 순서를 고정하자 실패하는 짝이 드러났다.',
    '정리해 두지 않으면 또 찾아볼 것 같아서 적는다.',
    '',
    'https://docs.rs/sqlx/latest/sqlx/',
    '안녕하세요!',
  ]

  const titleOf = (topic, day) => {
    const [top] = topic.split('-')
    const [year, month, date] = day.split('-').map(Number)
    if (random() < 0.12) return pick(messy)
    if (topic === 't0-5') return `백준 ${number(1000, 29999)}번 풀이`
    if (top === 't1') return pick([`${year}년 ${month}월 회고`, `${month}월 ${Math.ceil(date / 7)}주 차 기록`, `주간 기록 #${number(1, 240)}`])
    if (random() < 0.15) return `TIL ${day}`
    if (plain[top]) return pick(plain[top])
    return `${topics[Number(top.slice(1))].name} ${pick(others)}`
  }
  const places = topics.flatMap((topic, place) => {
    const inside = [topic.id, ...topic.children.map((child) => child.id)]
    const weight = [9, 5, 2, 2, 2][place] ?? 1
    return inside.flatMap((id) => Array(weight).fill(id))
  })
  const yearly = [[2026, 148], [2025, 171], [2024, 203], [2023, 96], [2022, 3], [2020, 1], [2019, 18]]
  const posts = yearly
    .flatMap(([year, amount]) =>
      Array.from({ length: amount }, () => {
        const month = year === 2024 && random() < 0.25 ? 3 : number(1, 12)
        const date = month === 3 && random() < 0.4 ? 14 : number(1, month === 12 && year === 2026 ? 24 : 28)
        const day = [year, month, date].map((part) => String(part).padStart(2, '0')).join('-')
        const topic = pick(places)
        return { title: titleOf(topic, day), topic, date: day, minutes: random() < 0.01 ? 187 : number(1, 14), text: pick(openings) }
      }),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  posts[0] = { ...few.posts[0], topic: 't0-0' }
  return {
    blog: {
      name: 'broco의 이것저것 적어 두는 개발 블로그 (구 티스토리에서 이사 왔어요)',
      tagline: '',
      links: ['github', 'threads'],
      intro: '백엔드 개발자입니다. 2019년부터 여기저기 흩어 둔 글을 한곳에 모으고 있어요. 옛날 글에는 지금과 생각이 다른 내용도 있고, 이제는 맞지 않는 코드도 있습니다. 틀린 곳을 발견하면 알려 주세요. 문의: broco@example.com',
    },
    topics,
    posts,
  }
})()

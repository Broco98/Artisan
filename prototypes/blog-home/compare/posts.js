const blog = {
  name: 'broco의 블로그',
  tagline: '만들면서 배운 것을 적는다',
  intro: '혼자 쓰는 도구를 만들고, 그 과정에서 막힌 일과 푼 방법을 적습니다. 가끔은 산책하다 떠오른 생각도 남깁니다.',
}

const topics = [
  { id: 'study', name: '공부', children: [{ id: 'dev', name: '개발' }, { id: 'design', name: '디자인' }] },
  { id: 'essay', name: '에세이', children: [] },
  { id: 'make', name: '만들기', children: [] },
]

const posts = [
  { title: '세션을 지우면 무엇이 남는가', topic: 'dev', date: '2026-12-25', minutes: 6, cover: 'forest', text: ['서버를 다시 띄웠는데도 휴대폰은 로그인된 채였다. 분명히 모든 세션을 지웠다고 생각했는데, 지난주 백업을 되살리면서 그 안에 있던 세션까지 함께 돌아온 것이었다.', '백업은 글만 담는 상자가 아니었다. 되살린 뒤에 무엇을 한 번 더 지워야 하는지, 하나씩 확인한 과정을 적어 둔다.'] },
  { title: '산책에서 돌아오는 길', topic: 'essay', date: '2026-12-09', minutes: 2, cover: 'sunset', text: ['해가 넘어갈 무렵 작은 호수를 한 바퀴 돌았다. 노을이 물속으로 들어오자 발걸음이 느려졌다. 돌아오는 길에는 아침에 풀리지 않던 문제가 조금 다르게 보였다.'] },
  { title: '내 블로그를 직접 만든 이유', topic: 'make', date: '2026-12-02', minutes: 5, cover: null, text: ['몇 해 전 적어 둔 글의 주소가 사라졌다. 앞으로 쓰는 글에는 직접 관리할 수 있는 주소를 주고 싶었다.'] },
  { title: '커서로 읽는 긴 목록', topic: 'dev', date: '2026-11-27', minutes: 8, cover: null, text: ['쪽 번호로 목록을 넘기다가 같은 글을 두 번 봤다. 그사이 새 글이 올라와 한 칸씩 밀린 탓이었다. 마지막으로 본 글을 기억하는 방식으로 바꿨다.'] },
  { title: '활자를 고르는 시간', topic: 'design', date: '2026-11-18', minutes: 4, cover: 'lake', text: ['같은 글을 여러 글꼴로 인쇄해서 책상 위에 놓았다. 다음 날 다시 읽고 싶은 쪽을 남겨 두었다.'] },
  { title: '제목 없는 메모의 쓸모', topic: 'essay', date: '2026-11-06', minutes: 2, cover: null, text: ['휴대폰으로 짧은 메모를 쓸 때 가장 먼저 필요한 건 커서 하나다. 제목을 나중에 붙이기로 하니 생각을 조금 더 자주 붙잡게 됐다.'] },
  { title: '저장 버튼을 없애고 나서', topic: 'make', date: '2026-10-29', minutes: 7, cover: 'sea', text: ['자동으로 저장되는데도 자꾸 저장 버튼을 찾았다. 버튼을 되살리는 대신, 저장됐다는 말을 어디에 둘지 고민했다.'] },
  { title: 'Rust 소유권 복습', topic: 'dev', date: '2026-10-14', minutes: 9, cover: null, text: ['함수에 문자열을 건넨 뒤에도 원래 변수를 쓰려면 참조를 넘긴다. 짧은 예제로 빌림과 이동의 차이를 다시 살펴봤다.'] },
  { title: '여백을 숫자로 정하기', topic: 'design', date: '2026-10-03', minutes: 5, cover: null, text: ['눈으로 맞춘 간격은 화면이 늘어날수록 조금씩 달라졌다. 여덟 가지 숫자만 쓰기로 하고 나니 고르는 시간이 줄었다.'] },
  { title: '비 오는 날의 작업실', topic: 'essay', date: '2026-09-21', minutes: 3, cover: 'forest', text: ['창문을 조금 열어 두고 일했다. 빗소리가 커질 때마다 손을 멈췄고, 그때마다 문장이 하나씩 짧아졌다.'] },
  { title: '테스트가 가끔만 실패할 때', topic: 'dev', date: '2026-09-08', minutes: 11, cover: null, text: ['열 번에 한 번 실패하는 테스트를 다시 돌리기만 하며 사흘을 보냈다. 순서를 고정하자 실패하는 짝이 드러났다.'] },
  { title: '첫 글', topic: 'make', date: '2026-08-30', minutes: 1, cover: null, text: ['빈 화면을 오래 보고 있었다. 무엇을 쓸지보다 어디에 남길지를 먼저 정했고, 여기가 그 자리다.'] },
]

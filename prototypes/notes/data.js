const HOUR = 3600000
const DAY = 24 * HOUR

const shelves = [
  { id: 'make', name: '만드는 일' },
  { id: 'read', name: '읽은 것' },
  { id: 'days', name: '지내는 일' },
]

const writtenNotes = [
  [0.4, '기능을 더하는 것보다 빼는 쪽이 설명할 게 많다. #만들기'],
  [2.2, '산책하다 떠오른 제목: 덜 만드는 연습 #글감'],
  [5, '카페 창가 자리에 앉으면 글이 잘 써진다. 자리 때문인지, 휴대폰을 가방에 넣어 두기 때문인지는 아직 모르겠다. #일상'],
  [27, '메뉴를 아홉 개에서 세 개로 줄였더니 무엇을 만들고 있었는지 보였다.\n\n남긴 기준은 하나였다. 어제 내가 실제로 눌렀는가.'],
  [31, '다시 읽을 글\nhttps://example.com/slow-software #읽을것'],
  [33, '저장 단추를 없애고 나서 "저장됐나?" 하는 걱정이 새로 생겼다. 없앤 자리에 무엇을 남길지도 디자인이다.'],
  [54, '회의에서 "나중에"라고 말한 것들의 목록을 만들어 보자. 한 달 뒤에 몇 개나 남아 있을까? #글감'],
  [76, '엄마가 김치 담그는 순서\n1. 배추 절이기 (여섯 시간)\n2. 풀 쑤기\n3. 양념은 하루 전에\n4. 갓은 나중에 넣기 #일상'],
  [101, '이름을 짓기 어려우면 아직 무엇인지 모르는 것이다. #만들기'],
  [127, '읽는 사람을 떠올리면 문장이 짧아진다. 떠올리지 않으면 정확해진다. 둘 다 필요한데 순서가 있는 것 같다.'],
  [150, '버스에서 본 간판: 오늘 할 일은 오늘 문 닫기 전까지'],
  [201, '테스트 이름을 문장으로 쓰니까 문서가 필요 없어졌다. 대신 테스트 이름을 고치는 일이 늘었다.'],
  [246, '겨울에는 오후 네 시가 하루의 끝처럼 느껴진다. #일상'],
  [8760, '올해는 적게 시작하고 많이 끝내고 싶다.'],
]

const COVERS = '../../apps/server/static/covers'
const noteExtras = {
  1: { chain: ['덜 만드는 것도 만드는 일이다.', '무엇을 뺐는지 적어 두면 그게 글이 될지도.'] },
  2: { picture: `${COVERS}/forest.jpg` },
  6: { picture: `${COVERS}/sea.jpg` },
  10: { picture: `${COVERS}/sunset.jpg` },
}

const writtenPosts = [
  [9, '첫 화면에서 지운 것들', '처음에는 숫자가 많았다. 오늘 쓴 글, 이번 주에 쓴 글, 모두 쓴 글. 숫자는 늘 정확했지만 나는 한 번도 그 숫자를 보고 글을 쓰지 않았다.\n\n그래서 하나씩 지웠다. 지우고 며칠을 지내 보고, 불편하지 않으면 그대로 두었다.', 'make', true],
  [52, '느린 도구를 고르는 이유', '빠른 도구는 생각보다 먼저 도착한다. 느린 도구는 생각이 따라올 시간을 준다. 종이에 쓰면 고칠 수 없으니 쓰기 전에 한 번 더 읽는다.', 'read', true],
  [98, '', '제목을 못 정한 글. 이사하면서 버린 물건을 적어 두고 싶었다. 적다 보니 버리지 못한 물건이 더 길어졌다.', '', false],
  [170, '일요일 아침의 순서', '물을 끓이고, 창문을 열고, 어제 쓰다 만 글을 연다. 순서가 정해져 있으면 시작하기가 쉽다.', 'days', false],
  [340, '이름 짓기의 어려움', '변수 이름과 글 제목은 닮았다. 둘 다 마지막에 정해지고, 둘 다 처음에 정한 척한다.', 'make', true],
]

function sampleItems(amount) {
  const now = Date.now()
  const note = ([hours, text], at) => ({
    chain: (noteExtras[at]?.chain ?? []).map((part) => ({ text: part })),
    picture: noteExtras[at]?.picture ?? '',
    id: `n${at}`, kind: 'note', title: '', text, at: now - hours * HOUR, shelf: '', open: false, from: [], into: '' })
  const post = ([hours, title, text, shelf, open], at) => ({ id: `p${at}`, kind: 'post', title, text, at: now - hours * HOUR, shelf, open, from: [], into: '' })
  if (amount === 'none') return []
  const some = [...writtenNotes.map(note), ...writtenPosts.map(post)]
  if (amount !== 'many') return some
  return Array.from({ length: 24 }, (_, round) =>
    some.map((item) => ({ ...item, id: `${item.id}-${round}`, at: item.at - round * 15 * DAY })),
  ).flat()
}

const DAY = 86400000
const blog = {
  name: '느린 작업실',
  intro: '무언가를 만들고, 덜어 내고, 다시 씁니다.\n가끔은 읽은 책 이야기도 합니다.',
  face: '../../apps/server/static/covers/lake.jpg',
  host: 'slow.example',
}

const shelves = [
  { id: 'make', name: '만드는 일', children: [{ id: 'design', name: '화면' }, { id: 'server', name: '서버' }] },
  { id: 'read', name: '읽은 것', children: [] },
  { id: 'days', name: '지내는 일', children: [] },
]

const removed = `<p>처음에는 숫자가 많았다. 오늘 쓴 글, 이번 주에 쓴 글, 모두 쓴 글. 숫자는 늘 정확했지만 나는 한 번도 그 숫자를 보고 글을 쓰지 않았다.</p><h2>지우는 순서</h2><p>하나씩 지웠다. 지우고 사흘을 지내 보고, 불편하지 않으면 그대로 두었다.</p><ul><li>오늘 쓴 글 수</li><li>주간 그래프</li><li>인사말</li></ul><h2>남은 것</h2><p>글쓰기 단추 하나와 어제 쓰다 만 글이 남았다.</p><blockquote><p>빈 화면이 아니라, 할 일이 하나뿐인 화면.</p></blockquote>`
const removedNow = `<p>처음에는 숫자가 많았다. 오늘 쓴 글, 이번 주에 쓴 글, 모두 쓴 글. 숫자는 늘 정확했지만 나는 한 번도 그 숫자를 보고 글을 쓰지 않았다.</p><h2>지우는 순서</h2><p>하나씩 지웠다. 지우고 일주일을 지내 보고, 한 번도 찾지 않았으면 그대로 두었다.</p><ul><li>오늘 쓴 글 수</li><li>주간 그래프</li><li>인사말</li></ul><aside data-callout><p>찾지 않은 것과 불편하지 않은 것은 다르다. 찾았는지만 세었다.</p></aside><h2>남은 것</h2><p>글쓰기 단추 하나와 어제 쓰다 만 글이 남았다.</p><blockquote><p>빈 화면이 아니라, 할 일이 하나뿐인 화면.</p></blockquote>`
const session = `<p>서버를 다시 띄웠는데도 휴대폰은 로그인된 채였다. 지난주 백업을 되살리면서 그 안에 있던 세션까지 함께 돌아온 것이었다.</p><h2>무슨 일이 있었나</h2><p>시험 삼아 데이터베이스를 지우고 일주일 전 백업으로 되돌렸다. 지운 세션이 <strong>백업 안에는 아직 있었다.</strong></p><div data-code-block><div data-code-head><span data-code-language>sql</span></div><pre><code>DELETE FROM sessions;</code></pre></div><h2>되살린 뒤에 할 일</h2><ol><li>로그인된 휴대폰을 그대로 둔다.</li><li>백업을 되살리고 세션을 모두 지운다.</li><li>휴대폰에서 로그아웃됐는지 본다.</li></ol>`

const written = [
  { id: 14, title: '', shelf: '', days: 0.1, body: '<p>제목은 아직 모르겠다. 이사하면서 버린 물건을 적어 두고 싶었는데, 적다 보니 버리지 못한 물건이 더 길어졌다.</p>' },
  { id: 13, title: '덜 만드는 연습', shelf: 'design', days: 0.4, cover: 'sunset', body: '<p>기능을 더하는 것보다 빼는 쪽이 설명할 게 많다. 더한 것은 화면에 보이지만, 뺀 것은 아무도 묻지 않기 때문이다.</p><h2>어제 눌렀는가</h2><p>메뉴를 아홉 개에서 세 개로 줄였다. 기준은 하나였다. 어제 내가 실제로 눌렀는가.</p>' },
  { id: 12, title: '첫 화면에서 지운 것들', shelf: 'design', days: 3, body: removedNow, was: { title: '첫 화면에서 지운 것', body: removed } },
  { id: 11, title: '세션을 지우면 무엇이 남는가', shelf: 'server', days: 9, body: session, open: true },
  { id: 10, title: '여름에 읽은 것들', shelf: 'read', days: 15, body: '<p>세 권을 끝까지 읽었고 다섯 권은 중간에 덮었다. 덮은 책 이야기를 더 하고 싶다.</p>' },
  { id: 9, title: '느린 도구를 고르는 이유', shelf: 'read', days: 24, open: true, body: '<p>빠른 도구는 생각보다 먼저 도착한다. 느린 도구는 생각이 따라올 시간을 준다.</p><h2>종이</h2><p>종이에 쓰면 고칠 수 없으니 쓰기 전에 한 번 더 읽는다.</p>' },
  { id: 8, title: '이름 짓기의 어려움', shelf: 'make', days: 41, open: true, body: '<p>변수 이름과 글 제목은 닮았다. 둘 다 마지막에 정해지고, 둘 다 처음에 정한 척한다.</p>' },
  { id: 7, title: '일요일 아침의 순서', shelf: 'days', days: 52, body: '<p>물을 끓이고, 창문을 열고, 어제 쓰다 만 글을 연다. 순서가 정해져 있으면 시작하기가 쉽다.</p>' },
  { id: 6, title: '오류 문구를 고쳐 쓰기', shelf: 'server', days: 73, open: true, body: '<p>무엇이 잘못됐는지보다 이제 무엇을 하면 되는지를 먼저 적는다.</p>' },
  { id: 5, title: '산책로를 바꾼 뒤', shelf: 'days', days: 96, open: true, body: '<p>같은 시간에 다른 길로 걸었더니 다른 생각을 했다.</p>' },
  { id: 4, title: '빈 칸을 남겨 두는 법', shelf: 'design', days: 130, open: true, body: '<p>여백은 남은 자리가 아니라 정한 자리다.</p>' },
]

const gathered = [
  { text: '저장 단추를 없애고 나서 "저장됐나?" 하는 걱정이 새로 생겼다. 없앤 자리에 무엇을 남길지도 디자인이다.', tags: ['화면'], days: 0.2 },
  { url: 'https://quiet-tools.example/less', site: 'quiet-tools.example', name: '덜어 내는 도구에 대하여', about: '기능을 줄인 뒤 사람들이 무엇을 다시 찾았는지 1년 동안 적은 기록.', picture: '../../apps/server/static/covers/forest.jpg', text: '줄인 뒤에 "다시 찾은 것"을 센 점이 좋다. 나도 세어 보기.', tags: ['화면', '글감'], days: 1 },
  { text: '이름을 짓기 어려우면 아직 무엇인지 모르는 것이다.', tags: ['글감'], days: 3 },
  { url: 'https://backup-notes.example/restore', site: 'backup-notes.example', name: '백업은 되살려 봐야 백업이다', about: '되살리기 연습을 매달 하는 팀의 점검표.', text: '', tags: ['서버'], days: 6 },
  { picture: '../../apps/server/static/covers/sea.jpg', text: '표지 색 참고. 바다색과 주황색 하나.', tags: ['화면'], days: 8 },
  { text: '읽는 사람을 떠올리면 문장이 짧아진다. 떠올리지 않으면 정확해진다. 순서가 있는 것 같다.', tags: ['글감'], days: 12 },
]

const covers = { forest: '숲', lake: '호수', sea: '바다', sunset: '노을' }
const coverOf = (name) => `../../apps/server/static/covers/${name}.jpg`

function samplePosts(amount) {
  const one = ({ days, open, was, ...post }, shift = 0) => {
    const at = Date.now() - (days + shift) * DAY
    const now = { title: post.title, shelf: post.shelf, body: post.body, cover: post.cover ?? '' }
    return { ...post, cover: now.cover, at, out: was ? { ...now, ...was, at } : open ? { ...now, at } : null }
  }
  if (amount === 'none') return []
  if (amount !== 'many') return written.map((post) => one(post))
  return Array.from({ length: 30 }, (_, round) => written.map((post) => one({ ...post, id: post.id + (29 - round) * 20 }, round * 140))).flat()
}

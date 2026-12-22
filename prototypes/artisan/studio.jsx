import React, {useState, useRef, useEffect, useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {Editor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import {Placeholder} from '@tiptap/extensions'
import {PanelLeft, Monitor, Smartphone, Undo2, Redo2, Search, Plus, FileText, Rows3, LayoutGrid, ArrowDownWideNarrow, ArrowUpWideNarrow, Globe, ChevronDown, ChevronRight, Folder, Inbox, Ellipsis, ArrowUpRight, ArrowLeft, Check, Eye, X, ImagePlus, Image as Picture, Bold, Italic, Strikethrough, Quote, Heading2, Heading3, List, ListOrdered, Code, Minus, SquarePen, Type, LockKeyhole, Send, BookOpen, CheckCheck, CornerDownLeft} from 'lucide-react'
import {Illustration} from './illustrations.jsx'
import {Landscape} from './landscape.jsx'
import {Print} from './print.jsx'
import './style.css'

const today=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'}).format(new Date())
const cls=(...args)=>args.filter(Boolean).join(' ')
const topics0=[
 {id:1,name:'작업 노트'},
 {id:2,name:'공부'},
 {id:3,name:'디자인',parent:2},
 {id:4,name:'개발',parent:2},
 {id:5,name:'수집함'},
 {id:6,name:'에세이'}
]
const topicLabel=t=>t?.name||'미분류'
const topicPath=(topics,id)=>{
 const t=topics.find(t=>t.id===id)
 return t?.parent?topicLabel(topics.find(p=>p.id===t.parent))+' › '+t.name:topicLabel(t)
}
const text=html=>new DOMParser().parseFromString(html,'text/html').body.textContent
const excerptOf=html=>{
 const body=new DOMParser().parseFromString(html,'text/html').body
 return clip(body.querySelector('p')?.textContent||body.textContent)
}
const clip=s=>s.trim().replace(/\s+/g,' ')
const initial=[
  {id:1,topic:6,title:'작업이 나를 대신해 말하도록',date:today,cover:0,
  body:'<p>나를 소개하는 일은 언제나 어색하다. 반면에 어제 하루 종일 붙잡고 있던 작은 문제에 대해서는 한 시간도 넘게 이야기할 수 있다.</p><p>그래서 내가 만든 것들에 대해 쓰기로 했다.</p><h2>하루의 끝에 남는 것들</h2><p>오늘은 메모 화면에서 제목 칸을 없앴다. 지하철에서 떠오른 생각을 적으려는데, 제목을 고민하는 사이에 정작 쓰려던 문장을 잊어버렸기 때문이다.</p><blockquote><p>좋은 도구라면, 생각이 떠오른 순간과 그것을 적는 순간 사이를 얼마나 좁힐 수 있을까?</p></blockquote><p>두 화면을 나란히 놓고 보니, 사라진 칸 하나에 오늘의 이야기가 다 들어 있었다.</p><p></p>'},
  {id:2,topic:1,title:'제목 없는 메모의 쓸모',date:'2026. 12. 16.',cover:4,body:'<p>휴대폰으로 짧은 메모를 쓸 때 가장 먼저 필요한 건 커서 하나다. 제목을 나중에 붙이기로 하니, 사라지기 쉬운 생각을 조금 더 자주 붙잡게 됐다.</p><p></p>'},
  {id:3,topic:3,title:'활자를 고르는 시간',date:'2026. 12. 12.',cover:1,body:'<p>같은 글을 여러 글꼴로 인쇄해서 책상 위에 놓았다. 다음 날 다시 읽고 싶은 쪽을 남겨 두었다.</p><p></p>'},
  {id:4,topic:6,title:'산책에서 돌아오는 길',published:true,date:'2026. 12. 09.',cover:2,body:'<p>해가 넘어갈 무렵 작은 호수를 한 바퀴 돌았다. 노을이 물속으로 들어오자 발걸음이 느려졌다.</p><p>돌아오는 길에는 아침에 풀리지 않던 문제의 매듭이 조금 느슨해져 있었다.</p>'},
  {id:5,topic:4,title:'내 블로그를 직접 만든 이유',published:true,date:'2026. 12. 02.',cover:0,body:'<p>몇 해 전 적어 둔 글의 주소가 사라졌다. 앞으로 쓰는 글에는 직접 관리할 수 있는 주소를 주고 싶었다.</p><h2>오래 남는 주소</h2><p>글을 몇 번이나 고쳐도 처음 건넨 링크는 그대로 열리도록 했다.</p>'},
  {id:6,topic:5,title:'다시 보고 싶은 편집 화면',date:'2026. 12. 15.',cover:5,body:'<p>좋아하는 글쓰기 도구에서 빈 문서를 하나씩 열어 봤다. 무엇을 먼저 보여 주고 어떤 기능을 감춰 뒀는지, 눈에 들어온 장면을 모았다.</p><h2>비교할 것</h2><ul><li><p>첫 문장을 바로 쓸 수 있는가?</p></li><li><p>참고한 자료를 곁에 두고 쓸 수 있는가?</p></li></ul>'},
  {id:7,topic:4,title:'Rust 소유권 복습',date:'2026. 12. 14.',cover:6,body:'<h2>빌림과 이동</h2><p>함수에 문자열을 건넨 뒤에도 원래 변수를 쓰려면 참조를 넘긴다. 짧은 예제로 빌림과 이동의 차이를 다시 살펴봤다.</p><pre><code>fn length(s: &amp;str) -&gt; usize {\n    s.len()\n}</code></pre>'},
  {id:8,topic:null,title:'다음에 해 볼 것들',date:'2026. 12. 11.',cover:null,body:'<p>한 손으로 메모를 남겨 보고, 엄지로 닿기 힘든 위치를 표시하자.</p>'}
]
const orderedTopics=topics=>topics.filter(t=>!t.parent).flatMap(t=>[t,...topics.filter(c=>c.parent===t.id)])
const inTopic=(topics,id,filter)=>filter===0||id===filter||Boolean(filter&&topics.some(t=>t.id===id&&t.parent===filter))
const snapshot=({id,title,topic,date,cover,body})=>({id,title,topic,date,cover,body})
const listTitle=(topics,filter)=>filter===0?'전체 글':topicPath(topics,filter)
const isChanged=p=>p.pub&&Object.keys(p.pub).some(k=>k!=='date'&&p.pub[k]!==p[k])
const recordName=d=>d.title.trim()||'제목 없는 글'
function Icon({label,children,active=false,...props}){
 return <button type="button" aria-label={label} title={label} className={cls('icon',active&&'active')} {...props}>{children}</button>
}
function Brand({onClick}){
 return <button className="brand" onClick={onClick} aria-label="Artisan 글 목록"><svg viewBox="0 0 36 36" width="32" height="32" fill="currentColor"><path d="M4 32C9 26 9 14 19 8L34 2L28 19Q24 27 13 27L19 20A3.6 3.6 0 1 0 16 17Z"/><path d="M3 33L17 18" stroke="currentColor" strokeWidth="2.8"/></svg>Artisan</button>
}
function Dialog({title,close,children,wide}){
 const ref=useRef(null)
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} aria-label={title} className={wide?'wide':''} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="dialog"><div className="row space"><h2>{title}</h2><Icon label="닫기" onClick={close}><X/></Icon></div>{children}</div>
 </dialog>
}
const coverNames=['바다','호수','노을','숲','노트','편집 화면','터미널']
const readingTime=body=>Math.max(1,Math.ceil(clip(text(body)).length/500))+'분 읽기'
function Cover({value,compact=false}){
 if(typeof value==='number'&&value>=4)return <Illustration value={value}/>
 return value===0?<Landscape ratio={compact?2.3:4.6}/>:typeof value==='number'?<Print tone={value%3}/>:<img className="print" src={value} alt="글 표지"/>
}
function Upload({receive,children}){
 const input=useRef(null)
 return <><button onClick={()=>input.current.click()}><ImagePlus/>{children}</button><input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{
  const file=e.target.files[0]
  if(file)receive(URL.createObjectURL(file))
  e.target.value=''
 }}/></>
}
function Library({posts,filter,browse,create,close,blog,search,topics,configure}){
 return <aside className="shelf">
  <div className="row space"><Brand onClick={()=>browse(0)}/><Icon label="사이드바 접기" onClick={close}><PanelLeft/></Icon></div>
  <button className="nav librarySearch" onClick={search}><Search/>검색<kbd>⌘ K</kbd></button>
  <button className="new" onClick={create}><SquarePen/>글쓰기</button>
  <button className={cls('nav',filter===0&&'active')} aria-current={filter===0?'page':undefined} onClick={()=>browse(0)}><BookOpen/>전체 글<small>{posts.length}</small></button>
  <nav className="booklist" aria-label="카테고리">
   <div className="sectionTitle">카테고리<Icon label="카테고리 추가" onClick={()=>configure()}><Plus/></Icon></div>
   {[...orderedTopics(topics),{id:null,name:'미분류'}].map(t=>{
    const count=posts.filter(d=>inTopic(topics,d.topic,t.id)).length
    const active=filter===t.id
    return <div key={t.id??'none'} className={cls('groupHead',t.parent&&'subtopic')}>
     <button className={cls('nav',active&&'active')} aria-current={active?'page':undefined} onClick={()=>browse(t.id)}>
      {t.parent?<ChevronRight/>:t.id?<Folder/>:<Inbox/>}<span>{t.name}</span><small>{count}</small>
     </button>
     {t.id&&<Icon label={t.name+' 설정'} onClick={()=>configure(t)}><Ellipsis/></Icon>}
    </div>
   })}
  </nav>
  <button className="account" onClick={blog}><span className="avatar">b</span><span>broco<small>내 블로그</small></span><ArrowUpRight/></button>
 </aside>
}
function PostList({topics,posts,open,grid=false,owner=false}){
 return <div className={grid?'publicList':'postRows'}>{posts.map(p=><button className="postItem" key={p.id} onClick={()=>open(p.id)}>
   {(grid||p.cover!=null)&&<div className="thumbnail">{p.cover!=null?<Cover value={p.cover} compact/>:<strong>{recordName(p)}</strong>}</div>}
   <div className="summary">
    <div className="postMeta"><span>{topicPath(topics,p.topic)}</span></div>
    <h3>{recordName(p)}</h3>
    <p>{excerptOf(p.body)}</p>
    <div className="postDetails"><span className="date">{p.date}</span><i/><span className="duration">{readingTime(p.body)}</span>{owner&&<><i/><small className={cls('access',p.pub&&'published')}>{p.pub?<><Globe/>블로그 공개</>:<><LockKeyhole/>나만 보기</>}{isChanged(p)&&' · 고친 내용은 나만 보기'}</small></>}</div>
   </div>
  </button>)}</div>
}
function LibraryPage({topics,posts,filter,open,create,library,expand,grid,setGrid,oldest,setOldest,scroll}){
 const rows=posts.filter(p=>inTopic(topics,p.topic,filter)).sort((a,b)=>a.date.localeCompare(b.date)*(oldest?1:-1))
 const container=useRef(null)
 useLayoutEffect(()=>{container.current.scrollTop=scroll.current},[filter])
 return <div className="scroll listing" ref={container} onScroll={e=>{scroll.current=e.currentTarget.scrollTop}}>
  <section className="collection">
   <header className="collectionTools">
    {!library&&<Icon label="사이드바 열기" onClick={expand}><PanelLeft/></Icon>}
    <h1>{listTitle(topics,filter)} <span>{rows.length}</span></h1>
    <div className="row">
     <button className="sortBy" onClick={()=>setOldest(!oldest)}>{oldest?<ArrowUpWideNarrow/>:<ArrowDownWideNarrow/>}{oldest?'오래된순':'최신순'}</button>
     <div className="views"><Icon label="목록 보기" active={!grid} aria-pressed={!grid} onClick={()=>setGrid(false)}><Rows3/></Icon>
     <Icon label="격자로 보기" active={grid} aria-pressed={grid} onClick={()=>setGrid(true)}><LayoutGrid/></Icon></div>
    </div>
    {!library&&<button className="primary" onClick={create}><SquarePen/>글쓰기</button>}
   </header>
   {rows.length?<PostList topics={topics} posts={rows} open={open} grid={grid} owner/>:
    <div className="empty"><BookOpen/><p>아직 이곳에 쓴 글이 없어요.</p><button className="primary" onClick={create}><SquarePen/>첫 글 쓰기</button></div>}
  </section>
 </div>
}
function TopicForm({topic,topics,save,close,remove,visible}){
 const [name,setName]=useState(topic?.name||'')
 const [parent,setParent]=useState(topic?.parent||'')
 const duplicate=['미분류','전체 글'].includes(name.trim())||topics.some(t=>t.id!==topic?.id&&t.name===name.trim())
 const children=topic&&topics.some(t=>t.parent===topic.id)
 const [confirm,setConfirm]=useState(false)
 const submit=()=>{if(name.trim()&&!duplicate)save({id:topic?.id||Date.now(),name:name.trim(),parent:parent||null})}
 return <Dialog title={topic?'카테고리 설정':'새 카테고리'} close={close}>
  <label>이름<input autoFocus value={name} maxLength={40} placeholder="예를 들어 독서 노트" onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)submit()}}/></label>
  {duplicate&&<small>이미 사용하는 이름이에요.</small>}
  {!children&&<label>상위 카테고리<select value={parent} onChange={e=>setParent(Number(e.target.value))}>
   <option value="">없음</option>
   {topics.filter(t=>!t.parent&&t.id!==topic?.id).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
  </select></label>}
  <p className="sub"><LockKeyhole/>{visible?'공개 글이 있어요. 이름이나 상위 카테고리를 바꾸면 블로그 경로도 바뀌어요.':'공개 글이 있을 때만 블로그에 카테고리 이름과 상위 경로가 보여요.'}</p>
  {children?<small>하위 카테고리를 먼저 옮겨야 삭제할 수 있어요.</small>:visible&&<small>공개 글이 남아 있는 카테고리는 삭제할 수 없어요.</small>}
  {confirm?<><p>이 카테고리의 글은 미분류로 옮겨요.</p><div className="row end"><button onClick={()=>setConfirm(false)}>취소</button><button className="danger" onClick={remove}>카테고리만 삭제</button></div></>:
   <div className="row space">
    {topic?<button className="danger" title={children?'하위 카테고리를 먼저 옮겨 주세요':visible?'공개 글이 남아 있어요':'카테고리 삭제'} disabled={children||visible} onClick={()=>setConfirm(true)}>삭제</button>:<button onClick={close}>취소</button>}
    <button className="primary" disabled={!name.trim()||duplicate} onClick={submit}>{topic?'변경 저장':'추가'}</button>
   </div>}
 </Dialog>
}
const blocks=[
 [Type,'본문',c=>c.setParagraph()],
 [Heading2,'큰 제목',c=>c.toggleHeading({level:2})],
 [Heading3,'작은 제목',c=>c.toggleHeading({level:3})],
 [List,'글머리 목록',c=>c.toggleBulletList()],
 [ListOrdered,'번호 목록',c=>c.toggleOrderedList()],
 [Quote,'인용',c=>c.toggleBlockquote()],
 [Code,'코드 블록',c=>c.toggleCodeBlock()],
 [Minus,'구분선',c=>c.setHorizontalRule()],
 [ImagePlus,'이미지']
]
function Canvas({dirty,changed,topic,doc,update,api,cover,showCategory}){
 const mount=useRef(null),frame=useRef(null),image=useRef(null),handler=useRef(null)
 const [menu,setMenu]=useState(null),[cursor,setCursor]=useState(null),[bubble,setBubble]=useState(null)
 const title=useRef(null)
 const locate=ed=>{
  if(!mount.current||ed.isDestroyed)return
  const {from,to,empty,$from}=ed.state.selection
  const coords=ed.view.coordsAtPos(from)
  const bounds=mount.current.getBoundingClientRect()
  const y=coords.top-bounds.top
  setCursor({top:y-5})
  const match=$from.parent.isTextblock&&$from.parent.textBetween(0,$from.parentOffset).match(/^\/(\S*)$/)
  setMenu(old=>match?{start:from-match[0].length,query:match[1],i:old?.query===match[1]?old.i:0,top:y+30,above:coords.top>innerHeight-330&&coords.top>320}:null)
  setBubble(empty?null:{top:y-48,left:Math.max(0,Math.min(bounds.width-245,coords.left-bounds.left-40))})
 }
 useLayoutEffect(()=>{
   const ed=new Editor({
    element:mount.current,
    extensions:[StarterKit.configure({heading:{levels:[2,3]},link:{openOnClick:false}}),Image,Placeholder.configure({placeholder:"글을 쓰거나 '/'로 블록을 추가하세요"})],
    content:doc.body,
    editorProps:{attributes:{role:'textbox','aria-label':'글 본문','aria-multiline':'true',spellcheck:'false'},handleKeyDown:(_,e)=>handler.current?.(e)||false},
    onUpdate:({editor})=>{update({body:editor.getHTML()});locate(editor)},
    onSelectionUpdate:({editor})=>locate(editor),
    onFocus:({editor})=>locate(editor),
    onBlur:()=>{setBubble(null);setMenu(null);setCursor(null)}
   })
   api.current=ed
   return ()=>{api.current=null;ed.destroy()}
 },[doc.id])
 useLayoutEffect(()=>{
  const size=()=>{if(!title.current)return;title.current.style.height='auto';title.current.style.height=title.current.scrollHeight+'px'}
  const observer=new ResizeObserver(size)
  observer.observe(frame.current)
  size()
  document.fonts.ready.then(size)
  return ()=>observer.disconnect()
 },[doc.title])
 const choices=blocks.filter(([,label])=>label.includes(menu?.query||''))
 function run(index){
   const ed=api.current
   if(!ed||!choices[index])return
   const command=choices[index][2]
   let chain=ed.chain().focus()
   if(menu.start!==undefined) chain=chain.deleteRange({from:menu.start,to:ed.state.selection.from})
   if(command)command(chain).run()
   else{chain.run();image.current.click()}
   setMenu(null)
 }
 handler.current=e=>{
   if(!menu||e.isComposing)return false
   if(e.key==='Escape'){setMenu(null);return true}
   if(!choices.length)return false
   if(e.key==='Enter'){run(menu.i);return true}
   if(['ArrowUp','ArrowDown'].includes(e.key)){
    const i=(menu.i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length
    setMenu({...menu,i})
    return true
   }
   return false
 }
 useLayoutEffect(()=>{frame.current?.querySelector('.palette .selected')?.scrollIntoView({block:'nearest'})},[menu?.i])
 return <div className="scroll" key={doc.id}>
  <article className="paper" ref={frame}>
   {doc.cover!=null&&<button className="hero" onClick={cover} title="표지 바꾸기"><Cover value={doc.cover}/><span><Picture/>표지 바꾸기</span></button>}
   <div className="meta"><button className="topic" aria-label="글 카테고리 변경" title={topic} onClick={showCategory}><span>{topic}</span><ChevronDown/></button>
    <button className={cls('changeCover',doc.cover==null&&'addCover')} onClick={cover}><Picture/>{doc.cover!=null?'표지 바꾸기':'표지 추가'}</button>
   </div>
   <textarea rows="1" aria-label="글 제목" className="title" ref={title} value={doc.title} placeholder="제목을 적어 보세요" autoFocus={!doc.title}
     onChange={e=>update({title:e.target.value.replaceAll('\n','')})} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();api.current?.commands.focus('start')}}}/>
   <div className="byline"><span className="avatar">b</span><b>broco</b><i/>{doc.date}<i/>{clip(text(doc.body)).length.toLocaleString()}자
   <span className="status" title="새로고침하면 초기화되는 시안입니다">{!dirty&&<CheckCheck/>}{dirty?'저장 중':changed?'고친 내용은 나만 보기':'탭에 저장됨'}</span>
   </div>
   <div className="editTools" role="toolbar" aria-label="본문 서식" onMouseDown={e=>e.preventDefault()}>
    {[[Bold,'굵게','bold',c=>c.toggleBold()],[Italic,'기울임','italic',c=>c.toggleItalic()],null,[Heading2,'큰 제목','heading',c=>c.toggleHeading({level:2})],[List,'글머리 목록','bulletList',c=>c.toggleBulletList()],[Quote,'인용','blockquote',c=>c.toggleBlockquote()],[Code,'코드','code',c=>c.toggleCode()],null,[Undo2,'실행 취소','undo',c=>c.undo()],[Redo2,'다시 실행','redo',c=>c.redo()]].map((item,i)=>{
     if(!item)return <span key={i}/>
     const [I,label,key,action]=item
     return <Icon key={key} label={label} active={api.current?.isActive(key)} onClick={()=>{action(api.current.chain().focus()).run();locate(api.current)}}><I/></Icon>
    })}
    <Icon label="이미지 추가" onClick={()=>image.current.click()}><ImagePlus/></Icon>
   </div>
   <div className="bodyframe">
    <div className="prose" ref={mount}/>
    {cursor&&<button className="blockAdd" title="블록 종류" style={cursor} onMouseDown={e=>e.preventDefault()} onClick={()=>setMenu(menu?null:{top:cursor.top+34,i:0,query:'',above:mount.current.getBoundingClientRect().top+cursor.top>innerHeight-320})}><Plus/></button>}
    {menu&&<div className={cls('palette',menu.above&&'above')} style={{top:menu.top}} onMouseDown={e=>e.preventDefault()}>
     {choices.map(([I,label],i)=><button key={label} className={menu.i===i?'selected':''} onClick={()=>run(i)}><I/>{label}{menu.i===i&&<CornerDownLeft/>}</button>)}
     {!choices.length&&<small>블록 이름을 찾지 못했어요</small>}
    </div>}
    {bubble&&<div className="format" style={bubble} onMouseDown={e=>e.preventDefault()}>
     {[[Bold,'굵게','bold',c=>c.toggleBold()],[Italic,'기울임','italic',c=>c.toggleItalic()],[Strikethrough,'취소선','strike',c=>c.toggleStrike()],[Heading2,'큰 제목','heading',c=>c.toggleHeading({level:2})],[Quote,'인용','blockquote',c=>c.toggleBlockquote()],[Code,'코드','code',c=>c.toggleCode()]].map(([I,label,key,fn])=><Icon key={key} label={label} active={api.current?.isActive(key)} onClick={()=>{fn(api.current.chain().focus()).run();locate(api.current)}}><I/></Icon>)}
    </div>}
    <input ref={image} type="file" accept="image/png,image/webp,image/jpeg,image/gif" hidden onChange={e=>{if(e.target.files[0])api.current.chain().focus().setImage({src:URL.createObjectURL(e.target.files[0])}).run();e.target.value=''}}/>
   </div>
   <footer>{readingTime(doc.body)}<span>블록 추가 <kbd>/</kbd></span></footer>
  </article>
 </div>
}
function Article({post,topics}){
 return <article className="paper reader">
  {post.cover!=null&&<div className="hero"><Cover value={post.cover}/></div>}
  {post.topic&&<div className="meta">{topicPath(topics,post.topic)}</div>}
  <h1>{post.title}</h1>
  <div className="byline"><span className="avatar">b</span><b>broco</b><i/>{post.date}<i/>{readingTime(post.body)}</div>
  <div className="prose" dangerouslySetInnerHTML={{__html:post.body}}/>
 </article>
}
function Blog({topics,posts,read,filter,choose}){
 const rows=id=>posts.filter(p=>inTopic(topics,p.topic,id))
 const shown=rows(filter)
 return <div className="blog">
  <aside>
   <div className="profile"><span className="avatar">b</span><h1>broco</h1><p>작은 도구를 만들며 배운 것들을 씁니다.</p></div>
   <nav aria-label="블로그 카테고리">
    {[{id:0,name:'전체 글'},...orderedTopics(topics)].map(t=>{
     const count=rows(t.id).length
     if(t.id&&!count)return null
     return <button key={t.id||'all'} className={cls(t.parent&&'subtopic',filter===t.id&&'active')} onClick={()=>choose(t.id)}>
      {t.parent?<ChevronRight/>:t.id?<Folder/>:<BookOpen/>}<span>{t.name}</span><small>{count}</small>
     </button>
    })}
   </nav>
  </aside>
  <section>
   <h2>{listTitle(topics,filter)}</h2>
   <PostList topics={topics} posts={shown} open={read} grid/>
   {!shown.length&&<p>공개한 글이 없어요.</p>}
  </section>
 </div>
}
function Studio(){
 const [topics,setTopics]=useState(topics0)
 const [editing,editTopic]=useState(null)
 const [phone,showPhone]=useState(false)
 const [filter,choose]=useState(0)
 const [blogFilter,chooseBlog]=useState(0)
 const [grid,setGrid]=useState(false),[oldest,setOldest]=useState(false)
 const scroll=useRef(0)
 const [posts,setPosts]=useState(()=>initial.map(p=>p.published?{...p,pub:snapshot(p),publishedAt:p.date}:p))
 const [id,setId]=useState(1)
 const [library,setLibrary]=useState(innerWidth>1050)
 const [page,setPage]=useState(new URLSearchParams(location.search).get('view')==='blog'?'blog':'list'),[modal,show]=useState('')
 const [q,query]=useState(''),[dest,selectDest]=useState('Threads'),[intro,setIntro]=useState('')
 const [toast,say]=useState(''),[dirty,save]=useState(false)
 const api=useRef(null),timer=useRef(null),saveTimer=useRef(null)
 const doc=posts.find(p=>p.id===id)
 const changed=isChanged(doc)
 const pubs=posts.filter(p=>p.pub).sort((a,b)=>(b.time||0)-(a.time||0)).map(p=>p.pub)
 const visible=editing&&pubs.some(p=>inTopic(topics,p.topic,editing.id))
 function notify(msg){say(msg);clearTimeout(timer.current);timer.current=setTimeout(()=>say(''),2250)}
 function update(props){
   setPosts(old=>old.map(p=>p.id===id?{...p,...props}:p))
   save(true);clearTimeout(saveTimer.current);saveTimer.current=setTimeout(()=>save(false),500)
 }
 function close(){show('');query('')}
 function settle(next){
   close();setPage(next)
   if(innerWidth<=1050)setLibrary(false)
 }
 function browse(topic){
   scroll.current=0;choose(topic);settle('list')
 }
 function open(postId){
   setId(postId);settle('write')
 }
 function create(topic=filter){
   if(page==='blog')choose(0)
   const next=Date.now()
   setPosts(prev=>[{id:next,title:'',topic:topic||null,date:today,body:'<p></p>',cover:null},...prev])
   scroll.current=0;open(next)
 }
 function publish(){
   if(!doc.topic)return
   const publishedAt=doc.publishedAt||today
   update({pub:snapshot({...doc,date:publishedAt}),publishedAt,time:Date.now(),sent:doc.sent||{}})
   close();setPage('published')
 }
 function configure(t=null,assign=false){editTopic(t);show(modal==='publish'?'publishTopic':assign?'assignTopic':'editTopic')}
 function saveTopic(t){
   setTopics(prev=>editing?prev.map(c=>c.id===t.id?t:c):[...prev,t])
   if(modal==='assignTopic'||modal==='publishTopic')update({topic:t.id})
   if(modal==='publishTopic')show('publish')
   else{close();notify(editing?'카테고리를 수정했어요':'카테고리를 추가했어요')}
 }
 function removeTopic(){
   if(!editing||visible||topics.some(t=>t.parent===editing.id))return
   setTopics(prev=>prev.filter(t=>t.id!==editing.id))
   setPosts(prev=>prev.map(p=>p.topic===editing.id?{...p,topic:null}:p))
   if(filter===editing.id){choose(null);scroll.current=0}
   close();notify('카테고리를 삭제했어요')
 }
 function blog(){
   if(page!=='read')chooseBlog(0)
   settle('blog')
 }
 function share(){setIntro(doc.pub.title);selectDest(['Threads','X','LinkedIn'].find(d=>!doc.sent?.[d])||'Threads');show('share')}
 function search(){show('search');query('')}
 const results=posts.filter(p=>(p.title+' '+text(p.body)+' '+topicPath(topics,p.topic)).toLowerCase().includes(q.trim().toLowerCase()))
 useEffect(()=>{
  const key=e=>{
   if(modal)return
   if(['write','list'].includes(page)&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
   if(e.key==='Escape'&&!e.defaultPrevented){
    if(library&&innerWidth<=1050)setLibrary(false)
    else if(page==='write'||page==='blog')settle('list')
    else if(page!=='list')open(id)
   }
  }
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
 })
 useEffect(()=>{
  const wide=matchMedia('(min-width:1051px)')
  const layout=()=>setLibrary(wide.matches)
  wide.addEventListener('change',layout)
  return ()=>wide.removeEventListener('change',layout)
 },[])
 const list=<Library topics={topics} configure={configure} filter={filter} browse={browse} posts={posts} create={()=>create()} close={()=>setLibrary(false)} blog={blog} search={search}/>
 const listing=page==='list',writing=page==='write',preview=page==='preview'
 const collection=<LibraryPage key={String(filter)} topics={topics} posts={posts} filter={filter} open={open} create={()=>create()} library={library} expand={()=>setLibrary(true)} grid={grid} setGrid={setGrid} oldest={oldest} setOldest={setOldest} scroll={scroll}/>
 const ready=doc.title.trim()&&(clip(text(doc.body))||doc.body.includes('<img'))
 const tool=<header className="topbar">
  <div className="row">
   {!library&&<Icon label="사이드바 열기" onClick={()=>setLibrary(true)}><PanelLeft/></Icon>}
   <button className="backList" aria-label="글 목록으로" onClick={()=>settle('list')}><ArrowLeft/><span>{listTitle(topics,filter)}</span></button>
  </div>
  <div className="row right">
   <span className="visibility">{doc.pub?<><Globe/>블로그에 공개 중</>:<><LockKeyhole/>나만 보기</>}</span>
   <button className="previewButton" aria-label="독자 미리보기" onClick={()=>setPage('preview')}><Eye/><span>미리보기</span></button>
   <button className="primary" onClick={()=>show('publish')}>{doc.pub?'발행 관리':'발행하기'}<ArrowUpRight/></button>
  </div>
 </header>
 const canvas=<Canvas dirty={dirty} changed={changed} topic={topicPath(topics,doc.topic)} key={id} doc={doc} update={update} api={api} cover={()=>show('cover')} showCategory={()=>show('category')}/>
 function popups(){
  if(['editTopic','assignTopic','publishTopic'].includes(modal))return <TopicForm visible={visible} topics={topics} topic={editing} close={close} save={saveTopic} remove={removeTopic}/>
  if(modal==='category')return <Dialog title="글 카테고리" close={close}>
   <div className="results">{[{id:null},...orderedTopics(topics)].map(t=><button className="result" key={t.id??'none'} onClick={()=>{update({topic:t.id});close()}}>
    {t.id?<Folder/>:<Inbox/>}{topicPath(topics,t.id)}{t.id===doc.topic&&<Check/>}
   </button>)}</div>
   <button onClick={()=>configure(null,true)}><Plus/>새 카테고리에 넣기</button>
  </Dialog>
  if(modal==='cover')return <Dialog title="글 표지" close={close}>
   <div className="covers">{coverNames.map((name,n)=><button aria-label={name} title={name} key={n} onClick={()=>{update({cover:n});close()}}><Cover value={n} compact/>{doc.cover===n&&<Check/>}</button>)}</div>
   <div className="row space"><Upload receive={src=>{update({cover:src});close()}}>내 그림 고르기</Upload><button onClick={()=>{update({cover:null});close()}}>표지 없애기</button></div></Dialog>
  if(modal==='search')return <Dialog title="내 글" close={close}>
    <div className="search"><Search/><input autoFocus value={q} placeholder="제목, 본문, 카테고리 검색" onChange={e=>query(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&results[0])open(results[0].id)}}/></div>
    <div className="results">{results.map(p=><button className="result" key={p.id} onClick={()=>open(p.id)}><FileText/>{recordName(p)}<small>{topicPath(topics,p.topic)}</small></button>)}{!results.length&&<p>일치하는 글이 없어요.</p>}</div>
    <div className="row space"><button onClick={blog}><Globe/>내 블로그</button><button className="primary" onClick={()=>create()}><Plus/>새 글</button></div>
  </Dialog>
  if(modal==='publish')return <Dialog title="블로그에 발행" close={close}>
   <div className="sample publishSample">{doc.cover!=null&&<div><Cover value={doc.cover} compact/></div>}<div><h3>{recordName(doc)}</h3><p>{excerptOf(doc.body).slice(0,110)}</p></div></div>
   <label>카테고리<select value={doc.topic??''} onChange={e=>e.target.value==='new'?configure():update({topic:Number(e.target.value)})}>
    <option disabled value="">발행할 카테고리 선택</option>
    {orderedTopics(topics).map(t=><option key={t.id} value={t.id}>{topicPath(topics,t.id)}</option>)}
    <option value="new">＋ 새 카테고리</option>
   </select></label>
   <p className="sub"><Globe/><span>{doc.topic?<><b>{topicPath(topics,doc.topic)}</b> 경로와 이 글을 공개해요. 같은 카테고리의 다른 글은 공개 상태가 바뀌지 않아요.</>:'발행하려면 카테고리를 하나 선택해 주세요.'}</span></p>
   <small>시안 안에서만 발행돼요. SNS 공유는 발행 후에 선택해요.</small>
   {!ready&&<strong>제목과 본문을 작성해 주세요.</strong>}
   {doc.pub&&<div className="row space"><button onClick={()=>{close();setPage('read')}}>현재 발행본 보기</button><button className="danger" onClick={()=>{update({pub:null});close();open(id);notify('비공개로 바꿨어요')}}>비공개로 전환</button></div>}
   <div className="row end"><button onClick={()=>{close();setPage('preview')}}><Eye/>미리보기</button><button className="primary" disabled={!ready||!doc.topic} onClick={publish}>{doc.pub?'다시 발행':'시안에 발행'}<ArrowUpRight/></button></div>
  </Dialog>
  if(modal==='share')return <Dialog title="SNS 공유" close={close}>
   <small>발행본의 링크와 소개 문구만 사용해요. 실제 계정에 올리지 않아요.</small>
   <div className="channels">{['Threads','X','LinkedIn'].map(d=><button key={d} className={dest===d?'active':''} onClick={()=>selectDest(d)}>{d}{doc.sent?.[d]&&<Check/>}</button>)}</div>
   <label>소개 문구<textarea rows="4" value={doc.sent?.[dest]||intro} disabled={!!doc.sent?.[dest]} onChange={e=>setIntro(e.target.value)}/></label>
   <div className="sample"><b>{doc.pub.title}</b><small>broco.example/posts/{id}</small></div>
   <div className="row end"><button onClick={close}>닫기</button><button className="primary" disabled={!intro.trim()||!!doc.sent?.[dest]} onClick={()=>{update({sent:{...doc.sent,[dest]:intro}});close();notify(dest+' 공유를 시안에 기록했어요')}}>{doc.sent?.[dest]?'이미 공유한 글':'시안에서 공유'}<Send/></button></div>
  </Dialog>
 }
 return <>
 {writing||listing?<div className="workspace">
   {library&&<><div className="curtain" onClick={()=>setLibrary(false)}/>{list}</>}
   <main>{listing?collection:<>{tool}{canvas}</>}</main>
 </div>:<div className={cls("reading",preview&&phone&&"phonePreview")}>
   <header className="topbar">
    {page==='blog'?<button onClick={()=>settle('list')}><ArrowLeft/>내 글</button>:<button onClick={()=>open(id)}><ArrowLeft/>글쓰기로</button>}
    {preview?<div className="previewModes">
     <span>독자 미리보기</span>
     <div className="views">
      <Icon label="컴퓨터 미리보기" active={!phone} aria-pressed={!phone} onClick={()=>showPhone(false)}><Monitor/></Icon>
      <Icon label="휴대폰 미리보기" active={phone} aria-pressed={phone} onClick={()=>showPhone(true)}><Smartphone/></Icon>
     </div>
    </div>:<span>broco의 블로그</span>}
    {preview?<button className="primary" onClick={()=>show('publish')}>{doc.pub?'발행 관리':'발행하기'}<ArrowUpRight/></button>:page==='blog'?<button onClick={()=>create(null)}><SquarePen/>글쓰기</button>:<button onClick={blog}><BookOpen/>목록</button>}
   </header>
   <div className="scroll readerScroll" key={page+id}>
    {page==='blog'?<Blog topics={topics} filter={pubs.some(p=>inTopic(topics,p.topic,blogFilter))?blogFilter:0} choose={chooseBlog} posts={pubs} read={id=>{setId(id);setPage('read')}}/>:<>
      {!preview&&<div className="notice"><span><Check/>{page==='published'?'블로그에 발행했어요':'현재 발행본'} · 시안</span><button onClick={share}>SNS 공유<ArrowUpRight/></button></div>}
      <Article topics={topics} post={preview?{...doc,date:doc.publishedAt||today,title:recordName(doc)}:doc.pub}/>
     </>}
   </div>
 </div>}
 {modal&&popups()}
 {toast&&<div className="toast" role="status">{toast}</div>}
 </>
}
createRoot(document.getElementById('root')).render(<Studio/>)

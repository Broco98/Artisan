// A continuation: personal documents and public snapshots in separate navigation.
import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Editor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {Landscape} from '../Landscape.jsx'

import {
  Ship, Search, Plus, ChevronLeft, ChevronRight, ChevronDown, FileText, Folder, PanelLeft,
  Pin, PinOff, House, Globe2, LockKeyhole, ArrowUpRight, ArrowRight, Check, Download, PenLine,
  Menu, X, List, Bold, Italic, Heading2, Quote, Undo2, Redo2, Eye, SquarePen, Code2,
  History, Trash2, Settings2, RotateCcw, Ellipsis, Layers3,
  BookOpen, ArrowLeft
} from 'lucide-react'
import './style.css'
const esc = x => x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const parsed = s=>new DOMParser().parseFromString(s,'text/html').body
const plain = s=>parsed(s).textContent
const md = s=>s.split('\n\n').map(p=>p.startsWith('## ')?'<h2>'+esc(p.slice(3))+'</h2>':p.startsWith('> ')?'<blockquote><p>'+esc(p.slice(2))+'</p></blockquote>':'<p>'+esc(p)+'</p>').join('')
const num=i=>String(i).padStart(2,'0')
const title=d=>d.title||'제목 없는 문서'
const date='2026년 12월 13일'
const initial=__DRAFT__.trim().split('\n\n')
const doc=(id,parent,name,body,tone=null)=>({
 id,parent,title:name,body:md(body),tone,date:id===1||id>10?date:'2026년 12월 '+(14-id)+'일',
 series:parent===7?'Ferry 개발기':'',category:parent===9?'에세이':'개발'
})
const docs0=[
 doc(1,7,initial[0].replace('# Ferry 개발기 1. ',''),initial.slice(2).join('\n\n'),0),
 doc(3,7,'개인 노트와 발행본의 경계','발행한 다음에도 안심하고 내 생각을 더 적을 수 있어야 한다.\n\n## 원칙\n\n공개 글을 수정하고 저장해도 독자에게는 마지막 발행본만 보인다. 새로 고친 내용은 다시 발행할 때 공개한다.',2),
 doc(4,8,'Rust의 소유권 이해하기','소유권은 값을 누가 관리하는지 정하는 규칙이다.\n\n## 빌림\n\n참조를 쓰면 값의 소유권을 넘기지 않고 그 값을 사용할 수 있다. 다음에는 작은 예제를 직접 만들어 보자.',3),
 doc(5,8,'PostgreSQL 검색 실험','제목과 본문에서 원하는 단어가 포함된 문서를 찾는다. 태그나 출처를 더하면 결과를 얼마나 좁힐 수 있을까?',1),
 doc(6,9,'산책하며 발견한 것들','바닷가를 따라 걷다가 멀리서 들어오는 배 한 척을 봤다.\n\n목적지에 도착한 순간보다 배가 해안선을 천천히 따라오는 모습이 더 오래 기억에 남았다.',2),
 doc(7,null,'Ferry','개인적으로 쓰는 기록 도구를 만들고 있다. 짧은 메모로 시작해서 오래 다듬은 글을 블로그에 연재하고 싶다.\n\n## 지금 확인할 것\n\n쓰기 시작할 때는 글이 어디까지 자랄지 몰라도 된다. 프로젝트의 큰 그림은 여기에 적고, 자세한 결정은 아래 문서에 남겨 보자.',0),
 doc(8,null,'개발 노트','개발하면서 만난 문제와 다음에 다시 써 볼 해결 방법을 모은다.',3),
 doc(9,null,'일상','하루가 지나기 전에 떠오른 생각을 남긴다.',2)
]
const snap=d=>({title:title(d),body:d.body,category:d.category,series:d.series,tone:d.tone,date:d.date})
const join=(...c)=>c.filter(Boolean).join(' ')
function Btn({label,children,onClick,cls='',...rest}){return <button type="button" title={label} aria-label={label} onClick={onClick} className={cls} {...rest}>{children}</button>}
function Brand({mini=false,go}){return <Btn label="Ferry 시작 화면" cls="brand" onClick={go}><b><Ship size={21}/></b>{!mini&&'Ferry'}</Btn>}
function Modal({children,close,wide=false}){
 useEffect(()=>{let prev=document.activeElement;const el=document.querySelector('.modal');if(!el.contains(document.activeElement))el.focus();return()=>prev?.focus?.()},[])
 return <div className="veil" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section tabIndex={-1} role="dialog" aria-modal="true" className={'modal '+(wide?'wide':'')}><Btn label="닫기" cls="close icon" onClick={close}><X/></Btn>{children}</section></div>
}
function saveMD(d){
 function render(n){
  if(n.nodeType===3)return n.nodeValue
  const x=[...n.childNodes].map(render).join('')
  return ({P:x+'\n\n',H1:'# '+x+'\n\n',H2:'## '+x+'\n\n',H3:'### '+x+'\n\n',BLOCKQUOTE:x.trim().replace(/^/gm,'> ')+'\n\n',STRONG:'**'+x+'**',EM:'*'+x+'*',LI:'- '+x.trim()+'\n',BR:'\n',CODE:'`'+x+'`',UL:x+'\n',OL:x+'\n'})[n.nodeName]??x
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['# '+title(d)+'\n\n'+render(parsed(d.body))],{type:'text/markdown;charset=utf-8'}))
 a.download=title(d)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function Composer({d,edit,api}){
 const box=useRef(null)
 const [ed,setEd]=useState(null)
 const [,tick]=useState(0)
 useEffect(()=>{
   const editor=new Editor({element:box.current,extensions:[StarterKit.configure({link:false,heading:{levels:[1,2,3]}})],content:d.body,
    editorProps:{attributes:{'aria-label':'문서 본문',role:'textbox'},handlePaste(view,e){let t=e.clipboardData.getData('text/plain');if(!t)return true;e.preventDefault();view.dispatch(view.state.tr.insertText(t));return true}},
    onUpdate:({editor})=>edit({body:editor.getHTML()}),onTransaction:()=>tick(x=>x+1)})
   setEd(editor);api.current=editor
   return ()=>{api.current=null;editor.destroy()}
 },[d.id])
 const controls=[['굵게',Bold,'bold',c=>c.toggleBold()],['기울임',Italic,'italic',c=>c.toggleItalic()],['소제목',Heading2,'heading',c=>c.toggleHeading({level:2})],['글머리 목록',List,'bulletList',c=>c.toggleBulletList()],['인용',Quote,'blockquote',c=>c.toggleBlockquote()],['코드',Code2,'code',c=>c.toggleCode()],['실행 취소',Undo2,null,c=>c.undo()],['다시 실행',Redo2,null,c=>c.redo()]]
 return <><div className="tools">{controls.map(([label,I,key,f])=><Btn key={label} cls={join(key&&ed?.isActive(key)&&'toggled')} label={label} onMouseDown={e=>e.preventDefault()} onClick={()=>ed&&f(ed.chain().focus()).run()}><I/></Btn>)}<span className="grow"/><Btn label="Markdown으로 내보내기" onClick={()=>saveMD(d)}><Download/></Btn></div>
 <div className="prose" ref={box}/></>
}

docs0[4].pub={...snap(docs0[4]),seq:1}
docs0[2].pub={...snap(docs0[2]),seq:2,series:'Rust 노트'}
const firstView=new URLSearchParams(location.search).get('view')
const changed=a=>a.pub&&(a.pub.title!==a.title||a.pub.body!==a.body)
const excerpt=a=>plain(a.body.split('</p>')[0])
function Status({doc:a}){
 return <span className={join('privacy',a.pub&&'teal')}>{a.pub?<Globe2 size={14}/>:<LockKeyhole size={14}/>}{a.pub?(changed(a)?'수정 중':'공개'):'비공개'}</span>
}
function Publication({a}){
 return <div className="publicBody"><small>{a.category}　·　{a.date}</small><h1>{a.title}</h1>
 {a.tone!=null&&<div className="cover"><Landscape tone={a.tone}/></div>}
 <div className="prose" dangerouslySetInnerHTML={{__html:a.body}}/></div>
}

function Reader({posts,first,back}){
 const [filter,set]=useState('홈'),[current,show]=useState(first),[drawer,toggle]=useState(false)
 const article=posts.find(p=>p.id===current)
 const categories=[...new Set(posts.map(p=>p.category))]
 const series=[...new Set(posts.map(p=>p.series).filter(Boolean))]
 function select(name,pid=null){set(name);show(pid);toggle(false)}
 const rows=filter==='홈'?posts.slice(0,4):filter==='전체'?posts:posts.filter(p=>p.category===filter)
 const menu=<aside className="side readerSide">
  <div className="author"><span className="avatar">b</span><h2>broco<span>.</span></h2><p>만들고 배우며 남긴 기록</p></div>
  {[[House,'홈'],[BookOpen,'전체'],[Layers3,'시리즈']].map(([I,name])=>
   <Btn key={name} cls={join('row',!article&&filter===name&&'active')} onClick={()=>select(name)}><I/>{name}</Btn>)}
  {categories.length>0&&<div className="treehead">카테고리</div>}
  {categories.map(c=><Btn key={c} cls={join('row',(article?.category||filter)===c&&'active')} onClick={()=>select(c)}>
    <Folder/>{c}<small>{posts.filter(p=>p.category===c).length}</small></Btn>)}
 </aside>
 function seriesList(name){
  const items=posts.filter(p=>p.series===name).reverse()
  return <div key={name} className="series"><h3>{name} · {items.length}편</h3>
   {items.map((a,i)=><Btn key={a.id} cls={join('row',current===a.id&&'active')} onClick={()=>select('시리즈',a.id)}>{num(i+1)}　{a.title}</Btn>)}</div>
 }
 return <div className="shell public">{menu}
 <main><header><Btn label="블로그 메뉴" cls="icon mob" onClick={()=>toggle(true)}><Menu/></Btn>
 <span className="privacy"><Eye size={16}/>독자 화면 · 시안</span><span className="grow"/>
 <Btn cls="soft" onClick={back}><ArrowLeft size={15}/>개인 공간으로</Btn></header>
 <div className="scroll scene" key={filter+current}><div className="wrap reader">
 {article?<><Btn cls="text" onClick={()=>select(filter)}><ChevronLeft/>목록</Btn><Publication a={article}/>{article.series&&seriesList(article.series)}</>:
 <>{filter==='홈'?<><div className="cover"><Landscape tone={2}/></div><h1>작은 도구를 만들며 배운 것들</h1><p>개발 과정과 일상에서 발견한 생각을 씁니다.</p><h2>최근 공개 글</h2></>:<h1>{filter}</h1>}
 {filter==='시리즈'?series.length?series.map(seriesList):<p>공개된 시리즈가 없어요.</p>:
 rows.length?rows.map(a=><Btn key={a.id} cls="blogrow" onClick={()=>show(a.id)}>
 <div><small>{a.series||a.category}　·　{a.date}</small><h2>{a.title}</h2><p>{excerpt(a)}</p></div>
 {a.tone!=null&&<div className="thumb"><Landscape tone={a.tone} ratio={1.7}/></div>}</Btn>):<p>공개된 글이 없어요.</p>}</>}
 </div></div></main>
 {drawer&&<div className="veil drawer" onMouseDown={e=>{if(e.target===e.currentTarget)toggle(false)}}>{menu}</div>}</div>
}

function Workspace(){
 const [docs,setDocs]=useState(docs0)
 const [page,setPage]=useState(firstView==='editor'?'editor':'home'),[current,setCurrent]=useState(1)
 const [reader,setReader]=useState(firstView==='blog'?{}:null)
 const [hidden,setHidden]=useState(false),[drawer,openDrawer]=useState(false),[folds,fold]=useState([9])
 const [modal,setModal]=useState(''),[query,setQuery]=useState(''),[form,setForm]=useState({})
 const [large,setLarge]=useState(false),[covers,setCovers]=useState(true)
 const api=useRef(),input=useRef(),fresh=useRef(false),positions=useRef({}),serial=useRef(2)
 const active=docs.filter(a=>!a.trashed), trash=docs.filter(a=>a.trashed===a.id)
 const byId=new Map(active.map(a=>[a.id,a]))
 const children=new Map()
 for(const a of active){
  if(!children.has(a.parent))children.set(a.parent,[])
  children.get(a.parent).push(a)
 }
 const d=byId.get(current)||active[0]
 const pins=active.filter(a=>a.pinned)
 const tree=parent=>children.get(parent)??[]
 function parents(a){
  const path=[]
  for(let node=byId.get(a.parent);node;node=byId.get(node.parent))path.unshift(node)
  return path
 }
 const pathLabel=a=>parents(a).map(title).join(' / ')
 const branch=d?active.filter(a=>a===d||parents(a).includes(d)):[]
 const hasPublished=branch.some(a=>a.pub)
 const posts=active.filter(a=>a.pub).map(a=>({...a.pub,id:a.id})).sort((a,b)=>b.seq-a.seq)
 const recent=active.filter(a=>a!==d).sort((a,b)=>(b.editedAt??0)-(a.editedAt??0))
 const results=modal==='search'?active.filter(a=>(a.title+' '+pathLabel(a)+' '+plain(a.body)).toLowerCase().includes(query.toLowerCase())):[]
 function dialog(name=''){openDrawer(false);setQuery('');setModal(name)}
 function go(where){dialog();setPage(where)}
 function reveal(path){
  const ids=new Set(path.map(a=>a.id))
  fold(prev=>prev.filter(id=>!ids.has(id)))
 }
 function open(id){
  if(byId.has(id))reveal(parents(byId.get(id)))
  setCurrent(id);go('editor')
 }
 function change(id,props){setDocs(all=>all.map(a=>a.id===id?{...a,...props}:a))}
 function edit(props){change(d.id,{...props,editedAt:Date.now()})}
 function blog(id){dialog();setReader({id})}
 function create(parent=null){
  const id=Date.now()
  const a={...doc(id,parent,'',''),editedAt:id}
  setDocs(prev=>[...prev,a])
  reveal(parents(a))
  fresh.current=true;open(id)
 }
 function move(parent){
  if(parent!==null&&(!byId.has(parent)||branch.includes(byId.get(parent))))return
  change(d.id,{parent})
  reveal(parents({parent}))
 }
 function putInTrash(){
  if(hasPublished)return
  const ids=new Set(branch.map(a=>a.id))
  setDocs(prev=>prev.map(a=>ids.has(a.id)?{...a,trashed:d.id}:a))
  setCurrent(d.parent);go('home')
 }
 function restore(a){
  const parent=byId.has(a.parent)?a.parent:null
  setDocs(prev=>prev.map(b=>b.trashed===a.id?{...b,trashed:null,parent:b===a?parent:b.parent}:b))
  reveal(parents({parent}))
  open(a.id)
 }
 function publish(){
  const data={...form,series:form.series.trim()}
  const seq=d.seq??d.pub?.seq??++serial.current
  change(d.id,{...data,seq,pub:{...snap(d),...data,seq,date:d.pubDate||d.pub?.date||date}})
  blog(d.id)
 }
 function unpublish(){change(d.id,{seq:d.pub.seq,pubDate:d.pub.date,pub:null});dialog()}
 function pin(a){change(a.id,{pinned:!a.pinned})}
 function manage(a){open(a.id);dialog('more')}
 useEffect(()=>{
   function key(e){
     if(e.key==='Escape'){reader?setReader(null):dialog()}
     if(!reader&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
       e.preventDefault();dialog('search')
     }
   }
   document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)
 },[reader])
 React.useLayoutEffect(()=>{
  const resize=()=>{const el=input.current;if(el){el.style.height='1px';el.style.height=el.scrollHeight+'px'}}
  resize();window.addEventListener('resize',resize)
  if(fresh.current&&input.current){input.current.focus();fresh.current=false}
  return()=>window.removeEventListener('resize',resize)
 },[page,reader,d?.title,current,hidden,large])
 useEffect(()=>{
  const editor=document.querySelector('.writer')
  if(editor)editor.scrollTop=positions.current[current]||0
 },[current,page,reader])
 if(reader)return <Reader posts={posts} first={reader.id} back={()=>setReader(null)}/>
 function docRow(a,pinned=false){
  return <Btn key={a.id} cls="row treeDoc" onClick={()=>open(a.id)} label={title(a)}
   onContextMenu={e=>{e.preventDefault();manage(a)}}>
   {pinned?<Pin size={14}/>:<FileText/>}<span>{title(a)}</span>{a.pub&&<Globe2 size={13}/>}</Btn>
 }
 function node(a,depth=0){
  const items=tree(a.id)
  const expanded=!folds.includes(a.id)
  const selected=page==='editor'&&a===d
  return <div key={a.id}>
   <div className={join('node',selected&&'active')} style={{paddingLeft:Math.min(depth,5)*15}}
    onContextMenu={e=>{e.preventDefault();manage(a)}}>
    {items.length>0?<Btn cls="twisty" label={title(a)+(expanded?' 접기':' 펼치기')} aria-expanded={expanded}
     onClick={()=>fold(prev=>expanded?[...prev,a.id]:prev.filter(id=>id!==a.id))}>
     {expanded?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</Btn>:<span className="twisty"/>}
    <Btn cls="nodeTitle" label={title(a)} aria-current={selected?'page':undefined} onClick={()=>open(a.id)}>
      <FileText size={16}/><span>{title(a)}</span>{a.pub&&<Globe2 size={13}/>}
    </Btn>
    <Btn cls="addChild" label={title(a)+' 아래에 새 문서'} onClick={()=>create(a.id)}><Plus size={16}/></Btn>
   </div>
   {expanded&&items.map(child=>node(child,depth+1))}
  </div>
 }
 const sidebar=<aside className="side">
  <div className="row brandrow"><Brand go={()=>go('home')}/><span className="grow"/><Btn label="사이드바 접기" cls="icon" onClick={()=>drawer?openDrawer(false):setHidden(true)}><PanelLeft/></Btn></div>
  <Btn label="검색" cls="row searchbox" onClick={()=>dialog('search')}><Search/>검색<kbd>⌘ K</kbd></Btn>
  <Btn cls={join('row homebtn',page==='home'&&'active')} onClick={()=>go('home')}><House/>홈</Btn>
  <Btn cls="row" onClick={()=>create()}><Plus/>새 문서</Btn>
  <div className="tree scroll">
   {pins.length>0&&<div className="pinned">{pins.map(a=>docRow(a,true))}</div>}
   {tree(null).map(a=>node(a))}
  </div>
  <div className="bottom">
   <Btn cls="row" onClick={()=>blog()}><Globe2/>내 블로그<span className="grow"/><ArrowUpRight size={15}/></Btn>
   <Btn label="휴지통" cls={join('row',page==='trash'&&'active')} onClick={()=>go('trash')}><Trash2/>휴지통{trash.length>0&&<small>{trash.length}</small>}</Btn>
   <Btn cls="row" onClick={()=>dialog('settings')}><Settings2/>설정</Btn>
  </div>
 </aside>
 const home=<div className="scroll scene"><div className="wrap">
  <div className="eyebrow">2026년 12월 13일　 일요일</div>
  <h1>안녕하세요, broco님</h1>
  {d?<><Btn cls="hero" onClick={()=>open(d.id)}>
   <div className="heroText"><small><PenLine size={15}/> 이어서 쓰기</small><h2>{title(d)}</h2>
   <p>{excerpt(d)||'첫 문장을 적어보세요.'}</p><strong>문서 열기 <ArrowRight size={16}/></strong></div>
   <div className="panorama"><Landscape tone={d.tone||0} ratio={2.2}/></div>
  </Btn>
  <div className="between section"><h2><History/>최근 문서</h2><Btn cls="text" onClick={()=>dialog('search')}>전체 문서 <ChevronRight size={14}/></Btn></div>
  {recent.slice(0,6).map(a=><div className="item" key={a.id}><Btn onClick={()=>open(a.id)}>
   <span className={'stamp tone'+a.tone}><FileText/></span><span className="itemName"><strong>{title(a)}</strong><small>{pathLabel(a)||'최상위'}</small></span>
   <Status doc={a}/><small className="when">{a.editedAt?'방금':a.date.slice(6)}</small></Btn>
  </div>)}
  {!recent.length&&<p className="hint">다른 문서를 열면 여기에 표시됩니다.</p>}</>:<Btn cls="soft" onClick={()=>create()}>첫 문서 쓰기</Btn>}
 </div></div>
 function editor(){return <div key={d.id} className="scroll writer" onScroll={e=>positions.current[d.id]=e.currentTarget.scrollTop}><div className="paper">
  {covers&&d.tone!=null&&<div className="cover"><Landscape tone={d.tone}/></div>}
  {d.parent&&<Btn cls="eyebrow parent" onClick={()=>open(d.parent)}>{title(byId.get(d.parent))}</Btn>}
  <textarea aria-label="문서 제목" className="docTitle" placeholder="제목 없는 문서" rows="1" value={d.title} ref={input} onChange={e=>edit({title:e.target.value.replaceAll('\n','')})} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();api.current?.commands.focus('start')}}}/>
  <div className="meta"><span className="avatar small">b</span>broco　·　{d.date}<span className="grow"/><span><Check size={14}/>탭에 임시 저장</span></div>
  <Composer d={d} edit={edit} api={api}/>
  {tree(d.id).length>0&&<div className="childList">
   {tree(d.id).map(a=>docRow(a))}
  </div>}
  <div className="footnote">새로고침하면 편집 내용이 초기화돼요. <Btn onClick={()=>saveMD(d)}>Markdown 다운로드</Btn></div>
 </div></div>}
 const trashView=<div className="scroll scene"><div className="wrap"><h1>휴지통</h1>
  {trash.length===0&&<p>휴지통이 비어 있어요.</p>}
  {trash.map(a=><div className="item" key={a.id}><FileText/><strong>{title(a)}</strong><span className="grow"/><Btn cls="soft" onClick={()=>restore(a)}><RotateCcw/>복원</Btn></div>)}
 </div></div>
 function popup(){
  if(modal==='settings')return <><h2>개인 공간 설정</h2>
   <label className="setting">문서 표지 표시<input type="checkbox" checked={covers} onChange={()=>setCovers(!covers)}/></label>
   <label className="setting">본문 크게 보기<input type="checkbox" checked={large} onChange={()=>setLarge(!large)}/></label>
   <p className="footnote">이 시안에서는 모든 변경이 현재 탭에만 유지됩니다. 발행해도 외부에 공개되지 않아요.</p></>
  if(modal==='search')return <><h2>문서 검색</h2><input autoFocus placeholder="제목, 본문, 상위 문서로 검색" value={query} onChange={e=>setQuery(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&results.length)open(results[0].id)}}/>
    <div className="results">{results.map(a=>docRow(a))}{!results.length&&<p>검색 결과가 없어요.</p>}</div></>
  if(modal==='more')return <><h2>문서 관리</h2>
   <label>상위 문서<select value={d.parent??''} onChange={e=>move(Number(e.target.value)||null)}>
    <option value="">최상위</option>{active.filter(a=>!branch.includes(a)).map(a=>
     <option key={a.id} value={a.id}>{[...parents(a),a].map(title).join(' / ')}</option>)}</select></label>
    <Btn cls="row" onClick={()=>{pin(d);dialog()}}>{d.pinned?<PinOff/>:<Pin/>}{d.pinned?'고정 해제':'사이드바에 고정'}</Btn>
    <Btn cls="row" onClick={()=>create(d.id)}><Plus/>하위 문서 추가</Btn>
    <Btn cls="row" onClick={()=>saveMD(d)}><Download/>Markdown 다운로드</Btn>
    <Btn cls="row danger" disabled={hasPublished} onClick={putInTrash}><Trash2/>휴지통으로 이동</Btn>
    {hasPublished?<small>이 문서와 하위 문서의 공개 글을 비공개로 바꾼 뒤 이동할 수 있어요.</small>:
      branch.length>1&&<small>하위 문서 {branch.length-1}개도 함께 이동하며 한 번에 복원할 수 있어요.</small>}</>
  return <><h2>발행 미리보기</h2><p>독자에게는 아래 내용이 보입니다. 이 시안에서는 외부에 공개되지 않아요.</p>
   <div className="publishFields"><label>카테고리<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{['개발','에세이','기록'].map(x=><option key={x}>{x}</option>)}</select></label>
   <label>시리즈<input placeholder="선택 사항" value={form.series} onChange={e=>setForm({...form,series:e.target.value})}/></label></div>
   <div className="preview scroll"><Publication a={{...snap(d),...form,date:d.pubDate||d.pub?.date||date}}/></div>
   <div className="dialogfoot">{d.pub&&<><Btn cls="text" onClick={unpublish}>비공개 전환</Btn><Btn cls="text" onClick={()=>blog(d.id)}>발행본 보기</Btn></>}<span className="grow"/>
    <Btn cls="primary" disabled={!d.title.trim()||!plain(d.body).trim()} onClick={publish}>{d.pub?'다시 발행':'시안에 발행'}<ArrowUpRight size={15}/></Btn></div>
   {(!d.title.trim()||!plain(d.body).trim())&&<small>제목과 본문을 입력하세요.</small>}</>
 }
 return <div className={join('shell',large&&'large')}>{!hidden&&sidebar}
  <main><header>
   <Btn cls="icon mob" label="메뉴" onClick={()=>openDrawer(true)}><Menu/></Btn>
   {hidden&&<Btn cls="icon desktop" label="사이드바 열기" onClick={()=>setHidden(false)}><PanelLeft/></Btn>}
   {page==='editor'?<><div className="trail">
    {parents(d).map(a=><React.Fragment key={a.id}><Btn label={title(a)} onClick={()=>open(a.id)}>{title(a)}</Btn><ChevronRight size={14}/></React.Fragment>)}
    <span>{title(d)}</span></div>
    <div className="actions"><Status doc={d}/>
    {d.pinned&&<Btn cls="icon teal" label="고정 해제" onClick={()=>pin(d)}><Pin size={16}/></Btn>}
    <Btn cls="icon" label="문서 관리" onClick={()=>dialog('more')}><Ellipsis/></Btn>
    <Btn cls="primary" onClick={()=>{setForm({series:d.series,category:d.category});dialog('preview')}}>{d.pub?'발행 관리':'발행하기'}<ArrowUpRight size={15}/></Btn></div></>:
    <><strong>{page==='home'?'홈':'휴지통'}</strong><span className="grow"/><Btn cls="primary narrowNew" onClick={()=>create()}><SquarePen size={16}/>새 문서</Btn></>}
  </header>
  {page==='home'?home:page==='trash'?trashView:editor()}</main>
  {drawer&&<div className="veil drawer" onMouseDown={e=>{if(e.target===e.currentTarget)openDrawer(false)}}>{sidebar}</div>}
  {modal&&<Modal wide={modal==='preview'} close={()=>dialog()}>{popup()}</Modal>}
 </div>
}
createRoot(document.getElementById('root')).render(<Workspace/>)

// Throwaway Ferry A/B/C prototype. What works best as the entry to writing, reading and publishing?
import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {Editor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {Landscape} from './Landscape.jsx'
import {Ship,Search,Plus,ChevronLeft,ChevronRight,ChevronDown,FileText,Folder,PanelLeft,Star,Sun,Rss,Globe2,LockKeyhole,ArrowUpRight,ArrowRight,BookOpen,Bookmark,Check,Columns2,Maximize2,Download,PenLine,Menu,X,List,Bold,Italic,Heading2,Quote,Undo2,Redo2,Link2,BookMarked,Info,Eye,Unlink,SquarePen,Code2,FilePlus2,History} from 'lucide-react'
import './style.css'

const esc = x => x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const parsed = s=>new DOMParser().parseFromString(s,'text/html').body
const plain = s=>parsed(s).textContent
const md = s=>s.split('\n\n').map(p=>p.startsWith('## ')?'<h2>'+esc(p.slice(3))+'</h2>':p.startsWith('> ')?'<blockquote><p>'+esc(p.slice(2))+'</p></blockquote>':'<p>'+esc(p)+'</p>').join('')
const num=i=>String(i).padStart(2,'0')
const title=d=>d.title||'제목 없는 문서'
const date='2026년 12월 13일'
const initial=__DRAFT__.trim().split('\n\n')
const doc=(id,section,name,body,tone,star=false)=>({id,section,title:name,body:md(body),tone,star,refs:[],date:id===1?date:'2026년 12월 '+(14-id)+'일',series:section==='Ferry'?'Ferry 개발기':'',category:section==='일상'?'에세이':'개발'})
const docs0=[
 doc(1,'Ferry',initial[0].replace('# Ferry 개발기 1. ',''),initial.slice(2).join('\n\n'),0,true),
 doc(2,'Ferry','읽다가 바로 기록하는 화면','RSS에서 마음에 드는 문장을 만났을 때, 읽던 자리를 잃지 않고 내 생각을 덧붙일 수 있을까?\n\n## 다음에 확인할 것\n\n왼쪽에 원문을 두고 오른쪽에 내 문서를 띄운다. 인용을 넣고도 읽던 위치가 유지되는지 확인해 보자.',1),
 doc(3,'Ferry','개인 노트와 발행본의 경계','발행한 다음에도 안심하고 내 생각을 더 적을 수 있어야 한다.\n\n## 원칙\n\n공개 글을 수정하고 저장해도 독자에게는 마지막 발행본만 보인다. 새로 고친 내용은 다시 발행할 때 공개한다.',2),
 doc(4,'개발 노트','Rust의 소유권 이해하기','소유권은 값을 누가 관리하는지 정하는 규칙이다.\n\n## 빌림\n\n참조를 쓰면 값의 소유권을 넘기지 않고 그 값을 사용할 수 있다. 다음에는 작은 예제를 직접 만들어 보자.',3,true),
 doc(5,'개발 노트','PostgreSQL 검색 실험','제목과 본문에서 원하는 단어가 포함된 문서를 찾는다. 태그나 출처를 더하면 결과를 얼마나 좁힐 수 있을까?',1),
 doc(6,'일상','산책하며 발견한 것들','바닷가를 따라 걷다가 멀리서 들어오는 배 한 척을 봤다.\n\n목적지에 도착한 순간보다 배가 해안선을 천천히 따라오는 모습이 더 오래 기억에 남았다.',2,true)
]
const snap=d=>({title:title(d),body:d.body,category:d.category,series:d.series,tone:d.tone,date:d.date})
docs0[5].pub={...snap(docs0[5]),seq:1}
const feeds0=[
 ['Paper Trail','느슨하게 연결된 노트의 힘','오래된 메모를 다시 발견하는 가장 좋은 순간은 새로운 질문을 품고 있을 때다.','메모를 잘 정리하고 싶어 폴더부터 만들었다. 그러나 가장 자주 꺼내 보는 건 여러 문서에서 링크를 걸어 둔 짧은 문단이었다.','다시 찾을 수 있는 단서','글을 쓰는 동안 떠오른 질문을 그대로 남겨 둔다. 한 달 뒤, 전혀 다른 자료를 읽다가 그 질문이 떠오르면 새 문서에서 링크를 건다. 그때 두 기록 사이에 맥락이 생긴다.','두 기록 사이에 왜 연결이 생겼는지 한 줄만 덧붙여도 충분하다. 검색 결과에 같은 단어가 보이는 것과는 다른 경험이다.',1,'12분 전'],
 ['Form & Field','작은 도구를 오래 쓰게 되는 이유','사용자가 하던 일을 이어갈 수 있다는 확신은 작은 경험들이 쌓여 만들어진다.','앱을 열자 어제 작업했던 문서가 그대로 나타난다. 창을 닫기 전 어디까지 읽었는지도 기억하고 있다.','작업을 놓치지 않기','도구를 쓰는 시간이 길어질수록 새로운 기능보다 오래된 습관을 지켜 주는 일이 중요해진다.','잠깐 자리를 비우고 돌아오는 순간부터 설계를 시작해 보면 어떨까.',2,'1시간 전'],
 ['Rust Notes','빌림을 이해하는 작은 실험','코드 한 줄을 옮기다 만난 컴파일 오류가 소유권을 다시 보게 했다.','문자열의 길이를 구하는 간단한 함수를 작성했다. 값을 옮기는 대신 참조를 전달해 보았다.','소유권을 남겨 두기','가장 먼저 살펴본 것은 이 값을 마지막으로 사용하는 곳이었다. 값을 계속 써야 한다면 참조를 넘기는 쪽이 자연스럽다.','작은 예제부터 일상적인 코드까지 한 단계씩 늘려 보자.',3,'3시간 전'],
 ['Paper Trail','개인 위키에 출처를 남기는 법','기록을 남길 때는 미래의 나에게 질문할 기회도 남겨 둔다.','자료를 읽다가 유용한 대목을 발견했다면 출처와 함께 내가 그 대목을 고른 이유를 적는다.','원문으로 가는 길','짧은 인용문은 당시의 관심사를 알려 준다. 나중에는 링크를 통해 앞뒤의 맥락도 다시 확인할 수 있다.','모든 글에 같은 양식을 적용할 필요는 없다. 꼭 필요한 정보부터 남겨 보자.',0,'어제']
].map(([source,name,quote,intro,head,text,last,tone,when],i)=>({id:i,source,name,quote,intro,head,text,last,tone,when,saved:i===2,read:i===3}))
const variants=['문서 중심','오늘의 맥락','읽기와 쓰기']
const groups=['Ferry','개발 노트','일상']
const getVariant=()=>Math.max(0,['A','B','C'].indexOf(new URLSearchParams(location.search).get('variant')))
const join=(...c)=>c.filter(Boolean).join(' ')
function Btn({label,children,onClick,cls='',...rest}){return <button type="button" title={label} aria-label={label} onClick={onClick} className={cls} {...rest}>{children}</button>}
function Brand({mini=false,go}){return <Btn label="Ferry 시작 화면" cls="brand" onClick={go}><b><Ship size={21}/></b>{!mini&&'Ferry'}</Btn>}
function Modal({children,close,wide=false}){
 useEffect(()=>{let prev=document.activeElement;const el=document.querySelector('.modal');if(!el.contains(document.activeElement))el.focus();return()=>prev?.focus?.()},[])
 return <div className="veil" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section tabIndex={-1} role="dialog" aria-modal="true" className={'modal '+(wide?'wide':'')}><Btn label="닫기" cls="close icon" onClick={close}><X/></Btn>{children}</section></div>
}
function Switcher({v,switchTo,help}){return <nav className="switch" aria-label="시안 선택">
 <Btn label="이전 시안 (←)" onClick={()=>switchTo(v-1)}><ChevronLeft/></Btn>
 {variants.map((s,i)=><Btn key={s} label={s} aria-pressed={v===i} cls={v===i?'on':''} onClick={()=>switchTo(i)}><b>{'ABC'[i]}</b><span>{s}</span></Btn>)}
 <Btn label="다음 시안 (→)" onClick={()=>switchTo(v+1)}><ChevronRight/></Btn>
 <Btn label="프로토타입 안내 · 임시 저장" onClick={help}><Info size={16}/></Btn>
 </nav>}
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
function App(){
 const [v,V]=useState(getVariant),[page,P]=useState(v===1?'home':'edit'),[mode,M]=useState(v===2?'split':'write')
 const [docs,D]=useState(docs0),[id,ID]=useState(1),[feeds,F]=useState(feeds0),[rid,RID]=useState(0)
 const [modal,O]=useState(''),[toast,T]=useState(''),timer=useRef(),[collapsed,S]=useState(false),[drawer,U]=useState(false)
 const [folds,H]=useState([]),[filter,L]=useState('전체'),[q,Q]=useState(''),[memo,N]=useState(''),[pubid,PI]=useState(null)
 const [form,G]=useState({}),[selection,Z]=useState(''),[feedUrl,FU]=useState(''),[subs,SU]=useState([])
 const [savedAt,SA]=useState(''),api=useRef(),positions=useRef({}),titleBox=useRef(),newDoc=useRef(false),readPos=useRef({})
 const d=docs.find(a=>a.id===id),r=feeds.find(f=>f.id===rid),pubs=docs.filter(a=>a.pub).map(a=>({...a.pub,id:a.id})).sort((a,b)=>b.seq-a.seq)
 const changed=d.pub&&(d.title!==d.pub.title||d.body!==d.pub.body)
 const unread=feeds.filter(f=>!f.read).length
 function notify(s){clearTimeout(timer.current);T(s);timer.current=setTimeout(()=>T(''),2400)}
 function close(){O('');U(false);Q('');Z('')}
 function resetPage(p){close();P(p);PI(null);S(false)}
 function start(){resetPage(v===1?'home':'edit');M(v===2?'split':'write')}
 function switchTo(i){
   let j=(i+3)%3;if(v===j)return
   const u=new URL(location.href);u.searchParams.set('variant','ABC'[j])
   try{history.replaceState(null,'',u)}catch{}
   V(j);resetPage(j===1?'home':'edit');M(j===2?'split':'write');T('')
 }
 function patch(docId,changes){D(prev=>prev.map(a=>a.id===docId?{...a,...changes}:a))}
 function edit(changes){patch(id,changes);SA(new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}))}
 function toggleStar(a){patch(a.id,{star:!a.star})}
 function openDoc(docId,split=false){ID(docId);resetPage('edit');M(split?'split':'write');SA('')}
 function create(text='',ref=null,section=d.section){
   const n=Date.now()
   const a=doc(n,section,text.slice(0,42)||'',text,n%4)
   a.date=date;a.series='';a.refs=ref===null?[]:[ref]
   D(x=>[a,...x]);H(x=>x.filter(s=>s!==section));newDoc.current=true;openDoc(n,v===2&&ref!==null);N('')
 }
 function changeFeed(k,changes){F(prev=>prev.map(a=>a.id===k?{...a,...changes}:a))}
 function read(k,split=false){
   RID(k);changeFeed(k,{read:true});resetPage('edit');M(split?'split':'read');Z('')
 }
 function addRef(k){
   if(d.refs.includes(k))return
   edit({refs:[...d.refs,k]});notify('참고 자료에 연결했어요. 발행본에는 포함되지 않아요.')
 }
 function insert(){
   let quote=selection||r.quote
   if(!api.current){M('split');return}
   const ed=api.current
   const where=ed.state.selection.from>1?ed.state.selection.to:ed.state.doc.content.size
   ed.chain().focus().insertContentAt(where,[{type:'blockquote',content:[{type:'paragraph',content:[{type:'text',text:quote},{type:'hardBreak'},{type:'text',text:'— '+r.source+' 〈'+r.name+'〉'}]}]},{type:'paragraph'}]).run()
   if(!d.refs.includes(r.id))addRef(r.id)
   notify('본문에 인용문과 출처를 넣었어요.');Z('')
   if(innerWidth<800)M('write')
 }
 const search=()=>{Q('');O('search');U(false)}
 function publish(){
   let seq=d.pub?.seq??Math.max(0,...pubs.map(x=>x.seq))+1
   patch(id,{...form,pub:{...snap(d),...form,seq,date:d.pub?.date??date}})
   resetPage('blog');PI(id);notify('시안에만 발행했어요. 외부 공개는 되지 않아요.')
 }
 function preview(){T('');G({series:d.series,category:d.category});O('preview')}
 function openBlog(pid=null){resetPage('blog');PI(pid)}
 function library(f='전체'){resetPage('feeds');L(f)}
 function goHome(){resetPage('home')}
 useEffect(()=>{
   const keys=e=>{
    if(e.key==='Escape'){close();return}
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();return}
    if(modal||e.target.closest('input,textarea,select,[contenteditable]')||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();switchTo(v+(e.key==='ArrowLeft'?-1:1))}
   };document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys)
 })
 useEffect(()=>{if(page==='edit'&&mode!=='write')changeFeed(rid,{read:true})},[page,mode,rid,v])
 useEffect(()=>{
   if(titleBox.current){let el=titleBox.current;el.style.height='1px';el.style.height=el.scrollHeight+'px'
     if(newDoc.current){el.focus();newDoc.current=false}}
 },[d.title,v,page,mode,id,collapsed])
 useEffect(()=>{
  const resize=()=>{const el=titleBox.current;if(el){el.style.height='1px';el.style.height=el.scrollHeight+'px'}}
  window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize)
 },[])
 useEffect(()=>{
   const el=document.querySelector('.writer');if(el)el.scrollTop=positions.current[id]||0
   const reading=document.querySelector('.article');if(reading)reading.scrollTop=readPos.current[rid]||0
 },[v,page,mode,id,rid])
 const add=()=>create()
 const navItems=[['오늘',Sun,goHome,page==='home'],['읽을거리',Rss,()=>library(),page==='feeds'||mode==='read'&&page==='edit'],['내 블로그',Globe2,()=>openBlog(),page==='blog']]
 const starButton=a=><Btn cls={join('icon',a.star&&'gold')} label={a.star?'즐겨찾기 해제':'즐겨찾기에 추가'} onClick={()=>toggleStar(a)}><Star fill={a.star?'currentColor':'none'}/></Btn>
 function docRow(a){return <Btn key={a.id} cls={join('row treeDoc',id===a.id&&page==='edit'&&'active')} onClick={()=>openDoc(a.id)} label={title(a)}><FileText/><span>{title(a)}</span>{a.pub&&<Globe2 size={13}/>}</Btn>}
 const side=<aside className="side">
  <div className="row brandrow"><Brand go={start}/><span className="grow"/><Btn cls="icon" label="사이드바 접기" onClick={()=>{S(true);U(false)}}><PanelLeft/></Btn></div>
  <Btn cls="row searchbox" onClick={search}><Search/>검색<kbd>⌘ K</kbd></Btn>
  <Btn cls="primary big" onClick={add}><SquarePen/>새 문서</Btn>
  <div className="scroll tree">
  {navItems.map(([name,I,run,on],i)=><Btn key={name} label={name} cls={join('row',on&&'active')} onClick={run}><I/>{name}{i===1&&<small>{unread}</small>}{i===2&&<ArrowUpRight size={15}/>}</Btn>)}
  <div className="treehead">즐겨찾기</div>
  {docs.filter(a=>a.star).map(docRow)}
  {!docs.some(a=>a.star)&&<small>별표를 눌러 추가하세요</small>}
  <div className="treehead">내 문서<Btn cls="icon" label="새 문서 추가" onClick={add}><Plus size={15}/></Btn></div>
  {groups.map(s=><div key={s}><div className="folder"><Btn cls="row" onClick={()=>H(x=>x.includes(s)?x.filter(z=>z!==s):[...x,s])}>{folds.includes(s)?<ChevronRight size={14}/>:<ChevronDown size={14}/>}<Folder/>{s}</Btn><Btn label={s+'에 추가'} cls="icon" onClick={()=>create('',null,s)}><Plus size={15}/></Btn></div>
   {!folds.includes(s)&&<div className="indent">{docs.filter(a=>a.section===s).map(docRow)}</div>}</div>)}
  </div>
  <div className="profile"><b className="avatar">b</b><strong>broco</strong><span className="grow"/><Btn label="사용 안내" cls="icon" onClick={()=>O('help')}><Info/></Btn></div>
 </aside>
 const mobileMenu=<Btn cls="icon mob" label="메뉴" onClick={()=>U(true)}><Menu/></Btn>
 function controls(){return <div className="actions">
  <span className="privacy">{d.pub?<Globe2 size={14}/>:<LockKeyhole size={14}/>}{d.pub?changed?'변경 있음':'공개':'비공개'}</span>
  {starButton(d)}
  <Btn cls="primary" onClick={preview}>{d.pub?'발행 관리':'발행하기'}<ArrowUpRight size={15}/></Btn></div>}
 function writer(compact=false){return <div key={id} className={join('writer scroll',compact&&'compact')} onScroll={e=>positions.current[id]=e.currentTarget.scrollTop}>
 <div className="paper">
 {!compact&&d.id<10&&<div className="cover"><Landscape tone={d.tone}/></div>}
 <div className="eyebrow">{d.section==='Ferry'&&d.id<=2?'FERRY 개발기   /   '+num(d.id):d.section}</div>
 <textarea rows="1" ref={titleBox} className="docTitle" aria-label="문서 제목" placeholder="제목 없는 문서" value={d.title} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();api.current?.commands.focus('start')}}} onChange={e=>edit({title:e.target.value.replaceAll('\n','')})}/>
 <div className="meta"><span className="avatar small">b</span>broco<span>·</span>{d.date}<span>·</span>{plain(d.body).length.toLocaleString()}자
 <span className="grow"/><span title={savedAt}><Check size={14}/>탭에 임시 저장</span></div>
 {d.refs.map(k=>{let f=feeds.find(a=>a.id===k);return <div className="ref" key={k}><Btn onClick={()=>read(k,true)}><Link2 size={14}/><span>{f.name}</span></Btn><Btn label="연결 해제" onClick={()=>edit({refs:d.refs.filter(a=>a!==k)})}><Unlink size={14}/></Btn></div>})}
 <Composer key={id} d={d} edit={edit} api={api}/>
 <div className="footnote">프로토타입의 기록은 이 탭에서만 유지돼요. <Btn onClick={()=>saveMD(d)}>Markdown 다운로드</Btn></div>
 </div></div>}
 function feedRow(f,short=false){return <div className="feedrow" key={f.id}>
 <Btn onClick={()=>read(f.id,v===2)}><div className="tinycover"><Landscape ratio={1.55} tone={f.tone}/></div>
 <div className="feedlabel"><small>{!f.read&&<i/>}{f.source}　·　{f.when}</small><strong>{f.name}</strong>{!short&&<span>{f.quote}</span>}</div></Btn>
 {bookmark(f)}</div>}
 function bookmark(f){return <Btn cls={join('icon',f.saved&&'teal')} label={f.saved?'저장 취소':'나중에 읽기'} onClick={()=>changeFeed(f.id,{saved:!f.saved})}><Bookmark fill={f.saved?'currentColor':'none'}/></Btn>}
 function home(){return <div className="scroll scene"><div className="dashboard wrap">
  <div className="welcome"><div><div className="eyebrow">2026년 12월 13일　 일요일</div><h1>안녕하세요, broco님</h1>
  <p>이어서 쓸 문서 {docs.filter(a=>!a.pub).length}개와 새로 도착한 글 {unread}개가 있어요.</p></div>
  <Btn cls="primary" onClick={add}><Plus/>새 문서</Btn></div>
  <div className="dashGrid"><div>
   <h2><History/>이어서 쓰기</h2>
   <Btn cls="resume" onClick={()=>openDoc(id)}><Landscape tone={d.tone} ratio={3.4}/>
   <div><small>{d.section}　/　{d.pub?'공개':'비공개'}</small><h3>{title(d)}</h3><p>{plain(d.body).slice(0,80)}</p><ArrowRight/></div></Btn>
   <h2><Rss/>오늘의 읽을거리<Btn onClick={()=>library()}>전체 보기 <ChevronRight size={14}/></Btn></h2>
   {feeds.slice(0,3).map(f=>feedRow(f,true))}
  </div><div>
   <h2><PenLine/>빠른 기록</h2>
   <div className="quick"><textarea placeholder="지금 떠오른 생각을 적어보세요" aria-label="빠른 기록" value={memo} onChange={e=>N(e.target.value)}/><div><small><LockKeyhole size={13}/> 나만 보기</small><Btn cls="primary" disabled={!memo.trim()} onClick={()=>create(memo)}>문서로 쓰기 <ArrowRight size={14}/></Btn></div></div>
   <h2><Star/>즐겨찾기</h2>{docs.filter(a=>a.star).map(docRow)}
   {!docs.some(a=>a.star)&&<p>문서에 별표를 눌러 두세요.</p>}
   <h2><BookMarked/>저장한 자료</h2>
   {feeds.filter(f=>f.saved).map(f=><Btn key={f.id} cls="row treeDoc" onClick={()=>read(f.id,true)}><Bookmark/><span>{f.name}</span></Btn>)}
   {!feeds.some(f=>f.saved)&&<Btn cls="text" onClick={()=>library()}>읽을거리 둘러보기 →</Btn>}
  </div></div>
 </div></div>}
 function libraryView(){
 const items=feeds.filter(f=>filter==='전체'||filter==='저장함'&&f.saved||filter==='안 읽음'&&!f.read||filter===f.source)
 return <div className="scroll scene"><div className="wrap listing"><div className="between"><h1>읽을거리</h1><Btn cls="primary" onClick={()=>O('subscribe')}><Plus/>구독 추가</Btn></div>
 <div className="filters">{['전체','안 읽음','저장함'].map(f=><Btn key={f} cls={filter===f?'selected':''} onClick={()=>L(f)}>{f}</Btn>)}
 <select aria-label="구독 출처" value={['전체','안 읽음','저장함'].includes(filter)?'':filter} onChange={e=>L(e.target.value||'전체')}><option value="">모든 출처</option>{[...new Set(feeds.map(a=>a.source))].map(s=><option key={s}>{s}</option>)}</select></div>
 {items.map(f=>feedRow(f))}{!items.length&&<p>이 목록에 남은 글이 없어요.</p>}
 <div className="footnote">화면 비교를 위한 예시 피드입니다. 실제 구독 요청을 보내지 않아요.</div>
 </div></div>}
 function reader(){return <section className="readpane">
 <div className="readtop"><Btn onClick={()=>library()}><Rss size={15}/> 읽을거리 <ChevronDown size={14}/></Btn>
 <span className="grow"/><Btn cls="icon" label="이전 기사" onClick={()=>read((rid-1+feeds.length)%feeds.length,mode==='split')}><ChevronLeft/></Btn>
 <Btn cls="icon" label="다음 기사" onClick={()=>read((rid+1)%feeds.length,mode==='split')}><ChevronRight/></Btn>{bookmark(r)}</div>
 <div className="article scroll" key={rid} onScroll={e=>readPos.current[rid]=e.currentTarget.scrollTop}>
 <div className="articleInner">
 <small className="source"><span>{r.source.slice(0,1)}</span>{r.source}　·　예시 기사</small>
 <h1>{r.name}</h1><div className="byline">{r.when}　·　2분 읽기</div>
 <div className="cover"><Landscape tone={r.tone} ratio={3.15}/></div>
 <article className="prose" onMouseUp={e=>{const s=window.getSelection();Z(e.currentTarget.contains(s.anchorNode)&&e.currentTarget.contains(s.focusNode)?s.toString().trim():'')}}>
 <p>{r.intro}</p><p><mark>{r.quote}</mark></p><h2>{r.head}</h2><p>{r.text}</p><p>{r.last}</p></article>
 <Btn cls="text" onClick={()=>create('',r.id)}><FilePlus2/>이 기사로 새 문서 시작</Btn>
 </div></div>
 <div className="clipbar">{mode==='read'?<><Btn cls="soft" onClick={()=>create('',r.id)}><Plus/>새 문서</Btn><Btn cls="primary" onClick={()=>M('split')}><Columns2/>옆에 문서 열기</Btn></>:<>
 <Btn cls="soft" disabled={d.refs.includes(r.id)} onClick={()=>addRef(r.id)}>{d.refs.includes(r.id)?<Check/>:<Link2/>}{d.refs.includes(r.id)?'연결됨':'출처 연결'}</Btn>
 <Btn cls="primary" onMouseDown={e=>e.preventDefault()} onClick={insert}><Quote/>{selection?'선택 문장 인용':'강조 문장 인용'}<ArrowRight size={15}/></Btn></>}</div>
 </section>}
 function editorLayout(){return <div className={join('editing',mode)}>
  {mode!=='write'&&reader()}
  <section className="writepane">
  {mode==='split'&&<div className="readtop"><Btn onClick={()=>O('files')}><FileText size={15}/><span>{title(d)}</span><ChevronDown size={14}/></Btn>
  <span className="grow"/><Btn cls="icon" label="새 문서" onClick={()=>create('',r.id)}><Plus/></Btn>
  <Btn cls="icon" label="쓰기만 보기" onClick={()=>M('write')}><Maximize2 size={15}/></Btn></div>}
  {mode!=='read'&&writer(mode==='split')}
  </section>
 </div>}
 function layoutTabs(){return <div className="layouts">{[['read','읽기',BookOpen],['split','나란히',Columns2],['write','쓰기',PenLine]].map(([k,s,I])=><Btn key={k} cls={mode===k?'here':''} onClick={()=>{M(k);Z('')}}><I/>{s}</Btn>)}</div>}
 function blog(){
  const article=pubs.find(a=>a.id===pubid)
  const series=article?.series?pubs.filter(a=>a.series===article.series).reverse():[]
  return <section className="scroll scene" key={pubid||'public'}><div className="wrap listing blog">
  <div className="between bloghead"><Btn onClick={()=>openBlog()}>broco<span>.</span></Btn><small><Eye size={15}/> 독자 화면 · 시안</small></div>
  {article?<><Btn cls="text" onClick={()=>openBlog()}><ChevronLeft/>전체 글</Btn>
   {published(article)}
   {series.length>0&&<div className="series"><h3>{article.series} · {series.length}편</h3>{series.map((a,i)=><Btn key={a.id} cls={join('row',a.id===article.id&&'active')} onClick={()=>PI(a.id)}>{num(i+1)}　{a.title}</Btn>)}</div>}
  </>:<><h1>전체 글 <small>{pubs.length}</small></h1>{pubs.map(a=><Btn key={a.id} cls="blogrow" onClick={()=>PI(a.id)}><div><small>{a.series||a.category}　·　{a.date}</small><h2>{a.title}</h2><p>{plain(a.body).slice(0,80)}</p></div><div className="tinycover"><Landscape tone={a.tone} ratio={1.6}/></div></Btn>)}{!pubs.length&&<p>아직 발행한 글이 없어요.</p>}</>}
  </div></section>}
 function published(a){return <div className="publicBody"><small>{a.category}　·　{a.date}</small><h1>{a.title}</h1>{a.id<10&&<div className="cover"><Landscape tone={a.tone}/></div>}<div className="prose" dangerouslySetInnerHTML={{__html:a.body}}/></div>}
 const content=page==='home'?home():page==='feeds'?libraryView():page==='blog'?blog():editorLayout()
 const viewname={home:'오늘',feeds:'읽을거리',blog:'내 블로그'}[page]
 const fileBtn=<Btn cls="icon" label="문서 선택" onClick={()=>O('files')}><Folder/></Btn>
 const splitBtn=<Btn cls="icon" label={mode==='write'?'읽을거리와 나란히':'문서에 집중'} onClick={()=>M(mode==='write'?'split':'write')}><Columns2/></Btn>
 const trail=<div className="trail">{page==='edit'&&mode==='read'?'읽을거리':page==='edit'?<><Btn onClick={()=>O('files')}><Folder size={16}/>{d.section}</Btn><ChevronRight size={14}/><span>{title(d)}</span></>:viewname}</div>
 const topActions=page==='edit'&&mode==='read'?<Btn cls="soft" onClick={()=>M('write')}><PenLine/>내 문서로</Btn>:page==='edit'?<>{v!==2&&splitBtn}{controls()}</>:page==='blog'?<Btn cls="soft" onClick={()=>openDoc(pubid||id)}><PenLine/>{pubid?'원본 편집':'문서로 돌아가기'}</Btn>:null
 function VariantA(){return <div className="shell a">{!collapsed&&side}<main>
 <header>{mobileMenu}{collapsed&&<Btn cls="icon desktop" label="사이드바 열기" onClick={()=>S(false)}><PanelLeft/></Btn>}{trail}<span className="grow"/>{topActions}</header>
 {content}</main></div>}
 function VariantB(){return <div className="shell b"><main>
 <header className="horizontal">{mobileMenu}<Brand go={start}/><div className="tabs">
 {navItems.map(([name,I,run,on],i)=><React.Fragment key={name}><Btn cls={on?'current':''} onClick={run}>{name}</Btn>{i===0&&<Btn cls={page==='edit'&&mode!=='read'?'current':''} onClick={()=>O('files')}>내 문서</Btn>}</React.Fragment>)}
 </div><span className="grow"/><Btn cls="icon" label="검색" onClick={search}><Search/></Btn>
 {topActions||<><span className="avatar">b</span></>}</header>
 {content}</main></div>}
 function VariantC(){return <div className="shell c"><nav className="rail"><Brand mini go={start}/>
 <Btn cls="primary icon" label="새 문서" onClick={add}><Plus/></Btn>
 <Btn cls="icon" label="검색" onClick={search}><Search/></Btn>{fileBtn}
 {navItems.map(([s,I,go,on])=><Btn key={s} cls={join('icon',on&&'lit')} label={s} onClick={go}><I/></Btn>)}
 <span className="grow"/><span className="avatar">b</span></nav>
 <main><header>{mobileMenu}<strong className="workspace">{viewname||'작업 공간'}</strong>
 {page==='edit'&&layoutTabs()}<span className="grow"/>{topActions||<Btn cls="icon" label="작업 공간" onClick={start}><Columns2/></Btn>}</header>
 {content}</main></div>}
 function dialog(){
 if(modal==='help')return <><h2>Ferry 프로토타입</h2><p>아래 막대나 ← → 키로 세 가지 시안을 비교해 보세요. 같은 문서와 읽을거리를 사용합니다.</p>
 <p>A　문서 트리에서 기록을 찾아 이어 쓰세요.<br/>B　최근 작업과 새 기사를 함께 확인하세요.<br/>C　기사에서 문장을 선택하고 옆에 인용하세요.</p>
 <p>편집, 발행, 구독은 이 탭에서만 동작합니다. 새로고침하면 초기화됩니다. 중요한 글은 미리 내려받으세요.</p>
 <Btn cls="primary" onClick={()=>saveMD(d)}><Download/>현재 문서 내려받기</Btn></>
 if(modal==='search'||modal==='files'){
  const has=s=>s.toLowerCase().includes(q.toLowerCase())
  const res=docs.filter(a=>has([a.title,plain(a.body),a.section].join(' ')))
  const fs=modal==='search'?feeds.filter(f=>has(Object.values(f).join(' '))):[]
  return <><h2>{modal==='search'?'통합 검색':'내 문서'}</h2>
  <input autoFocus placeholder={modal==='search'?'제목, 본문, 읽을거리 검색':'문서 찾기'} value={q} onChange={e=>Q(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){if(res.length)openDoc(res[0].id,mode==='split');else if(fs.length)read(fs[0].id,v===2)}}}/>
  <div className="results"><div className="treehead">문서 {res.length}<Btn cls="text" onClick={add}><Plus size={14}/>새 문서</Btn></div>
  {res.map(a=><Btn key={a.id} cls="row treeDoc" onClick={()=>openDoc(a.id,mode==='split'&&page==='edit')}><FileText/><span>{title(a)}</span><small>{a.section}</small></Btn>)}
  {fs.length>0&&<div className="treehead">읽을거리</div>}{fs.map(f=><Btn cls="row treeDoc" key={f.id} onClick={()=>read(f.id,v===2)}><Rss/><span>{f.name}</span></Btn>)}
  {!res.length&&!fs.length&&<p>검색 결과가 없어요.</p>}</div></>
 }
 if(modal==='subscribe')return <form onSubmit={e=>{e.preventDefault();let host;try{host=new URL(feedUrl).hostname}catch{}if(!host||!/^https?:\/\//.test(feedUrl)){notify('http 또는 https 주소를 입력하세요.');return}
 if(!subs.includes(feedUrl)){SU(x=>[...x,feedUrl]);F(x=>[...x,{...feeds0[1],id:Math.max(...x.map(o=>o.id))+1,source:host,name:'구독한 출처의 샘플 글',when:'방금',read:false,saved:false}])}
 FU('');library(host);notify('구독 화면을 예시 글로 구성했어요.')}}>
 <h2>구독 추가</h2><p>RSS 또는 Atom 주소를 입력하세요. 이 시안에서는 실제 요청 없이 예시 기사만 추가됩니다.</p>
 <input autoFocus type="url" required placeholder="https://example.org/feed.xml" value={feedUrl} onChange={e=>FU(e.target.value.trim())}/>
 <button className="primary">구독 미리보기</button></form>
 return <><h2>발행 미리보기</h2>
 <p className="notice">현재 제목과 본문이 시안의 독자 화면에 표시됩니다. 연결한 참고 자료는 제외되며 외부에 공개되지 않아요.</p>
 <div className="publishFields"><label>카테고리<select value={form.category} onChange={e=>G({...form,category:e.target.value})}>{['개발','에세이','기록'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>시리즈<input value={form.series} placeholder="선택 사항" onChange={e=>G({...form,series:e.target.value})}/></label></div>
 <div className="preview scroll">{published({...snap(d),id:d.id,...form,date:d.pub?.date||date})}</div>
 <div className="dialogfoot">{d.pub&&<><Btn cls="text" onClick={()=>{patch(id,{pub:null});close();notify('비공개로 전환했어요.')}}>비공개 전환</Btn><Btn cls="text" onClick={()=>openBlog(id)}>발행본 보기</Btn></>}<span className="grow"/>
 <Btn cls="primary" disabled={!d.title.trim()||!plain(d.body).trim()} onClick={publish}>{d.pub?'다시 발행':'시안에 발행'}<ArrowUpRight/></Btn></div>
 {(!d.title.trim()||!plain(d.body).trim())&&<small>제목과 본문을 입력하세요.</small>}</>
 }
 return <div className="app">{[VariantA,VariantB,VariantC][v]()}
 {drawer&&<div className="veil drawer" onMouseDown={e=>{if(e.target===e.currentTarget)U(false)}}>{side}</div>}
 {!modal&&!drawer&&<Switcher v={v} switchTo={switchTo} help={()=>O('help')}/>}
 {modal&&<Modal wide={modal==='preview'} close={close}>{dialog()}</Modal>}
 {toast&&<div role="status" className="toast">{toast}</div>}</div>
}
createRoot(document.querySelector('#root')).render(<App/>)

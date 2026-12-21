import React,{useId} from 'react'

function Notebook(){
 return <>
  <path fill="#e0a061" d="M-570 430L260 -80H50L-780 430ZM260 360L1000 -120V400Z"/>
  <g transform="rotate(-13 215 138)">
   <rect x="90" y="40" width="239" height="218" rx="8" fill="#b65e3e" opacity=".7"/>
   <rect x="80" y="28" width="236" height="218" rx="8" fill="#223f3c"/>
   <rect x="87" y="27" width="224" height="213" rx="7" fill="#efcf95"/>
   <rect x="87" y="21" width="224" height="213" rx="6" fill="#fff6da"/>
   <path d="M123 22v212" stroke="#e69265" strokeWidth="2"/>
   {Array.from({length:11},(_,i)=><path key={i} d={'M88 '+(57+i*16)+'h223'} stroke="#bbccc2" strokeWidth="1.3"/>)}
   {Array.from({length:9},(_,i)=><g key={i} transform={'translate(0 '+(42+i*21)+')'}><circle cx="100" r="4" fill="#183b39"/><path d="M74 0h25" stroke="#244741" strokeWidth="5" strokeLinecap="round"/></g>)}
   <path d="M138 55q9 -11 12 -6t12 -1l7 5 5 -5 5 6 20 -3m-60 20h66m-67 15h108m-108 15h78m-78 16h98" fill="none" stroke="#50766d" strokeWidth="3" strokeLinecap="round"/>
   <path d="M138 56h66" stroke="#ff9652" strokeWidth="8" opacity=".48"/>
   <path d="M140 187c12 -8 34 -35 44 -32 9 3 1 26 20 14 11 -8 22 -27 32 -27m-12 -3 15 1 -4 14" fill="none" stroke="#dd653a" strokeWidth="4" strokeLinecap="round"/>
   <path d="M265 21h21v64l-10 -9 -11 9Z" fill="#ef7348"/>
  </g>
  <g transform="translate(323 62) rotate(29)">
   <path d="M-7 0h24v155L5 182l-12 -27Z" fill="#834a35" opacity=".23" transform="translate(9 4)"/>
   <rect x="-12" y="-7" width="24" height="155" fill="#124f49" rx="6"/>
   <rect x="-12" y="17" width="24" height="6" fill="#eda449"/>
   <rect x="-6" y="0" width="4" height="58" rx="2" fill="#ffd577"/>
   <path d="M-12 130h24v18l-12 30 -12 -30Z" fill="#183132"/>
   <path d="M-10 143h20L0 172Z" fill="#efba62"/><circle cy="153" r="2.8" fill="#193335"/><path d="M0 153v18" stroke="#193335" strokeWidth="2"/>
  </g>
  <g transform="translate(410 -3)"><circle cx="6" cy="9" r="65" fill="#bf7645"/><circle r="66" fill="#fff2d0"/><circle r="52" fill="#be7143"/><circle r="45" fill="#683c2d"/><path d="M-35 3Q-27 -42 18 -33Q-21 -27 -35 3" fill="#be7143"/></g>
 </>
}
function Windows(){
 return <>
  <circle cx="116" cy="82" r="150" fill="#93a4e8"/>
  <path d="M-420 249Q-34 128 122 237T850 99V360H-420Z" fill="#9ca5e8"/>
  <g fill="none" stroke="#e7e7ff" strokeWidth="1.6">{Array.from({length:9},(_,i)=><ellipse key={i} cx="350" cy="250" rx={115+i*22} ry={80+i*14}/>)}</g>
  <g stroke="#38466d" strokeWidth="3" strokeLinejoin="round">
   <rect x="146" y="40" width="226" height="157" rx="12" fill="#5364b9"/>
   <rect x="119" y="59" width="226" height="157" rx="12" fill="#ffac7a"/>
   <rect x="92" y="78" width="226" height="157" rx="12" fill="#334078"/>
   <rect x="84" y="73" width="226" height="155" rx="12" fill="#f8f6ff"/>
   <path d="M84 101H310"/>
  </g>
  {[0,1,2].map(n=><circle key={n} cx={100+n*12} cy="87" r="3.7" fill={['#f4865f','#f1bd4f','#4ea486'][n]}/>)}
  <rect x="103" y="119" width="87" height="89" rx="6" fill="#e1e5fb"/>
  <circle cx="144" cy="160" r="26" fill="#fb8858"/>
  <path d="M103 199l37 -41 14 17 16 -24 20 27v30H103Z" fill="#355f99"/>
  <path d="M208 128h62" stroke="#2d406c" strokeWidth="10"/>
  <path d="M208 149h84m-84 12h66m-66 12h72" stroke="#acb5d4" strokeWidth="5"/>
  <rect x="208" y="187" width="43" height="15" rx="4" fill="#6666d0"/>
  <path d="M265 165l61 30 -27 7 16 28 -16 9 -15 -29 -17 19Z" fill="#252f58" stroke="white" strokeWidth="4" strokeLinejoin="round"/>
  <path fill="#fff4c4" d="M66 33q0 32 31 32 -31 0 -31 31 0 -31 -31 -31 31 0 31 -32M384 155q0 17 16 17 -16 0 -16 17 0 -17 -16 -17 16 0 16 -17"/>
 </>
}
function Terminal(){
 return <>
  <circle cx="307" cy="137" r="149" fill="#284663"/>
  <path d="M-400 216H840V340H-400Z" fill="#112339"/>
  <g transform="translate(223 132) rotate(-8)">
   <rect x="-136" y="-92" width="283" height="189" rx="15" fill="#111e31"/>
   <rect x="-142" y="-98" width="283" height="189" rx="15" fill="#13263b" stroke="#547693" strokeWidth="3"/>
   <path d="M-142 -64H140" stroke="#547693" strokeWidth="2"/>
   {['#ef855c','#ffc555','#53be99'].map((color,i)=><circle key={color} cx={-122+i*16} cy="-81" r="5" fill={color}/>)}
   <path d="M-116 -36l14 10 -14 10m22 0h19" fill="none" stroke="#66e3be" strokeWidth="6"/>
   <path d="M-116 5h36m11 0h25m-52 17h55m-32 17h86m-111 16h58" stroke="#617da2" strokeWidth="7"/>
   <path d="M-36 5h62m-56 17h34m-124 33h17" stroke="#f7a972" strokeWidth="7"/>
   <path d="M-56 -28h52m17 0h63" stroke="#c3dbe4" strokeWidth="7"/>
  </g>
  <g transform="translate(299 164) rotate(10)">
   {Array.from({length:16},(_,i)=><rect key={i} x="-8" y="-70" width="16" height="22" rx="2" transform={'rotate('+22.5*i+')'} fill="#ff8858"/>)}
   <circle r="60" fill="#ff8858"/><circle r="46" fill="#182b41"/>
   <path d="M-11 26v-53h18q29 0 19 21 -4 9 -15 9h-22m17 0 20 24m-48 -54h13m-13 54h21" stroke="#ff925d" strokeWidth="10" fill="none"/>
  </g>
 </>
}
export function Illustration({value}){
 const id='grain'+useId().replace(/\W/g,'')
 const bg=['#f5bc74','#c0c8f6','#1a314c'][value-4]
 return <svg className="print illustration" style={{background:bg}} viewBox="0 0 440 260" aria-hidden="true">
  <defs><filter id={id}><feTurbulence type="fractalNoise" baseFrequency=".57" numOctaves="3" stitchTiles="stitch"/></filter></defs>
  {value===4?<Notebook/>:value===5?<Windows/>:<Terminal/>}
  <rect x="-450" width="1340" height="260" opacity=".26" style={{mixBlendMode:'soft-light'}} filter={'url(#'+id+')'}/>
 </svg>
}

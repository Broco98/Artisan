import React,{useId} from "react"
// Original panoramic covers, drawn locally. The composition stays in view on narrow cards.
export function Landscape({tone=0,ratio=4.6}){
 const id='f'+useId().replaceAll(/[^a-z0-9]/gi,'')
 const [sky,haze,sun,far,mid,sea,near,ink,lit]=[
  ['#93c5c9','#f9e9cd','#ff9965','#a5c4bc','#699b98','#4a9c9c','#25696d','#123d47','#ffefcd'],
  ['#a8bce0','#f4d5bf','#ff956e','#abb1c6','#7c8fac','#708db2','#475c83','#253755','#fff1d5'],
  ['#ffb78d','#ffebbd','#fff6c8','#e9ac83','#b46f55','#dc8863','#803e3f','#482d3b','#ffdfba'],
  ['#a4c7b5','#f7f0ce','#efac56','#a4b799','#669779','#5e9f90','#245950','#113e40','#ffffdc']
 ][tone%4]
 const W=ratio*210
 const r=(i)=>Math.abs(Math.sin(i*457.45)*865.73)%1
 const trees=(x,y,amount,dir)=>Array.from({length:amount},(_,i)=>{
   let h=10+Math.pow(r(i+9),2)*52*(1-i/amount*.82),xx=x+dir*i*5,yy=y+i*1.55
   return <path key={i} transform={`translate(${xx} ${yy}) scale(${h/60})`} d="M0 -60 -6 -37 -3 -38 -10 -22 -6 -23 -14 -4 -2 -6 -2 2 2 2 2 -6 14 -4 6 -23 10 -22 3 -38 6 -37Z"/>
 })
 const sx=W*.64
 return <svg className="art" viewBox={`0 0 ${W} 210`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
 <linearGradient id={id+'s'} x2="0" y2="1"><stop stopColor={sky}/><stop offset="1" stopColor={haze}/></linearGradient>
 <linearGradient id={id+'w'} x2="0" y2="1"><stop stopColor={sea}/><stop offset="1" stopColor={near}/></linearGradient>
 <filter id={id+'n'}><feTurbulence type="fractalNoise" baseFrequency=".74" numOctaves="3" stitchTiles="stitch"/></filter>
 </defs>
 <path fill={`url(#${id}s)`} d={`M0 0H${W}V145H0Z`}/>
 <circle cx={sx} cy="75" r="32" fill={sun}/>
 <g fill="#fff8de" opacity=".6">
 {Array.from({length:14},(_,i)=><path key={i} transform={`translate(${W*r(i+1)} ${18+r(i+55)*70}) scale(${r(i)*.85+.25})`} d="M-89 1 Q-86 -2 -53 -2 Q-42 -9 -19 -5 Q-10 -20 10 -9 Q17 -9 21 -4 Q31 -7 42 -3 L81 0Z"/>)}</g>
 <g transform={`scale(${W/990} 1)`}>
 <path fill={far} d="M0 54 72 62 134 34 212 69 244 51 276 67 338 48 436 91 472 81 578 119 665 110 768 62 800 69 880 27 990 46V141H0Z"/>
 <path fill={mid} d="M0 55 65 44 170 87 203 77 268 100 336 84 457 118 523 127 632 125 701 110 760 105 854 70 926 89 990 57V140H0Z"/>
 <path fill={near} d="M0 92 105 76 242 103 280 118 382 126 414 132H0ZM990 69 925 72 810 113 754 120 690 132H990Z"/>
 </g>
 <path fill={`url(#${id}w)`} d={`M0 132H${W}V210H0Z`}/>
 {Array.from({length:100},(_,i)=><rect key={i} x={r(i+61)*W} y={133+r(i+100)*80} width={5+r(i+488)*53} height={r(i)*1.4+.5} fill={i%4?lit:ink} opacity={r(i+22)*.55}/>)}
 {Array.from({length:34},(_,i)=><rect key={i} x={sx+(r(i+4)-.65)*(i*3+30)} y={133+i*2.3} width={3+r(i+110)*33} height="1.6" fill={lit} opacity=".8"/>)}
 {ratio>2.6&&<g fill={ink}><path d="M0 102 87 133 107 138 166 143 193 150H0Z"/>{trees(0,112,21,1)}
 <g transform="translate(126 141)"><path fill={lit} d="M-10 0 -6 -44H7L10 0Z"/><path fill="#e16844" d="M-7 -31H7L8 -21H-8ZM-10 -55 0 -64 10 -55Z"/><path d="M-9 -43H9V-46H7V-55H-7V-46H-9ZM-2 0V-9H3V0Z"/><path fill={lit} d="M-4 -53H4V-47H-4Z"/></g></g>}
 <g transform={`translate(${W} 5) scale(-1 1)`} fill={ink}><path d="M0 93Q41 123 78 127L185 165 222 169 253 183 290 187H0Z"/>{trees(0,109,39,1)}</g>
 <g transform={`translate(${W*.43} 155) scale(${ratio>2?1:.68})`}>
 <path fill={lit} d="M-116 9 -47 3 60 6 -30 11Z"/><path fill={ink} d="M-57 -9H12L58 -15 47 3H-48Z"/>
 <path fill="#f37644" d="M-50 0H49L47 4H-47Z M-25 -26V-40H-14V-26Z"/>
 <path fill={lit} d="M-45 -9V-22H-8V-32H25V-13L38 -13V-9Z"/><path fill={ink} d="M-12 -34H28V-31H-12ZM5 -34V-52H7V-34Z"/>
 <path fill="#ef6841" d="M5 -51 -10 -48 5 -45Z"/>
 {Array.from({length:9},(_,i)=><rect key={i} x={-40+i*7.6} y={-19} width="4.7" height="5" fill={ink}/>)}
 <path stroke={ink} strokeWidth="5" strokeDasharray="6 2" d="M-5 -26H22"/>
 </g>
 <g transform={`translate(${W*.38} 39)`} stroke={ink} fill="none" strokeWidth="1.6" strokeLinecap="round"><path d="M-33 9q6 -1 10 5q4 -7 11 -7M0 0q7 -1 11 5q4 -7 12 -7M26 15q4 0 7 3q3 -4 8 -4"/></g>
 <path fill={ink} d={`M0 175L${W*.12} 198 ${W*.26} 210H0Z`}/>
 <rect width="100%" height="100%" style={{filter:`url(#${id}n)`,mixBlendMode:'soft-light'}} opacity=".55"/>
 </svg>
}

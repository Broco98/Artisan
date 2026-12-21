import React, {useId} from 'react'

export function Print({tone = 0}) {
  const id = 'wood' + useId().replace(/\W/g, '')
  const [sky, paper, sun, haze, back, ridge, hill, pine, ink, lake] = [
    ['#ecd9ae','#fbf1d8','#de6236','#ddd4ad','#b5bd9d','#819989','#4b7265','#214d43','#123c36','#8faa94'],
    ['#d6dce1','#fff2d7','#ee9966','#d1cfc0','#a6b2b1','#748f96','#487080','#2b4c61','#192f45','#97b4b4'],
    ['#f6ba83','#faedc7','#fff1c3','#e7ae79','#ce8963','#ac6850','#794744','#502e39','#382835','#de9369']
  ][tone % 3]
  const rand = n => Math.abs(Math.sin(178.9 * n + 44.1) * 18536.13) % 1
  function mountain(points, fill, variation, seed) {
    let line = 'M0 300'
    for(let x = 0; x <= 1000; x += 2) {
      const i = points.findIndex(p => p[0] >= x) || 1
      const [x1,y1] = points[i-1], [x2,y2] = points[i]
      const y = y1+(x-x1)*(y2-y1)/(x2-x1)+variation*(rand(seed+x)-.5)+2*Math.sin(x/6)
      line += 'L'+x+' '+Math.round(y)
    }
    return <path d={line+'L1000 300Z'} fill={fill}/>
  }
  function forest(start,end,count,level,size,color) {
    return <g fill={color}>{Array.from({length:count},(_,i)=>{
      const x = start+(end-start)*i/count
      const h = size*(.14+.86*rand(i+start))
      return <use key={i} href={'#'+id+'pine'} transform={'translate('+x+' '+level(x)+') scale('+h/100+')'}/>
    })}</g>
  }
  return <svg viewBox="0 0 1000 300" className="print" preserveAspectRatio="xMidYMid slice" role="img" aria-label="해 질 무렵 숲과 호숫가의 작은 오두막">
    <defs>
      <linearGradient id={id+'sky'} x2="0" y2="1"><stop stopColor={sky}/><stop offset=".61" stopColor={paper}/></linearGradient>
      <linearGradient id={id+'water'} x2=".2" y2="1"><stop stopColor={paper}/><stop offset="1" stopColor={lake}/></linearGradient>
      <filter id={id+'paper'}><feTurbulence type="fractalNoise" baseFrequency=".53" numOctaves="3" stitchTiles="stitch"/></filter>
      <path id={id+'pine'} d="M0 -100L-5 -78 -2 -80 -9 -65 -4 -67 -14 -52 -6 -55 -17 -38 -7 -43 -19 -28 -9 -31 -22 -14 -8 -18 -21 -6 -2 -8 -2 3 2 3 2 -9 20 -5 10 -15 19 -14 9 -26 18 -23 7 -39 15 -36 6 -52 14 -48 5 -64 10 -61 3 -78 6 -76Z"/>
    </defs>
    <rect width="1000" height="300" fill={'url(#'+id+'sky)'}/>
    <circle cx="615" cy="85" r="49" fill={sun}/>
    <g fill={paper} opacity=".76">{[0,1,2,3,4,5,6,7,8,9,10].map(i=><path key={i} transform={'translate('+rand(i+12)*1000+' '+(20+88*rand(i+46))+') scale('+(rand(i)*.8+.4)+')'} d="M-120 1l60 -4q14 -10 31 -7q19 -17 38 -4q19 -4 32 6l60 5 -28 2 39 2z"/>)}</g>
    {mountain([[0,90],[162,62],[227,98],[352,44],[506,112],[555,98],[640,137],[731,78],[840,106],[1000,50]],haze,4,3)}
    {mountain([[0,67],[130,117],[229,87],[350,124],[437,88],[513,133],[630,151],[757,107],[812,114],[935,57],[1000,72]],back,5,4)}
    {mountain([[0,58],[85,108],[121,92],[309,133],[384,117],[587,177],[704,150],[822,93],[1000,84]],ridge,5,7)}
    {mountain([[0,104],[98,102],[242,130],[350,169],[520,187],[740,178],[894,130],[1000,105]],hill,3,6)}
    <path d="M0 182Q280 194 496 183L1000 177V300H0" fill={'url(#'+id+'water)'}/>
    <g fill={paper}>{Array.from({length:110},(_,i)=><rect key={i} x={rand(i)*1000} y={185+rand(i+13)*111} width={rand(i+16)*75} height={i%3?.9:2} opacity=".65"/>)}</g>
    <g fill={sun}>{Array.from({length:36},(_,i)=><rect key={i} x={614-80*rand(i+8)} y={188+i*2.9} height="2" width={10+rand(i+4)*80} opacity=".45"/>)}</g>
    <path fill={pine} d="M0 145L142 166 275 190 473 210 352 213 403 217 0 222ZM1000 125L847 174 694 196 809 201 762 205 1000 213Z"/>
    {forest(0,390,82,x=>145+x*.167,58,pine)}
    {forest(700,1000,75,x=>201-(x-700)*.18,47,pine)}
    <g stroke={ink} fill="none" strokeWidth="2" strokeLinecap="round"><path d="M412 49q9 0 13 7 6 -10 16 -11M451 68q6 0 11 5 1 -6 9 -7M481 38q4 -1 9 4 3 -6 8 -6"/></g>
    <path d="M1000 171Q899 206 824 217L728 235 837 238 804 245 1000 258Z" fill={ink}/>
    {forest(864,1020,32,x=>222-(x-864)*.28,140,ink)}
    <g transform="translate(789 189)">
      <path fill={paper} d="M0 12L27 -9 57 10V36H0Z"/>
      <path fill={sun} d="M28 -10H77L102 11H50Z"/>
      <path fill={ink} d="M-6 12L26 -15H77L84 -9H32L60 14H-5ZM54 12H97V36H54ZM67 -26H75V-13H67Z"/>
      <path fill={paper} d="M5 13L26 -6 47 13Z"/>
      <path fill={pine} d="M19 36V18H30V36ZM36 18H47V28H36Z"/>
      <path fill={sky} d="M63 18H72V27H63ZM78 18H87V27H78Z"/>
    </g>
    <path fill={ink} d="M0 133L98 170 211 212 344 239 251 245 428 264 200 269 104 300H0ZM1000 267L835 281 670 300H1000Z"/>
    {forest(-25,250,32,x=>184+x*.26,132,ink)}
    {forest(-10,95,6,x=>180+x*.2,221,ink)}
    <rect width="100%" height="100%" filter={'url(#'+id+'paper)'} opacity=".45" style={{mixBlendMode:'soft-light'}}/>
  </svg>
}

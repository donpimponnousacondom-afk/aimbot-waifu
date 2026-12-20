// The reaction buttons share a 28-unit drawing grid and a two-unit ink line.
const ink='#212237', cream='#fff8e6', yellow='#ffcf58', peach='#ffdd98'
const pink='#ff9ab9', coral='#ff6c65', mint='#7fe3c7', sky='#85d8ff', violet='#c8adff'

const path=(d,fill='none',weight=2,stroke=ink)=>`<path stroke="${stroke}" d="${d}" fill="${fill}" stroke-width="${weight}"/>`
const dot=(cx,cy,r,fill,weight=0)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke-width="${weight}"/>`
const face=fill=>dot(14,14,10.8,fill,2)
const grin=path('M10 16Q14 19 18 16Q17 22 14 22T10 16Z',ink,1.3)
const twinkle=(x,y,r=1)=>`<g transform="translate(${x} ${y}) scale(${r})">${path('M0-5Q.5-.8 4 0Q.5.8 0 5Q-.5.8-4 0Q-.5-.8 0-5Z',yellow,1.7)}</g>`
const blush=path('M6.5 16h2M19.5 16h2','none',2.9,'#ff736e')
const hand=path('M6 17V9.5a1.7 1.7 0 0 1 3.4 0V13 6.5a1.7 1.7 0 0 1 3.4 0V12 5a1.7 1.7 0 0 1 3.4 0v7-5.3a1.7 1.7 0 1 1 3.4 0v8l1.5-2a2 2 0 0 1 3.4 2L21 21c-4 7-15 5-15-4Z',peach,1.85)
 +path('M19.6 14.7q-4 0-4.8 4', 'none',1.65)

const drawings={
  mask:path('M4 13Q2 8 3 2Q8 3 11 7Q14 6 17 7Q20 3 25 2Q26 8 24 13Q25 19 14 26Q3 19 4 13Z',cream)
    +path('M4 12L4 4L10 8L7 9ZM24 12L24 4L18 8L21 9ZM14 8L16 11L14 14L12 11Z',coral,.7,coral)
    +path('M7 13Q8 16 11 16M21 13Q20 16 17 16M13 21H15')+path('M6 17L9 19M22 17L19 19','none',1.6,coral),
  lucky:dot(6,12,3,cream,2)+dot(12,7,3.3,cream,2)+dot(19,8,3,cream,2)+dot(23,14,2.7,cream,2)
    +path('M5 21C5 17 10 12 14 12S23 18 22 22S17 24 14 23S5 26 5 21Z',coral)+twinkle(14,18,.84),
  fluff:path('M5 26Q8 16 15 13')+path('M12 15Q9 11 13 8L16 7L16 5L21 5L24 2Q25 12 20 15Q16 18 12 15Z','#daec92')
    +path('M13 14Q16 11 20 9','none',1.6,'#769349')+twinkle(6,7,.87)+twinkle(21,21,.78),
  brag:face(sky)+path('M6 12L11 13M17 13L22 12M11 16Q12 18 14 16Q16 18 17 16')
    +blush+twinkle(23,5,.88),
  slap:path('M8 3l6 5 7-5-1 6 6 1-4 6 3 6-7-1-4 5-3-7-8-4 7-4Z',coral)
    +`<g transform="rotate(25 13 14) translate(.1 5) scale(.8)">${hand}</g>`
    +path('M2 5l4 4M2 11l2 1'),
  cheer:path('M14 2l4 7.5 8 1.2-6 6 1.7 8-7.7-4-7.7 4 1.7-8-6-6 8-1.2Z',yellow)
    +path('M11 12v2m6-2v2m-5 2q2 2 4 0','none',1.8),
  palm:face(peach)+path('M7 14l4 1m5 0 4-1M11 20q3-3 6 0')
    +path('M9 3Q13 1 14 5L18 11Q19 13 17 13L16 12Q17 15 14 14L11 10L13 14Q13 16 11 15L7 10Q5 5 9 3Z',cream,1.7),
  hit:dot(13,15,10.6,coral,2)+dot(13,15,7,cream)+dot(13,15,3.8,coral)
    +path('M13 15L23 5')+path('M18 10V6L23 1.8V5H26L22 10Z',mint,1.8),
  wave:`<g transform="rotate(-25 14 14)">${hand}</g>`+path('M18 2.4q5 1 7 6M2 17q.8 5 6 7'),
  shy:face(peach)+blush+path('M7 11q2-3 4 0m6 0q2-3 4 0M11 17q3 4 6 0')
    +path('M6 3L4 5M21 3l2 2','none',1.5),
  laugh:face(yellow)+path('M8 9l3 2-3 2m12-4-3 2 3 2')+grin
    +path('M6 14Q0 16 2 19T6 14ZM22 14Q28 16 26 19T22 14Z',sky,1.6),
  miss:path('M9 3l5 6 6-5q1-1 2 0l2 3q1 1 0 2l-5 5 5 6-4 4-6-5-6 5-4-4 5-6-5-6Z',coral)
    +path('M8 8l2 2','none',2,'white'),
  angry:[0,90,180,270].map(a=>`<g transform="rotate(${a} 14 14)">${path('M2 12Q12 14 12 2L8 4Q9 9 4 8Z',coral,1.8)}</g>`).join(''),
  win:path('M6 6H2q0 8 8 8m12-8h4q0 8-8 8M14 15v7')
    +path('M6 3H22Q22 17 14 17T6 3ZM8 25v-3h12v3Z',yellow)
    +path('M11 9l2 2 4-4','none',1.9),
  lose:face(violet)+path('M7 10l4 4m0-4-4 4m10-4 4 4m0-4-4 4M10 19q2-3 4-.5t4-.5'),
  think:path('M8 20a5 5 0 0 1-3-9A5 5 0 0 1 11 5q6-6 10 2a5 5 0 0 1 2 9q-1 5-8 4Z',violet)
    +path('M11.5 9a3 2.5 0 1 1 4 2.6Q14 12 14 13.5')+dot(14,16.5,1.2,ink)+dot(7,24,1.8,cream,1.7),
  panic:face(sky)+path('M9 9v4m9-4v4')+path('M10 20q4-11 8 0Z',ink,1.7)
    +path('M22 1.6Q29 11 22 11Q15 11 22 1.6Z',cream,1.7),
  rally:path('M7 15l2 10h5l-2-10Z',yellow)+path('M8 9L19 3V22L8 16Z',pink)
    +path('M8 9H5q-5 3.5 0 7h3Z',cream)+path('M23 8l2-2m-2 6h3m-3 4 2 2'),
  wince:face(peach)+path('M6.5 9l4.5 3-4.5 2m15-5L17 12l4.5 2M10 19q1-4 4-1 3-3 4 1')
    +path('M3 9L1.7 6.5 5 6 4.5 2 9 4.5','none',1.8),
  inspect:path('M15 19l7 7 4-4-7-7Z',peach)+dot(11.5,11.5,9,sky,2)
    +path('M7 12q0-5 5-5','none',2.8,'white'),
  salute:face(mint)+path('M9 11v3m8-3v3m-6 4q3 3 6 0')
    +path('M2 12l2-6 10-1q3 0 1 3L9 9l-3 6Z',cream,1.8)+twinkle(22.5,6.1,.86),
  smug:face(violet)+path('M6.8 10l4.2 1m6 .5 4-2M8 13h3m6 .5h3M11 18q3 2 7-1l1-1'),
  pout:face(pink)+blush+path('M7 10l4 2m10-2-4 2M11 18q1-3 3-1 2-2 3 1'),
  rage:path('M4 13Q2 7 8 5q-1 5 2 4 4-1 3-7 7 3 6 9 4-1 4-5 7 17-8 20Q1 25 4 13Z',coral)
    +path('M7 18Q8 15 9 14q2 2 4 0l3-4 1 6 4-2q3 11-7 11-8 0-7-7Z',yellow,0)
    +path('M9 15l3 2m7-2-3 2m-5 4q3-3 6 0'),
  proud:path('M8 13L4 25l6-2 3 3 2-10 3 10 2-4 5 1-6-12Z',mint)
    +dot(14,11,9,yellow,2)+path('M14 16C3 9 11 4 14 9 18 4 25 9 14 16Z',coral,1.6)
}

export function glyph(key) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawings[key]??drawings.cheer}</svg>`
}

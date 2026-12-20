export const cast=[
 {name:'Yuzu',intro:'angry',tone:'#ff6427',paper:'#ffbd65',shade:'#ff692d',type:'Hothead',quip:'Miss again. I dare you.',gift:'Three misses in a row earn a slap. A clean streak might earn an actual compliment.',hit:['Hmph. Lucky.','Fine. Nice shot.','I taught you that!'],miss:['Right THERE.','One more. I dare you.','WAKE UP!']},
 {name:'Nami',intro:'fluff',tone:'#515fe5',paper:'#a8d7ff',shade:'#628aff',type:'Overthinker',quip:'Hold still. One speck…',gift:'She tests a new theory after every miss. If a target escapes, she might dust your lens.',hit:['It worked?!','My theory holds!','I can’t plot this!'],miss:['Recalculating…','I forgot the wind!','I need more paper.']},
 {name:'Momo',intro:'rally',tone:'#eb4488',paper:'#ffc4d8',shade:'#fa709c',type:'Cheerleader',quip:'I brought snacks!',gift:'She leads the chants, panics when the streak breaks and goes wild for a comeback.',hit:['Hop! Hop!','Crowd goes wild!','Victory lap!'],miss:['Shake it off!','Ears up!','Where’s my whistle?!']},
 {name:'Sora',intro:'salute',tone:'#008b7b',paper:'#96ecd6',shade:'#1cc8ad',type:'Perfectionist',quip:'The red pen is ready.',gift:'She grades every shot. Consecutive bullseyes make her break character.',hit:['Passable.','Full marks.','A standing ovation.'],miss:['Check your aim.','See me after class.','Pop quiz tomorrow.']},
 {name:'Rei',intro:'smug',tone:'#9551d0',paper:'#d2b8ff',shade:'#9967ee',type:'Trickster',quip:'I bet on the targets.',gift:'She roots for the targets. Keep landing hits to ruin her day.',hit:['Beginner’s luck.','That one had plans!','I want a rematch!'],miss:['You missed! Hehe.','My side wins!','Best day ever!']},
 {name:'Mika',intro:'mask',tone:'#d91b46',paper:'#ffbbab',shade:'#f94b5d',type:'Lucky Charm',quip:'The fox saw nothing.',gift:'Miss three times and Mika hides behind her mask. Hit the center and she’ll lend you a little luck.',hit:['The charm works.','That was all you.','Save some luck!'],miss:['That was the sky.','Try the red bit.','I saw nothing.']}
]
export const modes=[
 {name:'Easy',r:.76,life:3.3,span:.78,speed:0,amp:0,tip:'Large, still targets'},
 {name:'Normal',r:.56,life:2.1,span:.94,speed:1.75,amp:.52,tip:'Drifting targets'},
 {name:'Hard',r:.42,life:1.45,span:1,speed:2.75,amp:1.10,tip:'Small, fast targets'}
]
export const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b)), smooth=x=>(x=clamp(x),x*x*(3-2*x)),mix=(a,b,t)=>a+(b-a)*t

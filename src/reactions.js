import {cast} from './data.js'

// Each entry pairs a pose with a line. Keep the joke short enough to read
// during one shot. The caller owns scoring, the round clock and speech timing.
const scripts = [
  { // Yuzu only admits she's proud if you catch her off guard.
    start: [['salute','Eyes up, rookie!'],['smug','Try to impress me.'],['inspect','You warmed up?']],
    tease: [['angry','Paws off the ears!'],['inspect','Was that a poke?'],['rage','Want the paw?!'],['shy','Okay. One ear.']],
    hit: [['smug',cast[0].hit[0]],['salute','Again. Faster.'],['inspect','I saw that.'],['proud',cast[0].hit[1]]],
    fast: [['panic','Wait, already?!'],['proud','Quick little fox!']],
    bull: [['shy','I didn’t smile.'],['proud','That’s my rookie!'],['smug','I taught you well.']],
    double: [['panic','Twice?!'],['shy','You’re showing off!']],
    streak: [['rally','Don’t you stop!'],['proud',cast[0].hit[2]],['shy','I’m a little proud.']],
    comeback: [['smug','Knew you had it.'],['wince','I was THIS close.'],['proud','Welcome back.']],
    miss: [['palm',cast[0].miss[0]],['palm','The big red one!'],['palm','I can’t watch.']],
    broken: [['palm','We had a streak!'],['palm','Oh, come ON.']],
    time: [['palm','Still waiting…'],['palm','It got away!']],
    again: [['angry',cast[0].miss[1]],['angry','My paw is ready.'],['angry','Last warning!']],
    slap: [['slap',cast[0].miss[2]],['slap','Special delivery!'],['slap','Both cheeks!']],
    win: [['shy','Fine. I’m proud of you.'],['proud','My rookie did that!']],
    lose: [['pout','My paw hurts.'],['angry','Again! From the top!']]
  },
  { // Nami's train of thought is always one shot behind.
    start: [['salute','Reporting for duty!'],['think','Carry the one…'],['inspect','I have a theory.'],['wave','Ready. Probably.']],
    tease: [['brag','I did the math. Twice.'],['fluff','Boop. For science.'],['salute','Aye aye, Captain!'],['panic','You reset my count!'],['shy','Oh. Head pats.']],
    hit: [['think','One data point…'],['inspect','Checking my notes.'],['proud',cast[1].hit[1]],['panic',cast[1].hit[0]]],
    fast: [['panic','I was still thinking!'],['wince','I’m on step one!']],
    bull: [['shy','I forgot my formula!'],['shy','Don’t look at me!'],['proud','Aha! Dead center!']],
    double: [['panic','My graph is full!'],['shy','Brain offline.']],
    streak: [['brag','Behold. My genius!'],['panic','Out of graph paper!'],['think','Coincidence? Hmm…']],
    comeback: [['proud','Aha! That’s it!'],['shy','Sign error. Oops.'],['inspect','Theory confirmed!']],
    miss: [['think',cast[1].miss[0]],['inspect','Was that the wind?'],['wince','Oops. Rounding error.']],
    broken: [['wince','There goes my graph.'],['panic','The pattern broke!']],
    time: [['fluff','Dust on the lens?'],['think','Where did it go?'],['shy','I overthought it.']],
    again: [['panic',cast[1].miss[1]],['wince','Wrong equation!'],['think','Maybe if we…']],
    spiral: [['panic',cast[1].miss[2]],['palm','I divided by zero.'],['think','Back to square one.']],
    win: [['proud','I’m publishing this!'],['shy','Can we frame the graph?']],
    lose: [['think','We need a bigger sample.'],['wince','I blame the decimals.']]
  },
  { // Momo is a one-bunny cheering section.
    start: [['rally','Gimme an A!'],['cheer','Let’s hear it!'],['wave','Front row seats!']],
    tease: [['rally','You’re on drum duty!'],['cheer','Do the wave!'],['wince','My good ear!'],['proud','I packed carrots.']],
    hit: [['rally',cast[2].hit[0]],['cheer','That’s our team!'],['wave','High five!'],['salute','One for the fans!']],
    fast: [['panic','I missed the replay!'],['laugh','Bunny speed!']],
    bull: [['rally','Gold star for you!'],['cheer','Right in the donut!'],['proud','All together now!']],
    double: [['laugh','Double carrot!'],['cheer','TWO gold stars!']],
    streak: [['rally','LOUDER!'],['cheer',cast[2].hit[1]],['proud','That’s my MVP!']],
    comeback: [['cheer','WE’RE BACK!'],['rally','Comeback of the year!'],['laugh','I knew it! I knew it!']],
    miss: [['wince','Oof! Walk it off!'],['wave',cast[2].miss[0]],['rally','Breathe. Hop. Fire!']],
    broken: [['panic','I dropped my pom-poms!'],['wince','Cancel the parade!']],
    time: [['panic','Where’s the buzzer?!'],['rally','Next play!'],['wince','Oh, so close!']],
    again: [['panic',cast[2].miss[2]],['wince','I jinxed it!'],['rally',cast[2].miss[1]]],
    spiral: [['panic','Coach needs a hug!'],['rally','Team huddle!'],['salute','I’m subbing in!']],
    win: [['cheer','We’re going to the finals!'],['rally',cast[2].hit[2]]],
    lose: [['rally','Halftime! Grab a snack.'],['wave','Still your biggest fan!']]
  },
  { // Sora cares more about the center ring than the score.
    start: [['inspect','Pop quiz!'],['salute','Class begins.'],['think','Let’s see your form.']],
    tease: [['inspect','No poking in class.'],['wince','Mind the lenses!'],['smug','Extra homework.'],['salute','Quiz time!']],
    hit: [['inspect',cast[3].hit[0]],['think','Room to improve.'],['smug','Partial credit.'],['inspect','Aim one ring in.']],
    fast: [['inspect','Quick. Now precise.'],['think','Fast. B plus.']],
    bull: [['salute',cast[3].hit[1]],['proud','Textbook.'],['inspect','No corrections.']],
    double: [['shy','I… have no notes.'],['cheer','Two perfect scores!']],
    streak: [['inspect','And the center?'],['smug','B plus. So far.'],['think','Consistent, at least.']],
    comeback: [['salute','Correction accepted.'],['smug','Better.'],['inspect','Make that repeatable.']],
    miss: [['inspect','Show your work.'],['wince','Minus one.'],['think','Check the reticle.']],
    broken: [['palm','So much for honors.'],['inspect','One smudge. Shame.']],
    time: [['inspect','Time’s up.'],['pout','Blank answer?'],['salute','Next question.']],
    again: [['pout','Again? Really?'],['palm','My poor gradebook.'],['inspect',cast[3].miss[1]]],
    spiral: [['rage','Detention!'],['palm','I need new glasses.'],['think','Remedial aiming…']],
    win: [['proud','Top of the class.'],['shy','You can keep the red pen.']],
    lose: [['inspect','My office. Five minutes.'],['think',cast[3].miss[2]]]
  },
  { // Rei is secretly keeping score for the other team.
    start: [['smug','Run, little targets!'],['laugh','Try to miss.'],['wave','Good luck, circles!']],
    tease: [['smug','That costs extra.'],['laugh','You missed my horn!'],['rage','Hey! I poke back!'],['think','Trade sides?']],
    hit: [['pout',cast[4].hit[0]],['wince',cast[4].hit[1]],['inspect','Suspicious.'],['smug','Won’t happen twice.']],
    fast: [['panic','It just got here!'],['wince','No goodbye?!']],
    bull: [['pout','Ouch. My feelings.'],['rage','That was my favorite!'],['panic','Who trained you?!']],
    double: [['rage','I demand a recount!'],['palm','There goes my rent.']],
    streak: [['pout','Stop being good.'],['panic','I’m losing my bet!'],['rage','I call hacks!']],
    comeback: [['panic','Wait. Switch back!'],['pout','We had a deal!'],['wince','There goes my lead.']],
    miss: [['laugh',cast[4].miss[0]],['smug','Point for me!'],['wave','Fly free, little guy!']],
    broken: [['cheer','FINALLY!'],['laugh','I broke your streak!']],
    time: [['salute','A clean getaway!'],['cheer','It made it!'],['laugh','Too slow~']],
    again: [['proud','I’m so good at this.'],['cheer',cast[4].miss[1]],['smug','Keep it up!']],
    spiral: [['rally','Go, team circles!'],['laugh',cast[4].miss[2]],['proud','I’ll take my trophy.']],
    win: [['pout',cast[4].hit[2]],['rage','Who let you practice?!']],
    lose: [['laugh','The targets send their love.'],['smug','Pleasure doing business.']]
  },
  { // Mika claims the little fox on her head is responsible for all the luck.
    start: [['lucky','One wish. Aim well.'],['salute','Bell check.'],['inspect','I consulted the fox.']],
    tease: [['lucky','One free wish.'],['mask','No Mika here.'],['smug','That costs a dumpling.'],['shy','My ears are sewn on.']],
    hit: [['proud',cast[5].hit[0]],['inspect','As foretold.'],['smug','You may thank the fox.'],['wave','Another, please.']],
    fast: [['panic','I hadn’t wished yet!'],['wince','My stitches!']],
    bull: [['lucky','Wish granted.'],['shy','My bell skipped a beat.'],['proud',cast[5].hit[1]]],
    double: [['shy','My cheeks are warm.'],['cheer','Two for two!']],
    streak: [['lucky',cast[5].hit[2]],['laugh','The fox is dancing.'],['rally','Make it a festival!']],
    comeback: [['lucky','Found your luck.'],['smug','I fixed the charm.'],['shy','You came back for me.']],
    miss: [['inspect',cast[5].miss[0]],['think','A warning shot.'],['pout','How very peaceful.']],
    broken: [['mask','Nobody tell the fox.'],['wince','We were on a roll.']],
    time: [['think','It had to go.'],['pout','I aged a year.'],['inspect','Waiting for a sign?']],
    again: [['pout',cast[5].miss[1]],['palm','I’ll light more incense.'],['think','Is this thing stuffed?']],
    spiral: [['mask',cast[5].miss[2]],['mask','You have no witnesses.'],['mask','Please leave a message.']],
    win: [['lucky','Keep the charm.'],['shy','That was worth a wish.']],
    lose: [['palm','I’ll sew us more luck.'],['pout','The fox needs a nap.']]
  }
]

// An instance belongs to one partner. Rotate lines independently per event,
// so even alternating mistakes and recoveries advance their own mini-stories.
export function makeCoach(id){
  const script=scripts[id]
  const next=Object.create(null)
  let bullChain=0,lastStreak=0,previous='',lastPose=''
  return ({event,bull=false,comeback=false,failed=0,streak=0,age,stats={},mode=1})=>{
    let key=event
    if(event==='start')bullChain=lastStreak=0
    if(event==='hit'){
      bullChain=bull?bullChain+1:0
      lastStreak=streak
      if(bullChain>1 && bullChain%2===0)key='double'
      else if(comeback && (id!==3 || !bull))key='comeback'
      else if(bull)key='bull'
      else if(streak>=3 && streak%2===1)key='streak'
      else if(age>0 && age<[.38,.33,.28][mode])key='fast'
    }else if(event==='miss'||event==='timeout'||event==='slap'){
      bullChain=0
      if(id===0 && (event==='slap'||failed>=3))key='slap'
      else if(failed>=3)key='spiral'
      else if(failed===2)key='again'
      else if(lastStreak>=3)key='broken'
      else key=event==='timeout'?'time':'miss'
      lastStreak=0
    }
    const pool=script[key]||script.hit
    let i=next[key]??0
    if(pool.length>1 && pool[i][1]===previous)i=(i+1)%pool.length
    // Suppress repeated poses when the same cue has alternatives.
    if(pool.length>1 && pool[i][0]===lastPose && pool[(i+1)%pool.length][1]!==previous)i=(i+1)%pool.length
    const [pose,line]=pool[i]
    next[key]=(i+1)%pool.length
    // The full countdown separates the greeting from the first shot.
    lastPose=event==='start'?'':pose
    const sound=pose==='palm'?'facepalm':pose==='slap'?'angry':pose
    let text=line
    if(key==='streak'&&id===2&&stats.combo===streak&&i===0)text=streak+' in a row!'
    if(key==='lose'&&id===0&&i===0&&!stats.slaps)text='You got off easy.'
    previous=text
    const intensity=key==='hit'?.58:key==='fast'?.74:key==='miss'?.82:1
    return {pose,text,sound,intensity}
  }
}

// Let the viewer cycle the matching dialogue without simulating a round.
export function linesForPose(id,pose){
  const entries = Object.values(scripts[id]).flat()
  return [...new Set(entries.filter(([key])=>key===pose).map(([,line])=>line))]
}

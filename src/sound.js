// AIMPOP • One shared noise table, live pitch envelopes and a tiny eight-bar band.
// No network or microphone. Start on a user gesture, including on iOS.
export function makeSound() {
  let ac, master, fx, band, noise, muted=false, musicOn=false, timer, next, step
  let lastHover=-1, nextVoice=0
  const rand=(a,b)=>a+Math.random()*(b-a)
  const hz=n=>440*2**((n-69)/12)
  const gain=(dest,v=1)=>{
    const g=ac.createGain()
    g.gain.value=v
    g.connect(dest)
    return g
  }
  function unlock() {
    if (!ac) {
      const Context=globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) return
      try { ac=new Context({latencyHint:'interactive'}) } catch { return }
      const comp=ac.createDynamicsCompressor()
      comp.threshold.value=-10
      comp.knee.value=6
      comp.ratio.value=7
      comp.attack.value=.002
      comp.release.value=.09
      comp.connect(ac.destination)
      master=gain(comp,muted?0:.78)
      fx=gain(master)
      band=gain(master,0)
      noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate)
      const table=noise.getChannelData(0)
      for(let i=0;i<table.length;i++) table[i]=rand(-1,1)
      document.addEventListener('visibilitychange',sync)
      sync()
    }
    if(ac.state!=='running') ac.resume().catch(()=>{})
  }

  function sync() {
    if(!ac) return
    const silent=muted || document.hidden
    master.gain.setTargetAtTime(silent?0:.78,ac.currentTime,.009)
    band.gain.setTargetAtTime(musicOn? .16 : 0,ac.currentTime,.045)
    if(!musicOn || silent) {
      clearInterval(timer)
      timer=undefined
    } else if(!timer) {
      next=ac.currentTime+.025
      step=0
      sequence()
      timer=setInterval(sequence,60)
    }
  }

  function pan(x,dest=fx) {
    if(!ac.createStereoPanner) return dest
    const p=ac.createStereoPanner()
    p.pan.value=x
    p.connect(dest)
    return p
  }

  // Envelope at audio rate. The exponential tail leaves room for rapid follow-up shots.
  function env(t,d,v,dest,attack) {
    const e=gain(dest,0)
    e.gain.setValueAtTime(0,t)
    e.gain.linearRampToValueAtTime(v,t+attack)
    e.gain.exponentialRampToValueAtTime(.0001,t+d)
    return e
  }
  function tone(t,f,d,v,end=f,type='sine',dest=fx,attack=.003) {
    const o=ac.createOscillator()
    o.type=type
    o.frequency.setValueAtTime(f,t)
    o.frequency.exponentialRampToValueAtTime(end,t+d*.7)
    o.connect(env(t,d,v,dest,attack))
    o.start(t)
    o.stop(t+d)
  }
  function hiss(t,f,d,v,q=.75,dest=fx,attack=.001) {
    const n=ac.createBufferSource(),bp=ac.createBiquadFilter()
    n.buffer=noise
    bp.type='bandpass'
    bp.frequency.value=f
    bp.Q.value=q
    n.connect(bp).connect(env(t,d,v,dest,attack))
    n.start(t,rand(0,.5))
    n.stop(t+d)
  }
  function ping(t,key,v=.1,d=.33,dest=fx){
    const f=hz(key)
    tone(t,f,d,v,f,'sine',dest)
    tone(t,f*2.013,d*.42,v*.23,f*2,'sine',dest)
    tone(t+.025,f*1.003,d*.9,v*.19,f,'sine',dest)
  }

  // Keep the entire voice and selection note together for each coach.
  // Each syllable gives three pitches in semitones, vowel, duration, pause and stress.
  const voices=[
    {key:81,pitch:51,length:.13,bend:.30,attack:.012,q:2.6,scale:1.02,breath:3240,
      wave:[[10,16,12,0,.104],[17,18,8,1,.115]]}, // Yuzu
    {key:83,pitch:53,length:.185,bend:.54,attack:.025,q:2.4,scale:1.08,breath:4500,
      wave:[[7,9,10,3,.12,.064],[10,14,17,2,.185]]}, // Nami
    {key:86,pitch:55,length:.145,bend:.35,attack:.014,q:2.8,scale:1.13,breath:3630,
      wave:[[12,17,16,1,.09],[15,19,18,0,.11],[19,22,18,1,.11]]}, // Momo
    {key:79,pitch:49,length:.16,bend:.28,attack:.011,q:3.2,scale:.98,breath:2650,
      wave:[[10,13,10,1,.108,.038],[13,13,6,0,.128]]}, // Sora
    {key:78,pitch:48,length:.17,bend:.45,attack:.022,q:2.5,scale:.92,breath:2080,
      wave:[[9,14,12,2,.183],[10,15,8,1,.14]]}, // Rei
    {key:88,pitch:52,length:.114,bend:.66,attack:.014,q:3.1,scale:1.04,breath:2950,
      wave:[[11,11,10,3,.116,.085],[12,12,8,1,.101]]} // Mika
  ]
  const calls={
    happy:[[12,16,14,0],[16,21,19,1]],
    laugh:[[15,19,11,0],[16,20,13,0],[15,17,10,1]],
    angry:[[12,17,7,0],[14,11,4,0]],
    sad:[[11,10,3,2,.29]],
    encourage:[[6,13,12,1],[12,17,19,0]],
    shy:[[12,15,8,2],[9,12,7,1]],
    think:[[6,9,7,3,.18,.074,.92],[8,11,16,3,.13]],
    panic:[[18,23,19,1,.078,.032],[16,22,21,0,.094],[19,17,8,2,.139]],
    rally:[[7,12,11,0,.086,.041],[12,17,15,0,.087,.016],[16,21,23,1,.14]],
    wince:[[18,23,11,1,.074,.036],[11,7,5,3,.128,.01,.77]],
    inspect:[[8,10,14,3,.152,.04],[13,10,9,1,.092,.01,.78]],
    salute:[[8,11,11,0,.092,.035],[15,18,16,1,.127]],
    smug:[[15,18,16,1,.092,.041],[12,15,13,1,.094,.018,.8],[11,9,15,2,.158]],
    pout:[[12,17,14,2,.074,.019],[12,9,4,3,.241]],
    rage:[[8,12,8,3,.179,.023],[16,20,9,0,.116]],
    proud:[[7,15,13,2,.115,.038],[13,19,16,0,.193]]
  }
  // The animation cues the open vowels separately from the chin lift.
  const namiCalls={
    fluff:[[6,9,16,3,.19,.01,.9]],
    brag:[[11,16,14,2,.11,.025],[15,19,17,1,.128]],
    taDa:[[12,16,14,0,.093,.027,.84],[17,20,16,0,.215]]
  }
  const formants=[[875,1540,3220],[470,2550,3390],[570,1060,2950],[350,1020,2460]]
  function chirp(t,i,name) {
    if(t<nextVoice) return
    const voice=voices[i]
    const syllables=name==='wave'?voice.wave:calls[name]??(i===1?namiCalls[name]:null)
    if(!syllables) return
    nextVoice=t+.52
    const pitch=voice.pitch + rand(-.45,.45)
    const length=name==='laugh'?.092:voice.length
    const speaker=gain(pan(.25),i===1?.79:1)
    // Small accents belong to the gesture, so they share the voice cooldown.
    if(name==='inspect'){
      hiss(t,5100,.035,.086,1.3,speaker)
      ping(t+.028,87,.039,.159,speaker)
    }else if(name==='rally'){
      ping(t+.26,93,.036,.16,speaker)
      ping(t+.315,100,.027,.136,speaker)
    }else if(name==='pout')hiss(t+.18,1180,.168,.126,.52,speaker,.026)
    else if(name==='rage')tone(t,142,.17,.057,95,'triangle',speaker,.015)
    for(const [a,b,c,vowel,d=length,gap=.01,stress=1] of syllables) {
      const o=ac.createOscillator()
      o.type=i===1||i===5||vowel===3?'triangle':'sawtooth'
      o.frequency.setValueAtTime(hz(a+pitch),t)
      o.frequency.exponentialRampToValueAtTime(hz(b+pitch),t+d*voice.bend)
      o.frequency.exponentialRampToValueAtTime(hz(c+pitch),t+d)
      if(name==='rage'||name==='panic'){
        for(let j=1;j<=6;j++)o.detune.linearRampToValueAtTime((j%2?1:-1)*37,t+j*d/6)
      }
      const e=gain(speaker,0)
      e.gain.setValueAtTime(0,t)
      e.gain.linearRampToValueAtTime(.182*stress,t+voice.attack)
      e.gain.linearRampToValueAtTime(.125*stress,t+d*.63)
      e.gain.linearRampToValueAtTime(0,t+d)
      for(const f of formants[vowel]) {
        const bp=ac.createBiquadFilter()
        bp.type='bandpass'
        bp.Q.value=voice.q
        bp.frequency.value=f*voice.scale
        o.connect(bp).connect(e)
      }
      o.connect(gain(e,o.type==='triangle'?.29:.15))
      hiss(t,voice.breath,.08,.075*stress,.9,speaker,.012)
      o.start(t)
      o.stop(t+d)
      t+=d+gap
    }
  }

  function play(name,index=0,value=0) {
    if(!ac || muted || document.hidden) return
    const t=ac.currentTime
    const i=Number.isInteger(index) && index>=0 && index<voices.length ? index : 0
    switch(name) {
      case 'hover':
        if(t-lastHover<.06) return
        lastHover=t
        tone(t,935,.085,.074,1430)
        break
      case 'select':
        ping(t,76,.08,.12)
        ping(t+.05,voices[i].key,.075,.18)
        break
      case 'mask':
      case 'peek': {
        if(i!==5)return
        // Cloth sweeps in from the right. The bell answers on the way back.
        const reveal=name==='peek'
        const from=pan(reveal?0:.28),to=pan(reveal?.28:0)
        hiss(t,1390,.235,.112,.8,from,.068)
        hiss(t+.054,3650,.205,.068,1.3,to,.071)
        ping(t+.138,reveal?88:93,.056,.34,to)
        ping(t+.218,reveal?97:88,.044,.46,to)
        break
      }
      case 'lucky': {
        if(i!==5)return
        // Each bend of the paw plucks a short, slightly sharp string.
        const hand=pan(.14)
        for(const [delay,note] of [[.37,76],[.81,81]]){
          const at=t+delay,f=hz(note)
          hiss(at,2930,.043,.089,1.1,hand)
          tone(at,f*1.022,.32,.101,f,'triangle',hand)
          tone(at,f*2.01,.14,.037,f*2,'sine',hand)
        }
        break
      }
      case 'swish': {
        if(i!==1)return
        // A soft low puff and a finer rustle follow the tip across the lens.
        const side=value<0?-1:1, p=rand(.91,1.09)
        hiss(t,1150*p,.21,.159,.59,pan(-.21*side),.053)
        hiss(t+.019,3640*p,.175,.073,.86,pan(.28*side),.065)
        break
      }
      case 'start':
        ;[57,64,69,76].forEach((n,j)=>ping(t+j*.052,n,.12))
        break
      case 'tick':
        tone(t,880,.19,.143,860)
        hiss(t,4000,.055,.12)
        break
      case 'go':
        tone(t,250,.21,.23,52)
        ;[81,88,93].forEach((n,j)=>ping(t+j*.035,n,.12,.43))
        break
      case 'focusIn':
      case 'focusOut': {
        const up=name==='focusIn'
        hiss(t,1200,.115,.16,.66)
        const latch=t+(up?.126:.083)
        hiss(latch,3700,.043,.15,1.3)
        tone(latch,up?940:660,.046,.054,up?590:280,'triangle')
        break
      }
      case 'fire': {
        const p=rand(.94,1.06)
        hiss(t,2900*p,.075,.49,.5)
        hiss(t+.003,590*p,.19,.54,.48)
        tone(t,202*p,.19,.32,48,'triangle')
        tone(t+.003,126*p,.275,.225,43)
        // Mechanical return, then a soft wall reflection on the other side.
        hiss(t+.046,4900*p,.045,.155,1.7,pan(.28))
        tone(t+.05,1720*p,.042,.044,1150)
        hiss(t+.079,1040,.37,.195,.65,pan(-.4),.007)
        break
      }
      case 'hit': {
        const n=[76,78,81,83,85,88][Math.min(5,Math.floor(Math.max(0,value-1)/2))]
        hiss(t+.012,5700,.066,.31,1.6)
        ping(t+.017,n,.18,.245)
        ping(t+.042,n+7,.09,.13)
        break
      }
      case 'miss':
        hiss(t+.043,1300,.12,.17,2,pan(-.36))
        tone(t+.044,388,.135,.09,149,'triangle')
        break
      case 'timeout':
        tone(t,330,.18,.105,200,'triangle')
        tone(t+.081,247,.16,.09,138,'triangle')
        break
      case 'streak':
        ;[81,85,88,93].forEach((n,j)=>ping(t+j*.048,n,.083,.32,pan(j*.22-.34)))
        break
      case 'facepalm':
        hiss(t,930,.168,.50,.42,pan(.27))
        tone(t,264,.162,.22,95,'triangle')
        hiss(t+.025,3450,.07,.155)
        break
      case 'slap':
      case 'backhand': {
        const back=name==='backhand',p=back? .83 : 1
        const side=pan(back?-.4:.4)
        hiss(t,2600*p,.105,.71,.45)
        hiss(t+.007,1200*p,.16,.55,.73,side)
        hiss(t+.018,5850*p,.083,.43,1.55)
        hiss(t+.02,650*p,.145,.54,.79)
        hiss(t+.041,3850,.156,.255,.9,side,.014)
        tone(t,390*p,.125,.36,108,'triangle')
        tone(t+.012,158*p,.21,.225,65)
        hiss(t+.067,2200,.415,.171,.66,side,.009)
        if(back) ping(t+.051,97,.045,.65,side)
        break
      }
      case 'end':
      case 'record': {
        const melody=name==='record'?[69,73,76,81,88,85,88,93]:[69,76,73,81]
        melody.forEach((n,j)=>ping(t+j*.09,n,.132,j===melody.length-1? .82 : .35))
        break
      }
      case 'win': chirp(t,i,'proud'); break
      case 'lose': chirp(t,i,'sad'); break
      case 'cheer': chirp(t,i,'encourage'); break
      default: chirp(t,i,name)
    }
  }

  // Syncopated 116 BPM electric keys. Leave little rests for character reactions.
  const chords=[
    [38,54,57,61,64],[37,52,56,59,64],[35,50,54,57,61],[40,50,56,61,66],
    [33,52,56,61,66],[42,52,57,61,64],[35,50,54,57,61],[40,50,56,59,66]
  ]
  const lead=[
    [81,80,76,73],[76,80,83,80],[78,76,73,69],[71,73,0,80],
    [0,76,81,83],[85,0,81,76],[78,73,76,71],[76,0,0,0]
  ]
  function sequence() {
    if(next<ac.currentTime) next=ac.currentTime+.015
    const eighth=30/116
    while(next<ac.currentTime+.2) {
      const t=next,bar=step>>3,k=step%8, chord=chords[bar]
      if(k===0 || k===4 || (k===7 && bar%2 && bar!==7))
        tone(t,134,.32,.49,42,'sine',band)
      if(k===2 || k===6) {
        hiss(t,1460,.21,.34,.82,band)
        hiss(t+.012,4600,.13,.13,1,band)
      }
      hiss(t,7600,k%2? .127 : .062,k%2? .115 : .064,1.6,band)
      if(k===0 || k===3 || k===5 || k===7) {
        const f=hz(chord[0]+(k===7?12:0))
        tone(t,f,.42,.26,f,'triangle',band,.012)
      }
      if(k===0 || k===3 || (k===6 && bar!==7)) {
        const keys=pan(k===3? .28 : -.24,band)
        for(const n of chord.slice(1)) ping(t+.012,n,.101,.94,keys)
      }
      const note=[1,4,5,7].indexOf(k)
      if(note>=0 && lead[bar][note]) {
        const n=lead[bar][note]
        ping(t,n,.12,.55,pan(.16,band))
        ping(t+1.5*eighth,n,.036,.5,pan(-.45,band))
      }
      step=(step+1)%64
      next+=eighth
    }
  }
  return {
    unlock, play,
    mute(v){ muted=!!v; sync() },
    music(v){ musicOn=!!v; sync() }
  }
}

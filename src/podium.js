import './podium.css'
import {cast,modes} from './data.js'
import {icon} from './icons.js'
import {cleanName} from '../shared/protocol.js'

const botCount=42
const botLines=['They’re still warming up.', 'They all picked Yuzu.', 'They keep missing on purpose.', 'They insist it’s the mouse.', 'They blame the wind.']
const pencil='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6 3-3 3 3-3 3M15 6 4 17l-1 4 4-1L18 9ZM13 8l3 3"/></svg>'
const number=new Intl.NumberFormat('en-US')
function part(parent,tag,style,text){
 const node=document.createElement(tag)
 node.className=style
 node.textContent=text
 parent.append(node)
 return node
}
function medal(parent,rank){
 const m=part(parent,'span','medal',rank)
 m.dataset.rank=rank
}
function player(parent,row,id){
 const n=part(parent,'b','lb-name',row.name)
 n.dir='auto'
 if(id&&id===row.id)parent.classList.add('lb-self')
}
function add(parent,tag,id,content){
 const el=document.createElement(tag)
 el.id=id
 el.innerHTML=content
 parent.append(el)
 return el
}

export function makePodium({initialName='',onSave,onRefresh}){
 const menu=document.querySelector('#menu')
 const statusButton=add(menu.querySelector('header'),'button','rangeLive',
   '<i></i><span><b></b><small></small></span>')
 menu.querySelector('.brand').after(statusButton)
 const profile=add(menu.querySelector('header'),'button','rangeName',pencil+'<span></span>')
 menu.querySelector('nav').before(profile)
 profile.title='Edit public name'
 const strip=add(menu,'button','podium',`
   <span class="lb-title">${icon('trophy')}<span>Top 3<small></small></span></span>
   <span class="lb-medals"></span>
   <span class="lb-more">${icon('right')}</span>`)
 menu.querySelector('footer').before(strip)
 const dialog=add(document.body,'dialog','leaderboard',`
   <div class="lb-panel">
     <header><h2 id="boardTitle">Leaderboard</h2>
       <button class="lb-close" aria-label="Close leaderboard">${icon('close')}</button></header>
     <div class="lb-online"><span></span> <small></small></div>
     <form>
       <label for="rangeAlias">${pencil} Public name</label>
       <div><input id="rangeAlias" type="text" minlength="2" maxlength="16" spellcheck="false" aria-describedby="rangeNote" autocomplete="off" placeholder="Choose a name" required>
       <button type="submit">Save</button></div>
       <small id="rangeNote" role="status"></small>
     </form>
     <div class="lb-section"><strong></strong><button class="lb-refresh" aria-label="Refresh leaderboard">${icon('retry')}Refresh</button></div>
     <div class="lb-scroll"><table><thead><tr><th>#</th><th>Player</th><th>Accuracy</th><th>Streak</th><th>Score</th></tr></thead><tbody></tbody></table>
       <p class="lb-empty"></p></div>
   </div>`)
 dialog.setAttribute('aria-labelledby','boardTitle')
 for(const b of [strip,statusButton,profile]){
   b.setAttribute('aria-haspopup','dialog')
   b.setAttribute('aria-controls',dialog.id)
 }
 const $=q=>dialog.querySelector(q),input=$('input'),note=$('#rangeNote')
 const info='Your name will be public with your next score.'
 const list=strip.querySelector('.lb-medals')
 let currentName=initialName, dirty=false, lastList=''
 function setName(name){
   currentName=name
   profile.querySelector('span').textContent=name||'Set name'
   profile.setAttribute('aria-label',name?'Edit public name, '+name:'Set public name')
   if(!dirty&&document.activeElement!==input&&input.value!==name)input.value=name
 }
 function open(edit=false){
   dirty=false
   note.textContent=info
   input.value=currentName
   input.removeAttribute('aria-invalid')
   $('.lb-online small').textContent=botLines[Math.floor(Math.random()*botLines.length)]
   dialog.showModal()
   $('.lb-scroll').scrollTop=0
   if(edit){input.focus();input.select()}
   onRefresh()
 }
 function close(){if(dialog.open)dialog.close()}
 profile.onclick=()=>open(true)
 strip.onclick=statusButton.onclick=()=>open()
 dialog.addEventListener('keydown',e=>e.stopPropagation())
 dialog.addEventListener('click',e=>{if(e.target===dialog)close()})
 $('.lb-close').onclick=close
 $('.lb-refresh').onclick=()=>onRefresh()
 input.oninput=()=>{
   dirty=true
   input.removeAttribute('aria-invalid')
   note.textContent=info
 }
 $('form').onsubmit=e=>{
   e.preventDefault()
   const name=cleanName(input.value)
   if(!name||onSave(name)===false){
     input.setAttribute('aria-invalid','true')
     note.textContent='Use 2–16 characters with at least one letter or number. Spaces, hyphens and underscores are allowed.'
     input.focus()
     return
   }
   dirty=false
   input.value=name
   setName(name)
   note.textContent='Saved! Your next score will show '+name+'.'
 }
 function render({mode=1,rows=[],online=0,status='loading',playerId=null,name=currentName}){
   const modeName=modes[mode].name
   setName(name||'')
   const live=status==='online', connecting=status==='loading'
   const visible=live&&Number.isInteger(online)
   const hint=connecting?'Connecting…':live?'Count unavailable':'Offline'
   statusButton.dataset.status=live&&!visible?'offline':status
   statusButton.querySelector('b').textContent=visible?number.format(online+botCount)+' on range':hint
   statusButton.querySelector('small').textContent=visible?'incl. '+botCount+' bots':''
   $('.lb-online span').textContent=visible?number.format(online)+' player'+(online===1?'':'s')+' + '+botCount+' bots':hint
   $('.lb-online small').hidden=!visible
   statusButton.title=$('.lb-online span').textContent
   strip.querySelector('.lb-title small').textContent=modeName
   $('.lb-section strong').textContent=modeName+' scores'
   const key=JSON.stringify([mode,rows,playerId,status])
   if(key===lastList)return
   lastList=key
   list.replaceChildren()
   const caption=rows.slice(0,3).map((r,i)=>(i+1)+'. '+r.name+', '+number.format(r.score)).join('. ')
   strip.setAttribute('aria-label','Open '+modeName+' leaderboard. Top 3. '+caption)
   for(let index=0;index<3;index++){
     const row=rows[index]
     const seat=part(list,'span','lb-seat','')
     medal(seat,index+1)
     const details=part(seat,'span','lb-person','')
     if(row){
       player(details,row,playerId)
       part(details,'span','lb-points',number.format(row.score))
     }else{
       part(details,'span','lb-open',live?'Open spot':connecting?'…':'—')
     }
   }
   const tbody=$('tbody')
   tbody.replaceChildren()
   rows.forEach((row,i)=>{
     const tr=tbody.insertRow()
     medal(tr.insertCell(),row.rank||i+1)
     const td=tr.insertCell()
     player(td,row,playerId)
     const partner=cast[row.partner]
     if(partner)part(td,'small','lb-coach',partner.name).style.setProperty('--coat',partner.tone)
     tr.insertCell().textContent=row.acc+'%'
     tr.insertCell().textContent=number.format(row.combo)
     tr.insertCell().textContent=number.format(row.score)
   })
   $('table').hidden=!rows.length
   $('.lb-empty').hidden=!!rows.length
   $('.lb-empty').textContent=live?'No scores yet. Be the first to hit a target!':connecting?'Loading scores…':'Leaderboard offline. You can still train.'
 }
 render({name:initialName})
 return {render,close}
}

// Both ends hash this exact UTF-8 message. The previous ticket is signed by
// the server and binds the challenge, the player and the earlier event prefix.
export const packet=(ticket,ms,score,events)=>JSON.stringify(['aimpop-1',ticket,ms,score,events])
export function cleanName(value){
 if(typeof value!=='string')return ''
 const s=value.normalize('NFC').trim().replace(/ +/g,' ')
 return /^[\p{L}\p{N} _-]{2,16}$/u.test(s)&&/[\p{L}\p{N}]/u.test(s)?s:''
}

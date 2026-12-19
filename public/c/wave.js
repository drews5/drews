const $=id=>document.getElementById(id), video=document.querySelector('video')
const api='https://drews-click-camera.vercel.app/api/state'
let sender,key=localStorage.waveKey,stream,photo,busy=false,facing='environment',lock
let lastRead,state={},offset=0,scale=Number(localStorage.waveScale)||1
function size(d){
  scale=Math.max(.75,Math.min(2.5,scale+d))
  localStorage.waveScale=scale
  $('stage').style.setProperty('--size',scale)
}
size(0)
$('less').onclick=()=>size(-.25)
$('more').onclick=()=>size(.25)
function stop(){stream?.getTracks().forEach(t=>t.stop())}
$('exit').onclick=$('back').onclick=()=>{stop();location.reload()}
window.addEventListener('pagehide',()=>{stop()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function awake(){
  if(!document.hidden&&!$('app').hidden)try{lock=await navigator.wakeLock?.request('screen')}catch{}
}
document.addEventListener('visibilitychange',awake)
async function call(action,body={}){
  const t=Date.now()
  const r=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(action==='photo'?30000:6500)})
  if(r.status===401){delete localStorage.waveKey;key='';throw Error('Check your access code.')}
  if(!r.ok)throw Error('Connection lost. Try again.')
  const s=await r.json()
  if(action==="read")offset=s.now-Date.now()+Math.min(300,(Date.now()-t)/2)
  return s
}
function show(text,reading=false,count=false,time=''){
  if($('message').textContent!==text || $('stage').classList.contains('reading')!==reading){
    $('message').textContent=text
    $('stage').classList.toggle('reading',reading)
    $('message').classList.toggle('count',count)
    if(!sender&&(!reading||lastRead!==state.id))window.scrollTo(0,0)
    lastRead=reading?state.id:null
  }
  $('timer').textContent=time
}
function render(){
  const {phase,text,sent}=state,ms=Date.now()+offset-sent
  if(!sent&&phase!=='error')return show('Waiting for a photo')
  if(phase==='answer')return show(text,true)
  if(phase==='error')return show(text.replace(/wave again\./i,'Take another photo.'))
  if(ms>285000)return show('Processing stopped. Try again.')
  if(ms<650)return show('Photo taken')
  const time=(Math.max(0,ms)/1000).toFixed(1)+' s'
  if(phase==='stream')return show(text,true,false,'Writing… '+time)
  const label=phase==='retry'?(state.reason===503?'Gemini busy. Retrying':'Retrying Gemini')+' ('+state.attempt+'/3)':phase==='thinking'?'Thinking…':ms>8000?'Waiting for Gemini':'Sent to Gemini'
  show(label,false,false,time)
}
async function poll(){
  if(!document.hidden)try{
    state=await call('read')
    $('hint').textContent=''
    render()
  }catch{$('hint').textContent=key?'Reconnecting…':'Access changed. Go back to reconnect.'}
  setTimeout(poll,document.hidden?2000:700)
}
async function start(isSender){
  sender=isSender
  $('home').hidden=true
  if(!key){$('setup').hidden=false;$('code').focus();return}
  $('warning').textContent='Connecting…'
  $('setup').hidden=true
  $('app').hidden=false
  $('resize').hidden=sender
  $('flip').hidden=true
  show('Connecting…')
  awake()
  try{state=await call('read');localStorage.waveKey=key}
  catch(e){
    $('app').hidden=true;$('setup').hidden=false
    $('warning').textContent=key?'Could not connect. Try again.':e.message
    $('code').value=key;$('code').focus();return
  }
  if(!sender){
    render()
    setInterval(()=>{if(state.phase!=='answer'||!$('stage').classList.contains('reading'))render()},80)
    poll()
    return
  }
  $('hint').textContent=''
  $("app").classList.add("sending")
  await camera()
}
$('sender').onclick=()=>start(true)
$('receiver').onclick=()=>start(false)
$('setup').onsubmit=e=>{e.preventDefault();key=$('code').value.trim().toLowerCase();start(sender)}
async function camera(){
  stop()
  $('flip').hidden=$('capture').hidden=true
  show('Starting camera…')
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080}}})
    video.srcObject=stream;video.hidden=false
    await video.play()
    $('capture').hidden=false
    show('')
    $('flip').textContent='Flip camera'
  }catch{show('Allow camera access and try again.');$('flip').textContent='Retry'}
  $('flip').hidden=false
}
$('flip').onclick=()=>{if($('flip').textContent!=='Retry')facing=facing==='environment'?'user':'environment';camera()}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function take(){
  if(video.readyState<2||video.paused||!video.videoWidth)throw Error('Camera not ready. Try again.')
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight))
  canvas.width=video.videoWidth*scale;canvas.height=video.videoHeight*scale
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height)
  let data=canvas.toDataURL('image/jpeg',.92).split(',')[1]
  if(data.length>4000000)data=canvas.toDataURL('image/jpeg',.78).split(',')[1]
  canvas.width=0
  if(!data||data.length>4000000)throw Error('Photo too large. Try again.')
  return data
}
async function submit(reuse){
  if(busy)return
  busy=true
  $('capture').disabled=$('flip').disabled=$('retry').hidden=true
  $('label').textContent='Sending…'
  const id=crypto.randomUUID()
  try{
    if(!reuse){photo=null;photo=take()}
    show(reuse?'Resending photo':'Photo taken')
    try{state=await call('photo',{id,data:photo})}
    catch{
      state=await call('read')
      if(state.id!==id)throw Error('Upload failed. Retry last photo.')
    }
    const started=Date.now()
    $('label').textContent='Processing…'
    while(state.id===id&&!['answer','error'].includes(state.phase)){
      const ms=Date.now()-started
      if(ms>289000)throw Error('Processing stopped. Try again.')
      const label=state.phase==='retry'?'Retrying Gemini ('+state.attempt+'/3)':state.phase==='stream'?'Writing answer':state.phase==='thinking'?'Thinking…':'Waiting for Gemini'
      show(label+' · '+Math.floor(ms/1000)+' s')
      await wait(1200)
      try{state=await call('read')}catch{show('Reconnecting…');await wait(1800)}
    }
    if(state.id!==id)show('Newer photo selected.')
    else if(state.phase==='error')show(state.text)
    else{show('Answer ready');photo=null}
  }catch(e){show(e.message||'Please try again.')}
  finally{
    busy=false
    $('capture').disabled=$('flip').disabled=false
    $('label').textContent='Take photo'
    $('retry').hidden=!photo
  }
}
$('capture').onclick=()=>submit(false)
$('retry').onclick=()=>submit(true)

const $=id=>document.getElementById(id), video=document.querySelector('video')
const api='https://drews-click-camera.vercel.app/api/state'
let sender,key=localStorage.waveKey,stream,detector,busy=false,facing='environment',lock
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
window.addEventListener('pagehide',()=>{stop();detector?.close()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
async function awake(){
  if(!document.hidden&&!$('app').hidden)try{lock=await navigator.wakeLock?.request('screen')}catch{}
}
document.addEventListener('visibilitychange',awake)
async function call(action,body={}){
  const t=Date.now()
  const r=await fetch(api,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(action==='photo'?125000:6500)})
  if(r.status===401){delete localStorage.waveKey;key='';throw Error('Check your access code.')}
  if(!r.ok)throw Error('Connection lost. Try again.')
  const s=await r.json()
  if(action==='read'||action==='wave')offset=s.now-Date.now()+Math.min(300,(Date.now()-t)/2)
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
  const {phase,text,start,sent}=state,now=Date.now()+offset,elapsed=now-start
  if(phase==='ready')return show('Waiting for a wave')
  if(phase==='wave'){
    if(elapsed<1000)return show('Wave detected')
    if(elapsed<4000)return show(String(Math.ceil((4000-elapsed)/1000)),false,true)
    if(elapsed<4700)return show('Taking photo')
    if(elapsed>30000)return show('Capture interrupted. Wave again.')
    return show('Sending photo',false,false,seconds(elapsed-4000))
  }
  if(now-sent<650)return show('Taking photo')
  if(['sending','thinking','retry','stream'].includes(phase)){
    if(now-(state.updated||sent)>85000)return show('Connection timed out. Wave again.')
    if(phase==='stream')return show(text,true,false,'Writing… '+seconds(now-sent))
    const label=phase==='retry'?'Retrying Gemini':phase==='thinking'?'Thinking…':now-sent>8000?'Waiting for Gemini':'Sent to Gemini'
    return show(label,false,false,seconds(now-sent))
  }
  if(phase==='answer')return show(text,true)
  show(text||'Waiting for a wave')
}
function seconds(ms){return (Math.max(0,ms)/1000).toFixed(1)+' s'}
async function poll(){
  if(!document.hidden)try{
    state=await call('read')
    $('hint').textContent=''
    render()
  }catch{$('hint').textContent=key?'Reconnecting…':'Access changed. Go back to reconnect.'}
  setTimeout(poll,document.hidden?2000:550)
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
  $('hint').textContent='Only the photo is sent to Gemini.'
  await camera()
  try{
    const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304'
    const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
    detector=await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(base+'/wasm'),{
      baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},
      runningMode:'VIDEO',numHands:1})
    if(!busy&&video.videoWidth)show('Wave to capture')
    watch()
  }catch{$('hint').textContent='Hand detection unavailable. Use Take photo.';if(!busy&&video.videoWidth)show('Camera ready')}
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
    show(detector?'Wave to capture':'Loading hand detection…')
    $('flip').textContent='Flip camera'
  }catch{show('Allow camera access and try again.');$('flip').textContent='Retry'}
  $('flip').hidden=false
}
$('flip').onclick=()=>{if($('flip').textContent!=='Retry')facing=facing==='environment'?'user':'environment';camera()}
let history=[],quietUntil=0
function watch(){
  const now=performance.now()
  if(!busy&&!document.hidden&&now>quietUntil&&video.readyState>=2){
    try{
      const hand=detector.detectForVideo(video,now).landmarks[0]
      history=history.filter(p=>now-p.t<950)
      if(hand){
        const x=(hand[0].x+hand[9].x+hand[5].x+hand[17].x)/4
        history.push({x,t:now})
        if(history.length>=3&&history.some(p=>Math.abs(p.x-x)>.16&&now-p.t>=110))capture()
      }
    }catch{$('hint').textContent='Use Take photo or restart the camera.'}
  }else history=[]
  setTimeout(watch,85)
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,Math.max(0,ms)))
async function capture(){
  if(busy||video.readyState<2)return
  busy=true
  $('flip').disabled=$('capture').disabled=true
  const id=crypto.randomUUID()
  let pending=false
  try{
    show('Wave detected')
    state=await call('wave',{id});pending=true
    for(let n=3;n;n--){
      await wait(state.start+(4-n)*1000-Date.now()-offset)
      show(String(n),false,true)
    }
    await wait(state.start+4000-Date.now()-offset)
    if(document.hidden||video.readyState<2||video.paused||Date.now()+offset-state.start>5500)throw Error()
    show('Taking photo')
    const canvas=document.createElement('canvas')
    const ratio=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight))
    canvas.width=video.videoWidth*ratio;canvas.height=video.videoHeight*ratio
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height)
    let data=canvas.toDataURL('image/jpeg',.92).split(',')[1]
    if(data.length>4000000)data=canvas.toDataURL('image/jpeg',.72).split(',')[1]
    canvas.width=0
    const sent=Date.now()
    const timer=setInterval(()=>{if(Date.now()-sent>650)show(Date.now()-sent>8000?'Waiting for Gemini':'Sending to Gemini',false,false,seconds(Date.now()-sent))},100)
    try{
      const result=await call('photo',{id,data});pending=false
      show(result.phase==='answer'?'Wave to capture again':result.text||'Wave again')
    }finally{clearInterval(timer)}
  }catch{
    if(pending)call('cancel',{id}).catch(()=>{})
    show('Capture failed. Wave again.')
  }finally{
    quietUntil=performance.now()+1200
    busy=false
    $('flip').disabled=$('capture').disabled=false
  }
}
$('capture').onclick=capture

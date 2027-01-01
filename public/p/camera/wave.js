import {answerHtml} from './markdown.js?v=1'
import {fitRect,dragRect,fromFractions,toFractions,fontPoints} from './window-layout.js?v=1'
const $=id=>document.getElementById(id), video=document.querySelector('video')
const api='https://drews-click-camera.vercel.app/api/state'
let sender,key=localStorage.waveKey,stream,photo,busy=false,facing='environment',lock
let displayedSource=null,lastRead,state={},offset=0
const stage=$('stage'),app=$('app'),readingWindow=$('readingWindow'),toolbar=app.querySelector('header')
const defaultPoints=Math.round(Math.max(32,Math.min(72,window.innerWidth*.046))*.75*(Number(localStorage.waveScale)||1))
let points=fontPoints(localStorage.receiverFontPt??defaultPoints)||30
function setPoints(value,refresh=true){
  const next=fontPoints(value)
  if(next===null)return
  points=next
  localStorage.receiverFontPt=points
  stage.style.setProperty('--font-size',points+'pt')
  $('fontSize').value=points
  if(refresh)layoutChanged()
}
function fontStep(){return Math.max(1,Math.round(points*.10))}
setPoints(points,false)
$('less').onclick=()=>setPoints(points-fontStep())
$('more').onclick=()=>setPoints(points+fontStep())
$('fontSize').addEventListener('change',e=>setPoints(e.target.value===''?points:e.target.value))
$('fontSize').addEventListener('keydown',e=>{if(e.key==='Enter'){setPoints(e.target.value===''?points:e.target.value);e.target.blur()}})
let rect=null,drag=null,hideTimer=0
let blackoutUntil=0,blackoutTimer=0
const blackoutScreen=$('blackoutScreen')
let fractions
try{fractions=JSON.parse(localStorage.receiverRect||'null')}catch{}
function dimensions(){return [Math.max(1,app.clientWidth),Math.max(1,app.clientHeight)]}
function applyRect(next,remember=false){
  const [W,H]=dimensions()
  rect=fitRect(next,W,H)
  Object.assign(readingWindow.style,{left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'})
  if(remember){fractions=toFractions(rect,W,H);localStorage.receiverRect=JSON.stringify(fractions)}
}
function restoreRect(){
  const [W,H]=dimensions()
  applyRect(fromFractions(fractions,W,H))
}
function conceal(){
  clearTimeout(hideTimer)
  if(drag)return
  app.classList.remove('controls-visible')
}
function reveal(){
  if(sender||blackoutUntil||!app.classList.contains('receiving'))return
  app.classList.add('controls-visible')
  clearTimeout(hideTimer)
  if(!drag)hideTimer=setTimeout(conceal,2200)
}
function layoutChanged(){
  if(!stage.classList.contains('reading'))return
  previousFrame=0
  if(scrollMode==='running'||scrollMode==='idle')beginScroll()
  else if(!prepareLoop())stopScroll()
}
app.addEventListener('pointermove',reveal,{passive:true})
app.addEventListener('pointerdown',reveal,{passive:true})
app.addEventListener('pointerleave',()=>{if(!drag)conceal()})
app.addEventListener('focusin',reveal)
window.addEventListener('resize',()=>{
  if(!app.classList.contains('receiving'))return
  restoreRect()
  layoutChanged()
})
$('resetWindow').onclick=()=>{
  fractions=null
  restoreRect()
  applyRect(rect,true)
  layoutChanged()
}
for(const handle of readingWindow.querySelectorAll('.window-handle')){
  handle.addEventListener('pointerdown',e=>{
    if(!rect||e.button!==0||drag)return
    e.preventDefault()
    handle.setPointerCapture(e.pointerId)
    const wasRunning=scrollMode==='running'
    if(wasRunning)pauseScroll()
    drag={id:e.pointerId,mode:handle.dataset.mode,startX:e.clientX,startY:e.clientY,startRect:{...rect},wasRunning}
    reveal()
  })
  handle.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const [W,H]=dimensions()
    applyRect(dragRect(drag.startRect,drag.mode,e.clientX-drag.startX,e.clientY-drag.startY,W,H))
  })
  const finish=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const resume=drag.wasRunning
    drag=null
    applyRect(rect,true)
    if(resume)beginScroll()
    else layoutChanged()
    conceal()
  }
  handle.addEventListener('pointerup',finish)
  handle.addEventListener('pointercancel',finish)
  handle.addEventListener('lostpointercapture',finish)
  handle.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!delta||!rect)return
    e.preventDefault()
    e.stopPropagation()
    const [W,H]=dimensions(),step=e.shiftKey?40:8
    applyRect(dragRect(rect,handle.dataset.mode,delta[0]*step,delta[1]*step,W,H),true)
    layoutChanged()
    reveal()
  })
}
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
// Move roughly one line every four seconds, even at enlarged text sizes.
let scrollMode='idle',scrollFrame=0,scrollDelay=0,previousFrame=0,scrollPosition=0,loopPeriod=0,loopCopy=null
const toggle=$('scrollToggle')
function setScrollMode(mode){
  scrollMode=mode
  toggle.hidden=mode==='idle'
  toggle.textContent=mode==='paused'?'Resume scroll':'Pause scroll'
}
// Measure the original answer, never the duplicated content.
const message=$('message')
function removeLoop(){
  if(loopCopy)loopCopy.remove()
  loopCopy=null
  loopPeriod=0
}
function prepareLoop(){
  if(sender||!stage.classList.contains('reading')){removeLoop();return false}
  const style=getComputedStyle(stage)
  const available=stage.clientHeight-parseFloat(style.paddingTop||0)-parseFloat(style.paddingBottom||0)
  const height=message.getBoundingClientRect().height
  if(available<=0||height<=available+.5){
    removeLoop()
    stage.scrollTo(0,0)
    return false
  }
  if(!loopCopy){
    loopCopy=message.cloneNode(true)
    loopCopy.removeAttribute('id')
    loopCopy.removeAttribute('role')
    loopCopy.removeAttribute('aria-atomic')
    loopCopy.removeAttribute('tabindex')
    loopCopy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'))
    loopCopy.classList.add('loop-copy')
    loopCopy.setAttribute('aria-hidden','true')
    loopCopy.inert=true
    message.after(loopCopy)
  }
  loopPeriod=loopCopy.getBoundingClientRect().top-message.getBoundingClientRect().top
  return loopPeriod>0
}
function stopScroll(){
  if(scrollFrame)cancelAnimationFrame(scrollFrame)
  scrollFrame=0
  previousFrame=0
  setScrollMode('idle')
}
function scheduleScroll(){
  if(!blackoutUntil&&!scrollFrame)scrollFrame=requestAnimationFrame(scrollTick)
}
function scrollTick(now){
  scrollFrame=0
  if(scrollMode!=='running'||sender||!$('stage').classList.contains('reading'))return
  if(document.hidden||blackoutUntil){previousFrame=0;return}
  const dt=previousFrame?Math.min((now-previousFrame)/1000,.05):0
  previousFrame=now
  if(now>=scrollDelay){
    if(!loopPeriod){stopScroll();return}
    const lineHeight=parseFloat(getComputedStyle(message).lineHeight)||48
    // Both copies have the same layout. Subtract exactly one copy's height
    // plus its separator before the next paint, preserving the visible pixels.
    scrollPosition=(scrollPosition+lineHeight/4*dt)%loopPeriod
    stage.scrollTo(stage.scrollLeft,scrollPosition)
  }
  scheduleScroll()
}
function beginScroll(restart=false){
  if(scrollFrame)cancelAnimationFrame(scrollFrame)
  scrollFrame=0
  if(restart)stage.scrollTo(0,0)
  if(!prepareLoop()){stopScroll();return}
  scrollPosition=stage.scrollTop%loopPeriod
  stage.scrollTo(stage.scrollLeft,scrollPosition)
  previousFrame=0
  scrollDelay=performance.now()+(restart?4000:0)
  setScrollMode('running')
  scheduleScroll()
}
function pauseScroll(){
  if(scrollMode!=='running'||sender)return
  if(scrollFrame)cancelAnimationFrame(scrollFrame)
  scrollFrame=0
  previousFrame=0
  setScrollMode('paused')
}
function finishBlackout(force=false){
  if(!blackoutUntil)return
  clearTimeout(blackoutTimer)
  const remaining=blackoutUntil-Date.now()
  if(!force&&remaining>0){blackoutTimer=setTimeout(finishBlackout,remaining);return}
  blackoutUntil=0
  blackoutTimer=0
  blackoutScreen.hidden=true
  app.inert=false
  conceal()
  if(scrollMode==='running')beginScroll()
}
function startBlackout(){
  if(sender||!app.classList.contains('receiving')||blackoutUntil)return
  blackoutUntil=Date.now()+60000
  conceal()
  if(scrollFrame)cancelAnimationFrame(scrollFrame)
  scrollFrame=0
  previousFrame=0
  app.inert=true
  blackoutScreen.hidden=false
  blackoutScreen.focus({preventScroll:true})
  blackoutTimer=setTimeout(finishBlackout,60000)
}
$('blackoutButton').onclick=startBlackout
blackoutScreen.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();finishBlackout(true)}
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&blackoutUntil)finishBlackout()})
toggle.onclick=()=>{
  if(scrollMode==='running')pauseScroll()
  else if(scrollMode==='paused')beginScroll()
}
stage.addEventListener('wheel',pauseScroll,{passive:true})
window.addEventListener('pointerdown',e=>{if($('stage').contains(e.target))pauseScroll()},{passive:true})
window.addEventListener('touchstart',e=>{if($('stage').contains(e.target))pauseScroll()},{passive:true})
stage.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))pauseScroll()})
document.addEventListener('visibilitychange',()=>{
  previousFrame=0
  if(!document.hidden&&!blackoutUntil&&scrollMode==='running'){
    beginScroll()
  }
})
// Catch real viewport/content changes, including orientation and font layout.
if(typeof ResizeObserver!=='undefined'){
  const observer=new ResizeObserver(()=>{
    if(sender||!stage.classList.contains('reading')||drag)return
    if(scrollMode==='paused'){
      if(!prepareLoop())stopScroll()
    }else beginScroll()
  })
  observer.observe(stage)
  observer.observe(message)
}
function show(text,reading=false,count=false,time=''){
  const newAnswer=!sender&&reading&&(!$('stage').classList.contains('reading')||lastRead!==state.id)
  if(newAnswer||displayedSource!==text || $('stage').classList.contains('reading')!==reading){
    removeLoop()
    displayedSource=text
    if(reading){
      try{$('message').innerHTML=answerHtml(text)}catch{$('message').textContent=text}
    }else $('message').textContent=text
    $('stage').classList.toggle('reading',reading)
    $('message').classList.toggle('count',count)
    if(!sender){
      if(reading)beginScroll(true)
      else if(!reading){stopScroll();stage.scrollTo(0,0)}
    }
    lastRead=reading?state.id:null
  }
  $('timer').textContent=time
}
function render(){
  const {phase,text,sent}=state,ms=Date.now()+offset-sent
  if(!sent&&phase!=='error')return show('Waiting for a photo')
  if(phase==='answer')return show(text,true)
  if(phase==='error')return show(text.replace(/wave again\./i,'Take another photo.'))
  if(ms>62000)return show('Processing stopped. Try again.')
  if(ms<650)return show('Photo taken')
  const time=(Math.max(0,ms)/1000).toFixed(1)+' s'
  const label=state.desktop&&ms<15500?'Using ChatGPT plan…':ms<4000?'Reading photo…':ms<10500?'Working on the answer…':'Still working…'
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
    app.classList.add("receiving")
    restoreRect()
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
      if(ms>64000)throw Error('Processing stopped. Try again.')
      const label=state.desktop&&ms<15500?'Using ChatGPT plan…':ms<4000?'Reading photo':'Working on the answer'
      show(label+' · '+Math.floor(ms/1000)+' s')
      await wait(1200)
      try{state=await call('read')}catch{show('Reconnecting…');await wait(1800)}
    }
    if(state.id!==id)show('Newer photo selected.')
    else if(state.phase==='error')show(state.text)
    else{show(state.model==='ChatGPT plan'?'Answer ready · ChatGPT plan':'Answer ready · Cloud');photo=null}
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

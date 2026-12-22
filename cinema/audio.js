// Discover additional soundtracks in seekable, browser-readable direct files.
// Header reads are bounded. Never download the entire movie for discovery.
const limit=4*1024*1024;
const decode=new TextDecoder();
function textAt(a,p,n){return decode.decode(a.subarray(p,p+n)).replace(/\0/g,'').trim()}
function number(a,p,n){
 if(p<0||n>8||p+n>a.length)throw Error();
 let value=0;while(n--)value=value*256+a[p++];return value;
}
function box(a,p){
 let len=number(a,p,4),start=p+8;
 if(len===1){len=number(a,p+8,8);start+=8}
 if(len<start-p||!Number.isSafeInteger(len+p))throw Error();
 return {p,start,end:p+len,name:textAt(a,p+4,4)};
}
function boxes(a,parent){
 const result=[];
 for(let p=parent.start;p+8<=parent.end;){
  const b=box(a,p);if(b.end>parent.end||result.length>8000)throw Error();
  result.push(b);p=b.end;
 }
 return result;
}
function isoTracks(a,base){
 const moov=box(a,0),items=boxes(a,moov),tracks=[];
 if(items.some(b=>b.name==='mvex'||b.name==='pssh'))return [];
 const child=(parent,key)=>boxes(a,parent).find(b=>b.name===key);
 for(const trak of items.filter(b=>b.name==='trak')){
  const mdia=child(trak,'mdia');
  if(!mdia||textAt(a,child(mdia,'hdlr').start+8,4)!=='soun')continue;
  const mdhd=child(mdia,'mdhd'),val=number(a,mdhd.start+(a[mdhd.start]?32:20),2);
  const language=[10,5,0].map(s=>String.fromCharCode(96+((val>>s)&31))).join('');
  const stsd=child(child(child(mdia,'minf'),'stbl'),'stsd');
  const codec=textAt(a,stsd.start+12,4);
  if(codec==='enca')return [];
  const flag=child(trak,'tkhd').start+3;
  tracks.push({language,codec,def:!!(a[flag]&1),enable:[base+flag,[a[flag]|1]],hide:[base+trak.p+4,[102,114,101,101]]});
 }
 return tracks;
}
function ebml(a,p){
 let pos=p;
 function vint(id){
  const val=a[pos++];let mask=128,n=1;
  if(!val)throw Error();
  while(!(mask&val)){mask>>=1;n++}
  const out=(id?val:val-mask)*256**(n-1)+number(a,pos,n-1);
  pos+=n-1;return out;
 }
 const id=vint(true),length=vint(false);
 return {id,p,start:pos,end:pos+length};
}
function mkvTracks(a){
 const segment=ebml(a,ebml(a,0).end);
 if(segment.id!==0x18538067)return [];
 let p=segment.start;
 for(let i=0;i<80&&p<a.length;i++){
  const tr=ebml(a,p);p=tr.end;
  if(tr.id!==0x1654ae6b)continue;
  if(tr.end>a.length)throw Error();
  const list=[];
  for(let j=tr.start;j<tr.end;){
   const node=ebml(a,j);j=node.end;
   if(node.end>tr.end)throw Error();
   if(node.id!==0xae)continue;
   const entry={def:true,at:node.p,bytes:Array.from(a.slice(node.p,node.end))};
   for(let k=node.start;k<node.end;){
    const f=ebml(a,k);k=f.end;if(k>node.end)throw Error();
    const n=k-f.start;
    if(f.id===0x83)entry.audio=number(a,f.start,n)===2;
    if(f.id===0x88){entry.def=!!number(a,f.start,n);entry.bit=f.end-node.p-1;}
    if(f.id===0x536e)entry.title=textAt(a,f.start,Math.min(n,96));
    if(f.id===0x22b59c||f.id===0x22b59d)entry.language=textAt(a,f.start,Math.min(n,32));
    if(f.id===0x86)entry.codec=textAt(a,f.start,Math.min(n,40));
    if(f.id===0x6d80)return [];
   }
   if(entry.audio)list.push(entry);
  }
  return list;
 }
 return [];
}
export async function inspectMovie(url,signal){
 let size=0,budget=limit+524288;
 async function read(start,count){
  if(!Number.isSafeInteger(start)||start<0||count>limit||(budget-=count)<0)throw Error();
  const r=await fetch(url,{headers:{Range:'bytes='+start+'-'+(start+count-1)},signal,credentials:'same-origin'});
  if(r.status!==206){await r.body?.cancel();throw Error()}
  const cr=r.headers.get('Content-Range');
  if(cr)size=Number(cr.split('/')[1])||0;
  const reader=r.body.getReader(),buf=new Uint8Array(count);let n=0;
  try{while(n<count){const {value,done}=await reader.read();if(done)break;
   const chunk=value.subarray(0,count-n);buf.set(chunk,n);n+=chunk.length;
  }}finally{reader.cancel().catch(()=>{})}
  return buf.subarray(0,n);
 }
 let a=await read(0,131072);
 if(!size&&new URL(url).origin!==location.origin){
  const h=await fetch(url,{method:'HEAD',signal,credentials:'same-origin'});
  if(h.ok)size=Number(h.headers.get('Content-Length'))||0;
 }
 if(number(a,0,4)===0x1a45dfa3){
  let tracks;try{tracks=mkvTracks(a)}catch{a=await read(0,1048576);tracks=mkvTracks(a)}
  return {tracks,type:'video/x-matroska',size,header:a};
 }
 let base=0;
 for(let i=0;i<26&&(!size||base<size);i++){
  if(base+16>a.length)a=await read(base,128);
  const pos=base+16<=a.length?base:0;
  const b=box(a,pos),len=b.end-b.p;
  if(b.name==='moov'){
   const data=b.end<=a.length?a.subarray(pos,b.end):await read(base,len);
   return {tracks:isoTracks(data,base),type:'video/mp4',size};
  }
  base+=len;
 }
 return {tracks:[]};
}

let active;
function current(v){return v?.getAttribute('src')?v.src:v?.currentSrc}
function matches(s){return active===s&&[s.url,s.local].includes(current(s.video))}
function refresh(s){
 if(!matches(s))return;
 s.ui.invalidateTrackDialogCaches();
 if(s.ui.audioDialogVisible)s.ui.renderAudioDialog();
}
function label(track,i){
 const lang=track.language||'und';
 let name='';
 if(!['und','mul','zxx'].includes(lang)){
  try{name=new Intl.DisplayNames(['en'],{type:'language'}).of(lang)}catch{name=lang}
 }
 return name||track.title||'Track '+(i+1);
}
function load(s,url,time,paused,rate,onError,done){
 const v=s.video;
 let timer;
 const clean=()=>{
  clearTimeout(timer);
  v.removeEventListener('error',failed,true);
  v.removeEventListener('loadedmetadata',metadata,true);
  v.removeEventListener('loadeddata',ready);
 };
 function failed(e){
  clean();
  if(!matches(s)||current(v)!==url||!onError)return;
  e?.stopImmediatePropagation();onError();
 }
 function metadata(){
  if(current(v)!==url||!matches(s))return clean();
  v.playbackRate=rate;
  if(time>0&&Number.isFinite(v.duration))v.currentTime=Math.min(time,Math.max(0,v.duration-.1));
  if(paused)v.pause();
 }
 function ready(){
  clean();if(!matches(s)||current(v)!==url)return;
  if(!paused&&v.paused)v.play().catch(()=>{});
  if(paused)v.pause();
  done();
 }
 v.addEventListener('error',failed,true);
 v.addEventListener('loadedmetadata',metadata,true);
 v.addEventListener('loadeddata',ready);
 timer=setTimeout(failed,22000);
 v.src=url;v.load();
 if(!paused)v.play().catch(()=>{});
}
function choose(s,i,remember){
 if(s.tracks.length<2||!matches(s)||s.busy||!s.tracks[i]||s.tracks[i].blocked||s.failed===i&&!remember)return;
 if(i===s.index)return;
 if(!navigator.serviceWorker?.controller){s.note='Track switching unavailable here. Try another source.';refresh(s);return}
 const v=s.video,paused=v.paused,time=v.currentTime,rate=v.playbackRate;
 s.busy=true;s.note='Switching to '+label(s.tracks[i],i)+'…';s.index=i;
 s.local=new URL('cinema-audio/'+Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),s.scope).href;
 if(s.type==='video/mp4'){
  s.patches=s.tracks.map((t,k)=>k===i?t.enable:t.hide);
 }else{
  const first=s.tracks[0],pick=s.tracks[i];
  const patches=[];
  if(i!==0){
   const start=first.at,end=pick.at+pick.bytes.length;
   const body=s.header.slice(start,end);
   body.set(pick.bytes,0);
   if(pick.bit)body[pick.bit]=1;
   body.set(s.header.subarray(start,pick.at),pick.bytes.length);
   if(first.bit)body[pick.bytes.length+first.bit]=0;
   patches.push([start,body]);
  }
  s.patches=patches;
 }
 load(s,s.local,time,paused,rate,()=>{
  s.failed=i;s.index=s.initial;s.changed=false;s.note='Could not play that track. Restored the original source.';
  s.local=null;s.busy=false;
  load(s,s.url,time,paused,rate,null,()=>refresh(s));refresh(s);
 },()=>{
  s.changed=true;s.busy=false;s.note='';
  if(remember){
   const entry=s.ui.getAudioEntries()[i];
   if(entry)s.ui.rememberAudioTrackSelection(s.ui.getAudioTrackPreference(entry));
  }
  refresh(s);
 });
 refresh(s);
}
function reply(event){
 const s=active;
 if(!s||!s.local||event.data?.cinemaMovie!==s.local||!matches(s)||event.source!==navigator.serviceWorker.controller)return;
 event.ports[0]?.postMessage({url:s.url,patches:s.patches,type:s.type,size:s.size});
}
export async function discover(ui,v,engine){
 if(!document.documentElement.classList.contains('cinema-web')||!v||v.id!=='videoPlayer')return;
 const url=current(v);
 if(active&&active.video===v&&matches(active))return;
 active?.abort.abort();active=null;
 if(!/^https?:/.test(url)||v.mediaKeys||v.srcObject||v.audioTracks?.length>1||
  engine.hlsInstance||engine.dashInstance||ui.isCurrentSourceAdaptiveManifest()||
  /\.(m3u8|mpd|ts)(?:[?#]|$)/i.test(url)||!Number.isFinite(v.duration))return;
 const s=active={url,video:v,ui,abort:new AbortController(),note:'Checking available languages…'};
 const timeout=setTimeout(()=>s.abort.abort(),8000);
 try{
  const info=await inspectMovie(url,s.abort.signal);
  if(!matches(s))return;
  s.note='';
  if(!info.tracks.length||info.tracks.length>64)return;
  if(info.tracks.length===1){s.tracks=info.tracks;s.index=0;return}
  if(!navigator.serviceWorker||!window.TransformStream)throw Error();
  navigator.serviceWorker.addEventListener('message',reply);
  const reg=await navigator.serviceWorker.register(new URL('audio-worker.js',location.href).href);
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>setTimeout(resolve,350));
  if(!navigator.serviceWorker.controller||!matches(s))throw Error();
  s.scope=reg.scope;
  Object.assign(s,info);
  s.initial=s.index=Math.max(0,s.tracks.findIndex(t=>t.def));
  for(const t of s.tracks){
   const codec={'A_AC3':'ac-3','A_EAC3':'ec-3','A_DTS':'dtsc','A_TRUEHD':'mlpa'}[t.codec]||t.codec;
   t.blocked=['ac-3','ec-3','dtsc','mlpa'].includes(codec)&&!v.canPlayType('audio/mp4; codecs="'+codec+'"');
  }
  ui.invalidateTrackDialogCaches();
  const saved=ui.findRememberedAudioOption?.();
  const target=saved?.entry?.cinemaIndex??ui.findStartupPreferredAudioOption?.()?.entry?.cinemaIndex;
  if(Number.isInteger(target)&&target!==s.index&&!ui.audioDialogVisible)choose(s,target,false);
 }catch{
  if(matches(s))s.note='This player cannot read alternate tracks here. Try another video source.';
 }finally{clearTimeout(timeout);refresh(s)}
}
export function directTracks(v){
 const s=active;
 if(!s?.tracks||s.video!==v||!matches(s))return null;
 return s.tracks.map((t,i)=>({
  id:'cinema-'+i,cinemaIndex:i,label:label(t,i),
  secondary:[t.title,t.codec==='mp4a'?'MPEG-4 Audio':t.codec?.replace(/^A_/,''),'Track '+(i+1)].filter(Boolean).join(' · '),
  supported:!t.blocked,selected:s.index===i,track:{language:t.language,label:t.title,codec:t.codec}
 }));
}
export function selectDirect(i,remember){if(active)choose(active,i,remember)}
export function trackNote(v,entries){
 if(!document.documentElement.classList.contains('cinema-web'))return '';
 if(active?.video===v&&matches(active)&&active.note)return active.note;
 if(entries.length<=1)return 'Only one track available here. Try another source for a different language.';
 return '';
}

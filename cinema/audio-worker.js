// Serve only the initiating player's temporary movie URL. Never store a source
// URL in the request path, caches or logs. Ask that tab again after worker sleep.
const endpoint=new URL('cinema-audio/',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const {url,method,destination}=event.request;
 if(method!=='GET'||destination!=='video'||!url.startsWith(endpoint)||!event.clientId)return;
 event.respondWith(movie(event).catch(()=>Response.error()));
});
async function movie(event){
 const client=await self.clients.get(event.clientId);
 if(!client||!client.url.startsWith(self.registration.scope))throw Error();
 const info=await new Promise((resolve,reject)=>{
  const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();reject(Error())},5000);
  ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};
  client.postMessage({cinemaMovie:event.request.url},[ch.port2]);
 });
 const {url,patches,type}=info;
 const range=event.request.headers.get('range');
 const remote=new URL(url);
 if(remote.protocol!=='https:'&&remote.origin!==self.location.origin&&
    !(self.location.hostname==='127.0.0.1'&&remote.hostname==='127.0.0.1'&&remote.protocol==='http:'))throw Error();
 const response=await fetch(url,{headers:range?{Range:range}:{},credentials:'same-origin',cache:'no-store',signal:event.request.signal});
 if(!response.ok||!response.body||range&&response.status!==206)throw Error();
 const start=Number(range?.match(/^bytes=(\d+)-/)?.[1]||0);
 let offset=start;
 const headers=new Headers({'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Accept-Ranges':'bytes'});
 const length=Number(response.headers.get('content-length'));
 if(length)headers.set('Content-Length',String(length));
 if(range){
  const cr=response.headers.get('content-range');
  if(cr&&!cr.startsWith('bytes '+start+'-'))throw Error();
  if(!cr&&(!length||!info.size))throw Error();
  headers.set('Content-Range',cr||('bytes '+start+'-'+(start+length-1)+'/'+info.size));
 }
 // Replace only other audio track headers, keeping media bytes, offsets and
 // seek indexes identical. Let Chromium decode the picture and sound together.
 const body=response.body.pipeThrough(new TransformStream({transform(bytes,ctl){
  let out=bytes;
  for(const [at,replacement] of patches){
   if(offset>=at+replacement.length||offset+bytes.length<=at)continue;
   if(out===bytes)out=bytes.slice();
   for(let k=0;k<replacement.length;k++){
    const i=at+k-offset;if(i>=0&&i<out.length)out[i]=replacement[k];
   }
  }
  offset+=bytes.length;ctl.enqueue(out);
 }}));
 return new Response(body,{status:response.status,headers});
}

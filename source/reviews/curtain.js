// The homepage curtain. Scrolling opens it onto the newest review.
// Without WebGL, or with reduced motion, the page stays a plain stack and none of this runs.
(()=>{
 const root=document.documentElement;if(!root.classList.contains('live'))return;
 const stage=document.querySelector('.stage'),drape=document.querySelector('.drape'),hello=document.querySelector('.hello'),top=drape.querySelector('.top'),lead=document.querySelector('.lead');
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');drape.prepend(canvas);
 const gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'});
 const giveUp=()=>{root.classList.remove('live');canvas.remove();hello.style.cssText=top.style.cssText='';};
 if(!gl){giveUp();return;}
 const vertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const fragment=`precision highp float;
uniform vec2 size,light;uniform float time,open;
vec3 ramp(float v){v=clamp(v,0.,1.);
 vec3 a=vec3(4,9,38),b=vec3(9,24,88),c=vec3(23,58,178),d=vec3(56,104,232),e=vec3(148,186,255);
 vec3 r=v<.22?mix(a,b,v/.22):v<.5?mix(b,c,(v-.22)/.28):v<.76?mix(c,d,(v-.5)/.26):mix(d,e,(v-.76)/.24);return r/255.;}
void main(){
 vec2 uv=gl_FragCoord.xy/size;float x=uv.x,y=1.-uv.y,aspect=size.x/size.y;
 float lag=sin(y*3.14159)*.16+y*.05,e=clamp(open*(1.+lag*open)-lag*(1.-open)*open*2.2,0.,1.06);
 float rest=smoothstep(1.1,1.5,aspect)*.072,w=max(.5*(1.-e),0.)*(1.-2.*rest)+rest,left=step(x,.5),m=mix(1.-x,x,left);
 float edge=smoothstep(w+.0035,w-.0005,m-.005*(1.-min(open*30.,1.)));if(edge<=0.||w<=.001){gl_FragColor=vec4(0.);return;}
 float s=m/max(w,.02)*.5;s=mix(1.-s,s,left);
 float folds=7.4*max(.62,aspect/1.6);
 float sway=.10*sin(y*2.6+s*5.+time*.35)+.05*y*sin(time*.52+s*9.);
 float p=(s+.1*sin(y*2.1+1.3)*y*(s-.5)*.5)*folds+sway*(1.+open*.6),t=p*6.28318;
 float u1=t+.55*sin(t*.5+1.3),u2=t*.53+4.1,u3=t*2.31+.7;
 float h=cos(u1)+.5*cos(u2)+.16*cos(u3),slope=-sin(u1)-.27*sin(u2)-.37*sin(u3);
 float occ=.5+.5*h/1.66,side=.5+.5*slope/1.64,body=pow(max(occ,0.),1.25)*(.42+.72*side);
 vec2 d=(vec2(x,y)-light)*vec2(1.25,1.1);
 float spot=exp(-dot(d,d)*3.2),foot=.24*exp(-(1.-y)*9.)*occ;
 float v=body*(.25+1.02*spot)+foot+.02;
 v*=mix(1.,.55,smoothstep(.45,1.,y)*smoothstep(.95,.1,x));
 v*=mix(1.,.55,smoothstep(w*.72,w,m)*step(.001,open));
 vec3 c=ramp(v)+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/90.;
 gl_FragColor=vec4(c*edge,edge);}`;
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);}
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){giveUp();return;}
 gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const spot=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(spot);gl.vertexAttribPointer(spot,2,gl.FLOAT,false,0,0);
 const u=Object.fromEntries(['size','light','time','open'].map(name=>[name,gl.getUniformLocation(program,name)]));
 let drawn=0,open=0,x=.66,y=.34,tx=x,ty=y,visible=true,frame=0;
 const resize=()=>{const scale=Math.min(innerWidth<700?.75:.62,900/Math.max(innerWidth,1));canvas.width=Math.round(canvas.clientWidth*scale);canvas.height=Math.round(canvas.clientHeight*scale);gl.viewport(0,0,canvas.width,canvas.height);};
 const progress=()=>{const travel=stage.offsetHeight-innerHeight;return Math.min(1,Math.max(0,(scrollY-stage.offsetTop)/(travel*.72)));};
 const draw=now=>{
  frame=0;
  // Folds drift slowly, so 24 frames a second is plenty unless the page is scrolling.
  if(now-drawn<40&&Math.abs(progress()-open)<.0006){frame=requestAnimationFrame(draw);return;}drawn=now;const target=progress();open+=(target-open)*.16;if(Math.abs(target-open)<.0006)open=target;
  const shown=open*open*(3-2*open);
  x+=(tx-x)*.05;y+=(ty-y)*.05;
  hello.style.opacity=Math.max(0,1-open*3.6);hello.style.transform=`translateY(${open*-70}px)`;
  top.style.opacity=Math.max(0,1-open*3.6);drape.classList.toggle('open',open>.2);
  const framed=canvas.width>canvas.height*1.1;if(open<1||framed){gl.uniform2f(u.size,canvas.width,canvas.height);gl.uniform2f(u.light,x,y);gl.uniform1f(u.time,now/1000);gl.uniform1f(u.open,shown);gl.drawArrays(gl.TRIANGLES,0,3);canvas.style.visibility='';}
  else canvas.style.visibility='hidden';
  if(visible&&!document.hidden&&(open<1||target<1||framed))frame=requestAnimationFrame(draw);
 };
 const wake=()=>{if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);};
 addEventListener('scroll',wake,{passive:true});document.addEventListener('visibilitychange',wake);
 addEventListener('resize',()=>{resize();wake();});
 if(matchMedia('(hover:hover)').matches)addEventListener('pointermove',event=>{tx=event.clientX/innerWidth;ty=event.clientY/innerHeight*.8;},{passive:true});
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();}).observe(stage);
 canvas.addEventListener('webglcontextlost',giveUp);
 const reveal=behavior=>scrollTo({top:stage.offsetTop+stage.offsetHeight-innerHeight,behavior});
 document.querySelector('.open-it').addEventListener('click',event=>{event.preventDefault();reveal('smooth');lead.querySelector('h2 a').focus({preventScroll:true});});
 // Keyboard users can reach the review behind the curtain.
 lead.addEventListener('focusin',()=>{if(progress()<1)reveal('smooth');});
 resize();open=progress();wake();
})();

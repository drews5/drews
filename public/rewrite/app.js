'use strict';
function initializeSite(){
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');
const header=$('.site-header');
function updateHeader(){header?.classList.toggle('is-scrolled',window.scrollY>24);}
updateHeader();
window.addEventListener('scroll',updateHeader,{passive:true});
window.addEventListener('pageshow',updateHeader);
const menu=$('.menu-toggle'),nav=$('.main-nav'),drop=$('.nav-dropdown'),dropButton=$('.nav-dropdown-toggle');
function setDrop(open){drop?.classList.toggle('open',open);dropButton?.setAttribute('aria-expanded',String(open));}
function closeMenu(){menu?.setAttribute('aria-expanded','false');menu?.setAttribute('aria-label','Open navigation');nav?.classList.remove('open');document.body.classList.remove('menu-open');$('#main')?.removeAttribute('inert');$('.site-footer')?.removeAttribute('inert');setDrop(false);}
menu?.addEventListener('click',()=>{if(menu.getAttribute('aria-expanded')==='true'){closeMenu();return;}menu.setAttribute('aria-expanded','true');menu.setAttribute('aria-label','Close navigation');nav.classList.add('open');document.body.classList.add('menu-open');$('#main')?.setAttribute('inert','');$('.site-footer')?.setAttribute('inert','');setDrop(true);});
dropButton?.addEventListener('click',()=>setDrop(!drop.classList.contains('open')));
drop?.addEventListener('mouseenter',()=>{if(innerWidth>700)setDrop(true);});
drop?.addEventListener('mouseleave',()=>{if(innerWidth>700&&!drop.contains(document.activeElement))setDrop(false);});
drop?.addEventListener('focusout',e=>{if(innerWidth>700&&!drop.contains(e.relatedTarget))setDrop(false);});
document.addEventListener('click',e=>{if(innerWidth>700&&!e.target.closest('.nav-dropdown'))setDrop(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=menu?.getAttribute('aria-expanded')==='true';closeMenu();if(open)menu.focus();}if(e.key==='Tab'&&nav?.classList.contains('open')){const controls=[menu,...$$('a,button',nav)].filter(x=>x.getClientRects().length);const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
window.addEventListener('resize',()=>{if(innerWidth>700&&nav?.classList.contains('open'))closeMenu();});
$$('.main-nav a').forEach(a=>a.addEventListener('click',closeMenu));
let kitPrice=Number(document.body.dataset.kitPrice)||5;
document.addEventListener("site-content-updated",()=>{kitPrice=Number(document.body.dataset.kitPrice)||5;});
const params=new URLSearchParams(location.search);const validAmount=n=>Number.isFinite(n)&&n>=1&&n<=100000;
const formatGiftMoney=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}).format(n);
// The $50 gift shows ten individual kits. Larger gifts reuse bounded artwork.
function deliveryParts(count,giftAmount=count*5,price=5){
 const value=Math.max(1,Math.floor(count));
 if(value<10||(value===10&&giftAmount<=price*10))return {truck:0,box:0,kit:value};
 if(value>=1000)return {truck:9,box:0,kit:0};
 return {truck:Math.floor(value/100),box:Math.floor(value%100/10),kit:value%10};
}
function renderDelivery(stack,count,giftAmount=count*5){if(!stack)return;const groups=$$('[data-delivery-unit]',stack);const value=Math.max(1,count),parts=deliveryParts(value,giftAmount,kitPrice);const groupCount=Object.values(parts).filter(Boolean).length;stack.dataset.groups=String(groupCount);stack.dataset.capped=String(value>=1000);
  groups.forEach(group=>{const unit=group.dataset.deliveryUnit,number=parts[unit],images=$$('.delivery-piece',group);group.hidden=number===0;group.dataset.pieceCount=String(number);group.style.setProperty('--fan-scale',number>1?'.65':'0');images.forEach((image,i)=>{image.classList.toggle('is-shown',i<number);const position=number>1?(i-(number-1)/2)/(number-1):0;image.style.setProperty('--fan-x',(position*54)+'%');image.style.setProperty('--fan-y',(Math.abs(position)*12)+'px');image.style.setProperty('--fan-tilt',(position*10)+'deg');image.style.zIndex=String(i);});});
  stack.setAttribute('aria-label',count>1?count.toLocaleString('en-US')+' complete school supply kits':'One spiral notebook, one folder, twelve colored pencils, five pencils, and five pens');
 }
const suggestedGift=50;
$$('.donation-picker').forEach(form=>{
 const choices=$$('.amount-choice',form),custom=$('[data-custom]',form),amount=$('[name=amount]',form),error=$('.form-error',form),submit=$('[type=submit]',form),kit=form.closest('.home-kit');
 let selected=null,interacted=false;
 const heading=kit?.querySelector('[data-kit-heading]'),total=kit?.querySelector('[data-kit-kits]'),note=kit?.querySelector('[data-kit-note]'),stack=kit?.querySelector('.kit-stack'),groups=stack?$$('[data-delivery-unit]',stack):[];
 function drawKits(count,giftAmount=count*5){renderDelivery(stack,count,giftAmount);}
 function impact(n){if(!kit)return;const valid=validAmount(n),count=valid?Math.floor(Math.round(n*100)/(kitPrice*100)):0;kit.classList.toggle('kit-impact-active',valid);heading.textContent=valid?'Your gift can provide':'Each student receives:';total.hidden=!valid;total.textContent=count?count.toLocaleString('en-US')+' complete kit'+(count===1?'':'s'):'Part of a kit';
  $$('[data-kit-supply]',kit).forEach(el=>{const quantity=Number(el.dataset.kitSupply)*(count||1);el.textContent=quantity.toLocaleString('en-US')+' '+(count<=1?el.dataset.single:el.dataset.plural.replace('{n}',quantity.toLocaleString('en-US')));});$('.kit-contents',kit).hidden=valid&&count===0;$('.kit-contents',kit).setAttribute('aria-label',valid?'Supplies your gift can provide':'Supplies in each kit');
  const remainder=valid?Math.round(n*100)%Math.round(kitPrice*100):0;note.textContent=valid?(count?(remainder?formatGiftMoney(remainder/100)+' also helps fund supplies.':''):'Every gift helps fund school supplies.'):'';note.hidden=!note.textContent;$('[data-kit-announcement]',kit).textContent=valid?('Your '+formatGiftMoney(n)+' gift can provide ')+total.textContent+'.':'';if(valid)drawKits(count,n);else drawKits(1);submit.textContent=valid?'Donate '+formatGiftMoney(n):'Donate';
 }
 function touch(){interacted=true;}
 // Start on the suggested gift. The artwork keeps showing one kit until a visitor chooses an amount.
 function suggest(n){selected=n;amount.disabled=false;amount.value=String(n);choices.forEach(c=>{const on=Number(c.dataset.amount)===n;c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on));});submit.textContent='Donate '+formatGiftMoney(n);}
 function choose(n){touch();selected=n;amount.disabled=false;amount.value=String(n);custom.value='';custom.setCustomValidity('');$('.custom-choice',form).classList.remove('active');choices.forEach(c=>{const on=Number(c.dataset.amount)===n;c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on));});error.textContent='';impact(n);}
 choices.forEach(c=>c.addEventListener('click',()=>choose(Number(c.dataset.amount))));
 custom.addEventListener('focus',()=>{touch();selected=null;amount.disabled=true;choices.forEach(c=>{c.classList.remove('selected');c.setAttribute('aria-pressed','false');});$('.custom-choice',form).classList.add('active');if(!custom.value)impact(null);});
 custom.addEventListener('input',()=>{touch();selected=null;const n=Number(custom.value);amount.disabled=!validAmount(n);amount.value=custom.value;error.textContent=custom.value&&!validAmount(n)?'Enter an amount from $1 to $100,000.':'';impact(n);});
 form.addEventListener('submit',e=>{touch();if(selected===null&&!custom.value.trim()){amount.disabled=true;return;}const n=selected??Number(custom.value);if(!validAmount(n)){e.preventDefault();error.textContent='Enter an amount from $1 to $100,000.';custom.focus();return;}amount.disabled=false;amount.value=String(Math.round(n*100)/100);});
 document.addEventListener('site-content-updated',event=>{
  if(!event.detail.changed.includes('kit_price'))return;
  if(!interacted){impact(null);suggest(suggestedGift);return;}
  const current=selected??(custom.value.trim()?Number(custom.value):null);
  if(validAmount(current)){
   const matching=choices.find(c=>Number(c.dataset.amount)===current);selected=matching?current:null;
   choices.forEach(c=>{const on=c===matching;c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on));});
   custom.value=matching?'':String(current);$('.custom-choice',form).classList.toggle('active',!matching);amount.disabled=false;amount.value=String(current);impact(current);
  }else impact(null);
 });
 if(kit)drawKits(1);
 suggest(suggestedGift);
});
function motionControl(subject,className,onChange){
 const button=document.createElement('button');button.type='button';button.className='motion-control '+className;
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="motion-pause" d="M8 5v14M16 5v14"/><path class="motion-play" d="M8 5l11 7-11 7z"/></svg>';
 function set(paused){button.dataset.paused=String(paused);button.setAttribute('aria-label',(paused?'Play ':'Pause ')+subject);onChange(paused);}
 button.addEventListener('click',()=>set(button.dataset.paused!=='true'));set(false);return {button,set};
}
$$('.testimonials').forEach(carousel=>{
 let paused=reducedMotion,hovered=false,control=null;const stop=()=>control?.set(true);
 function show(choice,relative=false){
  const slides=$$('[data-slide]',carousel),dots=$$('[data-slide-to]',carousel);if(!slides.length)return;
  const active=Math.max(slides.findIndex(slide=>!slide.hidden),0);
  const index=((relative?active+choice:choice)+slides.length)%slides.length;
  slides.forEach((slide,i)=>slide.hidden=i!==index);dots.forEach((dot,i)=>dot.setAttribute('aria-pressed',String(i===index)));
 }
 $('.slides',carousel).setAttribute('aria-live','off');
 $('.carousel-prev',carousel).addEventListener('click',()=>{stop();show(-1,true);});$('.carousel-next',carousel).addEventListener('click',()=>{stop();show(1,true);});
 carousel.addEventListener('click',event=>{const button=event.target.closest('[data-slide-to]');if(button){stop();show(Number(button.dataset.slideTo));}});
 carousel.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();stop();show(event.key==='ArrowLeft'?-1:1,true);}});
 if(!reducedMotion){
  control=motionControl('testimonials','carousel-motion',value=>{paused=value;});carousel.append(control.button);
  carousel.addEventListener('pointerenter',event=>{hovered=event.pointerType==='mouse';});carousel.addEventListener('pointerleave',()=>{hovered=false;});
  // Quotes run to 40 words, so each one stays up long enough to read.
  setInterval(()=>{if(!document.hidden&&!paused&&!hovered&&!carousel.contains(document.activeElement))show(1,true);},9000);
 }
});
// A single value at a time; native scroll snapping also supports touch swipes.
$$('.values-carousel').forEach(carousel=>{
 const track=$('.values-track',carousel),slides=$$('[data-value-slide]',carousel),dots=$$('[data-value-to]',carousel);let current=0,scrollFrame=0;
 function active(index){current=(index+slides.length)%slides.length;dots.forEach((dot,i)=>dot.setAttribute('aria-pressed',String(i===current)));}
 function show(index){active(index);track.scrollTo({left:current*track.clientWidth,behavior:reducedMotion?'auto':'smooth'});}
 // Once someone browses the values themselves, they stop advancing.
 let used=false;for(const type of ['click','keydown','touchstart'])carousel.addEventListener(type,()=>{used=true;},{passive:true});
 $('[data-value-prev]',carousel).addEventListener('click',()=>show(current-1));$('[data-value-next]',carousel).addEventListener('click',()=>show(current+1));dots.forEach(dot=>dot.addEventListener('click',()=>show(Number(dot.dataset.valueTo))));
 track.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();show(current+(event.key==='ArrowLeft'?-1:1));}});
 track.addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(track.clientWidth)active(Math.round(track.scrollLeft/track.clientWidth));});},{passive:true});
 if(!reducedMotion)setInterval(()=>{const bounds=carousel.getBoundingClientRect();if(!used&&!document.hidden&&!carousel.matches(':hover')&&!carousel.contains(document.activeElement)&&bounds.bottom>0&&bounds.top<innerHeight)show(current+1);},7000);
});
$$('.process-tabs').forEach(tabs=>{const buttons=$$('[data-step]',tabs);function select(i,focus=false){buttons.forEach((b,j)=>{b.setAttribute('aria-selected',String(j===i));b.tabIndex=j===i?0:-1;$('#'+b.getAttribute('aria-controls')).hidden=j!==i;});if(focus)buttons[i].focus();}buttons.forEach((b,i)=>{b.addEventListener('click',()=>select(i));b.addEventListener('keydown',e=>{let index;if(e.key==='ArrowRight')index=(i+1)%buttons.length;else if(e.key==='ArrowLeft')index=(i-1+buttons.length)%buttons.length;else if(e.key==='Home')index=0;else if(e.key==='End')index=buttons.length-1;else return;e.preventDefault();select(index,true);});});});
const normalizeDirectory=text=>String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const matchesDirectory=(text,query)=>normalizeDirectory(query).split(/\s+/).every(word=>normalizeDirectory(text).includes(word));
const teamSearch=$('#team-search'),teamFilter=$('#team-filter');function filterTeam(){if(!teamSearch||!teamFilter)return;const q=teamSearch.value.trim().toLowerCase(),f=teamFilter.value;let count=0;$$('.full-team-grid .person-card').forEach(card=>{const text=card.dataset.name+' '+card.dataset.role;const group=f==='all'||(f==='board'?card.dataset.group.includes('board'):card.dataset.role.includes(f));const show=matchesDirectory(text,q)&&group;card.hidden=!show;if(show)count++;});$('#team-results').textContent=count+' team member'+(count===1?'':'s');$('.no-results').hidden=count>0;}
teamSearch?.addEventListener('input',filterTeam);teamFilter?.addEventListener('change',filterTeam);
if(teamFilter)document.addEventListener('team-roster-updated',filterTeam);
if(teamFilter){const f=params.get('team');if([...teamFilter.options].some(o=>o.value===f)){teamFilter.value=f;filterTeam();$('#full-team').open=true;}if(location.hash==='#full-team')$('#full-team').open=true;}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-open-dialog]');
 if(button){const dialog=document.getElementById(button.dataset.openDialog);if(dialog&&!dialog.open)dialog.showModal();}
 const close=e.target.closest('dialog [data-close]');if(close)close.closest('dialog').close();
 if(e.target.matches('dialog[open]')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}
});
const viewer=$('#photo-viewer');let photoIndex=0;
function showPhoto(index){const gallery=$$('[data-lightbox]');if(!viewer||!gallery.length)return;photoIndex=(index+gallery.length)%gallery.length;const link=gallery[photoIndex];$('#viewer-image').src=link.href;$('#viewer-image').alt=$('img',link)?.alt||link.dataset.caption;$('#viewer-caption').textContent=link.dataset.caption+' · '+(photoIndex+1)+' / '+gallery.length;}
document.addEventListener('click',event=>{const link=event.target.closest('[data-lightbox]');if(!link||!viewer||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();showPhoto($$('[data-lightbox]').indexOf(link));if(!viewer.open)viewer.showModal();});
$('[data-photo-prev]')?.addEventListener('click',()=>showPhoto(photoIndex-1));$('[data-photo-next]')?.addEventListener('click',()=>showPhoto(photoIndex+1));viewer?.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showPhoto(photoIndex+(e.key==='ArrowLeft'?-1:1));}});
const partnerSearch=$('#partner-search');
if(partnerSearch){const clear=$('[data-clear-partners]'),empty=$('.partner-empty');
 function filterPartners(){const cards=$$('.partner-cloud [data-partner-name]'),q=partnerSearch.value.trim();let count=0;cards.forEach(card=>{const show=matchesDirectory(card.dataset.partnerSearch,q);card.hidden=!show;if(show)count++;});$('#partner-results').textContent=q?count+' of '+cards.length+' organizations':cards.length+' organizations';clear.hidden=!q;empty.hidden=count!==0;}
 function resetPartners(){partnerSearch.value='';filterPartners();partnerSearch.focus();}partnerSearch.addEventListener('input',filterPartners);partnerSearch.addEventListener('keydown',e=>{if(e.key==='Escape')resetPartners();});clear.addEventListener('click',resetPartners);$('[data-reset-partners]').addEventListener('click',resetPartners);document.addEventListener('managed-content-updated',filterPartners);filterPartners();
}
if(!reducedMotion&&'IntersectionObserver'in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(!entry.isIntersecting)return;observer.unobserve(entry.target);const el=entry.target,started=performance.now();function tick(now){const target=Number(el.dataset.count),p=Math.min((now-started)/1800,1);el.textContent=Math.round(target*(1-Math.pow(1-p,3))).toLocaleString('en-US');if(p<1)requestAnimationFrame(tick);}requestAnimationFrame(tick);}),{threshold:.4});$$('[data-count]').forEach(el=>observer.observe(el));const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){reveal.unobserve(entry.target);entry.target.classList.add('section-enter');}}),{threshold:.15});$$('.work-photo-grid,.impact-feature,.chapter-practical,.involved-photo-banner').forEach(el=>reveal.observe(el));}
document.addEventListener('click',async event=>{const button=event.target.closest('[data-copy-email]');if(!button)return;const text=button.dataset.copyEmail,status=$('.copy-status',button.parentElement);try{if(!navigator.clipboard)throw new Error();await navigator.clipboard.writeText(text);status.textContent='Email address copied.';button.dataset.copied='true';button.title='Copied';button.setAttribute('aria-label','Email address copied');clearTimeout(button.copyFeedbackTimer);button.copyFeedbackTimer=setTimeout(()=>{delete button.dataset.copied;button.title='Copy email address';button.setAttribute('aria-label','Copy '+text);},1800);}catch{let input=$('.copy-email-fallback',button.parentElement);if(!input){input=document.createElement('input');input.className='copy-email-fallback';input.readOnly=true;input.setAttribute('aria-label','Email address to copy');button.after(input);}input.value=text;input.focus();input.select();status.textContent='Select and copy the email address above.';}});
// Stagger the figures; let quiet artwork overlap the count after a short lead.
if(!reducedMotion&&'IntersectionObserver' in window){
 const metricObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  const metric=entry.target;metricObserver.unobserve(metric);
  const value=metric.querySelector('[data-metric-count]');
  const prefix=value.dataset.prefix||'',suffix=value.dataset.suffix||'';
  const start=performance.now()+Number(metric.dataset.metricOrder)*180,duration=2200;
  value.textContent=prefix+'0'+suffix;
  function frame(now){if(now<start){requestAnimationFrame(frame);return;}
   const elapsed=now-start,p=Math.min(elapsed/duration,1);
   metric.classList.add('metric-playing');if(elapsed>=260)metric.classList.add('metric-art-enter');
   value.textContent=prefix+(p===1?Number(value.dataset.metricCount):Math.round(Number(value.dataset.metricCount)*(1-Math.pow(1-p,2)))).toLocaleString('en-US',{maximumFractionDigits:2})+suffix;
   if(p<1)requestAnimationFrame(frame);else metric.classList.add('metric-complete');
  }
  requestAnimationFrame(frame);
 }),{threshold:.55});
 document.querySelectorAll('.metric').forEach((metric,index)=>{metric.dataset.metricOrder=String(index);const value=metric.querySelector('[data-metric-count]');value.textContent=(value.dataset.prefix||'')+'0'+(value.dataset.suffix||'');metric.classList.add('metric-ready');metricObserver.observe(metric);});
}

// Show the contents of a gift, then keep checkout on the nonprofit's Donorbox.
$$('.gift-builder').forEach(builder=>{
 const input=$('#gift-custom',builder),choices=$$('[data-gift-amount]',builder),checkout=$('[data-gift-checkout]',builder),error=$('#gift-amount-error',builder),kits=$('[data-gift-kits]',builder),note=$('[data-gift-note]',builder),supplies=$('.gift-preview-supplies',builder),intervals=$$('[data-gift-interval]',builder);let interval='o';
 function update(){const amount=Number(input.value),valid=input.value.trim()!==''&&validAmount(amount);checkout.setAttribute('aria-disabled',String(!valid));input.setAttribute('aria-invalid',String(!valid));error.textContent=valid?'':'Enter an amount from $1 to $100,000.';choices.forEach(b=>b.setAttribute('aria-pressed',String(valid&&Number(b.dataset.giftAmount)===amount)));if(!valid)return;
  const count=Math.floor((Math.round(amount*100))/(kitPrice*100));kits.textContent=count?count.toLocaleString('en-US')+' kit'+(count===1?'':'s'):'Part of a kit';renderDelivery($('.kit-delivery-visual',builder),count,amount);$('[data-gift-announcement]',builder).textContent='Your gift can provide '+kits.textContent+'.';supplies.hidden=count===0;
  $$('[data-gift-supply]',builder).forEach(el=>{const n=Number(el.dataset.giftSupply)*count;el.textContent=n.toLocaleString('en-US')+' '+(count===1?el.dataset.single:el.dataset.plural.replace('{n}',n.toLocaleString('en-US')));});
  const remainder=Math.round(amount*100)%Math.round(kitPrice*100);note.textContent=count?(remainder?formatGiftMoney(remainder/100)+' also helps fund supplies.':''):formatGiftMoney(amount)+' helps fund school supplies.';note.hidden=!note.textContent;
  const url=new URL(builder.dataset.donationUrl);url.searchParams.set('amount',String(Math.round(amount*100)/100));url.searchParams.set('default_interval',interval);checkout.href=url.href;checkout.textContent='Donate '+formatGiftMoney(amount)+(interval==='m'?' monthly':'');
 }
 document.addEventListener('site-content-updated',event=>{if(event.detail.changed.some(key=>key==='kit_price'||key==='donation_url'))update();});
 intervals.forEach(b=>b.addEventListener('click',()=>{interval=b.dataset.giftInterval;intervals.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));update();}));
 choices.forEach(b=>b.addEventListener('click',()=>{input.value=b.dataset.giftAmount;update();}));input.addEventListener('input',update);checkout.addEventListener('click',e=>{if(checkout.getAttribute('aria-disabled')==='true'){e.preventDefault();input.focus();}});update();
});

// Make a supply request easier to assemble without changing its delivery.
$$('[data-inquiry="supplies"]').forEach(form=>{
 const choices=$$('[name=supplies]',form),students=$('[name=students]',form),date=$('[name=needed]',form),summary=$('[data-request-preview]',form);
 function update(){const selected=choices.filter(c=>c.checked).map(c=>c.value),parts=[];const n=Number(students.value);if(students.value&&n>=1&&n<=100000)parts.push(n.toLocaleString('en-US')+' student'+(n===1?'':'s'));if(selected.length)parts.push(new Intl.ListFormat('en-US',{style:'long',type:'conjunction'}).format(selected));if(date.value){const d=new Date(date.value+'T12:00:00');if(!Number.isNaN(d.getTime()))parts.push('Needed '+d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}));}summary.textContent=parts.length?parts.join(' · '):'Choose the supplies your students need.';}
 $('[data-select-kit]',form).addEventListener('click',()=>{choices.forEach(c=>{if(c.value!=='Other materials')c.checked=true;});update();});$('[data-clear-supplies]',form).addEventListener('click',()=>{choices.forEach(c=>c.checked=false);update();});choices.forEach(c=>c.addEventListener('change',update));students.addEventListener('input',update);date.addEventListener('change',update);form.addEventListener('reset',()=>queueMicrotask(update));update();
});

// Department choices keep the native application field and team context in sync.
$$('.volunteer-choice-controls').forEach(controls=>{
 const form=controls.closest('form'),select=$('[name=interest]',form),buttons=$$('[data-volunteer-team]',controls),panels=$$('[data-volunteer-panel]',form);
 function update(){buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.volunteerTeam===select.value)));panels.forEach(p=>p.hidden=p.dataset.volunteerPanel!==select.value);}
 buttons.forEach(b=>b.addEventListener('click',()=>{select.value=b.dataset.volunteerTeam;update();}));select.addEventListener('change',update);form.addEventListener('reset',()=>queueMicrotask(update));update();
});
// Topic-specific guidance points visitors to the appropriate next step.
$$('.contact-topic-guidance').forEach(guide=>{
 const select=$('[name=interest]',guide.closest('form')),panels=$$('[data-contact-guide]',guide);
 function update(){panels.forEach(p=>p.hidden=p.dataset.contactGuide!==select.value);}
 select.addEventListener('change',update);guide.closest('form').addEventListener('reset',()=>queueMicrotask(update));update();
});

}
initializeSite();

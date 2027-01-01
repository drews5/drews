(()=>{
 const rows=[...document.querySelectorAll('.ledger tbody tr')],body=document.querySelector('.ledger tbody'),count=document.querySelector('.count');
 const find=document.querySelector('#find'),stars=document.querySelector('#stars'),decade=document.querySelector('#decade'),sort=document.querySelector('#sort');
 const plain=text=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const data=rows.map(row=>({row,title:plain(row.dataset.t),year:+row.dataset.y,rating:+row.dataset.r}));
 const params=new URLSearchParams(location.search);
 for(const [control,key] of [[find,'q'],[stars,'stars'],[decade,'decade'],[sort,'sort']])if(params.has(key)){control.value=params.get(key);if(control.selectedIndex===-1)control.selectedIndex=0;}
 const order={new:(a,b)=>b.year-a.year||b.rating-a.rating,high:(a,b)=>b.rating-a.rating||b.year-a.year,low:(a,b)=>a.rating-b.rating||b.year-a.year,az:(a,b)=>a.title.localeCompare(b.title)};
 const update=()=>{
  const words=plain(find.value).split(' ');let shown=0;
  for(const item of data){
   const match=words.every(word=>item.title.includes(word))&&(!stars.value||item.rating===+stars.value)&&(!decade.value||Math.floor(item.year/10)*10===+decade.value);
   item.row.hidden=!match;shown+=match;
  }
  body.append(...[...data].sort(order[sort.value]??order.new).map(item=>item.row));
  count.textContent=shown?`${shown} ${shown===1?'title':'titles'}`:"I haven't rated anything that matches. Try a shorter search or a different star rating.";
  document.querySelector('.ledger').hidden=!shown;
  const next=new URLSearchParams();
  for(const [control,key,blank] of [[find,'q',''],[stars,'stars',''],[decade,'decade',''],[sort,'sort','new']])if(control.value.trim()!==blank)next.set(key,control.value.trim());
  history.replaceState(null,'',location.pathname+(next.size?'?'+next:''));
 };
 for(const control of [find,stars,decade,sort])control.addEventListener('input',update);
 document.querySelector('.tools').addEventListener('submit',event=>event.preventDefault());
 update();
})();

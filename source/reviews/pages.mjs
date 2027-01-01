// Turns the review data into pages. Everything a visitor or a search engine needs is in the HTML.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {build as bundle,transform} from 'esbuild';
import {esc,loadReviews} from './data.mjs';

const SITE='https://drews.click',LETTERBOXD='https://letterboxd.com/drews5/';
const STAR='m12 1.6 3.1 6.9 7.5.8-5.6 5 1.6 7.4L12 17.9l-6.6 3.8L7 14.3l-5.6-5 7.5-.8z';
const num=value=>String(value).replace('.0','');
const stars=rating=>{
 const full=Math.floor(rating),half=rating%1>0;let out='';
 for(let i=0;i<5;i++){
  if(i<full)out+='<svg viewBox="0 0 24 24"><use href="#s"/></svg>';
  else if(i===full&&half)out+='<svg viewBox="0 0 24 24"><use href="#s" class="off"/><use href="#h"/></svg>';
  else out+='<svg viewBox="0 0 24 24"><use href="#s" class="off"/></svg>';
 }
 return `<span class="stars" role="img" aria-label="${num(rating)} out of 5 stars">${out}</span>`;
};
const sprite=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><path id="s" fill="currentColor" d="${STAR}"/><clipPath id="c"><path d="M0 0h12v24H0z"/></clipPath><path id="h" fill="currentColor" clip-path="url(#c)" d="${STAR}"/></defs></svg>`;
const longDate=day=>new Date(day.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-US',{dateStyle:'long',timeZone:'UTC'});
const seed=text=>createHash('sha1').update(text).digest().readUInt32BE(0)%100000;
const clip=(text,max)=>{if(text.length<=max)return text;const cut=text.slice(0,max-1);return cut.slice(0,cut.lastIndexOf(' ')>40?cut.lastIndexOf(' '):max-1)+'…';};
const day=review=>review.seen??review.published.slice(0,10);
const ratio=review=>review.ratio??(review.kind==='theater'?1.6:1.85);
const ld=data=>`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`;
const person={'@type':'Person','@id':SITE+'/about/#drew',name:'Drew',url:SITE+'/about/',sameAs:[LETTERBOXD]};

const reviewSchema=review=>{
 const about=review.kind==='film'
  ?{'@type':'Movie',name:review.title,...(review.year&&{dateCreated:review.released??String(review.year)}),...(review.director&&{director:{'@type':'Person',name:review.director}}),...(review.minutes&&{duration:`PT${review.minutes}M`}),sameAs:[review.slug&&`https://letterboxd.com/film/${review.slug}/`,review.tmdb&&`https://www.themoviedb.org/movie/${review.tmdb}`].filter(Boolean)}
  :{'@type':'TheaterEvent',name:review.title,startDate:review.seen,location:{'@type':'PerformingArtsTheater',name:review.venue,address:review.city??review.venue},...(review.director&&{director:{'@type':'Person',name:review.director}})};
 return {'@type':'Review','@id':SITE+review.path+'#review',url:SITE+review.path,name:`${review.title} review`,itemReviewed:about,author:person,publisher:person,
  datePublished:review.published,...(review.updated&&{dateModified:review.updated}),inLanguage:'en-US',
  reviewRating:{'@type':'Rating',ratingValue:review.rating,bestRating:5,worstRating:0.5},
  abstract:review.quote,reviewBody:[review.quote,...(review.paragraphs??[]),(review.body??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()].filter(Boolean).join('\n\n')};
};
const crumbs=(...trail)=>({'@type':'BreadcrumbList',itemListElement:[['Home','/'],...trail].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:SITE+path}))});

export async function buildReviews(root,out,{offline=false}={}){
 const {ratings,reviews,entries}=await loadReviews(root,{offline});
 const css=(await transform(await readFile(join(root,'source/reviews/site.css'),'utf8'),{loader:'css',minify:true})).code.trim();
 const scripts={};
 for(const name of ['curtain','ledger']){
  const result=await bundle({entryPoints:[join(root,`source/reviews/${name}.js`)],bundle:true,minify:true,write:false,format:'iife',target:'es2020'});
  const code=result.outputFiles[0].text,hash=createHash('sha256').update(code).digest('hex').slice(0,10);
  scripts[name]=`/assets/${name}.js?v=${hash}`;
  await mkdir(join(out,'assets'),{recursive:true});await writeFile(join(out,`assets/${name}.js`),code);
 }
 const art=[{kind:'curtain',width:1600,height:1000,seed:1,out:'assets/art/home.webp',quality:50},{kind:'icon',out:'assets/icon.png'}];
 const sitemap=[];
 const nav=(current)=>`<header class="top"><a class="mark" href="/">drews.click</a><nav class="nav" aria-label="Main">${[['/film/','Film'],['/theater/','Theater'],['/about/','About']].map(([href,text])=>`<a href="${href}"${current===href?' aria-current="page"':''}>${text}</a>`).join('')}</nav></header>`;
 const footer=`<footer><div class="wrap"><a class="mark" href="/">drews.click</a><ul><li><a href="/film/">All ratings</a></li><li><a href="${LETTERBOXD}" rel="me">Letterboxd</a></li><li><a href="/feed.xml">RSS</a></li></ul></div></footer>`;
 async function page(path,{title,description,body,schema,current,share,live=false,script,type='website',modified,index=true,preload=''}){
  const image=share??'home';
  const graph=schema&&ld({'@context':'https://schema.org','@graph':schema});
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
${index?`<link rel="canonical" href="${SITE+path}"><meta name="robots" content="max-image-preview:large">`:'<meta name="robots" content="noindex">'}
<meta name="theme-color" content="${live?'#060f33':'#f1f6fe'}"><meta property="og:type" content="${type}"><meta property="og:site_name" content="drews.click"><meta property="og:title" content="${esc(title.replace(/ \| drews\.click$/,''))}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${SITE+path}"><meta property="og:image" content="${SITE}/assets/share/${image}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(title.replace(/ \| drews\.click$/,''))}"><meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/assets/fonts/ysabeau-latin.woff2" as="font" type="font/woff2" crossorigin>${preload}
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/icon.png"><link rel="alternate" type="application/rss+xml" title="Reviews by Drew" href="/feed.xml">
<script>document.documentElement.classList.add('js')${live?`;if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&innerHeight>420&&'WebGLRenderingContext' in window)document.documentElement.classList.add('live')`:''}</script>
<style>${css}</style>${graph??''}</head><body>${sprite}<a class="skip" href="#main">Skip to the reviews</a>
${live?'':nav(current)}${body}${footer}${script?`<script src="${script}" defer></script>`:''}</body></html>`;
  const file=path.endsWith('/')?join(out,path,'index.html'):join(out,path);
  await mkdir(dirname(file),{recursive:true});await writeFile(file,html);
  if(index)sitemap.push({path,modified});
 }
 const tiers=(items,{level='h2',years=false}={})=>{
  const groups=new Map();
  for(const item of items)groups.set(item.rating,[...(groups.get(item.rating)??[]),item]);
  return [...groups].sort(([a],[b])=>b-a).map(([rating,list])=>`<section class="tier s${rating*2}"><${level}>${stars(rating)}</${level}><ul>${list.map(item=>`<li>${item.path?`<a href="${item.path}">${esc(item.title)}</a>`:esc(item.title)}${years?`<small>${item.year}</small>`:''}</li>`).join('')}</ul></section>`).join('');
 };
 const frame=(review,level='h3')=>`<article class="frame"><div class="screen" style="--ratio:${ratio(review)}"><img src="/assets/art/${review.slug}.webp" alt="" width="1200" height="${Math.round(1200/ratio(review))}" loading="lazy" decoding="async"><blockquote>${esc(review.spoilers?'Spoilers in this one.':clip(review.quote,160))}</blockquote></div><div class="byline"><${level}><a href="${review.path}">${esc(review.title)}</a></${level}>${stars(review.rating)}</div></article>`;
 const films=reviews.filter(review=>review.kind==='film'),shows=reviews.filter(review=>review.kind==='theater');
 const musicals=ratings.filter(item=>item.musical),onStage=ratings.filter(item=>item.stage),fives=ratings.filter(item=>item.rating===5);
 const years=[...new Set(ratings.map(item=>item.year))].filter(year=>ratings.filter(item=>item.year===year).length>=12).sort((a,b)=>b-a);
 const year=years[0],ofYear=ratings.filter(item=>item.year===year),newest=reviews[0]?.published;
 const itemList=(name,items)=>({'@type':'ItemList',name,numberOfItems:items.length,itemListOrder:'https://schema.org/ItemListOrderDescending',itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,item:{'@type':'Movie',name:item.title,dateCreated:String(item.year),...(item.path&&{url:SITE+item.path})}}))});
 const byRating=items=>[...items].sort((a,b)=>b.rating-a.rating||b.year-a.year||a.title.localeCompare(b.title));
 const count=items=>items.length;

 // Home
 const [lead,...rest]=reviews;
 const fact=review=>[review.format&&`Seen in ${review.format.split(',')[0]}`,review.venue].filter(Boolean)[0]??'';
 await page('/',{live:true,title:"Drew's Film and Theater Reviews | drews.click",
  description:`Film and theater reviews by Drew. ${ratings.length} star ratings, every ${year} release I've seen ranked, and movie musicals from best to worst.`,
  modified:newest,script:scripts.curtain,preload:'<link rel="preload" href="/assets/art/home.webp" as="image" media="(prefers-reduced-motion:reduce)">',
  schema:[{'@type':'WebSite','@id':SITE+'/#site',name:'drews.click',alternateName:"Drew's Film and Theater Reviews",url:SITE+'/',inLanguage:'en-US',publisher:person},person,...reviews.slice(0,6).map(reviewSchema)],
  body:`<main id="main"><div class="stage"><div class="hold"><div class="drape">${nav('/')}<div class="hello"><h1><span>Hello! I'm Drew.</span> These are my film and theater reviews.</h1><a class="open-it" href="#newest">Open the curtain</a></div></div>
<section class="lead" id="newest" aria-label="Newest review"><article><blockquote>${esc(lead.spoilers?'Spoilers in this one.':clip(lead.quote,130))}</blockquote><div class="byline"><h2><a href="${lead.path}">${esc(lead.title)}</a></h2>${stars(lead.rating)}<p>${esc(fact(lead))}</p></div></article></section></div></div>
${rest.length?`<section class="latest wrap"><h2 class="head">More reviews</h2><div class="frames">${rest.slice(0,6).map(review=>frame(review)).join('')}</div></section>`:''}
<section class="year wrap"><div class="headrow"><h2 class="head">${year}, best to worst</h2><p>I've rated ${count(ofYear)} releases from ${year}. Here's everything that got four stars or more.</p></div>${tiers(byRating(ofYear.filter(item=>item.rating>=4)),{level:'h3'})}<a class="more" href="/film/${year}/">See all ${count(ofYear)}</a></section>
<section class="house"><div class="wrap"><div class="headrow"><h2 class="head">${shows.length?'Theater':'Musicals on screen'}</h2><p>I've rated ${count(musicals)} movie musicals. These got four and a half stars or more.</p></div>${tiers(byRating(musicals.filter(item=>item.rating>=4.5)),{level:'h3'})}<a class="more" href="/film/musicals/">See every musical I've rated</a></div></section>
<section class="fives"><div class="wrap"><h2 class="head">Five stars. Only ${count(fives)} out of ${ratings.length}.</h2><ul>${fives.map(item=>`<li><span>${item.path?`<a href="${item.path}">${esc(item.title)}</a>`:esc(item.title)}</span><span>${item.year}</span></li>`).join('')}</ul></div></section></main>`});
 art.push({kind:'share',title:"Drew's film and theater reviews",seed:3,out:'assets/share/home.jpg'});

 // One page per review
 for(const [i,review] of reviews.entries()){
  const {slug}=review,s=seed(review.path),r=ratio(review);
  art.push({kind:'curtain',width:1200,height:Math.round(1200/r),seed:s,light:[0.55+(s%7)*0.05,0.24+(s%5)*0.05],out:`assets/art/${slug}.webp`},{kind:'share',title:review.title,rating:review.rating,seed:s,out:`assets/share/${review.kind}-${slug}.jpg`});
  const facts=review.kind==='film'
   ?[['Director',review.director],['Released',review.released?longDate(review.released):review.year],['Length',review.minutes&&`${Math.floor(review.minutes/60)} hr ${review.minutes%60} min`],['Seen in',review.format],['Logged',longDate(day(review))]]
   :[['Venue',[review.venue,review.city].filter(Boolean).join(', ')],['Company',review.company],['Director',review.director],['Seen',longDate(review.seen)],['Published',longDate(review.published)]];
  const text=[...(review.paragraphs??[]).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`),review.body??''].join('');
  const near=ratings.filter(item=>item.rating===review.rating&&item.title!==review.title).sort((a,b)=>Math.abs(a.year-(review.year??2026))-Math.abs(b.year-(review.year??2026))||a.title.localeCompare(b.title)).slice(0,8);
  const section=review.kind==='film'?['Film','/film/']:['Theater','/theater/'];
  const intro=`My review of ${review.title}${review.kind==='film'&&review.year?` (${review.year})`:review.venue?` at ${review.venue}`:''}${review.director?`, directed by ${review.director}`:''}. ${num(review.rating)} out of 5 stars.`;
  await page(review.path,{title:`${clip(review.title,34)}${review.year?` (${review.year})`:''} Review: ${num(review.rating)}/5 | drews.click`,
   description:review.spoilers?intro:clip(`${intro} "${review.quote}"`,158),current:section[1],type:'article',share:`${review.kind}-${slug}`,modified:review.updated??review.published,
   schema:[reviewSchema(review),crumbs(section,[review.title,review.path])],
   body:`<main id="main" class="wrap page"><article class="opened"><div class="opener"><div class="screen" style="--ratio:${r}"><img src="/assets/art/${slug}.webp" alt="" width="1200" height="${Math.round(1200/r)}" fetchpriority="high"><blockquote>${esc(review.spoilers?'Spoilers in this one.':review.quote.length>220?clip(review.quote,220):review.quote)}</blockquote></div></div>
<div class="review"><div><h1>${esc(review.title)}<small>Reviewed by <a href="/about/" rel="author">Drew</a></small></h1><div class="score">${stars(review.rating)}<span>${num(review.rating)} out of 5</span></div></div>
<dl class="facts">${facts.filter(([,value])=>value).map(([name,value])=>`<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${review.link?`<p><a class="more" href="${esc(review.link)}">This review on Letterboxd</a></p>`:''}</div>
${text||review.spoilers||review.quote.length>220?`<div class="prose">${review.spoilers?`<details class="spoiler"><summary>Show the full review (spoilers)</summary><p>${esc(review.quote)}</p>${text}</details>`:(review.quote.length>220?`<p>${esc(review.quote)}</p>`:'')+text}</div>`:''}
</article>
<section class="also"><h2>Also ${num(review.rating)} stars</h2><div class="tier s7" style="display:block"><ul>${near.map(item=>`<li>${item.path?`<a href="${item.path}">${esc(item.title)}</a>`:esc(item.title)}<small>${item.year}</small></li>`).join('')}</ul></div></section>
<nav class="pager" aria-label="More reviews">${reviews[i+1]?`<a href="${reviews[i+1].path}">${esc(reviews[i+1].title)}</a>`:'<a href="/film/">All ratings</a>'}${reviews[i-1]?`<a href="${reviews[i-1].path}">${esc(reviews[i-1].title)}</a>`:''}</nav></main>`});
 }

 // Film: reviews, then the full ledger
 const decades=[...new Set(ratings.map(item=>Math.floor(item.year/10)*10))].sort((a,b)=>b-a),levels=[...new Set(ratings.map(item=>item.rating))].sort((a,b)=>b-a);
 await page('/film/',{title:`Movie Reviews and ${ratings.length} Ratings by Drew | drews.click`,description:`Every movie I've rated, from ${Math.min(...ratings.map(item=>item.year))} to ${Math.max(...ratings.map(item=>item.year))}. Search ${ratings.length} star ratings, filter by decade, and read my film reviews.`,current:'/film/',modified:newest,script:scripts.ledger,
  schema:[{'@type':'CollectionPage',name:'Film ratings and reviews',url:SITE+'/film/',author:person,hasPart:films.map(review=>({'@id':SITE+review.path+'#review'}))},crumbs(['Film','/film/'])],
  body:`<main id="main" class="wrap page"><div class="headrow"><h1>Every film I've rated</h1><p>Lists: ${[...years.map(y=>`<a href="/film/${y}/">${y} ranked</a>`),'<a href="/film/musicals/">movie musicals ranked</a>'].join(', ')}.</p></div>
<form class="tools" role="search"><label class="find" for="find">Title<input id="find" type="search" autocomplete="off" spellcheck="false"></label><label for="stars">Stars<select id="stars"><option value="">Any</option>${levels.map(value=>`<option value="${value}">${num(value)}</option>`).join('')}</select></label><label for="decade">Decade<select id="decade"><option value="">Any</option>${decades.map(value=>`<option value="${value}">${value}s</option>`).join('')}</select></label><label for="sort">Order<select id="sort"><option value="new">Newest release</option><option value="high">Highest rated</option><option value="low">Lowest rated</option><option value="az">A to Z</option></select></label></form>
<p class="count" role="status">${ratings.length} titles</p>
<table class="ledger"><thead><tr><th scope="col">Title</th><th scope="col" class="y">Year</th><th scope="col" class="r">Rating</th></tr></thead><tbody>${ratings.map(item=>`<tr data-t="${esc(item.title)}" data-y="${item.year}" data-r="${item.rating}"><td>${item.path?`<a href="${item.path}">${esc(item.title)}</a>`:esc(item.title)}</td><td class="y">${item.year}</td><td class="r">${stars(item.rating)}</td></tr>`).join('')}</tbody></table>
${films.length?`<section class="reviewed"><h2 class="head">Reviews</h2><div class="frames">${films.slice(0,12).map(review=>frame(review)).join('')}</div></section>`:''}</main>`});

 // Ranked lists
 for(const y of years){
  const list=byRating(ratings.filter(item=>item.year===y)),best=list.filter(item=>item.rating===list[0].rating);
  await page(`/film/${y}/`,{title:`Best Movies of ${y}: ${list.length} Ranked by Stars | drews.click`,description:`${list.length} movies from ${y} ranked by star rating, from ${list[0].title} down to ${list.at(-1).title}. Every rating is mine.`,current:'/film/',modified:newest,share:`list-${y}`,
   schema:[itemList(`${y} movies ranked`,list),crumbs(['Film','/film/'],[`${y} ranked`,`/film/${y}/`])],
   body:`<main id="main" class="wrap page"><div class="headrow"><h1>Movies of ${y}, best to worst</h1><p>All ${list.length} that I've rated. ${best.length===1?`${esc(best[0].title)} is the only one with ${num(best[0].rating)} stars.`:''}</p></div>${tiers(list)}<a class="more" href="/film/">Every film I've rated</a></main>`});
  art.push({kind:'share',title:`Movies of ${y}, best to worst`,seed:y,out:`assets/share/list-${y}.jpg`});
 }
 const ranked=byRating(musicals);
 await page('/film/musicals/',{title:`${ranked.length} Movie Musicals Ranked, Best to Worst | drews.click`,description:`${ranked.length} movie musicals ranked by star rating, from ${ranked[0].title} and ${ranked[1].title} down to ${ranked.at(-1).title}.`,current:'/theater/',modified:newest,share:'list-musicals',
  schema:[itemList('Movie musicals ranked',ranked),crumbs(['Film','/film/'],['Movie musicals ranked','/film/musicals/'])],
  body:`<main id="main" class="wrap page"><div class="headrow"><h1>Movie musicals, best to worst</h1><p>${ranked.length} of them, grouped by the stars I gave each one.</p></div>${tiers(ranked,{years:true})}<a class="more" href="/theater/">Theater</a></main>`});
 art.push({kind:'share',title:'Movie musicals, best to worst',seed:77,out:'assets/share/list-musicals.jpg'});

 // Theater
 await page('/theater/',{title:'Theater Reviews and Musicals Ranked by Drew | drews.click',description:shows.length?`Theater reviews by Drew: ${clip(shows.map(review=>review.title).join(', '),90)}. Plus stage shows on film and ${ranked.length} movie musicals ranked.`:`Theater and musicals, rated by Drew. Stage shows on film, including Hadestown: The Musical, and ${ranked.length} movie musicals ranked.`,current:'/theater/',modified:shows[0]?.published??newest,
  schema:[{'@type':'CollectionPage',name:'Theater reviews',url:SITE+'/theater/',author:person,hasPart:shows.map(review=>({'@id':SITE+review.path+'#review'}))},crumbs(['Theater','/theater/'])],
  body:`<main id="main"><div class="wrap page"><div class="headrow"><h1>Theater</h1>${shows.length?'':"<p>My first review of a live show isn't up yet. Until then, here's what I've rated of theater on film.</p>"}</div>${shows.length?`<div class="frames">${shows.map(review=>frame(review,'h2')).join('')}</div>`:''}
<section${shows.length?' class="also"':''}><h2 class="head">Stage shows on film</h2>${tiers(onStage,{level:'h3',years:true})}</section></div>
<section class="house"><div class="wrap"><div class="headrow"><h2 class="head">Movie musicals</h2></div>${tiers(ranked.filter(item=>item.rating>=4),{level:'h3',years:true})}<a class="more" href="/film/musicals/">See all ${ranked.length}</a></div></section></main>`});

 // About
 const mean=ratings.reduce((sum,item)=>sum+item.rating,0)/ratings.length,most=Math.max(...levels.map(level=>ratings.filter(item=>item.rating===level).length));
 await page('/about/',{title:'About Drew, Film and Theater Reviewer | drews.click',description:`I'm Drew. I review film and theater. See how I rate: ${ratings.length} ratings, an average of ${mean.toFixed(1)} stars, and only ${fives.length} with all five.`,current:'/about/',type:'profile',
  schema:[{'@type':'ProfilePage',url:SITE+'/about/',mainEntity:person},crumbs(['About','/about/'])],
  body:`<main id="main" class="wrap page about"><div><h1>I'm Drew.</h1><div class="prose"><p>I review film and theater here. Every rating and review is mine, and the film ratings match <a href="${LETTERBOXD}" rel="me">my Letterboxd</a>.</p><p>When I post a film review there, it shows up here too.</p></div></div>
<section><h2>How I rate</h2><div class="prose"><p>I use half stars, out of five. My average is ${mean.toFixed(2)} across ${ratings.length} ratings, and ${fives.length} of those got all five.</p></div><ul class="bars">${levels.map(level=>{const n=ratings.filter(item=>item.rating===level).length;return `<li>${stars(level)}<i style="--n:${(n/most).toFixed(3)}">${n}</i></li>`;}).join('')}</ul></section></main>`});

 await page('/404.html',{index:false,title:'Page not found | drews.click',description:'That page is not here.',body:`<script>if(location.pathname.startsWith('/rewrite/'))location.replace('/rewrite/404.html')</script><main id="main" class="wrap page"><div class="headrow"><h1>That page isn't here.</h1><p>The link may be old. <a href="/film/">Search my ratings</a> or go back to <a href="/">the newest reviews</a>.</p></div></main>`});

 await writeFile(join(out,'favicon.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0a1c60"/><path fill="#1b45c4" d="M4 4h5c0 9-1 17-3 24H4zm24 0h-5c0 9 1 17 3 24h2z"/><path fill="#eaf2ff" transform="translate(5.2 5) scale(.9)" d="${STAR}"/></svg>`);
 await writeFile(join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map(({path,modified})=>`<url><loc>${SITE+path}</loc>${modified?`<lastmod>${modified.slice(0,10)}</lastmod>`:''}</url>`).join('\n')}\n</urlset>\n`);
 await writeFile(join(out,'robots.txt'),`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
 await writeFile(join(out,'feed.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Film and theater reviews by Drew</title><link>${SITE}/</link><description>New reviews from drews.click</description><language>en-us</language><atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>${reviews.slice(0,30).map(review=>`<item><title>${esc(`${review.title}: ${num(review.rating)}/5`)}</title><link>${SITE+review.path}</link><guid>${SITE+review.path}</guid><pubDate>${new Date(review.published).toUTCString()}</pubDate><description>${esc(review.spoilers?'This review has spoilers.':review.quote)}</description></item>`).join('')}</channel></rss>\n`);
 await writeFile(join(out,'reviews.json'),JSON.stringify({entries}));
 const drawn=spawnSync('python3',[join(root,'source/reviews/art.py')],{input:JSON.stringify(art.map(job=>({...job,out:join(out,job.out)}))),stdio:['pipe','inherit','inherit']});
 if(drawn.status!==0)throw Error('Review artwork failed to build');
 console.log(`Built ${reviews.length} reviews and ${ratings.length} ratings.`);
 return {ratings,reviews,sitemap};
}

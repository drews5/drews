// Loads everything the review site is built from: Letterboxd, ratings.json and reviews/*.md.
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {marked} from 'marked';

export const FEED='https://letterboxd.com/drews5/rss/';
export const esc=text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const slugify=text=>String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',hellip:'…',mdash:'—',ndash:'–',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
const decode=text=>text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
 if(key[0]!=='#')return entities[key.toLowerCase()]??all;
 const code=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
 return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';
});

/** Parse the member feed. Text comes back plain: no markup from the feed reaches a page. */
export function parseFeed(xml){
 const items=[];
 for(const [,item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)){
  const get=tag=>decode((item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1]??'').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g,'')).trim();
  const link=get('link'),guid=get('guid'),title=get('letterboxd:filmTitle');
  const slug=link.match(/^https:\/\/letterboxd\.com\/[^/]+\/film\/([a-z0-9-]+)\//)?.[1];
  if(!slug||!title)continue; // Lists and anything unfamiliar are skipped.
  const html=(item.match(/<description>\s*<!\[CDATA\[([\s\S]*?)\]\]>/)?.[1]??'');
  let paragraphs=[...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(([,p])=>decode(p.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')).trim()).filter(Boolean);
  const spoilers=/^This review may contain spoilers/i.test(paragraphs[0]??'');
  if(spoilers)paragraphs=paragraphs.slice(1);
  if(!guid.startsWith('letterboxd-review-'))paragraphs=[];
  const published=new Date(get('pubDate'));
  if(Number.isNaN(published.valueOf()))continue;
  const rating=Number(get('letterboxd:memberRating'));
  const seen=get('letterboxd:watchedDate');
  items.push({guid,slug,title,year:Number(get('letterboxd:filmYear'))||null,
   rating:rating>=0.5&&rating<=5?rating:null,seen:/^\d{4}-\d\d-\d\d$/.test(seen)?seen:null,
   published:published.toISOString(),link,tmdb:get('tmdb:movieId').replace(/\D/g,'')||null,spoilers,paragraphs});
 }
 return items;
}

/** The feed holds the 50 newest entries, so older ones come from what was published before. */
export function mergeEntries(feed,previous,limit=50){
 if(!feed.length)return previous;
 const live=new Set(feed.map(item=>item.guid)),oldest=feed.map(item=>item.published).sort()[0];
 const kept=feed.length<limit?[]:previous.filter(item=>!live.has(item.guid)&&item.published<oldest);
 return [...feed,...kept].sort((a,b)=>b.published.localeCompare(a.published));
}

export function parsePost(source,name){
 const match=source.replace(/\r/g,'').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
 if(!match)return {name,problems:['missing the --- details block at the top']};
 const fields={};
 for(const line of match[1].split('\n')){
  const pair=line.match(/^([a-z]+):\s*(.*?)\s*$/i);
  if(pair&&pair[2]&&!pair[2].startsWith('#'))fields[pair[1].toLowerCase()]=pair[2].replace(/^(["'])(.*)\1$/,'$2');
 }
 const text=match[2].replace(/<!--[\s\S]*?-->/g,'').trim();
 const post={name,draft:fields.draft==='true',type:fields.type==='theater'?'theater':'film',fields,text,problems:[]};
 if(fields.rating!==undefined){post.rating=Number(fields.rating);if(!(post.rating>=0.5&&post.rating<=5&&post.rating*2%1===0))post.problems.push('rating must be 0.5 to 5 in half steps');}
 for(const key of ['seen','published'])if(fields[key]&&!/^\d{4}-\d\d-\d\d$/.test(fields[key]))post.problems.push(`${key} must look like 2027-01-31`);
 if(!text)post.problems.push('no review text yet');
 if(!fields.published)post.problems.push('missing published');
 if(post.type==='theater')for(const key of ['title','rating','venue','seen','quote'])if(!fields[key])post.problems.push('missing '+key);
 if(post.type==='film'&&!fields.film&&!(fields.title&&fields.year&&fields.rating))post.problems.push('needs film (the Letterboxd slug), or title, year and rating');
 return post;
}

const renderer={html:({text})=>esc(text),image:({text})=>esc(text)};
marked.use({renderer});
export const markdown=text=>marked.parse(text,{async:false}).replace(/<(\/?)h1/g,'<$1h2').replace(/href="(?!https?:|\/|#|mailto:)[^"]*"/g,'');

export async function loadReviews(root,{offline=false,site='https://drews.click'}={}){
 const json=async file=>JSON.parse(await readFile(join(root,file),'utf8'));
 const [ratings,films,snapshot]=await Promise.all([json('source/reviews/ratings.json'),json('source/reviews/films.json'),json('source/reviews/letterboxd.json')]);
 let entries=snapshot;
 if(!offline){
  const load=async url=>{const response=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'drews.click site build'}});if(!response.ok)throw Error(`HTTP ${response.status}`);return response;};
  // A Letterboxd outage must never stop the other projects from publishing.
  try{const saved=await (await load(site+'/reviews.json')).json();if(Array.isArray(saved.entries)&&saved.entries.every(item=>item.guid&&item.slug&&item.published))entries=saved.entries;}catch(error){console.log('No earlier reviews.json; using the saved copy. '+error.message);}
  try{const feed=parseFeed(await (await load(FEED)).text());entries=mergeEntries(feed,entries);console.log(`Letterboxd: ${feed.length} entries.`);}
  catch(error){console.warn('::warning::Letterboxd is unavailable; keeping the last published reviews. '+error.message);}
 }
 const posts=[];
 for(const name of (await readdir(join(root,'reviews'))).sort()){
  if(!name.endsWith('.md')||name.startsWith('_')||name==='README.md')continue;
  const post=parsePost(await readFile(join(root,'reviews',name),'utf8'),name);
  if(post.draft)continue;
  if(post.problems.length){console.warn(`::warning file=reviews/${name}::Not published: ${post.problems.join('; ')}`);continue;}
  posts.push(post);
 }
 return {...assemble({ratings,films,entries,posts}),entries};
}

const key=title=>slugify(title);
export function assemble({ratings,films,entries,posts}){
 const ledger=ratings.map(item=>({...item}));
 const findRating=(title,year)=>{const same=ledger.filter(item=>key(item.title)===key(title));return same.find(item=>item.year===year)??(same.length===1&&(!year||Math.abs(same[0].year-year)<=1)?same[0]:null);};
 const reviews=new Map();
 // Oldest first, so a rewatch replaces the earlier rating and review.
 for(const entry of [...entries].reverse()){
  let row=findRating(entry.title,entry.year);
  if(entry.rating){if(!row){row={title:entry.title,year:entry.year,rating:entry.rating};ledger.push(row);}row.rating=entry.rating;}
  if(!entry.paragraphs.length)continue;
  const review={...films[entry.slug],kind:'film',slug:entry.slug,title:entry.title,year:entry.year,rating:entry.rating,seen:entry.seen,
   published:entry.published,quote:entry.paragraphs[0],paragraphs:entry.paragraphs.slice(1),spoilers:entry.spoilers,link:entry.link.replace(/\/\d+\/$/,'/'),tmdb:entry.tmdb};
  reviews.set('film/'+entry.slug,review);
 }
 for(const post of posts){
  const f=post.fields;
  if(post.type==='theater'){
   const slug=f.slug?slugify(f.slug):slugify(f.title);
   reviews.set('theater/'+slug,{kind:'theater',slug,title:f.title,rating:post.rating,seen:f.seen,published:f.published,venue:f.venue,city:f.city,company:f.company,director:f.director,quote:f.quote,body:markdown(post.text),words:post.text.split(/\s+/).length,spoilers:f.spoilers==='true'});
   continue;
  }
  const slug=f.film?slugify(f.film):slugify(f.title),base=reviews.get('film/'+slug)??{...films[slug],kind:'film',slug};
  const row=findRating(f.title??base.title??'',Number(f.year)||base.year);
  const review={...base,title:f.title??base.title??row?.title,year:Number(f.year)||base.year||row?.year,rating:post.rating??base.rating??row?.rating,seen:f.seen??base.seen,
   director:f.director??base.director,published:base.published??f.published,updated:base.published?f.published:undefined,quote:f.quote??base.quote,body:markdown(post.text),words:post.text.split(/\s+/).length,spoilers:f.spoilers==='true'||!!base.spoilers};
  if(!review.title||!review.rating){console.warn(`::warning file=reviews/${post.name}::Not published: add title, year and rating`);continue;}
  review.quote??=post.text.split('\n')[0];
  if(row)row.rating=review.rating;else ledger.push({title:review.title,year:review.year,rating:review.rating});
  reviews.set('film/'+slug,review);
 }
 const list=[...reviews.values()].map(review=>({...review,path:`/${review.kind==='film'?'film':'theater'}/${review.slug}/`}));
 const day=review=>review.seen??review.published.slice(0,10);
 // Newest first. Same-day reviews: the one with a known screen format leads.
 list.sort((a,b)=>day(b).localeCompare(day(a))||Number(!!b.format)-Number(!!a.format)||b.published.localeCompare(a.published));
 for(const review of list)if(review.kind==='film'){const row=findRating(review.title,review.year);if(row)row.path=review.path;}
 ledger.sort((a,b)=>(b.year??0)-(a.year??0)||b.rating-a.rating||a.title.localeCompare(b.title));
 return {ratings:ledger,reviews:list};
}

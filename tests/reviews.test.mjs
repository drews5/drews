import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseFeed,mergeEntries,parsePost,assemble,markdown} from '../source/reviews/data.mjs';
import {productionHtml,demoRobots} from '../source/lib/production-export.mjs';

const root=resolve(import.meta.dirname,'..'),site=join(process.env.RWIP_TEST_BUILD_ROOT||root,'_site');
const item=({guid='letterboxd-review-1',slug='a-film',title='A Film',year=2020,rating='4.0',body='<p>fine</p>',date='Thu, 31 Dec 2026 19:48:34 +1300'}={})=>`<item> <title>x</title> <link>https://letterboxd.com/drews5/film/${slug}/</link> <guid isPermaLink="false">${guid}</guid> <pubDate>${date}</pubDate> <letterboxd:watchedDate>2026-12-30</letterboxd:watchedDate> <letterboxd:filmTitle>${title}</letterboxd:filmTitle> <letterboxd:filmYear>${year}</letterboxd:filmYear> <letterboxd:memberRating>${rating}</letterboxd:memberRating> <description><![CDATA[ <p><img src="https://a.ltrbxd.com/p.jpg"/></p> ${body} ]]></description> </item>`;

test('feed text is plain, keeps his wording, and drops posters',()=>{
 const [entry]=parseFeed(item({title:'Minions &amp; Monsters',body:'<p>good &amp; <i>loud</i><script>alert(1)</script></p><p>two</p>'}));
 assert.equal(entry.title,'Minions & Monsters');
 assert.deepEqual(entry.paragraphs,['good & loudalert(1)','two']);
 assert.equal(entry.published,'2026-12-31T06:48:34.000Z');
});
test('spoiler notices, unreviewed diary entries and lists',()=>{
 assert.equal(parseFeed(item({body:'<p><em>This review may contain spoilers.</em></p><p>he dies</p>'}))[0].spoilers,true);
 assert.deepEqual(parseFeed(item({guid:'letterboxd-watch-9',body:'<p>Watched on Wednesday</p>'}))[0].paragraphs,[]);
 assert.equal(parseFeed(item().replace('/film/a-film/','/list/mine/')).length,0);
});
test('deleted reviews go away, old ones past the feed limit stay',()=>{
 const at=(guid,published)=>({guid,published,slug:guid,paragraphs:[]});
 const old=at('old','2020-01-01'),gone=at('gone','2026-06-01'),now=at('now','2026-07-01'),first=at('first','2026-01-01');
 assert.deepEqual(mergeEntries([now,first],[old,gone,now],2).map(x=>x.guid),['now','first','old']);
 assert.deepEqual(mergeEntries([now],[old],50).map(x=>x.guid),['now']);
 assert.deepEqual(mergeEntries([],[old]).map(x=>x.guid),['old']);
});
test('a new Letterboxd rating updates the ledger, and same-title films stay separate',()=>{
 const ratings=[{title:'Mean Girls',year:2024,rating:3},{title:'Mean Girls',year:2004,rating:3.5}];
 const entries=parseFeed(item({title:'Mean Girls',slug:'mean-girls',year:2004,rating:'5.0'})+item({guid:'letterboxd-review-2',title:'New One',slug:'new-one',year:2027}));
 const data=assemble({ratings,films:{},entries,posts:[]});
 assert.equal(data.ratings.find(x=>x.year===2004).rating,5);assert.equal(data.ratings.find(x=>x.year===2024).rating,3);
 assert.equal(data.ratings.length,3);assert.equal(data.reviews.length,2);
});
test('theater and long-form posts',()=>{
 const show=parsePost('---\ntype: theater\ntitle: Test Show\nrating: 4.5\nvenue: Test Theatre\nseen: 2026-12-27\npublished: 2027-01-05\nquote: a line\n---\nSome *text*.','x.md');
 assert.deepEqual(show.problems,[]);
 const long=parsePost('---\ntype: film\nfilm: a-film\npublished: 2027-01-05\n---\nLonger text.','y.md');
 const data=assemble({ratings:[{title:'A Film',year:2020,rating:4}],films:{},entries:parseFeed(item()),posts:[show,long]});
 assert.deepEqual(data.reviews.map(x=>x.path).sort(),['/film/a-film/','/theater/test-show/']);
 const film=data.reviews.find(x=>x.kind==='film');assert.equal(film.quote,'fine');assert.match(film.body,/Longer text/);assert.equal(film.updated,'2027-01-05');
 assert(parsePost('---\ntype: theater\ntitle: T\n---\n','z.md').problems.length>=4);
 assert(parsePost('---\ntype: film\ntitle: T\nyear: 2020\nrating: 4.2\npublished: 2027-01-01\n---\nhi','z.md').problems.length);
 assert(!markdown('<script>x</script>').includes('<script'));assert(!markdown('see [a](javascript:x)').includes('javascript:'));
});
test('projects stay off the public pages, and every indexed page is complete',async()=>{
 const sitemap=await readFile(join(site,'sitemap.xml'),'utf8'),urls=[...sitemap.matchAll(/<loc>https:\/\/drews\.click([^<]*)<\/loc>/g)].map(x=>x[1]);
 assert(urls.includes('/')&&urls.includes('/film/')&&urls.includes('/theater/'));
 const titles=new Set(),descriptions=new Set();
 for(const url of urls){
  const html=await readFile(join(site,url,'index.html'),'utf8');
  assert(!/href="\/(?:p|rewrite|cinema|c|canvas|list|emploid|watertown-players)\/|vocalu\.org|beamumn\.org/.test(html),'Project link on '+url);
  assert.equal(html.match(/<h1\b/g)?.length,1,url);assert(!html.includes('noindex'),url);
  assert(html.includes(`<link rel="canonical" href="https://drews.click${url}">`));
  const title=html.match(/<title>(.*?)<\/title>/)[1],description=html.match(/name="description" content="(.*?)"/)[1];
  assert(title.length<=78&&!titles.has(title),title);assert(description.length>=60&&description.length<=190&&!descriptions.has(description),`${url} ${description.length}`);titles.add(title);descriptions.add(description);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];assert(graph.length);
  const share=html.match(/og:image" content="https:\/\/drews\.click([^"]*)"/)[1];await readFile(join(site,share));
 }
 assert(!/\/p\/|rewrite/.test(await readFile(join(site,'robots.txt'),'utf8')));
});
test('every project page is noindex, and the nonprofit export is not',async()=>{
 const visit=async dir=>{for(const entry of await readdir(dir,{withFileTypes:true})){const file=join(dir,entry.name);if(entry.isDirectory())await visit(file);else if(entry.name.endsWith('.html'))assert.match(await readFile(file,'utf8'),/name="robots"[^>]*noindex/,file);}};
 for(const dir of ['p','rewrite','c','canvas','list','emploid','watertown-players','cinema'])await visit(join(site,dir));
 const html=await readFile(join(site,'rewrite/index.html'),'utf8');assert(html.includes('data-demo'));
 assert(!productionHtml(html).includes('noindex'));assert(demoRobots.includes('noindex'));
});

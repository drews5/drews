// npm run review:new -- "Title" [--theater]
import {writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {slugify} from '../source/reviews/data.mjs';
const args=process.argv.slice(2),theater=args.includes('--theater'),title=args.filter(arg=>!arg.startsWith('--')).join(' ').trim();
if(!title){console.error('Add a title: npm run review:new -- "Show title" --theater');process.exit(1);}
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago'}).format(new Date()),slug=slugify(title);
const fields=theater?['type: theater',`title: ${title}`,'rating: ','venue: ','city: ','seen: ']:['type: film',`film: ${slug}`];
const file=join(resolve(import.meta.dirname,'..'),'reviews',slug+'.md');
try{await writeFile(file,`---\n${[...fields,`published: ${today}`,'quote: ','draft: true'].join('\n')}\n---\n\n`,{flag:'wx'});}
catch(error){if(error.code==='EEXIST'){console.error(`reviews/${slug}.md already exists.`);process.exit(1);}throw error;}
console.log(`Created reviews/${slug}.md. Remove "draft: true" when it's ready.`);

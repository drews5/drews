// Builds only the review site into _site/, for quick previews: npm run reviews
import {cp} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {buildReviews} from '../source/reviews/pages.mjs';
const root=resolve(import.meta.dirname,'..'),out=join(root,'_site');
await cp(join(root,'public'),out,{recursive:true});
await buildReviews(root,out,{offline:!!process.env.SKIP_LIVE_CONTENT});

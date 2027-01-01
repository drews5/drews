export const productionOrigin='https://www.therewriteitproject.org';
const demoOrigin='https://drews.click';
// Keeps the drews.click demo out of search. It must never reach the nonprofit's own site.
export const demoRobots='<meta name="robots" content="noindex" data-demo>';

// Run after assigning editor identities so saved edits retain their original keys.
export function productionText(text){
 return text.replaceAll(demoOrigin+'/rewrite',productionOrigin)
  .replaceAll('https://rewrite-it-project.drew5.chatgpt.site',productionOrigin)
  .replaceAll('/rewrite/','/')
  .replaceAll('"/rewrite"','"/"');
}

export function productionHtml(html){
 return productionText(html.replace(/<meta\b[^>]*\bdata-demo\b[^>]*>/g,'')).replace(/<html\b/,'<html data-public-site-origin="'+productionOrigin+'"');
}

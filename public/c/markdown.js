import {Marked} from './vendor/marked.esm.js'

// The answer is untrusted text. Render Markdown, never execute embedded HTML,
// and never load remote images or allow non-web link schemes.
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const parser=new Marked({
  gfm:true,
  breaks:true,
  renderer:{
    html({text}){return escapeHtml(text)},
    link({href,tokens}){
      const label=this.parser.parseInline(tokens)
      try{
        const u=new URL(href)
        if(u.protocol==='https:'||u.protocol==='http:')return '<a href="'+escapeHtml(u.href)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>'
      }catch{}
      return label
    },
    image({text}){return escapeHtml(text||'Image')}
  }
})
export function answerHtml(source){
  return parser.parse(String(source??''))
}

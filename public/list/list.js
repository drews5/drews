const $ = s => document.querySelector(s);
const list = $('ol'), items = [...list.children], sort = $('#sort'), query = $('#query'), category = $('#category');
const filters = [...document.querySelectorAll('[data-group]')];
const copy = $('#copy'), manual = $('#manual'), label = copy.querySelector('span');
let reset;
for (const img of document.images) {
  function fallback() {
    if(img.dataset.backup) {
      img.src = img.dataset.backup;
      delete img.dataset.backup;
    } else img.hidden = true;
  }
  img.onerror = fallback;
  if(img.complete && !img.naturalWidth) fallback();
}
const cats = [...category.options].map(option => {
  const button = document.createElement('button');
  button.textContent = option.value === 'All' ? 'All categories' : option.value;
  button.onclick = () => { category.value = option.value; render(); };
  $('#categories').append(button);
  return button;
});
function render() {
  let count = 0;
  const words = query.value.trim().toLowerCase().split(/\s+/);
  for(const filter of filters) filter.setAttribute('aria-pressed',filter.dataset.group === category.value);
  cats.forEach((b,i) => b.setAttribute('aria-pressed', i === category.selectedIndex));
  category.classList.toggle('active',category.selectedIndex > 0);
  for (const item of items) {
    item.hidden = (category.selectedIndex > 0 && category.value !== item.dataset.category)
      || !words.every(word => item.textContent.toLowerCase().includes(word));
    if(!item.hidden) count++;
  }
  const ordered = [...items];
  if(sort.value !== 'default') ordered.sort((a,b) =>
    a.querySelector('h2').textContent.localeCompare(b.querySelector('h2').textContent)
    * (sort.value === 'reverse' ? -1 : 1));
  list.append(...ordered);
  $('#count').textContent = count + (count === 1 ? ' item' : ' items');
  $('#empty').hidden = !!count;
}
for(const f of filters) f.onclick = () => {category.value=f.dataset.group;query.value="";render()};
$('#reset').onclick = $('#empty button').onclick = () => {
  query.value='';category.selectedIndex=0;render();
};
$('#print').onclick = () => window.print();
for(const mode of ['grid','list']) $('#'+mode).onclick = () => {
  list.classList.toggle('grid', mode === 'grid');
  for(const id of ['grid','list']) $('#'+id).setAttribute('aria-pressed', mode === id);
};
query.oninput = category.onchange = sort.onchange = render;
$('form').onsubmit = e => { e.preventDefault();query.blur();render() };
copy.addEventListener('click', async () => {
  const url = document.querySelector('link[rel="canonical"]').href;
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = 'Copied!';
    manual.hidden = true;
    reset = setTimeout(() => { label.textContent = 'Share list'; }, 2000);
  } catch {
    manual.value = url;
    manual.hidden = false;
    manual.focus();
    manual.select();
  }
});
render();

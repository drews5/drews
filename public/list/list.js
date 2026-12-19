const $ = s => document.querySelector(s);
const list = $('ol'), items = [...list.children], sort = $('#sort'), query = $('#query'), category = $('#category');
const filters = [...document.querySelectorAll('[data-tier]')];
const copy = $('#copy'), manual = $('#manual'), label = copy.querySelector('span');
let tier = 'all', reset;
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
  for(const filter of filters) filter.setAttribute('aria-pressed',filter.dataset.tier === tier);
  cats.forEach((b,i) => b.setAttribute('aria-pressed', i === category.selectedIndex));
  category.classList.toggle('active',category.selectedIndex > 0);
  for (const item of items) {
    const price = Number(item.dataset.price);
    const range = price < 25 ? 'low' : price < 50 ? 'mid' : 'high';
    item.hidden = (price !== 0 && tier !== 'all' && tier !== range)
      || (category.selectedIndex > 0 && category.value !== item.dataset.category)
      || !words.every(word => item.textContent.toLowerCase().includes(word));
    if(!item.hidden) count++;
  }
  items.sort((a,b) => sort.value === 'name' ?
    a.querySelector('h2').textContent.localeCompare(b.querySelector('h2').textContent)
    : (a.dataset.price - b.dataset.price) * (sort.value === 'desc' ? -1 : 1));
  list.append(...items);
  $('#count').textContent = count + (count === 1 ? ' item' : ' items');
  $('#empty').hidden = !!count;
}
for(const f of filters) f.onclick = () => {tier=f.dataset.tier;render()};
$('#reset').onclick = $('#empty button').onclick = () => {
  query.value='';category.selectedIndex=0;tier='all';render();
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

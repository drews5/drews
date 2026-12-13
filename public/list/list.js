const list = document.querySelector('ol');
const items = [...list.children];
const filters = [...document.querySelectorAll('[data-tier]')];
const sort = document.querySelector('select');
const copy = document.querySelector('#copy');
const manual = document.querySelector('#manual');
const label = copy.querySelector('span');
let tier = 'all';
let reset;

function render() {
  let total = 0;
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.tier === tier));
  for (const item of items) {
    const price = Number(item.dataset.price);
    const range = price < 25 ? 'low' : price < 50 ? 'mid' : 'high';
    item.hidden = price !== 0 && tier !== 'all' && tier !== range;
    if (!item.hidden) total++;
  }
  items.sort((a,b) => {
    if (sort.value === 'name') return a.querySelector('h2').textContent.localeCompare(b.querySelector('h2').textContent);
    return (a.dataset.price - b.dataset.price) * (sort.value === 'desc' ? -1 : 1);
  });
  list.append(...items);
  document.querySelector('#count').textContent = tier === 'all' ? total + ' gifts' : total + ' of ' + items.length + ' gifts';
}
for (const filter of filters) filter.addEventListener('click', () => { tier = filter.dataset.tier; render(); });
sort.addEventListener('change', render);
copy.addEventListener('click', async () => {
  const url = document.querySelector('link[rel="canonical"]').href;
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = 'Copied!';
    manual.hidden = true;
    reset = setTimeout(() => { label.textContent = 'Copy link'; }, 2000);
  } catch {
    manual.value = url;
    manual.hidden = false;
    manual.focus();
    manual.select();
  }
});
render();
document.querySelector('.tools').hidden = false;
copy.hidden = false;

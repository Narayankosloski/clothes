const view = document.getElementById('view');
let user = null, tab = 'deck';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const toast = m => { const t = document.getElementById('toast'); t.textContent = m; setTimeout(() => t.textContent = '', 2500); };
const fail = e => { console.error(e); toast('Não deu certo. Verifique a conexão e tente de novo.'); };
const row = (p, extra) => `<div class="row"><img src="${esc(p.image)}" alt=""><div><b>${esc(p.title)}</b><br>${money(p.price)}<br>${extra}</div></div>`;

async function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  document.getElementById('auth').textContent = user ? 'Sair' : 'Entrar';
  if (!user) { view.innerHTML = '<h1>Deslize e leve.</h1><p>Direita você quer, esquerda você passa.</p><button id="start">Entrar para começar</button>'; document.getElementById('start').onclick = login; return; }
  await ({ deck, likes, sell, mine })[tab]();
}

// Fase 2: o deck lê um lote e serve da fila em memória — não relê a cada deslize.
async function deck() {
  const p = await store.next();
  if (tab !== 'deck' || !user) return;
  if (!p) { view.innerHTML = '<h2>Você viu tudo.</h2><p>Volte mais tarde ou anuncie algo seu.</p>'; return; }
  view.innerHTML = `<article class="card swipe"><span class="stamp"></span><img src="${esc(p.image)}" alt="${esc(p.title)}"><div class="info"><h2>${esc(p.title)}</h2><span class="price">${money(p.price)}</span><p>${esc(p.description)}</p></div></article>
  <div class="actions"><button class="no">Passo</button><button class="yes">Quero</button></div>`;
  const card = view.querySelector('.card'), stamp = view.querySelector('.stamp');
  let x0 = null, dx = 0, busy = false;
  const choose = async want => {
    if (busy) return; busy = true;
    card.style.transition = '.25s'; card.style.transform = `translateX(${want ? 130 : -130}%) rotate(${want ? 15 : -15}deg)`;
    try { await store.swipe(p, want); } catch (e) { fail(e); }
    setTimeout(render, 250);
  };
  card.onpointerdown = e => { x0 = e.clientX; card.style.transition = ''; card.setPointerCapture(e.pointerId); };
  card.onpointermove = e => {
    if (x0 === null) return; dx = e.clientX - x0;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
    stamp.textContent = dx > 0 ? 'QUERO' : 'PASSO'; stamp.style.color = dx > 0 ? 'var(--yes)' : 'var(--no)'; stamp.style.opacity = Math.min(Math.abs(dx) / 100, 1);
  };
  card.onpointerup = card.onpointercancel = e => {
    x0 = null;
    if (e.type === 'pointerup' && Math.abs(dx) > 100) choose(dx > 0);
    else { card.style.transition = '.2s'; card.style.transform = ''; stamp.style.opacity = 0; }
    dx = 0;
  };
  view.querySelector('.yes').onclick = () => choose(true);
  view.querySelector('.no').onclick = () => choose(false);
}

// Fase 5: o WhatsApp só aparece aqui, depois do interesse (lido de contacts).
async function likes() {
  const items = await store.liked();
  if (tab !== 'likes' || !user) return;
  view.innerHTML = items.map(p => p.whatsapp
    ? row(p, `<a class="btn yes" target="_blank" rel="noopener" href="https://wa.me/${esc(String(p.whatsapp).replace(/\D/g, ''))}?text=${encodeURIComponent('Oi! Tenho interesse em: ' + p.title)}">Chamar no WhatsApp</a>`)
    : row(p, '<span>Contato indisponível</span>')).join('') || '<p>Nada aqui ainda. Deslize para a direita no que gostar.</p>';
}

async function sell() {
  const myAds = await store.mine();
  if (tab !== 'sell' || !user) return;
  if (myAds.length >= FREE_LIMIT) { view.innerHTML = `<h2>Limite do plano grátis</h2><p>Você tem ${FREE_LIMIT} anúncios. Exclua um para publicar outro.</p>`; return; }
  view.innerHTML = `<form><input name="title" placeholder="O que você está vendendo?" maxlength="80" required><input name="price" type="number" min="0" step="0.01" placeholder="Preço (R$)" required><textarea name="description" placeholder="Estado, detalhes, bairro" maxlength="500"></textarea><input name="whatsapp" inputmode="tel" placeholder="WhatsApp com DDI e DDD: 5541..." pattern="[0-9]{10,15}" required><label>Foto<input name="photo" type="file" accept="image/*" required></label><button>Publicar anúncio</button></form>`;
  view.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button'); btn.disabled = true;
    const title = f.elements.title.value.trim();
    if (!title) { toast('Escreva um título.'); btn.disabled = false; return; }
    try {
      await store.add({ sellerId: user.uid, sellerName: user.name || '', title, price: Number(f.price.value), description: f.description.value.trim(), whatsapp: f.whatsapp.value, image: await shrink(f.photo.files[0]) });
      toast('Anúncio publicado'); tab = 'mine'; render();
    } catch (err) { fail(err); btn.disabled = false; }
  };
}

async function mine() {
  const [products, interests] = await Promise.all([store.mine(), store.interests()]);
  if (tab !== 'mine' || !user) return;
  view.innerHTML = products.map(p => {
    const who = interests.filter(i => i.productId === p.id);
    return row(p, `${who.length} interessado(s) ${esc(who.map(i => i.buyerName).join(', '))}<br><button class="no" data-id="${esc(p.id)}">Excluir</button>`);
  }).join('') || '<p>Você ainda não anunciou nada. Toque em Vender.</p>';
  view.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => {
    if (b.textContent !== 'Confirmar exclusão') { b.textContent = 'Confirmar exclusão'; return; }
    try { await store.remove(b.dataset.id); render(); } catch (e) { fail(e); }
  });
}

// Reduz a foto para caber no banco sem precisar de Storage
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 700 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .75);
}

const themeBtn = document.getElementById('theme'), root = document.documentElement;
function paintTheme() {
  const dark = root.dataset.theme === 'dark';
  themeBtn.textContent = dark ? '☀️' : '🌙';
  themeBtn.setAttribute('aria-label', dark ? 'Usar tema claro' : 'Usar tema escuro');
  document.querySelector('[name=theme-color]').content = dark ? '#140e20' : '#f3f0fa';
}
themeBtn.onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('tema', root.dataset.theme); } catch {}
  paintTheme();
};
paintTheme();
const login = () => store.login().catch(fail);
document.getElementById('auth').onclick = () => user ? store.logout() : login();
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.tab; render().catch(fail); });
store.onUser(u => { user = u; render().catch(fail); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
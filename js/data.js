// Camada de dados: a interface não sabe se é demo ou Firebase.
const demoImg = (e, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${c}"/><text x="200" y="250" font-size="150" text-anchor="middle">${e}</text></svg>`);

function DemoStore() {
  const seed = { user: null, swipes: {}, products: [
    ['Bicicleta aro 29', 650, '🚲', '#bfe3d0'], ['Violão acústico', 280, '🎸', '#f5d0b5'], ['Câmera antiga', 190, '📷', '#cdd3f7']
  ].map((p, i) => ({ id: 'demo' + i, sellerId: 'x', sellerName: 'Vendedor demo', title: p[0], price: p[1], image: demoImg(p[2], p[3]), description: 'Usado, em bom estado.', whatsapp: '5541999999999', rand: Math.random() })) };
  let db = seed;
  try { db = JSON.parse(localStorage.getItem('leva')) || seed; } catch {}
  const save = () => localStorage.setItem('leva', JSON.stringify(db));
  let notify;
  return {
    onUser(f) { notify = f; f(db.user); },
    async login() { db.user = { uid: 'me', name: 'Você (demo)' }; save(); notify(db.user); },
    async logout() { db.user = null; save(); notify(null); },
    // Fase 2: na demo a "fila" é o próprio array; next() não tem custo de rede.
    async next() { return db.products.find(p => p.sellerId !== (db.user && db.user.uid) && !(p.id in db.swipes)) || null; },
    async liked() { return db.products.filter(p => db.swipes[p.id] === true); },
    async mine() { return db.products.filter(p => p.sellerId === (db.user && db.user.uid)); },
    async swipe(p, want) { db.swipes[p.id] = want; save(); },
    async add(p) { db.products.unshift({ ...p, id: 'p' + Date.now(), rand: Math.random() }); save(); },
    async remove(id) { db.products = db.products.filter(p => p.id !== id); delete db.swipes[id]; save(); },
    async interests() { return []; }
  };
}

function FireStore(cfg) {
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), db = firebase.firestore(), FV = firebase.firestore.FieldValue;
  const list = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
  const me = () => auth.currentUser.uid;
  const mySwipes = () => db.collection('users').doc(me()).collection('swipes');
  const BATCH = 10;      // anúncios por lote (fase 2 do plano)
  const MAX_SCAN = 100;  // teto de varredura por sessão do deck

  let queue = [], seen = new Set(), swiped = {}, done = false, scanned = 0;
  function reset() { queue = []; seen = new Set(); swiped = {}; done = false; scanned = 0; }

  // Fase 3: sorteio rand e busca "rand >= sorteio" com volta ao início (completa do começo).
  async function fill() {
    while (scanned < MAX_SCAN && !done) {
      const need = BATCH - queue.length;
      if (need <= 0) break;
      const draw = Math.random();
      const snap = await db.collection('products').where('rand', '>=', draw).orderBy('rand').limit(need).get();
      const docs = [...snap.docs];
      if (docs.length < need) {
        const back = await db.collection('products').where('rand', '<', draw).orderBy('rand').limit(need - docs.length).get();
        docs.push(...back.docs);
      }
      if (!docs.length) { done = true; break; }
      const fresh = docs.filter(d => !seen.has(d.id));
      fresh.forEach(d => seen.add(d.id));
      queue.push(...list(fresh));
      scanned += docs.length;
    }
  }

  // Fase 5: WhatsApp vem de contacts, lido só depois do interesse.
  async function loadContacts(ids) {
    const out = {};
    for (let i = 0; i < ids.length; i += 30) {
      const snap = await db.collection('contacts').where('__name__', 'in', ids.slice(i, i + 30)).get();
      snap.docs.forEach(d => { out[d.id] = d.data(); });
    }
    return out;
  }

  return {
    onUser(f) {
      let last;
      auth.onAuthStateChanged(async u => {
        const user = u && { uid: u.uid, name: u.displayName };
        const changed = !user || !last || user.uid !== last.uid;
        if (changed) {
          reset();
          if (user) { try { swiped = Object.fromEntries((await mySwipes().get()).docs.map(d => [d.id, d.data().want])); } catch (e) { console.error(e); } }
        }
        last = user;
        f(user);
      });
    },
    login: () => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()),
    logout: () => auth.signOut(),
    // Fase 2: serve da fila em memória; só relê quando o lote acaba.
    async next() {
      for (;;) {
        if (!queue.length) {
          if (done) return null;
          await fill();
          if (!queue.length) { if (done || scanned >= MAX_SCAN) return null; continue; }
        }
        const p = queue.shift();
        if (p.sellerId === me() || p.id in swiped) continue;
        return p;
      }
    },
    async swipe(p, want) {
      const b = db.batch(), i = db.collection('interests').doc(p.id + '_' + me());
      b.set(mySwipes().doc(p.id), { want });
      if (want) b.set(i, { productId: p.id, sellerId: p.sellerId, buyerId: me(), buyerName: auth.currentUser.displayName || '' });
      await b.commit();
      swiped[p.id] = want;
    },
    async liked() {
      const ids = Object.keys(swiped).filter(id => swiped[id] === true);
      if (!ids.length) return [];
      const prods = [];
      for (let i = 0; i < ids.length; i += 30) {
        const snap = await db.collection('products').where('__name__', 'in', ids.slice(i, i + 30)).get();
        prods.push(...list(snap));
      }
      const contacts = await loadContacts(ids);
      return prods.map(p => ({ ...p, whatsapp: (contacts[p.id] || {}).whatsapp || '' }));
    },
    async mine() { return list(await db.collection('products').where('sellerId', '==', me()).get()); },
    async add(p) {
      const { whatsapp, ...prod } = p;
      const ref = db.collection('products').doc();
      await ref.set({ ...prod, rand: Math.random(), createdAt: FV.serverTimestamp() });
      await db.collection('contacts').doc(ref.id).set({ productId: ref.id, sellerId: prod.sellerId, whatsapp });
    },
    async remove(id) {
      const b = db.batch();
      b.delete(db.collection('products').doc(id));
      b.delete(db.collection('contacts').doc(id));
      await b.commit();
    },
    async interests() { return list(await db.collection('interests').where('sellerId', '==', me()).get()); }
  };
}
const store = FIREBASE_CONFIG ? FireStore(FIREBASE_CONFIG) : DemoStore();
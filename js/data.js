// Camada de dados: a interface não sabe se é demo ou Firebase.
const demoImg = (e, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${c}"/><text x="200" y="250" font-size="150" text-anchor="middle">${e}</text></svg>`);

function DemoStore() {
  const seed = { user: null, swipes: {}, products: [
    ['Bicicleta aro 29', 650, '🚲', '#bfe3d0'], ['Violão acústico', 280, '🎸', '#f5d0b5'], ['Câmera antiga', 190, '📷', '#cdd3f7']
  ].map((p, i) => ({ id: 'demo' + i, sellerId: 'x', sellerName: 'Vendedor demo', title: p[0], price: p[1], image: demoImg(p[2], p[3]), description: 'Usado, em bom estado.', whatsapp: '5541999999999' })) };
  let db = seed;
  try { db = JSON.parse(localStorage.getItem('leva')) || seed; } catch {}
  const save = () => localStorage.setItem('leva', JSON.stringify(db));
  let notify;
  return {
    onUser(f) { notify = f; f(db.user); },
    async login() { db.user = { uid: 'me', name: 'Você (demo)' }; save(); notify(db.user); },
    async logout() { db.user = null; save(); notify(null); },
    async products() { return db.products; },
    async swipes() { return db.swipes; },
    async swipe(p, want) { db.swipes[p.id] = want; save(); },
    async add(p) { db.products.unshift({ ...p, id: 'p' + Date.now() }); save(); },
    async remove(id) { db.products = db.products.filter(p => p.id !== id); save(); },
    async interests() { return []; }
  };
}

function FireStore(cfg) {
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), db = firebase.firestore();
  const list = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
  const me = () => auth.currentUser.uid;
  const mySwipes = () => db.collection('users').doc(me()).collection('swipes');
  return {
    onUser(f) { auth.onAuthStateChanged(u => f(u && { uid: u.uid, name: u.displayName })); },
    login: () => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()),
    logout: () => auth.signOut(),
    async products() { return list(await db.collection('products').orderBy('createdAt', 'desc').limit(100).get()); },
    async swipes() { return Object.fromEntries((await mySwipes().get()).docs.map(d => [d.id, d.data().want])); },
    async swipe(p, want) {
      const b = db.batch(), i = db.collection('interests').doc(p.id + '_' + me());
      b.set(mySwipes().doc(p.id), { want });
      if (want) b.set(i, { productId: p.id, sellerId: p.sellerId, buyerId: me(), buyerName: auth.currentUser.displayName || '' });
      await b.commit();
    },
    add: p => db.collection('products').add({ ...p, createdAt: firebase.firestore.FieldValue.serverTimestamp() }),
    remove: id => db.collection('products').doc(id).delete(),
    async interests() { return list(await db.collection('interests').where('sellerId', '==', me()).get()); }
  };
}
const store = FIREBASE_CONFIG ? FireStore(FIREBASE_CONFIG) : DemoStore();

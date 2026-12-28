// Testes das regras do Firestore. Exigem o emulador Firebase rodando:
//   firebase emulators:exec --only firestore --project leva-demo "node --test tests/rules.test.js"
const { test, before, after } = require('node:test');
const fs = require('fs');
const path = require('path');
const firebase = require('firebase/compat/app');
require('firebase/compat/firestore');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

const PROJECT = 'leva-demo';
const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
let env;

// createdAt == request.time: usamos o sentinel serverTimestamp() resolvido pelo emulador.
const validProduct = (over = {}) => ({
  sellerId: 'alice', sellerName: 'Alice', title: 'Bicicleta', price: 100,
  description: 'Boa', image: 'data:image/jpeg;base64,AAAA', rand: 0.5,
  createdAt: firebase.firestore.FieldValue.serverTimestamp(), ...over,
});

before(async () => { env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { rules } }); });
after(async () => { await env.cleanup(); });

// Semeia dados sem passar pelas regras (contexto admin).
const seed = fn => env.withSecurityRulesDisabled(ctx => fn(ctx.firestore()));

test('products: criar valido passa; sellerId tem de ser o proprio', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(alice.collection('products').add(validProduct()));
  await assertFails(alice.collection('products').add(validProduct({ sellerId: 'bob' })));
});

test('products: valida todos os campos', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  await assertFails(alice.collection('products').add(validProduct({ title: '' })));
  await assertFails(alice.collection('products').add(validProduct({ title: 'x'.repeat(81) })));
  await assertFails(alice.collection('products').add(validProduct({ price: -1 })));
  await assertFails(alice.collection('products').add(validProduct({ rand: 1.5 })));
  await assertFails(alice.collection('products').add(validProduct({ image: 'data:image/png;base64,AAA' })));
  await assertFails(alice.collection('products').add(validProduct({ whatsapp: '5541' })));
});

test('products: leitura logada; exclusao so do dono', async () => {
  await seed(async db => { await db.doc('products/p1').set(validProduct({ sellerId: 'alice' })); });
  const bob = env.authenticatedContext('bob').firestore();
  await assertSucceeds(bob.doc('products/p1').get());
  await assertFails(bob.doc('products/p1').delete());
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(alice.doc('products/p1').delete());
});

test('contacts: cria so o dono do anuncio; valida whatsapp', async () => {
  await seed(async db => { await db.doc('products/p1').set(validProduct({ sellerId: 'alice' })); });
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(alice.doc('contacts/p1').set({ productId: 'p1', sellerId: 'alice', whatsapp: '5541999990000' }));
  await assertFails(alice.doc('contacts/p1').set({ productId: 'p1', sellerId: 'alice', whatsapp: 'abc' }));
  const bob = env.authenticatedContext('bob').firestore();
  await assertFails(bob.doc('contacts/p1').set({ productId: 'p1', sellerId: 'bob', whatsapp: '5541999990000' }));
});

test('contacts: le vendedor ou quem deu interesse; resto nao', async () => {
  await seed(async db => {
    await db.doc('products/p1').set(validProduct({ sellerId: 'alice' }));
    await db.doc('contacts/p1').set({ productId: 'p1', sellerId: 'alice', whatsapp: '5541999990000' });
    await db.doc('interests/p1_bob').set({ productId: 'p1', sellerId: 'alice', buyerId: 'bob', buyerName: 'Bob' });
  });
  await assertSucceeds(env.authenticatedContext('alice').firestore().doc('contacts/p1').get());
  await assertSucceeds(env.authenticatedContext('bob').firestore().doc('contacts/p1').get());
  await assertFails(env.authenticatedContext('carol').firestore().doc('contacts/p1').get());
});

test('swipes: so o dono le e escreve', async () => {
  const alice = env.authenticatedContext('alice').firestore();
  await assertSucceeds(alice.doc('users/alice/swipes/p1').set({ want: true }));
  await assertFails(alice.doc('users/bob/swipes/p1').set({ want: true }));
  const bob = env.authenticatedContext('bob').firestore();
  await assertFails(bob.doc('users/alice/swipes/p1').get());
});

test('interests: cria valido; id e buyerName validados', async () => {
  await seed(async db => { await db.doc('products/p1').set(validProduct({ sellerId: 'alice' })); });
  const bob = env.authenticatedContext('bob').firestore();
  await assertSucceeds(bob.doc('interests/p1_bob').set({ productId: 'p1', sellerId: 'alice', buyerId: 'bob', buyerName: 'Bob' }));
  await assertFails(bob.doc('interests/p1_bob').set({ productId: 'p1', sellerId: 'alice', buyerId: 'bob', buyerName: 'x'.repeat(81) }));
  await assertFails(bob.doc('interests/wrong').set({ productId: 'p1', sellerId: 'alice', buyerId: 'bob', buyerName: 'Bob' }));
});
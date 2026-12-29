# Leva ou Deixa

🌐 **Site:** https://narayankosloski.github.io/clothes/

Marketplace de deslizar (direita = quero, esquerda = passo). Web/PWA em HTML/CSS/JS puro, sem etapa de build.

## Como rodar
- **Modo demonstração (padrão):** abra `index.html` (ou sirva a pasta). Os dados ficam só neste navegador — `js/config.js` com `FIREBASE_CONFIG = null`.
- **Firebase:** cole a configuração do projeto em `js/config.js` (`FIREBASE_CONFIG`).

## Testes
Dependências de teste em `package.json` (Node).

- **E2E (Playwright, modo demo — não precisa de Firebase):**
  ```
  npm install
  npx playwright install chromium
  npm run test:e2e
  ```
- **Regras do Firestore (precisa do emulador Firebase; use `firebase-tools@13` — as versões mais novas exigem Java 25+, testado com Java 21):**
  ```
  npx -y firebase-tools@13 emulators:exec --only firestore --project leva-demo "node --test tests/rules.test.js"
  ```
  Ou deixe o emulador rodando (`npm run emulators`) e rode `node --test tests/rules.test.js` noutro terminal.

## O que foi aplicado (ver `PLANO.md`)
- **Fase 2 — Leituras:** o deck carrega lote de 10 e serve da fila em memória; não relê a cada deslize (`js/data.js`, `js/app.js`).
- **Fase 3 — Aleatório:** campo `rand` (0–1) em cada anúncio; busca `rand >= sorteio` com volta ao início; regras validam `rand`.
- **Fase 5 — Segurança (parcial):** regras validam todos os campos (título, preço, descrição, nome, imagem, whatsapp); WhatsApp movido para a coleção `contacts`, lida só pelo vendedor ou por quem deu interesse.
- **Fase 1 — Base:** emulador (`firebase.json`), testes E2E (Playwright) e testes das regras (`tests/`).

## Pendente (decisões / escopo novo)
- **Fase 4 — Imagens:** Cloud Storage (exige plano Blaze com cartão) ou coleção `productImages` com imagem comprimida. Decidir.
- **Fase 5 restante:** App Check e limite no servidor exigem console Firebase / Functions (plano Blaze). O limite grátis (`FREE_LIMIT`) continua só no cliente.
- **Fase 6 — Produto:** editar anúncio, categorias, cidade, denúncia, política de privacidade (LGPD).
- **Fase 7 — App:** Capacitor com login Google nativo.
- **Fase 8 — Algoritmo:** registro de visto/quero/passo com categoria e data (com consentimento).

## Observações
- Anúncios criados **antes** do campo `rand` não apareceriam no deck (sem `rand` não casam com a busca). Como nunca houve Firebase de produção, não há dados legados afetados.
- Testar sempre no emulador, não em produção. Não publicar (deploy) sem pedir.
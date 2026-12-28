# Leva ou Deixa: plano para a IA do Cline

## O produto
Marketplace de deslizar (direita = quero, esquerda = passo). Web/PWA agora, app Android/iOS depois.
Dados do vendedor, anúncios e imagens ficam no Firebase. Ordem aleatória agora; algoritmo depois.

## Estado atual
HTML/CSS/JS puro. `js/data.js` (demo e Firebase), `js/app.js` (telas), `firestore.rules`, tema claro/escuro.
Nunca testado no navegador nem com Firebase real.

## Pontos fortes
- Ideia simples de entender; publicar e demonstrar interesse leva poucos toques.
- Poucos arquivos, sem etapa de build; interface separada da camada de dados.
- Modo demonstração; regras de segurança iniciais; texto do usuário é escapado.

## Pontos fracos (em ordem de prioridade)
1. A cada deslize o app relê até 100 anúncios com imagens. No plano grátis (50 mil leituras/dia) são cerca de 500 deslizes por dia somando todos os usuários.
2. Ainda não é aleatório: traz os 100 mais recentes, e os mais antigos nunca aparecem.
3. Imagem em base64 dentro do anúncio: pesa e limita a qualidade.
4. Limite grátis só na tela; regras não validam descrição, WhatsApp, nome nem tamanho da imagem.
5. WhatsApp do vendedor visível a qualquer usuário logado.
6. Sem editar anúncio, filtros, denúncia, moderação, termos/privacidade (LGPD) ou testes.
7. Sem efeito de rede: sem vendedores na mesma cidade, o app fica vazio.

## Fases (uma por vez)
1. **Base:** Git, Firebase Emulator, testes Playwright e testes das regras.
2. **Leituras:** carregar lote de 10, manter fila em memória, não reler a cada deslize.
3. **Aleatório:** campo `rand` (0 a 1); buscar `rand >= sorteio` e completar do início. Atualizar regras.
4. **Imagens:** Cloud Storage (exige plano Blaze, com cartão; criar alerta de orçamento) ou, sem cartão, coleção separada `productImages` com imagem comprimida.
5. **Segurança:** validar todos os campos, App Check, contato só após interesse, limite no servidor.
6. **Produto:** editar anúncio, categorias, cidade, denúncia, política de privacidade.
7. **App:** Capacitor com login Google nativo.
8. **Algoritmo:** registrar visto/quero/passo com categoria e data (com consentimento); começar por pontuação simples por categoria e cidade antes de qualquer IA.

## Regras de trabalho
- Antes de editar, ler os arquivos e propor um plano curto. Um commit por tarefa.
- Manter HTML/CSS/JS puro; mudar de ferramenta só com aprovação.
- Depois de cada mudança: rodar testes, abrir no navegador em 360x740, 412x915 e 1366x768, nos dois temas, com texto longo, lista vazia e sem internet.
- Verificar console sem erros, nada cortado, sem rolagem lateral, botões com 44px ou mais.
- Só dizer que está pronto mostrando o que testou (prints e saída dos testes).
- Nunca publicar (deploy), apagar dados ou afrouxar regras sem perguntar. Testar no emulador, não em produção.

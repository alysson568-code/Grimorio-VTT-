# Grimório VTT

Mesa de RPG virtual em tempo real: chat estilo WhatsApp, fichas de
personagem/NPC, rolagens, especiais por classe e cenários trocados pelo GM.
React + Vite + Firebase Realtime Database + Firebase Authentication
(login anônimo).

## Rodar localmente

```bash
npm install
npm test    # testes da lógica pura e das regras (node --test)
npm run dev
npm run build
```

## Como funciona a sala

- Sala por código na URL: `?room=GRIM01` (dá para trocar tocando no código).
  Códigos antigos continuam válidos, mas são previsíveis — para sala nova,
  use o botão **“Gerar código forte”** no modal da sala.
- Dados em `rooms/<código>` no Realtime Database:
  - `characters/<id>` — fichas endereçáveis (PV/PM/PA por transação);
  - `messages/<id>` — mensagens append-only, leitura das últimas 200
    (botão “Ver mensagens anteriores” amplia);
  - `sceneId`, `gmPinHash`, `schemaVersion: 2`;
  - `presence/<uid>/<sessão>` — quem está online;
  - `deletedCharacters/<id>` — lápide de ficha apagada.
- **Leitura dupla:** salas antigas com `chars`/`msgs` (arrays) continuam
  sendo lidas e mescladas com o formato novo, sem apagar histórico.
  Ao alterar, grava-se só no formato novo. “Limpar tela” grava um marcador
  que esconde as mensagens anteriores na leitura, sem deletar do banco.
- Cada jogador só vê/edita a própria ficha. Fichas antigas usam o
  `ownerId` legado do aparelho; fichas novas usam o `uid` do login anônimo
  (e a ficha legada ganha `ownerUid` na primeira edição do dono).
- A ficha selecionada e o rascunho do chat ficam só no aparelho de cada um.
- Status de conexão é real (`.info/connected`): Online / Offline / Erro.
  Erros de permissão aparecem na tela, sem fingir que sincronizou.

## ⚠️ Implantação no Firebase — ORDEM SEGURA (não inverta)

As regras novas (`database.rules.json`) **exigem login**. Se forem aplicadas
antes de publicar o app novo, o app antigo para de ler/gravar na hora.

1. **Guarde as regras atuais**: no console do Firebase → Realtime Database →
   Regras, copie o conteúdo atual para um arquivo (é o seu rollback).
2. **Ative o login anônimo**: console → Authentication → Sign-in method →
   **Anônimo** → Ativar. (Sem isso, o app novo funciona no modo antigo e
   mostra um aviso amarelo, mas as regras novas bloqueariam todo mundo.)
3. **Publique o app** (push na `main`; a Vercel republica sozinha) e peça
   para todos recarregarem a página.
4. **Teste numa sala nova** (gere um código forte) com **dois aparelhos**:
   criar ficha em cada um, mandar mensagem, rolar, ajustar PV, GM trocar
   cenário, limpar tela, fechar e reabrir. Confira que sincroniza.
5. **Aplique as regras**: console → Realtime Database → Regras → cole o
   conteúdo de `database.rules.json` → Publicar. (Ou, com a Firebase CLI
   logada no projeto: `firebase deploy --only database`.)
6. **Teste de novo** a sala nova e depois a sala de verdade (`GRIM01`):
   abrir, entrar como GM uma vez (migra o PIN antigo para hash), mandar
   mensagem, ajustar PV. Todos precisam estar na versão nova — aba antiga
   aberta não consegue mais gravar depois das regras (é proposital).
7. Se algo quebrar: **rollback** = colar de volta as regras guardadas no
   passo 1 e publicar. Os dados não são apagados pelas regras; voltar as
   regras só reabre o acesso. Para voltar o app, reverta o commit no GitHub
   que a Vercel republica a versão anterior.

## O que as regras protegem (depois do passo 5)

- Leitura/escrita só com login (anônimo conta); ninguém apaga a sala.
- Aba antiga que gravava a sala inteira não sobrescreve os dados novos
  (`schemaVersion: 2` + nós legados `chars`/`msgs` somente leitura).
- Validação de tipos, tamanhos e enums (classe, cor, cenário, atributos
  0–20, PV/PM/PA, nome ≤ 40, mensagem ≤ 500 etc.).
- Mensagens são append-only: ninguém edita nem apaga mensagem dos outros.
- Presença só da própria sessão; `ownerId`/`isNpc` de ficha não mudam;
  PIN do GM, depois de definido, não pode ser trocado pela API.

## ⚠️ Riscos que continuam (seja honesto com a mesa)

Sem Cloud Functions/custom claims, **o PIN do GM é barreira de UX, não
prova criptográfica**: qualquer pessoa logada (login anônimo é grátis) que
souber o código da sala ainda pode ler tudo (inclusive NPCs e o hash do
PIN — PIN curto é quebrável por força bruta), gravar fichas válidas,
trocar o cenário e postar mensagens, inclusive um marcador de “limpar
tela”. As regras limitam o estrago (formato, tamanhos, append-only), mas
não distinguem GM de jogador.

Caminho futuro para proteção de verdade:

1. Login de verdade do GM (Google/e-mail) e gravar `gmUid` na sala;
2. Regras amarrando cenário/NPC/limpar tela/PIN ao `gmUid`, e cada ficha
   ao seu dono (`ownerUid === auth.uid`);
3. Opcional: Cloud Functions para rolagens/PIN no servidor (plano Blaze).

Enquanto isso: código de sala forte, não divulgue o link, e não coloque
dados sensíveis nas fichas ou no chat. Trocar de aparelho ou limpar os
dados do navegador gera um login anônimo novo — a ficha antiga continua
acessível pelo `ownerId` legado naquele aparelho; se perder os dois, o GM
ainda enxerga e edita a ficha.

## Publicar o app

```bash
npm test
npm run build   # conferir que compila
git add -A
git commit -m "Atualiza Grimório VTT"
git push
```

A Vercel detecta o push na branch `main` e republica sozinha.

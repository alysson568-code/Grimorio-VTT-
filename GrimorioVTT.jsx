<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Grimório VTT</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    * { box-sizing: border-box; }
    html, body {
      height: 100%;
      margin: 0;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      background: #0b141a;
      color: #e9edef;
      overflow: hidden;
    }
    .font-diablo { font-family: Georgia, "Times New Roman", serif; }
    .d2-panel {
      background:
        radial-gradient(circle at 50% 0%, rgba(168,125,52,0.14), transparent 55%),
        linear-gradient(180deg, #181410 0%, #0d0b09 100%);
      border: 2px solid #7d6235;
      outline: 1px solid #2b2113;
      box-shadow:
        inset 0 0 0 1px rgba(242,203,121,0.18),
        inset 0 0 28px rgba(0,0,0,0.85),
        0 12px 32px rgba(0,0,0,0.65);
    }
    .d2-slot {
      background: linear-gradient(180deg, #1b1611 0%, #0c0a08 100%);
      border: 1px solid #7d6235;
      box-shadow: inset 0 0 12px rgba(0,0,0,0.9);
    }
    .d2-btn {
      background: linear-gradient(180deg, #4b3818 0%, #24190a 100%);
      border: 1px solid #9e7a3b;
      color: #f5d487;
      box-shadow: inset 0 1px 0 rgba(255,225,150,0.28), 0 2px 6px rgba(0,0,0,0.5);
    }
    .d2-btn:hover { filter: brightness(1.12); }
    .d2-btn-danger {
      background: linear-gradient(180deg, #5a1818 0%, #2a0a0a 100%);
      border: 1px solid #a12c2c;
      color: #ffd7d7;
    }
    .d2-life {
      background: linear-gradient(180deg, #2d0909 0%, #140404 100%);
      border: 1px solid #8c2626;
      box-shadow: inset 0 0 12px rgba(220,38,38,0.3);
    }
    .d2-mana {
      background: linear-gradient(180deg, #0b1c3d 0%, #050c1d 100%);
      border: 1px solid #2b55a8;
      box-shadow: inset 0 0 12px rgba(59,130,246,0.3);
    }
    .wa-bubble-me {
      background: #005c4b;
      border-radius: 12px 2px 12px 12px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.35);
    }
    .wa-bubble-other {
      background: #202c33;
      border-radius: 2px 12px 12px 12px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.35);
    }
    .wa-bubble-roll-me {
      background: #0b4f6c;
      border-radius: 12px 2px 12px 12px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.35);
    }
    .wa-bubble-roll-other {
      background: #1b3140;
      border-radius: 2px 12px 12px 12px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.35);
    }
  </style>
</head>
<body>
  <div id="app" class="h-full w-full"></div>

  <script>
    (function () {
      const CLASSES = ['Guerreiro', 'Ladino', 'Feiticeiro'];
      const PLAYER_AVATARS = ['🧔🏻', '🧔🏼‍♀️', '🧑🏻', '🧑🏿', '👩🏻', '🧔🏻‍♀️', '👩🏿', '👩🏼'];
      const NPC_AVATARS = ['💀', '👹', '🧟‍♀️', '🥷🏼', '🧛🏾'];
      const NPC_COLORS = ['#ef4444', '#a855f7', '#eab308'];
      const PLAYER_COLORS = ['#22c55e', '#38bdf8', '#ec4899', '#14b8a6', '#f97316', '#6366f1'];
      const NAMES = ['Aldric', 'Kael', 'Thorin', 'Dorian', 'Aragorn', 'Garrick', 'Cedric', 'Bram'];

      const SPELLS_BY_CLASS = {
        Guerreiro: [
          { name: 'Golpe Demolidor', cost: 1, effect: 'Impacto pesado que racha a guarda.' },
          { name: 'Grito de Guerra', cost: 2, effect: 'Onda de choque intimidadora.' },
          { name: 'Fúria do Titã', cost: 3, effect: 'Golpe devastador de aço.' }
        ],
        Ladino: [
          { name: 'Flecha Precisa', cost: 1, effect: 'Disparo certeiro à distância.' },
          { name: 'Lâmina das Sombras', cost: 2, effect: 'Ataque furtivo pelas costas.' },
          { name: 'Chuva de Virotes', cost: 3, effect: 'Rajada letal em sequência.' }
        ],
        Feiticeiro: [
          { name: 'Mísseis Arcanos', cost: 1, effect: 'Projéteis mágicos teleguiados.' },
          { name: 'Pulso de Cajado', cost: 2, effect: 'Descarga arcana concentrada.' },
          { name: 'Cataclismo Ígneo', cost: 3, effect: 'Explosão de fogo avassaladora.' }
        ]
      };

      const ACTION_PHRASES = {
        F: [
          'Avança com o peso do corpo e desfere o golpe.',
          'Mira na abertura da guarda e ataca.',
          'Desce a lâmina com um rugido contido.',
          'Investe de ombro baixo buscando quebrar o equilíbrio.'
        ],
        PdF: [
          'Solta o ataque à distância com precisão.',
          'Canaliza o disparo contra o alvo.',
          'Alinha a mira e dispara sem hesitar.',
          'Liberdade de fogo — o projétil corta o ar.'
        ],
        A: [
          'Ergue a defesa e absorve o impacto.',
          'Trava a postura para aparar o golpe.',
          'Coloca o escudo na linha exata do impacto.',
          'Amortece a pancada com o aço.'
        ],
        H: [
          'Desvia no último instante com agilidade.',
          'Gira para fora da linha de ataque.',
          'Salta para trás escapando do alcance.',
          'Finta o ritmo e desliza pelo flanco.'
        ],
        SPELL: [
          'Invoca runas antigas e dispara a técnica.',
          'A mana estala nos dedos ao liberar o feitiço.',
          'O grimório arde em luz enquanto o ataque parte.'
        ],
        D6: [
          'O dado rola sobre a mesa em silêncio.',
          'A sorte decide o próximo lance.',
          'Um giro seco do cubo define o resultado.'
        ]
      };

      const NO_PM_MSGS = [
        'Tenta canalizar mana, mas só resta faísca vazia!',
        'O grimório silencia — não há PM suficiente!'
      ];
      const KO_MSGS = [
        'Caiu de joelhos e desmaiou no campo de batalha!',
        'Sem forças para continuar de pé, desabou inconsciente!'
      ];
      const DEAD_MSGS = [
        'Seu último suspiro ecoou pela masmorra... está morto!',
        'Sucumbiu aos ferimentos fatais.'
      ];
      const REVIVE_MSGS = ['Abriu os olhos com um suspiro e levantou-se!'];
      const ARMOR_BROKEN_MSGS = [
        'As placas estilhaçam e a armadura se parte ao meio!',
        'Um impacto seco racha o aço — a armadura quebrou!'
      ];

      const SCENES = [
        { id: 'castle', name: 'Castelo', icon: '🏰', bg: 'radial-gradient(circle at 50% 12%, rgba(129,140,248,0.18), transparent 55%), #0b141a' },
        { id: 'forest', name: 'Floresta', icon: '🌲', bg: 'radial-gradient(circle at 50% 12%, rgba(34,197,94,0.16), transparent 55%), #091510' },
        { id: 'cave', name: 'Caverna', icon: '🕳️', bg: 'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.16), transparent 60%), #070d14' },
        { id: 'village', name: 'Vila Medieval', icon: '🏘️', bg: 'radial-gradient(circle at 50% 12%, rgba(245,158,11,0.18), transparent 55%), #16100b' },
        { id: 'cemetery', name: 'Cemitério', icon: '🪦', bg: 'radial-gradient(circle at 50% 12%, rgba(148,163,184,0.16), transparent 55%), #0b0e14' }
      ];

      const STORAGE_CHARS = 'grimorio_v2_chars';
      const STORAGE_MSGS = 'grimorio_v2_msgs';
      const STORAGE_SCENE = 'grimorio_v2_scene';

      const d6 = () => Math.floor(Math.random() * 6) + 1;
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const esc = (s) =>
        String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const safeGet = (k, fallback) => {
        try {
          const raw = localStorage.getItem(k);
          return raw ? JSON.parse(raw) : fallback;
        } catch (_) {
          return fallback;
        }
      };

      const safeSet = (k, val) => {
        try {
          localStorage.setItem(k, JSON.stringify(val));
        } catch (_) {}
      };

      const initialChars = () => [
        {
          id: 'c1',
          name: 'Aldric',
          classe: 'Guerreiro',
          avatar: '🧔🏻',
          faceChosen: false,
          color: '#22c55e',
          isNpc: false,
          attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 1 },
          pv: 10, pvMax: 10,
          pm: 5, pmMax: 5,
          pa: 5, paMax: 5
        },
        {
          id: 'npc1',
          name: 'Esqueleto',
          classe: 'Guerreiro',
          avatar: '💀',
          faceChosen: true,
          color: '#ef4444',
          isNpc: true,
          attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 },
          pv: 5, pvMax: 5,
          pm: 0, pmMax: 0,
          pa: 5, paMax: 5
        },
        {
          id: 'npc2',
          name: 'Orc Guerreiro',
          classe: 'Guerreiro',
          avatar: '👹',
          faceChosen: true,
          color: '#a855f7',
          isNpc: true,
          attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 },
          pv: 10, pvMax: 10,
          pm: 0, pmMax: 0,
          pa: 5, paMax: 5
        }
      ];

      const initialMsgs = () => [
        {
          id: 'm1',
          sender: 'Narrador (GM)',
          avatar: '📜',
          isNpc: true,
          kind: 'narrate',
          text: 'As portas do Grimório se abrem. Prepare sua ficha e aguarde a narração.',
          time: nowTime()
        }
      ];

      const state = {
        view: 'chat',
        isGM: false,
        gmMode: 'narrate',
        gmModal: false,
        gmError: '',
        modalOpen: false,
        editingId: null,
        showSpecials: false,
        selectedId: 'c1',
        sceneId: safeGet(STORAGE_SCENE, 'castle'),
        sceneBanner: '',
        chars: safeGet(STORAGE_CHARS, initialChars()),
        msgs: safeGet(STORAGE_MSGS, initialMsgs()),
        draft: '',
        notice: '',
        form: {
          name: '',
          classe: 'Guerreiro',
          avatar: '🧔🏻',
          color: '#22c55e',
          isNpc: false,
          attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 1 }
        }
      };

      const setNotice = (msg) => {
        state.notice = msg;
        clearTimeout(window.__gmNotice);
        window.__gmNotice = setTimeout(() => {
          state.notice = '';
          render();
        }, 2400);
      };

      const showSceneBanner = (text) => {
        state.sceneBanner = text;
        clearTimeout(window.__gmSceneBanner);
        window.__gmSceneBanner = setTimeout(() => {
          state.sceneBanner = '';
          render();
        }, 3000);
      };

      const pushMsg = (m) => {
        state.msgs.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          time: nowTime(),
          ...m
        });
        safeSet(STORAGE_MSGS, state.msgs);
      };

      const visibleList = () => (state.isGM ? state.chars : state.chars.filter((c) => !c.isNpc));

      const currentChar = () => {
        const pool = visibleList();
        return pool.find((c) => c.id === state.selectedId) || pool[0] || null;
      };

      const deleteChar = (id) => {
        if (!state.isGM || !id) return;
        const target = state.chars.find((c) => c.id === id);
        if (!target) return;
        if (!confirm(`Apagar a ficha de "${target.name}"?`)) return;

        state.chars = state.chars.filter((c) => c.id !== id);
        safeSet(STORAGE_CHARS, state.chars);

        if (state.editingId === id) {
          state.editingId = null;
          state.modalOpen = false;
        }
        if (state.selectedId === id) {
          const pool = visibleList();
          state.selectedId = pool[0] ? pool[0].id : '';
        }

        pushMsg({
          sender: 'Narrador (GM)',
          avatar: '🗑️',
          isNpc: true,
          kind: 'narrate',
          text: `Ficha de ${target.name} removida pelo GM.`
        });
        setNotice(`Ficha "${target.name}" apagada.`);
        render();
      };

      const openForm = (asNpc = false, editChar = null) => {
        state.editingId = editChar ? editChar.id : null;
        if (editChar) {
          state.form = {
            name: editChar.name,
            classe: editChar.classe || 'Guerreiro',
            avatar: editChar.avatar || '🧔🏻',
            color: editChar.color || '#22c55e',
            isNpc: !!editChar.isNpc,
            attrs: { ...(editChar.attrs || { F: 1, H: 1, R: 1, A: 1, PdF: 0 }) }
          };
        } else {
          const isNpc = state.isGM ? asNpc : false;
          const classe = pick(CLASSES);
          state.form = {
            name: isNpc ? `${pick(NPC_AVATARS)} Inimigo` : pick(NAMES),
            classe,
            avatar: isNpc ? pick(NPC_AVATARS) : pick(PLAYER_AVATARS),
            color: isNpc ? pick(NPC_COLORS) : pick(PLAYER_COLORS),
            isNpc,
            attrs: classe === 'Guerreiro'
              ? { F: 3, H: 1, R: 2, A: 1, PdF: 1 }
              : classe === 'Ladino'
              ? { F: 1, H: 3, R: 1, A: 1, PdF: 1 }
              : { F: 0, H: 1, R: 1, A: 1, PdF: 3 }
          };
        }
        state.modalOpen = true;
        render();
      };

      const adjustStat = (id, key, delta) => {
        const c = state.chars.find((x) => x.id === id);
        if (!c) return;
        const maxKey = key === 'pv' ? 'pvMax' : key === 'pm' ? 'pmMax' : 'paMax';
        const minVal = key === 'pv' ? -1 : 0;
        const prev = Number(c[key] ?? 0);
        const next = Math.max(minVal, Math.min(Number(c[maxKey] ?? 0), prev + delta));
        c[key] = next;
        safeSet(STORAGE_CHARS, state.chars);

        if (key === 'pv') {
          if (prev > 0 && next === 0) pushMsg({ sender: c.name, avatar: '😵', isNpc: c.isNpc, kind: 'ko', text: pick(KO_MSGS) });
          else if (prev > -1 && next === -1) pushMsg({ sender: c.name, avatar: '💀', isNpc: c.isNpc, kind: 'dead', text: pick(DEAD_MSGS) });
          else if (state.isGM && prev <= -1 && next === 1) pushMsg({ sender: c.name, avatar: '✨', isNpc: c.isNpc, kind: 'revive', text: pick(REVIVE_MSGS) });
        } else if (key === 'pm' && prev > 0 && next === 0) {
          pushMsg({ sender: c.name, avatar: '✨', isNpc: c.isNpc, kind: 'zero', text: pick(NO_PM_MSGS) });
        } else if (key === 'pa' && prev > 0 && next === 0) {
          pushMsg({ sender: c.name, avatar: '🛡️', isNpc: c.isNpc, kind: 'armor', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
        }
        render();
      };

      const performRoll = (cur, key, label, goChat = false) => {
        if (!cur) return;
        const bonus = Number(cur.attrs[key] || 0);
        const r = d6();
        const phrase = pick(ACTION_PHRASES[key] || ['Age com precisão.']);
        if (key === 'A') {
          if (cur.pa <= 0) {
            pushMsg({ sender: cur.name, avatar: '🛡️', isNpc: cur.isNpc, kind: 'armor', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
            if (goChat) state.view = 'chat';
            render();
            return;
          }
          cur.pa = Math.max(0, cur.pa - 1);
          safeSet(STORAGE_CHARS, state.chars);
          if (cur.pa === 0) pushMsg({ sender: cur.name, avatar: '🛡️', isNpc: cur.isNpc, kind: 'armor', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
        }
        if (bonus <= 0) {
          pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: 'zero', text: `${label}: ${phrase} — 0 PONTOS` });
        } else if (r === 1) {
          pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: 'crit', text: `${label}: ${phrase} — 0 PONTOS` });
        } else {
          pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: 'roll', text: `${label}: ${phrase} — ${r + bonus} PONTOS` });
        }
        if (goChat) state.view = 'chat';
        render();
      };

      const render = () => {
        const app = document.getElementById('app');
        if (!app) return;

        try {
          const cur = currentChar();
          const scene = SCENES.find((s) => s.id === state.sceneId) || SCENES[0];
          const list = visibleList();

          app.innerHTML = `
            <div class="flex h-full w-full flex-col overflow-hidden bg-[#0b141a]">
              <div class="z-30 shrink-0 border-b border-amber-300/20 bg-[#202c33]">
                <header class="flex items-center justify-between gap-2 px-3 py-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="font-diablo truncate text-base font-extrabold text-amber-300">✨ Grimório</span>
                    <span class="rounded bg-[#111b21] px-1.5 py-0.5 font-mono text-[10px] text-amber-300">GRIM01</span>
                  </div>
                  <div class="flex shrink-0 items-center gap-1.5">
                    ${state.isGM ? `
                      <button data-act="gmMode" type="button" class="rounded-lg bg-purple-700 px-2 py-1 text-[11px] font-bold">${state.gmMode === 'narrate' ? 'Narrar' : 'Personagem'}</button>
                      <button data-act="clearChat" type="button" class="rounded-lg border border-rose-400/35 bg-[#2a3942] px-2 py-1 text-[11px] font-bold text-rose-300">Limpar</button>
                      <button data-act="gmOff" type="button" class="rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-bold text-slate-950">👑 GM</button>
                    ` : `<button data-act="gmOpen" type="button" class="rounded-lg border border-amber-300/30 bg-[#2a3942] px-2.5 py-1 text-[11px] font-bold text-amber-300">GM</button>`}
                    <button data-act="newChar" type="button" class="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold">+ Ficha</button>
                  </div>
                </header>

                <nav class="flex border-t border-white/10 bg-[#182229]">
                  <button data-act="view" data-v="chat" type="button" class="flex-1 py-2 text-xs font-bold transition ${state.view === 'chat' ? 'border-b-2 border-[#00a884] bg-[#111b21] text-[#00a884]' : 'text-slate-300'}">
                    💬 Chat da Sala
                  </button>
                  <button data-act="view" data-v="sheet" type="button" class="font-diablo flex-1 py-2 text-xs font-bold transition ${state.view === 'sheet' ? 'border-b-2 border-amber-400 bg-[#15110d] text-amber-300' : 'text-slate-300'}">
                    📜 Ficha ${cur ? `(${esc(cur.name)})` : ''}
                  </button>
                </nav>

                ${state.notice ? `<div class="bg-amber-500/20 px-3 py-1 text-center text-[11px] font-semibold text-amber-200">${esc(state.notice)}</div>` : ''}
              </div>

              ${state.view === 'chat' ? `
                ${state.isGM ? `
                  <div class="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-amber-300/15 bg-[#111b21] px-2.5 py-1.5">
                    <button data-act="newNpc" type="button" class="shrink-0 rounded border border-rose-400/35 bg-rose-900/70 px-2 py-0.5 text-[10px] font-bold text-rose-200">+ NPC</button>
                    ${SCENES.map((s) => `
                      <button data-act="scene" data-id="${s.id}" type="button" class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${s.id === scene.id ? 'bg-amber-500 text-slate-950' : 'bg-[#2a3942] text-slate-200'}">${s.icon} ${s.name}</button>
                    `).join('')}
                  </div>
                ` : ''}

                <main style="background:${scene.bg}" class="relative min-h-0 flex-1 overflow-y-auto px-3 py-3">
                  ${state.sceneBanner ? `
                    <div class="sticky top-1 z-20 mx-auto mb-2 w-fit rounded-full border border-amber-300/40 bg-[#182229]/95 px-3.5 py-1 text-center text-[11px] font-bold text-amber-200 shadow">
                      ${esc(state.sceneBanner)}
                    </div>
                  ` : ''}
                  <div class="flex flex-col gap-1.5">
                    ${state.msgs.map((m) => {
                      const isNarrate = m.kind === 'narrate';
                      const isRoll = m.kind === 'roll' || m.kind === 'spell';
                      const isCrit = m.kind === 'crit' || m.kind === 'dead';
                      const isZero = m.kind === 'zero' || m.kind === 'ko' || m.kind === 'armor';
                      const isMe = !isNarrate && cur && m.sender === cur.name;

                      if (isNarrate) {
                        return `
                          <div class="mx-auto my-1 max-w-[88%] rounded-xl border border-amber-300/35 bg-[#1f2c34]/90 px-3 py-1.5 text-center shadow">
                            <div class="text-[10px] font-bold text-amber-300">${m.avatar || '📜'} ${esc(m.sender)}</div>
                            <p class="text-xs text-amber-100">${esc(m.text)}</p>
                            <div class="mt-0.5 text-[9px] text-slate-400">${esc(m.time)}</div>
                          </div>
                        `;
                      }

                      const bubbleClass = isRoll
                        ? (isMe ? 'wa-bubble-roll-me self-end' : 'wa-bubble-roll-other self-start')
                        : (isMe ? 'wa-bubble-me self-end' : 'wa-bubble-other self-start');

                      return `
                        <div class="${bubbleClass} max-w-[82%] px-3 py-1.5 text-[#e9edef]">
                          ${!isMe ? `<div class="text-[11px] font-bold ${isRoll ? 'text-sky-300' : 'text-amber-300'}">${m.avatar || ''} ${esc(m.sender)}</div>` : ''}
                          <p class="break-words text-[13px] leading-snug">${esc(m.text)}</p>
                          ${isCrit ? `<div class="mt-1 rounded bg-red-600/90 px-1.5 py-0.5 text-center text-[10px] font-extrabold text-white">❌ ERRO CRÍTICO</div>` : ''}
                          ${isZero ? `<div class="mt-1 rounded bg-amber-500 px-1.5 py-0.5 text-center text-[10px] font-extrabold text-slate-950">⚠️ ALERTA</div>` : ''}
                          <div class="mt-0.5 text-right text-[10px] text-slate-300/70">${esc(m.time)} ${isMe ? '✓✓' : ''}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </main>

                <div class="sticky bottom-0 z-20 shrink-0 space-y-2 border-t border-white/10 bg-[#182229] px-2.5 py-2">
                  ${cur ? `
                    <div class="flex items-center justify-between gap-2 overflow-x-auto rounded-xl border border-amber-300/20 bg-[#111b21] px-2.5 py-1.5">
                      <span class="shrink-0 text-[11px] font-bold text-amber-300">${cur.avatar} ${esc(cur.name)}</span>
                      <div class="flex shrink-0 items-center gap-2 text-[11px]">
                        <div class="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-1.5 py-0.5">
                          <span class="font-bold text-rose-300">❤️ ${cur.pv}/${cur.pvMax}</span>
                          <button data-act="stat" data-key="pv" data-d="-1" type="button" class="h-5 w-5 rounded bg-rose-900/70 font-bold text-rose-100">-</button>
                          <button data-act="stat" data-key="pv" data-d="1" type="button" class="h-5 w-5 rounded bg-rose-900/70 font-bold text-rose-100">+</button>
                        </div>
                        <div class="flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-950/40 px-1.5 py-0.5">
                          <span class="font-bold text-sky-300">💧 ${cur.pm}/${cur.pmMax}</span>
                          <button data-act="stat" data-key="pm" data-d="-1" type="button" class="h-5 w-5 rounded bg-sky-900/70 font-bold text-sky-100">-</button>
                          <button data-act="stat" data-key="pm" data-d="1" type="button" class="h-5 w-5 rounded bg-sky-900/70 font-bold text-sky-100">+</button>
                        </div>
                        <div class="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-1.5 py-0.5">
                          <span class="font-bold text-emerald-300">🛡️ ${cur.pa}/${cur.paMax}</span>
                          <button data-act="stat" data-key="pa" data-d="-1" type="button" class="h-5 w-5 rounded bg-emerald-900/70 font-bold text-emerald-100">-</button>
                          <button data-act="stat" data-key="pa" data-d="1" type="button" class="h-5 w-5 rounded bg-emerald-900/70 font-bold text-emerald-100">+</button>
                        </div>
                      </div>
                    </div>
                  ` : ''}

                  ${state.showSpecials && cur ? `
                    <div class="grid grid-cols-1 gap-1.5 rounded-xl border border-amber-300/25 bg-[#0f171d] p-2 sm:grid-cols-3">
                      ${(SPELLS_BY_CLASS[cur.classe] || SPELLS_BY_CLASS.Guerreiro).map((sp) => `
                        <button data-act="spell" data-name="${esc(sp.name)}" data-cost="${sp.cost}" data-effect="${esc(sp.effect)}" type="button" ${cur.pm < sp.cost ? 'disabled' : ''} class="rounded-lg border border-white/10 bg-[#202c33] p-2 text-left disabled:opacity-40">
                          <div class="flex items-center justify-between text-xs font-bold text-amber-300">
                            <span>${esc(sp.name)}</span>
                            <span>${sp.cost} PM</span>
                          </div>
                          <div class="mt-0.5 text-[10px] text-slate-300">${esc(sp.effect)}</div>
                        </button>
                      `).join('')}
                    </div>
                  ` : ''}

                  <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button data-act="toggleSpecials" type="button" class="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950">✨ Especial</button>
                    <button data-act="roll" data-label="ATK F" data-key="F" type="button" class="shrink-0 rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-semibold">⚔️ ATK F</button>
                    <button data-act="roll" data-label="PdF" data-key="PdF" type="button" class="shrink-0 rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-semibold">💥 PdF</button>
                    <button data-act="roll" data-label="Def" data-key="A" type="button" class="shrink-0 rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-semibold">🛡️ Def</button>
                    <button data-act="roll" data-label="Esq" data-key="H" type="button" class="shrink-0 rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-semibold">👣 Esq</button>
                    <button data-act="d6" type="button" class="shrink-0 rounded-lg bg-[#2a3942] px-2.5 py-1.5 text-xs font-semibold">🎲 1d6</button>
                  </div>

                  <form id="chatForm" class="flex items-center gap-2">
                    <input id="chatInput" value="${esc(state.draft)}" placeholder="${state.isGM && state.gmMode === 'narrate' ? 'Narrar como GM...' : 'Mensagem...'}" class="min-w-0 flex-1 rounded-full border border-white/10 bg-[#2a3942] px-4 py-2 text-sm text-[#e9edef] outline-none" />
                    <button type="submit" class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-base font-extrabold text-[#111b21] shadow">➤</button>
                  </form>
                </div>
              ` : `
                <main class="font-diablo min-h-0 flex-1 overflow-y-auto bg-[#0c0a08] p-3">
                  <div class="mx-auto max-w-xl space-y-3">
                    <div class="flex flex-wrap items-center gap-1.5">
                      ${state.isGM ? `<button data-act="newNpc" type="button" class="d2-btn-danger rounded px-2.5 py-1 text-xs font-bold">+ NPC</button>` : ''}
                      ${list.map((c) => `
                        <button data-act="select" data-id="${c.id}" type="button" class="${cur && cur.id === c.id ? 'd2-btn' : 'd2-slot text-[#c7b899]'} rounded px-2.5 py-1 text-xs font-bold">
                          ${c.avatar} ${esc(c.name)} ${c.isNpc ? '(NPC)' : ''}
                        </button>
                      `).join('')}
                    </div>

                    ${cur ? `
                      <div class="d2-panel space-y-4 rounded-md p-4 text-[#e6d6b5]">
                        <div class="flex items-center justify-between gap-3 border-b border-[#594626] pb-3">
                          <div class="flex min-w-0 items-center gap-3">
                            <div class="d2-slot flex h-12 w-12 shrink-0 items-center justify-center rounded text-3xl">${cur.avatar}</div>
                            <div class="min-w-0">
                              <h2 class="truncate text-lg font-bold text-[#f5d487]">${esc(cur.name)}</h2>
                              <div class="text-xs text-[#cbb892]">${cur.isNpc ? 'Inimigo / NPC' : esc(cur.classe)}</div>
                            </div>
                          </div>
                          <div class="flex shrink-0 items-center gap-1.5">
                            <button data-act="edit" type="button" class="d2-btn rounded px-3 py-1.5 text-xs font-bold">Editar</button>
                            ${state.isGM ? `<button data-act="deleteChar" data-id="${cur.id}" type="button" class="d2-btn-danger rounded px-3 py-1.5 text-xs font-bold">🗑️ Apagar</button>` : ''}
                          </div>
                        </div>

                        ${(!cur.faceChosen || state.isGM) && !cur.isNpc ? `
                          <div class="space-y-1.5">
                            <div class="text-[11px] uppercase tracking-wider text-[#c99a42]">Escolha seu rosto</div>
                            <div class="flex flex-wrap gap-1.5">
                              ${PLAYER_AVATARS.map((f) => `
                                <button data-act="pickFace" data-face="${f}" type="button" class="rounded border px-2 py-1 text-lg ${cur.avatar === f ? 'border-[#f5d487] bg-[#4b3818]' : 'border-[#4d402c] bg-[#14110e]'}">${f}</button>
                              `).join('')}
                            </div>
                          </div>
                        ` : ''}

                        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div class="d2-life flex items-center justify-between rounded p-2.5">
                            <div>
                              <div class="text-[10px] uppercase tracking-wider text-rose-300">Vida (PV)</div>
                              <div class="text-lg font-bold text-rose-100">${cur.pv} <span class="text-xs opacity-70">/ ${cur.pvMax}</span></div>
                            </div>
                            <div class="flex gap-1">
                              <button data-act="stat" data-key="pv" data-d="-1" type="button" class="rounded border border-rose-700 bg-rose-950 px-2.5 py-1 text-xs font-bold">-</button>
                              <button data-act="stat" data-key="pv" data-d="1" type="button" class="rounded border border-rose-700 bg-rose-950 px-2.5 py-1 text-xs font-bold">+</button>
                            </div>
                          </div>

                          <div class="d2-mana flex items-center justify-between rounded p-2.5">
                            <div>
                              <div class="text-[10px] uppercase tracking-wider text-sky-300">Mana (PM)</div>
                              <div class="text-lg font-bold text-sky-100">${cur.pm} <span class="text-xs opacity-70">/ ${cur.pmMax}</span></div>
                            </div>
                            <div class="flex gap-1">
                              <button data-act="stat" data-key="pm" data-d="-1" type="button" class="rounded border border-sky-700 bg-sky-950 px-2.5 py-1 text-xs font-bold">-</button>
                              <button data-act="stat" data-key="pm" data-d="1" type="button" class="rounded border border-sky-700 bg-sky-950 px-2.5 py-1 text-xs font-bold">+</button>
                            </div>
                          </div>
                        </div>

                        <div class="d2-slot flex items-center justify-between rounded p-2.5">
                          <div>
                            <div class="text-[10px] uppercase tracking-wider text-emerald-300">Armadura (PA)</div>
                            <div class="text-base font-bold text-emerald-100">${cur.pa} <span class="text-xs opacity-70">/ ${cur.paMax}</span></div>
                          </div>
                          <div class="flex gap-1">
                            <button data-act="stat" data-key="pa" data-d="-1" type="button" class="d2-btn rounded px-2.5 py-1 text-xs font-bold">-</button>
                            <button data-act="stat" data-key="pa" data-d="1" type="button" class="d2-btn rounded px-2.5 py-1 text-xs font-bold">+</button>
                          </div>
                        </div>

                        <div>
                          <div class="mb-2 text-[11px] uppercase tracking-wider text-[#c99a42]">Atributos</div>
                          <div class="grid grid-cols-5 gap-2">
                            ${['F', 'H', 'R', 'A', 'PdF'].map((k) => `
                              <div class="d2-slot rounded p-2 text-center">
                                <div class="text-[11px] font-bold text-[#c99a42]">${k}</div>
                                <div class="mt-0.5 text-lg font-bold text-[#f5ebd1]">${cur.attrs[k] || 0}</div>
                              </div>
                            `).join('')}
                          </div>
                        </div>

                        <div class="flex flex-wrap gap-1.5 border-t border-[#594626] pt-3">
                          <button data-act="rollGo" data-label="ATK F" data-key="F" type="button" class="d2-btn rounded px-3 py-1.5 text-xs font-bold">⚔️ Atacar</button>
                          <button data-act="rollGo" data-label="PdF" data-key="PdF" type="button" class="d2-btn rounded px-3 py-1.5 text-xs font-bold">💥 PdF</button>
                          <button data-act="rollGo" data-label="Def" data-key="A" type="button" class="d2-btn rounded px-3 py-1.5 text-xs font-bold">🛡️ Defesa</button>
                          <button data-act="rollGo" data-label="Esq" data-key="H" type="button" class="d2-btn rounded px-3 py-1.5 text-xs font-bold">👣 Esquiva</button>
                        </div>
                      </div>
                    ` : `
                      <div class="d2-panel rounded-md p-6 text-center text-sm text-[#cbb892]">
                        Nenhuma ficha disponível. Clique em <strong>+ Ficha</strong>${state.isGM ? ' ou <strong>+ NPC</strong>' : ''} para criar uma.
                      </div>
                    `}
                  </div>
                </main>
              `}
            </div>

            ${state.gmModal ? `
              <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
                <form id="gmForm" class="d2-panel w-full max-w-xs space-y-3 rounded-lg p-4">
                  <h2 class="font-diablo text-sm font-bold text-amber-300">Entrar como GM</h2>
                  <input id="gmPin" type="password" placeholder="Senha (1987)" class="w-full rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none" />
                  ${state.gmError ? `<p class="text-xs text-rose-400">${esc(state.gmError)}</p>` : ''}
                  <div class="flex justify-end gap-2">
                    <button data-act="gmClose" type="button" class="rounded bg-[#2a2015] px-3 py-1.5 text-xs">Cancelar</button>
                    <button type="submit" class="d2-btn rounded px-4 py-1.5 text-xs font-bold">Entrar</button>
                  </div>
                </form>
              </div>
            ` : ''}

            ${state.modalOpen ? `
              <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
                <form id="charForm" class="d2-panel w-full max-w-sm space-y-3 rounded-lg p-4">
                  <div class="flex items-center justify-between">
                    <h2 class="font-diablo text-sm font-bold text-[#f5d487]">${state.editingId ? 'Editar ficha' : 'Nova ficha'}</h2>
                    <div class="flex items-center gap-2">
                      <button data-act="randomForm" type="button" class="d2-btn rounded px-2 py-0.5 text-xs">🎲 Aleatório</button>
                      <button data-act="closeModal" type="button" class="text-slate-400">✕</button>
                    </div>
                  </div>
                  <input id="fName" value="${esc(state.form.name)}" placeholder="Nome" class="w-full rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none" />
                  <div class="flex items-center justify-between gap-2">
                    <select id="fClass" class="rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none">
                      ${CLASSES.map((cl) => `<option value="${cl}" ${state.form.classe === cl ? 'selected' : ''}>${cl}</option>`).join('')}
                    </select>
                    <div class="flex gap-1">
                      ${(state.form.isNpc ? NPC_COLORS : PLAYER_COLORS).map((col) => `
                        <button data-act="color" data-col="${col}" type="button" style="background:${col}" class="h-6 w-6 rounded-full border-2 ${state.form.color === col ? 'border-white' : 'border-transparent'}"></button>
                      `).join('')}
                    </div>
                  </div>
                  <div class="grid grid-cols-5 gap-1.5">
                    ${['F', 'H', 'R', 'A', 'PdF'].map((k) => `
                      <div class="d2-slot rounded p-1.5 text-center">
                        <div class="text-[10px] font-bold text-[#c99a42]">${k}</div>
                        <div class="mt-1 flex items-center justify-center gap-1">
                          <button data-act="attr" data-k="${k}" data-d="-1" type="button" class="rounded bg-[#2a2015] px-1.5 text-xs">-</button>
                          <span class="text-xs font-bold">${state.form.attrs[k] || 0}</span>
                          <button data-act="attr" data-k="${k}" data-d="1" type="button" class="rounded bg-[#2a2015] px-1.5 text-xs">+</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                  <div class="flex items-center justify-between gap-2 pt-1">
                    ${state.isGM && state.editingId ? `
                      <button data-act="deleteChar" data-id="${state.editingId}" type="button" class="d2-btn-danger rounded px-3 py-1.5 text-xs font-bold">🗑️ Apagar</button>
                    ` : '<span></span>'}
                    <div class="flex gap-2">
                      <button data-act="closeModal" type="button" class="rounded bg-[#2a2015] px-3 py-1.5 text-xs">Cancelar</button>
                      <button type="submit" class="d2-btn rounded px-4 py-1.5 text-xs font-bold">Salvar</button>
                    </div>
                  </div>
                </form>
              </div>
            ` : ''}
          `;

          if (state.view === 'chat') {
            const main = app.querySelector('main');
            if (main) main.scrollTop = main.scrollHeight;
          }
        } catch (err) {
          console.error('Erro ao renderizar Grimório VTT:', err);
          app.innerHTML = `<div class="p-4 text-sm text-rose-300">Erro ao carregar o Grimório VTT: ${esc(err && err.message ? err.message : err)}</div>`;
        }
      };

      const bindEvents = () => {
        const app = document.getElementById('app');
        if (!app || app.dataset.bound === '1') return;
        app.dataset.bound = '1';

        app.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-act]');
          if (!btn) return;
          const act = btn.dataset.act;
          const cur = currentChar();

          if (act === 'view') { state.view = btn.dataset.v; render(); }
          if (act === 'gmOpen') { state.gmError = ''; state.gmModal = true; render(); }
          if (act === 'gmClose') { state.gmModal = false; render(); }
          if (act === 'gmOff') { state.isGM = false; setNotice('Modo GM desativado.'); render(); }
          if (act === 'gmMode') { state.gmMode = state.gmMode === 'narrate' ? 'char' : 'narrate'; render(); }
          if (act === 'deleteChar') { deleteChar(btn.dataset.id); return; }
          if (act === 'scene') {
            state.sceneId = btn.dataset.id;
            safeSet(STORAGE_SCENE, state.sceneId);
            const sc = SCENES.find((s) => s.id === state.sceneId);
            if (sc) showSceneBanner(`${sc.icon} Cenário: ${sc.name}`);
            render();
          }
          if (act === 'clearChat') {
            state.msgs = [{ id: String(Date.now()), sender: 'Narrador (GM)', avatar: '📜', isNpc: true, kind: 'narrate', text: 'Chat limpo pelo GM.', time: nowTime() }];
            safeSet(STORAGE_MSGS, state.msgs);
            setNotice('Chat limpo.');
            render();
          }
          if (act === 'select') { state.selectedId = btn.dataset.id; render(); }
          if (act === 'newChar') openForm(false, null);
          if (act === 'newNpc') openForm(true, null);
          if (act === 'edit' && cur) openForm(cur.isNpc, cur);
          if (act === 'closeModal') { state.modalOpen = false; render(); }
          if (act === 'randomForm') openForm(state.form.isNpc, null);
          if (act === 'color') { state.form.color = btn.dataset.col; render(); }
          if (act === 'attr') {
            const k = btn.dataset.k;
            const d = Number(btn.dataset.d);
            state.form.attrs[k] = Math.max(0, (state.form.attrs[k] || 0) + d);
            render();
          }
          if (act === 'pickFace' && cur) {
            cur.avatar = btn.dataset.face;
            cur.faceChosen = true;
            safeSet(STORAGE_CHARS, state.chars);
            setNotice('Rosto escolhido!');
            render();
          }
          if (act === 'stat' && cur) adjustStat(cur.id, btn.dataset.key, Number(btn.dataset.d));
          if (act === 'toggleSpecials') {
            if (cur && cur.pm <= 0) {
              pushMsg({ sender: cur.name, avatar: '✨', isNpc: cur.isNpc, kind: 'zero', text: pick(NO_PM_MSGS) });
              render();
              return;
            }
            state.showSpecials = !state.showSpecials;
            render();
          }
          if (act === 'spell' && cur) {
            const cost = Number(btn.dataset.cost);
            if (cur.pm < cost) {
              pushMsg({ sender: cur.name, avatar: '✨', isNpc: cur.isNpc, kind: 'zero', text: pick(NO_PM_MSGS) });
              render();
              return;
            }
            cur.pm = Math.max(0, cur.pm - cost);
            safeSet(STORAGE_CHARS, state.chars);
            const dmg = d6() + (cur.attrs.PdF || cur.attrs.F || 1) + cost;
            const phrase = pick(ACTION_PHRASES.SPELL);
            pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: 'spell', text: `✨ ${btn.dataset.name}: ${phrase} (${btn.dataset.effect}) — ${dmg} PONTOS` });
            if (cur.pm === 0) pushMsg({ sender: cur.name, avatar: '✨', isNpc: cur.isNpc, kind: 'zero', text: pick(NO_PM_MSGS) });
            state.showSpecials = false;
            render();
          }
          if (act === 'roll') performRoll(cur, btn.dataset.key, btn.dataset.label, false);
          if (act === 'rollGo') performRoll(cur, btn.dataset.key, btn.dataset.label, true);
          if (act === 'd6' && cur) {
            const r = d6();
            const phrase = pick(ACTION_PHRASES.D6);
            pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: r === 1 ? 'crit' : 'roll', text: `🎲 1d6: ${phrase} — ${r} PONTOS` });
            render();
          }
        });

        app.addEventListener('submit', (e) => {
          e.preventDefault();
          if (e.target.id === 'gmForm') {
            const pin = document.getElementById('gmPin')?.value.trim();
            if (pin === '1987') {
              state.isGM = true;
              state.gmModal = false;
              state.gmError = '';
              setNotice('Modo GM ativado.');
            } else {
              state.gmError = 'Senha incorreta.';
            }
            render();
            return;
          }

          if (e.target.id === 'charForm') {
            const name = (document.getElementById('fName')?.value || '').trim() || 'Herói';
            const classe = document.getElementById('fClass')?.value || 'Guerreiro';
            const pvMax = Math.max(5, (state.form.attrs.R || 1) * 5);
            const pmMax = Math.max(0, (state.form.attrs.PdF || 0) * 5);
            const paMax = Math.max(0, (state.form.attrs.A || 0) * 5);

            if (state.editingId) {
              const c = state.chars.find((x) => x.id === state.editingId);
              if (c) {
                Object.assign(c, { name, classe, color: state.form.color, attrs: { ...state.form.attrs }, pvMax, pmMax, paMax });
                c.pv = Math.min(c.pv, pvMax);
                c.pm = Math.min(c.pm, pmMax);
                c.pa = Math.min(c.pa, paMax);
              }
            } else {
              const id = `c_${Date.now()}`;
              state.chars.push({
                id,
                name,
                classe,
                avatar: state.form.avatar,
                faceChosen: state.form.isNpc,
                color: state.form.color,
                isNpc: state.form.isNpc,
                attrs: { ...state.form.attrs },
                pv: pvMax, pvMax,
                pm: pmMax, pmMax,
                pa: paMax, paMax
              });
              state.selectedId = id;
            }
            safeSet(STORAGE_CHARS, state.chars);
            state.modalOpen = false;
            setNotice('Ficha salva.');
            render();
            return;
          }

          if (e.target.id === 'chatForm') {
            const input = document.getElementById('chatInput');
            const txt = (input?.value || '').trim();
            if (!txt) return;
            if (state.isGM && state.gmMode === 'narrate') {
              pushMsg({ sender: 'Narrador (GM)', avatar: '📜', isNpc: true, kind: 'narrate', text: txt });
            } else {
              const cur = currentChar();
              if (!cur) return;
              pushMsg({ sender: cur.name, avatar: cur.avatar, isNpc: cur.isNpc, kind: 'chat', text: txt });
            }
            state.draft = '';
            render();
          }
        });

        app.addEventListener('input', (e) => {
          if (e.target.id === 'chatInput') state.draft = e.target.value;
        });
      };

      const start = () => {
        bindEvents();
        render();
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
      } else {
        start();
      }
    })();
  </script>
</body>
</html>

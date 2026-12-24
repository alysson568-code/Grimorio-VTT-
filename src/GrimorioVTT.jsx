import React, { useEffect, useMemo, useRef, useState } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, onValue, ref, set } from 'firebase/database';
import { Crown, Dices, Plus, Send, Share2, Trash2, UserPlus, Wifi, X } from 'lucide-react';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC2KPlvqH-ru5OVfmzGNgfhrRC_XlV4SwM',
  authDomain: 'grimorio-vtt-43f2b.firebaseapp.com',
  databaseURL: 'https://grimorio-vtt-43f2b-default-rtdb.firebaseio.com',
  projectId: 'grimorio-vtt-43f2b',
  storageBucket: 'grimorio-vtt-43f2b.firebasestorage.app',
  messagingSenderId: '299426889482',
  appId: '1:299426889482:web:8021232ab58e3f3d2804f3',
};

const CLASSES = ['Guerreiro', 'Cavaleiro', 'Mago'];
const RANKS = {
  Guerreiro: [[12, 'General'], [10, 'Capitão'], [7, 'Sargento'], [5, 'Guarda']],
  Cavaleiro: [[12, 'Grão-Mestre'], [10, 'Paladino'], [7, 'Cavaleiro'], [5, 'Escudeiro']],
  Mago: [[12, 'Arquimago'], [10, 'Mestre Arcano'], [7, 'Adepto'], [5, 'Aprendiz']],
};
const COLORS = ['#22c55e', '#38bdf8', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6'];
const RANDOM_NAMES = ['Aragorn', 'Gandalf', 'Legolas', 'Jon Snow', 'Arya Stark', 'Tyrion', 'Pedro Pevensie', 'Lucy Pevensie', 'Aslan'];
const NPCS = [
  { name: 'Soldado Goblin', attrs: { F: 1, H: 2, R: 1, A: 0, PdF: 1 }, hpMax: 5 },
  { name: 'Guerreiro Goblin', attrs: { F: 2, H: 2, R: 1, A: 1, PdF: 0 }, hpMax: 7 },
  { name: 'Goblin Xamã', attrs: { F: 0, H: 2, R: 1, A: 0, PdF: 2 }, hpMax: 6 },
  { name: 'Soldado Orc', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 9 },
  { name: 'Guerreiro Orc', attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 11 },
  { name: 'General Orc', attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 }, hpMax: 15 },
  { name: 'Guerreiro Esqueleto', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 8 },
  { name: 'Mago do Caos', attrs: { F: 0, H: 2, R: 2, A: 0, PdF: 3 }, hpMax: 9 },
];

const sumA = (a = {}) => Object.values(a).reduce((s, v) => s + (Number(v) || 0), 0);
const getRank = (cls, pts) => (RANKS[cls] || RANKS.Guerreiro).find(([min]) => pts >= min)?.[1] || 'Recruta';
const d6 = () => Math.floor(Math.random() * 6) + 1;
const nowT = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const INIT_CHARS = [
  { id: 'c1', name: 'Aragorn', cls: 'Guerreiro', color: '#22c55e', isNpc: false, attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 }, hp: 10, hpMax: 10 },
  { id: 'npc1', name: 'Soldado Goblin', cls: 'Guerreiro', color: '#ef4444', isNpc: true, attrs: { F: 1, H: 2, R: 1, A: 0, PdF: 1 }, hp: 5, hpMax: 5 },
];

const hasValidConfig =
  !FIREBASE_CONFIG.apiKey.startsWith('COLE_AQUI') &&
  !FIREBASE_CONFIG.appId.startsWith('COLE_AQUI');

function getRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('room') || 'GRIM01').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return raw || 'GRIM01';
  } catch {
    return 'GRIM01';
  }
}

function getPlayerId() {
  try {
    const key = 'grimorio_vtt_player_id';
    let id = localStorage.getItem(key);
    if (!id) {
      id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'p_temp';
  }
}

export default function GrimorioVTT() {
  const [roomCode, setRoomCode] = useState(getRoomFromUrl);
  const [playerId] = useState(getPlayerId);
  const [gm, setGm] = useState(false);
  const [gmPin, setGmPin] = useState('');
  const [gmModal, setGmModal] = useState(false);
  const [gmInput, setGmInput] = useState('');
  const [chars, setChars] = useState(INIT_CHARS);
  const [activeId, setActiveId] = useState('c1');
  const [msgs, setMsgs] = useState([
    { id: 'm0', author: 'Mestre', hpText: 'PV -', rank: 'Mestre', isNpc: true, color: '#ef4444', text: 'Mesa iniciada.', time: nowT() },
  ]);
  const [onlineStatus, setOnlineStatus] = useState(hasValidConfig ? 'conectando' : 'local');
  const [text, setText] = useState('');
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ name: '', cls: 'Guerreiro', color: COLORS[0], attrs: { F: 1, H: 1, R: 1, A: 1, PdF: 0 } });
  const [roomModal, setRoomModal] = useState(false);
  const [roomInput, setRoomInput] = useState('');
  const endRef = useRef(null);
  const skipNextSyncRef = useRef(false);
  const msgsRef = useRef(msgs);
  const joinedRoomRef = useRef('');

  useEffect(() => {
    msgsRef.current = msgs;
  }, [msgs]);

  const dbRef = useMemo(() => {
    if (!hasValidConfig) return null;
    try {
      const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
      const db = getDatabase(app);
      return ref(db, 'rooms/' + roomCode);
    } catch {
      return null;
    }
  }, [roomCode]);

  useEffect(() => {
    const localKey = 'grimorio_vtt_wa_v1_' + roomCode;

    if (!dbRef) {
      setOnlineStatus('local');
      try {
        const s = JSON.parse(localStorage.getItem(localKey) || 'null');
        if (s?.chars?.length) {
          setChars(s.chars);
          setMsgs(s.msgs || []);
          setActiveId(s.activeId || s.chars[0].id);
        }
      } catch {}
      return undefined;
    }

    setOnlineStatus('conectando');
    const unsub = onValue(
      dbRef,
      (snap) => {
        const data = snap.val();
        if (data && Array.isArray(data.chars) && data.chars.length > 0) {
          skipNextSyncRef.current = true;
          setChars(data.chars);
          setMsgs(Array.isArray(data.msgs) ? data.msgs : []);
          if (data.gmPin !== undefined) setGmPin(data.gmPin || '');
          if (data.activeId) setActiveId(data.activeId);

          if (joinedRoomRef.current !== roomCode) {
            joinedRoomRef.current = roomCode;
            const myChar = data.chars.find((c) => !c.isNpc && c.ownerId === playerId);
            const who = myChar ? myChar.name : 'Um aventureiro';
            const joinId = 'join_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
            setMsgs((p) => [
              ...p,
              {
                id: joinId,
                author: 'Sistema',
                hpText: 'Sala ' + roomCode,
                rank: 'Aviso',
                isNpc: true,
                color: '#38bdf8',
                text: who + ' entrou na mesa.',
                time: nowT(),
              },
            ]);
            setTimeout(() => {
              setMsgs((p) => p.filter((m) => m.id !== joinId));
            }, 5000);
            skipNextSyncRef.current = false;
          }
        } else {
          joinedRoomRef.current = roomCode;
          set(dbRef, {
            chars: INIT_CHARS,
            msgs: msgsRef.current,
            activeId,
            gmPin: '',
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        setOnlineStatus('online');
      },
      () => {
        setOnlineStatus('local');
      }
    );

    return () => unsub();
  }, [dbRef, roomCode]);

  useEffect(() => {
    const localKey = 'grimorio_vtt_wa_v1_' + roomCode;
    try {
      localStorage.setItem(localKey, JSON.stringify({ chars, msgs, activeId }));
    } catch {}

    if (dbRef && onlineStatus === 'online') {
      if (skipNextSyncRef.current) {
        skipNextSyncRef.current = false;
      } else {
        set(dbRef, { chars, msgs, activeId, gmPin, updatedAt: Date.now() }).catch(() => {});
      }
    }

    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chars, msgs, activeId, dbRef, onlineStatus, roomCode, gmPin]);

  const visibleChars = useMemo(
    () => (gm ? chars : chars.filter((c) => !c.isNpc && c.ownerId === playerId)),
    [chars, gm, playerId]
  );

  const active = useMemo(
    () => visibleChars.find((c) => c.id === activeId) || visibleChars[0] || null,
    [visibleChars, activeId]
  );
  const activePts = sumA(active?.attrs);
  const activeRank = active?.isNpc ? 'NPC' : getRank(active?.cls, activePts);
  const formPts = sumA(form.attrs);

  const pushMsg = (c, t) =>
    setMsgs((p) => [
      ...p,
      {
        id: String(Date.now()) + Math.random(),
        author: c?.name || 'Mestre',
        hpText: c ? 'PV ' + c.hp + '/' + c.hpMax : 'PV -',
        rank: c?.isNpc ? 'NPC' : getRank(c?.cls, sumA(c?.attrs)),
        isNpc: Boolean(c?.isNpc),
        color: c?.isNpc ? '#ef4444' : c?.color || '#22c55e',
        text: t,
        time: nowT(),
      },
    ]);

  const clearMessages = () => {
    if (!gm) return;
    setMsgs([
      {
        id: 'm_' + Date.now(),
        author: 'Mestre',
        hpText: 'PV -',
        rank: 'Mestre',
        isNpc: true,
        color: '#ef4444',
        text: 'Tela limpa pelo Mestre.',
        time: nowT(),
      },
    ]);
  };

  const rollD6 = () => {
    if (!active) return;
    const r = d6();
    pushMsg(active, 'Rolou 1d6: ' + r + (r === 1 ? ' (erro crítico)' : ''));
  };

  const quickRoll = (label, k) => {
    if (!active) return;
    const r = d6();
    const v = Number(active.attrs?.[k] || 0);
    pushMsg(active, label + ' (1d6+' + v + ') = ' + (r + v) + (r === 1 ? ' (erro crítico)' : ''));
  };

  const hpDelta = (id, d) =>
    setChars((p) => p.map((c) => (c.id === id ? { ...c, hp: Math.max(0, Math.min(c.hpMax, c.hp + d)) } : c)));

  const openNew = () => {
    setEditId(null);
    const used = new Set(chars.filter((c) => !c.isNpc).map((c) => c.color));
    setForm({ name: '', cls: 'Guerreiro', color: COLORS.find((x) => !used.has(x)) || pick(COLORS), attrs: { F: 1, H: 1, R: 1, A: 1, PdF: 0 } });
    setModal(true);
  };

  const randomizeForm = () => {
    const attrs = { F: 0, H: 0, R: 0, A: 0, PdF: 0 };
    const keys = Object.keys(attrs);
    for (let i = 0; i < 5; i += 1) attrs[pick(keys)] += 1;
    const used = new Set(chars.filter((c) => !c.isNpc).map((c) => c.color));
    setForm({ name: pick(RANDOM_NAMES), cls: pick(CLASSES), color: COLORS.find((x) => !used.has(x)) || pick(COLORS), attrs });
  };

  const saveChar = (e) => {
    e.preventDefault();
    if (!editId && formPts > 5) return;
    const hpMax = Math.max(5, (Number(form.attrs.R) || 1) * 5);
    if (editId) {
      setChars((p) => p.map((c) => (c.id === editId ? { ...c, ...form, name: form.name.trim() || 'Herói', hpMax, hp: Math.min(c.hp, hpMax) } : c)));
    } else {
      const nc = { id: 'c_' + Date.now(), ...form, ownerId: playerId, name: form.name.trim() || pick(RANDOM_NAMES), isNpc: false, hp: hpMax, hpMax };
      setChars((p) => [...p, nc]);
      setActiveId(nc.id);
    }
    setModal(false);
  };

  const addNpc = (preset) => {
    if (!gm) return;
    const nc = { id: 'npc_' + Date.now(), name: preset.name, cls: 'Guerreiro', color: '#ef4444', isNpc: true, attrs: preset.attrs, hp: preset.hpMax, hpMax: preset.hpMax };
    setChars((p) => [...p, nc]);
    setActiveId(nc.id);
  };

  const shareWa = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    window.open(
      'https://wa.me/?text=' + encodeURIComponent('Entre na mesa ' + roomCode + ' do Grimório VTT: ' + url.toString()),
      '_blank',
      'noopener,noreferrer'
    );
  };

  const openRoomModal = () => {
    setRoomInput(roomCode);
    setRoomModal(true);
  };

  const submitRoom = (e) => {
    e.preventDefault();
    const clean = (roomInput || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'GRIM01';
    setRoomCode(clean);
    setRoomModal(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const statusClass =
    'inline-flex items-center gap-1 text-[10px] ' +
    (onlineStatus === 'online' ? 'text-emerald-400' : 'text-amber-300');

  const toggleGm = () => {
    if (gm) {
      setGm(false);
      return;
    }
    setGmInput('');
    setGmModal(true);
  };

  const submitGm = (e) => {
    e.preventDefault();
    const typed = gmInput.trim();
    if (!gmPin) {
      if (typed) setGmPin(typed);
      setGm(true);
      setGmModal(false);
      return;
    }
    if (typed === gmPin) {
      setGm(true);
      setGmModal(false);
    }
  };

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0b141a] text-[#e9edef]">
      <header className="flex shrink-0 items-center justify-between gap-2 bg-[#202c33] px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate text-sm font-bold">Grimório VTT</h1>
            <button type="button" onClick={openRoomModal} className="rounded bg-[#2a3942] px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
              {roomCode}
            </button>
            <span className={statusClass}>
              <Wifi className="h-3 w-3" /> {onlineStatus === 'online' ? 'Online' : 'Local'}
            </span>
          </div>
          <p className="truncate text-[11px] text-[#8696a0]">{active ? active.name + ' • ' + activeRank + ' (' + activePts + ' pts)' : 'Mesa'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={openNew} className="rounded-lg bg-[#00a884] px-2 py-1 text-[11px] font-bold text-[#111b21]"><UserPlus className="inline h-3.5 w-3.5" /> Ficha</button>
          <button type="button" onClick={toggleGm} className={'rounded-lg px-2 py-1 text-[11px] font-bold ' + (gm ? 'bg-amber-500 text-slate-950' : 'bg-[#2a3942]')}>
            <Crown className="inline h-3.5 w-3.5" /> {gm ? 'Mestre' : 'Jog.'}
          </button>
          {gm && (
            <button type="button" onClick={clearMessages} className="rounded-lg bg-rose-900/70 p-1.5 text-rose-200" title="Limpar tela">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button type="button" onClick={shareWa} className="rounded-lg bg-[#2a3942] p-1.5" title="WhatsApp"><Share2 className="h-3.5 w-3.5" /></button>
        </div>
      </header>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/5 bg-[#111b21] px-2 py-1.5">
        {visibleChars.length === 0 ? (
          <span className="px-2 py-1 text-[11px] text-[#8696a0]">Toque em "+ Ficha" para criar seu personagem.</span>
        ) : visibleChars.map((c) => (
          <button key={c.id} type="button" onClick={() => setActiveId(c.id)}
            className={'flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ' + (c.id === active?.id ? 'bg-[#2a3942] ring-1 ring-[#00a884]' : 'bg-[#202c33]')}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.isNpc ? '#ef4444' : c.color }} />
            <span>{c.name}</span>
            <span className="text-[#8696a0]">{c.hp}/{c.hpMax}</span>
          </button>
        ))}
      </div>

      {gm && (
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-rose-500/20 bg-rose-950/30 px-2 py-1">
          {NPCS.map((n) => (
            <button key={n.name} type="button" onClick={() => addNpc(n)} className="shrink-0 rounded bg-rose-900/60 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
              <Plus className="inline h-3 w-3" /> {n.name}
            </button>
          ))}
        </div>
      )}

      <main className="flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-3 py-2.5">
        {msgs.map((m) => (
          <div key={m.id} className={'max-w-[85%] rounded-lg px-3 py-1.5 text-sm ' + (m.isNpc ? 'bg-rose-950/70 border border-rose-500/40' : 'ml-auto bg-[#005c4b]')}>
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold" style={{ color: m.isNpc ? '#fca5a5' : m.color }}>
              <span className="truncate">{m.author} ({m.hpText}) • {m.rank}</span>
              <span className="shrink-0 font-normal text-[#8696a0]">{m.time}</span>
            </div>
            <p className="mt-0.5 break-words">{m.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </main>

      {active && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t border-white/5 bg-[#182229] px-3 py-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="font-bold" style={{ color: active.color }}>{active.isNpc ? 'NPC' : active.cls + ' • ' + activeRank}</span>
            <button type="button" onClick={() => hpDelta(active.id, -1)} className="rounded bg-[#2a3942] px-1.5">-1</button>
            <span>PV {active.hp}/{active.hpMax}</span>
            <button type="button" onClick={() => hpDelta(active.id, 1)} className="rounded bg-[#2a3942] px-1.5">+1</button>
            {!active.isNpc && <button type="button" onClick={() => { setEditId(active.id); setForm({ name: active.name, cls: active.cls, color: active.color, attrs: { ...active.attrs } }); setModal(true); }} className="underline text-[#8696a0]">Editar</button>}
            {active.isNpc && gm && <button type="button" onClick={() => setChars((p) => p.filter((x) => x.id !== active.id))} className="text-rose-400"><Trash2 className="inline h-3 w-3" /></button>}
          </div>
          <div className="flex gap-1">
            {[['ATK F', 'F'], ['PdF', 'PdF'], ['Def', 'A'], ['Esq', 'H']].map(([l, k]) => (
              <button key={k} type="button" onClick={() => quickRoll(l, k)} className="rounded bg-[#2a3942] px-1.5 py-0.5 font-semibold">{l}</button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); if (!text.trim() || !active) return; pushMsg(active, text.trim()); setText(''); }} className="flex shrink-0 items-center gap-1.5 bg-[#202c33] px-2.5 py-2">
        <button type="button" onClick={rollD6} className="shrink-0 rounded-full bg-[#00a884] p-2 text-[#111b21]" title="Lançar 1d6"><Dices className="h-5 w-5" /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensagem ou ação..." className="min-w-0 flex-1 rounded-lg bg-[#2a3942] px-3 py-2 text-sm outline-none" />
        <button type="submit" className="shrink-0 rounded-full bg-[#00a884] p-2 text-[#111b21]"><Send className="h-4 w-4" /></button>
      </form>

      {roomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <form onSubmit={submitRoom} className="w-full max-w-sm space-y-3 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Trocar código da sala</h2>
              <button type="button" onClick={() => setRoomModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <input
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Ex.: GRIM01"
              className="w-full rounded-lg bg-[#2a3942] px-3 py-2 font-mono text-sm uppercase outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRoomModal(false)} className="rounded-lg bg-[#2a3942] px-3 py-1.5 text-xs font-semibold">Cancelar</button>
              <button type="submit" className="rounded-lg bg-[#00a884] px-4 py-1.5 text-xs font-bold text-[#111b21]">Entrar</button>
            </div>
          </form>
        </div>
      )}

      {gmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <form onSubmit={submitGm} className="w-full max-w-sm space-y-3 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{gmPin ? 'Entrar como Mestre' : 'Definir senha do Mestre'}</h2>
              <button type="button" onClick={() => setGmModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <input
              type="password"
              value={gmInput}
              onChange={(e) => setGmInput(e.target.value)}
              placeholder={gmPin ? 'Digite a senha do Mestre' : 'Crie uma senha (opcional)'}
              className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-sm outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGmModal(false)} className="rounded-lg bg-[#2a3942] px-3 py-1.5 text-xs font-semibold">Cancelar</button>
              <button type="submit" className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950">Entrar</button>
            </div>
          </form>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <form onSubmit={saveChar} className="w-full max-w-md space-y-3 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{editId ? 'Editar Ficha' : 'Nova Ficha (máx. 5 pts)'}</h2>
              <div className="flex gap-1.5">
                {!editId && <button type="button" onClick={randomizeForm} className="rounded bg-amber-500 px-2 py-1 text-[11px] font-bold text-slate-950">Randômico</button>}
                <button type="button" onClick={() => setModal(false)}><X className="h-4 w-4" /></button>
              </div>
            </div>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nome" className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <select value={form.cls} onChange={(e) => setForm({ ...form, cls: e.target.value })} className="flex-1 rounded-lg bg-[#2a3942] px-3 py-2 text-sm">
                {CLASSES.map((cl) => <option key={cl}>{cl}</option>)}
              </select>
              <div className="flex items-center gap-1">
                {COLORS.map((col) => (
                  <button key={col} type="button" onClick={() => setForm({ ...form, color: col })} className={'h-6 w-6 rounded-full ' + (form.color === col ? 'ring-2 ring-white' : '')} style={{ backgroundColor: col }} />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {['F', 'H', 'R', 'A', 'PdF'].map((k) => (
                <div key={k} className="rounded bg-[#111b21] p-1.5 text-center">
                  <div className="text-[10px] text-[#8696a0]">{k}</div>
                  <input type="number" min="0" value={form.attrs[k]} onChange={(e) => setForm({ ...form, attrs: { ...form.attrs, [k]: Number(e.target.value) || 0 } })} className="w-full bg-transparent text-center text-sm font-bold" />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={!editId && formPts > 5 ? 'text-rose-400 font-bold' : 'text-[#8696a0]'}>Pts: {formPts}{!editId ? '/5' : ''} • {getRank(form.cls, formPts)}</span>
              <button type="submit" disabled={!editId && formPts > 5} className="rounded-lg bg-[#00a884] px-4 py-1.5 font-bold text-[#111b21] disabled:opacity-40">Salvar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

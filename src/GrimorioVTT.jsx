```react
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Dices, Plus, RotateCcw, Send, Share2, Shield, Skull, Swords, X } from 'lucide-react';

const KEY = 'grimorio_vtt_wa_v2';
const COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#eab308'];
const RANDOM_NAMES = [
  'Aragorn', 'Gandalf', 'Legolas', 'Gimli', 'Frodo', 'Galadriel',
  'Jon Snow', 'Daenerys', 'Arya', 'Tyrion', 'Jaime', 'Brienne',
  'Aslan', 'Pedro', 'Susana', 'Edmundo', 'Lúcia', 'Caspian',
];
const CLASSES = ['Guerreiro', 'Cavaleiro', 'Mago'];
const RANKS = {
  Guerreiro: [[12, 'General'], [10, 'Capitão'], [7, 'Sargento'], [5, 'Guarda']],
  Cavaleiro: [[12, 'Grão-Mestre'], [10, 'Paladino'], [7, 'Cavaleiro'], [5, 'Escudeiro']],
  Mago: [[12, 'Arquimago'], [10, 'Mestre Arcano'], [7, 'Adepto'], [5, 'Aprendiz']],
};
const MASTER_NPCS = [
  { name: 'Soldado Goblin', cls: 'Guerreiro', attrs: { F: 1, H: 2, R: 1, A: 0, PdF: 0 } },
  { name: 'Guerreiro Goblin', cls: 'Guerreiro', attrs: { F: 2, H: 2, R: 1, A: 1, PdF: 0 } },
  { name: 'Goblin Xamã', cls: 'Mago', attrs: { F: 0, H: 2, R: 1, A: 0, PdF: 2 } },
  { name: 'Soldado Orc', cls: 'Guerreiro', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 } },
  { name: 'Guerreiro Orc', cls: 'Guerreiro', attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 } },
  { name: 'General Orc', cls: 'Guerreiro', attrs: { F: 4, H: 3, R: 3, A: 2, PdF: 0 } },
  { name: 'Guerreiro Esqueleto', cls: 'Guerreiro', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 } },
  { name: 'Mago do Caos', cls: 'Mago', attrs: { F: 1, H: 3, R: 2, A: 1, PdF: 4 } },
];

const uid = (p) => (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const hora = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const sumAttrs = (a) => Object.values(a || {}).reduce((s, v) => s + (Number(v) || 0), 0);
const d6 = () => Math.floor(Math.random() * 6) + 1;
const getRank = (cls, pts) => {
  const list = RANKS[cls] || RANKS.Guerreiro;
  return (list.find(([min]) => pts >= min) || list[list.length - 1])[1];
};

const INITIAL_CHARS = [
  { id: 'c1', name: 'Kael', cls: 'Cavaleiro', isNpc: false, color: '#10b981', attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 }, hp: 5, hpMax: 5 },
];

export default function GrimorioVTT() {
  const [chars, setChars] = useState(INITIAL_CHARS);
  const [activeId, setActiveId] = useState('c1');
  const [msgs, setMsgs] = useState([
    { id: 'm0', author: 'Mestre', hpText: '', rank: '', isNpc: true, color: '#ef4444', text: 'Grimório pronto! Fichas iniciais têm no máximo 5 pontos.', time: hora() },
  ]);
  const [text, setText] = useState('');
  const [isMaster, setIsMaster] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showNpcModal, setShowNpcModal] = useState(false);
  const [form, setForm] = useState({ name: '', cls: 'Guerreiro', color: COLORS[1], F: 2, H: 1, R: 1, A: 1, PdF: 0 });
  const endRef = useRef(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s?.chars?.length) setChars(s.chars);
      if (s?.msgs) setMsgs(s.msgs);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ chars, msgs })); } catch {}
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chars, msgs]);

  const active = useMemo(() => chars.find((c) => c.id === activeId) || chars[0], [chars, activeId]);
  const activePts = active ? sumAttrs(active.attrs) : 0;
  const activeRank = active ? getRank(active.cls, activePts) : '';
  const formPts = Number(form.F) + Number(form.H) + Number(form.R) + Number(form.A) + Number(form.PdF);

  const pushMsg = (c, msgText) => setMsgs((prev) => [...prev, {
    id: uid('m'),
    author: c.name,
    hpText: 'PV ' + c.hp + '/' + c.hpMax,
    rank: c.isNpc ? 'NPC' : getRank(c.cls, sumAttrs(c.attrs)),
    isNpc: Boolean(c.isNpc),
    color: c.isNpc ? '#ef4444' : (c.color || '#10b981'),
    text: msgText,
    time: hora(),
  }]);

  const sendChat = (e) => { e.preventDefault(); if (text.trim() && active) { pushMsg(active, text.trim()); setText(''); } };
  const rollPlainD6 = () => { if (!active) return; const r = d6(); pushMsg(active, 'Rolou 1d6: ' + r + (r === 1 ? ' (erro crítico)' : '')); };
  const quickRoll = (label, k) => {
    if (!active) return;
    const r = d6(), b = Number(active.attrs?.[k] || 0);
    pushMsg(active, label + ': 1d6(' + r + ') + ' + k + '(' + b + ') = ' + (r + b) + (r === 1 ? ' (erro crítico)' : ''));
  };

  const randomizeForm = () => {
    const dist = { F: 0, H: 0, R: 0, A: 0, PdF: 0 };
    const keys = ['F', 'H', 'R', 'A', 'PdF'];
    for (let i = 0; i < 5; i += 1) dist[keys[Math.floor(Math.random() * keys.length)]] += 1;
    setForm({
      name: RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)],
      cls: CLASSES[Math.floor(Math.random() * CLASSES.length)],
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      ...dist,
    });
  };

  const changeHp = (id, delta) => setChars((prev) => prev.map((c) => (c.id === id ? { ...c, hp: Math.max(0, Math.min(c.hpMax, c.hp + delta)) } : c)));
  const addAttr = (id, k, delta) => setChars((prev) => prev.map((c) => {
    if (c.id !== id) return c;
    const attrs = { ...c.attrs, [k]: Math.max(0, (Number(c.attrs[k]) || 0) + delta) };
    const hpMax = Math.max(5, (Number(attrs.R) || 1) * 5);
    return { ...c, attrs, hpMax, hp: Math.min(hpMax, c.hp + (k === 'R' && delta > 0 ? 5 : 0)) };
  }));

  const createPlayer = (e) => {
    e.preventDefault();
    if (formPts > 5) return;
    const attrs = { F: Number(form.F), H: Number(form.H), R: Number(form.R), A: Number(form.A), PdF: Number(form.PdF) };
    const hpMax = Math.max(5, attrs.R * 5);
    const novo = { id: uid('c'), name: form.name.trim() || 'Herói', cls: form.cls, isNpc: false, color: form.color, attrs, hp: hpMax, hpMax };
    setChars((prev) => [...prev, novo]);
    setActiveId(novo.id);
    setShowNew(false);
    setForm({ name: '', cls: 'Guerreiro', color: COLORS[1], F: 2, H: 1, R: 1, A: 1, PdF: 0 });
  };

  const addMasterNpc = (p) => {
    const hpMax = Math.max(5, (p.attrs.R || 1) * 5);
    const novo = { id: uid('npc'), name: p.name, cls: p.cls, isNpc: true, color: '#ef4444', attrs: { ...p.attrs }, hp: hpMax, hpMax };
    setChars((prev) => [...prev, novo]);
    setActiveId(novo.id);
    setShowNpcModal(false);
  };

  const shareWa = () => {
    const last = msgs[msgs.length - 1];
    const line = last ? last.author + ' (' + last.rank + '): ' + last.text : 'Bora jogar!';
    window.open('https://wa.me/?text=' + encodeURIComponent('Grimório VTT — ' + line), '_blank');
  };

  return (
    <div className="mx-auto flex h-screen max-w-md flex-col bg-[#0b141a] text-[#e9edef] shadow-2xl">
      <header className="flex items-center justify-between bg-[#202c33] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#0b141a]">
            <Swords className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold leading-tight">Grimório VTT</h1>
            <p className="truncate text-[11px] text-[#8696a0]">
              {active ? `${active.name} • ${active.isNpc ? 'NPC' : activeRank} (${activePts} pts)` : 'Mesa'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setIsMaster((v) => !v)} title="Modo Mestre" className={'rounded-full p-2 ' + (isMaster ? 'bg-red-600/30 text-red-400' : 'text-[#aebac1] hover:bg-white/10')}>
            <Crown className="h-4 w-4" />
          </button>
          <button type="button" onClick={shareWa} className="rounded-full p-2 text-[#aebac1] hover:bg-white/10"><Share2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => setMsgs([])} className="rounded-full p-2 text-[#aebac1] hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
        </div>
      </header>

      <div className="flex gap-1.5 overflow-x-auto border-b border-white/5 bg-[#111b21] px-2.5 py-2">
        {chars.map((c) => {
          const col = c.isNpc ? '#ef4444' : c.color;
          const sel = active?.id === c.id;
          return (
            <button key={c.id} type="button" onClick={() => setActiveId(c.id)} className="shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              style={{ borderColor: sel ? col : 'rgba(255,255,255,0.1)', backgroundColor: sel ? col + '25' : '#202c33', color: sel ? '#fff' : '#cbd5e1' }}>
              {c.name} • {c.isNpc ? 'NPC' : getRank(c.cls, sumAttrs(c.attrs))}
            </button>
          );
        })}
        <button type="button" onClick={() => setShowNew(true)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#00a884]/20 px-2.5 py-1 text-[11px] font-semibold text-[#00a884]">
          <Plus className="h-3 w-3" /> Ficha
        </button>
        {isMaster && (
          <button type="button" onClick={() => setShowNpcModal(true)} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600/25 px-2.5 py-1 text-[11px] font-semibold text-red-300">
            <Skull className="h-3 w-3" /> NPCs
          </button>
        )}
      </div>

      {active && (
        <div className="flex items-center justify-between gap-2 border-b border-white/5 bg-[#182229] px-3 py-1.5 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: active.isNpc ? '#ef4444' : active.color }} />
            <span className="truncate font-bold">{active.isNpc ? 'NPC' : `${active.cls} • ${activeRank}`}</span>
            <span className="text-[#8696a0]">({activePts} pts)</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => changeHp(active.id, -1)} className="rounded bg-[#202c33] px-1.5 py-0.5">-</button>
            <span className="font-mono font-bold text-[#00a884]">PV {active.hp}/{active.hpMax}</span>
            <button type="button" onClick={() => changeHp(active.id, 1)} className="rounded bg-[#202c33] px-1.5 py-0.5">+</button>
            {isMaster && !active.isNpc && <button type="button" onClick={() => addAttr(active.id, 'F', 1)} className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">+1 pt</button>}
          </div>
        </div>
      )}

      <main className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {msgs.map((m) => (
          <div key={m.id} className={'flex ' + (m.isNpc ? 'justify-start' : 'justify-end')}>
            <div className="max-w-[85%] rounded-2xl px-3 py-1.5 text-sm shadow"
              style={{ backgroundColor: m.isNpc ? '#3b1214' : '#005c4b', borderLeft: m.isNpc ? '3px solid #ef4444' : 'none', borderRight: !m.isNpc ? '3px solid ' + m.color : 'none' }}>
              <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: m.isNpc ? '#fca5a5' : m.color }}>
                <span>{m.author}</span>
                {m.rank && <span className="rounded bg-black/25 px-1 text-[9px] uppercase">{m.rank}</span>}
                {m.hpText && <span className="font-mono text-[10px] text-white/75">{m.hpText}</span>}
              </div>
              {m.text && <p className="mt-0.5 leading-snug text-[#e9edef]">{m.text}</p>}
              <div className="text-right text-[10px] text-white/60">{m.time}</div>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </main>

      <div className="grid grid-cols-4 gap-1 bg-[#111b21] px-2 pt-1.5">
        <button type="button" onClick={() => quickRoll('ATK F', 'F')} className="rounded-lg bg-[#202c33] py-1 text-[11px] font-semibold">ATK F</button>
        <button type="button" onClick={() => quickRoll('PdF', 'PdF')} className="rounded-lg bg-[#202c33] py-1 text-[11px] font-semibold">PdF</button>
        <button type="button" onClick={() => quickRoll('Defesa', 'A')} className="rounded-lg bg-[#202c33] py-1 text-[11px] font-semibold">Def</button>
        <button type="button" onClick={() => quickRoll('Esquiva', 'H')} className="rounded-lg bg-[#202c33] py-1 text-[11px] font-semibold">Esq</button>
      </div>

      <form onSubmit={sendChat} className="flex items-center gap-2 bg-[#111b21] p-2">
        <button type="button" onClick={rollPlainD6} title="Lançar 1d6" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2a3942] text-[#00a884] hover:bg-[#374852]">
          <Dices className="h-5 w-5" />
        </button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva a narrativa..." className="flex-1 rounded-full bg-[#2a3942] px-4 py-2 text-sm text-white placeholder-[#8696a0] outline-none" />
        <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#0b141a]"><Send className="h-4 w-4" /></button>
      </form>

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={createPlayer} className="w-full max-w-sm space-y-3 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Nova Ficha (máx. 5 pts)</h2>
              <div className="flex items-center gap-2">
                <button type="button" onClick={randomizeForm} className="inline-flex items-center gap-1 rounded-full bg-[#00a884]/20 px-2.5 py-1 text-[11px] font-semibold text-[#00a884]">
                  <Dices className="h-3.5 w-3.5" /> Randômico
                </button>
                <button type="button" onClick={() => setShowNew(false)}><X className="h-4 w-4" /></button>
              </div>
            </div>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nome do personagem" className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-sm outline-none" />
            <select value={form.cls} onChange={(e) => setForm({ ...form, cls: e.target.value })} className="w-full rounded-lg bg-[#2a3942] px-3 py-2 text-sm outline-none">
              <option value="Guerreiro">Guerreiro (Guarda → General)</option>
              <option value="Cavaleiro">Cavaleiro (Escudeiro → Grão-Mestre)</option>
              <option value="Mago">Mago (Aprendiz → Arquimago)</option>
            </select>
            <div className="flex gap-1.5">
              {COLORS.map((col) => (
                <button key={col} type="button" onClick={() => setForm({ ...form, color: col })} className="h-6 w-6 rounded-full border-2" style={{ backgroundColor: col, borderColor: form.color === col ? '#fff' : 'transparent' }} />
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
              {['F', 'H', 'R', 'A', 'PdF'].map((k) => (
                <label key={k} className="space-y-1">
                  <span className="block text-[#8696a0]">{k}</span>
                  <input type="number" min="0" max="5" value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} className="w-full rounded bg-[#2a3942] py-1 text-center outline-none" />
                </label>
              ))}
            </div>
            <p className={'text-xs font-semibold ' + (formPts > 5 ? 'text-red-400' : 'text-[#00a884]')}>Pontos: {formPts}/5 • {getRank(form.cls, formPts)}</p>
            <button type="submit" disabled={formPts > 5} className="w-full rounded-lg bg-[#00a884] py-2 text-sm font-bold text-[#0b141a] disabled:opacity-40">Salvar Ficha</button>
          </form>
        </div>
      )}

      {showNpcModal && isMaster && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-2 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-red-400"><Shield className="h-4 w-4" /> NPCs do Mestre</h2>
              <button type="button" onClick={() => setShowNpcModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {MASTER_NPCS.map((n) => (
                <button key={n.name} type="button" onClick={() => addMasterNpc(n)} className="flex w-full items-center justify-between rounded-lg border border-red-500/30 bg-red-950/40 px-3 py-2 text-left text-xs hover:bg-red-900/50">
                  <span className="font-bold text-red-200">{n.name}</span>
                  <span className="text-red-300/80">{sumAttrs(n.attrs)} pts</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

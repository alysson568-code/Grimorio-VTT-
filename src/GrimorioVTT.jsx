import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Dices, Plus, Send, Share2, Trash2, UserPlus, X } from 'lucide-react';

const KEY = 'grimorio_vtt_wa_v1';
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

export default function GrimorioVTT() {
  const [gm, setGm] = useState(true);
  const [chars, setChars] = useState(INIT_CHARS);
  const [activeId, setActiveId] = useState('c1');
  const [msgs, setMsgs] = useState([{ id: 'm0', author: 'Mestre', hpText: 'PV -', rank: 'Mestre', isNpc: true, color: '#ef4444', text: 'Mesa iniciada.', time: nowT() }]);
  const [text, setText] = useState('');
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ name: '', cls: 'Guerreiro', color: COLORS[0], attrs: { F: 1, H: 1, R: 1, A: 1, PdF: 0 } });
  const endRef = useRef(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s?.chars?.length) { setChars(s.chars); setMsgs(s.msgs || []); setActiveId(s.activeId || s.chars[0].id); }
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ chars, msgs, activeId })); } catch {}
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chars, msgs, activeId]);

  const active = useMemo(() => chars.find((c) => c.id === activeId) || chars[0], [chars, activeId]);
  const activePts = sumA(active?.attrs);
  const activeRank = active?.isNpc ? 'NPC' : getRank(active?.cls, activePts);
  const formPts = sumA(form.attrs);

  const pushMsg = (c, t) => setMsgs((p) => [...p, {
    id: String(Date.now()) + Math.random(),
    author: c?.name || 'Mestre',
    hpText: c ? 'PV ' + c.hp + '/' + c.hpMax : 'PV -',
    rank: c?.isNpc ? 'NPC' : getRank(c?.cls, sumA(c?.attrs)),
    isNpc: Boolean(c?.isNpc),
    color: c?.isNpc ? '#ef4444' : (c?.color || '#22c55e'),
    text: t,
    time: nowT(),
  }]);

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

  const hpDelta = (id, d) => setChars((p) => p.map((c) => c.id === id ? { ...c, hp: Math.max(0, Math.min(c.hpMax, c.hp + d)) } : c));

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
      setChars((p) => p.map((c) => c.id === editId ? { ...c, ...form, name: form.name.trim() || 'Herói', hpMax, hp: Math.min(c.hp, hpMax) } : c));
    } else {
      const nc = { id: 'c_' + Date.now(), ...form, name: form.name.trim() || pick(RANDOM_NAMES), isNpc: false, hp: hpMax, hpMax };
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

  const shareWa = () => window.open('https://wa.me/?text=' + encodeURIComponent('Entre no Grimório VTT: ' + location.href), '_blank', 'noopener,noreferrer');

  return (
    <div className="flex h-screen flex-col bg-[#0b141a] text-[#e9edef]">
      <header className="flex items-center justify-between gap-2 bg-[#202c33] px-3 py-2">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold">Grimório VTT</h1>
          <p className="truncate text-[11px] text-[#8696a0]">{active ? active.name + ' • ' + activeRank + ' (' + activePts + ' pts)' : 'Mesa'}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={openNew} className="rounded-lg bg-[#00a884] px-2 py-1 text-[11px] font-bold text-[#111b21]"><UserPlus className="inline h-3.5 w-3.5" /> Ficha</button>
          <button type="button" onClick={() => setGm((v) => !v)} className={'rounded-lg px-2 py-1 text-

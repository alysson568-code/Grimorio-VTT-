```react
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Share2,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';

const STORAGE_KEY_PREFIX = 'grimorio_vtt_room_';
const PUBLIC_URL_STORAGE_KEY = 'grimorio_vtt_public_url';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error: error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 p-6 text-slate-100">
          <div className="mx-auto max-w-xl space-y-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5">
            <h2 className="text-base font-bold text-rose-200">Erro ao renderizar o Grimorio VTT</h2>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-rose-300">
              {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
            </pre>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.clear();
                } catch (e) {}
                window.location.reload();
              }}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              Limpar cache local e recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const SHEET_TEMPLATES = {
  '3det': {
    id: '3det',
    label: '3D&T',
    attrs: [
      { key: 'F', label: 'Forca', defaultValue: 2 },
      { key: 'H', label: 'Habilidade', defaultValue: 2 },
      { key: 'R', label: 'Resistencia', defaultValue: 2 },
      { key: 'A', label: 'Armadura', defaultValue: 1 },
      { key: 'PdF', label: 'PdF', defaultValue: 1 },
    ],
    formulas: {
      atkPhys: '1d6 + F',
      atkDist: '1d6 + PdF',
      defense: '1d6 + A',
      dodge: '1d6 + H',
    },
  },
  livre: {
    id: 'livre',
    label: 'Livre',
    attrs: [
      { key: 'FOR', label: 'Forca', defaultValue: 2 },
      { key: 'HAB', label: 'Habilidade', defaultValue: 2 },
      { key: 'RES', label: 'Resistencia', defaultValue: 2 },
      { key: 'ARM', label: 'Armadura', defaultValue: 1 },
      { key: 'POD', label: 'Poder', defaultValue: 1 },
    ],
    formulas: {
      atkPhys: '1d6 + FOR',
      atkDist: '1d6 + POD',
      defense: '1d6 + ARM',
      dodge: '1d6 + HAB',
    },
  },
};

const PLAYER_INITIAL_POINTS = 8;

const PLAYER_RACES = {
  humano: { id: 'humano', label: 'Humano', summary: 'Sem bonus', accent: '#f59e0b', bg: '#292524' },
  elfo: { id: 'elfo', label: 'Elfo', summary: '-1 F, +1 PdF', accent: '#34d399', bg: '#064e3b' },
  anao: { id: 'anao', label: 'Anao', summary: '+1 F, -1 H', accent: '#fb923c', bg: '#431407' },
  hobbit: { id: 'hobbit', label: 'Hobbit', summary: '+1 H, -1 R', accent: '#38bdf8', bg: '#0c4a6e' },
};

const NPC_RACES = {
  goblin: { id: 'goblin', label: 'Goblin (NPC)', summary: 'Batedor', accent: '#fb7185', bg: '#4c0519' },
  esqueleto: { id: 'esqueleto', label: 'Esqueleto (NPC)', summary: 'Morto-vivo', accent: '#f87171', bg: '#450a0a' },
  orc: { id: 'orc', label: 'Orc (NPC)', summary: 'Bruto', accent: '#ef4444', bg: '#7f1d1d' },
};

const NPC_PRESETS = [
  { name: 'Goblin Batedor', race: 'goblin', isNpc: true, system: '3det', attrs: { F: 1, H: 3, R: 1, A: 0, PdF: 1 }, onTable: false },
  { name: 'Esqueleto Errante', race: 'esqueleto', isNpc: true, system: '3det', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, onTable: false },
  { name: 'Orc Guerreiro', race: 'orc', isNpc: true, system: '3det', attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 }, onTable: false },
];

function uid(prefix) {
  const p = prefix || 'id';
  return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function nowTime() {
  const d = new Date();
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getRaceMeta(raceId, isNpc) {
  if (isNpc || NPC_RACES[raceId]) return NPC_RACES[raceId] || NPC_RACES.goblin;
  return PLAYER_RACES[raceId] || PLAYER_RACES.humano;
}

function computeHpFromAttrs(attrs) {
  const a = attrs || {};
  const rVal = Number(a.R !== undefined ? a.R : a.RES !== undefined ? a.RES : 1);
  return Math.max(5, (Number.isFinite(rVal) ? rVal : 1) * 5);
}

function rollExpression(expr, attrs) {
  const raw = String(expr || '1d6').trim();
  let replaced = raw;
  Object.entries(attrs || {}).forEach((entry) => {
    const k = entry[0];
    const v = entry[1];
    const regex = new RegExp('\\b' + k + '\\b', 'gi');
    replaced = replaced.replace(regex, String(Number(v) || 0));
  });

  const rolls = [];
  const sumExpr = replaced.replace(/(\d*)d(\d+)/gi, (_, countStr, sidesStr) => {
    const count = Math.max(1, parseInt(countStr || '1', 10));
    const sides = Math.max(2, parseInt(sidesStr || '6', 10));
    let subtotal = 0;
    for (let i = 0; i < count; i += 1) {
      const val = Math.floor(Math.random() * sides) + 1;
      rolls.push({ sides: sides, val: val });
      subtotal += val;
    }
    return String(subtotal);
  });

  const cleaned = sumExpr.replace(/[^0-9+\-\s]/g, '');
  const tokens = cleaned.match(/[+-]?\s*\d+/g) || ['0'];
  const total = tokens.reduce((acc, t) => acc + parseInt(t.replace(/\s+/g, ''), 10), 0);
  const isCritFail = rolls.length > 0 && rolls.every((r) => r.val === 1);
  return { expr: raw, rolls: rolls, total: total, isCritFail: isCritFail };
}

function RaceAvatar(props) {
  const raceId = props.raceId;
  const isNpc = props.isNpc;
  const size = props.size || 'md';
  const imageUrl = props.imageUrl || '';
  const meta = getRaceMeta(raceId, isNpc);
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-11 w-11';

  if (imageUrl) {
    return (
      <div className={dim + ' shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-950'}>
        <img src={imageUrl} alt={meta.label} className="h-full w-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={dim + ' flex shrink-0 items-center justify-center rounded-xl border font-bold text-slate-100'}
      style={{ backgroundColor: meta.bg, borderColor: meta.accent }}
    >
      <span className="text-xs">{meta.label.slice(0, 2).toUpperCase()}</span>
    </div>
  );
}

const DEFAULT_CHARACTERS = [
  {
    id: 'char_cavaleiro',
    name: 'Cavaleiro de Sol',
    system: '3det',
    race: 'humano',
    isNpc: false,
    onTable: true,
    imageUrl: '',
    attrs: { F: 3, H: 2, R: 2, A: 1, PdF: 0 },
    hp: 10,
    hpMax: 10,
    pm: 10,
    pmMax: 10,
    formulas: Object.assign({}, SHEET_TEMPLATES['3det'].formulas),
  },
  {
    id: 'char_goblin',
    name: 'Goblin Batedor',
    system: '3det',
    race: 'goblin',
    isNpc: true,
    onTable: true,
    imageUrl: '',
    attrs: { F: 1, H: 3, R: 1, A: 0, PdF: 1 },
    hp: 5,
    hpMax: 5,
    pm: 5,
    pmMax: 5,
    formulas: Object.assign({}, SHEET_TEMPLATES['3det'].formulas),
  },
];

function GrimorioApp() {
  const [activeRoom, setActiveRoom] = useState({ code: 'GRIM01', name: 'Cronica do Grimorio' });
  const [characters, setCharacters] = useState(DEFAULT_CHARACTERS);
  const [messages, setMessages] = useState([
    { id: 'msg_init', type: 'narrative', author: 'Mestre', text: 'Mesa pronta! Role dados ou use os botoes de ataque.', time: nowTime() },
  ]);
  const [activeCharacterId, setActiveCharacterId] = useState('char_cavaleiro');
  const [activeTab, setActiveTab] = useState('narrative');
  const [narrativeInput, setNarrativeInput] = useState('');
  const [customDice, setCustomDice] = useState('1d6 + 2');
  const [charModalOpen, setCharModalOpen] = useState(false);
  const [editingCharId, setEditingCharId] = useState(null);
  const [charForm, setCharForm] = useState({
    name: '',
    system: '3det',
    race: 'humano',
    isNpc: false,
    onTable: true,
    imageUrl: '',
    attrs: { F: 2, H: 2, R: 2, A: 1, PdF: 1 },
    formulas: Object.assign({}, SHEET_TEMPLATES['3det'].formulas),
  });

  const [arenaP1Id, setArenaP1Id] = useState('char_cavaleiro');
  const [arenaP2Id, setArenaP2Id] = useState('char_goblin');
  const [arenaResult, setArenaResult] = useState(null);

  const [attackerId, setAttackerId] = useState('char_cavaleiro');
  const [defenderId, setDefenderId] = useState('char_goblin');
  const [lastCombat, setLastCombat] = useState(null);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publicAppUrl, setPublicAppUrl] = useState(() => {
    try {
      return localStorage.getItem(PUBLIC_URL_STORAGE_KEY) || '';
    } catch (e) {
      return '';
    }
  });
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PREFIX + activeRoom.code);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed && parsed.room && parsed.room.code) setActiveRoom(parsed.room);
      if (Array.isArray(parsed && parsed.characters) && parsed.characters.length > 0) setCharacters(parsed.characters);
      if (Array.isArray(parsed && parsed.messages)) setMessages(parsed.messages);
    } catch (e) {}
  }, [activeRoom.code]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PREFIX + activeRoom.code,
        JSON.stringify({ room: activeRoom, characters: characters, messages: messages })
      );
    } catch (e) {}
  }, [activeRoom, characters, messages]);

  const tableCharacters = useMemo(() => characters.filter((c) => c.onTable !== false), [characters]);
  const availableCharacters = useMemo(() => characters.filter((c) => c.onTable === false), [characters]);
  const template = SHEET_TEMPLATES[charForm.system] || SHEET_TEMPLATES['3det'];

  const playerPointsSpent = useMemo(() => {
    if (charForm.isNpc) return 0;
    return Object.values(charForm.attrs || {}).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
  }, [charForm]);

  const inviteLink = useMemo(() => {
    const base =
      publicAppUrl.trim() ||
      (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
    return base + '?room=' + encodeURIComponent(activeRoom.code);
  }, [publicAppUrl, activeRoom.code]);

  function pushMessage(type, author, text) {
    setMessages((prev) => [{ id: uid('msg'), type: type, author: author, text: text, time: nowTime() }].concat(prev));
  }

  function handleSendNarrative(e) {
    e.preventDefault();
    const txt = narrativeInput.trim();
    if (!txt) return;
    const activeChar = characters.find((c) => c.id === activeCharacterId);
    pushMessage('narrative', activeChar ? activeChar.name : 'Mestre', txt);
    setNarrativeInput('');
  }

  function handleCustomDiceRoll(e) {
    e.preventDefault();
    const activeChar = characters.find((c) => c.id === activeCharacterId);
    const res = rollExpression(customDice, activeChar ? activeChar.attrs : {});
    const extra = res.isCritFail ? ' (erro critico)' : '';
    pushMessage('roll', activeChar ? activeChar.name : 'Mestre', 'Rolou ' + res.expr + ': ' + res.total + extra);
  }

  function handleQuickRoll(ch, key) {
    const expr = (ch.formulas && ch.formulas[key]) || '1d6';
    const res = rollExpression(expr, ch.attrs || {});
    const extra = res.isCritFail ? ' (erro critico)' : '';
    pushMessage('roll', ch.name, key + ' (' + expr + ') = ' + res.total + extra);
  }

  function handleAdjustHp(id, delta) {
    setCharacters((prev) =>
      prev.map((c) => (c.id === id ? Object.assign({}, c, { hp: Math.min(c.hpMax, (c.hp || 0) + delta) }) : c))
    );
  }

  function handleToggleTable(id) {
    setCharacters((prev) =>
      prev.map((c) => (c.id === id ? Object.assign({}, c, { onTable: c.onTable === false }) : c))
    );
  }

  function resolveSingleAttack(atk, def) {
    if (!atk || !def) return null;
    const atkRoll = rollExpression((atk.formulas && atk.formulas.atkPhys) || '1d6', atk.attrs || {});
    const defRoll = rollExpression((def.formulas && def.formulas.defense) || '1d6', def.attrs || {});
    if (atkRoll.isCritFail) {
      return { atkRoll: atkRoll, defRoll: defRoll, damage: 0, summary: atk.name + ' errou criticamente!' };
    }
    const damage = Math.max(0, atkRoll.total - defRoll.total);
    if (damage > 0) handleAdjustHp(def.id, -damage);
    const summary =
      damage > 0
        ? atk.name + ' (' + atkRoll.total + ') acertou ' + def.name + ' (' + defRoll.total + ') causando ' + damage + ' de dano!'
        : def.name + ' (' + defRoll.total + ') bloqueou o ataque de ' + atk.name + ' (' + atkRoll.total + ').';
    return { atkRoll: atkRoll, defRoll: defRoll, damage: damage, summary: summary };
  }
``````react
// ... existing code ...
  function handleArenaDuel(quick) {
    const p1 = characters.find((c) => c.id === arenaP1Id);
    const p2 = characters.find((c) => c.id === arenaP2Id);
    if (!p1 || !p2) return;
    const r1 = resolveSingleAttack(p1, p2);
    const r2 = quick ? resolveSingleAttack(p2, p1) : null;
    const winner = r2
      ? r1.damage > r2.damage
        ? p1.name
        : r2.damage > r1.damage
        ? p2.name
        : 'Empate'
      : r1.damage > 0
      ? p1.name
      : p2.name;
    setArenaResult({ winner: winner, r1: r1, r2: r2 });
    pushMessage('combat', 'Arena', winner + ': ' + r1.summary + (r2 ? ' | ' + r2.summary : ''));
  }

  function handleTrackerCombat() {
    const atk = characters.find((c) => c.id === attackerId);
    const def = characters.find((c) => c.id === defenderId);
    const res = resolveSingleAttack(atk, def);
    if (!res) return;
    setLastCombat(res);
    pushMessage('combat', 'Tracker', res.summary);
  }

  function openNewChar(preset) {
    setEditingCharId(null);
    setCharForm(
      preset
        ? {
            name: preset.name,
            system: '3det',
            race: preset.race,
            isNpc: true,
            onTable: true,
            imageUrl: '',
            attrs: Object.assign({}, preset.attrs),
            formulas: Object.assign({}, SHEET_TEMPLATES['3det'].formulas),
          }
        : {
            name: '',
            system: '3det',
            race: 'humano',
            isNpc: false,
            onTable: true,
            imageUrl: '',
            attrs: { F: 2, H: 2, R: 2, A: 1, PdF: 1 },
            formulas: Object.assign({}, SHEET_TEMPLATES['3det'].formulas),
          }
    );
    setCharModalOpen(true);
  }

  function openEditChar(ch) {
    setEditingCharId(ch.id);
    setCharForm({
      name: ch.name,
      system: ch.system || '3det',
      race: ch.race || 'humano',
      isNpc: Boolean(ch.isNpc),
      onTable: ch.onTable !== false,
      imageUrl: ch.imageUrl || '',
      attrs: Object.assign({}, ch.attrs || {}),
      formulas: Object.assign({}, ch.formulas || SHEET_TEMPLATES['3det'].formulas),
    });
    setCharModalOpen(true);
  }

  function handleSaveChar(e) {
    e.preventDefault();
    const name = charForm.name.trim() || 'Sem Nome';
    const hpMax = computeHpFromAttrs(charForm.attrs);
    if (editingCharId) {
      setCharacters((prev) =>
        prev.map((c) =>
          c.id === editingCharId
            ? Object.assign({}, c, charForm, { name: name, hpMax: hpMax, hp: Math.min(c.hp || hpMax, hpMax) })
            : c
        )
      );
    } else {
      const novo = Object.assign({ id: uid('char') }, charForm, { name: name, hp: hpMax, hpMax: hpMax, pm: 10, pmMax: 10 });
      setCharacters((prev) => prev.concat([novo]));
      setActiveCharacterId(novo.id);
    }
    setCharModalOpen(false);
  }

  function handleDeleteChar(id) {
    setCharacters((prev) => prev.filter((c) => c.id !== id));
    if (activeCharacterId === id) {
      const rest = characters.filter((c) => c.id !== id);
      setActiveCharacterId(rest[0] ? rest[0].id : '');
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify({ room: activeRoom, characters: characters, messages: messages }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'grimorio_' + activeRoom.code + '.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed && parsed.room && parsed.room.code) setActiveRoom(parsed.room);
        if (Array.isArray(parsed && parsed.characters)) setCharacters(parsed.characters);
        if (Array.isArray(parsed && parsed.messages)) setMessages(parsed.messages);
      } catch (err) {}
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch (e) {}
  }

  function handleSavePublicUrl(val) {
    setPublicAppUrl(val);
    try {
      localStorage.setItem(PUBLIC_URL_STORAGE_KEY, val);
    } catch (e) {}
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-amber-400" />
            <h1 className="text-sm font-bold sm:text-base">{activeRoom.name}</h1>
            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-xs text-amber-300">
              {activeRoom.code}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Convidar
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveRoom({ code: generateRoomCode(), name: 'Nova Cronica' });
                setMessages([]);
              }}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-12">
        <aside className="order-last space-y-3 lg:order-none lg:col-span-4">
          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Na Mesa ({tableCharacters.length})</h2>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => openNewChar(null)} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold">
                  <Plus className="h-3.5 w-3.5" />
                  Ficha
                </button>
                <button type="button" onClick={() => openNewChar(NPC_PRESETS[0])} className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/50 px-2.5 py-1 text-xs font-semibold text-rose-200">
                  <Skull className="h-3.5 w-3.5" />
                  NPC
                </button>
              </div>
            </div>

            {tableCharacters.map((ch) => (
              <div
                key={ch.id}
                onClick={() => setActiveCharacterId(ch.id)}
                className={
                  'cursor-pointer rounded-xl border p-3 ' +
                  (ch.id === activeCharacterId ? 'border-amber-400/70 bg-slate-950' : 'border-slate-800 bg-slate-950/70')
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <RaceAvatar raceId={ch.race} isNpc={ch.isNpc} imageUrl={ch.imageUrl} />
                    <div>
                      <div className="text-sm font-bold">{ch.name}</div>
                      <div className="text-[11px] text-slate-400">
                        PV {ch.hp}/{ch.hpMax} • {getRaceMeta(ch.race, ch.isNpc).label}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={(e) => { e.stopPropagation(); handleAdjustHp(ch.id, -1); }} className="rounded bg-slate-800 px-1.5 text-xs">-1</button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); handleAdjustHp(ch.id, 1); }} className="rounded bg-slate-800 px-1.5 text-xs">+1</button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); openEditChar(ch); }} className="rounded p-1 text-slate-400 hover:bg-slate-800">
                      <Settings className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); handleToggleTable(ch.id); }} className="rounded p-1 text-slate-400 hover:bg-slate-800">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1">
                  {[['atkPhys', 'ATK F'], ['atkDist', 'PdF'], ['defense', 'Def'], ['dodge', 'Esq']].map((pair) => (
                    <button
                      key={pair[0]}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleQuickRoll(ch, pair[0]); }}
                      className="rounded border border-slate-800 bg-slate-900 py-1 text-[10px] font-semibold hover:border-amber-400/50"
                    >
                      {pair[1]}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {availableCharacters.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-slate-800 pt-2.5">
                {availableCharacters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleToggleTable(ch.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs"
                  >
                    <RaceAvatar raceId={ch.race} isNpc={ch.isNpc} size="sm" imageUrl={ch.imageUrl} />
                    <span>{ch.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <section className="order-first space-y-3 lg:order-none lg:col-span-8">
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-slate-900 p-1.5">
            {[
              ['narrative', 'Narrativa', BookOpen],
              ['arena', 'Arena', Swords],
              ['tracker', 'Tracker', Shield],
            ].map((item) => {
              const Icon = item[2];
              const active = activeTab === item[0];
              return (
                <button
                  key={item[0]}
                  type="button"
                  onClick={() => setActiveTab(item[0])}
                  className={
                    'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ' +
                    (active ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800')
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item[1]}
                </button>
              );
            })}
          </div>

          {activeTab === 'narrative' && (
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
              <div className="max-h-[56vh] space-y-2 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div key={m.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-amber-300">{m.author}</span>
                      <span className="text-slate-400">{m.time}</span>
                    </div>
                    <p className="mt-1 text-sm">{m.text}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendNarrative} className="flex gap-2">
                <input
                  value={narrativeInput}
                  onChange={(e) => setNarrativeInput(e.target.value)}
                  placeholder="Escreva a narrativa..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950">
                  Enviar
                </button>
              </form>
              <form onSubmit={handleCustomDiceRoll} className="flex gap-2">
                <input
                  value={customDice}
                  onChange={(e) => setCustomDice(e.target.value)}
                  className="w-40 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
                />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  Rolar Dado
                </button>
              </form>
            </div>
          )}

          {activeTab === 'arena' && (
            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <select value={arenaP1Id} onChange={(e) => setArenaP1Id(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={arenaP2Id} onChange={(e) => setArenaP2Id(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleArenaDuel(false)} className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold">Resolver Troca</button>
                <button type="button" onClick={() => handleArenaDuel(true)} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950">Luta Rapida</button>
              </div>
              {arenaResult && (
                <div className="rounded-xl border border-amber-500/40 bg-slate-950 p-3 text-sm">
                  <div className="font-bold text-amber-300">{arenaResult.winner}</div>
                  <div className="text-xs text-slate-300">{arenaResult.r1 && arenaResult.r1.summary}</div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'tracker' && (
            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <select value={attackerId} onChange={(e) => setAttackerId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={defenderId} onChange={(e) => setDefenderId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <button type="button" onClick={handleTrackerCombat} className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-bold text-white">Executar Ataque</button>
              {lastCombat && <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm text-amber-300">{lastCombat.summary}</div>}
            </div>
          )}
        </section>
      </main>

      {charModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleSaveChar} className="max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{editingCharId ? 'Editar Ficha' : 'Nova Ficha'}</h3>
              <button type="button" onClick={() => setCharModalOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-800"><X className="h-5 w-5" /></button>
            </div>
            {!charForm.isNpc && (
              <div className="text-xs text-slate-400">Pontos: {playerPointsSpent} / {PLAYER_INITIAL_POINTS}</div>
            )}
            <input value={charForm.name} onChange={(e) => setCharForm((p) => Object.assign({}, p, { name: e.target.value }))} placeholder="Nome" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
            <div className="grid grid-cols-5 gap-2">
              {template.attrs.map((a) => (
                <div key={a.key} className="rounded-xl border border-slate-800 bg-slate-950 p-2">
                  <label className="text-[11px] text-slate-400">{a.key}</label>
                  <input
                    type="number"
                    value={charForm.attrs[a.key] !== undefined ? charForm.attrs[a.key] : 0}
                    onChange={(e) =>
                      setCharForm((p) =>
                        Object.assign({}, p, { attrs: Object.assign({}, p.attrs, { [a.key]: Number(e.target.value) || 0 }) })
                      )
                    }
                    className="mt-1 w-full rounded bg-slate-900 px-2 py-1 text-sm font-bold"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-between pt-2">
              {editingCharId ? (
                <button type="button" onClick={() => { handleDeleteChar(editingCharId); setCharModalOpen(false); }} className="rounded-xl border border-rose-500/40 px-3 py-2 text-xs text-rose-300">Excluir</button>
              ) : <span />}
              <div className="flex gap-2">
                <button type="button" onClick={() => setCharModalOpen(false)} className="rounded-xl bg-slate-800 px-4 py-2 text-xs">Cancelar</button>
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-sla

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
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-950 p-6 text-slate-100">
          <div className="mx-auto max-w-xl space-y-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5">
            <h2 className="text-base font-bold text-rose-200">Erro ao renderizar o Grimório VTT</h2>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-rose-300">
              {String(this.state.error?.stack || this.state.error?.message || this.state.error)}
            </pre>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.clear();
                } catch {}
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
      { key: 'F', label: 'Força', defaultValue: 2 },
      { key: 'H', label: 'Habilidade', defaultValue: 2 },
      { key: 'R', label: 'Resistência', defaultValue: 2 },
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
      { key: 'FOR', label: 'Força', defaultValue: 2 },
      { key: 'HAB', label: 'Habilidade', defaultValue: 2 },
      { key: 'RES', label: 'Resistência', defaultValue: 2 },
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
  humano: { id: 'humano', label: 'Humano', summary: 'Sem bônus', accent: '#f59e0b', bg: '#292524' },
  elfo: { id: 'elfo', label: 'Elfo', summary: '-1 F, +1 PdF', accent: '#34d399', bg: '#064e3b' },
  anao: { id: 'anao', label: 'Anão', summary: '+1 F, -1 H', accent: '#fb923c', bg: '#431407' },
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

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function nowTime() {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getRaceMeta(raceId, isNpc) {
  if (isNpc || NPC_RACES[raceId]) return NPC_RACES[raceId] || NPC_RACES.goblin;
  return PLAYER_RACES[raceId] || PLAYER_RACES.humano;
}

function computeHpFromAttrs(attrs = {}) {
  const rVal = Number(attrs.R ?? attrs.RES ?? 1);
  return Math.max(5, (Number.isFinite(rVal) ? rVal : 1) * 5);
}

function rollExpression(expr, attrs = {}) {
  const raw = String(expr || '1d6').trim();
  let replaced = raw;
  Object.entries(attrs || {}).forEach(([k, v]) => {
    const regex = new RegExp(`\\b${k}\\b`, 'gi');
    replaced = replaced.replace(regex, String(Number(v) || 0));
  });

  const rolls = [];
  const sumExpr = replaced.replace(/(\d*)d(\d+)/gi, (_, countStr, sidesStr) => {
    const count = Math.max(1, parseInt(countStr || '1', 10));
    const sides = Math.max(2, parseInt(sidesStr || '6', 10));
    let subtotal = 0;
    for (let i = 0; i < count; i += 1) {
      const val = Math.floor(Math.random() * sides) + 1;
      rolls.push({ sides, val });
      subtotal += val;
    }
    return String(subtotal);
  });

  const cleaned = sumExpr.replace(/[^0-9+\-\s]/g, '');
  const tokens = cleaned.match(/[+-]?\s*\d+/g) || ['0'];
  const total = tokens.reduce((acc, t) => acc + parseInt(t.replace(/\s+/g, ''), 10), 0);
  const isCritFail = rolls.length > 0 && rolls.every((r) => r.val === 1);
  return { expr: raw, rolls, total, isCritFail };
}

function RaceAvatar({ raceId, isNpc, size = 'md', imageUrl = '' }) {
  const meta = getRaceMeta(raceId, isNpc);
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-11 w-11';
  if (imageUrl) {
    return (
      <div className={`${dim} shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-950`}>
        <img src={imageUrl} alt={meta.label} className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-xl border font-bold text-slate-100`}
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
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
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
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
  },
];

function GrimorioApp() {
  const [activeRoom, setActiveRoom] = useState({ code: 'GRIM01', name: 'Crônica do Grimório' });
  const [characters, setCharacters] = useState(DEFAULT_CHARACTERS);
  const [messages, setMessages] = useState([
    { id: 'msg_init', type: 'narrative', author: 'Mestre', text: 'Mesa pronta! Role dados ou use os botões de ataque.', time: nowTime() },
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
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
  });
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [publicAppUrl, setPublicAppUrl] = useState(() => {
    try {
      return localStorage.getItem(PUBLIC_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}${activeRoom.code}`);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (parsed?.room?.code) setActiveRoom(parsed.room);
      if (Array.isArray(parsed?.characters) && parsed.characters.length > 0) setCharacters(parsed.characters);
      if (Array.isArray(parsed?.messages)) setMessages(parsed.messages);
    } catch {
      // ignora cache corrompido
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}${activeRoom.code}`,
        JSON.stringify({ room: activeRoom, characters, messages })
      );
    } catch {}
  }, [activeRoom, characters, messages]);

  const tableCharacters = useMemo(() => characters.filter((c) => c.onTable !== false), [characters]);
  const availableCharacters = useMemo(() => characters.filter((c) => c.onTable === false), [characters]);
  const template = SHEET_TEMPLATES[charForm.system] || SHEET_TEMPLATES['3det'];

  const inviteLink = useMemo(() => {
    const base =
      publicAppUrl.trim() ||
      (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
    return `${base}?room=${encodeURIComponent(activeRoom.code)}`;
  }, [publicAppUrl, activeRoom.code]);

  function pushMessage(type, author, text) {
    setMessages((prev) => [{ id: uid('msg'), type, author, text, time: nowTime() }, ...prev]);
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
    const res = rollExpression(customDice, activeChar?.attrs || {});
    pushMessage('roll', activeChar ? activeChar.name : 'Mestre', `Rolou ${res.expr}: ${res.total}`);
  }

  function handleQuickRoll(ch, key) {
    const expr = ch.formulas?.[key] || '1d6';
    const res = rollExpression(expr, ch.attrs || {});
    pushMessage('roll', ch.name, `${key} (${expr}) = ${res.total}`);
  }

  function handleAdjustHp(id, delta) {
    setCharacters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, hp: Math.min(c.hpMax, (c.hp ?? 0) + delta) } : c))
    );
  }

  function handleToggleTable(id) {
    setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, onTable: c.onTable === false } : c)));
  }

  function openNewChar(preset = null) {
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
            attrs: { ...preset.attrs },
            formulas: { ...SHEET_TEMPLATES['3det'].formulas },
          }
        : {
            name: '',
            system: '3det',
            race: 'humano',
            isNpc: false,
            onTable: true,
            imageUrl: '',
            attrs: { F: 2, H: 2, R: 2, A: 1, PdF: 1 },
            formulas: { ...SHEET_TEMPLATES['3det'].formulas },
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
      attrs: { ...(ch.attrs || {}) },
      formulas: { ...(ch.formulas || SHEET_TEMPLATES['3det'].formulas) },
    });
    setCharModalOpen(true);
  }

  function handleSaveChar(e) {
    e.preventDefault();
    const name = charForm.name.trim() || 'Sem Nome';
    const hpMax = computeHpFromAttrs(charForm.attrs);
    if (editingCharId) {
      setCharacters((prev) =>
        prev.map((c) => (c.id === editingCharId ? { ...c, ...charForm, name, hpMax, hp: Math.min(c.hp ?? hpMax, hpMax) } : c))
      );
    } else {
      setCharacters((prev) => [...prev, { id: uid('char'), ...charForm, name, hp: hpMax, hpMax }]);
    }
    setCharModalOpen(false);
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify({ room: activeRoom, characters, messages }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grimorio_${activeRoom.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed.room?.code) setActiveRoom(parsed.room);
        if (Array.isArray(parsed.characters)) setCharacters(parsed.characters);
        if (Array.isArray(parsed.messages)) setMessages(parsed.messages);
      } catch {}
    };
    reader.readAsText(file);
    e.target.value = '';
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
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar
            </button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar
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
                className={`cursor-pointer rounded-xl border p-3 ${
                  ch.id === activeCharacterId ? 'border-amber-400/70 bg-slate-950' : 'border-slate-800 bg-slate-950/70'
                }`}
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
                  {[['atkPhys', 'ATK F'], ['atkDist', 'PdF'], ['defense', 'Def'], ['dodge', 'Esq']].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleQuickRoll(ch, k); }}
                      className="rounded border border-slate-800 bg-slate-900 py-1 text-[10px] font-semibold hover:border-amber-400/50"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {availableCharacters.length > 0 && (
              <div className="border-t border-slate-800 pt-2">
                <div className="mb-1.5 text-xs text-slate-400">Disponíveis</div>
                <div className="flex flex-wrap gap-1.5">
                  {availableCharacters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleToggleTable(ch.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs"
                    >
                      <RaceAvatar raceId={ch.race} isNpc={ch.isNpc} size="sm" imageUrl={ch.imageUrl} />
                      <span>{ch.name}</span>
            

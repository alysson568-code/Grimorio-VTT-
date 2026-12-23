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
  humano: {
    id: 'humano',
    label: 'Humano',
    summary: 'Sem bonus ou penalidade',
    mods: { F: 0, H: 0, R: 0, A: 0, PdF: 0, FOR: 0, HAB: 0, RES: 0, ARM: 0, POD: 0 },
    accent: '#f59e0b',
    bg: '#292524',
  },
  elfo: {
    id: 'elfo',
    label: 'Elfo',
    summary: '-1 F, +1 PdF',
    mods: { F: -1, PdF: 1, FOR: -1, POD: 1 },
    accent: '#34d399',
    bg: '#064e3b',
  },
  anao: {
    id: 'anao',
    label: 'Anao',
    summary: '+1 F, -1 H',
    mods: { F: 1, H: -1, FOR: 1, HAB: -1 },
    accent: '#fb923c',
    bg: '#431407',
  },
  hobbit: {
    id: 'hobbit',
    label: 'Hobbit',
    summary: '+1 H, -1 R',
    mods: { H: 1, R: -1, HAB: 1, RES: -1 },
    accent: '#38bdf8',
    bg: '#0c4a6e',
  },
};

const NPC_RACES = {
  goblin: {
    id: 'goblin',
    label: 'Goblin (NPC)',
    summary: 'Batedor agil',
    accent: '#fb7185',
    bg: '#4c0519',
  },
  esqueleto: {
    id: 'esqueleto',
    label: 'Esqueleto (NPC)',
    summary: 'Morto-vivo',
    accent: '#f87171',
    bg: '#450a0a',
  },
  orc: {
    id: 'orc',
    label: 'Orc (NPC)',
    summary: 'Bruto de guerra',
    accent: '#ef4444',
    bg: '#7f1d1d',
  },
};

const NPC_PRESETS = [
  {
    name: 'Goblin Batedor',
    race: 'goblin',
    isNpc: true,
    system: '3det',
    attrs: { F: 1, H: 3, R: 1, A: 0, PdF: 1 },
    pmMax: 5,
    onTable: false,
  },
  {
    name: 'Esqueleto Errante',
    race: 'esqueleto',
    isNpc: true,
    system: '3det',
    attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 },
    pmMax: 5,
    onTable: false,
  },
  {
    name: 'Orc Guerreiro',
    race: 'orc',
    isNpc: true,
    system: '3det',
    attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 },
    pmMax: 10,
    onTable: false,
  },
];

function uid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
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
  if (isNpc || NPC_RACES[raceId]) {
    return NPC_RACES[raceId] || NPC_RACES.goblin;
  }
  return PLAYER_RACES[raceId] || PLAYER_RACES.humano;
}

function computeHpFromAttrs(attrs = {}) {
  const rVal = Number(attrs.R ?? attrs.RES ?? 1);
  return Math.max(5, rVal * 5);
}

function rollExpression(expr, attrs = {}) {
  const raw = String(expr || '1d6').trim();
  let replaced = raw;
  Object.entries(attrs).forEach(([k, v]) => {
    const regex = new RegExp('\\b' + k + '\\b', 'gi');
    replaced = replaced.replace(regex, String(Number(v) || 0));
  });

  const diceRegex = /(\d*)d(\d+)/gi;
  const rolls = [];
  const sumExpr = replaced.replace(diceRegex, (_, countStr, sidesStr) => {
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
  const isCritSuccess = rolls.length > 0 && rolls.every((r) => r.val === r.sides);

  return {
    expr: raw,
    replaced,
    rolls,
    total,
    isCritFail,
    isCritSuccess,
  };
}

function encodeInviteSnapshot(payload) {
  try {
    const json = JSON.stringify(payload);
    if (json.length > 28000) return '';
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

function decodeInviteSnapshot(hashStr) {
  try {
    if (!hashStr || !hashStr.includes('grimorio_invite=')) return null;
    const raw = hashStr.split('grimorio_invite=')[1].split('&')[0];
    if (!raw) return null;
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const binary = atob(b64 + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function RaceAvatar({ raceId, isNpc, size = 'md', imageUrl = '' }) {
  const meta = getRaceMeta(raceId, isNpc);
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';

  if (imageUrl) {
    return (
      <div
        className={`${dim} shrink-0 overflow-hidden rounded-xl border ${
          isNpc ? 'border-rose-500/60' : 'border-slate-700'
        } bg-slate-950`}
        title={meta.label}
      >
        <img src={imageUrl} alt={meta.label} className="h-full w-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-xl border ${
        isNpc ? 'border-rose-500/60 bg-rose-950/60 text-rose-200' : 'border-slate-700 text-slate-100'
      } font-bold`}
      style={!isNpc ? { backgroundColor: meta.bg, borderColor: meta.accent } : undefined}
      title={meta.label}
    >
      <span className={size === 'sm' ? 'text-xs' : 'text-sm'}>
        {meta.label.slice(0, 2).toUpperCase()}
      </span>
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
    pm: 5,
    pmMax: 5,
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
  },
  {
    id: 'char_orc',
    name: 'Orc Guerreiro',
    system: '3det',
    race: 'orc',
    isNpc: true,
    onTable: false,
    imageUrl: '',
    attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 },
    hp: 15,
    hpMax: 15,
    pm: 10,
    pmMax: 10,
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
  },
  {
    id: 'char_esqueleto',
    name: 'Esqueleto Errante',
    system: '3det',
    race: 'esqueleto',
    isNpc: true,
    onTable: false,
    imageUrl: '',
    attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 },
    hp: 10,
    hpMax: 10,
    pm: 5,
    pmMax: 5,
    formulas: { ...SHEET_TEMPLATES['3det'].formulas },
  },
];

export default function GrimorioVTT() {
  const [activeRoom, setActiveRoom] = useState({
    code: 'GRIM01',
    name: 'Cronica do Grimorio',
    createdAt: new Date().toISOString(),
  });
  const [role] = useState('master');
  const [members, setMembers] = useState([{ id: 'mem_1', name: 'Mestre', role: 'master' }]);
  const [characters, setCharacters] = useState(DEFAULT_CHARACTERS);
  const [messages, setMessages] = useState([
    {
      id: 'msg_init',
      type: 'narrative',
      author: 'Mestre',
      text: 'A mesa Cronica do Grimorio (GRIM01) esta pronta! Use os botoes de ataque nas fichas ou role dados abaixo.',
      time: nowTime(),
    },
  ]);
  const [activeCharacterId, setActiveCharacterId] = useState('char_cavaleiro');
  const [activeTab, setActiveTab] = useState('narrative');
  const [expandedMsgIds, setExpandedMsgIds] = useState({});

  const [narrativeInput, setNarrativeInput] = useState('');
  const [customDice, setCustomDice] = useState('1d6 + 2');

  const [arenaP1Id, setArenaP1Id] = useState('char_cavaleiro');
  const [arenaP2Id, setArenaP2Id] = useState('char_goblin');
  const [arenaP1Atk, setArenaP1Atk] = useState('atkPhys');
  const [arenaP2Def, setArenaP2Def] = useState('defense');
  const [arenaResult, setArenaResult] = useState(null);

  const [attackerId, setAttackerId] = useState('char_cavaleiro');
  const [defenderId, setDefenderId] = useState('char_goblin');
  const [attackKind, setAttackKind] = useState('atkPhys');
  const [defenseKind, setDefenseKind] = useState('defense');
  const [lastCombat, setLastCombat] = useState(null);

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
  const [copiedField, setCopiedField] = useState('');
  const [publicAppUrl, setPublicAppUrl] = useState(() => {
    try {
      return localStorage.getItem(PUBLIC_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const snap = decodeInviteSnapshot(window.location.hash || '');
        if (snap) {
          if (snap.room) setActiveRoom(snap.room);
          if (Array.isArray(snap.characters) && snap.characters.length > 0) {
            setCharacters(snap.characters);
          }
          if (Array.isArray(snap.messages)) setMessages(snap.messages);
          if (Array.isArray(snap.members) && snap.members.length > 0) setMembers(snap.members);
          return;
        }
        const params = new URLSearchParams(window.location.search || '');
        const roomParam = params.get('room');
        if (roomParam) {
          setActiveRoom((prev) => ({ ...prev, code: roomParam.toUpperCase() }));
        }
      }
    } catch {
      // ignora erro de URL
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}${activeRoom.code}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.room) setActiveRoom(parsed.room);
        if (Array.isArray(parsed?.characters) && parsed.characters.length > 0) {
          setCharacters(parsed.characters);
        }
        if (Array.isArray(parsed?.messages)) setMessages(parsed.messages);
        if (Array.isArray(parsed?.members) && parsed.members.length > 0) setMembers(parsed.members);
        if (parsed?.activeCharacterId) setActiveCharacterId(parsed.activeCharacterId);
      }
    } catch {
      // ignora erro de leitura do storage
    }
  }, [activeRoom.code]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}${activeRoom.code}`,
        JSON.stringify({
          room: activeRoom,
          characters,
          messages,
          members,
          activeCharacterId,
        })
      );
    } catch {
      // ignora erro de cota
    }
  }, [activeRoom, characters, messages, members, activeCharacterId]);

  const tableCharacters = useMemo(() => characters.filter((c) => c.onTable !== false), [characters]);
  const availableCharacters = useMemo(() => characters.filter((c) => c.onTable === false), [characters]);
  const template = SHEET_TEMPLATES[charForm.system] || SHEET_TEMPLATES['3det'];

  const playerPointsSpent = useMemo(() => {
    if (charForm.isNpc) return 0;
    return Object.values(charForm.attrs || {}).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
  }, [charForm]);

  const isPreviewHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const h = window.location.hostname || '';
    return h.includes('localhost') || h.includes('127.0.0.1') || h.includes('googleusercontent') || h === '';
  }, []);

  const inviteLink = useMemo(() => {
    const base =
      publicAppUrl.trim() ||
      (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
    const snap = encodeInviteSnapshot({ room: activeRoom, characters, messages, members });
    const hash = snap ? '#grimorio_invite=' + snap : '';
    return `${base}?room=${encodeURIComponent(activeRoom.code)}${hash}`;
  }, [publicAppUrl, activeRoom, characters, messages, members]);

  function pushMessage(type, author, text, meta = null) {
    setMessages((prev) => [
      { id: uid('msg'), type, author, text, time: nowTime(), meta },
      ...prev,
    ]);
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
    const extra = res.isCritFail ? ' - erro critico (1 no dado)' : '';
    pushMessage('roll', activeChar ? activeChar.name : 'Mestre', `Rolou ${res.expr}: ${res.total}${extra}`, res);
  }

  function handleQuickRoll(ch, formulaKey) {
    const expr =
      ch.formulas?.[formulaKey] || SHEET_TEMPLATES[ch.system || '3det'].formulas[formulaKey] || '1d6';
    const res = rollExpression(expr, ch.attrs || {});
    const labels = { atkPhys: 'ATK Fisico', atkDist: 'PdF', defense: 'Defesa', dodge: 'Esquiva' };
    const extra = res.isCritFail ? ' - erro critico (1 no dado)' : '';
    pushMessage('roll', ch.name, `${labels[formulaKey] || formulaKey} (${expr}) = ${res.total}${extra}`, res);
  }

  function handleAdjustHp(charId, delta) {
    setCharacters((prev) =>
      prev.map((c) => (c.id === charId ? { ...c, hp: Math.min(c.hpMax, (c.hp ?? 0) + delta) } : c))
    );
  }

  function handleToggleTable(charId) {
    setCharacters((prev) =>
      prev.map((c) => (c.id === charId ? { ...c, onTable: c.onTable === false } : c))
    );
  }

  function resolveSingleAttack(atk, def, aKind, dKind) {
    if (!atk || !def) return null;
    const aExpr = atk.formulas?.[aKind] || '1d6';
    const dExpr = def.formulas?.[dKind] || '1d6';
    const atkRoll = rollExpression(aExpr, atk.attrs || {});
    const defRoll = rollExpression(dExpr, def.attrs || {});

    if (atkRoll.isCritFail) {
      return {
        atkRoll,
        defRoll,
        damage: 0,
        summary: `${atk.name} atacou ${def.name}: erro critico (1 no dado)`,
      };
    }

    const damage = Math.max(0, atkRoll.total - defRoll.total);
    if (damage > 0) {
      handleAdjustHp(def.id, -damage);
    }
    const summary =
      damage > 0
        ? `${atk.name} (${atkRoll.total}) acertou ${def.name} (${defRoll.total}) causando ${damage} de dano!`
        : `${def.name} (${defRoll.total}) bloqueou/esquivou do ataque de ${atk.name} (${atkRoll.total}).`;

    return { atkRoll, defRoll, damage, summary };
  }

  function handleTrackerCombat() {
    const atk = characters.find((c) => c.id === attackerId);
    const def = characters.find((c) => c.id === defenderId);
    const res = resolveSingleAttack(atk, def, attackKind, defenseKind);
    if (!res) return;
    setLastCombat(res);
    pushMessage('combat', 'Tracker', res.summary, res);
  }

  function handleArenaDuel(quick = false) {
    const p1 = characters.find((c) => c.id === arenaP1Id);
    const p2 = characters.find((c) => c.id === arenaP2Id);
    if (!p1 || !p2) return;
    const r1 = resolveSingleAttack(p1, p2, arenaP1Atk, arenaP2Def);
    const r2 = quick ? resolveSingleAttack(p2, p1, 'atkPhys', 'defense') : null;
    const winner = r2
      ? r1.damage > r2.damage
        ? p1.name
        : r2.damage > r1.damage
        ? p2.name
        : 'Empate'
      : r1.damage > 0
      ? p1.name
      : p2.name;
    setArenaResult({ winner, r1, r2 });
    pushMessage('combat', 'Arena', `${winner}: ${r1.summary}${r2 ? ` | ${r2.summary}` : ''}`);
  }

  function openNewCharacterModal(preset = null) {
    setEditingCharId(null);
    if (preset) {
      setCharForm({
        name: preset.name,
        system: preset.system || '3det',
        race: preset.race || 'goblin',
        isNpc: true,
        onTable: true,
        imageUrl: '',
        attrs: { ...preset.attrs },
        formulas: { ...SHEET_TEMPLATES[preset.system || '3det'].formulas },
      });
    } else {
      setCharForm({
        name: '',
        system: '3det',
        race: 'humano',
        isNpc: false,
        onTable: true,
        imageUrl: '',
        attrs: { F: 2, H: 2, R: 2, A: 1, PdF: 1 },
        formulas: { ...SHEET_TEMPLATES['3det'].formulas },
      });
    }
    setCharModalOpen(true);
  }

  function openEditCharacterModal(ch) {
    setEditingCharId(ch.id);
    setCharForm({
      name: ch.name,
      system: ch.system || '3det',
      race: ch.race || 'humano',
      isNpc: Boolean(ch.isNpc),
      onTable: ch.onTable !== false,
      imageUrl: ch.imageUrl || '',
      attrs: { ...(ch.attrs || {}) },
      formulas: { ...(ch.formulas || SHEET_TEMPLATES[ch.system || '3det'].formulas) },
    });
    setCharModalOpen(true);
  }

  function handleCharSystemChange(sysId) {
    const tpl = SHEET_TEMPLATES[sysId] || SHEET_TEMPLATES['3det'];
    const attrs = {};
    tpl.attrs.forEach((a) => {
      attrs[a.key] = a.defaultValue;
    });
    setCharForm((prev) => ({
      ...prev,
      system: sysId,
      attrs,
      formulas: { ...tpl.formulas },
    }));
  }

  function handleCharAttrChange(key, value) {
    setCharForm((prev) => ({
      ...prev,
      attrs: { ...prev.attrs, [key]: Number(value) || 0 },
    }));
  }

  function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCharForm((prev) => ({ ...prev, imageUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  }

  function handleSaveCharacter(e) {
    e.preventDefault();
    const name = charForm.name.trim() || 'Sem Nome';
    const hpMax = computeHpFromAttrs(charForm.attrs);
    if (editingCharId) {
      setCharacters((prev) =>
        p

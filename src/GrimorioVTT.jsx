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
​const STORAGE_KEY_PREFIX = 'grimorio_vtt_room_';
const PUBLIC_URL_STORAGE_KEY = 'grimorio_vtt_public_url';
​const SHEET_TEMPLATES = {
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
​const PLAYER_INITIAL_POINTS = 8;
​const PLAYER_RACES = {
humano: {
id: 'humano',
label: 'Humano',
summary: 'Sem bônus ou penalidade',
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
label: 'Anão',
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
​const NPC_RACES = {
goblin: {
id: 'goblin',
label: 'Goblin (NPC)',
summary: 'Batedor ágil',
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
​const NPC_PRESETS = [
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
​function uid(prefix = 'id') {
return ${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)};
}
​function generateRoomCode() {
const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let code = '';
for (let i = 0; i < 6; i += 1) {
code += chars[Math.floor(Math.random() * chars.length)];
}
return code;
}
​function nowTime() {
const d = new Date();
return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
​function getRaceMeta(raceId, isNpc) {
if (isNpc || NPC_RACES[raceId]) {
return NPC_RACES[raceId] || NPC_RACES.goblin;
}
return PLAYER_RACES[raceId] || PLAYER_RACES.humano;
}
​function computeHpFromAttrs(attrs = {}) {
const rVal = Number(attrs.R ?? attrs.RES ?? 1);
return Math.max(5, rVal * 5);
}
​function rollExpression(expr, attrs = {}) {
const raw = String(expr || '1d6').trim();
let replaced = raw;
Object.entries(attrs).forEach(([k, v]) => {
const regex = new RegExp(\\b${k}\\b, 'gi');
replaced = replaced.replace(regex, String(Number(v) || 0));
});
​const diceRegex = /(\d*)d(\d+)/gi;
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
​const cleaned = sumExpr.replace(/[^0-9+-\s]/g, '');
const tokens = cleaned.match(/[+-]?\s*\d+/g) || ['0'];
const total = tokens.reduce((acc, t) => acc + parseInt(t.replace(/\s+/g, ''), 10), 0);
​const isCritFail = rolls.length > 0 && rolls.every((r) => r.val === 1);
const isCritSuccess = rolls.length > 0 && rolls.every((r) => r.val === r.sides);
​return {
expr: raw,
replaced,
rolls,
total,
isCritFail,
isCritSuccess,
};
}
​function encodeInviteSnapshot(payload) {
try {
const json = JSON.stringify(payload);
if (json.length > 28000) return '';
const bytes = new TextEncoder().encode(json);
let binary = '';
for (let i = 0; i < bytes.length; i += 1) {
binary += String.fromCharCode(bytes[i]);
}
return btoa(binary).replace(/+/g, '-').replace(///g, '_').replace(/=+$/, '');
} catch {
return '';
}
}
​function RaceAvatar({ raceId, isNpc, size = 'md', imageUrl = '' }) {
const meta = getRaceMeta(raceId, isNpc);
const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';
​if (imageUrl) {
return (
<div
className={${dim} shrink-0 overflow-hidden rounded-xl border ${ isNpc ? 'border-rose-500/60' : 'border-slate-700' } bg-slate-950}
title={meta.label}
>
<img src={imageUrl} alt={meta.label} className="h-full w-full object-cover" />
</div>
);
}
​if (raceId === 'goblin') {
return (
<div
className={${dim} shrink-0 overflow-hidden rounded-xl border ${ isNpc ? 'border-rose-500/60' : 'border-emerald-500/50' } bg-[#1b2e16]}
title={meta.label}
>
<svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
<rect width="64" height="64" fill="#1e2d18" />
<path d="M4 58 L10 38 L20 44 L44 44 L54 38 L60 58 Z" fill="#090c08" />
<polygon points="3,18 19,24 17,33 9,28" fill="#63964a" stroke="#111a0e" strokeWidth="1.6" strokeLinejoin="round" />
<polygon points="7,21 16,25 15,29" fill="#2e4722" />
<polygon points="61,18 45,24 47,33 55,28" fill="#63964a" stroke="#111a0e" strokeWidth="1.6" strokeLinejoin="round" />
<polygon points="57,21 48,25 49,29" fill="#2e4722" />
<path
d="M18 14 C24 8, 40 8, 46 14 L49 31 C49 42, 41 53, 32 55 C23 53, 15 42, 15 31 Z"
fill="#6fa854"
stroke="#111a0e"
strokeWidth="1.8"
/>
<path d="M18 22 L29 29 L27 32 L17 25 Z" fill="#10180d" />
<path d="M46 22 L35 29 L37 32 L47 25 Z" fill="#10180d" />
<ellipse cx="24" cy="31" rx="4.2" ry="3.2" fill="#f7f099" stroke="#10180d" strokeWidth="1.4" transform="rotate(14 24 31)" />
<circle cx="24.5" cy="31" r="1.2" fill="#10180d" />
<ellipse cx="40" cy="31" rx="4.2" ry="3.2" fill="#f7f099" stroke="#10180d" strokeWidth="1.4" transform="rotate(-14 40 31)" />
<circle cx="39.5" cy="31" r="1.2" fill="#10180d" />
<path d="M32 30 L28 41 C28 44, 36 44, 36 41 Z" fill="#5b8f42" stroke="#111a0e" strokeWidth="1.4" />
<path d="M18 42 Q32 50 46 42 Q43 52 32 52 Q21 52 18 42 Z" fill="#141a12" stroke="#0c120a" strokeWidth="1.2" />
<polygon points="22,44 24,49 26,45" fill="#f8fafc" />
<polygon points="38,45 40,49 42,44" fill="#f8fafc" />
<polygon points="28,46 30,48.5 32,46" fill="#e2e8f0" />
<polygon points="32,46 34,48.5 36,46" fill="#e2e8f0" />
<polygon points="26,50.5 27.5,47.5 29,50.5" fill="#f8fafc" />
<polygon points="35,50.5 36.5,47.5 38,50.5" fill="#f8fafc" />
</svg>
</div>
);
}
​if (raceId === 'orc') {
return (
<div
className={${dim} shrink-0 overflow-hidden rounded-xl border ${ isNpc ? 'border-rose-500/60' : 'border-emerald-700/60' } bg-[#101411]}
title={meta.label}
>
<svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
<rect width="64" height="64" fill="#0d110e" />
<path d="M2 64 C4 48, 12 46, 18 52 L22 64 Z" fill="#9a3412" stroke="#1c0d07" strokeWidth="1.5" />
<path d="M62 64 C60 48, 52 46, 46 52 L42 64 Z" fill="#9a3412" stroke="#1c0d07" strokeWidth="1.5" />
<path d="M12 22 C14 8, 50 8, 52 22 L56 44 L44 58 L20 58 L8 44 Z" fill="#0b0d0c" />
<polygon points="2,20 17,24 16,32 8,28" fill="#4f6457" stroke="#0b0d0c" strokeWidth="1.5" strokeLinejoin="round" />
<polygon points="62,20 47,24 48,32 56,28" fill="#4f6457" stroke="#0b0d0c" strokeWidth="1.5" strokeLinejoin="round" />
<path
d="M17 18 C22 12, 42 12, 47 18 L48 36 C48 48, 41 53, 32 53 C23 53, 16 48, 16 36 Z"
fill="#566b5e"
stroke="#0b0d0c"
strokeWidth="1.6"
/>
<path d="M15 21 L29 27 L27 32 L15 27 Z" fill="#0b0d0c" />
<path d="M49 21 L35 27 L37 32 L49 27 Z" fill="#0b0d0c" />
<ellipse cx="24" cy="29.5" rx="4" ry="2.6" fill="#e5d975" stroke="#0b0d0c" strokeWidth="1.2" transform="rotate(10 24 29.5)" />
<circle cx="24.5" cy="29.5" r="1.2" fill="#0b0d0c" />
<ellipse cx="40" cy="29.5" rx="4" ry="2.6" fill="#e5d975" stroke="#0b0d0c" strokeWidth="1.2" transform="rotate(-10 40 29.5)" />
<circle cx="39.5" cy="29.5" r="1.2" fill="#0b0d0c" />
<path d="M32 29 L26 37 C26 40, 38 40, 38 37 Z" fill="#46574c" stroke="#0b0d0c" strokeWidth="1.2" />
<path d="M18 40 L46 40 L44 49 L20 49 Z" fill="#171211" stroke="#0b0d0c" strokeWidth="1.2" />
<rect x="24" y="40" width="3" height="3" fill="#e2e8f0" />
<rect x="28" y="40" width="3" height="3" fill="#e2e8f0" />
<rect x="33" y="40" width="3" height="3" fill="#e2e8f0" />
<rect x="37" y="40" width="3" height="3" fill="#e2e8f0" />
<polygon points="20,49 22.5,37 25.5,49" fill="#f8fafc" stroke="#0b0d0c" strokeWidth="0.9" />
<polygon points="38.5,49 41.5,37 44,49" fill="#f8fafc" stroke="#0b0d0c" strokeWidth="0.9" />
<path d="M19 49 L32 54 L45 49 L41 56 L23 56 Z" fill="#0b0d0c" />
</svg>
</div>
);
}
​if (raceId === 'esqueleto') {
return (
<div
className={${dim} shrink-0 overflow-hidden rounded-xl border ${ isNpc ? 'border-rose-500/60' : 'border-purple-400/60' } bg-[#101830]}
title={meta.label}
>
<svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
<defs>
<radialGradient id="skelEyeGlow" cx="50%" cy="50%" r="55%">
<stop offset="0%" stopColor="#fda4af" stopOpacity="0.95" />
<stop offset="45%" stopColor="#881337" stopOpacity="0.85" />
<stop offset="100%" stopColor="#09090b" stopOpacity="1" />
</radialGradient>
<linearGradient id="skelBg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0%" stopColor="#1e3a8a" />
<stop offset="60%" stopColor="#0f172a" />
<stop offset="100%" stopColor="#1e1b4b" />
</linearGradient>
</defs>
<rect width="64" height="64" fill="url(#skelBg)" />
<ellipse cx="14" cy="18" rx="18" ry="8" fill="#334155" opacity="0.35" />
<ellipse cx="52" cy="44" rx="16" ry="7" fill="#1e293b" opacity="0.5" />
<path d="M0 64 L0 48 C8 46, 16 50, 22 58 L22 64 Z" fill="#6d28d9" stroke="#1e1b4b" strokeWidth="1.4" />
<path d="M64 64 L64 48 C56 46, 48 50, 42 58 L42 64 Z" fill="#6d28d9" stroke="#1e1b4b" strokeWidth="1.4" />
<path d="M12 52 Q32 45 52 52 L54 64 L10 64 Z" fill="#c7b99a" stroke="#1e1b4b" strokeWidth="1.4" />
<path d="M15 54 Q32 48 49 54 L49 58 Q32 52 15 58 Z" fill="#7c3aed" stroke="#1e1b4b" strokeWidth="1.2" />
<rect x="27" y="42" width="10" height="10" rx="2" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.2" />
<line x1="27" y1="46" x2="37" y2="46" stroke="#475569" strokeWidth="1.1" />
<g transform="rotate(8 32 28)">
<path
d="M17 22 C17 9, 25 5, 34 5 C43 5, 49 11, 48 23 C48 29, 44 33, 42 36 L40 44 L25 44 L23 36 C19 33, 17 28, 17 22 Z"
fill="#f1f5f9"
stroke="#0f172a"
strokeWidth="1.7"
/>
<path d="M22 14 L25 19 L21 24 L19 19 Z" fill="#0f172a" opacity="0.85" />
<path d="M24 30 L27 33 L24 37" fill="none" stroke="#334155" strokeWidth="1.1" />
<ellipse cx="28" cy="24.5" rx="5.5" ry="4.8" fill="url(#skelEyeGlow)" stroke="#09090b" strokeWidth="1.3" transform="rotate(-12 28 24.5)" />
<ellipse cx="40.5" cy="24.5" rx="4.4" ry="4.5" fill="url(#skelEyeGlow)" stroke="#09090b" strokeWidth="1.3" transform="rotate(8 40.5 24.5)" />
<path d="M35 28 L31.5 34.5 L38 34.5 Z" fill="#09090b" />
<path d="M24 37 Q33 41 42 37" fill="none" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" />
<line x1="27" y1="36.5" x2="27" y2="41.5" stroke="#0f172a" strokeWidth="1.2" />
<line x1="30.5" y1="37" x2="30.5" y2="42" stroke="#0f172a" strokeWidth="1.2" />
<line x1="34" y1="37" x2="34" y2="42" stroke="#0f172a" strokeWidth="1.2" />
<line x1="37.5" y1="36.8" x2="37.5" y2="41.5" stroke="#0f172a" strokeWidth="1.2" />
</g>
</svg>
</div>
);
}
​return (
<div
className={${dim} flex shrink-0 items-center justify-center rounded-xl border ${ isNpc ? 'border-rose-500/60 bg-rose-950/60 text-rose-200' : 'border-slate-700 text-slate-100' } font-bold}
style={!isNpc ? { backgroundColor: meta.bg, borderColor: meta.accent } : undefined}
title={meta.label}
>
<span className={size === 'sm' ? 'text-xs' : 'text-sm'}>
{meta.label.slice(0, 2).toUpperCase()}
</span>
</div>
);
}
​const DEFAULT_CHARACTERS = [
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
​export default function GrimorioVTT() {
const [activeRoom, setActiveRoom] = useState({
code: 'GRIM01',
name: 'Crônica do Grimório',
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
text: 'A mesa Crônica do Grimório (GRIM01) está pronta! Use os botões de ataque nas fichas ou role dados abaixo.',
time: nowTime(),
},
]);
const [activeCharacterId, setActiveCharacterId] = useState('char_cavaleiro');
const [activeTab, setActiveTab] = useState('narrative');
const [expandedMsgIds, setExpandedMsgIds] = useState({});
​const [narrativeInput, setNarrativeInput] = useState('');
const [customDice, setCustomDice] = useState('1d6 + 2');
​const [arenaP1Id, setArenaP1Id] = useState('char_cavaleiro');
const [arenaP2Id, setArenaP2Id] = useState('char_goblin');
const [arenaP1Atk, setArenaP1Atk] = useState('atkPhys');
const [arenaP2Def, setArenaP2Def] = useState('defense');
const [arenaResult, setArenaResult] = useState(null);
​const [attackerId, setAttackerId] = useState('char_cavaleiro');
const [defenderId, setDefenderId] = useState('char_goblin');
const [attackKind, setAttackKind] = useState('atkPhys');
const [defenseKind, setDefenseKind] = useState('defense');
const [lastCombat, setLastCombat] = useState(null);
​const [charModalOpen, setCharModalOpen] = useState(false);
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
​const [inviteModalOpen, setInviteModalOpen] = useState(false);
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
​useEffect(() => {
try {
const saved = localStorage.getItem(${STORAGE_KEY_PREFIX}${activeRoom.code});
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
}, []);
​useEffect(() => {
try {
localStorage.setItem(
${STORAGE_KEY_PREFIX}${activeRoom.code},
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
​const tableCharacters = useMemo(() => characters.filter((c) => c.onTable !== false), [characters]);
const availableCharacters = useMemo(() => characters.filter((c) => c.onTable === false), [characters]);
const template = SHEET_TEMPLATES[charForm.system] || SHEET_TEMPLATES['3det'];
​const playerPointsSpent = useMemo(() => {
if (charForm.isNpc) return 0;
return Object.values(charForm.attrs || {}).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
}, [charForm]);
​const isPreviewHost = useMemo(() => {
if (typeof window === 'undefined') return false;
const h = window.location.hostname || '';
return h.includes('localhost') || h.includes('127.0.0.1') || h.includes('googleusercontent') || h === '';
}, []);
​const inviteLink = useMemo(() => {
const base = publicAppUrl.trim() || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');
const snap = encodeInviteSnapshot({ room: activeRoom, characters, messages, members });
const hash = snap ? #grimorio_invite=${snap} : '';
return ${base}?room=${encodeURIComponent(activeRoom.code)}${hash};
}, [publicAppUrl, activeRoom, characters, messages, members]);
​function pushMessage(type, author, text, meta = null) {
setMessages((prev) => [
{ id: uid('msg'), type, author, text, time: nowTime(), meta },
...prev,
]);
}
​function handleSendNarrative(e) {
e.preventDefault();
const txt = narrativeInput.trim();
if (!txt) return;
const activeChar = characters.find((c) => c.id === activeCharacterId);
pushMessage('narrative', activeChar ? activeChar.name : 'Mestre', txt);
setNarrativeInput('');
}
​function handleCustomDiceRoll(e) {
e.preventDefault();
const activeChar = characters.find((c) => c.id === activeCharacterId);
const res = rollExpression(customDice, activeChar?.attrs || {});
const extra = res.isCritFail ? ' — você tirou 1 no dado erro crítico perdeu a vez' : '';
pushMessage('roll', activeChar ? activeChar.name : 'Mestre', Rolou ${res.expr}: ${res.total}${extra}, res);
}
​function handleQuickRoll(ch, formulaKey) {
const expr = ch.formulas?.[formulaKey] || SHEET_TEMPLATES[ch.system || '3det'].formulas[formulaKey] || '1d6';
const res = rollExpression(expr, ch.attrs || {});
const labels = { atkPhys: 'ATK Físico', atkDist: 'PdF', defense: 'Defesa', dodge: 'Esquiva' };
const extra = res.isCritFail ? ' — você tirou 1 no dado erro crítico perdeu a vez' : '';
pushMessage('roll', ch.name, ${labels[formulaKey] || formulaKey} (${expr}) = ${res.total}${extra}, res);
}
​function handleAdjustHp(charId, delta) {
setCharacters((prev) =>
prev.map((c) => (c.id === charId ? { ...c, hp: Math.min(c.hpMax, (c.hp ?? 0) + delta) } : c))
);
}
​function handleToggleTable(charId) {
setCharacters((prev) =>
prev.map((c) => (c.id === charId ? { ...c, onTable: c.onTable === false } : c))
);
}
​function resolveSingleAttack(atk, def, aKind, dKind) {
if (!atk || !def) return null;
const aExpr = atk.formulas?.[aKind] || '1d6';
const dExpr = def.formulas?.[dKind] || '1d6';
const atkRoll = rollExpression(aExpr, atk.attrs || {});
const defRoll = rollExpression(dExpr, def.attrs || {});
​if (atkRoll.isCritFail) {
return {
atkRoll,
defRoll,
damage: 0,
summary: ${atk.name} atacou ${def.name}: você tirou 1 no dado erro crítico perdeu a vez,
};
}
​const damage = Math.max(0, atkRoll.total - defRoll.total);
if (damage > 0) {
handleAdjustHp

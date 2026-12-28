import React, { useEffect, useMemo, useRef, useState } from 'react';
import { initializeApp, getApps } from 'firebase/app';
import {
  get,
  getDatabase,
  limitToFirst,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  query,
  ref,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  ATTR_KEYS,
  CHAR_POINTS,
  CLASSES,
  EQUIPMENT,
  EQUIPMENT_BY_ID,
  EQUIP_SLOTS,
  COLORS,
  LIMITS,
  MSG_PAGE_SIZE,
  NPC_AVATARS,
  NPC_COLORS,
  PLAYER_AVATARS,
  SCHEMA_VERSION,
  clamp,
  d6,
  equipmentBonus,
  equipmentCost,
  generateRoomCode,
  isOwnChar,
  isPredictableRoomCode,
  mergeCharacters,
  mergeMessages,
  normalizeAttrs,
  normalizeChar,
  normalizeMsg,
  normalizeRoomCode,
  pick,
  serializeChar,
  serializeMsg,
  toArray,
  uid,
  validateChar,
  validateMsg,
  weaponOf,
  charStatus,
} from './lib/model.js';
import { SCENE_IMAGES } from './lib/sceneImages.js';
import { FACE_IMAGES, LEGACY_FACE } from './lib/faceImages.js';
import { sfx, soundEnabled, setSoundEnabled } from './lib/sound.js';
import { ITEM_IMAGES } from './lib/itemImages.js';
import { DICE_IMAGE } from './lib/diceImage.js';
import { NARRATOR_IMAGE } from './lib/narratorImage.js';

// Selo de status de saúde (💚 Saudável, 🤕 Machucado, 🩸 Sangrando,
// 😵 Desmaiado, ☠️ Morto).
function StatusBadge({ char, always = false }) {
  const st = charStatus(char.hp, char.hpMax);
  if (!always && st.level === 0) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${st.level >= 2 ? 'animate-pulse' : ''}`}
      style={{ color: st.color, borderColor: `${st.color}88`, background: `${st.color}22` }}
    >
      {st.icon} {st.label}
    </span>
  );
}

// Rosto do personagem: retrato redondo com aro; emojis de sistema
// (📜 ✨ 😵) e legados sem retrato aparecem como emoji mesmo.
const NPC_FACE_BY_NAME = [
  [/xam[ãa]/i, 'n7'], [/goblin/i, 'n1'], [/orc/i, 'n2'], [/esqueleto/i, 'n3'],
  [/vampiro/i, 'n4'], [/zumbi/i, 'n5'], [/dem[ôo]nio/i, 'n8'], [/lobo/i, 'n9'],
  [/drag[ãa]o/i, 'n10'], [/cavaleiro negro/i, 'n11'], [/bruxa/i, 'n12'],
  [/aranha/i, 'n13'], [/troll/i, 'n14'], [/fantasma/i, 'n15'], [/minotauro/i, 'n16'],
];
function Face({ avatar, size = 20, ring, name }) {
  const byName = name && NPC_FACE_BY_NAME.find(([re]) => re.test(name))?.[1];
  const src = (name && /narrador/i.test(name) ? NARRATOR_IMAGE : null)
    || FACE_IMAGES[byName] || FACE_IMAGES[avatar] || FACE_IMAGES[LEGACY_FACE[avatar]];
  if (!src) return <span aria-hidden="true">{avatar}</span>;
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className="inline-block shrink-0 rounded-full object-cover align-[-4px]"
      style={{ width: size, height: size, boxShadow: `0 0 0 1.5px ${ring || 'rgba(196,181,253,0.75)'}, 0 0 8px rgba(124,58,237,0.45)` }}
    />
  );
}
import {
  Crown,
  Dices,
  Droplets,
  Heart,
  MessageCircle,
  Plus,
  ScrollText,
  Send,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';

// Configuração pública do Firebase já usada pelo app publicado.
// A proteção real dos dados depende das regras do Realtime Database
// (idealmente com Firebase Auth) — veja o README.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC2KPlvqH-ru5OVfmzGNgfhrRC_XlV4SwM',
  authDomain: 'grimorio-vtt-43f2b.firebaseapp.com',
  databaseURL: 'https://grimorio-vtt-43f2b-default-rtdb.firebaseio.com',
  projectId: 'grimorio-vtt-43f2b',
  storageBucket: 'grimorio-vtt-43f2b.firebasestorage.app',
  messagingSenderId: '299426889482',
  appId: '1:299426889482:web:8021232ab58e3f3d2804f3',
};

const RANKS = {
  Guerreiro: [[12, 'General'], [10, 'Capitão'], [7, 'Sargento'], [5, 'Guarda']],
  Ladino: [[12, 'Mestre das Sombras'], [10, 'Assassino'], [7, 'Batedor'], [5, 'Furtivo']],
  Feiticeiro: [[12, 'Arquimago'], [10, 'Mestre Arcano'], [7, 'Adepto'], [5, 'Aprendiz']],
  Cavaleiro: [[12, 'Grão-Mestre'], [10, 'Paladino'], [7, 'Cavaleiro'], [5, 'Escudeiro']],
  Mago: [[12, 'Arquimago'], [10, 'Mestre Arcano'], [7, 'Adepto'], [5, 'Aprendiz']],
};
const CLASS_ATTRS = {
  Guerreiro: { F: 2, H: 1, R: 1, A: 1, PdF: 0 },
  Ladino: { F: 1, H: 2, R: 1, A: 0, PdF: 1 },
  Feiticeiro: { F: 0, H: 1, R: 1, A: 1, PdF: 2 },
  Cavaleiro: { F: 2, H: 0, R: 2, A: 1, PdF: 0 },
  Mago: { F: 0, H: 1, R: 1, A: 1, PdF: 2 },
};
const SPELLS_BY_CLASS = {
  Guerreiro: [
    { name: 'Golpe Demolidor', cost: 1, effect: 'Impacto pesado que racha a guarda.' },
    { name: 'Grito de Guerra', cost: 2, effect: 'Onda de choque intimidadora.' },
    { name: 'Fúria do Titã', cost: 3, effect: 'Golpe devastador de aço.' },
  ],
  Ladino: [
    { name: 'Flecha Precisa', cost: 1, effect: 'Disparo certeiro à distância.' },
    { name: 'Lâmina das Sombras', cost: 2, effect: 'Ataque furtivo pelas costas.' },
    { name: 'Chuva de Virotes', cost: 3, effect: 'Rajada letal em sequência.' },
  ],
  Feiticeiro: [
    { name: 'Mísseis Arcanos', cost: 1, effect: 'Projéteis mágicos teleguiados.' },
    { name: 'Pulso de Cajado', cost: 2, effect: 'Descarga arcana concentrada.' },
    { name: 'Cataclismo Ígneo', cost: 3, effect: 'Explosão de fogo avassaladora.' },
  ],
  Cavaleiro: [
    { name: 'Golpe Demolidor', cost: 1, effect: 'Impacto pesado que racha a guarda.' },
    { name: 'Grito de Guerra', cost: 2, effect: 'Onda de choque intimidadora.' },
    { name: 'Fúria do Titã', cost: 3, effect: 'Golpe devastador de aço.' },
  ],
  Mago: [
    { name: 'Mísseis Arcanos', cost: 1, effect: 'Projéteis mágicos teleguiados.' },
    { name: 'Pulso de Cajado', cost: 2, effect: 'Descarga arcana concentrada.' },
    { name: 'Cataclismo Ígneo', cost: 3, effect: 'Explosão de fogo avassaladora.' },
  ],
};
const ACTION_PHRASES = {
  F: [
    'Avança com o peso do corpo e desfere o golpe.',
    'Mira na abertura da guarda e ataca.',
    'Desce a lâmina com um rugido contido.',
    'Investe de ombro baixo buscando quebrar o equilíbrio.',
  ],
  PdF: [
    'Solta o ataque à distância com precisão.',
    'Canaliza o disparo contra o alvo.',
    'Alinha a mira e dispara sem hesitar.',
    'Liberdade de fogo — o projétil corta o ar.',
  ],
  A: [
    'Ergue a defesa e absorve o impacto.',
    'Trava a postura para aparar o golpe.',
    'Coloca o escudo na linha exata do impacto.',
    'Amortece a pancada com o aço.',
  ],
  H: [
    'Desvia no último instante com agilidade.',
    'Gira para fora da linha de ataque.',
    'Salta para trás escapando do alcance.',
    'Finta o ritmo e desliza pelo flanco.',
  ],
  SPELL: [
    'Invoca runas antigas e dispara a técnica.',
    'A mana estala nos dedos ao liberar o feitiço.',
    'O grimório arde em luz enquanto o ataque parte.',
  ],
  D6: [
    'O dado rola sobre a mesa em silêncio.',
    'A sorte decide o próximo lance.',
    'Um giro seco do cubo define o resultado.',
  ],
};
const NO_PM_MSGS = [
  'Tenta canalizar mana, mas só resta faísca vazia!',
  'O grimório silencia — não há PM suficiente!',
];
const KO_MSGS = [
  'Caiu de joelhos e desmaiou no campo de batalha!',
  'Sem forças para continuar de pé, desabou inconsciente!',
];
const DEAD_MSGS = [
  'Seu último suspiro ecoou pela masmorra... está morto!',
  'Sucumbiu aos ferimentos fatais.',
];
const REVIVE_MSGS = ['Abriu os olhos com um suspiro e levantou-se!'];
// Atributo zerado: a ação nem sai do lugar, com frase aleatória de alerta.
const ZERO_ATTR_MSGS = {
  F: [
    'Você tenta atacar, mas não tem força nem pra levantar a arma!',
    'O golpe sai tão fraco que o inimigo nem percebe...',
    'Sem Força, o ataque morre no ar!',
  ],
  PdF: [
    'Você não tem nada pra jogar...',
    'Procura uma pedra no bolso e não acha nada!',
    'Sem PdF, o ataque à distância não sai do lugar!',
    'Você mira, mira... mas não tem com o que atirar!',
  ],
  A: [
    'Você tenta se defender, mas não tem defesa nenhuma!',
    'Sem Armadura, o corpo fica totalmente exposto!',
  ],
  H: [
    'Você tenta esquivar, mas os pés não obedecem!',
    'Sem Habilidade, a esquiva vira um tropeço!',
  ],
};
// Todo erro crítico gera um malefício de acordo com a ação.
const CRIT_MALUS = {
  F: [
    'A arma escapa da mão e corta a própria perna! −1 PV',
    'O golpe volta contra você e abre um corte! −1 PV',
    'Você gira demais e bate a arma no próprio escudo! −1 PV',
  ],
  PdF: [
    'O projétil ricocheteia e volta em você! −1 PV',
    'A mira falha feio e o disparo explode perto demais! −1 PV',
    'A corda estala no rosto e abre um corte! −1 PV',
  ],
  A: [
    'A defesa abre na hora errada e o impacto racha a armadura! −1 PA',
    'O escudo trinca com a pancada mal aparada! −1 PA',
  ],
  H: [
    'Você tropeça e cai de cara no chão! −1 PV',
    'A esquiva vira cambalhota descontrolada! −1 PV',
  ],
  SPELL: [
    'A magia explode nas próprias mãos! −1 PV',
    'O feitiço volta como uma onda de energia! −1 PV',
  ],
  D6: [
    'O dado cai da mesa e some na escuridão...',
    'O dado rola para longe, como se fugisse do destino!',
  ],
};
const ARMOR_BROKEN_MSGS = [
  'As placas estilhaçam e a armadura se parte ao meio!',
  'Um impacto seco racha o aço — a armadura quebrou!',
];
// Cenários com arte de fundo (src/lib/sceneImages.js) escurecida por um
// véu para o chat continuar legível por cima.
const sceneBg = (img, tint) =>
  `linear-gradient(rgba(10,6,26,0.38), rgba(10,6,26,0.68)), radial-gradient(circle at 50% 12%, ${tint}, transparent 60%), url("${img}") center / cover no-repeat, #0b141a`;
const SCENES = [
  { id: 'castle', name: 'Castelo', icon: '🏰', bg: sceneBg(SCENE_IMAGES.castle, 'rgba(129,140,248,0.20)') },
  { id: 'forest', name: 'Floresta', icon: '🌲', bg: sceneBg(SCENE_IMAGES.forest, 'rgba(34,197,94,0.18)') },
  { id: 'cave', name: 'Caverna', icon: '🕳️', bg: sceneBg(SCENE_IMAGES.cave, 'rgba(56,189,248,0.18)') },
  { id: 'village', name: 'Vila Medieval', icon: '🏘️', bg: sceneBg(SCENE_IMAGES.village, 'rgba(245,158,11,0.20)') },
  { id: 'cemetery', name: 'Cemitério', icon: '🪦', bg: sceneBg(SCENE_IMAGES.cemetery, 'rgba(148,163,184,0.18)') },
];
const RANDOM_NAMES = ['Aldric', 'Kael', 'Thorin', 'Dorian', 'Aragorn', 'Garrick', 'Cedric', 'Bram', 'Gandalf', 'Legolas', 'Arya Stark'];
const NPCS = [
  { name: 'Soldado Goblin', attrs: { F: 1, H: 2, R: 1, A: 0, PdF: 1 }, hpMax: 5, avatar: 'n1' },
  { name: 'Guerreiro Goblin', attrs: { F: 2, H: 2, R: 1, A: 1, PdF: 0 }, hpMax: 7, avatar: 'n1' },
  { name: 'Goblin Xamã', attrs: { F: 0, H: 2, R: 1, A: 0, PdF: 2 }, hpMax: 6, avatar: 'n7' },
  { name: 'Soldado Orc', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 9, avatar: 'n2' },
  { name: 'Guerreiro Orc', attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 11, avatar: 'n2' },
  { name: 'General Orc', attrs: { F: 3, H: 2, R: 3, A: 2, PdF: 0 }, hpMax: 15, avatar: 'n2' },
  { name: 'Guerreiro Esqueleto', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 8, avatar: 'n3' },
  { name: 'Mago do Caos', attrs: { F: 0, H: 2, R: 2, A: 0, PdF: 3 }, hpMax: 9, avatar: 'n4' },
  { name: 'Esqueleto', attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 }, hpMax: 5, avatar: 'n3' },
  { name: 'Orc Guerreiro', attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 }, hpMax: 10, avatar: 'n2' },
  { name: 'Lobo Selvagem', attrs: { F: 2, H: 3, R: 1, A: 0, PdF: 0 }, hpMax: 6, avatar: 'n9' },
  { name: 'Dragão Jovem', attrs: { F: 4, H: 2, R: 4, A: 3, PdF: 3 }, hpMax: 25, avatar: 'n10' },
  { name: 'Cavaleiro Negro', attrs: { F: 4, H: 1, R: 3, A: 3, PdF: 0 }, hpMax: 18, avatar: 'n11' },
  { name: 'Bruxa da Floresta', attrs: { F: 0, H: 2, R: 2, A: 0, PdF: 4 }, hpMax: 10, avatar: 'n12' },
  { name: 'Aranha Gigante', attrs: { F: 2, H: 3, R: 2, A: 1, PdF: 0 }, hpMax: 9, avatar: 'n13' },
  { name: 'Troll da Caverna', attrs: { F: 4, H: 0, R: 4, A: 2, PdF: 0 }, hpMax: 20, avatar: 'n14' },
  { name: 'Fantasma', attrs: { F: 1, H: 3, R: 1, A: 0, PdF: 2 }, hpMax: 7, avatar: 'n15' },
  { name: 'Minotauro', attrs: { F: 4, H: 1, R: 3, A: 2, PdF: 0 }, hpMax: 16, avatar: 'n16' },
];

const sumA = (a = {}) => ATTR_KEYS.reduce((s, k) => s + (Number(a?.[k]) || 0), 0);
const getRank = (cls, pts) => (RANKS[cls] || RANKS.Guerreiro).find(([min]) => pts >= min)?.[1] || 'Recruta';
const nowT = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

// Balão na cor do personagem: fundo tingido + borda e brilho da cor da ficha.
const bubbleStyle = (color) => {
  const c = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#8b5cf6';
  return {
    background: `linear-gradient(135deg, ${c}3d, rgba(13,10,31,0.62) 72%)`,
    borderColor: `${c}b3`,
    boxShadow: `0 4px 16px rgba(0,0,0,0.35), 0 0 12px ${c}40, inset 0 1px 0 rgba(255,255,255,0.14)`,
  };
};

const INIT_CHARS = [
  normalizeChar({ id: 'c1', name: 'Aldric', cls: 'Guerreiro', avatar: '🧔🏻', color: '#22c55e', isNpc: false, attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 1 }, hp: 10, hpMax: 10 }),
  normalizeChar({ id: 'npc1', name: 'Esqueleto', cls: 'Guerreiro', avatar: 'n3', color: '#ef4444', isNpc: true, attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 }, hp: 5, hpMax: 5 }),
  normalizeChar({ id: 'npc2', name: 'Orc Guerreiro', cls: 'Guerreiro', avatar: 'n2', color: '#a855f7', isNpc: true, attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 }, hp: 10, hpMax: 10 }),
];
const welcomeMsg = () => normalizeMsg({
  id: uid('m'),
  author: 'Narrador (GM)',
  avatar: '📜',
  hpText: 'PV -',
  rank: 'Mestre',
  isNpc: true,
  color: '#f5d487',
  kind: 'narrate',
  text: 'As portas do Grimório se abrem. Prepare sua ficha e aguarde a narração.',
  time: nowT(),
  ts: Date.now(),
});

const hasValidConfig =
  !FIREBASE_CONFIG.apiKey.startsWith('COLE_AQUI') &&
  !FIREBASE_CONFIG.appId.startsWith('COLE_AQUI');

function getRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeRoomCode(params.get('room')) || 'GRIM01';
  } catch {
    return 'GRIM01';
  }
}

function getPlayerId() {
  try {
    const key = 'grimorio_vtt_player_id';
    let id = localStorage.getItem(key);
    if (!id) {
      id = uid('p');
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'p_temp';
  }
}

function getDraft(roomCode) {
  try {
    return localStorage.getItem(`grimorio_vtt_draft_${roomCode}`) || '';
  } catch {
    return '';
  }
}

// Hash do PIN do GM. Isto NÃO é segurança de verdade: o hash fica legível
// no banco e um PIN curto pode ser quebrado por força bruta. Proteção real
// exige Firebase Auth + regras do banco (fora do escopo desta atualização).
async function hashPin(pin, roomCode) {
  const str = `grimorio_vtt_gm:${roomCode}:${String(pin || '')}`;
  try {
    if (window.crypto?.subtle && window.TextEncoder) {
      const buf = new TextEncoder().encode(str);
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i += 1) {
    h1 = Math.imul(h1 ^ str.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + str.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return `fallback:${h1.toString(16)}${h2.toString(16)}`;
}

export default function GrimorioVTT() {
  const [roomCode, setRoomCode] = useState(getRoomFromUrl);
  const [playerId] = useState(getPlayerId);
  const [view, setView] = useState('chat');
  const [gm, setGm] = useState(false);
  const [gmMode, setGmMode] = useState('narrate');
  const [gmPinPlain, setGmPinPlain] = useState('');
  const [gmPinHash, setGmPinHash] = useState('');
  const [gmModal, setGmModal] = useState(false);
  const [gmInput, setGmInput] = useState('');
  const [gmError, setGmError] = useState('');
  const [chars, setChars] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [, setTempTick] = useState(0);
  const [soundOn, setSoundOn] = useState(soundEnabled());
  const [sceneId, setSceneId] = useState('castle');
  const [sceneBanner, setSceneBanner] = useState('');
  const [activeId, setActiveId] = useState('');
  const [onlineStatus, setOnlineStatus] = useState(hasValidConfig ? 'conectando' : 'local');
  const [connected, setConnected] = useState(false);
  const [authStatus, setAuthStatus] = useState(hasValidConfig ? 'pending' : 'unavailable');
  const [authUid, setAuthUid] = useState(null);
  const [syncError, setSyncError] = useState('');
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [presenceCount, setPresenceCount] = useState(0);
  const [msgLimit, setMsgLimit] = useState(MSG_PAGE_SIZE);
  const [hasOlderMsgs, setHasOlderMsgs] = useState(false);
  const [equipSlot, setEquipSlot] = useState(null);
  const [text, setText] = useState(() => getDraft(getRoomFromUrl()));
  const [showSpecials, setShowSpecials] = useState(false);
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ name: '', cls: 'Guerreiro', color: COLORS[0], avatar: PLAYER_AVATARS[0], isNpc: false, attrs: { ...CLASS_ATTRS.Guerreiro } });
  const [deleteId, setDeleteId] = useState(null);
  const [roomModal, setRoomModal] = useState(false);
  const [roomInput, setRoomInput] = useState('');

  const endRef = useRef(null);
  const charsRef = useRef(chars);
  const msgsRef = useRef(msgs);
  const remoteCharIdsRef = useRef(new Set());
  const schemaUpgradedRef = useRef('');
  const initAttemptedRef = useRef('');
  const slicesRef = useRef({ legacyChars: [], charMap: {}, deleted: {}, legacyMsgs: [], newMsgs: [] });
  const pendingMsgIdsRef = useRef(new Set());
  const localJoinRef = useRef(null);
  const joinedRoomRef = useRef('');
  const prevSceneRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const bannerTimerRef = useRef(null);
  const sessionIdRef = useRef(uid('s'));
  const draftRoomRef = useRef(getRoomFromUrl());

  useEffect(() => { charsRef.current = chars; }, [chars]);
  useEffect(() => { msgsRef.current = msgs; }, [msgs]);
  useEffect(() => {
    const t = setInterval(() => setTempTick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const firebase = useMemo(() => {
    if (!hasValidConfig) return null;
    try {
      const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
      const db = getDatabase(app);
      let auth = null;
      try { auth = getAuth(app); } catch { auth = null; }
      return { db, auth, roomRef: ref(db, `rooms/${roomCode}`) };
    } catch {
      return null;
    }
  }, [roomCode]);

  const showNotice = (msg) => {
    setNotice(msg);
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(''), 2400);
  };

  const showSceneBanner = (scene) => {
    setSceneBanner(`${scene.icon} Cenário: ${scene.name}`);
    clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setSceneBanner(''), 3000);
  };

  // Login anônimo: identidade estável por navegador/aparelho, sem senha.
  // Se o provedor ainda não foi ativado no console do Firebase, o app
  // continua funcionando no modo antigo e avisa — não quebra.
  useEffect(() => {
    if (!firebase) { setAuthStatus('unavailable'); return undefined; }
    if (!firebase.auth) { setAuthStatus('unavailable'); return undefined; }
    let cancelled = false;
    const unsub = onAuthStateChanged(firebase.auth, (user) => {
      if (user && !cancelled) { setAuthUid(user.uid); setAuthStatus('ready'); }
    });
    signInAnonymously(firebase.auth)
      .then((cred) => { if (!cancelled) { setAuthUid(cred.user.uid); setAuthStatus('ready'); } })
      .catch((err) => {
        if (cancelled) return;
        const code = String(err?.code || '');
        if (code.includes('operation-not-allowed') || code.includes('admin-restricted')) {
          setAuthStatus('unavailable');
        } else {
          setAuthStatus('error');
          setSyncError('Não consegui fazer o login anônimo. Verifique a conexão e recarregue.');
        }
      });
    return () => { cancelled = true; unsub(); };
  }, [firebase]);

  // Status real de conexão (não finge "Online" sem socket).
  useEffect(() => {
    if (!firebase) { setConnected(false); return undefined; }
    const unsub = onValue(ref(firebase.db, '.info/connected'), (snap) => {
      setConnected(snap.val() === true);
    }, () => setConnected(false));
    return () => unsub();
  }, [firebase]);

  useEffect(() => {
    if (!firebase) setOnlineStatus('local');
    else if (syncError) setOnlineStatus('erro');
    else if (!connected) setOnlineStatus(roomLoaded ? 'offline' : 'conectando');
    else setOnlineStatus(roomLoaded ? 'online' : 'conectando');
  }, [firebase, connected, roomLoaded, syncError]);

  // Rascunho do chat preservado por sala.
  useEffect(() => {
    if (draftRoomRef.current !== roomCode) return;
    try { localStorage.setItem(`grimorio_vtt_draft_${roomCode}`, text); } catch {}
  }, [text, roomCode]);

  const canSync = Boolean(firebase && roomLoaded && authStatus !== 'pending');
  const reportWriteError = (err) => {
    const code = String(err?.code || err?.message || '');
    if (code.includes('PERMISSION_DENIED') || code.includes('permission')) {
      setSyncError('Sem permissão para gravar nesta sala. Se as regras novas já foram aplicadas, ative o login anônimo no Firebase e recarregue.');
    } else {
      setSyncError('Falha ao sincronizar. Sua alteração ficou neste aparelho; verifique a conexão.');
    }
  };

  // Troca de sala: limpa o estado para nunca escrever dados da sala
  // anterior na nova, e restaura a ficha selecionada localmente.
  useEffect(() => {
    setRoomLoaded(false);
    setGm(false);
    setGmMode('narrate');
    setView('chat');
    setChars([]);
    setMsgs([]);
    setSceneId('castle');
    setGmPinPlain('');
    setGmPinHash('');
    setPresenceCount(0);
    setShowSpecials(false);
    setSyncError('');
    setMsgLimit(MSG_PAGE_SIZE);
    setHasOlderMsgs(false);
    draftRoomRef.current = roomCode;
    setText(getDraft(roomCode));
    slicesRef.current = { legacyChars: [], charMap: {}, deleted: {}, legacyMsgs: [], newMsgs: [] };
    remoteCharIdsRef.current = new Set();
    pendingMsgIdsRef.current = new Set();
    localJoinRef.current = null;
    joinedRoomRef.current = '';
    prevSceneRef.current = null;
    try {
      setActiveId(localStorage.getItem(`grimorio_vtt_active_${roomCode}`) || '');
    } catch {
      setActiveId('');
    }
  }, [roomCode]);

  // Seleção de ficha é local de cada jogador (não sincroniza mais).
  useEffect(() => {
    try {
      if (activeId) localStorage.setItem(`grimorio_vtt_active_${roomCode}`, activeId);
    } catch {}
  }, [activeId, roomCode]);

  // Recompõe fichas/mensagens a partir das fatias (legado + novo).
  const recomputeChars = () => {
    const sl = slicesRef.current;
    remoteCharIdsRef.current = new Set(Object.keys(sl.charMap || {}));
    const merged = mergeCharacters(sl.legacyChars, sl.charMap, sl.deleted);
    if (JSON.stringify(merged) !== JSON.stringify(charsRef.current)) setChars(merged);
    return merged;
  };

  const recomputeMsgs = () => {
    const sl = slicesRef.current;
    const merged = mergeMessages(sl.legacyMsgs, sl.newMsgs);
    const mergedIds = new Set(merged.map((m) => m.id));
    pendingMsgIdsRef.current.forEach((id) => {
      if (mergedIds.has(id)) pendingMsgIdsRef.current.delete(id);
    });
    const pendingLocal = msgsRef.current.filter(
      (m) => pendingMsgIdsRef.current.has(m.id) && !mergedIds.has(m.id)
    );
    const pendingClear = pendingLocal.find((m) => m.kind === 'clear');
    if (pendingClear) {
      const next = [{ ...pendingClear, kind: 'narrate' }];
      if (JSON.stringify(next) !== JSON.stringify(msgsRef.current)) setMsgs(next);
      return;
    }
    const joinLocal =
      localJoinRef.current && localJoinRef.current.expires > Date.now() && !mergedIds.has(localJoinRef.current.msg.id)
        ? [localJoinRef.current.msg]
        : [];
    const next = [...merged, ...pendingLocal, ...joinLocal];
    if (JSON.stringify(next) !== JSON.stringify(msgsRef.current)) setMsgs(next);
  };

  const loadLocalCache = () => {
    try {
      const cached = JSON.parse(localStorage.getItem(`grimorio_vtt_wa_v1_${roomCode}`) || 'null');
      if (cached && charsRef.current.length === 0) {
        setChars(toArray(cached.chars).map(normalizeChar));
        setMsgs(toArray(cached.msgs).map(normalizeMsg));
        if (['castle', 'forest', 'cave', 'village', 'cemetery'].includes(cached.sceneId)) setSceneId(cached.sceneId);
        if (cached.gmPinHash) setGmPinHash(cached.gmPinHash);
      }
    } catch {}
  };

  // Assinatura da sala em fatias: leitura dupla (legado + novo), sem
  // baixar a sala inteira. Espera a tentativa de login anônimo para não
  // assinar sem auth e tomar PERMISSION_DENIED com as regras novas.
  useEffect(() => {
    if (!firebase) {
      loadLocalCache();
      setRoomLoaded(true);
      return undefined;
    }
    if (authStatus === 'pending') return undefined;

    const roomPath = `rooms/${roomCode}`;
    const onError = (err) => {
      const code = String(err?.code || err?.message || '');
      if (code.includes('PERMISSION_DENIED') || code.includes('permission')) {
        setSyncError('Sem permissão para ler esta sala. Ative o login anônimo no console do Firebase (Authentication) e recarregue a página.');
      } else {
        setSyncError('Erro ao sincronizar com a sala. Mostrando a última cópia deste aparelho.');
      }
      loadLocalCache();
      setRoomLoaded(true);
    };

    let firstCharsLoad = true;
    const unsubs = [
      onValue(ref(firebase.db, `${roomPath}/chars`), (snap) => {
        slicesRef.current.legacyChars = toArray(snap.val());
        recomputeChars();
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/characters`), (snap) => {
        setSyncError('');
        slicesRef.current.charMap = snap.val() || {};
        const merged = recomputeChars();
        setRoomLoaded(true);
        if (firstCharsLoad) {
          firstCharsLoad = false;
          if (joinedRoomRef.current !== roomCode) {
            joinedRoomRef.current = roomCode;
            const myChar = merged.find((c) => isOwnChar(c, { uid: authUid, playerId }));
            const joinMsg = normalizeMsg({
              id: uid('join'),
              author: 'Sistema',
              avatar: '👋',
              hpText: `Sala ${roomCode}`,
              rank: 'Aviso',
              isNpc: true,
              color: '#38bdf8',
              kind: 'system',
              text: `${myChar ? myChar.name : 'Um aventureiro'} entrou na mesa.`,
              time: nowT(),
              ts: Date.now(),
            });
            localJoinRef.current = { msg: joinMsg, expires: Date.now() + 5000 };
            setMsgs((prev) => (prev.some((m) => m.id === joinMsg.id) ? prev : [...prev, joinMsg]));
            setTimeout(() => {
              if (localJoinRef.current?.msg.id === joinMsg.id) localJoinRef.current = null;
              setMsgs((prev) => prev.filter((m) => m.id !== joinMsg.id));
            }, 5000);
          }
        }
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/deletedCharacters`), (snap) => {
        slicesRef.current.deleted = snap.val() || {};
        recomputeChars();
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/msgs`), (snap) => {
        slicesRef.current.legacyMsgs = toArray(snap.val());
        recomputeMsgs();
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/sceneId`), (snap) => {
        const remoteScene = ['castle', 'forest', 'cave', 'village', 'cemetery'].includes(snap.val())
          ? snap.val()
          : 'castle';
        if (prevSceneRef.current && prevSceneRef.current !== remoteScene) {
          const sc = SCENES.find((x) => x.id === remoteScene);
          if (sc) showSceneBanner(sc);
        }
        prevSceneRef.current = remoteScene;
        setSceneId(remoteScene);
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/gmPinHash`), (snap) => {
        setGmPinHash(typeof snap.val() === 'string' ? snap.val() : '');
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/gmPin`), (snap) => {
        setGmPinPlain(typeof snap.val() === 'string' ? snap.val() : '');
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/presence`), (snap) => {
        const data = snap.val();
        let count = 0;
        if (data && typeof data === 'object') {
          Object.values(data).forEach((v) => {
            if (v && typeof v === 'object' && v.online === true) count += 1;
            else if (v && typeof v === 'object') count += Object.keys(v).length;
          });
        }
        setPresenceCount(count);
      }, onError),
      onValue(ref(firebase.db, `${roomPath}/schemaVersion`), (snap) => {
        // Sala legada: marca schemaVersion novo. Com as regras aplicadas,
        // uma aba antiga (que grava a sala inteira sem schemaVersion)
        // não consegue mais sobrescrever os dados novos.
        if (snap.val() !== SCHEMA_VERSION && schemaUpgradedRef.current !== roomCode) {
          schemaUpgradedRef.current = roomCode;
          update(firebase.roomRef, { schemaVersion: SCHEMA_VERSION, updatedAt: serverTimestamp() })
            .catch(() => { schemaUpgradedRef.current = ''; });
        }
      }, onError),
    ];

    // Sala nova de verdade? Inicializa no formato novo, sem apagar nada
    // (só roda se não houver ficha, mensagem, cenário nem PIN).
    if (initAttemptedRef.current !== roomCode) {
      initAttemptedRef.current = roomCode;
      const checks = [
        get(ref(firebase.db, `${roomPath}/chars`)),
        get(ref(firebase.db, `${roomPath}/characters`)),
        get(ref(firebase.db, `${roomPath}/msgs`)),
        get(query(ref(firebase.db, `${roomPath}/messages`), orderByChild('createdAt'), limitToFirst(1))),
        get(ref(firebase.db, `${roomPath}/sceneId`)),
        get(ref(firebase.db, `${roomPath}/gmPinHash`)),
        get(ref(firebase.db, `${roomPath}/gmPin`)),
      ];
      Promise.all(checks)
        .then((snaps) => {
          const isEmpty = snaps.every((snap) => !snap.exists() || snap.val() === '' || snap.val() === null);
          if (!isEmpty) return;
          const welcome = welcomeMsg();
          const characters = {};
          INIT_CHARS.forEach((c) => { characters[c.id] = serializeChar(c); });
          update(firebase.roomRef, {
            schemaVersion: SCHEMA_VERSION,
            characters,
            [`messages/${welcome.id}`]: { ...serializeMsg(welcome), createdAt: serverTimestamp() },
            sceneId: 'castle',
            gmPinHash: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(reportWriteError);
        })
        .catch(() => { initAttemptedRef.current = ''; });
    }

    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebase, roomCode, playerId, authStatus]);

  // Mensagens novas: só as últimas N (botão "ver anteriores" amplia).
  useEffect(() => {
    if (!firebase || authStatus === 'pending') return undefined;
    const msgsQuery = query(
      ref(firebase.db, `rooms/${roomCode}/messages`),
      orderByChild('createdAt'),
      limitToLast(msgLimit)
    );
    const unsub = onValue(msgsQuery, (snap) => {
      const data = snap.val() || {};
      slicesRef.current.newMsgs = Object.values(data);
      setHasOlderMsgs(Object.keys(data).length >= msgLimit);
      recomputeMsgs();
    }, () => {});
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebase, roomCode, authStatus, msgLimit]);

  // Presença online: rooms/<código>/presence/<uid>/<sessão>, removida
  // automaticamente ao desconectar. As regras só deixam cada um gravar
  // na própria presença. Sem login (fallback), usa o playerId legado.
  useEffect(() => {
    if (!firebase || !roomLoaded || authStatus === 'pending') return undefined;
    const presenceKey = authUid || playerId;
    const presenceRef = ref(firebase.db, `rooms/${roomCode}/presence/${presenceKey}/${sessionIdRef.current}`);
    const connectedRef = ref(firebase.db, '.info/connected');
    const unsub = onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        onDisconnect(presenceRef).remove().catch(() => {});
        set(presenceRef, { online: true, at: serverTimestamp() }).catch(() => {});
      }
    });
    return () => {
      unsub();
      onDisconnect(presenceRef).cancel().catch(() => {});
      set(presenceRef, null).catch(() => {});
    };
  }, [firebase, roomCode, roomLoaded, authStatus, authUid, playerId]);

  // Cache local (modo local / última cópia conhecida).
  useEffect(() => {
    if (!roomLoaded) return;
    try {
      localStorage.setItem(
        `grimorio_vtt_wa_v1_${roomCode}`,
        JSON.stringify({
          chars,
          msgs: msgs.filter((m) => m.kind !== 'system').slice(-200),
          sceneId,
          gmPinHash,
        })
      );
    } catch {}
  }, [chars, msgs, sceneId, gmPinHash, roomCode, roomLoaded]);

  useEffect(() => {
    if (view === 'chat') endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, view]);

  // Esc fecha os modais.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setModal(false);
      setGmModal(false);
      setRoomModal(false);
      setDeleteId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visibleChars = useMemo(
    () => (gm ? chars : chars.filter((c) => isOwnChar(c, { uid: authUid, playerId }))),
    [chars, gm, playerId, authUid]
  );
  const active = useMemo(
    () => visibleChars.find((c) => c.id === activeId) || visibleChars[0] || null,
    [visibleChars, activeId]
  );
  const activePts = sumA(active?.attrs) + equipmentCost(active?.equipment);
  const activeRank = active?.isNpc ? 'NPC' : getRank(active?.cls, activePts);
  const formPts = sumA(form.attrs);
  const scene = SCENES.find((s) => s.id === sceneId) || SCENES[0];
  const deleteTarget = chars.find((c) => c.id === deleteId) || null;

  const appendMsg = (msg) => {
    const errors = validateMsg(serializeMsg(msg));
    if (errors.length) { showNotice('Mensagem inválida (tamanho ou formato).'); return; }
    setMsgs((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    if (!canSync) return;
    pendingMsgIdsRef.current.add(msg.id);
    // Nó filho por mensagem: append-only, sem transação em array e sem
    // um jogador apagar a mensagem do outro.
    set(ref(firebase.db, `rooms/${roomCode}/messages/${msg.id}`), {
      ...serializeMsg(msg),
      createdAt: serverTimestamp(),
    })
      .then(() => setTimeout(() => pendingMsgIdsRef.current.delete(msg.id), 10000))
      .catch((err) => { reportWriteError(err); });
  };

  const pushMsg = ({ char = null, text: msgText, kind = 'chat', author, avatar, isNpc, color, rank, hpText }) => {
    appendMsg(normalizeMsg({
      id: uid('m'),
      author: author || char?.name || 'Narrador (GM)',
      avatar: avatar || char?.avatar || '📜',
      hpText: hpText || (char
        ? `PV ${char.hp}/${char.hpMax}${charStatus(char.hp, char.hpMax).level >= 1 ? ` • ${charStatus(char.hp, char.hpMax).icon} ${charStatus(char.hp, char.hpMax).label}` : ''}`
        : 'PV -'),
      rank: rank || (char ? (char.isNpc ? 'NPC' : getRank(char.cls, sumA(char.attrs))) : 'Mestre'),
      isNpc: isNpc ?? Boolean(char?.isNpc),
      color: color || char?.color || '#f5d487',
      ownerId: char && !char.isNpc ? char.ownerId : null,
      authorUid: authUid,
      charId: char?.id || null,
      kind,
      text: String(msgText || '').slice(0, 500),
      time: nowT(),
      ts: Date.now(),
    }));
  };

  const narrate = (msgText) =>
    pushMsg({ text: msgText, kind: 'narrate', author: 'Narrador (GM)', avatar: '📜', isNpc: true, color: '#f5d487', rank: 'Mestre', hpText: 'PV -' });

  // Grava uma ficha endereçável em characters/<id> (nunca o array todo).
  const writeChar = (char) => {
    const serialized = serializeChar(char);
    if (validateChar(serialized).length) { showNotice('Ficha inválida (confira nome, classe e atributos).'); return; }
    setChars((prev) => {
      const exists = prev.some((c) => c.id === char.id);
      return exists ? prev.map((c) => (c.id === char.id ? normalizeChar(char) : c)) : [...prev, normalizeChar(char)];
    });
    if (!canSync) return;
    update(firebase.roomRef, {
      [`characters/${char.id}`]: serialized,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: serverTimestamp(),
    }).catch(reportWriteError);
  };

  // PV/PM/PA por transação só naquele campo: dois ajustes simultâneos
  // somam em vez de um sobrescrever o outro. Ficha ainda só no array
  // legado é migrada inteira na primeira alteração.
  const writeStatDelta = (char, key, delta, nextLocal) => {
    const maxKey = key === 'hp' ? 'hpMax' : key === 'pm' ? 'pmMax' : 'paMax';
    const minVal = key === 'hp' ? -1 : 0;
    const updated = { ...char, [key]: nextLocal };
    setChars((prev) => prev.map((c) => (c.id === char.id ? normalizeChar(updated) : c)));
    if (!canSync) return;
    if (!remoteCharIdsRef.current.has(char.id)) { writeChar(updated); return; }
    runTransaction(
      ref(firebase.db, `rooms/${roomCode}/characters/${char.id}/${key}`),
      (current) => clamp(Math.trunc(Number(current ?? char[key]) || 0) + delta, minVal, Number(char[maxKey] ?? 0))
    ).catch(reportWriteError);
  };

  const updateChar = (id, patch) => {
    const existing = charsRef.current.find((c) => c.id === id);
    if (!existing) return;
    const withOwner = { ...existing, ...patch };
    // Vincula a ficha legada ao uid na primeira edição do dono.
    if (authUid && isOwnChar(existing, { uid: authUid, playerId }) && !withOwner.ownerUid) {
      withOwner.ownerUid = authUid;
    }
    writeChar(normalizeChar(withOwner));
  };

  const adjustStat = (char, key, delta) => {
    if (!char) return;
    const maxKey = key === 'hp' ? 'hpMax' : key === 'pm' ? 'pmMax' : 'paMax';
    const minVal = key === 'hp' ? -1 : 0;
    const prev = Number(char[key] ?? 0);
    const next = clamp(prev + delta, minVal, Number(char[maxKey] ?? 0));
    if (next === prev) return;
    const updated = { ...char, [key]: next };
    writeStatDelta(char, key, delta, next);

    if (key === 'hp') {
      const before = charStatus(prev, char.hpMax);
      const after = charStatus(next, char.hpMax);
      if (after.id === 'morto' && before.id !== 'morto') {
        pushMsg({ char: updated, kind: 'dead', avatar: 'n3', text: `☠️ ${pick(DEAD_MSGS)}` });
      } else if (after.level > before.level && after.level >= 1) {
        const kind = after.level >= 3 ? 'ko' : 'zero';
        pushMsg({ char: updated, kind, avatar: after.level >= 3 ? '😵' : undefined, text: `${after.icon} Status: ${after.label}! (PV ${next}/${char.hpMax})` });
      } else if (prev <= 0 && next > 0) {
        pushMsg({ char: updated, kind: 'revive', avatar: '✨', text: pick(REVIVE_MSGS) });
      }
    } else if (key === 'pm' && prev > 0 && next === 0) {
      pushMsg({ char: updated, kind: 'zero', avatar: '✨', text: pick(NO_PM_MSGS) });
    } else if (key === 'pa' && prev > 0 && next === 0) {
      pushMsg({ char: updated, kind: 'armor', avatar: '🛡️', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
    }
  };

  const performRoll = (char, key, label, goChat = false) => {
    if (!char) return;
    let current = char;
    const attrBonus0 = Number(char.attrs?.[key] || 0);
    const eqBonus0 = equipmentBonus(char)[key] || 0;
    if (attrBonus0 + eqBonus0 <= 0) {
      // Atributo zerado (sem bônus de equipamento): não rola, só alerta.
      sfx.alert();
      pushMsg({ char, kind: 'zero', text: `⚠️ ${pick(ZERO_ATTR_MSGS[key] || ZERO_ATTR_MSGS.F)}` });
      if (goChat) setView('chat');
      return;
    }
    if (key === 'A') {
      if (char.pa <= 0) {
        pushMsg({ char, kind: 'armor', avatar: '🛡️', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
        if (goChat) setView('chat');
        return;
      }
      current = { ...char, pa: char.pa - 1 };
      writeStatDelta(char, 'pa', -1, current.pa);
      if (current.pa === 0) {
        pushMsg({ char: current, kind: 'armor', avatar: '🛡️', text: `Armadura quebrada! ${pick(ARMOR_BROKEN_MSGS)}` });
      }
    }
    const attrBonus = Number(char.attrs?.[key] || 0);
    const eqBonus = equipmentBonus(char)[key] || 0;
    const bonus = attrBonus + eqBonus;
    const r = d6();
    const phrase = pick(ACTION_PHRASES[key] || ['Age com precisão.']);
    // Arma gasta durabilidade a cada ataque (erro crítico gasta 2),
    // como o PM no especial e o PA na defesa.
    const weapon = weaponOf(char);
    const usesWeapon = weapon && ((key === 'F' && weapon.bonus.F) || (key === 'PdF' && weapon.bonus.PdF));
    let weaponBroke = false;
    if (usesWeapon && char.weaponDur > 0) {
      const wear = r === 1 ? 2 : 1;
      const nextDur = Math.max(0, char.weaponDur - wear);
      current = { ...current, weaponDur: nextDur };
      writeWeaponDur(char, nextDur);
      weaponBroke = nextDur === 0;
    }
    if (r === 1) {
      sfx.crit();
      // Erro crítico: malefício de acordo com a ação, aplicado na ficha.
      const malus = pick(CRIT_MALUS[key] || CRIT_MALUS.F);
      if (key === 'A') {
        if (current.pa > 0) {
          current = { ...current, pa: current.pa - 1 };
          writeStatDelta(char, 'pa', -1, current.pa);
        }
      } else if (current.hp > -1) {
        current = { ...current, hp: current.hp - 1 };
        writeStatDelta(char, 'hp', -1, current.hp);
      }
      pushMsg({ char: current, kind: 'crit', text: `${label}: ${phrase} — 0 PONTOS. 💀 Malefício: ${malus}` });
    } else {
      ({ F: sfx.sword, PdF: sfx.bow, A: sfx.shield, H: sfx.dodge }[key] || sfx.dice)();
      pushMsg({ char: current, kind: 'roll', text: `${label}: ${phrase} — ${r + bonus} PONTOS` });
    }
    if (weaponBroke) {
      pushMsg({ char: current, kind: 'armor', avatar: '💥', text: `${weapon.name} QUEBROU! Repare na ficha.` });
    }
    if (goChat) setView('chat');
  };

  const rollD6 = () => {
    if (!active) return;
    const r = d6();
    if (r === 1) sfx.crit(); else sfx.dice();
    pushMsg({
      char: active,
      kind: r === 1 ? 'crit' : 'roll',
      text: r === 1
        ? `🎲 1d6: ${pick(ACTION_PHRASES.D6)} — 1 PONTO. 💀 Malefício: ${pick(CRIT_MALUS.D6)}`
        : `🎲 1d6: ${pick(ACTION_PHRASES.D6)} — ${r} PONTOS`,
    });
  };

  const castSpell = (char, spell, goChat = false) => {
    if (!char) return;
    if (char.pm < spell.cost) {
      sfx.alert();
      pushMsg({ char, kind: 'zero', avatar: '✨', text: pick(NO_PM_MSGS) });
      if (goChat) setView('chat');
      return;
    }
    let updated = { ...char, pm: char.pm - spell.cost };
    writeStatDelta(char, 'pm', -spell.cost, updated.pm);
    const roll = d6();
    if (roll === 1) sfx.crit(); else sfx.magic();
    if (roll === 1) {
      const malus = pick(CRIT_MALUS.SPELL);
      if (updated.hp > -1) {
        updated = { ...updated, hp: updated.hp - 1 };
        writeStatDelta(char, 'hp', -1, updated.hp);
      }
      pushMsg({
        char: updated,
        kind: 'crit',
        text: `✨ ${spell.name}: ${pick(ACTION_PHRASES.SPELL)} — 0 PONTOS. 💀 Malefício: ${malus}`,
      });
    } else {
      const dmg = roll + (char.attrs.PdF || char.attrs.F || 1) + (equipmentBonus(char).PdF || 0) + spell.cost;
      pushMsg({
        char: updated,
        kind: 'spell',
        text: `✨ ${spell.name}: ${pick(ACTION_PHRASES.SPELL)} (${spell.effect}) — ${dmg} PONTOS`,
      });
    }
    if (updated.pm === 0) {
      pushMsg({ char: updated, kind: 'zero', avatar: '✨', text: pick(NO_PM_MSGS) });
    }
    setShowSpecials(false);
    if (goChat) setView('chat');
  };

  // Som das mensagens que chegam dos outros jogadores (a primeira carga
  // do histórico não toca nada).
  const lastMsgIdRef = useRef(null);
  useEffect(() => {
    if (!msgs.length) return;
    const last = msgs[msgs.length - 1];
    if (lastMsgIdRef.current === null) { lastMsgIdRef.current = last.id; return; }
    if (last.id === lastMsgIdRef.current) return;
    lastMsgIdRef.current = last.id;
    const mine = (authUid && last.authorUid === authUid)
      || (last.ownerId && (last.ownerId === playerId || last.ownerId === authUid));
    if (mine) return;
    ({ crit: sfx.crit, dead: sfx.death, spell: sfx.magic, roll: sfx.dice, zero: sfx.alert, chat: sfx.pop }[last.kind] || (() => {}))();
  }, [msgs, authUid, playerId]);

  const clearMessages = () => {
    if (!gm) return;
    // Limpar tela sem apagar histórico: marcador append-only que esconde
    // as mensagens anteriores na leitura (kind='clear').
    const clearMsg = normalizeMsg({
      id: uid('m'),
      author: 'Narrador (GM)',
      avatar: '📜',
      hpText: 'PV -',
      rank: 'Mestre',
      isNpc: true,
      color: '#f5d487',
      authorUid: authUid,
      kind: 'clear',
      text: 'Chat limpo pelo GM.',
      time: nowT(),
      ts: Date.now(),
    });
    pendingMsgIdsRef.current = new Set([clearMsg.id]);
    localJoinRef.current = null;
    setMsgs([clearMsg]);
    if (canSync) {
      set(ref(firebase.db, `rooms/${roomCode}/messages/${clearMsg.id}`), {
        ...serializeMsg(clearMsg),
        createdAt: serverTimestamp(),
      }).catch(reportWriteError);
    }
    showNotice('Chat limpo.');
  };

  const changeScene = (id) => {
    if (!gm) return;
    const sc = SCENES.find((s) => s.id === id);
    if (!sc) return;
    prevSceneRef.current = id;
    setSceneId(id);
    showSceneBanner(sc);
    if (canSync) {
      update(firebase.roomRef, {
        sceneId: id,
        schemaVersion: SCHEMA_VERSION,
        updatedAt: serverTimestamp(),
      }).catch(reportWriteError);
    }
  };

  const randomForm = (asNpc) => {
    const cls = pick(['Guerreiro', 'Ladino', 'Feiticeiro']);
    const used = new Set(chars.filter((c) => !c.isNpc).map((c) => c.color));
    return {
      name: asNpc ? `${pick(NPC_AVATARS)} Inimigo` : pick(RANDOM_NAMES),
      cls,
      color: asNpc ? pick(NPC_COLORS) : COLORS.find((x) => !used.has(x)) || pick(COLORS),
      avatar: asNpc ? pick(NPC_AVATARS) : pick(PLAYER_AVATARS),
      isNpc: asNpc,
      attrs: { ...CLASS_ATTRS[cls] },
    };
  };

  const openNew = (asNpc = false) => {
    setEditId(null);
    setForm(randomForm(asNpc));
    setModal(true);
  };

  const openEdit = (char) => {
    if (!char) return;
    setEditId(char.id);
    setForm({
      name: char.name,
      cls: char.cls,
      color: char.color,
      avatar: char.avatar,
      isNpc: char.isNpc,
      attrs: { ...char.attrs },
    });
    setModal(true);
  };

  const saveChar = (e) => {
    e.preventDefault();
    if (!editId && !form.isNpc && formPts > CHAR_POINTS) return;
    const attrs = normalizeAttrs(form.attrs);
    const hpMax = Math.max(5, attrs.R * 5);
    const pmMax = attrs.PdF * 5;
    const paMax = attrs.A * 5;
    const name = form.name.trim().slice(0, 40) || 'Herói';

    if (editId) {
      const existing = chars.find((c) => c.id === editId);
      if (existing) {
        // NPC de preset pode ter PV acima do derivado de R; não reduz.
        const nextHpMax = existing.isNpc ? Math.max(existing.hpMax, hpMax) : hpMax;
        updateChar(editId, {
          name,
          cls: form.cls,
          classe: form.cls,
          color: form.color,
          avatar: form.avatar,
          faceChosen: true,
          attrs,
          hpMax: nextHpMax,
          hp: Math.min(existing.hp, nextHpMax),
          pmMax,
          pm: Math.min(existing.pm, pmMax),
          paMax,
          pa: Math.min(existing.pa, paMax),
        });
      }
    } else {
      const nc = normalizeChar({
        id: uid(form.isNpc ? 'npc' : 'c'),
        name,
        cls: form.cls,
        avatar: form.avatar,
        faceChosen: true,
        color: form.color,
        isNpc: form.isNpc,
        ownerId: form.isNpc ? null : authUid || playerId,
        ownerUid: form.isNpc ? null : authUid,
        attrs,
        hp: hpMax,
        hpMax,
        pm: pmMax,
        pmMax,
        pa: paMax,
        paMax,
      });
      writeChar(nc);
      setActiveId(nc.id);
    }
    setModal(false);
    showNotice('Ficha salva.');
  };

  const addNpc = (preset) => {
    if (!gm) return;
    const pmMax = preset.attrs.PdF * 5;
    const paMax = preset.attrs.A * 5;
    const nc = normalizeChar({
      id: uid('npc'),
      name: preset.name,
      cls: 'Guerreiro',
      avatar: preset.avatar || pick(NPC_AVATARS),
      faceChosen: true,
      color: pick(NPC_COLORS),
      isNpc: true,
      ownerId: null,
      attrs: preset.attrs,
      hp: preset.hpMax,
      hpMax: preset.hpMax,
      pm: pmMax,
      pmMax,
      pa: paMax,
      paMax,
    });
    writeChar(nc);
    setActiveId(nc.id);
  };

  const confirmDelete = () => {
    if (!gm || !deleteTarget) return;
    setChars((p) => p.filter((c) => c.id !== deleteTarget.id));
    if (canSync) {
      // Lápide: some também se a ficha só existia no array legado.
      update(firebase.roomRef, {
        [`characters/${deleteTarget.id}`]: null,
        [`deletedCharacters/${deleteTarget.id}`]: serverTimestamp(),
        schemaVersion: SCHEMA_VERSION,
        updatedAt: serverTimestamp(),
      }).catch(reportWriteError);
    }
    if (activeId === deleteTarget.id) setActiveId('');
    narrate(`Ficha de ${deleteTarget.name} removida pelo GM.`);
    showNotice(`Ficha "${deleteTarget.name}" apagada.`);
    setDeleteId(null);
    setModal(false);
  };

  const pickFace = (char, face) => {
    if (!char || !PLAYER_AVATARS.includes(face)) return;
    updateChar(char.id, { avatar: face, faceChosen: true });
    showNotice('Rosto escolhido!');
  };

  // Durabilidade da arma por transação, igual PV/PM/PA.
  const writeWeaponDur = (char, nextDur) => {
    setChars((prev) => prev.map((c) => (c.id === char.id ? normalizeChar({ ...c, weaponDur: nextDur }) : c)));
    if (!canSync) return;
    if (!remoteCharIdsRef.current.has(char.id)) { writeChar({ ...char, weaponDur: nextDur }); return; }
    runTransaction(
      ref(firebase.db, `rooms/${roomCode}/characters/${char.id}/weaponDur`),
      (current) => clamp(Math.trunc(Number(current ?? char.weaponDur) || 0) - (char.weaponDur - nextDur), 0, 99)
    ).catch(reportWriteError);
  };

  const freePoints = (char) => CHAR_POINTS - sumA(char?.attrs) - equipmentCost(char?.equipment);

  // Equipa/remove item respeitando o orçamento de pontos (NPC e GM
  // editando qualquer ficha não têm limite). Amuleto/coroa mexem no
  // PV/PM máximo ao equipar e desequipar.
  const equipItem = (char, slot, itemId) => {
    if (!char) return;
    const prevItem = char.equipment?.[slot] ? EQUIPMENT_BY_ID[char.equipment[slot]] : null;
    const nextItem = itemId ? EQUIPMENT_BY_ID[itemId] : null;
    if (prevItem?.id === nextItem?.id) { setEquipSlot(null); return; }
    if (!char.isNpc && !gm) {
      const costDelta = (nextItem?.cost || 0) - (prevItem?.cost || 0);
      if (costDelta > freePoints(char)) {
        showNotice(`Pontos insuficientes: você tem ${freePoints(char)} livre(s).`);
        return;
      }
    }
    const equipment = { ...(char.equipment || {}) };
    if (nextItem) equipment[slot] = nextItem.id; else delete equipment[slot];
    const hpMax = Math.max(1, char.hpMax - (prevItem?.hpMax || 0) + (nextItem?.hpMax || 0));
    const pmMax = Math.max(0, char.pmMax - (prevItem?.pmMax || 0) + (nextItem?.pmMax || 0));
    updateChar(char.id, {
      equipment,
      weaponDur: slot === 'arma' ? (nextItem?.dur || 0) : char.weaponDur,
      hpMax, hp: Math.min(char.hp, hpMax),
      pmMax, pm: Math.min(char.pm, pmMax),
    });
    setEquipSlot(null);
    showNotice(nextItem ? `${nextItem.icon} ${nextItem.name} equipado!` : 'Item removido.');
  };

  const repairWeapon = (char) => {
    const weapon = weaponOf(char);
    if (!weapon || char.weaponDur >= weapon.dur) return;
    writeWeaponDur(char, weapon.dur);
    showNotice(`🔨 ${weapon.name} reparada (${weapon.dur}/${weapon.dur}).`);
  };

  const shareWa = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`Entre na mesa ${roomCode} do Grimório VTT: ${url.toString()}`)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const submitRoom = (e) => {
    e.preventDefault();
    const clean = normalizeRoomCode(roomInput);
    if (!clean) {
      showNotice(`Código inválido: use ${LIMITS.roomCodeMin}–${LIMITS.roomCodeMax} letras, números, - ou _.`);
      return;
    }
    setRoomModal(false);
    if (clean === roomCode) return;
    setRoomCode(clean);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', clean);
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const toggleGm = () => {
    if (gm) {
      setGm(false);
      return;
    }
    setGmInput('');
    setGmError('');
    setGmModal(true);
  };

  const submitGm = async (e) => {
    e.preventDefault();
    const typed = gmInput.trim();

    const enterAsGm = () => {
      setGm(true);
      setGmModal(false);
      setGmError('');
      showNotice('Modo GM ativado.');
    };

    const persistHash = async (pin) => {
      const hash = await hashPin(pin, roomCode);
      setGmPinHash(hash);
      setGmPinPlain('');
      if (canSync) {
        // Grava o hash e remove o PIN em texto puro, se houver.
        update(firebase.roomRef, {
          gmPinHash: hash,
          gmPin: null,
          schemaVersion: SCHEMA_VERSION,
          updatedAt: serverTimestamp(),
        }).catch(reportWriteError);
      }
    };

    if (gmPinHash) {
      const candidate = await hashPin(typed, roomCode);
      if (candidate === gmPinHash) enterAsGm();
      else setGmError('Senha incorreta.');
      return;
    }

    if (gmPinPlain) {
      // Migração compatível: PIN antigo em texto puro entra uma vez
      // e é substituído pelo hash.
      if (typed === gmPinPlain) {
        await persistHash(typed);
        enterAsGm();
      } else {
        setGmError('Senha incorreta.');
      }
      return;
    }

    // Sala sem senha: define o PIN já como hash (ou entra sem senha).
    if (typed) await persistHash(typed);
    enterAsGm();
  };

  const sendChat = (e) => {
    e.preventDefault();
    const txt = text.trim().slice(0, 500);
    if (!txt) return;
    if (gm && gmMode === 'narrate') {
      narrate(txt);
    } else if (active) {
      pushMsg({ char: active, kind: 'chat', text: txt });
    } else {
      showNotice('Crie sua ficha para falar na mesa.');
      return;
    }
    setText('');
  };

  const statusLabel =
    onlineStatus === 'online' ? 'Online'
    : onlineStatus === 'conectando' ? 'Conectando'
    : onlineStatus === 'offline' ? 'Offline'
    : onlineStatus === 'erro' ? 'Erro'
    : 'Local';
  const spells = active ? SPELLS_BY_CLASS[active.cls] || SPELLS_BY_CLASS.Guerreiro : [];

  const statControls = (char, key, label, icon, classes) => (
    <div className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 ${classes}`}>
      <span className="flex items-center gap-0.5 font-bold">{icon} {label} {char[key]}/{char[`${key}Max`]}</span>
      <button type="button" aria-label={`Diminuir ${label} de ${char.name}`} onClick={() => adjustStat(char, key, -1)} className="h-5 w-5 rounded bg-black/40 font-bold">-</button>
      <button type="button" aria-label={`Aumentar ${label} de ${char.name}`} onClick={() => adjustStat(char, key, 1)} className="h-5 w-5 rounded bg-black/40 font-bold">+</button>
    </div>
  );

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0b141a] text-[#e9edef]">
      <header className="glass-header shrink-0 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-diablo truncate text-base font-extrabold text-amber-300">✨ Grimório</h1>
              <button
                type="button"
                onClick={() => { setRoomInput(roomCode); setRoomModal(true); }}
                className="rounded bg-[#111b21] px-1.5 py-0.5 font-mono text-[10px] text-amber-300"
                title="Trocar código da sala"
              >
                {roomCode}
              </button>
              <span role="status" aria-label={`Conexão: ${statusLabel}`} className={`inline-flex items-center gap-1 text-[10px] ${onlineStatus === 'online' ? 'text-emerald-400' : onlineStatus === 'erro' ? 'text-rose-400' : 'text-amber-300'}`}>
                <Wifi className="h-3 w-3" /> {statusLabel}
              </span>
              {(onlineStatus === 'online' || onlineStatus === 'offline') && (
                <span className="inline-flex items-center gap-0.5 text-[10px] text-[#a9bcc4]" title="Jogadores online">
                  <Users className="h-3 w-3" /> {presenceCount}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-[#a9bcc4]">
              {gm && gmMode === 'narrate'
                ? 'Narrando como GM'
                : active
                  ? `${active.name} • ${active.isNpc ? 'NPC' : `${active.cls} • ${activeRank}`} (${activePts} pts)`
                  : 'Toque em "+ Ficha" para criar seu personagem.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => openNew(false)} className="rounded-lg bg-indigo-600 px-2 py-1 text-[11px] font-bold">
              <UserPlus className="inline h-3.5 w-3.5" /> Ficha
            </button>
            <button
              type="button"
              onClick={toggleGm}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold ${gm ? 'bg-amber-500 text-slate-950' : 'border border-amber-300/30 bg-[#2a3942] text-amber-300'}`}
            >
              <Crown className="inline h-3.5 w-3.5" /> {gm ? 'GM' : 'Jog.'}
            </button>
            <button
              type="button"
              onClick={() => setSoundOn(setSoundEnabled(!soundOn))}
              className="rounded-lg bg-[#2a3942] p-1.5 text-[11px]"
              title={soundOn ? 'Desligar sons' : 'Ligar sons'}
              aria-label={soundOn ? 'Desligar sons' : 'Ligar sons'}
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
            <button type="button" onClick={shareWa} className="rounded-lg bg-[#2a3942] p-1.5" title="Compartilhar no WhatsApp" aria-label="Compartilhar sala no WhatsApp">
              <Share2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <nav className="mt-2 flex border-t border-white/10">
          <button
            type="button"
            onClick={() => setView('chat')}
            className={`flex flex-1 items-center justify-center gap-1 py-2 text-xs font-bold ${view === 'chat' ? 'border-b-2 border-violet-400 bg-violet-500/10 text-violet-200' : 'text-slate-300'}`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> Chat da Sala
          </button>
          <button
            type="button"
            onClick={() => setView('sheet')}
            className={`font-diablo flex flex-1 items-center justify-center gap-1 py-2 text-xs font-bold ${view === 'sheet' ? 'border-b-2 border-amber-400 bg-amber-500/10 text-amber-200' : 'text-slate-300'}`}
          >
            <ScrollText className="h-3.5 w-3.5" /> Ficha {active ? `(${active.name})` : ''}
          </button>
        </nav>
      </header>

      {notice && (
        <div role="status" aria-live="polite" className="shrink-0 bg-amber-500/20 px-3 py-1 text-center text-[11px] font-semibold text-amber-200">{notice}</div>
      )}
      {authStatus === 'unavailable' && firebase && (
        <div role="alert" className="shrink-0 bg-amber-500/15 px-3 py-1 text-center text-[11px] font-semibold text-amber-200">
          Login anônimo ainda não ativado no Firebase — a sala funciona, mas sem a proteção nova. Ative em Authentication → Anônimo.
        </div>
      )}
      {syncError && (
        <div role="alert" className="shrink-0 bg-rose-500/20 px-3 py-1 text-center text-[11px] font-semibold text-rose-200">{syncError}</div>
      )}
      {!roomLoaded && (
        <div className="shrink-0 bg-[#111b21] px-3 py-1 text-center text-[11px] text-[#a9bcc4]">Conectando à sala {roomCode}…</div>
      )}

      {gm && view === 'chat' && (
        <div className="shrink-0 border-b border-amber-300/15 bg-[#111b21]">
          <div className="flex items-center gap-1.5 overflow-x-auto px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setGmMode(gmMode === 'narrate' ? 'char' : 'narrate')}
              className="shrink-0 rounded-lg bg-purple-700 px-2 py-1 text-[11px] font-bold"
            >
              {gmMode === 'narrate' ? '📜 Narrar' : '🎭 Personagem'}
            </button>
            <button type="button" onClick={() => openNew(true)} className="shrink-0 rounded border border-rose-400/35 bg-rose-900/70 px-2 py-1 text-[10px] font-bold text-rose-200">
              + NPC
            </button>
            {SCENES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => changeScene(s.id)}
                className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${s.id === scene.id ? 'bg-amber-500 text-slate-950' : 'bg-[#2a3942] text-slate-200'}`}
              >
                {s.icon} {s.name}
              </button>
            ))}
            <button type="button" onClick={clearMessages} className="shrink-0 rounded-lg border border-rose-400/35 bg-[#2a3942] px-2 py-1 text-[11px] font-bold text-rose-300">
              <Trash2 className="inline h-3 w-3" /> Limpar
            </button>
          </div>
          <div className="flex gap-1 overflow-x-auto border-t border-rose-500/20 bg-rose-950/30 px-2 py-1">
            {NPCS.map((n) => (
              <button key={n.name} type="button" onClick={() => addNpc(n)} className="shrink-0 rounded bg-rose-900/60 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                <Plus className="inline h-3 w-3" /> {n.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {view === 'chat' ? (
        <>
          <main style={{ background: scene.bg }} className="relative min-h-0 flex-1 overflow-y-auto px-3 py-3">
            {sceneBanner && (
              <div className="sticky top-1 z-20 mx-auto mb-2 w-fit rounded-full border border-amber-300/40 bg-[#182229]/95 px-3.5 py-1 text-center text-[11px] font-bold text-amber-200 shadow">
                {sceneBanner}
              </div>
            )}
            {hasOlderMsgs && (
              <div className="mb-2 text-center">
                <button
                  type="button"
                  onClick={() => setMsgLimit((n) => n + MSG_PAGE_SIZE)}
                  className="rounded-full border border-amber-300/30 bg-[#182229]/95 px-3 py-1 text-[11px] font-bold text-amber-200"
                >
                  Ver mensagens anteriores
                </button>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              {msgs.map((m, mi) => {
                const imgMatch = /^\[IMG:([a-z0-9_-]+)\]\s*/i.exec(m.text || '');
                if (imgMatch) {
                  const imgId = imgMatch[1].toLowerCase();
                  const imgSrc = imgId === 'narrador' ? NARRATOR_IMAGE : (FACE_IMAGES[imgId] || SCENE_IMAGES[imgId] || ITEM_IMAGES[imgId]);
                  if (imgSrc) {
                    const caption = (m.text || '').replace(imgMatch[0], '').trim();
                    return (
                      <div key={m.id} className="narrate-card mx-auto my-1 w-fit max-w-[88%] rounded-2xl p-2 text-center">
                        <img src={imgSrc} alt={caption || 'Imagem da cena'} className="mx-auto aspect-square w-56 max-w-full rounded-xl object-cover object-center shadow-[0_0_18px_rgba(139,92,246,0.45)]" />
                        {caption && <p className="mt-1.5 break-words px-1 text-xs font-bold text-amber-100">{caption}</p>}
                      </div>
                    );
                  }
                }
                const tempMatch = /^\[TEMP:(\d+)\]\s*/.exec(m.text || '');
                if (tempMatch) {
                  const ttl = Math.min(600, Math.max(5, parseInt(tempMatch[1], 10) || 60)) * 1000;
                  if (Date.now() - (m.createdAt || m.ts || 0) > ttl) return null;
                  return (
                    <div key={m.id} className="narrate-card mx-auto my-1 max-w-[88%] rounded-2xl px-3 py-2 text-center">
                      <div className="text-[10px] font-bold text-amber-300"><Face avatar={m.avatar} size={16} name={m.author} /> {m.author}</div>
                      <p className="break-words text-xs text-amber-100">{(m.text || '').replace(tempMatch[0], '')}</p>
                    </div>
                  );
                }
                if (/digitando/i.test(m.text || '')) {
                  const fresh = Date.now() - (m.createdAt || m.ts || 0) < 25000;
                  if (!fresh || mi !== msgs.length - 1) return null;
                  return (
                    <div key={m.id} className="flex max-w-[88%] items-end gap-1.5 self-start">
                      <span className="shrink-0 pb-0.5"><Face avatar={m.avatar} size={46} ring={m.color} name={m.author} /></span>
                      <div style={bubbleStyle(m.color)} className="wa-bubble-other animate-pulse px-3 py-1.5 text-[13px] italic text-violet-100">
                        ✍️ {m.author} digitando...
                      </div>
                    </div>
                  );
                }
                const isNarrate = m.kind === 'narrate' || m.kind === 'system' || m.kind === 'clear';
                const isRoll = m.kind === 'roll' || m.kind === 'spell';
                const isCrit = m.kind === 'crit' || m.kind === 'dead';
                const isAlert = m.kind === 'zero' || m.kind === 'ko' || m.kind === 'armor';
                const hideMeta = isNarrate || /narrador|sistema/i.test(m.author || '');
                const isMe = !isNarrate && ((authUid && m.authorUid === authUid) || (m.ownerId && (m.ownerId === playerId || m.ownerId === authUid)) || (active && m.author === active.name));

                if (isNarrate) {
                  return (
                    <div key={m.id} className="narrate-card mx-auto my-1 max-w-[88%] rounded-2xl px-3 py-1.5 text-center">
                      <div className="text-[10px] font-bold text-amber-300"><Face avatar={m.avatar} size={16} name={m.author} /> {m.author}</div>
                      <p className="break-words text-xs text-amber-100">{m.text}</p>
                      <div className="mt-0.5 text-[10px] text-slate-300">{m.time}</div>
                    </div>
                  );
                }

                if (isRoll || m.kind === 'crit') {
                  const pts = (m.text.match(/(\d+) PONTOS/) || [])[1] || '0';
                  return (
                    <div key={m.id} style={bubbleStyle(m.color)} className={`roll-card flex max-w-[88%] items-center gap-3 px-3 py-2.5 text-[#e9edef] ${isMe ? 'self-end' : 'self-start'}`}>
                      <div className="relative h-16 w-16 shrink-0">
                        <img
                          src={DICE_IMAGE}
                          alt=""
                          className="h-16 w-16 rounded-xl object-cover shadow-[0_0_14px_rgba(139,92,246,0.65)]"
                          style={m.kind === 'crit' ? { filter: 'hue-rotate(115deg) saturate(1.4)' } : undefined}
                        />
                        <span className="absolute inset-0 flex items-center justify-center pb-1 text-2xl font-extrabold text-white [text-shadow:0_0_8px_rgba(76,29,149,0.95),0_2px_4px_rgba(0,0,0,0.8)]">
                          {pts}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-200">
                          <Face avatar={m.avatar} size={26} ring={m.color} name={m.author} /> {m.author} rolou
                          {!hideMeta && <span className="font-normal text-[#a9bcc4]">({m.hpText})</span>}
                        </div>
                        <p className="break-words text-[13px] font-semibold leading-snug">{m.text}</p>
                        {m.kind === 'crit' && (
                          <div className="crit-banner">❌ ERRO CRÍTICO ❌</div>
                        )}
                        <div className="mt-0.5 text-right text-[10px] text-slate-300/70">{m.time} {isMe ? '✓✓' : ''}</div>
                      </div>
                    </div>
                  );
                }

                const bubbleClass = isMe ? 'wa-bubble-me' : 'wa-bubble-other';
                // Fala de personagem: balão de quadrinhos 💬. Se digitar TUDO EM
                // MAIÚSCULAS, vira grito 🗯️ com balão espetado.
                // Narrador/Sistema e alertas mantêm o formato normal.
                const isSpeech = !hideMeta && !isAlert && !isCrit && m.kind !== 'dead';
                const letters = (m.text || '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
                const isShout = isSpeech && letters.length >= 3 && letters === letters.toUpperCase();

                return (
                  <div key={m.id} className={`flex max-w-[88%] items-end gap-1.5 ${isMe ? 'flex-row-reverse self-end' : 'self-start'}`}>
                    <span className="shrink-0 pb-0.5"><Face avatar={m.avatar} size={46} ring={m.color} name={m.author} /></span>
                    <div style={{ ...bubbleStyle(m.color), '--bubble-color': /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#8b5cf6' }} className={`${bubbleClass} ${isShout ? 'shout-bubble' : isSpeech ? (isMe ? 'speech-bubble-me' : 'speech-bubble-other') : ''} min-w-0 px-3 py-1.5 text-[#e9edef]`}>
                    {!isMe && (
                      <div className="text-[11px] font-bold" style={{ color: m.color }}>
                        {m.author}
                        {!hideMeta && <span className="font-normal text-[#a9bcc4]"> ({m.hpText}){m.rank ? ` • ${m.rank}` : ''}</span>}
                      </div>
                    )}
                    {isShout ? (
                      <p className="break-words px-1 py-0.5 text-[15px] font-extrabold uppercase leading-snug tracking-wide">🗯️ {m.text}</p>
                    ) : isSpeech ? (
                      <p className="break-words text-[13px] font-semibold leading-snug">💬 {m.text}</p>
                    ) : (
                      <p className="break-words text-[13px] leading-snug">{m.text}</p>
                    )}
                    {isCrit && (
                      <div className="crit-banner">
                        {m.kind === 'dead' ? '💀 MORTO 💀' : '❌ ERRO CRÍTICO ❌'}
                      </div>
                    )}
                    {isAlert && (
                      <div className="alert-banner">⚠️ ALERTA ⚠️</div>
                    )}
                    <div className="mt-0.5 text-right text-[10px] text-slate-300/70">{m.time} {isMe ? '✓✓' : ''}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div ref={endRef} />
          </main>

          <div className="shrink-0 space-y-2 border-t border-violet-300/20 bg-[#0d0a1f]/85 px-2.5 py-2 backdrop-blur-md">
            {visibleChars.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto">
                {visibleChars.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${c.id === active?.id ? 'btn-arcano ring-1 ring-violet-300' : 'btn-arcano opacity-80'}`}
                  >
                    <Face avatar={c.avatar} size={26} ring={c.color} />
                    <span>{c.name}{c.isNpc ? ' (NPC)' : ''}</span>
                    <span className="text-[#a9bcc4]">{c.hp}/{c.hpMax}</span>
                    <StatusBadge char={c} />
                  </button>
                ))}
              </div>
            )}

            {active ? (
              <div className="flex items-center justify-between gap-2 overflow-x-auto rounded-xl border border-amber-300/20 bg-[#111b21] px-2.5 py-1.5 text-[11px]">
                <span className="flex shrink-0 items-center gap-1.5 font-bold text-amber-300"><Face avatar={active.avatar} size={34} ring={active.color} /> {active.name} <StatusBadge char={active} always /></span>
                <div className="flex shrink-0 items-center gap-2">
                  {statControls(active, 'hp', 'PV', <Heart className="h-3 w-3" />, 'border-rose-500/30 bg-rose-950/40 text-rose-200')}
                  {statControls(active, 'pm', 'PM', <Droplets className="h-3 w-3" />, 'border-sky-500/30 bg-sky-950/40 text-sky-200')}
                  {statControls(active, 'pa', 'PA', <Shield className="h-3 w-3" />, 'border-emerald-500/30 bg-emerald-950/40 text-emerald-200')}
                  {weaponOf(active) && (
                    <span className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${active.weaponDur > 0 ? 'border-amber-400/40 bg-amber-950/40 text-amber-200' : 'border-rose-500/50 bg-rose-950/60 text-rose-200'}`} title={`Durabilidade: ${weaponOf(active).name}`}>
                      {weaponOf(active).icon} {active.weaponDur}/{weaponOf(active).dur}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              !gm && roomLoaded && (
                <button type="button" onClick={() => openNew(false)} className="w-full rounded-xl border border-amber-300/30 bg-[#111b21] px-3 py-2 text-xs font-bold text-amber-300">
                  + Criar meu personagem para entrar na mesa
                </button>
              )
            )}

            {showSpecials && active && (
              <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-amber-300/25 bg-[#0f171d] p-2 sm:grid-cols-3">
                {spells.map((sp) => (
                  <button
                    key={sp.name}
                    type="button"
                    disabled={active.pm < sp.cost}
                    onClick={() => castSpell(active, sp)}
                    className="rounded-lg border border-white/10 bg-[#202c33] p-2 text-left disabled:opacity-40"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                      <span>{sp.name}</span>
                      <span>{sp.cost} PM</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-300">{sp.effect}</div>
                  </button>
                ))}
              </div>
            )}

            {active && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (active.pm <= 0) pushMsg({ char: active, kind: 'zero', avatar: '✨', text: pick(NO_PM_MSGS) });
                    else setShowSpecials(!showSpecials);
                  }}
                  className="btn-arcano-gold flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Especial
                </button>
                {weaponOf(active) && (
                  <button
                    type="button"
                    onClick={() => performRoll(active, weaponOf(active).bonus.PdF ? 'PdF' : 'F', weaponOf(active).name)}
                    className={`btn-arcano-gold shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${active.weaponDur <= 0 ? 'opacity-50' : ''}`}
                    title="Atacar com a arma equipada (gasta durabilidade)"
                  >
                    <img src={ITEM_IMAGES[weaponOf(active).id]} alt="" className="mr-1 inline h-5 w-5 rounded object-cover align-[-4px]" />
                    {weaponOf(active).name} {active.weaponDur}/{weaponOf(active).dur}
                  </button>
                )}
                {[['ATK', 'F', '⚔️'], ['PdF', 'PdF', '💥'], ['Def', 'A', '🛡️'], ['Esq', 'H', '👣']].map(([label, key, icon]) => (
                  <button key={key} type="button" onClick={() => performRoll(active, key, label)} className="btn-arcano shrink-0 rounded-full px-3 py-1.5 text-xs font-bold">
                    {icon} {label}
                  </button>
                ))}
                <button type="button" onClick={rollD6} className="btn-arcano flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold">
                  <Dices className="h-3.5 w-3.5" /> 1d6
                </button>
              </div>
            )}

            <form onSubmit={sendChat} className="flex items-center gap-2">
              <button type="button" onClick={rollD6} aria-label="Rolar 1d6" title="Rolar 1d6" className="btn-arcano flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base">
                🎲
              </button>
              <label htmlFor="chat-input" className="sr-only">Mensagem</label>
              <input
                id="chat-input"
                value={text}
                maxLength={LIMITS.message}
                onChange={(e) => setText(e.target.value)}
                placeholder={gm && gmMode === 'narrate' ? 'Narrar como GM...' : 'Digite sua ação...'}
                className="input-arcano min-w-0 flex-1 rounded-full px-4 py-2 text-sm text-[#e9edef] outline-none placeholder:text-violet-200/50"
              />
              <button type="submit" aria-label="Enviar mensagem" className="btn-send-arcano flex h-10 w-10 shrink-0 items-center justify-center rounded-full" title="Enviar">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </>
      ) : (
        <main className="font-diablo min-h-0 flex-1 overflow-y-auto bg-[#0c0a08] p-3">
          <div className="mx-auto max-w-xl space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {gm && (
                <button type="button" onClick={() => openNew(true)} className="d2-btn-danger rounded px-2.5 py-1 text-xs font-bold">+ NPC</button>
              )}
              {visibleChars.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`${active && active.id === c.id ? 'd2-btn' : 'd2-slot text-[#c7b899]'} rounded px-2.5 py-1 text-xs font-bold`}
                >
                  <Face avatar={c.avatar} size={26} ring={c.color} /> {c.name} {c.isNpc ? '(NPC)' : ''}
                </button>
              ))}
            </div>

            {active ? (
              <div className="d2-panel space-y-4 rounded-md p-4 text-[#e6d6b5]">
                <div className="flex items-center justify-between gap-3 border-b border-[#594626] pb-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Face avatar={active.avatar} size={52} ring={active.color} />
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-bold text-[#f5d487]">{active.name}</h2>
                      <div className="text-xs text-[#cbb892]">
                        {active.isNpc ? 'Inimigo / NPC' : `${active.cls} • ${activeRank} (${activePts} pts)`}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {(gm || isOwnChar(active, { uid: authUid, playerId })) && (
                      <button type="button" onClick={() => openEdit(active)} className="d2-btn rounded px-3 py-1.5 text-xs font-bold">Editar</button>
                    )}
                    {gm && (
                      <button type="button" onClick={() => setDeleteId(active.id)} className="d2-btn-danger rounded px-3 py-1.5 text-xs font-bold">🗑️ Apagar</button>
                    )}
                  </div>
                </div>

                {(!active.faceChosen || gm) && !active.isNpc && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider text-[#c99a42]">Escolha seu rosto</div>
                    <div className="flex flex-wrap gap-1.5">
                      {PLAYER_AVATARS.map((face) => (
                        <button
                          key={face}
                          type="button"
                          onClick={() => pickFace(active, face)}
                          aria-label="Escolher este rosto"
                          className={`rounded-full p-0.5 ${active.avatar === face ? 'ring-2 ring-[#f5d487]' : 'opacity-80 hover:opacity-100'}`}
                        >
                          <Face avatar={face} size={44} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="d2-life flex items-center justify-between rounded p-2.5">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-rose-300">Vida (PV)</div>
                      <div className="flex items-center gap-2 text-lg font-bold text-rose-100">{active.hp} <span className="text-xs opacity-70">/ {active.hpMax}</span> <StatusBadge char={active} always /></div>
                      <div className="mt-1 h-2 w-36 overflow-hidden rounded-full bg-black/50">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(0, Math.min(100, (active.hp / Math.max(1, active.hpMax)) * 100))}%`,
                            background: charStatus(active.hp, active.hpMax).color,
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => adjustStat(active, 'hp', -1)} className="rounded border border-rose-700 bg-rose-950 px-2.5 py-1 text-xs font-bold">-</button>
                      <button type="button" onClick={() => adjustStat(active, 'hp', 1)} className="rounded border border-rose-700 bg-rose-950 px-2.5 py-1 text-xs font-bold">+</button>
                    </div>
                  </div>
                  <div className="d2-mana flex items-center justify-between rounded p-2.5">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-sky-300">Mana (PM)</div>
                      <div className="text-lg font-bold text-sky-100">{active.pm} <span className="text-xs opacity-70">/ {active.pmMax}</span></div>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => adjustStat(active, 'pm', -1)} className="rounded border border-sky-700 bg-sky-950 px-2.5 py-1 text-xs font-bold">-</button>
                      <button type="button" onClick={() => adjustStat(active, 'pm', 1)} className="rounded border border-sky-700 bg-sky-950 px-2.5 py-1 text-xs font-bold">+</button>
                    </div>
                  </div>
                </div>

                <div className="d2-slot flex items-center justify-between rounded p-2.5">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-emerald-300">Armadura (PA)</div>
                    <div className="text-base font-bold text-emerald-100">{active.pa} <span className="text-xs opacity-70">/ {active.paMax}</span></div>
                  </div>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => adjustStat(active, 'pa', -1)} className="d2-btn rounded px-2.5 py-1 text-xs font-bold">-</button>
                    <button type="button" onClick={() => adjustStat(active, 'pa', 1)} className="d2-btn rounded px-2.5 py-1 text-xs font-bold">+</button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] uppercase tracking-wider text-[#c99a42]">Atributos</div>
                  <div className="grid grid-cols-5 gap-2">
                    {ATTR_KEYS.map((k) => (
                      <div key={k} className="d2-slot rounded p-2 text-center">
                        <div className="text-[11px] font-bold text-[#c99a42]">{k}</div>
                        <div className="mt-0.5 text-lg font-bold text-[#f5ebd1]">{active.attrs[k] || 0}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[#c99a42]">Equipamentos</span>
                    {!active.isNpc && (
                      <span className="text-[11px] font-bold text-violet-200">
                        Pontos livres: {Math.max(0, CHAR_POINTS - activePts)}/{CHAR_POINTS}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {EQUIP_SLOTS.map((slot) => {
                      const item = active.equipment?.[slot.id] ? EQUIPMENT_BY_ID[active.equipment[slot.id]] : null;
                      const broken = slot.id === 'arma' && item && active.weaponDur <= 0;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setEquipSlot(slot.id)}
                          className={`btn-arcano rounded-xl px-1 py-2 text-center ${broken ? 'opacity-60' : ''}`}
                          title={`${slot.name}: tocar para trocar`}
                        >
                          <img
                            src={ITEM_IMAGES[item ? item.id : EQUIPMENT.find((i) => i.slot === slot.id)?.id]}
                            alt=""
                            className={`mx-auto h-11 w-11 rounded-lg object-cover ${item ? '' : 'opacity-30 grayscale'}`}
                          />
                          <div className="mt-1 truncate text-[9px] font-bold text-violet-100">
                            {item ? item.name : slot.name}
                          </div>
                          <div className="text-[9px] text-violet-200/70">
                            {item
                              ? slot.id === 'arma'
                                ? broken ? '💥 quebrada' : `${active.weaponDur}/${item.dur} dur.`
                                : `${item.cost} pt${item.cost > 1 ? 's' : ''}`
                              : 'vazio'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#cbb892]">
                    <span>⚔️ ATK {equipmentBonus(active).F >= 0 ? '+' : ''}{equipmentBonus(active).F}</span>
                    <span>💥 PdF {equipmentBonus(active).PdF >= 0 ? '+' : ''}{equipmentBonus(active).PdF}</span>
                    <span>🛡️ Defesa {equipmentBonus(active).A >= 0 ? '+' : ''}{equipmentBonus(active).A}</span>
                    <span>👣 Esquiva {equipmentBonus(active).H >= 0 ? '+' : ''}{equipmentBonus(active).H}</span>
                    {weaponOf(active) && active.weaponDur < weaponOf(active).dur && (
                      <button type="button" onClick={() => repairWeapon(active)} className="btn-arcano-gold rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        🔨 Reparar arma
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] uppercase tracking-wider text-[#c99a42]">Especiais</div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {spells.map((sp) => (
                      <button
                        key={sp.name}
                        type="button"
                        disabled={active.pm < sp.cost}
                        onClick={() => castSpell(active, sp, true)}
                        className="d2-slot rounded p-2 text-left disabled:opacity-40"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-[#f5d487]">
                          <span>{sp.name}</span>
                          <span>{sp.cost} PM</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#cbb892]">{sp.effect}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 border-t border-[#594626] pt-3">
                  {[['ATK', 'F', '⚔️ Atacar'], ['PdF', 'PdF', '💥 PdF'], ['Def', 'A', '🛡️ Defesa'], ['Esq', 'H', '👣 Esquiva']].map(([label, key, btnLabel]) => (
                    <button key={key} type="button" onClick={() => performRoll(active, key, label, true)} className="d2-btn rounded px-3 py-1.5 text-xs font-bold">
                      {btnLabel}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="d2-panel rounded-md p-6 text-center text-sm text-[#cbb892]">
                Nenhuma ficha disponível. Clique em <strong>+ Ficha</strong>{gm ? ' ou + NPC' : ''} para criar uma.
              </div>
            )}
          </div>
        </main>
      )}

      {equipSlot && active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setEquipSlot(null)}>
          <div className="d2-panel max-h-[85dvh] w-full max-w-sm space-y-2 overflow-y-auto rounded-lg p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-diablo text-sm font-bold text-[#f5d487]">
                {EQUIP_SLOTS.find((s) => s.id === equipSlot)?.icon} {EQUIP_SLOTS.find((s) => s.id === equipSlot)?.name}
              </h2>
              {!active.isNpc && <span className="text-[11px] font-bold text-violet-200">Pontos livres: {Math.max(0, CHAR_POINTS - activePts)}</span>}
            </div>
            {EQUIPMENT.filter((i) => i.slot === equipSlot).map((item) => {
              const equipped = active.equipment?.[equipSlot] === item.id;
              const prevCost = active.equipment?.[equipSlot] ? EQUIPMENT_BY_ID[active.equipment[equipSlot]].cost : 0;
              const cantAfford = !active.isNpc && !gm && !equipped && item.cost - prevCost > CHAR_POINTS - activePts;
              const bonusText = [
                ...Object.entries(item.bonus).map(([k, v]) => `${k === 'F' ? 'ATK' : k === 'A' ? 'Defesa' : k === 'H' ? 'Esquiva' : k} ${v > 0 ? '+' : ''}${v}`),
                item.hpMax ? `PV máx +${item.hpMax}` : null,
                item.pmMax ? `PM máx +${item.pmMax}` : null,
                item.dur ? `durabilidade ${item.dur}` : null,
              ].filter(Boolean).join(' • ');
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={cantAfford}
                  onClick={() => equipItem(active, equipSlot, item.id)}
                  className={`btn-arcano flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left disabled:opacity-40 ${equipped ? 'ring-2 ring-amber-300' : ''}`}
                >
                  <img src={ITEM_IMAGES[item.id]} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-violet-50">{item.name}{equipped ? ' ✓' : ''}</span>
                    <span className="block text-[10px] text-violet-200/80">{bonusText}</span>
                  </span>
                  <span className="shrink-0 text-xs font-extrabold text-amber-200">{item.cost} pt{item.cost > 1 ? 's' : ''}</span>
                </button>
              );
            })}
            {active.equipment?.[equipSlot] && (
              <button type="button" onClick={() => equipItem(active, equipSlot, null)} className="w-full rounded-xl border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
                Remover item (devolve os pontos)
              </button>
            )}
            <button type="button" onClick={() => setEquipSlot(null)} className="w-full rounded-xl bg-[#2a2015] px-3 py-2 text-xs font-semibold text-[#e6d6b5]">
              Fechar
            </button>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="d2-panel w-full max-w-xs space-y-3 rounded-lg p-4">
            <h2 className="font-diablo text-sm font-bold text-rose-300">Apagar ficha</h2>
            <p className="text-xs text-[#e6d6b5]">Tem certeza que deseja apagar a ficha de <strong>{deleteTarget.name}</strong>?</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteId(null)} className="rounded bg-[#2a2015] px-3 py-1.5 text-xs">Cancelar</button>
              <button type="button" onClick={confirmDelete} className="d2-btn-danger rounded px-3 py-1.5 text-xs font-bold">Apagar</button>
            </div>
          </div>
        </div>
      )}

      {roomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <form onSubmit={submitRoom} className="w-full max-w-sm space-y-3 rounded-2xl bg-[#202c33] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Trocar código da sala</h2>
              <button type="button" aria-label="Fechar" onClick={() => setRoomModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <label htmlFor="room-input" className="block text-xs font-semibold text-slate-200">Código da sala</label>
            <input
              id="room-input"
              autoFocus
              value={roomInput}
              maxLength={LIMITS.roomCodeMax}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="Ex.: GRIM01"
              className="w-full rounded-lg bg-[#2a3942] px-3 py-2 font-mono text-sm uppercase outline-none"
            />
            {isPredictableRoomCode(roomInput) && (
              <p className="text-[11px] text-amber-300">
                ⚠️ Código previsível: quem adivinhar entra na mesa. Para uma sala nova, gere um código forte.
              </p>
            )}
            <button
              type="button"
              onClick={() => setRoomInput(generateRoomCode())}
              className="w-full rounded-lg border border-amber-300/40 bg-[#111b21] px-3 py-1.5 text-xs font-bold text-amber-300"
            >
              🎲 Gerar código forte para sala nova
            </button>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRoomModal(false)} className="rounded-lg bg-[#2a3942] px-3 py-1.5 text-xs font-semibold">Cancelar</button>
              <button type="submit" className="rounded-lg bg-[#00a884] px-4 py-1.5 text-xs font-bold text-[#111b21]">Entrar</button>
            </div>
          </form>
        </div>
      )}

      {gmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <form onSubmit={submitGm} className="d2-panel w-full max-w-xs space-y-3 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-diablo text-sm font-bold text-amber-300">
                {gmPinHash || gmPinPlain ? 'Entrar como GM' : 'Definir senha do GM'}
              </h2>
              <button type="button" aria-label="Fechar" onClick={() => setGmModal(false)}><X className="h-4 w-4" /></button>
            </div>
            <label htmlFor="gm-pin" className="block text-xs font-semibold text-[#e6d6b5]">Senha do GM</label>
            <input
              id="gm-pin"
              type="password"
              autoFocus
              autoComplete="off"
              value={gmInput}
              onChange={(e) => setGmInput(e.target.value)}
              placeholder={gmPinHash || gmPinPlain ? 'Senha do GM' : 'Crie uma senha (opcional)'}
              className="w-full rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none"
            />
            {gmError && <p className="text-xs text-rose-400">{gmError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGmModal(false)} className="rounded bg-[#2a2015] px-3 py-1.5 text-xs">Cancelar</button>
              <button type="submit" className="d2-btn rounded px-4 py-1.5 text-xs font-bold">Entrar</button>
            </div>
          </form>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3">
          <form onSubmit={saveChar} className="d2-panel max-h-[92dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-lg p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-diablo text-sm font-bold text-[#f5d487]">
                {editId ? 'Editar ficha' : form.isNpc ? 'Novo NPC' : `Nova ficha (máx. ${CHAR_POINTS} pts)`}
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setForm(randomForm(form.isNpc))} className="d2-btn rounded px-2 py-0.5 text-xs">🎲 Aleatório</button>
                <button type="button" aria-label="Fechar" onClick={() => setModal(false)}><X className="h-4 w-4" /></button>
              </div>
            </div>

            <label htmlFor="char-name" className="block text-xs font-semibold text-[#e6d6b5]">Nome</label>
            <input
              id="char-name"
              autoFocus
              value={form.name}
              maxLength={LIMITS.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nome"
              className="w-full rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none"
            />

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="char-class" className="sr-only">Classe</label>
              <select
                id="char-class"
                value={form.cls}
                onChange={(e) => setForm({ ...form, cls: e.target.value })}
                className="rounded border border-[#6b542c] bg-[#0b0907] px-3 py-2 text-sm text-[#f5ebd1] outline-none"
              >
                {CLASSES.map((cl) => <option key={cl} value={cl}>{cl}</option>)}
              </select>
              <div className="flex flex-wrap justify-end gap-1">
                {(form.isNpc ? NPC_COLORS : COLORS).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setForm({ ...form, color: col })}
                    style={{ backgroundColor: col }}
                    className={`h-6 w-6 rounded-full border-2 ${form.color === col ? 'border-white' : 'border-transparent'}`}
                    aria-label={`Cor ${col}`}
                    aria-pressed={form.color === col}
                    title="Cor"
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wider text-[#c99a42]">{form.isNpc ? 'Avatar do NPC' : 'Rosto'}</div>
              <div className="flex flex-wrap gap-1.5">
                {(form.isNpc ? NPC_AVATARS : PLAYER_AVATARS).map((face) => (
                  <button
                    key={face}
                    type="button"
                    onClick={() => setForm({ ...form, avatar: face })}
                    aria-label={`Avatar ${face}`}
                    aria-pressed={form.avatar === face}
                    className={`rounded-full p-0.5 ${form.avatar === face ? 'ring-2 ring-[#f5d487]' : 'opacity-80 hover:opacity-100'}`}
                  >
                    <Face avatar={face} size={44} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {ATTR_KEYS.map((k) => (
                <div key={k} className="d2-slot rounded p-1.5 text-center">
                  <div className="text-[10px] font-bold text-[#c99a42]">{k}</div>
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, attrs: { ...form.attrs, [k]: clamp((form.attrs[k] || 0) - 1, 0, 20) } })}
                      className="rounded bg-[#2a2015] px-1.5 text-xs"
                    >-</button>
                    <span className="text-xs font-bold">{form.attrs[k] || 0}</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, attrs: { ...form.attrs, [k]: clamp((form.attrs[k] || 0) + 1, 0, 20) } })}
                      className="rounded bg-[#2a2015] px-1.5 text-xs"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {gm && editId ? (
                <button type="button" onClick={() => { setModal(false); setDeleteId(editId); }} className="d2-btn-danger rounded px-3 py-1.5 text-xs font-bold">🗑️ Apagar</button>
              ) : (
                <span className={`text-xs ${!editId && !form.isNpc && formPts > CHAR_POINTS ? 'font-bold text-rose-400' : 'text-[#cbb892]'}`}>
                  Pts: {formPts}{!editId && !form.isNpc ? `/${CHAR_POINTS}` : ''} • {form.isNpc ? 'NPC' : getRank(form.cls, formPts)}
                </span>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setModal(false)} className="rounded bg-[#2a2015] px-3 py-1.5 text-xs">Cancelar</button>
                <button
                  type="submit"
                  disabled={!editId && !form.isNpc && formPts > CHAR_POINTS}
                  className="d2-btn rounded px-4 py-1.5 text-xs font-bold disabled:opacity-40"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

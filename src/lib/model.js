// Lógica pura do Grimório VTT: constantes, normalização (leitura dupla
// legado/novo), validação espelhando database.rules.json e utilidades.
// Sem dependência de React/Firebase para poder ser testada com node --test.

export const SCHEMA_VERSION = 2;
export const MSG_PAGE_SIZE = 200;
export const LIMITS = {
  name: 40,
  author: 60,
  message: 500,
  attr: 20,
  statMax: 999,
  roomCodeMin: 3,
  roomCodeMax: 32,
};

export const CLASSES = ['Guerreiro', 'Ladino', 'Feiticeiro', 'Cavaleiro', 'Mago'];
export const SCENE_IDS = ['castle', 'forest', 'cave', 'village', 'cemetery'];
// Rostos são retratos (src/lib/faceImages.js): heróis p1..p12, monstros
// n1..n8. Os emojis antigos seguem aceitos para fichas/mensagens legadas.
export const PLAYER_AVATARS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15', 'p16', 'p17', 'p18', 'p19', 'p20'];
export const NPC_AVATARS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10', 'n11', 'n12', 'n13', 'n14', 'n15', 'n16'];
export const LEGACY_AVATARS = ['🧔🏻', '🧔🏼‍♀️', '🧑🏻', '🧑🏿', '👩🏻', '🧔🏻‍♀️', '👩🏿', '👩🏼', '💀', '👹', '🧟‍♀️', '🥷🏼', '🧛🏾', '🧙'];
export const ALLOWED_AVATARS = [...PLAYER_AVATARS, ...NPC_AVATARS, ...LEGACY_AVATARS, '📜', '👋', '😵', '✨', '🛡️'];
export const COLORS = ['#22c55e', '#38bdf8', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#f59e0b', '#a855f7'];
export const NPC_COLORS = ['#ef4444', '#a855f7', '#eab308'];
export const ALLOWED_CHAR_COLORS = [...new Set([...COLORS, ...NPC_COLORS])];
export const ALLOWED_MSG_COLORS = [...ALLOWED_CHAR_COLORS, '#f5d487'];
export const ATTR_KEYS = ['F', 'H', 'R', 'A', 'PdF'];
export const MSG_KINDS = [
  'chat', 'roll', 'spell', 'crit', 'zero', 'ko', 'dead',
  'revive', 'armor', 'narrate', 'system', 'clear',
];

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// Inteiro uniforme em [0, max) com crypto.getRandomValues e rejeição de
// viés de módulo. `randomValues` é injetável para testes.
export function randomInt(max, randomValues) {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError('max inválido');
  const fill =
    randomValues ||
    ((arr) => {
      if (globalThis.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(arr);
      for (let i = 0; i < arr.length; i += 1) arr[i] = Math.floor(Math.random() * 4294967296);
      return arr;
    });
  const limit = Math.floor(4294967296 / max) * max;
  const buf = new Uint32Array(1);
  let value;
  do {
    fill(buf);
    value = buf[0] >>> 0;
  } while (value >= limit);
  return value % max;
}

export const d6 = (randomValues) => randomInt(6, randomValues) + 1;
export const pick = (arr, randomValues) => arr[randomInt(arr.length, randomValues)];

export function uid(prefix, randomValues) {
  const rand = Array.from({ length: 10 }, () =>
    'abcdefghijklmnopqrstuvwxyz0123456789'[randomInt(36, randomValues)]
  ).join('');
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

// Código de sala forte: 12 símbolos de alfabeto sem ambiguidade (sem
// 0/O/1/I/L) em grupos de 4 => ~59 bits, inviável de adivinhar.
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generateRoomCode(randomValues) {
  const chars = Array.from({ length: 12 }, () => ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length, randomValues)]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function normalizeRoomCode(raw) {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, LIMITS.roomCodeMax);
  return clean.length >= LIMITS.roomCodeMin ? clean : '';
}

// Códigos antigos (GRIM01) continuam válidos, mas são previsíveis: quem
// conhece o padrão entra na sala. Serve só para avisar na interface.
export function isPredictableRoomCode(code) {
  const c = String(code || '').toUpperCase();
  if (c.length < 10) return true;
  if (/^(GRIM|SALA|MESA|RPG|TESTE|DEMO)/.test(c)) return true;
  if (/^\d+$/.test(c.replace(/-/g, ''))) return true;
  if (/^(.)\1+$/.test(c.replace(/-/g, ''))) return true;
  return false;
}

// O Realtime Database pode devolver arrays como objetos; aceita os dois.
// Para mapas id->objeto, devolve os valores.
export function toArray(v) {
  if (Array.isArray(v)) return v.filter(Boolean);
  if (v && typeof v === 'object') return Object.values(v).filter(Boolean);
  return [];
}

export function normalizeAttrs(attrs) {
  const out = {};
  ATTR_KEYS.forEach((k) => {
    out[k] = clamp(Math.trunc(Number(attrs?.[k]) || 0), 0, LIMITS.attr);
  });
  return out;
}


// --- Equipamentos -------------------------------------------------------
// Comprados com os mesmos pontos dos atributos: o orçamento do
// personagem é CHAR_POINTS no total (atributos + equipamentos).
// Um item por espaço; a arma tem durabilidade (weaponDur), gasta a
// cada ataque como o PM gasta no especial e o PA na defesa.
export const CHAR_POINTS = 7;
export const EQUIP_SLOTS = [
  { id: 'arma', name: 'Arma', icon: '⚔️' },
  { id: 'escudo', name: 'Escudo', icon: '🛡️' },
  { id: 'armadura', name: 'Armadura', icon: '🥋' },
  { id: 'elmo', name: 'Elmo', icon: '⛑️' },
  { id: 'amuleto', name: 'Amuleto', icon: '📿' },
  { id: 'anel', name: 'Anel', icon: '💍' },
  { id: 'botas', name: 'Botas', icon: '🥾' },
  { id: 'luvas', name: 'Luvas', icon: '🧤' },
];
// bonus: soma na rolagem do atributo (F=ATK, PdF, A=Defesa, H=Esquiva).
// dur: durabilidade máxima da arma (só slot arma).
export const EQUIPMENT = [
  { id: 'adaga', slot: 'arma', name: 'Adaga', icon: '🗡️', cost: 1, bonus: { F: 1 }, dur: 5 },
  { id: 'espada-curta', slot: 'arma', name: 'Espada curta', icon: '⚔️', cost: 1, bonus: { F: 1 }, dur: 6 },
  { id: 'maca', slot: 'arma', name: 'Maça', icon: '🔨', cost: 1, bonus: { F: 1 }, dur: 8 },
  { id: 'arco-curto', slot: 'arma', name: 'Arco curto', icon: '🏹', cost: 1, bonus: { PdF: 1 }, dur: 5 },
  { id: 'cajado', slot: 'arma', name: 'Cajado arcano', icon: '🪄', cost: 1, bonus: { PdF: 1 }, dur: 5 },
  { id: 'espada-longa', slot: 'arma', name: 'Espada longa', icon: '⚔️', cost: 2, bonus: { F: 2 }, dur: 10 },
  { id: 'machado', slot: 'arma', name: 'Machado de batalha', icon: '🪓', cost: 2, bonus: { F: 2, H: -1 }, dur: 10 },
  { id: 'arco-longo', slot: 'arma', name: 'Arco longo', icon: '🏹', cost: 2, bonus: { PdF: 2 }, dur: 8 },
  { id: 'varinha', slot: 'arma', name: 'Varinha rúnica', icon: '🪄', cost: 2, bonus: { PdF: 2 }, dur: 8 },
  { id: 'escudo-madeira', slot: 'escudo', name: 'Escudo de madeira', icon: '🛡️', cost: 1, bonus: { A: 1 } },
  { id: 'escudo-torre', slot: 'escudo', name: 'Escudo torre', icon: '🛡️', cost: 2, bonus: { A: 2, H: -1 } },
  { id: 'armadura-couro', slot: 'armadura', name: 'Armadura de couro', icon: '🥋', cost: 1, bonus: { A: 1 } },
  { id: 'cota-malha', slot: 'armadura', name: 'Cota de malha', icon: '⛓️', cost: 2, bonus: { A: 2 } },
  { id: 'armadura-placas', slot: 'armadura', name: 'Armadura de placas', icon: '🛡️', cost: 3, bonus: { A: 3, H: -1 } },
  { id: 'elmo-ferro', slot: 'elmo', name: 'Elmo de ferro', icon: '⛑️', cost: 1, bonus: { A: 1 } },
  { id: 'capuz', slot: 'elmo', name: 'Capuz sombrio', icon: '🧕', cost: 1, bonus: { H: 1 } },
  { id: 'coroa-arcana', slot: 'elmo', name: 'Coroa arcana', icon: '👑', cost: 3, bonus: { PdF: 1 }, pmMax: 5 },
  { id: 'amuleto-vida', slot: 'amuleto', name: 'Amuleto da vida', icon: '❤️', cost: 2, bonus: {}, hpMax: 5 },
  { id: 'amuleto-mana', slot: 'amuleto', name: 'Amuleto de mana', icon: '💧', cost: 2, bonus: {}, pmMax: 5 },
  { id: 'anel-forca', slot: 'anel', name: 'Anel da força', icon: '💍', cost: 2, bonus: { F: 1 } },
  { id: 'anel-poder', slot: 'anel', name: 'Anel do poder', icon: '💍', cost: 2, bonus: { PdF: 1 } },
  { id: 'botas-couro', slot: 'botas', name: 'Botas de couro', icon: '🥾', cost: 1, bonus: { H: 1 } },
  { id: 'botas-vento', slot: 'botas', name: 'Botas do vento', icon: '🌪️', cost: 2, bonus: { H: 2 } },
  { id: 'luvas-couro', slot: 'luvas', name: 'Luvas de couro', icon: '🧤', cost: 1, bonus: { F: 1 } },
];
export const EQUIPMENT_BY_ID = Object.fromEntries(EQUIPMENT.map((i) => [i.id, i]));

export function normalizeEquipment(eq) {
  const out = {};
  if (eq && typeof eq === 'object') {
    EQUIP_SLOTS.forEach(({ id: slot }) => {
      const item = EQUIPMENT_BY_ID[eq[slot]];
      if (item && item.slot === slot) out[slot] = item.id;
    });
  }
  return out;
}

export function equipmentCost(equipment) {
  return Object.values(normalizeEquipment(equipment))
    .reduce((s, id) => s + (EQUIPMENT_BY_ID[id]?.cost || 0), 0);
}

// Bônus total dos equipamentos; arma quebrada (weaponDur 0) não soma.
export function equipmentBonus(char) {
  const bonus = { F: 0, H: 0, R: 0, A: 0, PdF: 0 };
  const eq = normalizeEquipment(char?.equipment);
  Object.entries(eq).forEach(([slot, id]) => {
    if (slot === 'arma' && Number(char?.weaponDur ?? 1) <= 0) return;
    const item = EQUIPMENT_BY_ID[id];
    Object.entries(item?.bonus || {}).forEach(([k, v]) => { bonus[k] += v; });
  });
  return bonus;
}

export function weaponOf(char) {
  const id = normalizeEquipment(char?.equipment).arma;
  return id ? EQUIPMENT_BY_ID[id] : null;
}

// Aceita fichas antigas (hp/hpMax/cls/ownerId) e completa os campos novos
// (pm/pa/avatar) com padrões derivados, sem apagar o que já existe.
export function normalizeChar(c, idx = 0) {
  const attrs = normalizeAttrs(c?.attrs);
  const cls = CLASSES.includes(c?.cls) ? c.cls : CLASSES.includes(c?.classe) ? c.classe : 'Guerreiro';
  const isNpc = Boolean(c?.isNpc);
  const hpMax = clamp(Math.trunc(Number(c?.hpMax ?? c?.pvMax) || Math.max(5, attrs.R * 5)), 1, LIMITS.statMax);
  const pmMax = clamp(Math.trunc(Number(c?.pmMax ?? attrs.PdF * 5) || 0), 0, LIMITS.statMax);
  const paMax = clamp(Math.trunc(Number(c?.paMax ?? attrs.A * 5) || 0), 0, LIMITS.statMax);
  const avatar = ALLOWED_AVATARS.includes(c?.avatar) ? c.avatar : isNpc ? 'n3' : 'p3';
  const equipment = normalizeEquipment(c?.equipment);
  const weapon = equipment.arma ? EQUIPMENT_BY_ID[equipment.arma] : null;
  const weaponDur = weapon
    ? clamp(Math.trunc(Number(c?.weaponDur ?? weapon.dur)), 0, weapon.dur)
    : 0;
  return {
    id: String(c?.id || `c_${idx}`).slice(0, 64),
    name: String(c?.name || 'Herói').trim().slice(0, LIMITS.name) || 'Herói',
    cls,
    avatar,
    faceChosen: Boolean(c?.faceChosen || c?.avatar),
    color: ALLOWED_CHAR_COLORS.includes(c?.color) ? c.color : isNpc ? '#ef4444' : COLORS[0],
    isNpc,
    ownerId: c?.ownerId ? String(c.ownerId).slice(0, 64) : null,
    ownerUid: c?.ownerUid ? String(c.ownerUid).slice(0, 64) : null,
    attrs,
    hp: clamp(Math.trunc(Number(c?.hp ?? c?.pv ?? hpMax)), -1, hpMax),
    hpMax,
    pm: clamp(Math.trunc(Number(c?.pm ?? pmMax)), 0, pmMax),
    pmMax,
    pa: clamp(Math.trunc(Number(c?.pa ?? paMax)), 0, paMax),
    paMax,
    equipment,
    weaponDur,
  };
}

// Forma gravada em characters/<id>: só campos permitidos pelas regras,
// sem nulls (o RTDB apaga null) e sem o duplicado legado `classe`.
export function serializeChar(c) {
  const n = normalizeChar(c);
  const out = {
    id: n.id,
    name: n.name,
    cls: n.cls,
    avatar: n.avatar,
    faceChosen: n.faceChosen,
    color: n.color,
    isNpc: n.isNpc,
    attrs: n.attrs,
    hp: n.hp,
    hpMax: n.hpMax,
    pm: n.pm,
    pmMax: n.pmMax,
    pa: n.pa,
    paMax: n.paMax,
    weaponDur: n.weaponDur,
  };
  if (Object.keys(n.equipment).length) out.equipment = n.equipment;
  if (n.ownerId) out.ownerId = n.ownerId;
  if (n.ownerUid) out.ownerUid = n.ownerUid;
  return out;
}

export function validateChar(c) {
  const errors = [];
  const n = c || {};
  if (!n.id || String(n.id).length > 64) errors.push('id');
  if (!n.name || String(n.name).trim().length < 1 || String(n.name).length > LIMITS.name) errors.push('name');
  if (!CLASSES.includes(n.cls)) errors.push('cls');
  if (!ALLOWED_AVATARS.includes(n.avatar)) errors.push('avatar');
  if (!ALLOWED_CHAR_COLORS.includes(n.color)) errors.push('color');
  ATTR_KEYS.forEach((k) => {
    const v = n.attrs?.[k];
    if (!Number.isInteger(v) || v < 0 || v > LIMITS.attr) errors.push(`attrs.${k}`);
  });
  const stat = (key, min) => {
    if (!Number.isInteger(n[key]) || n[key] < min || n[key] > LIMITS.statMax) errors.push(key);
  };
  stat('hp', -1); stat('hpMax', 1); stat('pm', 0); stat('pmMax', 0); stat('pa', 0); stat('paMax', 0);
  if (Number.isInteger(n.hp) && Number.isInteger(n.hpMax) && n.hp > n.hpMax) errors.push('hp>hpMax');
  if (Number.isInteger(n.pm) && Number.isInteger(n.pmMax) && n.pm > n.pmMax) errors.push('pm>pmMax');
  if (Number.isInteger(n.pa) && Number.isInteger(n.paMax) && n.pa > n.paMax) errors.push('pa>paMax');
  if (n.equipment !== undefined) {
    const eq = normalizeEquipment(n.equipment);
    if (JSON.stringify(eq) !== JSON.stringify(n.equipment)) errors.push('equipment');
  }
  if (n.weaponDur !== undefined && (!Number.isInteger(n.weaponDur) || n.weaponDur < 0 || n.weaponDur > 99)) {
    errors.push('weaponDur');
  }
  return errors;
}

// Leitura dupla de personagens: array legado `chars` + mapa novo
// `characters/<id>` (o novo vence por id) menos lápides de exclusão.
export function mergeCharacters(legacyChars, charactersMap, deletedMap) {
  const byId = new Map();
  toArray(legacyChars).forEach((c, i) => {
    const n = normalizeChar(c, i);
    byId.set(n.id, n);
  });
  if (charactersMap && typeof charactersMap === 'object') {
    Object.entries(charactersMap).forEach(([id, c]) => {
      if (!c || typeof c !== 'object') return;
      byId.set(id, normalizeChar({ ...c, id }, byId.size));
    });
  }
  if (deletedMap && typeof deletedMap === 'object') {
    Object.keys(deletedMap).forEach((id) => byId.delete(id));
  }
  return [...byId.values()];
}

// Aceita mensagens antigas (author/hpText/rank) e novas
// (kind/avatar/createdAt/authorUid/charId).
export function normalizeMsg(m, idx = 0) {
  const author = String(m?.author || m?.sender || 'Mestre').slice(0, LIMITS.author);
  const text = String(m?.text || '').slice(0, LIMITS.message);
  let kind = MSG_KINDS.includes(m?.kind) ? m.kind : null;
  if (!kind) {
    if (author === 'Mestre' || author === 'Narrador (GM)') kind = 'narrate';
    else if (/erro cr[ií]tico/i.test(text)) kind = 'crit';
    else if (/rolou 1d6|\(1d6\+/i.test(text)) kind = 'roll';
    else kind = 'chat';
  }
  const createdAt = Number(m?.createdAt) || 0;
  const ts = Number(m?.ts) || createdAt || 0;
  return {
    id: String(m?.id || `m_${idx}`).slice(0, 64),
    author,
    avatar: ALLOWED_AVATARS.includes(m?.avatar) ? m.avatar : kind === 'narrate' || kind === 'clear' ? '📜' : m?.isNpc ? 'n3' : 'p3',
    hpText: String(m?.hpText || 'PV -').slice(0, 20),
    rank: String(m?.rank || (m?.isNpc ? 'NPC' : '')).slice(0, 40),
    isNpc: Boolean(m?.isNpc),
    color: ALLOWED_MSG_COLORS.includes(m?.color) ? m.color : '#22c55e',
    ownerId: m?.ownerId ? String(m.ownerId).slice(0, 64) : null,
    authorUid: m?.authorUid ? String(m.authorUid).slice(0, 64) : null,
    charId: m?.charId ? String(m.charId).slice(0, 64) : null,
    kind,
    text,
    time: String(m?.time || '').slice(0, 10),
    ts,
    createdAt,
  };
}

// Forma gravada em messages/<id> (createdAt entra como serverTimestamp
// no cliente; aqui vai o valor numérico quando já existe).
export function serializeMsg(m) {
  const n = normalizeMsg(m);
  const out = {
    id: n.id,
    author: n.author,
    avatar: n.avatar,
    hpText: n.hpText,
    rank: n.rank,
    isNpc: n.isNpc,
    color: n.color,
    kind: n.kind,
    text: n.text,
    time: n.time,
    ts: n.ts,
  };
  if (n.ownerId) out.ownerId = n.ownerId;
  if (n.authorUid) out.authorUid = n.authorUid;
  if (n.charId) out.charId = n.charId;
  if (n.createdAt) out.createdAt = n.createdAt;
  return out;
}

export function validateMsg(m) {
  const errors = [];
  const n = m || {};
  if (!n.id || String(n.id).length > 64) errors.push('id');
  if (!n.author || String(n.author).length > LIMITS.author) errors.push('author');
  if (!n.text || String(n.text).length > LIMITS.message) errors.push('text');
  if (!MSG_KINDS.includes(n.kind)) errors.push('kind');
  if (!ALLOWED_AVATARS.includes(n.avatar)) errors.push('avatar');
  if (!ALLOWED_MSG_COLORS.includes(n.color)) errors.push('color');
  if (String(n.hpText || '').length > 20) errors.push('hpText');
  if (String(n.rank || '').length > 40) errors.push('rank');
  if (String(n.time || '').length > 10) errors.push('time');
  return errors;
}

const msgSortKey = (m) => m.createdAt || m.ts || 0;

// Leitura dupla de mensagens: array legado `msgs` (ordem original) +
// mapa novo `messages/<id>` ordenado por createdAt. Uma mensagem
// kind='clear' esconde tudo que veio antes dela (limpar tela sem
// apagar histórico no banco — append-only de verdade).
export function mergeMessages(legacyMsgs, messagesMapOrArray, { includeCleared = false } = {}) {
  const legacy = toArray(legacyMsgs).map((m, i) => normalizeMsg(m, i));
  const fresh = toArray(messagesMapOrArray)
    .map((m, i) => normalizeMsg(m, i))
    .sort((a, b) => msgSortKey(a) - msgSortKey(b) || a.id.localeCompare(b.id));

  const seen = new Set();
  const merged = [];
  [...legacy, ...fresh].forEach((m) => {
    if (seen.has(m.id)) return;
    seen.add(m.id);
    merged.push(m);
  });

  if (includeCleared) return merged;
  let clearIdx = -1;
  merged.forEach((m, i) => {
    if (m.kind === 'clear') clearIdx = i;
  });
  if (clearIdx === -1) return merged;
  const clearMsg = merged[clearIdx];
  return [{ ...clearMsg, kind: 'narrate' }, ...merged.slice(clearIdx + 1).filter((m) => m.kind !== 'clear')];
}

export function isOwnChar(char, { uid: authUid, playerId } = {}) {
  if (!char || char.isNpc) return false;
  if (authUid && (char.ownerUid === authUid || char.ownerId === authUid)) return true;
  return Boolean(playerId && char.ownerId === playerId);
}

// Status de saúde pelo PV: perdeu 50% = Machucado, perdeu 80% = Sangrando,
// PV 0 = Desmaiado, PV -1 = Morto.
export function charStatus(hp, hpMax) {
  const max = Math.max(1, Number(hpMax) || 1);
  const cur = Number(hp) || 0;
  if (cur <= -1) return { id: 'morto', label: 'Morto', icon: '☠️', color: '#94a3b8', level: 4 };
  if (cur === 0) return { id: 'desmaiado', label: 'Desmaiado', icon: '😵', color: '#fb923c', level: 3 };
  const pct = cur / max;
  if (pct <= 0.2) return { id: 'sangrando', label: 'Sangrando', icon: '🩸', color: '#ef4444', level: 2 };
  if (pct <= 0.5) return { id: 'machucado', label: 'Machucado', icon: '🤕', color: '#f59e0b', level: 1 };
  return { id: 'saudavel', label: 'Saudável', icon: '💚', color: '#22c55e', level: 0 };
}

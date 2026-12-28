import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  d6,
  equipmentBonus,
  equipmentCost,
  generateRoomCode,
  isOwnChar,
  isPredictableRoomCode,
  mergeCharacters,
  mergeMessages,
  normalizeChar,
  normalizeMsg,
  normalizeRoomCode,
  randomInt,
  serializeChar,
  serializeMsg,
  validateChar,
  validateMsg,
  charStatus,
} from '../src/lib/model.js';

test('normalizeChar completa ficha legada sem apagar dados', () => {
  const c = normalizeChar({
    id: 'c1', name: 'Aragorn', cls: 'Cavaleiro', color: '#22c55e', isNpc: false,
    ownerId: 'p_legado', attrs: { F: 2, H: 1, R: 2, A: 1, PdF: 0 }, hp: 7, hpMax: 10,
  });
  assert.equal(c.cls, 'Cavaleiro');
  assert.equal(c.hp, 7);
  assert.equal(c.pmMax, 0);
  assert.equal(c.paMax, 5);
  assert.equal(c.ownerId, 'p_legado');
  assert.deepEqual(validateChar(serializeChar(c)), []);
});

test('serializeChar remove campos legados/null e valida enums', () => {
  const out = serializeChar(normalizeChar({ id: 'npc1', name: 'Orc', classe: 'Guerreiro', isNpc: true, attrs: { F: 3, H: 1, R: 2, A: 1, PdF: 0 }, hp: 10, hpMax: 10 }));
  assert.equal('classe' in out, false);
  assert.equal('ownerId' in out, false);
  assert.ok(validateChar({ ...out, cls: 'Bruxo' }).includes('cls'));
  assert.ok(validateChar({ ...out, color: 'red' }).includes('color'));
  assert.ok(validateChar({ ...out, hp: 99 }).includes('hp>hpMax'));
  assert.ok(validateChar({ ...out, attrs: { ...out.attrs, F: 21 } }).includes('attrs.F'));
  assert.ok(validateChar({ ...out, name: 'x'.repeat(41) }).includes('name'));
});

test('mergeCharacters: mapa novo vence, lápide apaga legado', () => {
  const legacy = [
    { id: 'c1', name: 'Antigo', cls: 'Guerreiro', attrs: { F: 1, H: 1, R: 1, A: 1, PdF: 1 }, hp: 5, hpMax: 5 },
    { id: 'npc1', name: 'Goblin', cls: 'Guerreiro', isNpc: true, attrs: { F: 1, H: 1, R: 1, A: 0, PdF: 1 }, hp: 5, hpMax: 5 },
  ];
  const map = {
    c1: serializeChar(normalizeChar({ ...legacy[0], name: 'Novo', hp: 3 })),
    c2: serializeChar(normalizeChar({ id: 'c2', name: 'Maga', cls: 'Mago', attrs: { F: 0, H: 1, R: 1, A: 1, PdF: 2 }, hp: 5, hpMax: 5 })),
  };
  const merged = mergeCharacters(legacy, map, { npc1: 123 });
  assert.deepEqual(merged.map((c) => c.id).sort(), ['c1', 'c2']);
  assert.equal(merged.find((c) => c.id === 'c1').name, 'Novo');
  assert.equal(merged.find((c) => c.id === 'c1').hp, 3);
});

test('mergeMessages: legado + novo ordenado, clear esconde anteriores', () => {
  const legacy = [
    { id: 'm1', author: 'Mestre', text: 'início', time: '18:00' },
    { id: 'm2', author: 'Aldric', text: 'olá', time: '18:01' },
  ];
  const fresh = {
    m4: { id: 'm4', author: 'Kael', avatar: '🧑🏻', hpText: 'PV 5/5', rank: '', isNpc: false, color: '#38bdf8', kind: 'chat', text: 'depois', time: '18:03', ts: 4000, createdAt: 4000 },
    m3: { id: 'm3', author: 'Narrador (GM)', avatar: '📜', hpText: 'PV -', rank: 'Mestre', isNpc: true, color: '#f5d487', kind: 'clear', text: 'Chat limpo pelo GM.', time: '18:02', ts: 3000, createdAt: 3000 },
  };
  const merged = mergeMessages(legacy, fresh);
  assert.deepEqual(merged.map((m) => m.id), ['m3', 'm4']);
  assert.equal(merged[0].kind, 'narrate');
  const all = mergeMessages(legacy, fresh, { includeCleared: true });
  assert.deepEqual(all.map((m) => m.id), ['m1', 'm2', 'm3', 'm4']);
});

test('normalizeMsg/validateMsg espelham limites das regras', () => {
  const m = normalizeMsg({ id: 'm1', author: 'Aldric', text: 'x'.repeat(900), kind: 'chat' });
  assert.equal(m.text.length, 500);
  assert.deepEqual(validateMsg(serializeMsg(m)), []);
  assert.ok(validateMsg({ ...serializeMsg(m), kind: 'hack' }).includes('kind'));
  assert.ok(validateMsg({ ...serializeMsg(m), text: '' }).includes('text'));
});

test('código de sala: forte gerado, legado válido mas previsível', () => {
  let seed = 42;
  const fakeRandom = (arr) => { arr[0] = (seed = (seed * 1103515245 + 12345) % 4294967296); return arr; };
  const code = generateRoomCode(fakeRandom);
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(isPredictableRoomCode(code), false);
  assert.equal(normalizeRoomCode(' grim01 '), 'GRIM01');
  assert.equal(isPredictableRoomCode('GRIM01'), true);
  assert.equal(normalizeRoomCode('ab'), '');
  assert.equal(normalizeRoomCode('sala com espaço!'), 'SALACOMESPAO');
});

test('randomInt/d6 sem viés de módulo (rejeição)', () => {
  const values = [4294967295, 4294967295, 5]; // >= limite p/ max=6: rejeita
  let i = 0;
  const fake = (arr) => { arr[0] = values[i++]; return arr; };
  assert.equal(randomInt(6, fake), 5);
  assert.equal(i, 3);
  for (let n = 0; n < 200; n += 1) {
    const r = d6();
    assert.ok(r >= 1 && r <= 6);
  }
});

test('isOwnChar aceita uid novo e ownerId legado', () => {
  const legacy = normalizeChar({ id: 'c1', name: 'A', ownerId: 'p_old', attrs: {}, hp: 5, hpMax: 5 });
  const fresh = normalizeChar({ id: 'c2', name: 'B', ownerId: 'uid123', ownerUid: 'uid123', attrs: {}, hp: 5, hpMax: 5 });
  const npc = normalizeChar({ id: 'n1', name: 'Orc', isNpc: true, attrs: {}, hp: 5, hpMax: 5 });
  assert.equal(isOwnChar(legacy, { uid: 'uid123', playerId: 'p_old' }), true);
  assert.equal(isOwnChar(fresh, { uid: 'uid123', playerId: 'p_old' }), true);
  assert.equal(isOwnChar(legacy, { uid: 'outro', playerId: 'p_outro' }), false);
  assert.equal(isOwnChar(npc, { uid: 'uid123', playerId: 'p_old' }), false);
});

test('database.rules.json é JSON válido com as proteções esperadas', () => {
  const raw = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
  const rules = JSON.parse(raw);
  const room = rules.rules.rooms.$room;
  assert.equal(room['.read'], 'auth != null');
  assert.equal(room['.write'], false);
  assert.match(room.schemaVersion['.write'], /newData\.val\(\) === 2/);
  assert.equal(room.chars['.write'], false);
  assert.equal(room.msgs['.write'], false);
  assert.match(room.messages.$msgId['.write'], /!data\.exists\(\)/);
  assert.match(room.presence.$uid.$session['.write'], /\$uid === auth\.uid/);
  assert.match(room.gmPin['.write'], /newData\.exists\(\) === false/);
  assert.equal(room.$other['.validate'], false);
  const firebaseJson = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
  assert.equal(firebaseJson.database.rules, 'database.rules.json');
});

test('equipamentos: custo, bônus e arma quebrada sem bônus', () => {
  const c = normalizeChar({
    id: 'c9', name: 'Thorin', attrs: { F: 2, H: 1, R: 1, A: 1, PdF: 0 }, hp: 5, hpMax: 5,
    equipment: { arma: 'espada-longa', escudo: 'escudo-madeira', anel: 'invalido', botas: 'espada-longa' },
  });
  assert.deepEqual(c.equipment, { arma: 'espada-longa', escudo: 'escudo-madeira' });
  assert.equal(c.weaponDur, 10);
  assert.equal(equipmentCost(c.equipment), 3);
  assert.deepEqual(equipmentBonus(c), { F: 2, H: 0, R: 0, A: 1, PdF: 0 });
  const broken = normalizeChar({ ...c, weaponDur: 0 });
  assert.equal(equipmentBonus(broken).F, 0);
  assert.equal(equipmentBonus(broken).A, 1);
  assert.deepEqual(validateChar(serializeChar(c)), []);
});

test('status de saúde pelo PV', () => {
  assert.equal(charStatus(10, 10).id, 'saudavel');
  assert.equal(charStatus(6, 10).id, 'saudavel');
  assert.equal(charStatus(5, 10).id, 'machucado');
  assert.equal(charStatus(3, 10).id, 'machucado');
  assert.equal(charStatus(2, 10).id, 'sangrando');
  assert.equal(charStatus(1, 10).id, 'sangrando');
  assert.equal(charStatus(0, 10).id, 'desmaiado');
  assert.equal(charStatus(-1, 10).id, 'morto');
  assert.equal(normalizeChar({ hp: -9, hpMax: 10 }).hp, -1);
});

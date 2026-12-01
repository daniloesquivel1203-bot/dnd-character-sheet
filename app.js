/* D&D 5e character sheet — plain JS, no build step. Data lives in localStorage. */
'use strict';

// ---------- constants ----------
const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const SKILLS = [
  ['acrobatics', 'Acrobatics', 'dex'], ['animal-handling', 'Animal Handling', 'wis'], ['arcana', 'Arcana', 'int'],
  ['athletics', 'Athletics', 'str'], ['deception', 'Deception', 'cha'], ['history', 'History', 'int'],
  ['insight', 'Insight', 'wis'], ['intimidation', 'Intimidation', 'cha'], ['investigation', 'Investigation', 'int'],
  ['medicine', 'Medicine', 'wis'], ['nature', 'Nature', 'int'], ['perception', 'Perception', 'wis'],
  ['performance', 'Performance', 'cha'], ['persuasion', 'Persuasion', 'cha'], ['religion', 'Religion', 'int'],
  ['sleight-of-hand', 'Sleight of Hand', 'dex'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'],
];
const TABS = [['info', 'Info'], ['stats', 'Stats'], ['hp', 'HP'], ['rolls', 'Rolls'], ['items', 'Items'], ['spells', 'Spells'], ['story', 'Story']];
const STORE_KEY = 'dnd-sheet-v1';
const SRD = window.SRD || { classes: {}, spells: [] };
const SPELL_BY_NAME = Object.fromEntries(SRD.spells.map(s => [s.n, s]));
const SPELL_BY_LOWER = Object.fromEntries(SRD.spells.map(s => [s.n.toLowerCase(), s]));
const canonSpell = n => (SPELL_BY_LOWER[n.toLowerCase()] || {}).n || n; // "Meld into Stone" -> SRD's "Meld Into Stone"
const extraLevel = n => (window.EXTRA_SPELL_LEVELS || {})[n];

// ---------- storage ----------
let db = load();
let view = { screen: 'list', id: null, tab: 'info', rollMode: 'normal', openSpell: null, spellSearch: '', spellClassOnly: true };

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY));
    if (d && Array.isArray(d.characters)) return d;
  } catch (e) { /* ignore */ }
  return { characters: [] };
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  catch (e) { toast('Could not save: ' + e.message); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function newCharacter() {
  return {
    id: uid(), name: 'New character', race: '', background: '', alignment: '',
    classes: [newClass('fighter')], xp: 0, ac: 10, speed: 30, initMisc: 0, inspiration: false,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saveProf: {}, skills: {}, // skills: 0 none, 1 proficient, 2 expertise
    hp: { max: 10, cur: 10, temp: 0 }, deathSaves: { s: 0, f: 0 },
    attacks: [], items: [], coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    spell: { override: false, slotsMax: [0, 0, 0, 0, 0, 0, 0, 0, 0], slotsUsed: [0, 0, 0, 0, 0, 0, 0, 0, 0], pactUsed: 0, list: [] },
    backstory: '', personality: '', proficiencies: '', features: '', notes: '',
    trackers: [], trackerUsed: {}, // custom limited-use features; used counts of automatic ones
    log: [],
  };
}
// One entry per class the character has levels in (more than one = multiclass).
// caster: '' = use SRD default; or 'none' | 'full' | 'half' | 'third' | 'pact' for homebrew / third-caster subclasses
function newClass(cls) {
  return { cls, clsName: '', subclass: '', level: 1, hitDie: 8, hdUsed: 0, caster: '', castAbility: '' };
}
// Fill any fields missing from older saves
function normalize(c) {
  if (!Array.isArray(c.classes)) { // saves from before multiclass support
    c.classes = [Object.assign(newClass(c.cls || 'fighter'), {
      clsName: c.clsName || '', subclass: c.subclass || '', level: Number(c.level) || 1,
      hitDie: Number(c.hitDieCustom) || 8, hdUsed: Number(c.hitDiceUsed) || 0, castAbility: (c.spell && c.spell.ability) || '' })];
    ['cls', 'clsName', 'subclass', 'level', 'hitDieCustom', 'hitDiceUsed'].forEach(k => delete c[k]);
  }
  c.classes = c.classes.map(k => Object.assign(newClass(k.cls), k));
  const d = newCharacter();
  for (const k in d) if (c[k] === undefined) c[k] = d[k];
  for (const k of ['abilities', 'hp', 'deathSaves', 'coins', 'spell']) c[k] = Object.assign({}, d[k], c[k]);
  return c;
}
db.characters.forEach(normalize);

function cur() { return db.characters.find(c => c.id === view.id); }

// ---------- rules math ----------
const mod = score => Math.floor((Number(score) - 10) / 2);
const fmt = n => (n >= 0 ? '+' : '') + n;
const clampLevel = l => Math.min(20, Math.max(1, Number(l) || 1));
const totalLevel = c => Math.min(20, c.classes.reduce((t, k) => t + clampLevel(k.level), 0));
const prof = c => Math.ceil(totalLevel(c) / 4) + 1;
const srdClass = k => SRD.classes[k.cls];
const kName = k => (srdClass(k) ? srdClass(k).name : (k.clsName || 'Custom'));
const className = c => c.classes.map(k => kName(k) + (c.classes.length > 1 ? ' ' + clampLevel(k.level) : '')).join(' / ');
const subclasses = c => c.classes.map(k => k.subclass).filter(Boolean).join(', ');
const hitDie = k => (srdClass(k) ? srdClass(k).hitDie : (Number(k.hitDie) || 8));
const SRD_CASTER = { bard: 'full', cleric: 'full', druid: 'full', sorcerer: 'full', wizard: 'full', paladin: 'half', ranger: 'half', warlock: 'pact' };
const SUB_LIST = window.SUBCLASS_LIST || {}, SUB_FEAT = window.SUBCLASS_FEATURES || {}, CLASS_TRK = window.CLASS_TRACKERS || {};
const subFeat = k => SUB_FEAT[`${k.cls}:${k.subclass}`] || {};
const kChoice = k => { const ch = subFeat(k).choice; return ch ? (ch.options.includes(k.choice) ? k.choice : ch.options[0]) : ''; };
const casterType = k => k.caster || subFeat(k).caster || SRD_CASTER[k.cls] || 'none';
const kCastAbility = k => k.castAbility || subFeat(k).castAbility || (srdClass(k) && srdClass(k).castAbility) || (casterType(k) !== 'none' ? 'int' : '');

// Spells a subclass gives automatically (always known / prepared) at the current class levels
function grantedSpells(c) {
  const out = [], seen = new Set();
  c.classes.forEach((k, ci) => {
    const f = subFeat(k);
    (f.spells || []).forEach(([lv, raw, group]) => {
      const n = canonSpell(raw);
      if (clampLevel(k.level) < lv || seen.has(n)) return;
      if (f.spellsByChoice && group && group !== kChoice(k)) return;
      seen.add(n);
      out.push({ n, group: group || '', src: k.subclass, ci, l: extraLevel(raw) });
    });
  });
  return out;
}
const expandedSpells = c => new Set(c.classes.flatMap(k => {
  const f = subFeat(k);
  return [...(f.expanded || []), ...((f.expandedByChoice || {})[kChoice(k)] || [])].map(canonSpell);
}));

// Limited-use features: class resources + subclass features (automatic) and the player's own (custom)
function trackers(c) {
  const list = [];
  const helpers = { prof: prof(c), mod: a => mod(c.abilities[a]) };
  const val = (v, L) => (typeof v === 'function' ? v(L, c, helpers) : v);
  c.classes.forEach((k, ci) => {
    const L = clampLevel(k.level);
    const add = (t, prefix, src) => {
      if (L < (t.lvl || 1)) return;
      const key = `${prefix}${ci}:${t.n}`, max = Math.max(0, val(t.max, L));
      if (!max) return;
      list.push({ key, n: t.n, src, max, reset: val(t.reset, L), used: Math.min(max, c.trackerUsed[key] || 0) });
    };
    (CLASS_TRK[k.cls] || []).forEach(t => add(t, 'c', kName(k)));
    (subFeat(k).trackers || []).forEach(t => add(t, 's', k.subclass));
  });
  c.trackers.forEach((t, j) => list.push({ key: 'm' + j, n: t.n || 'Unnamed', src: '', max: Math.max(0, Number(t.max) || 0), reset: t.reset, used: Math.min(Number(t.max) || 0, t.used || 0), custom: j }));
  return list;
}
function setTrackerUsed(c, key, used) {
  if (key[0] === 'm') c.trackers[key.slice(1)].used = used; else c.trackerUsed[key] = used;
}
function resetTrackers(c, kind) {
  trackers(c).forEach(t => { if (kind === 'long' || t.reset === 'short') setTrackerUsed(c, t.key, 0); });
}
const casters = c => c.classes.filter(k => casterType(k) !== 'none');
const saveBonus = (c, a) => mod(c.abilities[a]) + (c.saveProf[a] ? prof(c) : 0);
const skillBonus = (c, key) => {
  const sk = SKILLS.find(s => s[0] === key);
  return mod(c.abilities[sk[2]]) + (c.skills[key] || 0) * prof(c);
};
const initiative = c => mod(c.abilities.dex) + (Number(c.initMisc) || 0);
const kDC = (c, k) => 8 + prof(c) + mod(c.abilities[kCastAbility(k)]);
const kAtk = (c, k) => prof(c) + mod(c.abilities[kCastAbility(k)]);
const NO_SLOTS = [0, 0, 0, 0, 0, 0, 0, 0, 0];
// Full-caster table (= the PHB multiclass spellcaster table)
const fullTable = lv => (lv >= 1 && SRD.classes.wizard && SRD.classes.wizard.slots[Math.min(20, lv)]) || NO_SLOTS;
// Regular spell slots (everything except Warlock pact magic)
function slotsMax(c) {
  if (c.spell.override) return c.spell.slotsMax.map(n => Number(n) || 0);
  const list = c.classes.filter(k => ['full', 'half', 'third'].includes(casterType(k)));
  if (!list.length) return NO_SLOTS;
  if (list.length === 1) { // single caster class: use that class's own table
    const k = list[0], L = clampLevel(k.level), t = casterType(k), cd = srdClass(k);
    if (cd && SRD_CASTER[k.cls] === t && cd.slots[L]) return cd.slots[L];
    if (t === 'full') return fullTable(L);
    if (t === 'half') return L >= 2 ? fullTable(Math.ceil(L / 2)) : NO_SLOTS;
    return L >= 3 ? fullTable(Math.ceil(L / 3)) : NO_SLOTS;
  }
  // Multiclass: add full levels, half of half-caster levels, a third of third-caster levels (rounded down)
  const lv = list.reduce((t, k) => {
    const L = clampLevel(k.level), ty = casterType(k);
    return t + (ty === 'full' ? L : ty === 'half' ? Math.floor(L / 2) : Math.floor(L / 3));
  }, 0);
  return fullTable(lv);
}
// Warlock pact magic: { count, level } — separate pool, recovers on a short rest
function pactSlots(c) {
  const lv = c.classes.filter(k => casterType(k) === 'pact').reduce((t, k) => t + clampLevel(k.level), 0);
  if (!lv) return { count: 0, level: 0 };
  const row = (SRD.classes.warlock && SRD.classes.warlock.slots[Math.min(20, lv)]) || NO_SLOTS;
  const i = row.findIndex(n => n > 0);
  return i < 0 ? { count: 0, level: 0 } : { count: row[i], level: i + 1 };
}
function attackHit(c, a) {
  const abil = a.ability ? mod(c.abilities[a.ability]) : 0;
  return abil + (a.prof ? prof(c) : 0) + (Number(a.bonus) || 0);
}
function attackDmg(c, a) {
  const abil = a.ability && a.addMod !== false ? mod(c.abilities[a.ability]) : 0;
  const base = (a.dmg || '').trim() || '0';
  return abil ? `${base}${abil >= 0 ? '+' : ''}${abil}` : base;
}

// Live-updating computed values (used so typing never forces a full re-render)
const CALC = {
  mod: (c, a) => fmt(mod(c.abilities[a])),
  save: (c, a) => fmt(saveBonus(c, a)),
  skill: (c, k) => fmt(skillBonus(c, k)),
  prof: c => fmt(prof(c)),
  init: c => fmt(initiative(c)),
  pp: c => 10 + skillBonus(c, 'perception'),
  dc: (c, i) => c.classes[i] ? kDC(c, c.classes[i]) : '',
  satk: (c, i) => c.classes[i] ? fmt(kAtk(c, c.classes[i])) : '',
  hit: (c, i) => c.attacks[i] ? fmt(attackHit(c, c.attacks[i])) : '',
  dmg: (c, i) => c.attacks[i] ? attackDmg(c, c.attacks[i]) : '',
  hd: (c, i) => { const k = c.classes[i]; return k ? `${clampLevel(k.level) - k.hdUsed}/${clampLevel(k.level)}` : ''; },
  weight: c => c.items.reduce((t, it) => t + (Number(it.weight) || 0) * (Number(it.qty) || 0), 0).toFixed(1).replace(/\.0$/, ''),
};
function updateCalcs() {
  const c = cur(); if (!c) return;
  document.querySelectorAll('[data-calc]').forEach(el => {
    const [k, arg] = el.dataset.calc.split(':');
    el.textContent = CALC[k](c, arg);
  });
}

// ---------- dice ----------
// Supports expressions like "d20", "2d6+3", "1d8+1d6-1", "4d6kh3" (keep highest)
function rollExpr(expr) {
  const clean = String(expr).replace(/\s+/g, '').toLowerCase();
  if (!clean) throw new Error('Empty roll');
  const terms = clean.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join('') !== clean) throw new Error('Bad roll: ' + expr);
  let total = 0; const parts = []; let d20 = null;
  for (const t of terms) {
    const sign = t[0] === '-' ? -1 : 1;
    const body = t.replace(/^[+-]/, '');
    let m;
    if ((m = body.match(/^(\d*)d(\d+)(?:k([hl])(\d+))?$/))) {
      const n = Math.min(Number(m[1] || 1), 100), sides = Number(m[2]);
      if (!sides) throw new Error('Bad die: ' + t);
      let rolls = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * sides));
      let kept = rolls;
      if (m[3]) {
        const k = Number(m[4]);
        kept = [...rolls].sort((a, b) => m[3] === 'h' ? b - a : a - b).slice(0, k);
      }
      const sum = kept.reduce((a, b) => a + b, 0);
      total += sign * sum;
      if (sides === 20 && n === 1 && !m[3]) d20 = rolls[0];
      parts.push(`${sign < 0 ? '-' : (parts.length ? '+' : '')}${n}d${sides}${m[3] ? 'k' + m[3] + m[4] : ''}[${rolls.join(',')}]`);
    } else if (/^\d+$/.test(body)) {
      total += sign * Number(body);
      parts.push(`${sign < 0 ? '-' : (parts.length ? '+' : '')}${body}`);
    } else throw new Error('Bad roll: ' + t);
  }
  return { total, detail: parts.join(' '), d20 };
}

// d20 check respecting the advantage/disadvantage toggle
function rollD20(label, bonus) {
  const mode = view.rollMode;
  const a = 1 + Math.floor(Math.random() * 20);
  const b = 1 + Math.floor(Math.random() * 20);
  const pick = mode === 'adv' ? Math.max(a, b) : mode === 'dis' ? Math.min(a, b) : a;
  const total = pick + bonus;
  const dice = mode === 'normal' ? `d20[${a}]` : `2d20${mode === 'adv' ? 'kh' : 'kl'}[${a},${b}]`;
  let note = pick === 20 ? ' — NAT 20!' : pick === 1 ? ' — nat 1' : '';
  record(`${label}${mode !== 'normal' ? ` (${mode === 'adv' ? 'adv' : 'dis'})` : ''}`, total, `${dice} ${fmt(bonus)}${note}`);
  if (mode !== 'normal') { view.rollMode = 'normal'; syncRollMode(); }
  return { total, nat: pick };
}
function rollFree(label, expr) {
  try {
    const r = rollExpr(expr);
    record(label || expr, r.total, r.detail);
    return r;
  } catch (e) { toast(e.message); return null; }
}
function record(label, total, detail) {
  const c = cur();
  const entry = { label, total, detail, t: Date.now() };
  if (c) { c.log.unshift(entry); c.log.length = Math.min(c.log.length, 50); save(); }
  showRoll(entry);
  const logEl = document.getElementById('roll-log');
  if (logEl) logEl.innerHTML = renderLog(c);
}

// ---------- UI helpers ----------
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.className = 'toast show';
  clearTimeout(toast.t); toast.t = setTimeout(() => el.className = 'toast', 2500);
}
function showRoll(e) {
  const el = document.getElementById('roll-result');
  el.innerHTML = `<div class="rr-label">${esc(e.label)}</div><div class="rr-total">${e.total}</div><div class="rr-detail">${esc(e.detail)}</div>`;
  el.className = 'roll-result show';
  clearTimeout(showRoll.t); showRoll.t = setTimeout(() => el.className = 'roll-result', 4500);
}
function syncRollMode() {
  document.querySelectorAll('[data-rollmode]').forEach(b => b.classList.toggle('on', b.dataset.rollmode === view.rollMode));
}
// Input bound to a dotted path on the current character, e.g. data-bind="abilities.str"
function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
function setPath(obj, path, val) {
  const ks = path.split('.'); const last = ks.pop();
  const tgt = ks.reduce((o, k) => o[k], obj); tgt[last] = val;
}
function inp(path, opts = {}) {
  const c = cur(); const v = getPath(c, path);
  const type = opts.type || (typeof v === 'number' ? 'number' : 'text');
  const extra = type === 'number' ? ' inputmode="numeric"' : '';
  return `<input type="${type}"${extra} data-bind="${path}" value="${esc(v)}" ${opts.attrs || ''} placeholder="${esc(opts.ph || '')}">`;
}
function area(path, rows = 6, ph = '') {
  return `<textarea data-bind="${path}" rows="${rows}" placeholder="${esc(ph)}">${esc(getPath(cur(), path))}</textarea>`;
}
function check(path, label) {
  return `<label class="chk"><input type="checkbox" data-bind="${path}" ${getPath(cur(), path) ? 'checked' : ''}> ${label}</label>`;
}

// ---------- rendering ----------
function render() {
  if (view.screen === 'list' || !cur()) { view.screen = 'list'; $app.innerHTML = renderList(); return; }
  const c = cur();
  $app.innerHTML = `
    <header class="top">
      <button data-act="back" class="icon" aria-label="Back">‹</button>
      <div class="title"><b>${esc(c.name)}</b><small>Lv ${totalLevel(c)} ${esc(className(c))}${subclasses(c) ? ' · ' + esc(subclasses(c)) : ''}</small></div>
      <div class="hpchip">${c.hp.cur}/${c.hp.max}${c.hp.temp ? ` +${c.hp.temp}` : ''} HP</div>
    </header>
    <nav class="tabs">${TABS.map(([k, l]) => `<button data-tab="${k}" class="${view.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
    <main class="tab">${TAB_RENDER[view.tab](c)}</main>`;
}

function renderList() {
  const list = db.characters.map(c => `
    <li><button class="charbtn" data-open="${c.id}">
      <b>${esc(c.name)}</b>
      <span>Level ${totalLevel(c)} ${esc(c.race)} ${esc(className(c))}${subclasses(c) ? ' (' + esc(subclasses(c)) + ')' : ''}</span>
      <span>HP ${c.hp.cur}/${c.hp.max} · AC ${esc(c.ac)}</span>
    </button></li>`).join('');
  return `
    <header class="top"><div class="title"><b>Characters</b></div></header>
    <main class="tab">
      ${db.characters.length ? `<ul class="charlist">${list}</ul>` : '<p class="muted">No characters yet. Create one to get started.</p>'}
      <button class="primary wide" data-act="new">+ New character</button>
      <section class="card">
        <h3>Backup</h3>
        <p class="muted">Characters are saved on this device only. Export a backup file to move them to another device (phone ⇄ tablet) or keep them safe.</p>
        <div class="row">
          <button data-act="export-all">Export all</button>
          <label class="btn">Import file<input type="file" accept=".json,application/json" data-act="import" hidden></label>
        </div>
      </section>
      <p class="muted small">Rules data: D&amp;D 5e System Reference Document 5.1 (CC-BY-4.0).</p>
    </main>`;
}

const TAB_RENDER = {
  info(c) {
    const total = c.classes.reduce((t, k) => t + clampLevel(k.level), 0);
    const casterOpts = (k) => [['', 'Default'], ['none', 'Not a spellcaster'], ['full', 'Full caster'], ['half', 'Half caster'], ['third', 'Third caster (EK / AT style)'], ['pact', 'Pact magic (Warlock style)']]
      .filter(([v]) => v || srdClass(k)).map(([v, l]) => `<option value="${v}" ${k.caster === v ? 'selected' : ''}>${l}</option>`).join('');
    const classCards = c.classes.map((k, i) => {
      const cd = srdClass(k);
      const classOpts = Object.entries(SRD.classes).map(([key, v]) => `<option value="${key}" ${k.cls === key ? 'selected' : ''}>${v.name}</option>`).join('')
        + `<option value="custom" ${!cd ? 'selected' : ''}>Other / homebrew…</option>`;
      return `
        <div class="classcard grid2">
          <label>Class <select data-bind="classes.${i}.cls" data-rerender>${classOpts}</select></label>
          <label>Level <input type="number" inputmode="numeric" min="1" max="20" data-bind="classes.${i}.level" value="${esc(k.level)}" data-rerender></label>
          ${!cd ? `<label>Class name ${inp(`classes.${i}.clsName`, { ph: 'e.g. Artificer' })}</label><label>Hit die (d#) ${inp(`classes.${i}.hitDie`, { type: 'number' })}</label>` : ''}
          ${subclassPicker(c, k, i)}
          <label>Spellcasting <select data-bind="classes.${i}.caster" data-rerender>${casterOpts(k)}</select></label>
          ${casterType(k) !== 'none' ? `<label>Casting ability <select data-bind="classes.${i}.castAbility" data-rerender>
            <option value="">${cd && cd.castAbility ? 'Default (' + cd.castAbility.toUpperCase() + ')' : 'Default (INT)'}</option>
            ${ABILITIES.map(a => `<option value="${a}" ${k.castAbility === a ? 'selected' : ''}>${a.toUpperCase()}</option>`).join('')}</select></label>` : '<span></span>'}
          ${c.classes.length > 1 ? `<div class="span2"><button class="danger small" data-del-class="${i}">Remove ${esc(kName(k))}</button></div>` : ''}
        </div>`;
    }).join('');
    return `
      <section class="card grid2">
        <label class="span2">Name ${inp('name')}</label>
      </section>
      <section class="card">
        <h3>Class${c.classes.length > 1 ? 'es' : ''} <small class="muted">· character level ${totalLevel(c)}</small></h3>
        ${total > 20 ? '<p class="small" style="color:#b3261e">Class levels add up to more than 20.</p>' : ''}
        ${classCards}
        <button class="small" data-act="add-class">+ Add another class (multiclass)</button>
        <p class="muted small">Subclasses marked ✦ fill in their spells and limited-use features for you. Eldritch Knight and Arcane Trickster become spellcasters automatically.</p>
      </section>
      <section class="card grid2">
        <label>Race / species ${inp('race')}</label>
        <label>Background ${inp('background')}</label>
        <label>Alignment ${inp('alignment')}</label>
        <label>XP ${inp('xp', { type: 'number' })}</label>
      </section>
      <section class="card grid3">
        <label>AC ${inp('ac', { type: 'number' })}</label>
        <label>Speed ${inp('speed', { type: 'number' })}</label>
        <div class="stat"><span>Proficiency</span><b data-calc="prof">${fmt(prof(c))}</b></div>
        <div class="stat"><span>Initiative</span><b data-calc="init">${fmt(initiative(c))}</b></div>
        <label>Init. misc bonus ${inp('initMisc', { type: 'number' })}</label>
        <div class="stat"><span>Passive Perc.</span><b data-calc="pp">${CALC.pp(c)}</b></div>
        <div class="span3">${check('inspiration', 'Inspiration')}</div>
      </section>
      <section class="card">
        <h3>Proficiencies &amp; languages</h3>${area('proficiencies', 3, 'Armor, weapons, tools, languages…')}
        <h3>Features &amp; traits</h3>${area('features', 6, 'Class features, racial traits, feats…')}
      </section>
      <section class="card row">
        <button data-act="export-one">Export this character</button>
        <button data-act="duplicate">Duplicate</button>
        <button class="danger" data-act="delete">Delete</button>
      </section>`;
  },

  stats(c) {
    const abil = ABILITIES.map(a => `
      <div class="abil">
        <button class="rollable" data-roll-check="${a}"><span>${ABILITY_NAMES[a]}</span><b data-calc="mod:${a}">${fmt(mod(c.abilities[a]))}</b></button>
        <input type="number" inputmode="numeric" data-bind="abilities.${a}" value="${esc(c.abilities[a])}" aria-label="${ABILITY_NAMES[a]} score">
      </div>`).join('');
    const saves = ABILITIES.map(a => `
      <li><input type="checkbox" data-bind="saveProf.${a}" ${c.saveProf[a] ? 'checked' : ''} aria-label="Proficient">
        <button class="rollable line" data-roll-save="${a}"><span>${ABILITY_NAMES[a]}</span><b data-calc="save:${a}">${fmt(saveBonus(c, a))}</b></button></li>`).join('');
    const skills = SKILLS.map(([k, n, a]) => `
      <li><button class="prof p${c.skills[k] || 0}" data-cycle-skill="${k}" title="Tap: none → proficient → expertise">${['○', '●', '◆'][c.skills[k] || 0]}</button>
        <button class="rollable line" data-roll-skill="${k}"><span>${n} <small>(${a.toUpperCase()})</small></span><b data-calc="skill:${k}">${fmt(skillBonus(c, k))}</b></button></li>`).join('');
    return `
      ${rollModeBar()}
      <p class="muted small">Tap any modifier to roll it. Edit the score in the box.</p>
      <section class="card abilgrid">${abil}</section>
      <section class="card"><h3>Saving throws</h3>
        ${srdClass(c.classes[0]) ? `<button class="small" data-act="class-saves">Use ${esc(kName(c.classes[0]))} saves (${srdClass(c.classes[0]).saves.map(s => s.toUpperCase()).join(', ')})</button>` : ''}
        <ul class="plist">${saves}</ul></section>
      <section class="card"><h3>Skills</h3><p class="muted small">○ none · ● proficient · ◆ expertise</p><ul class="plist">${skills}</ul></section>`;
  },

  hp(c) {
    const ds = (k, n) => Array.from({ length: 3 }, (_, i) => `<button class="pip ${c.deathSaves[k] > i ? 'on' : ''}" data-death="${k}:${i + 1}" aria-label="${n} ${i + 1}"></button>`).join('');
    return `
      <section class="card hpbox">
        <div class="hpbig"><b>${c.hp.cur}</b><span>/ ${c.hp.max}</span>${c.hp.temp ? `<em>+${c.hp.temp} temp</em>` : ''}</div>
        <input type="number" inputmode="numeric" id="hp-amt" placeholder="Amount">
        <div class="row">
          <button class="danger" data-hp="dmg">Damage</button>
          <button class="primary" data-hp="heal">Heal</button>
          <button data-hp="temp">Set temp</button>
        </div>
      </section>
      <section class="card grid3">
        <label>Max HP <input type="number" inputmode="numeric" data-bind="hp.max" value="${esc(c.hp.max)}" data-rerender></label>
        <label>Current <input type="number" inputmode="numeric" data-bind="hp.cur" value="${esc(c.hp.cur)}" data-rerender></label>
        <label>Temp <input type="number" inputmode="numeric" data-bind="hp.temp" value="${esc(c.hp.temp)}" data-rerender></label>
      </section>
      ${renderTrackers(c)}
      <section class="card">
        <h3>Hit dice</h3>
        ${c.classes.map((k, i) => `<div class="row"><span>${esc(kName(k))} d${hitDie(k)}: <b data-calc="hd:${i}">${CALC.hd(c, i)}</b> left</span>
          <button data-spend-hd="${i}" ${k.hdUsed >= clampLevel(k.level) ? 'disabled' : ''}>Spend (d${hitDie(k)} ${fmt(mod(c.abilities.con))})</button></div>`).join('')}
        <p class="muted small">Suggested max HP at this level (average): ${avgHp(c)}</p>
      </section>
      <section class="card">
        <h3>Death saves</h3>
        <div class="deaths"><span>Successes</span>${ds('s', 'Success')}</div>
        <div class="deaths"><span>Failures</span>${ds('f', 'Failure')}</div>
        <div class="row"><button data-act="death-roll">Roll death save</button><button data-act="death-reset">Reset</button></div>
      </section>
      <section class="card row">
        <button data-act="short-rest">Short rest</button>
        <button class="primary" data-act="long-rest">Long rest</button>
      </section>
      <p class="muted small">Long rest: full HP, temp HP cleared, all spell slots and limited-use features back, regain half your hit dice. Short rest: Warlock pact slots and short-rest features back; spend hit dice above to heal.</p>`;
  },

  rolls(c) {
    const dice = [4, 6, 8, 10, 12, 20, 100].map(d => `<button data-quick="1d${d}">d${d}</button>`).join('');
    const atks = c.attacks.map((a, i) => `
      <div class="card attack">
        <div class="grid2">
          <label class="span2">Name <input data-bind="attacks.${i}.name" value="${esc(a.name)}" placeholder="Longsword"></label>
          <label>Ability <select data-bind="attacks.${i}.ability">${['', ...ABILITIES].map(x => `<option value="${x}" ${a.ability === x ? 'selected' : ''}>${x ? x.toUpperCase() : '—'}</option>`).join('')}</select></label>
          <label>Extra to-hit <input type="number" inputmode="numeric" data-bind="attacks.${i}.bonus" value="${esc(a.bonus)}"></label>
          <label>Damage dice <input data-bind="attacks.${i}.dmg" value="${esc(a.dmg)}" placeholder="1d8"></label>
          <label>Damage type <input data-bind="attacks.${i}.type" value="${esc(a.type)}" placeholder="slashing"></label>
          <div class="span2">${check(`attacks.${i}.prof`, 'Proficient')} ${check(`attacks.${i}.addMod`, 'Add ability mod to damage')}</div>
        </div>
        <div class="row">
          <button class="primary" data-attack-hit="${i}">To hit <b data-calc="hit:${i}">${fmt(attackHit(c, a))}</b></button>
          <button class="primary" data-attack-dmg="${i}">Damage <b data-calc="dmg:${i}">${esc(attackDmg(c, a))}</b></button>
          <button class="danger small" data-del-attack="${i}">✕</button>
        </div>
      </div>`).join('');
    return `
      ${rollModeBar()}
      <section class="card"><h3>Dice</h3><div class="dice">${dice}</div>
        <div class="row"><input id="roll-expr" placeholder="e.g. 2d6+3, 4d6kh3" autocomplete="off"><button class="primary" data-act="roll-expr">Roll</button></div>
      </section>
      <section class="card"><h3>Quick checks</h3>
        <div class="dice">
          <button data-roll-init>Initiative <b data-calc="init">${fmt(initiative(c))}</b></button>
          ${ABILITIES.map(a => `<button data-roll-check="${a}">${a.toUpperCase()} <b data-calc="mod:${a}">${fmt(mod(c.abilities[a]))}</b></button>`).join('')}
        </div>
        <p class="muted small">Skills and saves roll from the Stats tab.</p>
      </section>
      <h3 class="sect">Attacks &amp; weapons</h3>
      ${atks || '<p class="muted">No attacks yet.</p>'}
      <button class="wide" data-act="add-attack">+ Add attack</button>
      <section class="card"><h3>Roll history</h3><ul class="log" id="roll-log">${renderLog(c)}</ul>
        <button class="small" data-act="clear-log">Clear history</button></section>`;
  },

  items(c) {
    const items = c.items.map((it, i) => `
      <li class="item">
        <div class="grid-item">
          <input data-bind="items.${i}.name" value="${esc(it.name)}" placeholder="Item name" class="iname">
          <label>Qty <input type="number" inputmode="numeric" data-bind="items.${i}.qty" value="${esc(it.qty)}"></label>
          <label>Wt <input type="number" inputmode="decimal" step="0.1" data-bind="items.${i}.weight" value="${esc(it.weight)}"></label>
        </div>
        <textarea data-bind="items.${i}.notes" rows="1" placeholder="Notes (effects, charges…)">${esc(it.notes)}</textarea>
        <div class="row">${check(`items.${i}.equipped`, 'Equipped')}<button class="danger small" data-del-item="${i}">Remove</button></div>
      </li>`).join('');
    return `
      <section class="card grid5">
        ${['cp', 'sp', 'ep', 'gp', 'pp'].map(k => `<label>${k.toUpperCase()} ${inp('coins.' + k, { type: 'number' })}</label>`).join('')}
      </section>
      <p class="muted small">Total weight: <b data-calc="weight">${CALC.weight(c)}</b> lb · Carry capacity: ${(Number(c.abilities.str) || 0) * 15} lb</p>
      <ul class="items">${items || '<p class="muted">No items yet.</p>'}</ul>
      <button class="primary wide" data-act="add-item">+ Add item</button>`;
  },

  spells(c) {
    const max = slotsMax(c); const pact = pactSlots(c);
    const slotRows = max.map((m, i) => {
      if (!c.spell.override && !m) return '';
      const used = Math.min(c.spell.slotsUsed[i] || 0, m);
      const pips = Array.from({ length: m }, (_, j) => `<button class="pip ${j < m - used ? 'on' : ''}" data-slot="${i}:${j}" aria-label="slot"></button>`).join('');
      return `<div class="slotrow"><span>Lv ${i + 1}</span>
        ${c.spell.override ? `<input type="number" inputmode="numeric" min="0" max="9" data-bind="spell.slotsMax.${i}" value="${esc(c.spell.slotsMax[i])}" data-rerender class="tiny">` : ''}
        <div class="pips">${pips}</div><small>${m - used}/${m}</small></div>`;
    }).join('');
    let pactRow = '';
    if (pact.count) {
      const used = Math.min(c.spell.pactUsed || 0, pact.count);
      pactRow = `<div class="slotrow"><span>Pact</span><div class="pips">${Array.from({ length: pact.count }, (_, j) =>
        `<button class="pip pact ${j < pact.count - used ? 'on' : ''}" data-pact="${j}" aria-label="pact slot"></button>`).join('')}</div>
        <small>${pact.count - used}/${pact.count} at Lv ${pact.level}</small></div>`;
    }

    // One row per spellcasting class: DC, attack and how many spells it gets
    const casterRows = casters(c).map(k => {
      const i = c.classes.indexOf(k), cd = srdClass(k), L = clampLevel(k.level), ab = kCastAbility(k);
      const hints = [];
      if (cd && cd.cantrips[L] != null) hints.push(`${cd.cantrips[L]} cantrips`);
      if (cd && cd.known[L] != null) hints.push(`${cd.known[L]} spells known`);
      if (['cleric', 'druid', 'wizard', 'paladin'].includes(k.cls) && SRD_CASTER[k.cls] === casterType(k)) {
        hints.push(`${Math.max(1, mod(c.abilities[ab]) + (k.cls === 'paladin' ? Math.floor(L / 2) : L))} prepared`);
      }
      return `<div class="caster">
        <div><b>${esc(kName(k))}</b> <small class="muted">(${ab.toUpperCase()})${hints.length ? ' · ' + hints.join(' · ') : ''}</small></div>
        <div class="row">
          <div class="stat"><span>Save DC</span><b data-calc="dc:${i}">${CALC.dc(c, i)}</b></div>
          <button class="rollable" data-spell-attack="${i}"><span>Spell attack</span><b data-calc="satk:${i}">${CALC.satk(c, i)}</b></button>
        </div></div>`;
    }).join('');

    const byLevel = {};
    spellEntries(c).forEach(e => (byLevel[e.d.l] = byLevel[e.d.l] || []).push(e));
    const lists = Object.keys(byLevel).sort((a, b) => a - b).map(l => `
      <h3 class="sect">${l == 0 ? 'Cantrips' : 'Level ' + l}</h3>
      <ul class="spells">${byLevel[l].map(e => renderSpell(c, e, max, pact)).join('')}</ul>`).join('');

    return `
      ${rollModeBar()}
      <section class="card">
        ${casterRows || `<p class="muted small">${esc(className(c))} has no spellcasting. You can still add spells (from a feat or race, for example). To make a class a caster, change its Spellcasting option on the Info tab.</p>`}
      </section>
      <section class="card">
        <h3>Spell slots</h3>
        ${slotRows}${pactRow}
        ${!slotRows && !pactRow ? '<p class="muted small">No spell slots at this level.</p>' : ''}
        ${casters(c).filter(k => casterType(k) !== 'pact').length > 1 && !c.spell.override ? '<p class="muted small">Multiclass slots from the combined spellcaster level.</p>' : ''}
        <div class="row">${check('spell.override', 'Set regular slots manually')}</div>
        <div class="row"><button class="small" data-act="reset-slots">Restore all slots</button></div>
      </section>
      ${lists || '<p class="muted">No spells added yet.</p>'}
      ${renderSpellAdd(c)}`;
  },

  story(c) {
    return `
      <section class="card"><h3>Backstory</h3>${area('backstory', 10, 'Where they come from, what drives them…')}</section>
      <section class="card"><h3>Personality, ideals, bonds, flaws</h3>${area('personality', 5)}</section>
      <section class="card"><h3>Notes</h3>${area('notes', 8, 'Session notes, NPCs, quests…')}</section>`;
  },
};

function avgHp(c) {
  // First level of the first class: max die; every other level: average (die/2 + 1)
  const con = mod(c.abilities.con);
  let hp = 0;
  c.classes.forEach((k, i) => {
    const hd = hitDie(k), L = clampLevel(k.level);
    hp += (i === 0 ? hd + con + (L - 1) * (hd / 2 + 1 + con) : L * (hd / 2 + 1 + con));
  });
  return Math.max(1, hp);
}
function rollModeBar() {
  return `<div class="rollmode">${[['normal', 'Normal'], ['adv', 'Advantage'], ['dis', 'Disadvantage']]
    .map(([k, l]) => `<button data-rollmode="${k}" class="${view.rollMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function renderLog(c) {
  if (!c || !c.log.length) return '<li class="muted">No rolls yet.</li>';
  return c.log.map(e => `<li><b>${e.total}</b> ${esc(e.label)} <small>${esc(e.detail)}</small></li>`).join('');
}

// Spells: an entry is either {n, prep} referencing the SRD, or a custom spell {custom:true, n, l, ...}
function spellData(s) {
  if (!s.custom && SPELL_BY_NAME[s.n]) return SPELL_BY_NAME[s.n];
  return { n: s.n, l: Number(s.l) || 0, s: s.s || '', t: s.t || '', r: s.r || '', c: s.c || '', d: s.d || '', desc: s.desc || '', hl: '', conc: !!s.conc, rit: false, cl: [] };
}
// Everything in the spell list: the player's own spells (key u<index>) plus subclass spells (key g<index>)
function spellEntries(c) {
  const own = c.spell.list.map((s, i) => ({ key: 'u' + i, s, d: spellData(s), idx: i }));
  const mine = new Set(c.spell.list.map(s => s.n));
  const granted = grantedSpells(c).filter(g => !mine.has(g.n))
    .map((g, j) => ({ key: 'g' + j, s: { n: g.n, prep: true, custom: !SPELL_BY_NAME[g.n], l: g.l }, d: spellData({ n: g.n, custom: !SPELL_BY_NAME[g.n], l: g.l }), g }));
  return [...own, ...granted];
}
const entryByKey = (c, key) => spellEntries(c).find(e => e.key === key);
// A subclass free cast that applies to this spell (e.g. Lunar Sorcery's phase spell), if any uses are left
function freeCastFor(c, e) {
  if (!e.g) return null;
  const k = c.classes[e.g.ci], f = subFeat(k).freeCast;
  if (!f || e.d.l < 1 || e.d.l > f.maxLevel || (f.matchChoice && e.g.group !== kChoice(k)) || (f.group && e.g.group !== f.group)) return null;
  const t = trackers(c).find(t => t.key === `s${e.g.ci}:${subFeat(k).trackers[f.tracker].n}`);
  return t ? { t, left: t.max - t.used } : null;
}
function renderSpell(c, e, max, pact) {
  const { s, d, key, g } = e;
  const open = view.openSpell === key;
  const tags = [g ? `${g.src}${g.group ? ' · ' + g.group : ''} (always prepared)` : '', d.s, d.conc ? 'Concentration' : '', d.rit ? 'Ritual' : ''].filter(Boolean).join(' · ');
  let cast = '';
  if (open && d.l > 0) {
    const opts = max.map((m, li) => ({ li, left: m - Math.min(c.spell.slotsUsed[li] || 0, m) }))
      .filter(o => o.li + 1 >= d.l && o.left > 0);
    const pactLeft = pact.count - Math.min(c.spell.pactUsed || 0, pact.count);
    const pactBtn = pact.count && pact.level >= d.l && pactLeft > 0
      ? `<button class="primary small" data-cast-pact="${key}">Cast with pact slot (Lv ${pact.level}, ${pactLeft} left)</button>` : '';
    const free = freeCastFor(c, e);
    const freeBtn = free && free.left > 0 ? `<button class="primary small" data-free-cast="${key}">Cast free: ${esc(free.t.n)} (${free.left} left)</button>` : '';
    cast = opts.length || pactBtn || freeBtn
      ? `<div class="row">${freeBtn}${opts.map(o => `<button class="primary small" data-cast="${key}:${o.li}">Cast at Lv ${o.li + 1} (${o.left} left)</button>`).join('')}${pactBtn}</div>`
      : '<p class="muted small">No slots left for this spell.</p>';
  }
  const noText = !d.desc && !s.custom;
  return `
    <li class="spell ${s.prep ? 'prep' : ''}">
      <div class="spellhead">
        ${d.l > 0 && !g ? `<label class="chk" title="Prepared"><input type="checkbox" data-bind="spell.list.${e.idx}.prep" ${s.prep ? 'checked' : ''}> Prep</label>` : ''}
        <button class="spellname" data-toggle-spell="${key}"><b>${esc(d.n)}</b><small>${esc(tags)}</small></button>
      </div>
      ${open ? `<div class="spellbody">
        ${d.t ? `<p class="small"><b>Casting time:</b> ${esc(d.t)} · <b>Range:</b> ${esc(d.r)} · <b>Duration:</b> ${esc(d.d)}<br><b>Components:</b> ${esc(d.c)}</p>` : ''}
        ${g && !SPELL_BY_NAME[g.n] ? '<p class="muted small">Not in the free rules, so see your book for the details.</p>'
          : s.custom ? `<textarea data-bind="spell.list.${e.idx}.desc" rows="4" placeholder="Description">${esc(s.desc)}</textarea>`
          : `<div class="desc">${esc(d.desc)}${d.hl ? `\n\n<b>At higher levels.</b> ${esc(d.hl)}` : ''}</div>`}
        ${cast}
        ${g ? '' : `<div class="row"><button class="danger small" data-del-spell="${e.idx}">Remove spell</button></div>`}
      </div>` : ''}
    </li>`;
}
function subclassPicker(c, k, i) {
  const list = SUB_LIST[k.cls];
  const f = subFeat(k);
  let html;
  if (!list) html = `<label class="span2">Subclass ${inp(`classes.${i}.subclass`, { ph: 'Type your subclass' })}</label>`;
  else {
    const inList = list.some(([n]) => n === k.subclass);
    const other = !inList && (k.subclass || k.subOther);
    const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(label)}</option>`;
    html = `<label class="span2">Subclass <select data-subsel="${i}">
        ${opt('', '— None yet —', !k.subclass && !other)}
        ${list.map(([n, b]) => opt(n, `${n}${SUB_FEAT[`${k.cls}:${n}`] ? ' ✦' : ''} (${(window.BOOKS || {})[b] || b})`, n === k.subclass)).join('')}
        ${opt('__other', 'Other / homebrew…', other)}
      </select></label>
      ${other ? `<label class="span2">Subclass name ${inp(`classes.${i}.subclass`, { ph: 'Type your subclass' })}</label>` : ''}`;
  }
  const bits = [];
  const sp = (f.spells || []).filter(([lv]) => clampLevel(k.level) >= lv).length;
  if (sp) bits.push(`${sp} spell${sp > 1 ? 's' : ''} added to your spell list`);
  if (f.expanded) bits.push('expanded spells show up in the spell search');
  if (f.trackers) bits.push(`${f.trackers.map(t => t.n).join(', ')} tracked on the HP tab`);
  if (f.caster) bits.push(`${f.caster} caster`);
  if (f.choice) html += `<label class="span2">${esc(f.choice.label)} <select data-bind="classes.${i}.choice" data-rerender>
      ${f.choice.options.map(o => `<option ${kChoice(k) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  if (bits.length) html += `<p class="span2 muted small">✦ ${esc(bits.join(' · '))}</p>`;
  return html;
}
function renderTrackers(c) {
  const list = trackers(c);
  const rows = list.map(t => `
    <div class="trk">
      ${t.custom !== undefined
        ? `<div class="grid-trk"><input data-bind="trackers.${t.custom}.n" value="${esc(c.trackers[t.custom].n)}" placeholder="Feature name">
            <label>Max <input type="number" inputmode="numeric" data-bind="trackers.${t.custom}.max" value="${esc(c.trackers[t.custom].max)}" data-rerender></label>
            <label>Resets <select data-bind="trackers.${t.custom}.reset" data-rerender>${['short', 'long'].map(r => `<option value="${r}" ${t.reset === r ? 'selected' : ''}>${r} rest</option>`).join('')}</select></label></div>`
        : `<div><b>${esc(t.n)}</b> <small class="muted">${esc(t.src)} · per ${t.reset} rest</small></div>`}
      <div class="row">
        <button class="small" data-trk="${esc(t.key)}:-1" ${t.used >= t.max ? 'disabled' : ''}>Use</button>
        <b class="trkcount">${t.max - t.used} / ${t.max}</b>
        <button class="small" data-trk="${esc(t.key)}:1" ${t.used <= 0 ? 'disabled' : ''}>+1</button>
        ${t.custom !== undefined ? `<button class="danger small" data-del-trk="${t.custom}">✕</button>` : ''}
      </div>
    </div>`).join('');
  return `<section class="card"><h3>Limited-use features</h3>
    ${rows || '<p class="muted small">Nothing to track yet.</p>'}
    <button class="small" data-act="add-tracker">+ Add your own (feat, item charges…)</button></section>`;
}
function renderSpellAdd(c) {
  const q = view.spellSearch.trim().toLowerCase();
  // Class spell lists to search: each class's own, plus lists a subclass adds (e.g. Eldritch Knight -> wizard)
  const myClasses = [...new Set(c.classes.flatMap(k => [k.cls, ...(subFeat(k).spellList || [])]))]
    .filter(k => SRD.classes[k] && SRD.spells.some(s => s.cl.includes(k)));
  const have = new Set([...c.spell.list.map(s => s.n), ...grantedSpells(c).map(g => g.n)]);
  const expanded = expandedSpells(c);
  let results = [];
  if (q || view.spellClassOnly) {
    results = SRD.spells.filter(s => (!q || s.n.toLowerCase().includes(q)) && (!view.spellClassOnly || !myClasses.length || s.cl.some(x => myClasses.includes(x)) || expanded.has(s.n)));
  }
  // Expanded-list spells that aren't in the free rules: offer them by name and level
  const extraExpanded = [...expanded].filter(n => !SPELL_BY_NAME[n] && (!q || n.toLowerCase().includes(q)))
    .map(n => ({ n, l: extraLevel(n) || 0, s: '', cl: [] }));
  results = [...extraExpanded, ...results];
  const shown = results.slice(0, 60);
  return `
    <section class="card">
      <h3>Add spells</h3>
      <input id="spell-search" placeholder="Search SRD spells…" value="${esc(view.spellSearch)}" autocomplete="off">
      ${myClasses.length ? `<label class="chk"><input type="checkbox" id="spell-classonly" ${view.spellClassOnly ? 'checked' : ''}> Only ${esc(myClasses.map(k => SRD.classes[k].name).join(' / '))} spells</label>` : ''}
      <ul class="results" id="spell-results">${shown.map(s => `
        <li><button data-add-spell="${esc(s.n)}" ${have.has(s.n) ? 'disabled' : ''}>${have.has(s.n) ? '✓' : '+'}</button>
          <span>${esc(s.n)} <small>${esc([s.l ? 'Lv ' + s.l : 'Cantrip', s.s, expanded.has(s.n) ? 'expanded list' : ''].filter(Boolean).join(' · '))}</small></span></li>`).join('')}
        ${results.length > shown.length ? `<li class="muted small">…${results.length - shown.length} more, type to narrow down</li>` : ''}
      </ul>
      <details><summary>Add a custom / non-SRD spell</summary>
        <div class="grid2">
          <label class="span2">Name <input id="cs-name"></label>
          <label>Level (0 = cantrip) <input id="cs-level" type="number" inputmode="numeric" min="0" max="9" value="1"></label>
          <label>School <input id="cs-school"></label>
          <label>Casting time <input id="cs-time" placeholder="1 action"></label>
          <label>Range <input id="cs-range"></label>
          <label>Components <input id="cs-comp" placeholder="V, S, M"></label>
          <label>Duration <input id="cs-dur"></label>
          <label class="span2">Description <textarea id="cs-desc" rows="3"></textarea></label>
          <div class="span2">${'<label class="chk"><input type="checkbox" id="cs-conc"> Concentration</label>'}</div>
        </div>
        <button class="primary" data-act="add-custom-spell">Add spell</button>
      </details>
    </section>`;
}
function refreshSpellResults() {
  // Re-render only the results list so the search box keeps focus while typing
  const c = cur(); const tmp = document.createElement('div');
  tmp.innerHTML = renderSpellAdd(c);
  const fresh = tmp.querySelector('#spell-results'); const old = document.getElementById('spell-results');
  if (fresh && old) old.replaceWith(fresh);
}

// ---------- events ----------
$app.addEventListener('input', e => {
  const t = e.target; const c = cur();
  if (t.id === 'spell-search') { view.spellSearch = t.value; refreshSpellResults(); return; }
  if (!c || !t.dataset.bind) return;
  const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? 0 : Number(t.value)) : t.value;
  setPath(c, t.dataset.bind, v);
  save();
  if (t.dataset.bind === 'name') document.querySelector('.top .title b').textContent = c.name;
  updateCalcs();
});
$app.addEventListener('change', e => {
  const t = e.target; const c = cur();
  if (t.id === 'spell-classonly') { view.spellClassOnly = t.checked; refreshSpellResults(); return; }
  if (t.dataset.act === 'import') return importFile(t.files[0]);
  if (!c) return;
  if (t.dataset.subsel !== undefined) {
    const k = c.classes[t.dataset.subsel];
    if (t.value === '__other') { k.subOther = true; k.subclass = ''; } else { k.subOther = false; k.subclass = t.value; }
    k.choice = ''; save(); render(); return;
  }
  if (/^classes\.\d+\.cls$/.test(t.dataset.bind || '')) { const k = c.classes[t.dataset.bind.split('.')[1]]; k.subclass = ''; k.subOther = false; k.choice = ''; }
  const lvMatch = /^classes\.(\d+)\.level$/.exec(t.dataset.bind || '');
  if (lvMatch) { const k = c.classes[lvMatch[1]]; k.level = clampLevel(t.value); k.hdUsed = Math.min(k.hdUsed, k.level); }
  if (t.dataset.bind === 'spell.override' && t.checked) c.spell.slotsMax = [...slotsMax({ ...c, spell: { ...c.spell, override: false } })];
  if (t.dataset.bind && t.dataset.bind.startsWith('hp.')) { c.hp.cur = Math.min(c.hp.cur, c.hp.max); save(); }
  if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.hasAttribute('data-rerender')) { save(); render(); }
});
$app.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'roll-expr') { e.preventDefault(); doExprRoll(); }
});
function doExprRoll() {
  const el = document.getElementById('roll-expr');
  if (el.value.trim()) rollFree(el.value.trim(), el.value.trim());
}

$app.addEventListener('click', e => {
  const b = e.target.closest('button, [data-act]'); if (!b || b.disabled) return;
  const c = cur(); const d = b.dataset;

  if (d.open) { view = { ...view, screen: 'char', id: d.open, tab: 'info', openSpell: null, spellSearch: '' }; render(); window.scrollTo(0, 0); return; }
  if (d.tab) { view.tab = d.tab; view.openSpell = null; render(); window.scrollTo(0, 0); return; }
  if (d.rollmode) { view.rollMode = d.rollmode; syncRollMode(); return; }
  if (d.quick) { rollFree(d.quick, d.quick); return; }
  if (d.rollCheck) { rollD20(`${ABILITY_NAMES[d.rollCheck]} check`, mod(c.abilities[d.rollCheck])); return; }
  if (d.rollSave) { rollD20(`${ABILITY_NAMES[d.rollSave]} save`, saveBonus(c, d.rollSave)); return; }
  if (d.rollSkill) { rollD20(SKILLS.find(s => s[0] === d.rollSkill)[1], skillBonus(c, d.rollSkill)); return; }
  if ('rollInit' in d) { rollD20('Initiative', initiative(c)); return; }
  if (d.cycleSkill) { c.skills[d.cycleSkill] = ((c.skills[d.cycleSkill] || 0) + 1) % 3; save(); render(); return; }
  if (d.attackHit) { const a = c.attacks[d.attackHit]; rollD20(`${a.name || 'Attack'} to hit`, attackHit(c, a)); return; }
  if (d.attackDmg) { const a = c.attacks[d.attackDmg]; rollFree(`${a.name || 'Attack'} damage${a.type ? ' (' + a.type + ')' : ''}`, attackDmg(c, a)); return; }
  if (d.delAttack) { if (confirm('Remove this attack?')) { c.attacks.splice(d.delAttack, 1); save(); render(); } return; }
  if (d.delItem) { c.items.splice(d.delItem, 1); save(); render(); return; }
  if (d.hp) return hpAction(c, d.hp);
  if (d.death) { const [k, n] = d.death.split(':'); c.deathSaves[k] = c.deathSaves[k] === Number(n) ? Number(n) - 1 : Number(n); save(); render(); return; }
  if (d.slot) {
    const [li, j] = d.slot.split(':').map(Number); const m = slotsMax(c)[li];
    const left = m - (c.spell.slotsUsed[li] || 0);
    c.spell.slotsUsed[li] = j < left ? m - j : m - j - 1; // tap a filled pip to use, an empty one to restore
    c.spell.slotsUsed[li] = Math.max(0, Math.min(m, c.spell.slotsUsed[li]));
    save(); render(); return;
  }
  if (d.toggleSpell) { view.openSpell = view.openSpell === d.toggleSpell ? null : d.toggleSpell; render(); return; }
  if (d.cast) {
    const [key, liS] = d.cast.split(':'); const li = Number(liS);
    c.spell.slotsUsed[li] = (c.spell.slotsUsed[li] || 0) + 1; save();
    toast(`Cast ${entryByKey(c, key).d.n} using a level ${li + 1} slot`); render(); return;
  }
  if (d.spendHd) {
    const k = c.classes[d.spendHd];
    const r = rollFree(`Hit die (d${hitDie(k)})`, `1d${hitDie(k)}${fmt(mod(c.abilities.con))}`);
    if (r) { k.hdUsed++; c.hp.cur = Math.min(c.hp.max, c.hp.cur + Math.max(0, r.total)); save(); render(); }
    return;
  }
  if (d.delClass) { if (confirm(`Remove ${kName(c.classes[d.delClass])}?`)) { c.classes.splice(d.delClass, 1); save(); render(); } return; }
  if (d.spellAttack) { const k = c.classes[d.spellAttack]; rollD20(`${kName(k)} spell attack`, kAtk(c, k)); return; }
  if (d.pact) {
    const n = pactSlots(c).count, j = Number(d.pact), left = n - (c.spell.pactUsed || 0);
    c.spell.pactUsed = Math.max(0, Math.min(n, j < left ? n - j : n - j - 1)); save(); render(); return;
  }
  if (d.castPact) {
    c.spell.pactUsed = (c.spell.pactUsed || 0) + 1; save();
    toast(`Cast ${entryByKey(c, d.castPact).d.n} with a pact slot`); render(); return;
  }
  if (d.freeCast) {
    const e = entryByKey(c, d.freeCast), f = freeCastFor(c, e);
    if (f && f.left > 0) { setTrackerUsed(c, f.t.key, f.t.used + 1); save(); toast(`Cast ${e.d.n} free (${f.t.n})`); render(); }
    return;
  }
  if (d.trk) {
    const cut = d.trk.lastIndexOf(':'), key = d.trk.slice(0, cut), delta = Number(d.trk.slice(cut + 1));
    const t = trackers(c).find(x => x.key === key);
    if (t) { setTrackerUsed(c, key, Math.max(0, Math.min(t.max, t.used - delta))); save(); render(); }
    return;
  }
  if (d.delTrk) { c.trackers.splice(d.delTrk, 1); save(); render(); return; }
  if (d.delSpell) { c.spell.list.splice(d.delSpell, 1); view.openSpell = null; save(); render(); return; }
  if (d.addSpell) {
    const n = d.addSpell;
    c.spell.list.push(SPELL_BY_NAME[n] ? { n, prep: false } : { custom: true, n, l: extraLevel(n) || 0, prep: false });
    save(); render(); return;
  }

  switch (d.act) {
    case 'back': view.screen = 'list'; render(); break;
    case 'new': { const n = newCharacter(); db.characters.push(n); save(); view = { ...view, screen: 'char', id: n.id, tab: 'info' }; render(); break; }
    case 'delete': if (confirm(`Delete ${c.name}? This cannot be undone (export a backup first if unsure).`)) { db.characters = db.characters.filter(x => x.id !== c.id); save(); view.screen = 'list'; render(); } break;
    case 'duplicate': { const n = normalize(JSON.parse(JSON.stringify(c))); n.id = uid(); n.name += ' (copy)'; db.characters.push(n); save(); view.id = n.id; render(); toast('Duplicated'); break; }
    case 'export-all': download(`dnd-characters-${new Date().toISOString().slice(0, 10)}.json`, { characters: db.characters }); break;
    case 'export-one': download(`${c.name.replace(/[^\w-]+/g, '_')}.json`, { characters: [c] }); break;
    case 'class-saves': ABILITIES.forEach(a => c.saveProf[a] = srdClass(c.classes[0]).saves.includes(a)); save(); render(); break;
    case 'add-tracker': c.trackers.push({ n: '', max: 1, used: 0, reset: 'long' }); save(); render(); break;
    case 'add-class': c.classes.push(newClass('fighter')); save(); render(); break;
    case 'add-attack': c.attacks.push({ name: '', ability: 'str', prof: true, bonus: 0, dmg: '1d8', type: '', addMod: true }); save(); render(); break;
    case 'add-item': c.items.push({ name: '', qty: 1, weight: 0, notes: '', equipped: false }); save(); render();
      { const all = document.querySelectorAll('.iname'); if (all.length) all[all.length - 1].focus(); } break;
    case 'roll-expr': doExprRoll(); break;
    case 'clear-log': c.log = []; save(); render(); break;
    case 'death-roll': {
      const r = rollD20('Death save', 0);
      if (r.nat === 20) { c.hp.cur = 1; c.deathSaves = { s: 0, f: 0 }; toast('Nat 20: back up with 1 HP!'); }
      else if (r.nat === 1) c.deathSaves.f = Math.min(3, c.deathSaves.f + 2);
      else if (r.total >= 10) c.deathSaves.s = Math.min(3, c.deathSaves.s + 1);
      else c.deathSaves.f = Math.min(3, c.deathSaves.f + 1);
      if (c.deathSaves.s >= 3) toast('Stable!'); if (c.deathSaves.f >= 3) toast('Three failures…');
      save(); render(); break;
    }
    case 'death-reset': c.deathSaves = { s: 0, f: 0 }; save(); render(); break;
    case 'short-rest':
      c.spell.pactUsed = 0; resetTrackers(c, 'short');
      save(); render(); toast('Short rest taken' + (pactSlots(c).count ? ' — pact slots restored' : '')); break;
    case 'long-rest': {
      c.hp.cur = c.hp.max; c.hp.temp = 0; c.deathSaves = { s: 0, f: 0 };
      c.spell.slotsUsed = [0, 0, 0, 0, 0, 0, 0, 0, 0]; c.spell.pactUsed = 0; resetTrackers(c, 'long');
      // Regain spent hit dice up to half the character level, biggest dice first
      let regain = Math.max(1, Math.floor(totalLevel(c) / 2));
      [...c.classes].sort((a, b) => hitDie(b) - hitDie(a)).forEach(k => { const n = Math.min(k.hdUsed, regain); k.hdUsed -= n; regain -= n; });
      save(); render(); toast('Long rest: HP, slots, features and hit dice restored'); break;
    }
    case 'reset-slots': c.spell.slotsUsed = [0, 0, 0, 0, 0, 0, 0, 0, 0]; c.spell.pactUsed = 0; save(); render(); break;
    case 'add-custom-spell': {
      const g = id => document.getElementById(id);
      const name = g('cs-name').value.trim(); if (!name) { toast('Give the spell a name'); return; }
      c.spell.list.push({ custom: true, n: name, l: Math.min(9, Math.max(0, Number(g('cs-level').value) || 0)), s: g('cs-school').value, t: g('cs-time').value,
        r: g('cs-range').value, c: g('cs-comp').value, d: g('cs-dur').value, desc: g('cs-desc').value, conc: g('cs-conc').checked, prep: false });
      save(); render(); toast('Spell added'); break;
    }
  }
});

function hpAction(c, kind) {
  const amt = Math.max(0, Number(document.getElementById('hp-amt').value) || 0);
  if (!amt) { toast('Enter an amount first'); return; }
  if (kind === 'dmg') {
    const fromTemp = Math.min(c.hp.temp, amt);
    c.hp.temp -= fromTemp; c.hp.cur = Math.max(0, c.hp.cur - (amt - fromTemp));
    if (c.hp.cur === 0) toast('Down to 0 HP — death saves!');
  } else if (kind === 'heal') {
    if (c.hp.cur === 0) c.deathSaves = { s: 0, f: 0 };
    c.hp.cur = Math.min(c.hp.max, c.hp.cur + amt);
  } else c.hp.temp = amt; // temp HP doesn't stack: replace
  save(); render();
}

function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function importFile(file) {
  if (!file) return;
  file.text().then(txt => {
    const d = JSON.parse(txt);
    const list = Array.isArray(d) ? d : d.characters;
    if (!Array.isArray(list)) throw new Error('No characters in file');
    let added = 0, replaced = 0;
    list.forEach(ch => {
      if (!ch || typeof ch !== 'object') return;
      normalize(ch); if (!ch.id) ch.id = uid();
      const i = db.characters.findIndex(x => x.id === ch.id);
      if (i >= 0) { db.characters[i] = ch; replaced++; } else { db.characters.push(ch); added++; }
    });
    save(); render(); toast(`Imported: ${added} new, ${replaced} updated`);
  }).catch(err => toast('Import failed: ' + err.message));
}

// Expose for tests
window.__dnd = { rollExpr, mod, prof, slotsMax, pactSlots, normalize };

render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

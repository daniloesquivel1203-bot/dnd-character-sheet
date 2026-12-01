// Subclass names (all official 5e 2014-rules books) and the mechanics the app automates for some of them.
// Names only for non-SRD content; rules text stays in your books. Add more presets to SUBCLASS_FEATURES below.
'use strict';

window.BOOKS = {
  SRD: 'SRD', PHB: "Player's Handbook", DMG: "Dungeon Master's Guide", XGE: "Xanathar's", TCE: "Tasha's",
  SCAG: 'Sword Coast', EGW: 'Wildemount', VRGR: "Van Richten's", FToD: "Fizban's", DSotDQ: 'Dragonlance', BPGotG: "Bigby's",
};

// [name, book]. SRD subclasses keep their SRD names so existing characters still match.
window.SUBCLASS_LIST = {
  barbarian: [['Berserker', 'SRD'], ['Totem Warrior', 'PHB'], ['Ancestral Guardian', 'XGE'], ['Storm Herald', 'XGE'], ['Zealot', 'XGE'],
    ['Beast', 'TCE'], ['Wild Magic', 'TCE'], ['Battlerager', 'SCAG'], ['Giant', 'BPGotG']],
  bard: [['Lore', 'SRD'], ['Valor', 'PHB'], ['Glamour', 'XGE'], ['Swords', 'XGE'], ['Whispers', 'XGE'], ['Creation', 'TCE'],
    ['Eloquence', 'TCE'], ['Spirits', 'VRGR']],
  cleric: [['Life', 'SRD'], ['Knowledge', 'PHB'], ['Light', 'PHB'], ['Nature', 'PHB'], ['Tempest', 'PHB'], ['Trickery', 'PHB'],
    ['War', 'PHB'], ['Death', 'DMG'], ['Forge', 'XGE'], ['Grave', 'XGE'], ['Order', 'TCE'], ['Peace', 'TCE'], ['Twilight', 'TCE'], ['Arcana', 'SCAG']],
  druid: [['Land', 'SRD'], ['Moon', 'PHB'], ['Dreams', 'XGE'], ['Shepherd', 'XGE'], ['Spores', 'TCE'], ['Stars', 'TCE'], ['Wildfire', 'TCE']],
  fighter: [['Champion', 'SRD'], ['Battle Master', 'PHB'], ['Eldritch Knight', 'PHB'], ['Arcane Archer', 'XGE'], ['Cavalier', 'XGE'],
    ['Samurai', 'XGE'], ['Psi Warrior', 'TCE'], ['Rune Knight', 'TCE'], ['Echo Knight', 'EGW'], ['Purple Dragon Knight', 'SCAG']],
  monk: [['Open Hand', 'SRD'], ['Shadow', 'PHB'], ['Four Elements', 'PHB'], ['Drunken Master', 'XGE'], ['Kensei', 'XGE'], ['Sun Soul', 'XGE'],
    ['Mercy', 'TCE'], ['Astral Self', 'TCE'], ['Long Death', 'SCAG'], ['Ascendant Dragon', 'FToD']],
  paladin: [['Devotion', 'SRD'], ['Ancients', 'PHB'], ['Vengeance', 'PHB'], ['Oathbreaker', 'DMG'], ['Conquest', 'XGE'], ['Redemption', 'XGE'],
    ['Glory', 'TCE'], ['Watchers', 'TCE'], ['Crown', 'SCAG']],
  ranger: [['Hunter', 'SRD'], ['Beast Master', 'PHB'], ['Gloom Stalker', 'XGE'], ['Horizon Walker', 'XGE'], ['Monster Slayer', 'XGE'],
    ['Fey Wanderer', 'TCE'], ['Swarmkeeper', 'TCE'], ['Drakewarden', 'FToD']],
  rogue: [['Thief', 'SRD'], ['Assassin', 'PHB'], ['Arcane Trickster', 'PHB'], ['Inquisitive', 'XGE'], ['Mastermind', 'XGE'], ['Scout', 'XGE'],
    ['Swashbuckler', 'XGE'], ['Phantom', 'TCE'], ['Soulknife', 'TCE']],
  sorcerer: [['Draconic', 'SRD'], ['Wild Magic', 'PHB'], ['Divine Soul', 'XGE'], ['Shadow Magic', 'XGE'], ['Storm Sorcery', 'XGE'],
    ['Aberrant Mind', 'TCE'], ['Clockwork Soul', 'TCE'], ['Lunar Sorcery', 'DSotDQ']],
  warlock: [['Fiend', 'SRD'], ['Archfey', 'PHB'], ['Great Old One', 'PHB'], ['Celestial', 'XGE'], ['Hexblade', 'XGE'], ['Fathomless', 'TCE'],
    ['Genie', 'TCE'], ['Undead', 'VRGR'], ['Undying', 'SCAG']],
  wizard: [['Evocation', 'SRD'], ['Abjuration', 'PHB'], ['Conjuration', 'PHB'], ['Divination', 'PHB'], ['Enchantment', 'PHB'], ['Illusion', 'PHB'],
    ['Necromancy', 'PHB'], ['Transmutation', 'PHB'], ['War Magic', 'XGE'], ['Bladesinging', 'TCE'], ['Order of Scribes', 'TCE'],
    ['Chronurgy', 'EGW'], ['Graviturgy', 'EGW']],
};

// Levels of granted spells that are not in the SRD spell list (so the app can file them correctly)
window.EXTRA_SPELL_LEVELS = { 'Ray of Sickness': 1 };

// Key: "class:Subclass".
//   caster:    'third' etc. — makes the class a spellcaster automatically
//   spells:    [class level needed, spell name, group label] — always known/prepared, don't count against your limits
//   spellList: class whose spell list this subclass uses (search filter)
//   expanded:  extra spells you may pick from (Warlock patrons); shown in the class spell search
//   choice:    a pick you change during play (shown on the class card)
//   trackers:  limited uses: { n, max (number or (level, character) => number), reset: 'short' | 'long', lvl }
//   freeCast:  spells from `group` matching the current choice, of level <= maxLevel, can be cast with tracker `tracker`
window.SUBCLASS_FEATURES = {
  'fighter:Eldritch Knight': { caster: 'third', castAbility: 'int', spellList: 'wizard' },
  'rogue:Arcane Trickster': { caster: 'third', castAbility: 'int', spellList: 'wizard' },

  'cleric:Life': {
    spells: [[1, 'Bless'], [1, 'Cure Wounds'], [3, 'Lesser Restoration'], [3, 'Spiritual Weapon'], [5, 'Beacon of Hope'], [5, 'Revivify'],
      [7, 'Death Ward'], [7, 'Guardian of Faith'], [9, 'Mass Cure Wounds'], [9, 'Raise Dead']],
  },
  'paladin:Devotion': {
    spells: [[3, 'Protection from Evil and Good'], [3, 'Sanctuary'], [5, 'Lesser Restoration'], [5, 'Zone of Truth'], [9, 'Beacon of Hope'],
      [9, 'Dispel Magic'], [13, 'Freedom of Movement'], [13, 'Guardian of Faith'], [17, 'Commune'], [17, 'Flame Strike']],
  },
  'warlock:Fiend': {
    expanded: ['Burning Hands', 'Command', 'Blindness/Deafness', 'Scorching Ray', 'Fireball', 'Stinking Cloud', 'Fire Shield', 'Wall of Fire',
      'Flame Strike', 'Hallow'],
  },
  'sorcerer:Lunar Sorcery': {
    choice: { label: 'Lunar phase', options: ['Full Moon', 'New Moon', 'Crescent Moon'] },
    spells: [[1, 'Sacred Flame', 'Moon Fire'],
      [1, 'Shield', 'Full Moon'], [1, 'Ray of Sickness', 'New Moon'], [1, 'Color Spray', 'Crescent Moon'],
      [3, 'Lesser Restoration', 'Full Moon'], [3, 'Blindness/Deafness', 'New Moon'], [3, 'Alter Self', 'Crescent Moon'],
      [5, 'Dispel Magic', 'Full Moon'], [5, 'Vampiric Touch', 'New Moon'], [5, 'Phantom Steed', 'Crescent Moon'],
      [7, 'Death Ward', 'Full Moon'], [7, 'Confusion', 'New Moon'], [7, 'Hallucinatory Terrain', 'Crescent Moon'],
      [9, 'Telepathic Bond', 'Full Moon'], [9, 'Hold Monster', 'New Moon'], [9, 'Mislead', 'Crescent Moon']],
    trackers: [{ n: 'Lunar Embodiment free cast', max: 1, reset: 'long', lvl: 1 }],
    freeCast: { tracker: 0, maxLevel: 1, matchChoice: true },
  },
};

// Core class resources, by class level
const upTo = (table) => (L) => { let v = 0; for (const [lv, n] of table) if (L >= lv) v = n; return v; };
window.CLASS_TRACKERS = {
  barbarian: [{ n: 'Rage', max: upTo([[1, 2], [3, 3], [6, 4], [12, 5], [17, 6], [20, 99]]), reset: 'long', lvl: 1 }],
  bard: [{ n: 'Bardic Inspiration', max: (L, c) => Math.max(1, Math.floor((c.abilities.cha - 10) / 2)), reset: L => (L >= 5 ? 'short' : 'long'), lvl: 1 }],
  cleric: [{ n: 'Channel Divinity', max: upTo([[2, 1], [6, 2], [18, 3]]), reset: 'short', lvl: 2 }],
  druid: [{ n: 'Wild Shape', max: 2, reset: 'short', lvl: 2 }],
  fighter: [{ n: 'Second Wind', max: 1, reset: 'short', lvl: 1 }, { n: 'Action Surge', max: upTo([[2, 1], [17, 2]]), reset: 'short', lvl: 2 },
    { n: 'Indomitable', max: upTo([[9, 1], [13, 2], [17, 3]]), reset: 'long', lvl: 9 }],
  monk: [{ n: 'Ki points', max: L => L, reset: 'short', lvl: 2 }],
  paladin: [{ n: 'Lay on Hands (HP pool)', max: L => L * 5, reset: 'long', lvl: 1 }, { n: 'Channel Divinity', max: 1, reset: 'short', lvl: 3 }],
  sorcerer: [{ n: 'Sorcery points', max: L => L, reset: 'long', lvl: 2 }],
  wizard: [{ n: 'Arcane Recovery', max: 1, reset: 'long', lvl: 1 }],
};

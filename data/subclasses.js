// Subclass names (all official 5e 2014-rules books) and the mechanics the app automates for some of them.
// Names only for non-SRD content; rules text stays in your books. Add more presets to SUBCLASS_FEATURES below.
(() => {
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

// Key: "class:Subclass".
//   caster / castAbility: makes the class a spellcaster automatically (third casters)
//   spellList:  extra class spell lists this subclass can pick from (search filter)
//   spells:     [class level needed, spell name, group] — always known/prepared, don't count against your limits
//   spellsByChoice: only spells whose group matches the current choice are granted (e.g. Circle of the Land terrain)
//   expanded / expandedByChoice: extra spells you may pick from (Warlock patrons); shown in the spell search
//   choice:     a pick you change during play (shown on the class card)
//   trackers:   limited uses: { n, max (number or (level, character, helpers) => number), reset: 'short' | 'long', lvl }
//   freeCast:   spells of level <= maxLevel from `group` (or matching the current choice) can be cast with tracker `tracker`
// Spell names use their SRD names where one exists (e.g. "Tiny Hut" for Leomund's Tiny Hut); case doesn't matter.
const at = (levels, pairs) => pairs.flatMap((names, i) => names.map(n => [levels[i], n]));
const DOMAIN = [1, 3, 5, 7, 9], OATH = [3, 5, 9, 13, 17], CIRCLE = [3, 5, 7, 9], RANGER = [3, 5, 9, 13, 17];
const byChoice = (levels, table) => Object.entries(table).flatMap(([group, pairs]) => at(levels, pairs).map(([l, n]) => [l, n, group]));
const prof = (L, c, h) => h.prof;

window.SUBCLASS_FEATURES = {
  // ----- Cleric domains (domain spells at cleric levels 1, 3, 5, 7, 9)
  'cleric:Life': { spells: at(DOMAIN, [['Bless', 'Cure Wounds'], ['Lesser Restoration', 'Spiritual Weapon'], ['Beacon of Hope', 'Revivify'], ['Death Ward', 'Guardian of Faith'], ['Mass Cure Wounds', 'Raise Dead']]) },
  'cleric:Knowledge': { spells: at(DOMAIN, [['Command', 'Identify'], ['Augury', 'Suggestion'], ['Nondetection', 'Speak with Dead'], ['Arcane Eye', 'Confusion'], ['Legend Lore', 'Scrying']]) },
  'cleric:Light': { spells: [[1, 'Light'], ...at(DOMAIN, [['Burning Hands', 'Faerie Fire'], ['Flaming Sphere', 'Scorching Ray'], ['Daylight', 'Fireball'], ['Guardian of Faith', 'Wall of Fire'], ['Flame Strike', 'Scrying']])],
    trackers: [{ n: 'Warding Flare', max: (L, c, h) => Math.max(1, h.mod('wis')), reset: 'long', lvl: 1 }] },
  'cleric:Nature': { spells: at(DOMAIN, [['Animal Friendship', 'Speak with Animals'], ['Barkskin', 'Spike Growth'], ['Plant Growth', 'Wind Wall'], ['Dominate Beast', 'Grasping Vine'], ['Insect Plague', 'Tree Stride']]), spellList: ['druid'] },
  'cleric:Tempest': { spells: at(DOMAIN, [['Fog Cloud', 'Thunderwave'], ['Gust of Wind', 'Shatter'], ['Call Lightning', 'Sleet Storm'], ['Control Water', 'Ice Storm'], ['Destructive Wave', 'Insect Plague']]),
    trackers: [{ n: 'Wrath of the Storm', max: (L, c, h) => Math.max(1, h.mod('wis')), reset: 'long', lvl: 1 }] },
  'cleric:Trickery': { spells: at(DOMAIN, [['Charm Person', 'Disguise Self'], ['Mirror Image', 'Pass without Trace'], ['Blink', 'Dispel Magic'], ['Dimension Door', 'Polymorph'], ['Dominate Person', 'Modify Memory']]) },
  'cleric:War': { spells: at(DOMAIN, [['Divine Favor', 'Shield of Faith'], ['Magic Weapon', 'Spiritual Weapon'], ["Crusader's Mantle", 'Spirit Guardians'], ['Freedom of Movement', 'Stoneskin'], ['Flame Strike', 'Hold Monster']]),
    trackers: [{ n: 'War Priest attacks', max: (L, c, h) => Math.max(1, h.mod('wis')), reset: 'long', lvl: 1 }] },
  'cleric:Death': { spells: at(DOMAIN, [['False Life', 'Ray of Sickness'], ['Blindness/Deafness', 'Ray of Enfeeblement'], ['Animate Dead', 'Vampiric Touch'], ['Blight', 'Death Ward'], ['Antilife Shell', 'Cloudkill']]) },
  'cleric:Forge': { spells: at(DOMAIN, [['Identify', 'Searing Smite'], ['Heat Metal', 'Magic Weapon'], ['Elemental Weapon', 'Protection from Energy'], ['Fabricate', 'Wall of Fire'], ['Animate Objects', 'Creation']]) },
  'cleric:Grave': { spells: [[1, 'Spare the Dying'], ...at(DOMAIN, [['Bane', 'False Life'], ['Gentle Repose', 'Ray of Enfeeblement'], ['Revivify', 'Vampiric Touch'], ['Blight', 'Death Ward'], ['Antilife Shell', 'Raise Dead']])],
    trackers: [{ n: 'Eyes of the Grave', max: (L, c, h) => Math.max(1, h.mod('wis')), reset: 'long', lvl: 1 }] },
  'cleric:Order': { spells: at(DOMAIN, [['Command', 'Heroism'], ['Hold Person', 'Zone of Truth'], ['Mass Healing Word', 'Slow'], ['Compulsion', 'Locate Creature'], ['Commune', 'Dominate Person']]) },
  'cleric:Peace': { spells: at(DOMAIN, [['Heroism', 'Sanctuary'], ['Aid', 'Warding Bond'], ['Beacon of Hope', 'Sending'], ['Aura of Purity', 'Resilient Sphere'], ['Greater Restoration', 'Telepathic Bond']]),
    trackers: [{ n: 'Emboldening Bond', max: prof, reset: 'long', lvl: 1 }] },
  'cleric:Twilight': { spells: at(DOMAIN, [['Faerie Fire', 'Sleep'], ['Moonbeam', 'See Invisibility'], ['Aura of Vitality', 'Tiny Hut'], ['Aura of Life', 'Greater Invisibility'], ['Circle of Power', 'Mislead']]) },
  'cleric:Arcana': { spells: at(DOMAIN, [['Detect Magic', 'Magic Missile'], ['Magic Weapon', "Arcanist's Magic Aura"], ['Dispel Magic', 'Magic Circle'], ['Arcane Eye', 'Secret Chest'], ['Planar Binding', 'Teleportation Circle']]), spellList: ['wizard'] },

  // ----- Paladin oaths (oath spells at paladin levels 3, 5, 9, 13, 17)
  'paladin:Devotion': { spells: at(OATH, [['Protection from Evil and Good', 'Sanctuary'], ['Lesser Restoration', 'Zone of Truth'], ['Beacon of Hope', 'Dispel Magic'], ['Freedom of Movement', 'Guardian of Faith'], ['Commune', 'Flame Strike']]) },
  'paladin:Ancients': { spells: at(OATH, [['Ensnaring Strike', 'Speak with Animals'], ['Misty Step', 'Moonbeam'], ['Plant Growth', 'Protection from Energy'], ['Ice Storm', 'Stoneskin'], ['Commune with Nature', 'Tree Stride']]) },
  'paladin:Vengeance': { spells: at(OATH, [['Bane', "Hunter's Mark"], ['Hold Person', 'Misty Step'], ['Haste', 'Protection from Energy'], ['Banishment', 'Dimension Door'], ['Hold Monster', 'Scrying']]) },
  'paladin:Oathbreaker': { spells: at(OATH, [['Hellish Rebuke', 'Inflict Wounds'], ['Crown of Madness', 'Darkness'], ['Animate Dead', 'Bestow Curse'], ['Blight', 'Confusion'], ['Contagion', 'Dominate Person']]) },
  'paladin:Conquest': { spells: at(OATH, [['Armor of Agathys', 'Command'], ['Hold Person', 'Spiritual Weapon'], ['Bestow Curse', 'Fear'], ['Dominate Beast', 'Stoneskin'], ['Cloudkill', 'Dominate Person']]) },
  'paladin:Redemption': { spells: at(OATH, [['Sanctuary', 'Sleep'], ['Calm Emotions', 'Hold Person'], ['Counterspell', 'Hypnotic Pattern'], ['Resilient Sphere', 'Stoneskin'], ['Hold Monster', 'Wall of Force']]) },
  'paladin:Glory': { spells: at(OATH, [['Guiding Bolt', 'Heroism'], ['Enhance Ability', 'Magic Weapon'], ['Haste', 'Protection from Energy'], ['Compulsion', 'Freedom of Movement'], ['Commune', 'Flame Strike']]) },
  'paladin:Watchers': { spells: at(OATH, [['Alarm', 'Detect Magic'], ['Moonbeam', 'See Invisibility'], ['Counterspell', 'Nondetection'], ['Aura of Purity', 'Banishment'], ['Hold Monster', 'Scrying']]) },
  'paladin:Crown': { spells: at(OATH, [['Command', 'Compelled Duel'], ['Warding Bond', 'Zone of Truth'], ['Aura of Vitality', 'Spirit Guardians'], ['Banishment', 'Guardian of Faith'], ['Circle of Power', 'Geas']]) },

  // ----- Druid circles
  'druid:Land': {
    choice: { label: 'Land', options: ['Arctic', 'Coast', 'Desert', 'Forest', 'Grassland', 'Mountain', 'Swamp', 'Underdark'] },
    spellsByChoice: true,
    spells: byChoice(CIRCLE, {
      Arctic: [['Hold Person', 'Spike Growth'], ['Sleet Storm', 'Slow'], ['Freedom of Movement', 'Ice Storm'], ['Commune with Nature', 'Cone of Cold']],
      Coast: [['Mirror Image', 'Misty Step'], ['Water Breathing', 'Water Walk'], ['Control Water', 'Freedom of Movement'], ['Conjure Elemental', 'Scrying']],
      Desert: [['Blur', 'Silence'], ['Create Food and Water', 'Protection from Energy'], ['Blight', 'Hallucinatory Terrain'], ['Insect Plague', 'Wall of Stone']],
      Forest: [['Barkskin', 'Spider Climb'], ['Call Lightning', 'Plant Growth'], ['Divination', 'Freedom of Movement'], ['Commune with Nature', 'Tree Stride']],
      Grassland: [['Invisibility', 'Pass without Trace'], ['Daylight', 'Haste'], ['Divination', 'Freedom of Movement'], ['Dream', 'Insect Plague']],
      Mountain: [['Spider Climb', 'Spike Growth'], ['Lightning Bolt', 'Meld into Stone'], ['Stone Shape', 'Stoneskin'], ['Passwall', 'Wall of Stone']],
      Swamp: [['Darkness', 'Acid Arrow'], ['Water Walk', 'Stinking Cloud'], ['Freedom of Movement', 'Locate Creature'], ['Insect Plague', 'Scrying']],
      Underdark: [['Spider Climb', 'Web'], ['Gaseous Form', 'Stinking Cloud'], ['Greater Invisibility', 'Stone Shape'], ['Cloudkill', 'Insect Plague']],
    }),
    trackers: [{ n: 'Natural Recovery', max: 1, reset: 'long', lvl: 2 }],
  },
  'druid:Spores': { spells: [[2, 'Chill Touch'], ...at(CIRCLE, [['Blindness/Deafness', 'Gentle Repose'], ['Animate Dead', 'Gaseous Form'], ['Blight', 'Confusion'], ['Cloudkill', 'Contagion']])] },
  'druid:Wildfire': { spells: at([2, 3, 5, 7, 9], [['Burning Hands', 'Cure Wounds'], ['Flaming Sphere', 'Scorching Ray'], ['Plant Growth', 'Revivify'], ['Aura of Life', 'Fire Shield'], ['Flame Strike', 'Mass Cure Wounds']]) },
  'druid:Stars': { spells: [[2, 'Guidance', 'Star Map'], [2, 'Guiding Bolt', 'Star Map']],
    trackers: [{ n: 'Star Map: free Guiding Bolt', max: prof, reset: 'long', lvl: 2 }], freeCast: { tracker: 0, maxLevel: 1, group: 'Star Map' } },
  'druid:Dreams': { trackers: [{ n: 'Balm of the Summer Court (d6s)', max: L => L, reset: 'long', lvl: 2 }] },

  // ----- Sorcerer origins
  'sorcerer:Lunar Sorcery': {
    choice: { label: 'Lunar phase', options: ['Full Moon', 'New Moon', 'Crescent Moon'] },
    spells: [[1, 'Sacred Flame', 'Moon Fire'], ...byChoice([1, 3, 5, 7, 9], {
      'Full Moon': [['Shield'], ['Lesser Restoration'], ['Dispel Magic'], ['Death Ward'], ['Telepathic Bond']],
      'New Moon': [['Ray of Sickness'], ['Blindness/Deafness'], ['Vampiric Touch'], ['Confusion'], ['Hold Monster']],
      'Crescent Moon': [['Color Spray'], ['Alter Self'], ['Phantom Steed'], ['Hallucinatory Terrain'], ['Mislead']],
    })],
    trackers: [{ n: 'Lunar Embodiment free cast', max: 1, reset: 'long', lvl: 1 }],
    freeCast: { tracker: 0, maxLevel: 1, matchChoice: true },
  },
  'sorcerer:Divine Soul': {
    choice: { label: 'Divine affinity', options: ['Good', 'Evil', 'Law', 'Chaos', 'Neutrality'] },
    spellsByChoice: true,
    spells: [[1, 'Cure Wounds', 'Good'], [1, 'Inflict Wounds', 'Evil'], [1, 'Bless', 'Law'], [1, 'Bane', 'Chaos'], [1, 'Protection from Evil and Good', 'Neutrality']],
    spellList: ['cleric'],
    trackers: [{ n: 'Favored by the Gods', max: 1, reset: 'short', lvl: 1 }],
  },
  'sorcerer:Aberrant Mind': { spells: [[1, 'Mind Sliver'], ...at(DOMAIN, [['Arms of Hadar', 'Dissonant Whispers'], ['Calm Emotions', 'Detect Thoughts'], ['Hunger of Hadar', 'Sending'], ['Black Tentacles', 'Summon Aberration'], ['Telepathic Bond', 'Telekinesis']])] },
  'sorcerer:Clockwork Soul': { spells: at(DOMAIN, [['Alarm', 'Protection from Evil and Good'], ['Aid', 'Lesser Restoration'], ['Dispel Magic', 'Protection from Energy'], ['Freedom of Movement', 'Summon Construct'], ['Greater Restoration', 'Wall of Force']]),
    trackers: [{ n: 'Restore Balance', max: prof, reset: 'long', lvl: 1 }] },
  'sorcerer:Shadow Magic': { spells: [[3, 'Darkness']] },
  'sorcerer:Wild Magic': { trackers: [{ n: 'Tides of Chaos', max: 1, reset: 'long', lvl: 1 }] },

  // ----- Warlock patrons (expanded spell lists: options to learn, not automatically known)
  'warlock:Fiend': { expanded: ['Burning Hands', 'Command', 'Blindness/Deafness', 'Scorching Ray', 'Fireball', 'Stinking Cloud', 'Fire Shield', 'Wall of Fire', 'Flame Strike', 'Hallow'],
    trackers: [{ n: "Dark One's Own Luck", max: 1, reset: 'short', lvl: 6 }] },
  'warlock:Archfey': { expanded: ['Faerie Fire', 'Sleep', 'Calm Emotions', 'Phantasmal Force', 'Blink', 'Plant Growth', 'Dominate Beast', 'Greater Invisibility', 'Dominate Person', 'Seeming'],
    trackers: [{ n: 'Fey Presence', max: 1, reset: 'short', lvl: 1 }] },
  'warlock:Great Old One': { expanded: ['Dissonant Whispers', 'Hideous Laughter', 'Detect Thoughts', 'Phantasmal Force', 'Clairvoyance', 'Sending', 'Dominate Beast', 'Black Tentacles', 'Dominate Person', 'Telekinesis'] },
  'warlock:Celestial': { spells: [[1, 'Light'], [1, 'Sacred Flame']],
    expanded: ['Cure Wounds', 'Guiding Bolt', 'Flaming Sphere', 'Lesser Restoration', 'Daylight', 'Revivify', 'Guardian of Faith', 'Wall of Fire', 'Flame Strike', 'Greater Restoration'],
    trackers: [{ n: 'Healing Light (d6s)', max: L => 1 + L, reset: 'long', lvl: 1 }] },
  'warlock:Hexblade': { expanded: ['Shield', 'Wrathful Smite', 'Blur', 'Branding Smite', 'Blink', 'Elemental Weapon', 'Phantasmal Killer', 'Staggering Smite', 'Banishing Smite', 'Cone of Cold'],
    trackers: [{ n: "Hexblade's Curse", max: 1, reset: 'short', lvl: 1 }] },
  'warlock:Fathomless': { expanded: ['Create or Destroy Water', 'Thunderwave', 'Gust of Wind', 'Silence', 'Lightning Bolt', 'Sleet Storm', 'Control Water', 'Summon Elemental', 'Arcane Hand', 'Cone of Cold'],
    trackers: [{ n: 'Tentacle of the Deeps', max: prof, reset: 'long', lvl: 1 }] },
  'warlock:Genie': {
    choice: { label: 'Genie kind', options: ['Dao', 'Djinni', 'Efreeti', 'Marid'] },
    expanded: ['Detect Evil and Good', 'Phantasmal Force', 'Create Food and Water', 'Phantasmal Killer', 'Creation', 'Wish'],
    expandedByChoice: {
      Dao: ['Sanctuary', 'Spike Growth', 'Meld into Stone', 'Stone Shape', 'Wall of Stone'],
      Djinni: ['Thunderwave', 'Gust of Wind', 'Wind Wall', 'Greater Invisibility', 'Seeming'],
      Efreeti: ['Burning Hands', 'Scorching Ray', 'Fireball', 'Fire Shield', 'Flame Strike'],
      Marid: ['Fog Cloud', 'Blur', 'Sleet Storm', 'Control Water', 'Cone of Cold'],
    },
    trackers: [{ n: 'Bottled Respite', max: 1, reset: 'long', lvl: 1 }],
  },
  'warlock:Undead': { expanded: ['Bane', 'False Life', 'Blindness/Deafness', 'Phantasmal Force', 'Phantom Steed', 'Speak with Dead', 'Death Ward', 'Greater Invisibility', 'Antilife Shell', 'Cloudkill'],
    trackers: [{ n: 'Form of Dread', max: prof, reset: 'long', lvl: 1 }] },
  'warlock:Undying': { spells: [[1, 'Spare the Dying']],
    expanded: ['False Life', 'Ray of Sickness', 'Blindness/Deafness', 'Silence', 'Feign Death', 'Speak with Dead', 'Aura of Life', 'Death Ward', 'Contagion', 'Legend Lore'] },

  // ----- Ranger conclaves (spells at ranger levels 3, 5, 9, 13, 17)
  'ranger:Gloom Stalker': { spells: at(RANGER, [['Disguise Self'], ['Rope Trick'], ['Fear'], ['Greater Invisibility'], ['Seeming']]) },
  'ranger:Horizon Walker': { spells: at(RANGER, [['Protection from Evil and Good'], ['Misty Step'], ['Haste'], ['Banishment'], ['Teleportation Circle']]),
    trackers: [{ n: 'Detect Portal', max: 1, reset: 'short', lvl: 3 }] },
  'ranger:Monster Slayer': { spells: at(RANGER, [['Protection from Evil and Good'], ['Zone of Truth'], ['Magic Circle'], ['Banishment'], ['Hold Monster']]) },
  'ranger:Fey Wanderer': { spells: at(RANGER, [['Charm Person'], ['Misty Step'], ['Dispel Magic'], ['Dimension Door'], ['Mislead']]) },
  'ranger:Swarmkeeper': { spells: [[3, 'Mage Hand'], ...at(RANGER, [['Faerie Fire'], ['Web'], ['Gaseous Form'], ['Arcane Eye'], ['Insect Plague']])] },
  'ranger:Drakewarden': { spells: [[3, 'Thaumaturgy']] },

  // ----- Third casters and other martial subclasses
  'fighter:Eldritch Knight': { caster: 'third', castAbility: 'int', spellList: ['wizard'] },
  'rogue:Arcane Trickster': { caster: 'third', castAbility: 'int', spellList: ['wizard'], spells: [[3, 'Mage Hand']] },
  'fighter:Battle Master': { trackers: [{ n: 'Superiority dice', max: L => (L >= 15 ? 6 : L >= 7 ? 5 : 4), reset: 'short', lvl: 3 }] },
  'fighter:Arcane Archer': { trackers: [{ n: 'Arcane Shot', max: 2, reset: 'short', lvl: 3 }] },
  'fighter:Samurai': { trackers: [{ n: 'Fighting Spirit', max: 3, reset: 'long', lvl: 3 }] },
  'fighter:Psi Warrior': { trackers: [{ n: 'Psionic Energy dice', max: (L, c, h) => 2 * h.prof, reset: 'long', lvl: 3 }] },
  'fighter:Rune Knight': { trackers: [{ n: "Giant's Might", max: prof, reset: 'long', lvl: 3 }] },
  'fighter:Echo Knight': { trackers: [{ n: 'Unleash Incarnation', max: (L, c, h) => Math.max(1, h.mod('con')), reset: 'long', lvl: 3 }] },
  'rogue:Soulknife': { trackers: [{ n: 'Psionic Energy dice', max: (L, c, h) => 2 * h.prof, reset: 'long', lvl: 3 }] },
  'monk:Shadow': { spells: [[3, 'Minor Illusion']] },
  'bard:Creation': { trackers: [{ n: 'Performance of Creation', max: 1, reset: 'long', lvl: 3 }] },
  'wizard:Divination': { trackers: [{ n: 'Portent dice', max: L => (L >= 14 ? 3 : 2), reset: 'long', lvl: 2 }] },
};

// Levels of granted / expanded spells that are not in the SRD spell list (so the app can file them correctly)
window.EXTRA_SPELL_LEVELS = {
  'Ray of Sickness': 1, 'Searing Smite': 1, 'Ensnaring Strike': 1, 'Armor of Agathys': 1,
  'Compelled Duel': 1, 'Dissonant Whispers': 1, 'Arms of Hadar': 1, 'Wrathful Smite': 1, 'Mind Sliver': 0,
  'Crown of Madness': 2, 'Pass without Trace': 2, 'Phantasmal Force': 2, 'Summon Aberration': 4, 'Summon Construct': 4, 'Summon Elemental': 4,
  "Crusader's Mantle": 3, 'Aura of Vitality': 3, 'Hunger of Hadar': 3, 'Feign Death': 3, 'Elemental Weapon': 3,
  'Grasping Vine': 4, 'Aura of Purity': 4, 'Aura of Life': 4, 'Staggering Smite': 4,
  'Destructive Wave': 5, 'Circle of Power': 5, 'Banishing Smite': 5,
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
})();

'use strict';

// Level 60 Forever, patch 1.60.1, T1 raiding. Researched 2026-12-28.
// WoWTBC.gg provides raid-set baselines. Live Wowhead PvE guides cross-check them and supply alternatives.
// An array lists the recommendation first, followed by viable gear, throughput, or utility alternatives.
// Lower-rank effect matches are kept separate so a situational sidegrade is never reported as an upgrade.
// Survival Melee and Shockadin are stored as separate guide variants. Logs that identify only Survival
// or Retribution use the base spec because the Armory does not reliably identify those builds.
globalThis.GuildPveEnchants=(()=>{
 const sourceRoots={
  wowtbc:'https://wowtbc.gg/warcraftforever/bis-list/',
  wowhead:'https://www.wowhead.com/forever/guide/classes/',
  effects:'https://raiddex.com/en/wow-forever/enchants'
 };
 const specs={
  Druid:{
   Balance:{wowtbc:"balance-druid",wowhead:"druid/balance/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Arcane Power",
     LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Guardian:{wowtbc:"feral-tank-druid",wowhead:"druid/feral/bis-gear-tank",wowheadEnchants:"druid/feral/enchants-consumables-pve-tank",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Stamina)",NECK:"Enchant Necklace - Deflection",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:["Enchant Cloak - Superior Defense","Enchant Cloak - Agility"],CHEST:"Wild Leather Armor Kit",WRIST:["Enchant Bracer - Superior Deflection","Enchant Bracer - Superior Stamina"],
     HANDS:"Wild Leather Armor Kit",LEGS:"Wild Leather Armor Kit",FEET:"Enchant Boots - Speed",
     MAIN_HAND:["Enchant Weapon - Crusader","Enchant Weapon - Recovery"],TWO_HAND:["Enchant Weapon - Crusader","Enchant Weapon - Recovery","Enchant 2H Weapon - Superior Impact"]
    }
   },
   Feral:{wowtbc:"feral-dps-druid",wowheadEnchants:"druid/feral/enchants-consumables-pve-dps",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:["Enchant Gloves - Greater Agility","Enchant Gloves - Superior Strength"],LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:["Enchant Boots - Speed","Enchant Boots - Greater Agility"],
     TWO_HAND:"Enchant 2H Weapon - Superior Impact",MAIN_HAND:"Enchant Weapon - Agility"
    }
   },
   Restoration:{wowtbc:"restoration-druid",wowhead:"druid/restoration/bis-gear",wowheadEnchants:"druid/restoration/enchants-consumables-pve-healer",
    slots:{
     HEAD:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],NECK:"Enchant Necklace - Healing Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:["Enchant Chest - Greater Stats","Mystic Rugged Armor Kit"],WRIST:["Enchant Bracer - Healing Power","Enchant Bracer - Superior Spirit"],HANDS:"Mystic Rugged Armor Kit",
     LEGS:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],FEET:["Enchant Boots - Speed","Enchant Boots - Spirit","Mystic Rugged Armor Kit"],BACK:["Enchant Cloak - Greater Resistance","Enchant Cloak - Superior Defense"],
     MAIN_HAND:["Enchant Weapon - Insight","Enchant Weapon - Healing Power"],HELD_IN_OFF_HAND:["Enchant Off-Hand - Excellent Spirit","Enchant Off-Hand - Wisdom"],TWO_HAND:["Enchant Weapon - Insight","Enchant 2H Weapon - Mighty Healing Power"]
    }
   },
  },
  Hunter:{
   BeastMastery:{wowtbc:"beast-mastery-hunter",wowhead:"hunter/beast-mastery/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     RANGED:"SAF-T Ultra Precision Scope",TWO_HAND:"Enchant 2H Weapon - Agility",MAIN_HAND:"Enchant Weapon - Agility",
     OFF_HAND_WEAPON:"Enchant Weapon - Agility"
    }
   },
   Marksmanship:{wowtbc:"marksmanship-hunter",wowhead:"hunter/marksmanship/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     RANGED:"SAF-T Ultra Precision Scope",TWO_HAND:"Enchant 2H Weapon - Agility",MAIN_HAND:"Enchant Weapon - Agility",
     OFF_HAND_WEAPON:"Enchant Weapon - Agility"
    }
   },
   Survival:{wowtbc:"survival-hunter",wowhead:"hunter/survival/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     RANGED:"SAF-T Ultra Precision Scope",TWO_HAND:"Enchant 2H Weapon - Agility",MAIN_HAND:"Enchant Weapon - Agility",
     OFF_HAND_WEAPON:"Enchant Weapon - Agility"
    }
   },
   SurvivalMelee:{wowtbc:"survival-melee-hunter",wowhead:"hunter/survival/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",
     RANGED:"SAF-T Ultra Precision Scope",MAIN_HAND:"Enchant Weapon - Fiery Weapon",OFF_HAND_WEAPON:"Enchant Weapon - Agility",
     TWO_HAND:"Enchant 2H Weapon - Agility"
    }
   },
  },
  Mage:{
   Arcane:{wowtbc:"arcane-mage",wowhead:"mage/arcane/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Enchant Chest - Major Intellect",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Arcane Power",
     LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:["Enchant Weapon - Revelation","Enchant Weapon - Spell Power"],HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Fire:{wowtbc:"fire-mage",wowhead:"mage/fire/bis-gear",
    slots:{
     HEAD:"Arcanum of Focus",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:["Enchant Gloves - Fire Power","Mystic Rugged Armor Kit"],
     LEGS:"Arcanum of Focus",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:["Enchant Weapon - Spell Power","Enchant Weapon - Revelation"],HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Frost:{wowtbc:"frost-mage",wowhead:"mage/frost/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:["Enchant Gloves - Minor Haste","Enchant Gloves - Frost Power"],
     LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:["Enchant Weapon - Spell Power","Enchant Weapon - Revelation"],HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
  },
  Paladin:{
   Holy:{wowtbc:"holy-paladin",wowhead:"paladin/holy/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Intellect)",NECK:"Enchant Necklace - Healing Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Enchant Chest - Major Intellect",WRIST:["Enchant Bracer - Superior Intellect","Enchant Bracer - Healing Power"],HANDS:"Mystic Rugged Armor Kit",
     LEGS:"Lesser Arcane Amalgamation (+8 Intellect)",FEET:"Mystic Rugged Armor Kit",BACK:"Enchant Cloak - Greater Resistance",
     MAIN_HAND:"Enchant Weapon - Revelation",SHIELD:"Enchant Shield - Critical Strike",TWO_HAND:["Enchant 2H Weapon - Mighty Healing Power","Enchant Weapon - Revelation"],
     HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Protection:{wowtbc:"protection-paladin",wowhead:"paladin/protection/bis-gear",
    slots:{
     HEAD:"Lesser Arcanum of Constitution",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Wild Leather Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",
     HANDS:"Enchant Gloves - Holy Power",LEGS:"Wild Leather Armor Kit",FEET:"Wild Leather Armor Kit",
     MAIN_HAND:"Enchant Weapon - Spell Power",SHIELD:["Enchant Shield - Excellent Stamina","Enchant Shield - Critical Strike"]
    }
   },
   Retribution:{wowtbc:"retribution-paladin",wowhead:"paladin/retribution/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Greater Spellpower",
     HANDS:"Enchant Gloves - Holy Power",LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Greater Agility",
     MAIN_HAND:"Enchant Weapon - Crusader"
    }
   },
   Shockadin:{wowtbc:"shockadin-paladin",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Greater Spellpower",
     HANDS:"Enchant Gloves - Superior Strength",LEGS:"Arcanum of Rapidity",FEET:"Mystic Rugged Armor Kit",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
  },
  Priest:{
   Discipline:{wowtbc:"discipline-priest",wowhead:"priest/discipline/bis-gear",wowheadEnchants:"priest/discipline/enchants-consumables-pve-healer",
    slots:{
     HEAD:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],NECK:"Enchant Necklace - Healing Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Healing Power",HANDS:["Enchant Gloves - Minor Haste","Mystic Rugged Armor Kit"],
     LEGS:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],FEET:["Enchant Boots - Speed","Mystic Rugged Armor Kit"],BACK:"Enchant Cloak - Greater Resistance",
     MAIN_HAND:"Enchant Weapon - Insight",HELD_IN_OFF_HAND:["Enchant Off-Hand - Excellent Spirit","Enchant Off-Hand - Wisdom"],TWO_HAND:["Enchant Weapon - Insight","Enchant 2H Weapon - Mighty Healing Power"]
    }
   },
   Holy:{wowtbc:"holy-priest",wowhead:"priest/holy/bis-gear",wowheadEnchants:"priest/holy/enchants-consumables-pve-healer",
    slots:{
     HEAD:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],NECK:"Enchant Necklace - Healing Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Healing Power",HANDS:["Enchant Gloves - Minor Haste","Mystic Rugged Armor Kit"],
     LEGS:["Lesser Arcane Amalgamation (+8 Spirit)","Arcanum of Focus"],FEET:["Enchant Boots - Speed","Mystic Rugged Armor Kit"],BACK:"Enchant Cloak - Greater Resistance",
     MAIN_HAND:"Enchant Weapon - Insight",HELD_IN_OFF_HAND:["Enchant Off-Hand - Excellent Spirit","Enchant Off-Hand - Wisdom"],TWO_HAND:["Enchant Weapon - Insight","Enchant 2H Weapon - Mighty Healing Power"]
    }
   },
   Shadow:{wowtbc:"shadow-priest",wowhead:"priest/shadow/bis-gear",
    slots:{
     HEAD:"Arcanum of Focus",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Shadow Power",
     LEGS:"Arcanum of Focus",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
  },
  Rogue:{
   Assassination:{wowtbc:"assassination-rogue",wowhead:"rogue/assassination/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader",OFF_HAND_WEAPON:["Enchant Weapon - Crusader","Enchant Weapon - Agility"]
    }
   },
   Combat:{wowtbc:"combat-rogue",wowhead:"rogue/combat/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader",OFF_HAND_WEAPON:"Enchant Weapon - Crusader"
    }
   },
   Subtlety:{wowtbc:"subtlety-rogue",wowhead:"rogue/subtlety/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Agility)",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Agility",
     HANDS:"Enchant Gloves - Greater Agility",LEGS:"Lesser Arcane Amalgamation (+8 Agility)",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader",OFF_HAND_WEAPON:["Enchant Weapon - Crusader","Enchant Weapon - Agility"]
    }
   },
  },
  Shaman:{
   Elemental:{wowtbc:"elemental-shaman",wowhead:"shaman/elemental/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Natural Power",
     LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     MAIN_HAND:"Enchant Weapon - Revelation",SHIELD:"Enchant Shield - Critical Strike",TWO_HAND:"Enchant 2H Weapon - Spellblasting",
     HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Enhancement:{wowtbc:"enhancement-shaman",wowhead:"shaman/enhancement/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Strength",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Greater Spellpower",
     HANDS:"Enchant Gloves - Superior Strength",LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Crusader"
    }
   },
   Restoration:{wowtbc:"restoration-shaman",wowhead:"shaman/restoration/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Spirit)",NECK:"Enchant Necklace - Healing Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Enchant Chest - Major Intellect",WRIST:"Enchant Bracer - Healing Power",HANDS:"Mystic Rugged Armor Kit",
     LEGS:"Lesser Arcane Amalgamation (+8 Spirit)",FEET:["Enchant Boots - Speed","Mystic Rugged Armor Kit"],BACK:"Enchant Cloak - Greater Resistance",
     MAIN_HAND:"Enchant Weapon - Insight",HELD_IN_OFF_HAND:["Enchant Off-Hand - Excellent Spirit","Enchant Off-Hand - Wisdom"],TWO_HAND:["Enchant 2H Weapon - Mighty Healing Power","Enchant Weapon - Insight"]
    }
   },
  },
  Warlock:{
   Affliction:{wowtbc:"affliction-warlock",wowhead:"warlock/affliction/bis-gear",
    slots:{
     HEAD:"Arcanum of Focus",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Shadow Power",
     LEGS:"Arcanum of Focus",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Demonology:{wowtbc:"demonology-warlock",wowhead:"warlock/demonology/bis-gear",
    slots:{
     HEAD:"Arcanum of Focus",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Fire Power",
     LEGS:"Arcanum of Focus",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
   Destruction:{wowtbc:"destruction-warlock",wowhead:"warlock/destruction/bis-gear",
    slots:{
     HEAD:"Arcanum of Focus",NECK:"Enchant Necklace - Spell Power",SHOULDER:"Chromatic Mantle of the Dawn",
     CHEST:"Mystic Rugged Armor Kit",WRIST:"Enchant Bracer - Greater Spellpower",HANDS:"Enchant Gloves - Fire Power",
     LEGS:"Arcanum of Focus",FEET:"Enchant Boots - Speed",BACK:"Enchant Cloak - Greater Resistance",
     TWO_HAND:"Enchant 2H Weapon - Spellblasting",MAIN_HAND:"Enchant Weapon - Spell Power",HELD_IN_OFF_HAND:"Enchant Off-Hand - Wisdom"
    }
   },
  },
  Warrior:{
   Arms:{wowtbc:"arms-warrior",wowhead:"warrior/arms/bis-gear",
    slots:{
     HEAD:"Lesser Arcane Amalgamation (+8 Strength)",NECK:"Enchant Necklace - Strength",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Strength",
     HANDS:"Enchant Gloves - Superior Strength",LEGS:"Lesser Arcane Amalgamation (+8 Strength)",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader"
    }
   },
   Fury:{wowtbc:"fury-warrior",wowhead:"warrior/fury/bis-gear",
    slots:{
     HEAD:"Arcanum of Rapidity",NECK:"Enchant Necklace - Strength",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Enchant Chest - Greater Stats",WRIST:"Enchant Bracer - Superior Strength",
     HANDS:"Enchant Gloves - Superior Strength",LEGS:"Arcanum of Rapidity",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader",OFF_HAND_WEAPON:"Enchant Weapon - Crusader"
    }
   },
   Protection:{wowtbc:"protection-warrior",wowhead:"warrior/protection/bis-gear",
    slots:{
     HEAD:"Lesser Arcanum of Constitution",NECK:"Enchant Necklace - Agility",SHOULDER:"Chromatic Mantle of the Dawn",
     BACK:"Enchant Cloak - Agility",CHEST:"Wild Leather Armor Kit",WRIST:"Enchant Bracer - Superior Stamina",
     HANDS:"Wild Leather Armor Kit",LEGS:"Wild Leather Armor Kit",FEET:"Enchant Boots - Speed",
     MAIN_HAND:"Enchant Weapon - Crusader",SHIELD:["Thorium Shield Spike","Enchant Shield - Excellent Stamina"]
    }
   },
  },
 };
 const enchants={
  "Arcanum of Focus":{"description":"Healing and Spell Damage +8"},
  "Arcanum of Rapidity":{"description":"Haste +1%"},
  "Chromatic Mantle of the Dawn":{"description":"+5 All Resistances"},
  "Enchant 2H Weapon - Agility":{"description":"Agility +25","weaker":["Agility +15"]},
  "Enchant 2H Weapon - Mighty Healing Power":{"description":"Healing Spells +100, Damage Spells +34","weaker":["Healing Spells +55, Damage Spells +18","Healing Spells +55"]},
  "Enchant 2H Weapon - Spellblasting":{"description":"+65 Spell Power","weaker":["Spell Power +55","Spell Power +30","Enchant Weapon - Spell Power","Enchant 2H Weapon - Mighty Spell Power"]},
  "Enchant 2H Weapon - Superior Impact":{"description":"Weapon Damage +9","weaker":["Weapon Damage +7","Weapon Damage +5","Enchant 2H Weapon - Greater Impact","Enchant 2H Weapon - Impact"]},
  "Enchant Boots - Greater Agility":{"description":"Agility +7","weaker":["Agility +5","Agility +3","Agility +1"]},
  "Enchant Boots - Speed":{"description":"Increases movement speed.","effects":["Minor Speed Increase","Speed Increase"],"weaker":["Enchant Boots - Minor Speed","Movement Speed +4%","Speed +4%"]},
  "Enchant Boots - Spirit":{"description":"Spirit +5","weaker":["Spirit +3","Spirit +1"]},
  "Enchant Bracer - Greater Spellpower":{"description":"+16 Spell Power","weaker":["Spell Power +10","Spell Power +12","Healing Spells +24, Damage Spells +8","Healing Spells +15, Damage Spells +5","Healing Spells +8, Damage Spells +3","Enchant Bracer - Lesser Healing Power","Enchant Bracer - Minor Healing Power","Enchant Bracer - Healing Power"]},
  "Enchant Bracer - Healing Power":{"description":"Healing spells +24, damage spells +8.","weaker":["Healing Spells +15","Healing Spells +15, Damage Spells +5","Healing Spells +8, Damage Spells +3","Enchant Bracer - Lesser Healing Power","Enchant Bracer - Minor Healing Power"]},
  "Enchant Bracer - Superior Agility":{"description":"Agility +9.","effects":["Enchant Bracer - Agility"],"weaker":["Agility +7","Agility +5","Agility +3","Enchant Bracer - Greater Agility"]},
  "Enchant Bracer - Superior Deflection":{"description":"Defense skill +9.","weaker":["Defense +7","Deflection","Enchant Bracer - Deflection"]},
  "Enchant Bracer - Superior Intellect":{"description":"Intellect +9.","weaker":["Intellect +7","Intellect +5","Enchant Bracer - Greater Intellect"]},
  "Enchant Bracer - Superior Spirit":{"description":"Spirit +9.","weaker":["Spirit +7","Spirit +5","Spirit +3"]},
  "Enchant Bracer - Superior Stamina":{"description":"Stamina +9","weaker":["Stamina +7","Stamina +5","Stamina +3"]},
  "Enchant Bracer - Superior Strength":{"description":"Strength +9","weaker":["Strength +7","Strength +5","Strength +3"]},
  "Enchant Chest - Greater Stats":{"description":"All Stats +4","weaker":["All Stats +3","All Stats +2","All Stats +1","Enchant Chest - Stats","Enchant Chest - Lesser Stats","Enchant Chest - Minor Stats"]},
  "Enchant Chest - Major Intellect":{"description":"Intellect +10","weaker":["Intellect +8","Intellect +6","Intellect +4"]},
  "Enchant Cloak - Agility":{"description":"+5 Agility","weaker":["Agility +3","+3 Agility"]},
  "Enchant Cloak - Greater Resistance":{"description":"+5 All Resistances","weaker":["+3 All Resistances","+2 All Resistances","All Resistances +3","All Resistances +2"]},
  "Enchant Cloak - Superior Defense":{"description":"Armor +70","weaker":["Armor +50","Armor +30","Armor +20","Armor +10"]},
  "Enchant Gloves - Arcane Power":{"description":"Arcane Damage +20"},
  "Enchant Gloves - Fire Power":{"description":"Fire damage +20."},
  "Enchant Gloves - Frost Power":{"description":"Frost damage +20."},
  "Enchant Gloves - Greater Agility":{"description":"Agility +10","weaker":["Agility +7","Agility +5","Enchant Gloves - Agility"]},
  "Enchant Gloves - Holy Power":{"description":"Holy damage +20."},
  "Enchant Gloves - Minor Haste":{"description":"Haste +1%.","effects":["Minor Haste"]},
  "Enchant Gloves - Natural Power":{"description":"Nature Damage +20"},
  "Enchant Gloves - Shadow Power":{"description":"Shadow damage +20."},
  "Enchant Gloves - Superior Strength":{"description":"Strength +15","weaker":["Strength +7","Strength +5"]},
  "Enchant Necklace - Agility":{"description":"Agility +5"},
  "Enchant Necklace - Deflection":{"description":"Defense +5"},
  "Enchant Necklace - Healing Power":{"description":"Healing Spells +11, Damage Spells +4"},
  "Enchant Necklace - Spell Power":{"description":"+6 Spell Power"},
  "Enchant Necklace - Strength":{"description":"Strength +5"},
  "Enchant Off-Hand - Excellent Spirit":{"description":"+12 Spirit"},
  "Enchant Off-Hand - Wisdom":{"description":"Intellect +6 and Spirit +5.","effects":["Intellect +6, Spirit +5","Wisdom"]},
  "Enchant Shield - Critical Strike":{"description":"+1% Critical Strike Chance"},
  "Enchant Shield - Excellent Stamina":{"description":"+12 Stamina","weaker":["Stamina +7","Stamina +5","Stamina +3"]},
  "Enchant Weapon - Agility":{"description":"Agility +15"},
  "Enchant Weapon - Crusader":{"description":"Melee hits can heal you for 75–125 and grant 100 Strength for 15 seconds."},
  "Enchant Weapon - Fiery Weapon":{"description":"Melee attacks can deal 40 bonus Fire damage.","effects":["Fiery Weapon"]},
  "Enchant Weapon - Healing Power":{"description":"Healing spells +55, damage spells +18."},
  "Enchant Weapon - Insight":{"description":"Spell casts can double your Spirit for 10 seconds."},
  "Enchant Weapon - Recovery":{"description":"When an attack is dodged or parried, restores 5% of maximum health. Can trigger once every 10 seconds."},
  "Enchant Weapon - Revelation":{"description":"After a direct spell fails to crit, it can grant 100% additional critical strike chance to the next eligible spell."},
  "Enchant Weapon - Spell Power":{"description":"Spell Power +30"},
  "Lesser Arcane Amalgamation (+8 Agility)":{"description":"Adds 8 Agility to a helm or leg item.","weaker":["Agility +5"],"effects":["Agility +8"]},
  "Lesser Arcane Amalgamation (+8 Intellect)":{"description":"Intellect +8 on a helm or leg item.","effects":["Intellect +8"]},
  "Lesser Arcane Amalgamation (+8 Spirit)":{"description":"Adds 8 Spirit to a helm or leg item.","weaker":["Spirit +5"],"effects":["Spirit +8"]},
  "Lesser Arcane Amalgamation (+8 Stamina)":{"description":"Stamina +8 on a helm or leg item.","effects":["Stamina +8"]},
  "Lesser Arcane Amalgamation (+8 Strength)":{"description":"Strength +8 on a helm or leg item.","effects":["Strength +8"]},
  "Lesser Arcanum of Constitution":{"description":"Health +150.","effects":["+150 Health","HP +150"],"weaker":["Health +100","HP +100"]},
  "Mystic Rugged Armor Kit":{"description":"+6 Spell Power and +40 Armor. Requires an item of level 35 or higher.","minItemLevel":35},
  "SAF-T Ultra Precision Scope":{"description":"+2% ranged critical strike chance"},
  "Thorium Shield Spike":{"description":"Deals 20–30 damage to attackers when you block.","effects":["Thorium Spike (20-30)"],"weaker":["Mithril Shield Spike","Iron Shield Spike","Mithril Spike (16-20)","Iron Spike (8-12)"]},
  "Wild Leather Armor Kit":{"description":"+4 Defense and +10 Stamina. Requires an item of level 45 or higher.","minItemLevel":45}
 };

 const standardSlots=new Set(['HEAD','NECK','SHOULDER','BACK','CHEST','WRIST','HANDS','LEGS','FEET']);
 function equipmentSlot(item){
  const {slot,inventoryType}=item,subtype=item.tooltip?.subtype??'';
  if(slot==='MAIN_HAND'){
   const twoHanded=inventoryType==='TWOHWEAPON'||/\b(?:staff|staves|polearm|two.hand(?:ed)?|2h)\b/i.test(subtype);
   return twoHanded?'TWO_HAND':'MAIN_HAND';
  }
  if(slot==='OFF_HAND'){
   if(inventoryType==='SHIELD'||/\bshield\b/i.test(subtype))return 'SHIELD';
   if(item.tooltip?.weapon||['WEAPON','WEAPONOFFHAND','WEAPONMAINHAND'].includes(inventoryType)||
      /\b(?:dagger|sword|axe|mace|fist weapon)s?\b/i.test(subtype))return 'OFF_HAND_WEAPON';
   if(inventoryType==='HOLDABLE'||/\b(?:miscellaneous|held in off.hand)\b/i.test(subtype))return 'HELD_IN_OFF_HAND';
   return '';
  }
  if(slot==='RANGED')return /\b(?:bows?|crossbows?|guns?)\b/i.test(subtype)?slot:'';
  return standardSlots.has(slot)?slot:'';
 }
 const normalize=value=>String(value??'').replace(/^Enchanted:\s*/i,'').trim().toLowerCase()
  .replace(/^\+(\d+%?) (.+)$/,'$2 +$1').replace(/[–—]/g,'-').replace(/\s+/g,' ');
 function review(item,className,specName){
  const slot=equipmentSlot(item);
  if(!slot)return {missing:false,upgrade:false,choices:[]};
  const profile=specs[className]?.[String(specName??'').replace(/\s/g,'')];
  const names=profile?.slots[slot]??(slot==='TWO_HAND'?profile?.slots.MAIN_HAND:undefined);
  const candidates=Array.isArray(names)?names:names?[names]:[];
  const choices=candidates.filter(name=>{
   const minimum=enchants[name]?.minItemLevel;
   return !minimum||!(item.itemLevel>0)||item.itemLevel>=minimum;
  }).map(name=>({name,...enchants[name]}));
  const recorded=item.enchantments??[];
  const missing=!(item.hasPermanentEnchant??!!recorded.length);
  const matches=values=>values.some(value=>recorded.some(entry=>normalize(entry)===normalize(value)));
  const primary=choices[0];
  const acceptable=choices.some(choice=>matches([choice.name,choice.description,...(choice.effects??[])]));
  const upgrade=!missing&&!acceptable&&!!primary?.weaker&&matches(primary.weaker);
  return {missing,upgrade,choices};
 }
 return {sourceRoots,specs,enchants,review};
})();

// Level Definitions for Feather Fury
// All Y coordinates are built bottom-up from GROUND_Y so structures rest cleanly without overlap.

(function (global) {
  'use strict';

  const GROUND_Y = 560;

  function block(x, y, width, height, material, angle = 0, isStatic = false) {
    return { kind: 'block', shape: 'box', x, y, width, height, material, angle, isStatic };
  }

  function boulder(x, y, radius = 26) {
    return { kind: 'block', shape: 'circle', x, y, radius, material: 'boulder' };
  }

  function goldenEgg(x, y, score = 3000) {
    return { kind: 'goldenEgg', x, y, radius: 15, score };
  }

  function pig(x, y, variant = 'minion') {
    const radius = variant === 'king' ? 29 : variant === 'helmet' ? 23 : 20;
    return { kind: 'pig', x, y, radius, variant };
  }

  const LEVELS = [
    {
      id: 1,
      name: 'First Flight',
      birds: ['red', 'red', 'yellow'],
      starThresholds: [14000, 21000, 27000],
      build() {
        const g = GROUND_Y;
        const items = [];
        // Base wooden hut
        items.push(block(930, g - 45, 20, 90, 'wood'));
        items.push(block(1040, g - 45, 20, 90, 'wood'));
        items.push(block(985, g - 99, 146, 18, 'wood'));
        items.push(pig(985, g - 20, 'minion'));

        // Front glass shield
        items.push(block(885, g - 35, 18, 70, 'glass'));

        // Upper roof nook
        items.push(block(942, g - 130, 18, 44, 'glass'));
        items.push(block(1028, g - 130, 18, 44, 'glass'));
        items.push(block(985, g - 161, 118, 18, 'wood'));
        items.push(pig(985, g - 128, 'minion'));
        return items;
      }
    },
    {
      id: 2,
      name: 'Glass Tower',
      birds: ['blue', 'blue', 'red'],
      starThresholds: [18000, 26000, 33000],
      build() {
        const g = GROUND_Y;
        const items = [];
        // Lower wood base
        items.push(block(920, g - 42, 22, 84, 'wood'));
        items.push(block(1060, g - 42, 22, 84, 'wood'));
        items.push(block(990, g - 93, 176, 18, 'wood'));
        items.push(pig(990, g - 20, 'minion'));

        // Middle glass story
        items.push(block(935, g - 138, 18, 72, 'glass'));
        items.push(block(1045, g - 138, 18, 72, 'glass'));
        items.push(block(990, g - 183, 146, 18, 'glass'));
        items.push(pig(990, g - 122, 'minion'));

        // Top spire
        items.push(block(952, g - 222, 16, 60, 'glass'));
        items.push(block(1028, g - 222, 16, 60, 'glass'));
        items.push(block(990, g - 261, 110, 18, 'wood'));
        items.push(pig(990, g - 212, 'minion'));

        // Side ice pillar
        items.push(block(1130, g - 42, 22, 84, 'glass'));
        items.push(block(1130, g - 102, 42, 36, 'glass'));
        return items;
      }
    },
    {
      id: 3,
      name: 'Chain Reaction',
      birds: ['black', 'red', 'yellow'],
      starThresholds: [20000, 29000, 36000],
      build() {
        const g = GROUND_Y;
        const items = [];
        // Left stone barrier
        items.push(block(860, g - 50, 26, 100, 'stone'));
        items.push(block(860, g - 118, 26, 36, 'stone'));

        // Main TNT bunker
        items.push(block(940, g - 45, 22, 90, 'stone'));
        items.push(block(1090, g - 45, 22, 90, 'stone'));
        items.push(block(1015, g - 99, 184, 18, 'wood'));

        // TNT + Pigs inside
        items.push(block(1015, g - 20, 40, 40, 'tnt'));
        items.push(pig(972, g - 20, 'minion'));
        items.push(pig(1058, g - 20, 'minion'));

        // Upper Helmet guard tower
        items.push(block(960, g - 144, 20, 72, 'wood'));
        items.push(block(1070, g - 144, 20, 72, 'wood'));
        items.push(block(1015, g - 189, 144, 18, 'stone'));
        items.push(pig(1015, g - 131, 'helmet'));
        return items;
      }
    },
    {
      id: 4,
      name: 'Twin Forts',
      birds: ['yellow', 'blue', 'black', 'red'],
      starThresholds: [25000, 35000, 44000],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Fort A (Wood & Glass)
        items.push(block(810, g - 44, 20, 88, 'wood'));
        items.push(block(920, g - 44, 20, 88, 'wood'));
        items.push(block(865, g - 97, 144, 18, 'wood'));
        items.push(pig(865, g - 20, 'minion'));

        items.push(block(828, g - 138, 18, 64, 'glass'));
        items.push(block(902, g - 138, 18, 64, 'glass'));
        items.push(block(865, g - 179, 112, 18, 'glass'));
        items.push(pig(865, g - 126, 'minion'));

        // Center TNT pedestal
        items.push(block(1000, g - 25, 44, 50, 'wood'));
        items.push(block(1000, g - 70, 40, 40, 'tnt'));

        // Fort B (Stone & Wood)
        items.push(block(1080, g - 48, 24, 96, 'stone'));
        items.push(block(1210, g - 48, 24, 96, 'stone'));
        items.push(block(1145, g - 105, 166, 18, 'stone'));
        items.push(pig(1145, g - 23, 'helmet'));

        items.push(block(1100, g - 150, 20, 72, 'wood'));
        items.push(block(1190, g - 150, 20, 72, 'wood'));
        items.push(block(1145, g - 195, 130, 18, 'wood'));
        items.push(pig(1145, g - 134, 'minion'));
        return items;
      }
    },
    {
      id: 5,
      name: "King's Citadel",
      birds: ['black', 'yellow', 'blue', 'red', 'black'],
      starThresholds: [34000, 46000, 58000],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Front Shield Wall
        items.push(block(830, g - 48, 24, 96, 'stone'));
        items.push(block(830, g - 120, 20, 48, 'glass'));

        // Left Wing
        items.push(block(900, g - 46, 22, 92, 'stone'));
        items.push(block(990, g - 46, 22, 92, 'stone'));
        items.push(block(945, g - 101, 128, 18, 'wood'));
        items.push(pig(945, g - 23, 'helmet'));

        // Right Wing
        items.push(block(1120, g - 46, 22, 92, 'stone'));
        items.push(block(1210, g - 46, 22, 92, 'stone'));
        items.push(block(1165, g - 101, 128, 18, 'wood'));
        items.push(pig(1165, g - 23, 'helmet'));

        // Central Basement TNT + Throne Bridge
        items.push(block(1055, g - 20, 40, 40, 'tnt'));
        items.push(block(1055, g - 101, 90, 18, 'wood'));

        // Second Floor Throne Room for King Pig
        items.push(block(945, g - 152, 20, 84, 'wood'));
        items.push(block(1165, g - 152, 20, 84, 'wood'));
        items.push(block(1055, g - 203, 256, 18, 'stone'));
        items.push(pig(1055, g - 139, 'king'));

        // Top Crown Spire
        items.push(block(1005, g - 246, 18, 68, 'glass'));
        items.push(block(1105, g - 246, 18, 68, 'glass'));
        items.push(block(1055, g - 289, 136, 18, 'wood'));
        items.push(pig(1055, g - 232, 'minion'));
        return items;
      }
    },
    {
      id: 6,
      name: 'Pinball Ricochet',
      birds: ['red', 'yellow', 'blue', 'red'],
      starThresholds: [22000, 32000, 42000],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Tall indestructible-ish stone shield wall (use bumper bank shots!)
        items.push(block(845, g - 60, 28, 120, 'stone'));
        items.push(block(845, g - 165, 28, 90, 'stone'));

        // Overhead angled rubber bumper + ground spring bumper
        items.push(block(920, g - 310, 145, 22, 'rubber', 0.42, true));
        items.push(block(710, g - 16, 110, 22, 'rubber', -0.28, true));

        // Golden Egg tucked behind the wall
        items.push(goldenEgg(895, g - 15));

        // Fragile inner glass & wood pig vault
        items.push(block(950, g - 44, 18, 88, 'glass'));
        items.push(block(1070, g - 44, 18, 88, 'glass'));
        items.push(block(1010, g - 97, 150, 18, 'wood'));
        items.push(pig(1010, g - 20, 'minion'));

        items.push(block(965, g - 138, 18, 64, 'wood'));
        items.push(block(1055, g - 138, 18, 64, 'wood'));
        items.push(block(1010, g - 179, 122, 18, 'glass'));
        items.push(pig(1010, g - 126, 'helmet'));

        // Rear TNT + Minion
        items.push(block(1145, g - 20, 40, 40, 'tnt'));
        items.push(pig(1195, g - 20, 'minion'));
        return items;
      }
    },
    {
      id: 7,
      name: 'Egg Drop',
      birds: ['white', 'white', 'yellow', 'red'],
      starThresholds: [24000, 34000, 44000],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Heavy stone side walls with fragile glass skylight roof
        items.push(block(905, g - 58, 26, 116, 'stone'));
        items.push(block(905, g - 150, 26, 68, 'stone'));

        items.push(block(1125, g - 58, 26, 116, 'stone'));
        items.push(block(1125, g - 150, 26, 68, 'stone'));

        // Glass skylight spanning the top
        items.push(block(1015, g - 193, 246, 16, 'glass'));

        // Inner double-decker pig & TNT chamber
        items.push(block(1015, g - 20, 40, 40, 'tnt'));
        items.push(pig(960, g - 20, 'minion'));
        items.push(pig(1070, g - 20, 'minion'));

        items.push(block(965, g - 76, 18, 64, 'wood'));
        items.push(block(1065, g - 76, 18, 64, 'wood'));
        items.push(block(1015, g - 117, 134, 16, 'wood'));
        items.push(pig(1015, g - 148, 'helmet'));

        // Golden Egg perched above the right stone pillar on the skylight
        items.push(goldenEgg(1125, g - 216));
        return items;
      }
    },
    {
      id: 8,
      name: 'Boulder Avalanche',
      birds: ['blue', 'yellow', 'red', 'white'],
      starThresholds: [26000, 37000, 48000],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Elevated wooden & glass gantry holding heavy boulders above the pigs
        items.push(block(890, g - 90, 22, 180, 'stone'));
        items.push(block(1020, g - 90, 20, 180, 'glass'));
        items.push(block(1150, g - 90, 22, 180, 'stone'));

        // Fragile glass floor traps under the boulders
        items.push(block(955, g - 189, 146, 16, 'glass'));
        items.push(block(1085, g - 189, 146, 16, 'glass'));

        // Two heavy boulders resting on the glass traps!
        items.push(boulder(955, g - 224, 27));
        items.push(boulder(1085, g - 224, 27));

        // Pigs sheltered underneath the gantry + TNT crate
        items.push(pig(955, g - 20, 'minion'));
        items.push(pig(1085, g - 23, 'helmet'));
        items.push(block(1020, g - 20, 38, 38, 'tnt'));

        // Right-side wooden hut + Golden Egg
        items.push(block(1210, g - 40, 18, 80, 'wood'));
        items.push(block(1290, g - 40, 18, 80, 'wood'));
        items.push(block(1250, g - 89, 108, 16, 'wood'));
        items.push(pig(1250, g - 20, 'minion'));
        items.push(goldenEgg(1250, g - 112));
        return items;
      }
    },
    {
      id: 9,
      name: 'Wind Tunnel',
      birds: ['white', 'blue', 'yellow', 'black'],
      starThresholds: [26000, 37000, 48000],
      windZones: [
        { x: 510, y: 80, width: 150, height: 480, fx: 95, fy: -480 },
        { x: 880, y: 120, width: 140, height: 440, fx: 115, fy: -340 }
      ],
      build() {
        const g = GROUND_Y;
        const items = [];

        // High stone cliff wall blocking direct low shots
        items.push(block(765, g - 65, 28, 130, 'stone'));
        items.push(block(765, g - 170, 28, 80, 'stone'));

        // Floating rubber pad in the sky to ride the wind
        items.push(block(950, g - 255, 110, 20, 'rubber', 0.12, true));
        items.push(goldenEgg(950, g - 282));

        // Multi-story glass & wood compound beyond the cliff
        items.push(block(1030, g - 45, 20, 90, 'wood'));
        items.push(block(1170, g - 45, 20, 90, 'wood'));
        items.push(block(1100, g - 99, 174, 18, 'wood'));
        items.push(pig(1070, g - 20, 'minion'));
        items.push(pig(1130, g - 20, 'minion'));

        items.push(block(1048, g - 144, 18, 72, 'glass'));
        items.push(block(1152, g - 144, 18, 72, 'glass'));
        items.push(block(1100, g - 189, 140, 18, 'glass'));
        items.push(pig(1100, g - 131, 'helmet'));

        items.push(block(1230, g - 20, 40, 40, 'tnt'));
        return items;
      }
    },
    {
      id: 10,
      name: "Emperor's Gauntlet",
      birds: ['white', 'blue', 'black', 'yellow', 'black'],
      starThresholds: [38000, 52000, 66000],
      windZones: [
        { x: 560, y: 110, width: 140, height: 450, fx: 80, fy: -420 }
      ],
      build() {
        const g = GROUND_Y;
        const items = [];

        // Overhead angled bumper for trick bank shots
        items.push(block(825, g - 320, 135, 20, 'rubber', 0.4, true));

        // Front stone shield + glass cap
        items.push(block(830, g - 55, 24, 110, 'stone'));
        items.push(block(830, g - 135, 20, 50, 'glass'));

        // Left wing + Helmet guard
        items.push(block(905, g - 48, 22, 96, 'stone'));
        items.push(block(995, g - 48, 22, 96, 'stone'));
        items.push(block(950, g - 105, 130, 18, 'wood'));
        items.push(pig(950, g - 23, 'helmet'));

        // Right wing + Helmet guard
        items.push(block(1135, g - 48, 22, 96, 'stone'));
        items.push(block(1225, g - 48, 22, 96, 'stone'));
        items.push(block(1180, g - 105, 130, 18, 'wood'));
        items.push(pig(1180, g - 23, 'helmet'));

        // Basement TNT + Central Throne Room for King Pig
        items.push(block(1065, g - 20, 40, 40, 'tnt'));
        items.push(block(1065, g - 105, 96, 18, 'wood'));

        items.push(block(950, g - 156, 20, 84, 'wood'));
        items.push(block(1180, g - 156, 20, 84, 'wood'));
        items.push(block(1065, g - 207, 260, 18, 'glass'));
        items.push(pig(1065, g - 143, 'king'));

        // Heavy Boulder trap suspended right over King Pig on the glass roof!
        items.push(boulder(1065, g - 243, 27));

        // Top Golden Egg prize
        items.push(goldenEgg(1180, g - 231));
        return items;
      }
    }
  ];

  global.LEVELS = LEVELS;
  global.GROUND_Y = GROUND_Y;
})(window);

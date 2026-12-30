(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  GeodeApp.LEVELS = [
    {
      id: 1,
      tag: 'CAVERN 01',
      name: 'Quartz Threshold',
      subtitle: 'Learn boundary enclosure and twin-chute balancing.',
      cols: 14,
      rows: 10,
      targetPercent: 55,
      balanceTolerance: 30, // +/- 30% from 50/50 split (i.e. A share between 20% and 80%)
      timeLimit: 120,
      bedrock: [
        [6, 4], [7, 4], [6, 5], [7, 5]
      ],
      veins: [
        [2, 2, 1], [11, 2, 1], [2, 7, 1], [11, 7, 1], [7, 2, 2]
      ],
      pulses: [
        { c: 7, r: 5, radius: 3.8, period: 3.6, phase: 0.8, waveSpeed: 4.2 }
      ],
      sentinels: []
    },
    {
      id: 2,
      tag: 'CAVERN 02',
      name: 'Amethyst Bifurcation',
      subtitle: 'Evade your first Shard Sentinel while routing crystal veins.',
      cols: 16,
      rows: 11,
      targetPercent: 60,
      balanceTolerance: 25,
      timeLimit: 125,
      bedrock: [
        [4, 3], [4, 4], [4, 6], [4, 7],
        [11, 3], [11, 4], [11, 6], [11, 7]
      ],
      veins: [
        [2, 2, 1], [13, 2, 1], [2, 8, 1], [13, 8, 1],
        [7, 5, 2], [8, 5, 2]
      ],
      pulses: [
        { c: 4, r: 3, radius: 3.5, period: 3.4, phase: 0.4, waveSpeed: 4.5 },
        { c: 11, r: 7, radius: 3.5, period: 3.4, phase: 2.1, waveSpeed: 4.5 }
      ],
      sentinels: [
        { waypoints: [[6, 2], [9, 2], [9, 8], [6, 8]], speed: 2.1, aura: 0.72 }
      ]
    },
    {
      id: 3,
      tag: 'CAVERN 03',
      name: 'Harmonic Faultline',
      subtitle: 'Tighter balance tolerance across a fractured crystal ridge.',
      cols: 18,
      rows: 12,
      targetPercent: 64,
      balanceTolerance: 22,
      timeLimit: 135,
      bedrock: [
        [5, 2], [5, 3], [5, 4],
        [12, 7], [12, 8], [12, 9],
        [8, 5], [9, 6]
      ],
      veins: [
        [2, 5, 1], [15, 6, 1], [8, 2, 2], [9, 9, 2],
        [3, 9, 1], [14, 2, 1]
      ],
      pulses: [
        { c: 5, r: 4, radius: 3.8, period: 3.2, phase: 0.2, waveSpeed: 4.8 },
        { c: 12, r: 7, radius: 3.8, period: 3.2, phase: 1.8, waveSpeed: 4.8 }
      ],
      sentinels: [
        { waypoints: [[2, 1], [15, 1]], speed: 2.5, aura: 0.74 },
        { waypoints: [[15, 10], [2, 10]], speed: 2.5, aura: 0.74 }
      ]
    },
    {
      id: 4,
      tag: 'CAVERN 04',
      name: 'Obsidian Labyrinth',
      subtitle: 'Navigate basalt chambers and overlapping resonance waves.',
      cols: 19,
      rows: 13,
      targetPercent: 68,
      balanceTolerance: 18,
      timeLimit: 145,
      bedrock: [
        [4, 3], [5, 3], [6, 3], [4, 4],
        [12, 3], [13, 3], [14, 3], [14, 4],
        [4, 8], [4, 9], [5, 9], [6, 9],
        [14, 8], [14, 9], [13, 9], [12, 9],
        [9, 6]
      ],
      veins: [
        [2, 6, 2], [16, 6, 2], [9, 2, 1], [9, 10, 1],
        [6, 5, 1], [12, 7, 1]
      ],
      pulses: [
        { c: 9, r: 6, radius: 4.4, period: 3.1, phase: 0.0, waveSpeed: 5.0 },
        { c: 4, r: 4, radius: 3.4, period: 3.5, phase: 1.4, waveSpeed: 4.6 },
        { c: 14, r: 8, radius: 3.4, period: 3.5, phase: 2.6, waveSpeed: 4.6 }
      ],
      sentinels: [
        { waypoints: [[7, 2], [11, 2], [11, 10], [7, 10]], speed: 2.6, aura: 0.75 },
        { waypoints: [[2, 2], [2, 10]], speed: 2.3, aura: 0.72 }
      ]
    },
    {
      id: 5,
      tag: 'CAVERN 05',
      name: 'Resonant Core G0830',
      subtitle: 'Master precision planimetry under maximum harmonic pressure.',
      cols: 20,
      rows: 14,
      targetPercent: 72,
      balanceTolerance: 15,
      timeLimit: 160,
      bedrock: [
        [5, 4], [5, 5], [14, 4], [14, 5],
        [5, 8], [5, 9], [14, 8], [14, 9],
        [9, 6], [10, 6], [9, 7], [10, 7]
      ],
      veins: [
        [2, 2, 2], [17, 2, 2], [2, 11, 2], [17, 11, 2],
        [9, 3, 1], [10, 10, 1], [3, 6, 1], [16, 7, 1]
      ],
      pulses: [
        { c: 5, r: 4, radius: 3.9, period: 2.9, phase: 0.3, waveSpeed: 5.2 },
        { c: 14, r: 9, radius: 3.9, period: 2.9, phase: 1.7, waveSpeed: 5.2 },
        { c: 9, r: 6, radius: 4.5, period: 3.3, phase: 0.9, waveSpeed: 5.0 }
      ],
      sentinels: [
        { waypoints: [[3, 2], [16, 2], [16, 11], [3, 11]], speed: 2.8, aura: 0.76 },
        { waypoints: [[16, 11], [3, 11], [3, 2], [16, 2]], speed: 2.8, aura: 0.76 },
        { waypoints: [[7, 4], [12, 4], [12, 9], [7, 9]], speed: 2.4, aura: 0.74 }
      ]
    }
  ];
})(window);

import { CATALOG } from './catalog';
import {
  BuildSnapshot,
  CatalogItemId,
  ChallengeDef,
  ChallengeRequirement,
  LoftConfig,
  SavedBuild,
  SerializedItem,
} from './types';

export const DEFAULT_LOFT: LoftConfig = {
  roomSize: 'loft',
  floorFinish: 'nordic_oak',
  wallColor: 'gallery_white',
  lightingMood: 'morning',
};

function quatY(deg: number): [number, number, number, number] {
  const half = ((deg * Math.PI) / 180) * 0.5;
  return [0, Math.sin(half), 0, Math.cos(half)];
}

/**
 * Curated Showroom Presets — including the sunlit diorama shown on the Title Screen.
 */
export const SHOWROOM_PRESETS: Record<'stockholm' | 'architect' | 'empty', { name: string; subtitle: string; snapshot: BuildSnapshot }> = {
  stockholm: {
    name: 'Stockholm Living Loft',
    subtitle: 'Staged KALLAX wall, POÄNG nook, LACK table & flat-pack parcel',
    snapshot: {
      loft: {
        roomSize: 'loft',
        floorFinish: 'nordic_oak',
        wallColor: 'gallery_white',
        lightingMood: 'morning',
      },
      items: [
        // Rug center
        {
          id: 'p_rug',
          catalogId: 'stockholm',
          finishId: 'nordic_blue',
          position: [0.2, 0.0, 0.4],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        // Back wall KALLAX 2-wide x 2-high showcase
        {
          id: 'p_k1',
          catalogId: 'kallax',
          finishId: 'birch',
          position: [-1.1, 0.0, -2.65],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
        {
          id: 'p_k2',
          catalogId: 'kallax',
          finishId: 'birch',
          position: [-0.32, 0.0, -2.65],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
        {
          id: 'p_k3',
          catalogId: 'kallax',
          finishId: 'matte_white',
          position: [-1.1, 0.774, -2.65],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
        // DRÖNA inserts slotted inside KALLAX bays
        {
          id: 'p_dr1',
          catalogId: 'drona',
          finishId: 'terracotta',
          position: [-1.275, 0.045, -2.65],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        {
          id: 'p_dr2',
          catalogId: 'drona',
          finishId: 'mustard',
          position: [-0.145, 0.398, -2.65],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        // BILLY bookcase flanking the wall
        {
          id: 'p_billy',
          catalogId: 'billy',
          finishId: 'matte_white',
          position: [0.85, 0.0, -2.72],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 5,
        },
        // POÄNG armchair angled warmly toward the table
        {
          id: 'p_poang',
          catalogId: 'poang',
          finishId: 'sage',
          position: [-1.25, 0.02, 0.45],
          quaternion: quatY(58),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
        // LACK coffee table centered on the rug
        {
          id: 'p_lack',
          catalogId: 'lack_coffee',
          finishId: 'warm_oak',
          position: [0.22, 0.02, 0.42],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
        // FADO globe lamp sitting on the LACK coffee table
        {
          id: 'p_fado',
          catalogId: 'fado',
          finishId: 'matte_white',
          position: [0.58, 0.474, 0.36],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        // FEJKA potted monstera plant by the sunlit window
        {
          id: 'p_fejka',
          catalogId: 'fejka',
          finishId: 'terracotta',
          position: [-2.75, 0.0, -1.85],
          quaternion: quatY(25),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        // RÅSKOG rolling utility cart
        {
          id: 'p_raskog',
          catalogId: 'raskog',
          finishId: 'nordic_blue',
          position: [1.88, 0.0, -1.4],
          quaternion: quatY(-22),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        // Waiting BRICKEA flat-pack kit ready to unbox!
        {
          id: 'p_flatpack',
          catalogId: 'lack_side',
          finishId: 'birch',
          position: [1.95, 0.0, 1.35],
          quaternion: quatY(-18),
          assemblyState: 'flatpack_box',
          completedSteps: 0,
        },
      ],
      joints: [
        { id: 'j_p1', itemAId: 'p_k1', itemBId: 'p_k3' },
        { id: 'j_p2', itemAId: 'p_k1', itemBId: 'p_k2' },
      ],
    },
  },

  architect: {
    name: 'Architect Studio Desk',
    subtitle: 'ALEX + LINNMON battlestation with modular shelving & golden light',
    snapshot: {
      loft: {
        roomSize: 'loft',
        floorFinish: 'concrete',
        wallColor: 'warm_greige',
        lightingMood: 'golden',
      },
      items: [
        {
          id: 'a_alex1',
          catalogId: 'alex',
          finishId: 'black_brown',
          position: [-0.54, 0.0, -1.2],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        {
          id: 'a_alex2',
          catalogId: 'alex',
          finishId: 'black_brown',
          position: [0.54, 0.0, -1.2],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        {
          id: 'a_linnmon',
          catalogId: 'linnmon',
          finishId: 'warm_oak',
          position: [0.0, 0.704, -1.2],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        {
          id: 'a_fado',
          catalogId: 'fado',
          finishId: 'mustard',
          position: [-0.52, 0.75, -1.32],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        {
          id: 'a_fejka',
          catalogId: 'fejka',
          finishId: 'matte_white',
          position: [1.35, 0.0, -1.4],
          quaternion: quatY(0),
          assemblyState: 'assembled',
          completedSteps: 2,
        },
        {
          id: 'a_raskog',
          catalogId: 'raskog',
          finishId: 'sage',
          position: [-1.25, 0.0, -1.0],
          quaternion: quatY(12),
          assemblyState: 'assembled',
          completedSteps: 3,
        },
        {
          id: 'a_kallax',
          catalogId: 'kallax',
          finishId: 'birch',
          position: [1.9, 0.0, 0.6],
          quaternion: quatY(-90),
          assemblyState: 'assembled',
          completedSteps: 4,
        },
      ],
      joints: [
        { id: 'j_a1', itemAId: 'a_alex1', itemBId: 'a_linnmon' },
        { id: 'j_a2', itemAId: 'a_alex2', itemBId: 'a_linnmon' },
      ],
    },
  },

  empty: {
    name: 'Blank Gallery Canvas',
    subtitle: 'Empty sunlit showroom loft ready for your own architecture',
    snapshot: {
      loft: {
        roomSize: 'loft',
        floorFinish: 'nordic_oak',
        wallColor: 'gallery_white',
        lightingMood: 'morning',
      },
      items: [],
      joints: [],
    },
  },
};

/**
 * 5 Progressive Blueprint Challenges combining flat-pack assembly, spatial layout,
 * structural cam-lock fastening, and physics stress tests.
 */
export const BLUEPRINT_CHALLENGES: ChallengeDef[] = [
  {
    id: 'reading_nook',
    number: '01',
    title: 'Starter Reading Nook',
    brief:
      'Unbox and assemble the flat-pack LACK table, then arrange a POÄNG chair, BILLY bookcase, FADO lamp, and STOCKHOLM rug inside the cobalt blueprint zone.',
    loft: {
      roomSize: 'studio',
      floorFinish: 'nordic_oak',
      wallColor: 'gallery_white',
      lightingMood: 'golden',
    },
    recommendedItems: ['lack_side', 'poang', 'billy', 'fado', 'stockholm'],
    zones: [
      { x: 0, z: 0, width: 3.4, depth: 3.0, color: '#0058A3', label: 'READING NOOK ZONE' },
    ],
    stressTest: 'none',
    holdSeconds: 3,
    requireFlatPackCount: 1,
    requiredCatalogCounts: {
      lack_side: 1,
      poang: 1,
      billy: 1,
      fado: 1,
      stockholm: 1,
    },
    starterItems: [
      {
        catalogId: 'lack_side',
        finishId: 'birch',
        position: [0.55, 0, 0.35],
        quaternion: quatY(0),
        assemblyState: 'flatpack_box',
        completedSteps: 0,
      },
    ],
  },
  {
    id: 'creator_desk',
    number: '02',
    title: "Creator's Battlestation",
    brief:
      'Span a LINNMON tabletop across two ALEX drawer pedestals, lock them with Cam-Lock Fasteners, add a RÅSKOG cart and FADO lamp, then survive a 15kg Load Drop Test.',
    loft: {
      roomSize: 'studio',
      floorFinish: 'concrete',
      wallColor: 'warm_greige',
      lightingMood: 'morning',
    },
    recommendedItems: ['alex', 'linnmon', 'raskog', 'fado'],
    zones: [
      { x: 0, z: -0.2, width: 3.2, depth: 2.2, color: '#0058A3', label: 'DESK BUILD ZONE' },
    ],
    stressTest: 'weight_drop',
    holdSeconds: 4,
    requireJointsCount: 2,
    targetHeight: 0.72,
    requiredCatalogCounts: {
      alex: 2,
      linnmon: 1,
      raskog: 1,
      fado: 1,
    },
  },
  {
    id: 'kallax_divider',
    number: '03',
    title: 'KALLAX Loft Divider',
    brief:
      'Engineer a freestanding 2-tier KALLAX partition wall (at least 4 KALLAX units + 2 DRÖNA cubby inserts) reaching 1.5m tall and fastened with cam-locks to survive a Level-1 Seismic Wobble.',
    loft: {
      roomSize: 'loft',
      floorFinish: 'herringbone',
      wallColor: 'mist_blue',
      lightingMood: 'morning',
    },
    recommendedItems: ['kallax', 'drona'],
    zones: [
      { x: 0, z: 0, width: 3.4, depth: 1.5, color: '#0058A3', label: 'PARTITION CORRIDOR' },
    ],
    stressTest: 'seismic_1',
    holdSeconds: 4,
    targetHeight: 1.5,
    requireJointsCount: 2,
    requiredCatalogCounts: {
      kallax: 4,
      drona: 2,
    },
  },
  {
    id: 'lack_bridge',
    number: '04',
    title: 'The LACK Span Bridge',
    brief:
      'Bridge across the amber chasm zone using LACK tables, KALLAX piers, or a LINNMON deck bolted with cam-locks so a 15kg crate dropped at center span stays elevated.',
    loft: {
      roomSize: 'loft',
      floorFinish: 'terrazzo',
      wallColor: 'gallery_white',
      lightingMood: 'morning',
    },
    recommendedItems: ['kallax', 'lack_coffee', 'lack_side', 'linnmon'],
    zones: [
      { x: 0, z: 0, width: 2.2, depth: 1.4, color: '#E5A00D', label: 'SPAN CHASM (2.2M)', isChasm: true },
    ],
    stressTest: 'weight_drop',
    holdSeconds: 4,
    targetSpanWidth: 2.0,
    targetHeight: 0.44,
    requireJointsCount: 2,
    requiredCatalogCounts: {
      linnmon: 1,
    },
    starterItems: [
      {
        catalogId: 'kallax',
        finishId: 'birch',
        position: [-1.15, 0, 0],
        quaternion: quatY(90),
        assemblyState: 'assembled',
        completedSteps: 4,
      },
      {
        catalogId: 'kallax',
        finishId: 'birch',
        position: [1.15, 0, 0],
        quaternion: quatY(90),
        assemblyState: 'assembled',
        completedSteps: 4,
      },
    ],
  },
  {
    id: 'malmo_tower',
    number: '05',
    title: 'Skyline Tower of Malmö',
    brief:
      'Stack at least 6 iconic BRICKEA pieces vertically past 2.6m height, reinforce key seams with Cam-Locks, and hold steady through a 5-second Level-2 Seismic Tremor.',
    loft: {
      roomSize: 'loft',
      floorFinish: 'nordic_oak',
      wallColor: 'sage_plaster',
      lightingMood: 'evening',
    },
    recommendedItems: ['kallax', 'lack_side', 'lack_coffee', 'alex', 'fado'],
    zones: [
      { x: 0, z: 0, width: 2.4, depth: 2.4, color: '#0058A3', label: 'TOWER FOOTPRINT' },
    ],
    stressTest: 'seismic_2',
    holdSeconds: 5,
    targetHeight: 2.6,
    requireJointsCount: 3,
    requiredCatalogCounts: {
      kallax: 2,
    },
  },
];

export interface LiveChallengeMetrics {
  items: { catalogId: CatalogItemId; assembled: boolean; topY: number; x: number; z: number }[];
  jointCount: number;
  flatPackCompletedCount: number;
}

export function evaluateChallengeRequirements(
  challenge: ChallengeDef,
  metrics: LiveChallengeMetrics
): ChallengeRequirement[] {
  const reqs: ChallengeRequirement[] = [];
  const assembledItems = metrics.items.filter((i) => i.assembled);

  // Required catalog counts
  for (const [catId, minCount] of Object.entries(challenge.requiredCatalogCounts)) {
    const id = catId as CatalogItemId;
    const needed = minCount ?? 1;
    const actual = assembledItems.filter((i) => i.catalogId === id).length;
    reqs.push({
      id: `cat_${id}`,
      label: `Place ${needed}× ${CATALOG[id].name} (${Math.min(actual, needed)}/${needed})`,
      met: actual >= needed,
    });
  }

  // Total piece count for tower challenge
  if (challenge.id === 'malmo_tower') {
    const count = assembledItems.length;
    reqs.push({
      id: 'total_pieces',
      label: `Stack 6+ assembled pieces (${Math.min(count, 6)}/6)`,
      met: count >= 6,
    });
  }

  // Flat-pack assembly requirement
  if (challenge.requireFlatPackCount) {
    const done = metrics.flatPackCompletedCount;
    reqs.push({
      id: 'flatpack_req',
      label: `Unbox & assemble ${challenge.requireFlatPackCount} flat-pack kit (${Math.min(done, challenge.requireFlatPackCount)}/${challenge.requireFlatPackCount})`,
      met: done >= challenge.requireFlatPackCount,
    });
  }

  // Cam-lock fastener requirement
  if (challenge.requireJointsCount) {
    reqs.push({
      id: 'joints_req',
      label: `Fasten ${challenge.requireJointsCount}+ Cam-Lock joints (${Math.min(metrics.jointCount, challenge.requireJointsCount)}/${challenge.requireJointsCount})`,
      met: metrics.jointCount >= challenge.requireJointsCount,
    });
  }

  // Vertical height requirement
  if (challenge.targetHeight) {
    const maxTop = assembledItems.reduce((acc, i) => Math.max(acc, i.topY), 0);
    reqs.push({
      id: 'height_req',
      label: `Reach ${challenge.targetHeight.toFixed(1)}m height (now ${maxTop.toFixed(2)}m)`,
      met: maxTop >= challenge.targetHeight - 0.04,
    });
  }

  // Span width check
  if (challenge.targetSpanWidth && assembledItems.length >= 2) {
    const xs = assembledItems.map((i) => i.x);
    const span = Math.max(...xs) - Math.min(...xs);
    reqs.push({
      id: 'span_req',
      label: `Span ${challenge.targetSpanWidth.toFixed(1)}m across chasm (now ${span.toFixed(2)}m)`,
      met: span >= challenge.targetSpanWidth - 0.1,
    });
  } else if (challenge.targetSpanWidth) {
    reqs.push({
      id: 'span_req',
      label: `Span ${challenge.targetSpanWidth.toFixed(1)}m across chasm`,
      met: false,
    });
  }

  return reqs;
}

const STORAGE_BUILDS_KEY = 'brickea_saved_builds_v1';
const STORAGE_STARS_KEY = 'brickea_challenge_stars_v1';

export function loadSavedBuilds(): SavedBuild[] {
  try {
    const raw = localStorage.getItem(STORAGE_BUILDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBuildToStorage(name: string, snapshot: BuildSnapshot): SavedBuild[] {
  const existing = loadSavedBuilds();
  const next: SavedBuild = {
    id: `build_${Date.now()}`,
    name: name.trim() || `Loft Build #${existing.length + 1}`,
    savedAt: Date.now(),
    itemCount: snapshot.items.length,
    snapshot,
  };
  const updated = [next, ...existing].slice(0, 12);
  try {
    localStorage.setItem(STORAGE_BUILDS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return updated;
}

export function deleteSavedBuild(id: string): SavedBuild[] {
  const updated = loadSavedBuilds().filter((b) => b.id !== id);
  try {
    localStorage.setItem(STORAGE_BUILDS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function loadChallengeStars(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_STARS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function saveChallengeStar(challengeId: string, stars: number): Record<string, number> {
  const current = loadChallengeStars();
  const best = Math.max(current[challengeId] ?? 0, stars);
  const next = { ...current, [challengeId]: best };
  try {
    localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

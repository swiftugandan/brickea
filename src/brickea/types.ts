export type CatalogItemId =
  | 'kallax'
  | 'drona'
  | 'billy'
  | 'lack_coffee'
  | 'lack_side'
  | 'poang'
  | 'alex'
  | 'linnmon'
  | 'raskog'
  | 'fado'
  | 'fejka'
  | 'stockholm';

export type FinishId =
  | 'birch'
  | 'matte_white'
  | 'black_brown'
  | 'warm_oak'
  | 'sage'
  | 'nordic_blue'
  | 'terracotta'
  | 'mustard';

export type ToolMode = 'place' | 'select' | 'fasten' | 'delete';
export type GizmoMode = 'translate' | 'rotate';
export type SpawnMode = 'quick' | 'flatpack';
export type CameraMode = 'orbit' | 'top' | 'walk';
export type DockTab = 'catalog' | 'tools' | 'physics' | 'loft';
export type GameScreen = 'title' | 'playing';
export type GameMode = 'sandbox' | 'challenge';

export type RoomSizeId = 'studio' | 'loft' | 'showroom';
export type FloorFinishId = 'nordic_oak' | 'concrete' | 'herringbone' | 'terrazzo';
export type WallColorId = 'gallery_white' | 'warm_greige' | 'mist_blue' | 'sage_plaster';
export type LightingMoodId = 'morning' | 'golden' | 'evening';

export interface LoftConfig {
  roomSize: RoomSizeId;
  floorFinish: FloorFinishId;
  wallColor: WallColorId;
  lightingMood: LightingMoodId;
}

export interface FinishDef {
  id: FinishId;
  name: string;
  hex: string;
  roughness: number;
  metalness: number;
  grain: 'wood' | 'matte' | 'fabric' | 'metal';
}

export interface ColliderBoxDef {
  /** Half-extents [hx, hy, hz] in meters */
  halfExtents: [number, number, number];
  /** Offset [x, y, z] relative to bottom-center origin of item */
  offset: [number, number, number];
}

export interface CubbySocketDef {
  /** Local offset relative to bottom-center of parent item */
  offset: [number, number, number];
}

export type HardwareType = 'dowel' | 'cam_lock' | 'allen_bolt' | 'clip';

export interface AssemblyStepDef {
  partId: string;
  label: string;
  hardware: HardwareType;
  hardwareCount: number;
  explodedOffset: [number, number, number];
  flatPackOffset: [number, number, number];
  flatPackRot?: [number, number, number];
}

export interface CatalogItemDef {
  id: CatalogItemId;
  name: string;
  subtitle: string;
  category: 'Storage' | 'Tables' | 'Seating' | 'Accents';
  /** Full bounding dimensions in meters [width, height, depth] */
  size: [number, number, number];
  mass: number;
  defaultFinish: FinishId;
  allowedFinishes: FinishId[];
  colliders: ColliderBoxDef[];
  /** Can other furniture stack flush on top? */
  stackableTop: boolean;
  /** Optional interior cubby sockets (e.g. KALLAX bays for DRÖNA cubes) */
  cubbySockets?: CubbySocketDef[];
  /** Can slide into a KALLAX cubby socket */
  fitsInCubby?: boolean;
  /** Emits warm light in evening mode */
  isLamp?: boolean;
  /** Low-friction caster rolling item */
  hasCasters?: boolean;
  /** Flat floor rug (kinematic/non-blocking collision) */
  isRug?: boolean;
  assemblySteps: AssemblyStepDef[];
}

export type AssemblyState = 'flatpack_box' | 'assembling' | 'assembled';

export interface SerializedItem {
  id: string;
  catalogId: CatalogItemId;
  finishId: FinishId;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  assemblyState: AssemblyState;
  completedSteps: number;
}

export interface SerializedJoint {
  id: string;
  itemAId: string;
  itemBId: string;
}

export interface BuildSnapshot {
  loft: LoftConfig;
  items: SerializedItem[];
  joints: SerializedJoint[];
}

export interface SavedBuild {
  id: string;
  name: string;
  savedAt: number;
  itemCount: number;
  snapshot: BuildSnapshot;
}

export interface ChallengeZone {
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  label: string;
  isChasm?: boolean;
}

export interface ChallengeRequirement {
  id: string;
  label: string;
  met: boolean;
}

export type StressTestKind = 'none' | 'weight_drop' | 'seismic_1' | 'seismic_2';

export interface ChallengeDef {
  id: string;
  number: string;
  title: string;
  brief: string;
  loft: LoftConfig;
  recommendedItems: CatalogItemId[];
  zones: ChallengeZone[];
  stressTest: StressTestKind;
  holdSeconds: number;
  targetHeight?: number;
  targetSpanWidth?: number;
  requireFlatPackCount?: number;
  requireJointsCount?: number;
  requiredCatalogCounts: Partial<Record<CatalogItemId, number>>;
  starterItems?: Omit<SerializedItem, 'id'>[];
}

export interface ChallengeVerificationState {
  status: 'building' | 'testing' | 'passed' | 'failed';
  elapsed: number;
  duration: number;
  stabilityPercent: number;
  maxTiltDeg: number;
  starsEarned: number;
  failReason?: string;
}

export interface ActiveAssemblyInfo {
  entityId: string;
  catalogId: CatalogItemId;
  itemName: string;
  state: 'flatpack_box' | 'assembling';
  completedSteps: number;
  totalSteps: number;
  currentStep: AssemblyStepDef | null;
}

export interface SelectedEntityInfo {
  id: string;
  catalogId: CatalogItemId;
  name: string;
  finishId: FinishId;
  assemblyState: AssemblyState;
  mass: number;
  size: [number, number, number];
  elevationCm: number;
  rotationYDeg: number;
  stackableTop: boolean;
  explodeFactor: number;
  jointCount: number;
}

export interface HoverMetricInfo {
  visible: boolean;
  name: string;
  dimensionsCm: string;
  elevationCm: number;
  massKg: number;
  snappedTo: string | null;
  valid: boolean;
}

export interface EngineHudSnapshot {
  itemCount: number;
  jointCount: number;
  physicsPaused: boolean;
  stabilityPercent: number;
  hasPreTestSnapshot: boolean;
  canUndo: boolean;
  gizmoMode: GizmoMode;
  activeAssembly: ActiveAssemblyInfo | null;
  selectedItem: SelectedEntityInfo | null;
  fastenFirstId: string | null;
  hoverMetric: HoverMetricInfo;
  flatPackCompletedCount: number;
  stressTestActive: boolean;
  contextLost: boolean;
}

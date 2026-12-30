import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { BrickeaAudio } from './audio';
import { CATALOG, ROOM_DIMENSIONS } from './catalog';
import { DEFAULT_LOFT, evaluateChallengeRequirements, LiveChallengeMetrics } from './challenges';
import {
  buildAllenKey,
  buildCamLockBracket,
  buildContactShadow,
  buildFlatPackBox,
  buildFurnitureModel,
  disposeSharedGeometryCache,
} from './furnitureFactory';
import { ProceduralMaterialLibrary } from './materials';
import {
  ActiveAssemblyInfo,
  AssemblyState,
  BuildSnapshot,
  CameraMode,
  CatalogItemId,
  ChallengeDef,
  ChallengeRequirement,
  ChallengeVerificationState,
  EngineHudSnapshot,
  FinishId,
  GizmoMode,
  HoverMetricInfo,
  LoftConfig,
  SelectedEntityInfo,
  SerializedItem,
  SerializedJoint,
  SpawnMode,
  StressTestKind,
  ToolMode,
} from './types';

// Pre-allocated scratch math helpers (zero per-frame GC in tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _e1 = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);
const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _seismicForce = new CANNON.Vec3();
const MAX_WORLD_ITEMS = 60;
const SPAWN_COOLDOWN_MS = 140;

interface PartAnim {
  partGroup: THREE.Object3D;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  progress: number;
}

interface WorldEntity {
  id: string;
  catalogId: CatalogItemId;
  finishId: FinishId;
  assemblyState: AssemblyState;
  completedSteps: number;
  rootGroup: THREE.Group;
  modelGroup: THREE.Group;
  flatPackGroup: THREE.Group | null;
  blueprintGhostGroup: THREE.Group | null;
  contactShadow: THREE.Mesh;
  body: CANNON.Body | null;
  explodeTarget: number;
  explodeCurrent: number;
  partAnims: PartAnim[];
  spawnTiltRef: THREE.Quaternion;
}

interface JointRecord {
  id: string;
  itemAId: string;
  itemBId: string;
  constraint: CANNON.LockConstraint;
  bracketMesh: THREE.Group;
}

interface DynamicCrate {
  mesh: THREE.Mesh;
  body: CANNON.Body;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: EngineHudSnapshot) => void;
  onChallengeUpdate: (reqs: ChallengeRequirement[], verification: ChallengeVerificationState) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  onWidgetAnchor?: (x: number, y: number, visible: boolean) => void;
  onToolModeSync?: (mode: ToolMode) => void;
}

export class BrickeaEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private transformControls: TransformControls;
  private gizmoMode: GizmoMode = 'translate';
  private isGizmoDragging = false;
  private gizmoSuppressClick = false;
  private mats: ProceduralMaterialLibrary;
  public audio: BrickeaAudio;

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private windowRectLight: THREE.RectAreaLight | null = null;
  private lampLightPool: THREE.PointLight[] = [];

  // Loft & floor groups
  private loftGroup = new THREE.Group();
  private floorMesh!: THREE.Mesh;
  private gridHelper: THREE.LineSegments | null = null;
  private zoneGroup = new THREE.Group();
  private loftConfig: LoftConfig = { ...DEFAULT_LOFT };

  // Physics
  private world: CANNON.World;
  private floorBody!: CANNON.Body;
  private wallBodies: CANNON.Body[] = [];
  private woodPhysMat: CANNON.Material;
  private floorPhysMat: CANNON.Material;
  private casterPhysMat: CANNON.Material;
  private physicsPaused = false;

  // Entities & joints
  private entities = new Map<string, WorldEntity>();
  private joints = new Map<string, JointRecord>();
  private testCrates: DynamicCrate[] = [];
  private idCounter = 1;

  // Selection, ghost, snap visuals
  private toolMode: ToolMode = 'place';
  private spawnMode: SpawnMode = 'quick';
  private activeCatalogId: CatalogItemId = 'kallax';
  private activeFinishId: FinishId = 'birch';
  private placementRotationY = 0;
  private gridStep = 0.25; // 0 = free
  private snapEnabled = true;

  private ghostGroup: THREE.Group | null = null;
  private ghostValid = true;
  private ghostPos = new THREE.Vector3();
  private ghostSnapLabel: string | null = null;
  private snapTickMesh: THREE.Group;
  private selectionBox: THREE.BoxHelper | null = null;
  private selectedEntityId: string | null = null;
  private activeAssemblyId: string | null = null;
  private fastenFirstId: string | null = null;
  private draggingEntityId: string | null = null;
  private dragOffset = new THREE.Vector3();

  // Animated Allen Key tool & particle pool
  private allenKeyGroup: THREE.Group;
  private allenKeyTimer = 0;
  private allenKeyAnchor = new THREE.Vector3();
  private particles: Particle[] = [];

  // Camera & input
  private cameraMode: CameraMode = 'orbit';
  private titleDioramaMode = true;
  private camTargetPos: THREE.Vector3 | null = null;
  private camTargetLook: THREE.Vector3 | null = null;
  private walkYaw = 0;
  private walkPitch = 0;
  private walkDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private heldKeys = new Set<string>();
  private walkInput = { forward: false, backward: false, left: false, right: false };
  private lastSpawnAt = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private rightDownPos = { x: 0, y: 0 };

  // Stress test, shake, snapshots, undo
  private seismicTimer = 0;
  private seismicStrength = 0;
  private cameraShake = 0;
  private preTestSnapshot: BuildSnapshot | null = null;
  private undoStack: BuildSnapshot[] = [];
  private flatPackCompletedCount = 0;
  private stabilityPercent = 100;
  private contextLost = false;

  // Blueprint Challenge state
  private activeChallenge: ChallengeDef | null = null;
  private challengeVerification: ChallengeVerificationState = {
    status: 'building',
    elapsed: 0,
    duration: 3,
    stabilityPercent: 100,
    maxTiltDeg: 0,
    starsEarned: 0,
  };

  // Loop, smart sleep, adaptive DPR & lifecycle
  private frameId = 0;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private viewportW = 1;
  private viewportH = 1;
  private shadowDirty = true;
  private physicsWakeFrames = 6;
  private lastHudSignature = '';
  private lastChallengeSignature = '';
  private lastAnchorX = -9999;
  private lastAnchorY = -9999;
  private lastAnchorVisible = false;
  private maxDpr = 1.75;
  private currentDpr = 1;
  private frameTimeEma = 16.6;
  private dprEvalAccum = 0;
  private dprRestoreAccum = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new BrickeaAudio();

    // 1. Detect software WebGL via GPU renderer string
    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer configuration (silent adaptive DPR capped at 1.75 on GPUs)
    this.maxDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.currentDpr = this.maxDpr;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.viewportW = w;
    this.viewportH = h;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & RoomEnvironment IBL (on every device)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EFECE5');
    this.scene.fog = new THREE.Fog('#EFECE5', 14, 34);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Camera & Controls
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.08, 60);
    this.camera.position.set(5.4, 4.1, 5.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 16;
    this.controls.target.set(0, 0.72, -0.3);
    this.controls.addEventListener('start', () => {
      // Cancel scripted transitions when user grabs camera
      this.camTargetPos = null;
      this.camTargetLook = null;
    });

    // 4b. 3D Transform Gizmo (Move, Lift Y, Rotate) attached to selected assembled furniture
    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setSize(0.78);
    this.transformControls.setSpace('world');
    this.transformControls.setMode(this.gizmoMode);
    this.scene.add(this.transformControls.getHelper());
    this.setupTransformControls();

    // 5. Materials, Lighting & Loft
    this.mats = new ProceduralMaterialLibrary(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isSoftwareGl
    );
    this.setupLighting();
    this.scene.add(this.loftGroup);
    this.scene.add(this.zoneGroup);

    // 6. Physics World (anti-jitter tuned)
    this.world = new CANNON.World();
    this.world.gravity.set(0, -9.82, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    (this.world.solver as CANNON.GSSolver).iterations = 14;
    (this.world.solver as CANNON.GSSolver).tolerance = 0.001;

    this.woodPhysMat = new CANNON.Material('wood');
    this.floorPhysMat = new CANNON.Material('floor');
    this.casterPhysMat = new CANNON.Material('caster');

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.woodPhysMat, this.woodPhysMat, {
        friction: 0.56,
        restitution: 0.06,
      })
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.woodPhysMat, this.floorPhysMat, {
        friction: 0.65,
        restitution: 0.05,
      })
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.casterPhysMat, this.floorPhysMat, {
        friction: 0.14,
        restitution: 0.08,
      })
    );

    this.rebuildLoft(this.loftConfig);

    // 7. Snap alignment reticle & animated Allen Key & particle pool
    this.snapTickMesh = this.buildSnapReticle();
    this.snapTickMesh.visible = false;
    this.scene.add(this.snapTickMesh);

    this.allenKeyGroup = buildAllenKey(this.mats);
    this.allenKeyGroup.visible = false;
    this.scene.add(this.allenKeyGroup);

    this.initParticlePool();
    this.rebuildGhostMesh();

    // 8. Bind input, context-loss, and resize listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 9. Start loop
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private setupTransformControls(): void {
    this.syncGizmoSnap();

    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: boolean }).value);
      this.isGizmoDragging = dragging;
      const entity = this.selectedEntityId ? this.entities.get(this.selectedEntityId) : null;

      if (dragging) {
        this.gizmoSuppressClick = true;
        this.controls.enabled = false;

        if (entity && entity.body) {
          this.pushUndoSnapshot();
          let hadJoints = false;
          this.joints.forEach((j) => {
            if (j.itemAId === entity.id || j.itemBId === entity.id) hadJoints = true;
          });
          if (hadJoints) {
            this.removeJointsForEntity(entity.id);
            this.callbacks.onToast(
              `Detached Cam-Lock to reposition ${CATALOG[entity.catalogId].name}`,
              'info'
            );
          }

          entity.body.type = CANNON.Body.KINEMATIC;
          entity.body.mass = 0;
          entity.body.updateMassProperties();
          entity.body.velocity.setZero();
          entity.body.angularVelocity.setZero();
        }
      } else {
        if (entity && entity.body) {
          const def = CATALOG[entity.catalogId];
          entity.body.position.set(
            entity.rootGroup.position.x,
            entity.rootGroup.position.y,
            entity.rootGroup.position.z
          );
          entity.body.quaternion.set(
            entity.rootGroup.quaternion.x,
            entity.rootGroup.quaternion.y,
            entity.rootGroup.quaternion.z,
            entity.rootGroup.quaternion.w
          );
          entity.body.mass = def.isRug ? 0 : def.mass;
          entity.body.type = def.isRug ? CANNON.Body.STATIC : CANNON.Body.DYNAMIC;
          entity.body.updateMassProperties();
          entity.body.velocity.setZero();
          entity.body.angularVelocity.setZero();
          entity.body.wakeUp();

          // Wake nearby bodies so stacked items settle naturally
          this.entities.forEach((other) => {
            if (other.id !== entity.id && other.body && other.body.mass > 0) {
              if (other.rootGroup.position.distanceTo(entity.rootGroup.position) < 2.2) {
                other.body.wakeUp();
              }
            }
          });
          this.audio.playWoodKnock(0.28);
          this.wakePhysics(8);
          this.markShadowDirty();
          if (def.isLamp) this.syncPooledLampLights();
        }

        if (this.cameraMode !== 'walk' && !this.titleDioramaMode) {
          this.controls.enabled = true;
        }
        this.emitHud();
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (!this.isGizmoDragging || !this.selectedEntityId) return;
      const entity = this.entities.get(this.selectedEntityId);
      if (!entity || !entity.body) return;

      const def = CATALOG[entity.catalogId];
      const dims = ROOM_DIMENSIONS[this.loftConfig.roomSize];
      const halfW = Math.max(0.4, dims.width / 2 - def.size[0] * 0.35);
      const halfD = Math.max(0.4, dims.depth / 2 - def.size[2] * 0.35);

      entity.rootGroup.position.x = THREE.MathUtils.clamp(entity.rootGroup.position.x, -halfW, halfW);
      entity.rootGroup.position.z = THREE.MathUtils.clamp(entity.rootGroup.position.z, -halfD, halfD);
      entity.rootGroup.position.y = def.isRug
        ? 0
        : THREE.MathUtils.clamp(entity.rootGroup.position.y, 0, Math.max(0.5, dims.height - def.size[1] * 0.35));

      entity.body.position.set(
        entity.rootGroup.position.x,
        entity.rootGroup.position.y,
        entity.rootGroup.position.z
      );
      entity.body.quaternion.set(
        entity.rootGroup.quaternion.x,
        entity.rootGroup.quaternion.y,
        entity.rootGroup.quaternion.z,
        entity.rootGroup.quaternion.w
      );
      entity.body.velocity.setZero();
      entity.body.angularVelocity.setZero();

      const shadowMat = entity.contactShadow.material as THREE.MeshBasicMaterial;
      const heightFade = THREE.MathUtils.clamp(1 - entity.rootGroup.position.y * 1.4, 0, 1);
      shadowMat.opacity = (def.isRug ? 0.18 : 0.48) * heightFade;

      if (def.isLamp) this.syncPooledLampLights();
      this.markShadowDirty();
      if (this.selectionBox) this.selectionBox.update();
    });
  }

  private syncGizmoSnap(): void {
    if (!this.transformControls) return;
    if (this.snapEnabled && this.gridStep > 0) {
      this.transformControls.setTranslationSnap(this.gridStep);
      this.transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
    } else {
      this.transformControls.setTranslationSnap(null);
      this.transformControls.setRotationSnap(null);
    }
  }

  private syncGizmoAxes(entity: WorldEntity): void {
    const def = CATALOG[entity.catalogId];
    if (this.gizmoMode === 'rotate') {
      // Keep furniture rotation upright on Y axis so pieces stay level for stacking
      this.transformControls.showX = false;
      this.transformControls.showY = true;
      this.transformControls.showZ = false;
    } else {
      this.transformControls.showX = true;
      this.transformControls.showY = !def.isRug;
      this.transformControls.showZ = true;
    }
  }

  private syncGizmoAttachment(): void {
    if (!this.transformControls) return;
    if (this.titleDioramaMode || this.cameraMode === 'walk' || !this.selectedEntityId) {
      this.transformControls.detach();
      return;
    }
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || entity.assemblyState !== 'assembled') {
      this.transformControls.detach();
      return;
    }
    this.transformControls.setMode(this.gizmoMode);
    this.syncGizmoAxes(entity);
    this.transformControls.attach(entity.rootGroup);
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xe6f0ff, 0x9b8974, 0.72);
    this.hemiLight.position.set(0, 10, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
    this.keyLight.position.set(-7.5, 9.5, 6.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 28;
    const d = 8.5;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xcfe0f5, 0.45);
    this.rimLight.position.set(8, 5, -7);
    this.scene.add(this.rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.windowRectLight = new THREE.RectAreaLight(0xfff7e8, 2.2, 5.2, 2.6);
      this.windowRectLight.position.set(-4.3, 2.2, 0);
      this.windowRectLight.lookAt(0, 0.8, 0);
      this.scene.add(this.windowRectLight);
    }

    // Pre-warm a small pool of lamp PointLights so spawning/removing FADO lamps never recompiles shaders
    const lampPoolSize = this.isSoftwareGl ? 1 : 3;
    for (let i = 0; i < lampPoolSize; i++) {
      const pl = new THREE.PointLight(0xffbe6b, 0, 4.8, 1.8);
      pl.position.set(0, -10, 0);
      this.scene.add(pl);
      this.lampLightPool.push(pl);
    }
  }

  private markShadowDirty(): void {
    this.shadowDirty = true;
  }

  private wakePhysics(frames = 6): void {
    if (frames > this.physicsWakeFrames) {
      this.physicsWakeFrames = frames;
    }
  }

  private syncPooledLampLights(): void {
    if (this.lampLightPool.length === 0) return;
    const isEvening = this.loftConfig.lightingMood === 'evening';
    const activeIntensity = isEvening ? 2.4 : 0.35;
    let slot = 0;
    this.entities.forEach((entity) => {
      if (slot >= this.lampLightPool.length) return;
      if (CATALOG[entity.catalogId].isLamp && entity.assemblyState === 'assembled') {
        const pl = this.lampLightPool[slot++];
        pl.position.set(
          entity.rootGroup.position.x,
          entity.rootGroup.position.y + 0.24,
          entity.rootGroup.position.z
        );
        pl.intensity = activeIntensity;
      }
    });
    while (slot < this.lampLightPool.length) {
      this.lampLightPool[slot++].intensity = 0;
    }
  }

  private buildSnapReticle(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe5a00d,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.14, 24), mat);
    ring.rotation.x = -Math.PI / 2;
    const bar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.018), mat);
    bar1.rotation.x = -Math.PI / 2;
    const bar2 = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.36), mat);
    bar2.rotation.x = -Math.PI / 2;
    g.add(ring, bar1, bar2);
    return g;
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.028, 0.028, 0.028);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xdfc7a1 : 0xe5a00d,
        roughness: 0.85,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  private emitBurst(pos: THREE.Vector3, count = 10, colorHex = 0xdfc7a1): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.life = 0.42 + Math.random() * 0.28;
        p.maxLife = p.life;
        p.mesh.position.copy(pos);
        p.mesh.position.x += (Math.random() - 0.5) * 0.18;
        p.mesh.position.y += Math.random() * 0.14;
        p.mesh.position.z += (Math.random() - 0.5) * 0.18;
        p.vel.set(
          (Math.random() - 0.5) * 1.6,
          0.9 + Math.random() * 1.5,
          (Math.random() - 0.5) * 1.6
        );
        (p.mesh.material as THREE.MeshStandardMaterial).color.setHex(colorHex);
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = 0.9;
        p.mesh.visible = true;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // LOFT ARCHITECTURE & LIGHTING MOODS
  // ---------------------------------------------------------------------------
  public rebuildLoft(config: LoftConfig): void {
    this.loftConfig = { ...config };
    const dims = ROOM_DIMENSIONS[config.roomSize];
    const { width: W, depth: D, height: H } = dims;

    // Clear and dispose visual loft geometries & owned materials cleanly to avoid GPU leaks
    while (this.loftGroup.children.length > 0) {
      const child = this.loftGroup.children[0];
      this.loftGroup.remove(child);
      if ((child as THREE.Mesh).isMesh || (child as THREE.LineSegments).isLineSegments) {
        (child as THREE.Mesh).geometry?.dispose();
        if (child.userData.ownMaterial) {
          const mat = (child as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      }
    }
    this.gridHelper = null;

    // Clear existing physics floor & boundary walls
    if (this.floorBody) this.world.removeBody(this.floorBody);
    this.wallBodies.forEach((wb) => this.world.removeBody(wb));
    this.wallBodies = [];

    // Floor slab
    const floorMat = this.mats.getFloorMaterial(config.floorFinish);
    if (floorMat.map) {
      floorMat.map.repeat.set(W * 0.55, D * 0.55);
      floorMat.bumpMap?.repeat.set(W * 0.55, D * 0.55);
    }
    const floorGeo = new THREE.BoxGeometry(W + 0.3, 0.16, D + 0.3);
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.position.set(0, -0.08, 0);
    this.floorMesh.receiveShadow = true;
    this.floorMesh.userData.isFloor = true;
    this.loftGroup.add(this.floorMesh);

    // Subtle extended architectural ground plinth outside loft
    const outerPlinth = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      new THREE.MeshStandardMaterial({ color: 0xe3dfd6, roughness: 0.95 })
    );
    outerPlinth.userData.ownMaterial = true;
    outerPlinth.rotation.x = -Math.PI / 2;
    outerPlinth.position.y = -0.165;
    this.loftGroup.add(outerPlinth);

    // Back wall (-Z) & Left window wall (-X) in crisp Scandinavian gallery style
    const wallMat = this.mats.getWallMaterial(config.wallColor);
    const baseboardMat = this.mats.getFinishMaterial('matte_white', 'matte');
    const mullionMat = this.mats.darkSteelMat;
    const beamMat = this.mats.getFinishMaterial('birch', 'wood');

    const wallThick = 0.16;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + wallThick, H, wallThick), wallMat);
    backWall.position.set(0, H / 2, -D / 2 - wallThick / 2);
    backWall.receiveShadow = true;
    this.loftGroup.add(backWall);

    // Baseboard along back wall
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(W, 0.11, 0.025), baseboardMat);
    backBase.position.set(0, 0.055, -D / 2 + 0.012);
    this.loftGroup.add(backBase);

    // Left wall with tall sunlit industrial-Nordic window bays
    const leftX = -W / 2 - wallThick / 2;
    const sillH = 0.72;
    const headerH = 0.48;
    const winH = H - sillH - headerH;

    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, sillH, D), wallMat);
    lowerWall.position.set(leftX, sillH / 2, 0);
    lowerWall.receiveShadow = true;
    this.loftGroup.add(lowerWall);

    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, headerH, D), wallMat);
    upperWall.position.set(leftX, H - headerH / 2, 0);
    this.loftGroup.add(upperWall);

    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, D), baseboardMat);
    leftBase.position.set(-W / 2 + 0.012, 0.055, 0);
    this.loftGroup.add(leftBase);

    // Corner piers & black-steel loft window mullions
    const pierW = 0.55;
    for (const pz of [-D / 2 + pierW / 2, D / 2 - pierW / 2]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(wallThick, winH, pierW), wallMat);
      pier.position.set(leftX, sillH + winH / 2, pz);
      this.loftGroup.add(pier);
    }

    const winSpan = D - pierW * 2;
    const frameX = -W / 2 - 0.03;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, winSpan), mullionMat);
    topBar.position.set(frameX, H - headerH - 0.025, 0);
    const botBar = topBar.clone();
    botBar.position.y = sillH + 0.025;
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, winSpan), mullionMat);
    midBar.position.set(frameX, sillH + winH * 0.55, 0);
    this.loftGroup.add(topBar, botBar, midBar);

    const paneCount = config.roomSize === 'showroom' ? 5 : config.roomSize === 'loft' ? 4 : 3;
    for (let i = 0; i <= paneCount; i++) {
      const z = -winSpan / 2 + (i / paneCount) * winSpan;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, 0.045), mullionMat);
      post.position.set(frameX, sillH + winH / 2, z);
      this.loftGroup.add(post);
    }

    // Subtle frosted daylight glass sheet inside window frame
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdff0ff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.1,
      metalness: 0.1,
      depthWrite: false,
    });
    const glassPane = new THREE.Mesh(new THREE.BoxGeometry(0.015, winH, winSpan), glassMat);
    glassPane.userData.ownMaterial = true;
    glassPane.position.set(frameX - 0.02, sillH + winH / 2, 0);
    this.loftGroup.add(glassPane);

    // Overhead exposed birch rafters & gallery track rail
    const rafterCount = 4;
    for (let i = 0; i < rafterCount; i++) {
      const rz = -D / 2 + ((i + 0.5) / rafterCount) * D;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, 0.09), beamMat);
      beam.position.set(0, H - 0.06, rz);
      this.loftGroup.add(beam);
    }

    // Architectural drafting floor grid
    this.rebuildGridOverlay(W, D);

    // Physics floor + 4 invisible room boundary walls
    this.floorBody = new CANNON.Body({
      mass: 0,
      material: this.floorPhysMat,
    });
    this.floorBody.addShape(new CANNON.Box(new CANNON.Vec3(W / 2 + 1, 0.5, D / 2 + 1)));
    this.floorBody.position.set(0, -0.5, 0);
    this.world.addBody(this.floorBody);

    const wallSpecs: [number, number, number, number, number, number][] = [
      [0, H / 2, -D / 2 - 0.25, W / 2 + 0.5, H / 2, 0.25],
      [0, H / 2, D / 2 + 0.25, W / 2 + 0.5, H / 2, 0.25],
      [-W / 2 - 0.25, H / 2, 0, 0.25, H / 2, D / 2 + 0.5],
      [W / 2 + 0.25, H / 2, 0, 0.25, H / 2, D / 2 + 0.5],
    ];
    for (const [x, y, z, hx, hy, hz] of wallSpecs) {
      const wb = new CANNON.Body({ mass: 0, material: this.floorPhysMat });
      wb.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      wb.position.set(x, y, z);
      this.world.addBody(wb);
      this.wallBodies.push(wb);
    }

    // Safely nudge any existing furniture inside the new room bounds when shrinking room size
    let nudgedCount = 0;
    this.entities.forEach((entity) => {
      const def = CATALOG[entity.catalogId];
      const maxX = Math.max(0.35, W / 2 - def.size[0] * 0.45);
      const maxZ = Math.max(0.35, D / 2 - def.size[2] * 0.45);
      const maxY = Math.max(0.4, H - def.size[1] * 0.45);
      const nx = THREE.MathUtils.clamp(entity.rootGroup.position.x, -maxX, maxX);
      const nz = THREE.MathUtils.clamp(entity.rootGroup.position.z, -maxZ, maxZ);
      const ny = def.isRug ? 0 : THREE.MathUtils.clamp(entity.rootGroup.position.y, 0, maxY);

      if (
        Math.abs(nx - entity.rootGroup.position.x) > 0.02 ||
        Math.abs(nz - entity.rootGroup.position.z) > 0.02 ||
        Math.abs(ny - entity.rootGroup.position.y) > 0.02
      ) {
        nudgedCount++;
        entity.rootGroup.position.set(nx, ny, nz);
        if (entity.body) {
          entity.body.position.set(nx, ny, nz);
          entity.body.velocity.setZero();
          entity.body.angularVelocity.setZero();
          entity.body.wakeUp();
        }
      }
    });
    if (nudgedCount > 0) {
      this.updateJointBrackets();
      if (this.selectionBox) this.selectionBox.update();
      this.wakePhysics(8);
      this.syncPooledLampLights();
      this.callbacks.onToast('Moved outer pieces inside the smaller room', 'info');
    }

    // Tighten directional shadow frustum to match room footprint for sharper shadows & faster culling
    const shadowHalf = Math.max(W, D) * 0.65 + 0.9;
    this.keyLight.shadow.camera.left = -shadowHalf;
    this.keyLight.shadow.camera.right = shadowHalf;
    this.keyLight.shadow.camera.top = shadowHalf;
    this.keyLight.shadow.camera.bottom = -shadowHalf;
    this.keyLight.shadow.camera.updateProjectionMatrix();

    this.applyLightingMood(config.lightingMood);
    this.markShadowDirty();
  }

  private rebuildGridOverlay(W: number, D: number): void {
    if (this.gridHelper) {
      this.loftGroup.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      (this.gridHelper.material as THREE.Material).dispose();
      this.gridHelper = null;
    }
    if (this.gridStep <= 0) return;

    const step = this.gridStep;
    const pts: number[] = [];
    const halfW = W / 2;
    const halfD = D / 2;
    for (let x = -Math.floor(halfW / step) * step; x <= halfW; x += step) {
      pts.push(x, 0.003, -halfD, x, 0.003, halfD);
    }
    for (let z = -Math.floor(halfD / step) * step; z <= halfD; z += step) {
      pts.push(-halfW, 0.003, z, halfW, 0.003, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x0058a3,
      transparent: true,
      opacity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.gridHelper = new THREE.LineSegments(geo, mat);
    this.gridHelper.userData.ownMaterial = true;
    this.loftGroup.add(this.gridHelper);
  }

  public applyLightingMood(mood: LoftConfig['lightingMood']): void {
    this.loftConfig.lightingMood = mood;
    const isEvening = mood === 'evening';

    if (mood === 'morning') {
      this.scene.background = new THREE.Color('#EFECE5');
      this.scene.fog = new THREE.Fog('#EFECE5', 14, 34);
      this.keyLight.color.setHex(0xfff5e4);
      this.keyLight.intensity = 1.55;
      this.keyLight.position.set(-7.5, 9.5, 6.0);
      this.hemiLight.color.setHex(0xe4efff);
      this.hemiLight.groundColor.setHex(0x9b8c78);
      this.hemiLight.intensity = 0.75;
      this.rimLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.08;
      if (this.windowRectLight) {
        this.windowRectLight.color.setHex(0xfff8eb);
        this.windowRectLight.intensity = 2.2;
      }
    } else if (mood === 'golden') {
      this.scene.background = new THREE.Color('#EDE1CF');
      this.scene.fog = new THREE.Fog('#EDE1CF', 13, 32);
      this.keyLight.color.setHex(0xffc985);
      this.keyLight.intensity = 1.85;
      this.keyLight.position.set(-9.5, 5.2, 4.5);
      this.hemiLight.color.setHex(0xd4dcf2);
      this.hemiLight.groundColor.setHex(0x8e6b4f);
      this.hemiLight.intensity = 0.62;
      this.rimLight.intensity = 0.35;
      this.renderer.toneMappingExposure = 1.05;
      if (this.windowRectLight) {
        this.windowRectLight.color.setHex(0xffd299);
        this.windowRectLight.intensity = 2.6;
      }
    } else {
      // Cozy evening Scandinavian dusk + glowing FADO lamps!
      this.scene.background = new THREE.Color('#252B37');
      this.scene.fog = new THREE.Fog('#252B37', 13, 32);
      this.keyLight.color.setHex(0x8ca9d4);
      this.keyLight.intensity = 0.55;
      this.keyLight.position.set(-6.5, 8.0, 5.5);
      this.hemiLight.color.setHex(0x4b5d82);
      this.hemiLight.groundColor.setHex(0x3a322a);
      this.hemiLight.intensity = 0.48;
      this.rimLight.intensity = 0.25;
      this.renderer.toneMappingExposure = 1.02;
      if (this.windowRectLight) {
        this.windowRectLight.color.setHex(0x7491c4);
        this.windowRectLight.intensity = 0.7;
      }
    }

    // Update cached lamp globe materials & pooled lamp lights (zero shader recompilation)
    this.mats.setLampGlobesLit(isEvening);
    this.syncPooledLampLights();
    this.markShadowDirty();
  }

  // ---------------------------------------------------------------------------
  // ENTITY CREATION, FLAT-PACK ASSEMBLY & PHYSICS BODIES
  // ---------------------------------------------------------------------------
  private createPhysicsBody(
    catalogId: CatalogItemId,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    state: AssemblyState
  ): CANNON.Body {
    const def = CATALOG[catalogId];
    const isRug = Boolean(def.isRug);
    const isStaticAssembly = state === 'assembling';

    const body = new CANNON.Body({
      mass: isRug || isStaticAssembly ? 0 : state === 'flatpack_box' ? Math.max(2, def.mass * 0.45) : def.mass,
      material: def.hasCasters ? this.casterPhysMat : this.woodPhysMat,
      linearDamping: 0.22,
      angularDamping: 0.35,
      allowSleep: true,
      sleepSpeedLimit: 0.08,
      sleepTimeLimit: 0.65,
    });

    if (state === 'flatpack_box') {
      const [w, h, d] = def.size;
      const boxW = Math.max(0.56, Math.min(1.38, Math.max(w, d) * 0.92));
      const boxD = Math.max(0.42, Math.min(0.84, Math.min(w, d) * 0.95 + 0.14));
      const boxH = Math.max(0.11, Math.min(0.20, h * 0.22));
      body.addShape(
        new CANNON.Box(new CANNON.Vec3(boxW / 2, boxH / 2, boxD / 2)),
        new CANNON.Vec3(0, boxH / 2, 0)
      );
    } else {
      for (const col of def.colliders) {
        body.addShape(
          new CANNON.Box(new CANNON.Vec3(...col.halfExtents)),
          new CANNON.Vec3(...col.offset)
        );
      }
    }

    body.position.set(pos.x, pos.y, pos.z);
    body.quaternion.set(quat.x, quat.y, quat.z, quat.w);

    body.addEventListener('collide', (ev: { contact: CANNON.ContactEquation }) => {
      if (this.titleDioramaMode) return;
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (impact > 0.75) {
        this.audio.playWoodKnock(Math.min(1, impact / 5.5));
        if (impact > 2.8) {
          this.cameraShake = Math.min(0.14, this.cameraShake + impact * 0.014);
        }
      }
    });

    return body;
  }

  public spawnItem(
    catalogId: CatalogItemId,
    finishId: FinishId,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
    assemblyState: AssemblyState = 'assembled',
    completedSteps?: number,
    explicitId?: string,
    recordUndo = false
  ): WorldEntity {
    if (recordUndo) this.pushUndoSnapshot();

    if (explicitId) {
      const match = explicitId.match(/^(?:item|joint)_(\d+)$/);
      if (match) {
        this.idCounter = Math.max(this.idCounter, parseInt(match[1], 10) + 1);
      }
    }
    const id = explicitId || `item_${this.idCounter++}`;
    const def = CATALOG[catalogId];
    const stepsDone =
      completedSteps ?? (assemblyState === 'assembled' ? def.assemblySteps.length : 0);

    const rootGroup = new THREE.Group();
    rootGroup.position.copy(position);
    rootGroup.quaternion.copy(quaternion);
    rootGroup.userData.entityId = id;

    const isEvening = this.loftConfig.lightingMood === 'evening';
    const modelGroup = buildFurnitureModel(catalogId, finishId, this.mats, isEvening);
    modelGroup.traverse((c) => {
      c.userData.entityId = id;
    });
    rootGroup.add(modelGroup);

    let flatPackGroup: THREE.Group | null = null;
    if (assemblyState === 'flatpack_box') {
      flatPackGroup = buildFlatPackBox(catalogId, this.mats);
      flatPackGroup.traverse((c) => {
        c.userData.entityId = id;
      });
      rootGroup.add(flatPackGroup);
      modelGroup.visible = false;
    }

    const contactShadow = buildContactShadow(catalogId, this.mats);
    rootGroup.add(contactShadow);

    this.scene.add(rootGroup);

    const body = this.createPhysicsBody(catalogId, position, quaternion, assemblyState);
    this.world.addBody(body);

    const entity: WorldEntity = {
      id,
      catalogId,
      finishId,
      assemblyState,
      completedSteps: stepsDone,
      rootGroup,
      modelGroup,
      flatPackGroup,
      blueprintGhostGroup: null,
      contactShadow,
      body,
      explodeTarget: 0,
      explodeCurrent: 0,
      partAnims: [],
      spawnTiltRef: quaternion.clone(),
    };

    if (assemblyState === 'assembling') {
      this.enterAssemblingVisualState(entity);
    }

    this.entities.set(id, entity);
    if (def.isLamp) this.syncPooledLampLights();
    this.markShadowDirty();
    this.wakePhysics(6);
    this.emitHud();
    return entity;
  }

  private enterAssemblingVisualState(entity: WorldEntity): void {
    const def = CATALOG[entity.catalogId];
    entity.assemblyState = 'assembling';

    if (entity.flatPackGroup) {
      entity.rootGroup.remove(entity.flatPackGroup);
      entity.flatPackGroup = null;
    }

    // Lock body upright on the floor while assembling
    if (entity.body) {
      this.world.removeBody(entity.body);
    }
    entity.rootGroup.position.y = Math.max(0, entity.rootGroup.position.y);
    _e1.setFromQuaternion(entity.rootGroup.quaternion, 'YXZ');
    entity.rootGroup.quaternion.setFromEuler(new THREE.Euler(0, _e1.y, 0));
    entity.body = this.createPhysicsBody(
      entity.catalogId,
      entity.rootGroup.position,
      entity.rootGroup.quaternion,
      'assembling'
    );
    this.world.addBody(entity.body);

    // Create translucent cobalt blueprint ghost silhouette
    if (!entity.blueprintGhostGroup) {
      const ghost = buildFurnitureModel(entity.catalogId, entity.finishId, this.mats, false);
      ghost.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          (c as THREE.Mesh).material = this.mats.blueprintPartMat;
          c.castShadow = false;
          c.receiveShadow = false;
          c.userData.entityId = entity.id;
        }
      });
      entity.blueprintGhostGroup = ghost;
      entity.rootGroup.add(ghost);
    }

    // Spread un-assembled sub-parts neatly around the blueprint silhouette
    entity.modelGroup.visible = true;
    entity.modelGroup.children.forEach((partGroup) => {
      const stepIdx = def.assemblySteps.findIndex((s) => s.partId === partGroup.userData.partId);
      if (stepIdx >= entity.completedSteps) {
        const fpPos = partGroup.userData.flatPackOffset as THREE.Vector3 | undefined;
        const fpRot = partGroup.userData.flatPackRot as THREE.Euler | undefined;
        if (fpPos) partGroup.position.copy(fpPos);
        if (fpRot) partGroup.rotation.copy(fpRot);
      } else {
        partGroup.position.copy(partGroup.userData.assembledPos as THREE.Vector3);
        partGroup.rotation.copy(partGroup.userData.assembledRot as THREE.Euler);
      }
    });

    this.activeAssemblyId = entity.id;
    this.selectEntity(entity.id);
    this.highlightNextAssemblyPart(entity);
    this.syncPooledLampLights();
    this.markShadowDirty();
    this.emitHud();
  }

  private highlightNextAssemblyPart(entity: WorldEntity): void {
    const def = CATALOG[entity.catalogId];
    const nextStep = def.assemblySteps[entity.completedSteps];
    entity.modelGroup.children.forEach((partGroup) => {
      const isNext = nextStep && partGroup.userData.partId === nextStep.partId;
      partGroup.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.material && 'emissive' in m.material) {
          // Clone material only once if highlighting so shared materials aren't tinted
          if (isNext) {
            if (!m.userData.origMat) m.userData.origMat = m.material;
            const hl = (m.userData.origMat as THREE.MeshStandardMaterial).clone();
            hl.emissive = new THREE.Color('#E5A00D');
            hl.emissiveIntensity = 0.28;
            m.material = hl;
          } else if (m.userData.origMat) {
            (m.material as THREE.Material).dispose();
            m.material = m.userData.origMat;
            delete m.userData.origMat;
          }
        }
      });
    });
  }

  public unboxFlatPack(entityId: string): void {
    const entity = this.entities.get(entityId);
    if (!entity || entity.assemblyState !== 'flatpack_box') return;
    this.audio.playCardboardUnfold();
    this.emitBurst(entity.rootGroup.position, 14, 0xc8a57b);
    this.enterAssemblingVisualState(entity);
    this.callbacks.onToast(`Unboxed ${CATALOG[entity.catalogId].name} — click highlighted parts or press Space to assemble`);
  }

  public advanceActiveAssemblyStep(targetEntityId?: string): void {
    const id = targetEntityId || this.activeAssemblyId;
    if (!id) return;
    const entity = this.entities.get(id);
    if (!entity) return;

    if (entity.assemblyState === 'flatpack_box') {
      this.unboxFlatPack(id);
      return;
    }
    if (entity.assemblyState !== 'assembling') return;

    const def = CATALOG[entity.catalogId];
    const step = def.assemblySteps[entity.completedSteps];
    if (!step) return;

    const partGroup = entity.modelGroup.children.find((c) => c.userData.partId === step.partId);
    if (partGroup) {
      // Clear highlight before animating home
      partGroup.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.userData.origMat) {
          (m.material as THREE.Material).dispose();
          m.material = m.userData.origMat;
          delete m.userData.origMat;
        }
      });

      const endPos = (partGroup.userData.assembledPos as THREE.Vector3).clone();
      const endQuat = new THREE.Quaternion().setFromEuler(partGroup.userData.assembledRot as THREE.Euler);

      entity.partAnims.push({
        partGroup,
        startPos: partGroup.position.clone(),
        endPos,
        startQuat: partGroup.quaternion.clone(),
        endQuat,
        progress: 0,
      });

      // Position animated Allen Key right at the joint!
      this.allenKeyAnchor.copy(entity.rootGroup.position);
      this.allenKeyAnchor.y += def.size[1] * 0.55;
      this.allenKeyTimer = 0.52;
      this.allenKeyGroup.visible = true;
    }

    entity.completedSteps++;
    if (step.hardware === 'allen_bolt' || step.hardware === 'cam_lock') {
      this.audio.playAllenRatchet();
    } else {
      this.audio.playMagneticSnap();
    }
    this.emitBurst(
      _v1.copy(entity.rootGroup.position).add(_v2.set(0, def.size[1] * 0.45, 0)),
      10,
      0xe5a00d
    );

    if (entity.completedSteps >= def.assemblySteps.length) {
      this.finalizeAssembly(entity);
    } else {
      this.highlightNextAssemblyPart(entity);
    }

    this.markShadowDirty();
    this.emitHud();
  }

  public quickFinishActiveAssembly(): void {
    const id = this.activeAssemblyId;
    if (!id) return;
    const entity = this.entities.get(id);
    if (!entity) return;

    if (entity.assemblyState === 'flatpack_box') {
      this.unboxFlatPack(id);
    }
    const def = CATALOG[entity.catalogId];
    entity.partAnims = [];
    entity.modelGroup.children.forEach((partGroup) => {
      partGroup.position.copy(partGroup.userData.assembledPos as THREE.Vector3);
      partGroup.rotation.copy(partGroup.userData.assembledRot as THREE.Euler);
    });
    entity.completedSteps = def.assemblySteps.length;
    this.audio.playAllenRatchet();
    this.finalizeAssembly(entity);
  }

  private finalizeAssembly(entity: WorldEntity): void {
    entity.assemblyState = 'assembled';
    if (entity.blueprintGhostGroup) {
      entity.rootGroup.remove(entity.blueprintGhostGroup);
      entity.blueprintGhostGroup = null;
    }
    // Clear any remaining highlight materials
    this.highlightNextAssemblyPart(entity);

    // Swap to real dynamic compound rigid body
    if (entity.body) this.world.removeBody(entity.body);
    entity.body = this.createPhysicsBody(
      entity.catalogId,
      entity.rootGroup.position,
      entity.rootGroup.quaternion,
      'assembled'
    );
    this.world.addBody(entity.body);

    this.flatPackCompletedCount++;
    if (this.activeAssemblyId === entity.id) {
      this.activeAssemblyId = null;
    }
    this.audio.playSuccessChord();
    this.emitBurst(
      _v1.copy(entity.rootGroup.position).add(_v2.set(0, CATALOG[entity.catalogId].size[1] * 0.6, 0)),
      18,
      0x0058a3
    );
    this.callbacks.onToast(`${CATALOG[entity.catalogId].name} assembled & locked!`, 'success');
    this.syncPooledLampLights();
    this.wakePhysics(6);
    this.markShadowDirty();
    this.syncGizmoAttachment();
    this.emitHud();
  }

  // ---------------------------------------------------------------------------
  // CAM-LOCK FASTENING JOINTS
  // ---------------------------------------------------------------------------
  public createJoint(itemAId: string, itemBId: string, silent = false): boolean {
    if (itemAId === itemBId) return false;
    const a = this.entities.get(itemAId);
    const b = this.entities.get(itemBId);
    if (!a || !b || !a.body || !b.body) return false;
    if (a.assemblyState !== 'assembled' || b.assemblyState !== 'assembled') {
      if (!silent) this.callbacks.onToast('Finish assembling both pieces before fastening', 'warning');
      return false;
    }

    // Prevent duplicate joints
    for (const j of this.joints.values()) {
      if (
        (j.itemAId === itemAId && j.itemBId === itemBId) ||
        (j.itemAId === itemBId && j.itemBId === itemAId)
      ) {
        if (!silent) this.callbacks.onToast('These pieces are already fastened together', 'info');
        return false;
      }
    }

    // Check distance sanity (must be near/touching)
    const dist = a.rootGroup.position.distanceTo(b.rootGroup.position);
    const maxReach =
      Math.max(...CATALOG[a.catalogId].size) + Math.max(...CATALOG[b.catalogId].size) + 0.35;
    if (dist > maxReach) {
      if (!silent) this.callbacks.onToast('Move pieces closer together to fasten a Cam-Lock', 'warning');
      return false;
    }

    a.body.wakeUp();
    b.body.wakeUp();
    const constraint = new CANNON.LockConstraint(a.body, b.body, { maxForce: 1e6 });
    this.world.addConstraint(constraint);

    const bracketMesh = buildCamLockBracket(this.mats);
    this.scene.add(bracketMesh);

    const jointId = `joint_${this.idCounter++}`;
    this.joints.set(jointId, {
      id: jointId,
      itemAId,
      itemBId,
      constraint,
      bracketMesh,
    });
    this.updateJointBrackets();

    if (!silent) {
      this.audio.playCamLock();
      this.emitBurst(bracketMesh.position, 10, 0xe5a00d);
      this.callbacks.onToast(
        `Cam-Lock fastened: ${CATALOG[a.catalogId].name} + ${CATALOG[b.catalogId].name}`,
        'success'
      );
    }
    this.emitHud();
    return true;
  }

  public removeJointsForEntity(entityId: string): void {
    const toRemove: string[] = [];
    this.joints.forEach((j, id) => {
      if (j.itemAId === entityId || j.itemBId === entityId) {
        this.world.removeConstraint(j.constraint);
        this.scene.remove(j.bracketMesh);
        toRemove.push(id);
      }
    });
    toRemove.forEach((id) => this.joints.delete(id));
  }

  public unboltSelectedJoints(): void {
    if (!this.selectedEntityId) return;
    this.pushUndoSnapshot();
    this.removeJointsForEntity(this.selectedEntityId);
    this.audio.playCamLock();
    this.callbacks.onToast('Detached Cam-Lock fasteners from selected piece');
    this.emitHud();
  }

  private updateJointBrackets(): void {
    this.joints.forEach((j) => {
      const a = this.entities.get(j.itemAId);
      const b = this.entities.get(j.itemBId);
      if (!a || !b) return;
      _v1.copy(a.rootGroup.position);
      _v1.y += CATALOG[a.catalogId].size[1] * 0.5;
      _v2.copy(b.rootGroup.position);
      _v2.y += CATALOG[b.catalogId].size[1] * 0.5;
      j.bracketMesh.position.addVectors(_v1, _v2).multiplyScalar(0.5);
    });
  }

  // ---------------------------------------------------------------------------
  // SELECTION, REPAINTING, EXPLODED VIEW & DELETION
  // ---------------------------------------------------------------------------
  public selectEntity(entityId: string | null): void {
    this.selectedEntityId = entityId;
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.dispose();
      this.selectionBox = null;
    }

    if (entityId) {
      const entity = this.entities.get(entityId);
      if (entity) {
        this.selectionBox = new THREE.BoxHelper(entity.rootGroup, 0x0058a3);
        this.scene.add(this.selectionBox);
      }
    }
    this.syncGizmoAttachment();
    this.emitHud();
  }

  public setGizmoMode(mode: GizmoMode): void {
    this.gizmoMode = mode;
    this.transformControls.setMode(mode);
    if (this.selectedEntityId) {
      const entity = this.entities.get(this.selectedEntityId);
      if (entity) this.syncGizmoAxes(entity);
    }
    this.audio.playMagneticSnap();
    this.emitHud();
  }

  private canSpawnMore(): boolean {
    const now = performance.now();
    if (now - this.lastSpawnAt < SPAWN_COOLDOWN_MS) return false;
    if (this.entities.size >= MAX_WORLD_ITEMS) {
      this.audio.playWoodKnock(0.25);
      this.callbacks.onToast(
        `Room is full (${MAX_WORLD_ITEMS} pieces) — remove a piece to add more`,
        'warning'
      );
      return false;
    }
    this.lastSpawnAt = now;
    return true;
  }

  public duplicateSelected(stackOnTop = false): void {
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || entity.assemblyState !== 'assembled') return;
    if (!this.canSpawnMore()) return;

    const def = CATALOG[entity.catalogId];
    const dims = ROOM_DIMENSIONS[this.loftConfig.roomSize];
    const halfW = Math.max(0.4, dims.width / 2 - def.size[0] * 0.38);
    const halfD = Math.max(0.4, dims.depth / 2 - def.size[2] * 0.38);
    const useStack = stackOnTop && Boolean(def.stackableTop);

    const targetPos = entity.rootGroup.position.clone();
    if (useStack) {
      const nextY = entity.rootGroup.position.y + def.size[1] + 0.004;
      if (nextY + def.size[1] * 0.5 > dims.height) {
        this.callbacks.onToast('Reached ceiling height — try duplicating beside it', 'warning');
        return;
      }
      targetPos.y = nextY;
    } else {
      const stepX = def.size[0] + 0.06;
      const stepZ = def.size[2] + 0.06;
      const candidates = [
        new THREE.Vector3(stepX, 0, 0),
        new THREE.Vector3(-stepX, 0, 0),
        new THREE.Vector3(0, 0, stepZ),
        new THREE.Vector3(0, 0, -stepZ),
      ];
      let chosen: THREE.Vector3 | null = null;
      for (const localOff of candidates) {
        const worldOff = localOff.clone().applyQuaternion(entity.rootGroup.quaternion);
        const test = entity.rootGroup.position.clone().add(worldOff);
        test.y = def.isRug ? 0 : entity.rootGroup.position.y;
        const inBounds = Math.abs(test.x) <= halfW && Math.abs(test.z) <= halfD;
        if (!inBounds) continue;
        let overlaps = false;
        this.entities.forEach((other) => {
          if (other.id === entity.id) return;
          const dx = Math.abs(other.rootGroup.position.x - test.x);
          const dz = Math.abs(other.rootGroup.position.z - test.z);
          const dy = Math.abs(other.rootGroup.position.y - test.y);
          if (dx < def.size[0] * 0.45 && dz < def.size[2] * 0.45 && dy < def.size[1] * 0.5) {
            overlaps = true;
          }
        });
        if (!overlaps) {
          chosen = test;
          break;
        }
      }
      if (chosen) {
        targetPos.copy(chosen);
      } else {
        targetPos.x = THREE.MathUtils.clamp(targetPos.x + stepX, -halfW, halfW);
        targetPos.z = THREE.MathUtils.clamp(targetPos.z, -halfD, halfD);
      }
    }

    const copy = this.spawnItem(
      entity.catalogId,
      entity.finishId,
      targetPos,
      entity.rootGroup.quaternion.clone(),
      'assembled',
      undefined,
      undefined,
      true
    );
    this.audio.playMagneticSnap();
    this.emitBurst(targetPos, 10, 0xe5a00d);
    this.selectEntity(copy.id);
    this.callbacks.onToast(
      useStack ? `Stacked copy of ${def.name}` : `Duplicated ${def.name}`,
      'success'
    );
  }

  public dropSelectedToSurface(): void {
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || !entity.body || entity.assemblyState !== 'assembled') return;
    const def = CATALOG[entity.catalogId];
    if (def.isRug) return;

    const origin = new THREE.Vector3(
      entity.rootGroup.position.x,
      entity.rootGroup.position.y + 0.05,
      entity.rootGroup.position.z
    );
    const down = new THREE.Vector3(0, -1, 0);
    this.raycaster.set(origin, down);

    const targets: THREE.Object3D[] = [this.floorMesh];
    this.entities.forEach((other) => {
      if (other.id !== entity.id && other.assemblyState === 'assembled') {
        targets.push(other.modelGroup);
      }
    });

    const hits = this.raycaster.intersectObjects(targets, true);
    let targetY = 0;
    const hit = hits.find((h) => !h.object.userData.isAccent);
    if (hit) {
      const hitEntityId = hit.object.userData.entityId as string | undefined;
      if (hitEntityId && this.entities.has(hitEntityId)) {
        const support = this.entities.get(hitEntityId)!;
        targetY = support.rootGroup.position.y + CATALOG[support.catalogId].size[1] + 0.004;
      } else {
        targetY = 0;
      }
    }
    targetY = Math.max(0, targetY);

    if (Math.abs(entity.rootGroup.position.y - targetY) > 0.008) {
      this.pushUndoSnapshot();
      entity.rootGroup.position.y = targetY;
      entity.body.position.set(
        entity.rootGroup.position.x,
        targetY,
        entity.rootGroup.position.z
      );
    }
    entity.body.velocity.setZero();
    entity.body.angularVelocity.setZero();
    entity.body.wakeUp();
    this.wakePhysics(8);
    this.markShadowDirty();
    if (def.isLamp) this.syncPooledLampLights();
    if (this.selectionBox) this.selectionBox.update();
    this.audio.playWoodKnock(0.38);
    this.emitHud();
  }

  public setSelectedExplode(factor: number): void {
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || entity.assemblyState !== 'assembled') return;
    entity.explodeTarget = THREE.MathUtils.clamp(factor, 0, 1);
    this.markShadowDirty();
    this.emitHud();
  }

  public repaintSelected(finishId: FinishId): void {
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity) return;

    this.pushUndoSnapshot();
    entity.finishId = finishId;
    const isEvening = this.loftConfig.lightingMood === 'evening';
    const nextModel = buildFurnitureModel(entity.catalogId, finishId, this.mats, isEvening);
    nextModel.traverse((c) => {
      c.userData.entityId = entity.id;
    });
    nextModel.visible = entity.assemblyState !== 'flatpack_box';

    this.disposeEntityHighlights(entity);
    entity.rootGroup.remove(entity.modelGroup);
    entity.modelGroup = nextModel;
    entity.rootGroup.add(nextModel);

    if (entity.assemblyState === 'assembling') {
      this.enterAssemblingVisualState(entity);
    }

    this.markShadowDirty();
    this.audio.playMagneticSnap();
    this.emitHud();
  }

  public rotateSelected(deltaDeg = 90): void {
    if (this.toolMode === 'place') {
      this.placementRotationY += THREE.MathUtils.degToRad(deltaDeg);
      this.audio.playMagneticSnap();
      return;
    }
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || !entity.body) return;

    this.pushUndoSnapshot();
    _q1.setFromAxisAngle(_up, THREE.MathUtils.degToRad(deltaDeg));
    entity.rootGroup.quaternion.premultiply(_q1);
    entity.body.quaternion.set(
      entity.rootGroup.quaternion.x,
      entity.rootGroup.quaternion.y,
      entity.rootGroup.quaternion.z,
      entity.rootGroup.quaternion.w
    );
    entity.body.angularVelocity.set(0, 0, 0);
    entity.body.wakeUp();
    this.wakePhysics(6);
    this.markShadowDirty();
    this.audio.playMagneticSnap();
  }

  private disposeEntityHighlights(entity: WorldEntity): void {
    entity.modelGroup.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh && m.userData.origMat) {
        (m.material as THREE.Material).dispose();
        m.material = m.userData.origMat;
        delete m.userData.origMat;
      }
    });
  }

  private disposeEntityResources(entity: WorldEntity): void {
    this.disposeEntityHighlights(entity);
    (entity.contactShadow.material as THREE.Material).dispose();
  }

  public deleteEntity(entityId: string, recordUndo = true): void {
    const entity = this.entities.get(entityId);
    if (!entity) return;
    if (recordUndo) this.pushUndoSnapshot();

    const removedPos = entity.rootGroup.position.clone();
    this.removeJointsForEntity(entityId);
    if (entity.body) this.world.removeBody(entity.body);
    this.disposeEntityResources(entity);
    this.scene.remove(entity.rootGroup);
    this.entities.delete(entityId);

    // Wake nearby bodies so stacked pieces above settle cleanly onto the surface below
    this.entities.forEach((other) => {
      if (other.body && other.body.mass > 0) {
        if (other.rootGroup.position.distanceTo(removedPos) < 2.2) {
          other.body.wakeUp();
        }
      }
    });

    if (this.selectedEntityId === entityId) this.selectEntity(null);
    if (this.activeAssemblyId === entityId) this.activeAssemblyId = null;
    if (this.fastenFirstId === entityId) this.fastenFirstId = null;

    this.syncPooledLampLights();
    this.wakePhysics(8);
    this.markShadowDirty();
    this.audio.playWoodKnock(0.35);
    this.emitHud();
  }

  public disassembleSelected(): void {
    if (!this.selectedEntityId) return;
    const entity = this.entities.get(this.selectedEntityId);
    if (!entity || entity.assemblyState !== 'assembled') return;
    this.pushUndoSnapshot();
    this.removeJointsForEntity(entity.id);
    entity.completedSteps = 0;
    entity.explodeTarget = 0;
    entity.explodeCurrent = 0;
    this.audio.playCardboardUnfold();
    this.enterAssemblingVisualState(entity);
  }

  // ---------------------------------------------------------------------------
  // SNAPSHOTS, UNDO, PRESETS & CHALLENGES
  // ---------------------------------------------------------------------------
  public captureSnapshot(): BuildSnapshot {
    const items: SerializedItem[] = [];
    this.entities.forEach((e) => {
      items.push({
        id: e.id,
        catalogId: e.catalogId,
        finishId: e.finishId,
        position: [e.rootGroup.position.x, e.rootGroup.position.y, e.rootGroup.position.z],
        quaternion: [
          e.rootGroup.quaternion.x,
          e.rootGroup.quaternion.y,
          e.rootGroup.quaternion.z,
          e.rootGroup.quaternion.w,
        ],
        assemblyState: e.assemblyState,
        completedSteps: e.completedSteps,
      });
    });

    const joints: SerializedJoint[] = [];
    this.joints.forEach((j) => {
      joints.push({ id: j.id, itemAId: j.itemAId, itemBId: j.itemBId });
    });

    return {
      loft: { ...this.loftConfig },
      items,
      joints,
    };
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(this.captureSnapshot());
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  public undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.loadSnapshot(prev, false);
    this.callbacks.onToast('Undid last action');
  }

  public loadSnapshotWithUndo(snapshot: BuildSnapshot): void {
    this.pushUndoSnapshot();
    this.loadSnapshot(snapshot, false);
  }

  public loadSnapshot(snapshot: BuildSnapshot, clearUndo = true): void {
    this.clearTestCrates();
    this.seismicTimer = 0;
    this.seismicStrength = 0;
    this.selectEntity(null);
    this.activeAssemblyId = null;
    this.fastenFirstId = null;
    if (clearUndo) {
      this.undoStack = [];
      this.preTestSnapshot = null;
    }

    // Clear existing joints & entities
    this.joints.forEach((j) => {
      this.world.removeConstraint(j.constraint);
      this.scene.remove(j.bracketMesh);
    });
    this.joints.clear();

    this.entities.forEach((e) => {
      if (e.body) this.world.removeBody(e.body);
      this.disposeEntityResources(e);
      this.scene.remove(e.rootGroup);
    });
    this.entities.clear();

    this.rebuildLoft(snapshot.loft);

    for (const item of snapshot.items) {
      const entity = this.spawnItem(
        item.catalogId,
        item.finishId,
        new THREE.Vector3(...item.position),
        new THREE.Quaternion(...item.quaternion),
        item.assemblyState,
        item.completedSteps,
        item.id,
        false
      );
      if (entity.body) {
        entity.body.sleep();
      }
    }

    for (const j of snapshot.joints) {
      this.createJoint(j.itemAId, j.itemBId, true);
    }

    this.syncPooledLampLights();
    this.markShadowDirty();
    this.wakePhysics(4);
    this.stabilityPercent = 100;
    this.emitHud(true);
  }

  // ---------------------------------------------------------------------------
  // STRESS TESTS (WEIGHT DROP, SEISMIC WOBBLE, AUTO PRE-TEST SNAPSHOT)
  // ---------------------------------------------------------------------------
  private ensurePreTestSnapshot(): void {
    if (!this.preTestSnapshot) {
      this.preTestSnapshot = this.captureSnapshot();
    }
  }

  public restorePreTestSnapshot(): void {
    if (!this.preTestSnapshot) return;
    const snap = this.preTestSnapshot;
    this.preTestSnapshot = null;
    this.loadSnapshot(snap, false);
    if (this.activeChallenge) {
      this.challengeVerification = {
        status: 'building',
        elapsed: 0,
        duration: this.activeChallenge.holdSeconds,
        stabilityPercent: 100,
        maxTiltDeg: 0,
        starsEarned: 0,
      };
      this.emitChallengeUpdate(true);
    }
    this.audio.playMagneticSnap();
    this.callbacks.onToast('Restored build to clean pre-test state', 'success');
  }

  private clearTestCrates(): void {
    this.testCrates.forEach((c) => {
      this.scene.remove(c.mesh);
      c.mesh.geometry.dispose();
      this.world.removeBody(c.body);
    });
    this.testCrates = [];
    this.markShadowDirty();
  }

  public dropTestCrate(customTarget?: THREE.Vector3): void {
    this.ensurePreTestSnapshot();
    this.physicsPaused = false;

    // Wake up all dynamic bodies
    this.entities.forEach((e) => e.body?.wakeUp());

    let dropX = 0;
    let dropZ = 0;
    let dropY = 2.4;

    if (customTarget) {
      dropX = customTarget.x;
      dropY = customTarget.y + 1.45;
      dropZ = customTarget.z;
    } else if (this.selectedEntityId && this.entities.has(this.selectedEntityId)) {
      const sel = this.entities.get(this.selectedEntityId)!;
      dropX = sel.rootGroup.position.x;
      dropZ = sel.rootGroup.position.z;
      dropY = sel.rootGroup.position.y + CATALOG[sel.catalogId].size[1] + 1.35;
    } else if (this.entities.size > 0) {
      // Aim at highest placed assembled item
      let highestY = 0.5;
      this.entities.forEach((e) => {
        if (e.assemblyState === 'assembled' && !CATALOG[e.catalogId].isRug) {
          const top = e.rootGroup.position.y + CATALOG[e.catalogId].size[1];
          if (top > highestY) {
            highestY = top;
            dropX = e.rootGroup.position.x;
            dropZ = e.rootGroup.position.z;
          }
        }
      });
      dropY = highestY + 1.35;
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.36), this.mats.crateMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(dropX, dropY, dropZ);
    this.scene.add(mesh);

    const body = new CANNON.Body({
      mass: 15,
      material: this.woodPhysMat,
      linearDamping: 0.1,
      angularDamping: 0.2,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(0.18, 0.15, 0.18)));
    body.position.set(dropX, dropY, dropZ);
    this.world.addBody(body);

    this.testCrates.push({ mesh, body });
    this.wakePhysics(12);
    this.markShadowDirty();
    this.audio.playWoodKnock(0.7);
    this.emitHud();
  }

  public triggerSeismicShake(level: 1 | 2): void {
    this.ensurePreTestSnapshot();
    this.physicsPaused = false;
    this.seismicTimer = level === 1 ? 3.8 : 4.8;
    this.seismicStrength = level === 1 ? 1.8 : 3.4;

    this.entities.forEach((e) => {
      if (e.body && e.body.mass > 0) {
        e.body.wakeUp();
      }
    });
    this.wakePhysics(12);
    this.markShadowDirty();
    this.callbacks.onToast(
      level === 1 ? 'Level-1 Seismic Tremor active!' : 'Level-2 Heavy Seismic Tremor active!',
      'warning'
    );
    this.emitHud();
  }

  // ---------------------------------------------------------------------------
  // BLUEPRINT CHALLENGES
  // ---------------------------------------------------------------------------
  public loadChallenge(challenge: ChallengeDef): void {
    this.activeChallenge = challenge;
    this.flatPackCompletedCount = 0;
    this.challengeVerification = {
      status: 'building',
      elapsed: 0,
      duration: challenge.holdSeconds,
      stabilityPercent: 100,
      maxTiltDeg: 0,
      starsEarned: 0,
    };

    const starterSnapshot: BuildSnapshot = {
      loft: { ...challenge.loft },
      items: (challenge.starterItems || []).map((it, idx) => ({
        ...it,
        id: `ch_start_${idx + 1}`,
      })),
      joints: [],
    };
    this.loadSnapshot(starterSnapshot, true);
    this.renderChallengeZones(challenge);

    // Pre-select the first recommended catalog item
    if (challenge.recommendedItems.length > 0) {
      this.setActiveCatalogItem(challenge.recommendedItems[0]);
    }
    this.setCameraMode('orbit');
    this.emitChallengeUpdate();
    this.emitHud();
  }

  public clearChallenge(): void {
    this.activeChallenge = null;
    while (this.zoneGroup.children.length > 0) {
      this.zoneGroup.remove(this.zoneGroup.children[0]);
    }
    this.emitHud();
  }

  private renderChallengeZones(challenge: ChallengeDef): void {
    while (this.zoneGroup.children.length > 0) {
      this.zoneGroup.remove(this.zoneGroup.children[0]);
    }

    for (const z of challenge.zones) {
      const color = new THREE.Color(z.color);
      const fill = new THREE.Mesh(
        new THREE.PlaneGeometry(z.width, z.depth),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: z.isChasm ? 0.22 : 0.10,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(z.x, 0.008, z.z);

      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(z.width, 0.02, z.depth));
      const border = new THREE.LineSegments(
        borderGeo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 })
      );
      border.position.set(z.x, 0.015, z.z);

      this.zoneGroup.add(fill, border);
    }
  }

  public startChallengeVerification(): void {
    if (!this.activeChallenge) return;
    const reqs = evaluateChallengeRequirements(this.activeChallenge, this.collectChallengeMetrics());
    const unmet = reqs.find((r) => !r.met);
    if (unmet) {
      this.callbacks.onToast(`Complete first: ${unmet.label}`, 'warning');
      return;
    }

    this.ensurePreTestSnapshot();
    this.physicsPaused = false;

    // Record initial upright quaternions for tilt delta measurement
    this.entities.forEach((e) => {
      e.spawnTiltRef.copy(e.rootGroup.quaternion);
      e.body?.wakeUp();
    });

    this.challengeVerification = {
      status: 'testing',
      elapsed: 0,
      duration: this.activeChallenge.holdSeconds,
      stabilityPercent: 100,
      maxTiltDeg: 0,
      starsEarned: 0,
    };

    const testKind: StressTestKind = this.activeChallenge.stressTest;
    if (testKind === 'weight_drop') {
      const z0 = this.activeChallenge.zones[0];
      const dropPt = z0 ? new THREE.Vector3(z0.x, 0.85, z0.z) : new THREE.Vector3(0, 1.0, 0);
      this.dropTestCrate(dropPt);
    } else if (testKind === 'seismic_1') {
      this.triggerSeismicShake(1);
    } else if (testKind === 'seismic_2') {
      this.triggerSeismicShake(2);
    }

    this.emitChallengeUpdate();
    this.emitHud();
  }

  private collectChallengeMetrics(): LiveChallengeMetrics {
    const items: LiveChallengeMetrics['items'] = [];
    this.entities.forEach((e) => {
      const h = CATALOG[e.catalogId].size[1];
      items.push({
        catalogId: e.catalogId,
        assembled: e.assemblyState === 'assembled',
        topY: e.rootGroup.position.y + h,
        x: e.rootGroup.position.x,
        z: e.rootGroup.position.z,
      });
    });
    return {
      items,
      jointCount: this.joints.size,
      flatPackCompletedCount: this.flatPackCompletedCount,
    };
  }

  private emitChallengeUpdate(force = false): void {
    if (!this.activeChallenge) return;
    const reqs = evaluateChallengeRequirements(this.activeChallenge, this.collectChallengeMetrics());
    const v = this.challengeVerification;
    const sig =
      `${this.activeChallenge.id}|${v.status}|${v.elapsed.toFixed(1)}|${v.stabilityPercent}|${v.maxTiltDeg}|${v.starsEarned}|${v.failReason ?? ''}|` +
      reqs.map((r) => `${r.id}:${r.met ? 1 : 0}:${r.label}`).join(',');
    if (!force && sig === this.lastChallengeSignature) return;
    this.lastChallengeSignature = sig;
    this.callbacks.onChallengeUpdate(reqs, { ...v });
  }

  // ---------------------------------------------------------------------------
  // GHOST PREVIEW & MAGNETIC SNAP-STACKING
  // ---------------------------------------------------------------------------
  private rebuildGhostMesh(): void {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      this.ghostGroup = null;
    }

    const g =
      this.spawnMode === 'flatpack'
        ? buildFlatPackBox(this.activeCatalogId, this.mats)
        : buildFurnitureModel(this.activeCatalogId, this.activeFinishId, this.mats, false);

    g.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        (c as THREE.Mesh).material = this.mats.ghostValidMat;
        c.castShadow = false;
        c.receiveShadow = false;
      }
    });
    g.visible = false;
    this.ghostGroup = g;
    this.scene.add(g);
  }

  private computePlacementSnap(
    clientX: number,
    clientY: number,
    ignoreEntityId?: string,
    catalogId: CatalogItemId = this.activeCatalogId
  ): { pos: THREE.Vector3; valid: boolean; snappedTo: string | null; rotOverride?: THREE.Quaternion } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const def = CATALOG[catalogId];
    const dims = ROOM_DIMENSIONS[this.loftConfig.roomSize];
    const halfW = dims.width / 2 - def.size[0] * 0.35;
    const halfD = dims.depth / 2 - def.size[2] * 0.35;

    // Gather assembled furniture meshes for surface & KALLAX cubby snapping
    // Always allow surface snapping when dragging an existing assembled item,
    // and when quick-placing new items.
    const targets: THREE.Object3D[] = [this.floorMesh];
    const isPlacingFlatPack = !ignoreEntityId && this.spawnMode === 'flatpack';
    if (this.snapEnabled && !isPlacingFlatPack) {
      this.entities.forEach((e) => {
        if (e.id === ignoreEntityId) return;
        if (e.assemblyState === 'assembled') {
          targets.push(e.modelGroup);
        }
      });
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    const outPos = new THREE.Vector3(0, 0, 0);
    let snappedTo: string | null = null;
    let rotOverride: THREE.Quaternion | undefined;

    const hit = hits.find((h) => !h.object.userData.isAccent);
    if (hit) {
      const hitEntityId = hit.object.userData.entityId as string | undefined;

      if (hitEntityId && this.entities.has(hitEntityId)) {
        const parent = this.entities.get(hitEntityId)!;
        const parentDef = CATALOG[parent.catalogId];

        // Special magnetic snap: DRÖNA slides straight into nearest KALLAX cubby!
        if (def.fitsInCubby && parentDef.cubbySockets && parentDef.cubbySockets.length > 0) {
          let bestDist = Infinity;
          let bestWorld = new THREE.Vector3();
          for (const sock of parentDef.cubbySockets) {
            _v1.set(...sock.offset).applyQuaternion(parent.rootGroup.quaternion).add(parent.rootGroup.position);
            const d = _v1.distanceTo(hit.point);
            if (d < bestDist) {
              bestDist = d;
              bestWorld.copy(_v1);
            }
          }
          outPos.copy(bestWorld);
          rotOverride = parent.rootGroup.quaternion.clone();
          snappedTo = `${parentDef.name} Cubby`;
        } else if (parentDef.stackableTop) {
          // Snap flush onto top surface of stackable furniture with +0.004m anti-clip settle cushion
          outPos.set(hit.point.x, parent.rootGroup.position.y + parentDef.size[1] + 0.004, hit.point.z);
          if (this.gridStep > 0) {
            // Soft snap toward parent center when close
            if (Math.abs(outPos.x - parent.rootGroup.position.x) < 0.16) {
              outPos.x = parent.rootGroup.position.x;
            }
            if (Math.abs(outPos.z - parent.rootGroup.position.z) < 0.16) {
              outPos.z = parent.rootGroup.position.z;
            }
          }
          snappedTo = `Top of ${parentDef.name}`;
        } else {
          outPos.set(hit.point.x, 0, hit.point.z);
        }
      } else {
        // Floor intersection
        outPos.set(hit.point.x, 0, hit.point.z);
        if (this.gridStep > 0 && this.snapEnabled) {
          outPos.x = Math.round(outPos.x / this.gridStep) * this.gridStep;
          outPos.z = Math.round(outPos.z / this.gridStep) * this.gridStep;
          snappedTo = `Grid ${Math.round(this.gridStep * 100)}cm`;
        }
      }
    } else {
      this.raycaster.ray.intersectPlane(_rayPlane, outPos);
    }

    const insideRoom =
      Math.abs(outPos.x) <= Math.max(0.5, halfW) && Math.abs(outPos.z) <= Math.max(0.5, halfD);

    outPos.x = THREE.MathUtils.clamp(outPos.x, -halfW, halfW);
    outPos.z = THREE.MathUtils.clamp(outPos.z, -halfD, halfD);

    return { pos: outPos, valid: insideRoom, snappedTo, rotOverride };
  }

  // ---------------------------------------------------------------------------
  // PUBLIC CONTROLS FOR REACT UI
  // ---------------------------------------------------------------------------
  public setTitleDioramaMode(active: boolean): void {
    this.titleDioramaMode = active;
    if (this.ghostGroup) this.ghostGroup.visible = false;
    this.snapTickMesh.visible = false;
    if (active) {
      this.transformControls.detach();
    } else {
      this.setCameraMode('orbit');
      this.syncGizmoAttachment();
    }
  }

  public setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    this.fastenFirstId = null;
    if (this.ghostGroup) {
      this.ghostGroup.visible = mode === 'place' && !this.titleDioramaMode;
    }
    if (mode !== 'place') {
      this.snapTickMesh.visible = false;
    }
    if (mode === 'place' && this.selectedEntityId) {
      this.selectEntity(null);
      return;
    }
    this.emitHud();
  }

  public setSpawnMode(mode: SpawnMode): void {
    this.spawnMode = mode;
    this.rebuildGhostMesh();
    this.emitHud();
  }

  public setActiveCatalogItem(id: CatalogItemId, finishId?: FinishId): void {
    this.activeCatalogId = id;
    if (finishId) {
      this.activeFinishId = finishId;
    } else if (!CATALOG[id].allowedFinishes.includes(this.activeFinishId)) {
      this.activeFinishId = CATALOG[id].defaultFinish;
    }
    this.toolMode = 'place';
    if (this.selectedEntityId) {
      this.selectEntity(null);
    }
    this.rebuildGhostMesh();
    this.emitHud();
  }

  public setActiveFinish(finishId: FinishId): void {
    this.activeFinishId = finishId;
    if (this.toolMode === 'place') {
      this.rebuildGhostMesh();
    } else if (this.selectedEntityId) {
      this.repaintSelected(finishId);
    }
  }

  public setGridStep(step: number): void {
    this.gridStep = step;
    const dims = ROOM_DIMENSIONS[this.loftConfig.roomSize];
    this.rebuildGridOverlay(dims.width, dims.depth);
    this.syncGizmoSnap();
  }

  public setSnapEnabled(enabled: boolean): void {
    this.snapEnabled = enabled;
    this.syncGizmoSnap();
  }

  public setPhysicsPaused(paused: boolean): void {
    this.physicsPaused = paused;
    this.emitHud();
  }

  public setWalkInput(dir: 'forward' | 'backward' | 'left' | 'right', active: boolean): void {
    this.walkInput[dir] = active;
  }

  public clearWalkInput(): void {
    this.walkInput.forward = false;
    this.walkInput.backward = false;
    this.walkInput.left = false;
    this.walkInput.right = false;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode !== 'walk') {
      this.clearWalkInput();
    }
    if (mode === 'orbit') {
      this.controls.enabled = true;
      this.camTargetPos = new THREE.Vector3(5.2, 4.0, 5.4);
      this.camTargetLook = new THREE.Vector3(0, 0.72, -0.2);
    } else if (mode === 'top') {
      this.controls.enabled = true;
      this.camTargetPos = new THREE.Vector3(0.01, 9.6, 0.01);
      this.camTargetLook = new THREE.Vector3(0, 0, 0);
    } else {
      // Eye-level human walkthrough inside the loft (1.62m)
      this.controls.enabled = false;
      this.camTargetPos = null;
      this.camTargetLook = null;
      this.camera.position.set(0.3, 1.62, 2.5);
      this.walkYaw = 0;
      this.walkPitch = -0.08;
      this.updateWalkCameraOrientation();
      this.callbacks.onToast('Walk Mode: Use arrows or WASD to walk · Drag to look around');
    }
    this.syncGizmoAttachment();
  }

  private updateWalkCameraOrientation(): void {
    _e1.set(this.walkPitch, this.walkYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_e1);
  }

  // ---------------------------------------------------------------------------
  // INPUT & EVENTS
  // ---------------------------------------------------------------------------
  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    if (this.titleDioramaMode || this.cameraMode === 'walk') return;
    // Ignore right-button drag meant for OrbitControls panning
    if (Math.hypot(e.clientX - this.rightDownPos.x, e.clientY - this.rightDownPos.y) > 6) {
      return;
    }
    const hitEntity = this.raycastEntity(e.clientX, e.clientY);
    if (hitEntity) {
      if (hitEntity.assemblyState === 'flatpack_box') {
        this.unboxFlatPack(hitEntity.id);
        return;
      }
      if (this.toolMode !== 'select') {
        this.toolMode = 'select';
        this.fastenFirstId = null;
        if (this.ghostGroup) this.ghostGroup.visible = false;
        this.snapTickMesh.visible = false;
        this.callbacks.onToolModeSync?.('select');
      }
      this.selectEntity(hitEntity.id);
      this.audio.playMagneticSnap();
    } else if (this.selectedEntityId) {
      this.selectEntity(null);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.emitHud();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.emitHud();
  };

  private onWindowBlur = (): void => {
    this.heldKeys.clear();
    this.clearWalkInput();
    this.walkDragging = false;
    this.draggingEntityId = null;
    this.isGizmoDragging = false;
    this.gizmoSuppressClick = false;
    if (this.cameraMode !== 'walk') {
      this.controls.enabled = true;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.titleDioramaMode) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.heldKeys.add(e.code);

    if (e.code === 'KeyR') {
      this.rotateSelected(e.shiftKey ? 15 : 90);
    } else if (e.code === 'KeyQ') {
      this.rotateSelected(-45);
    } else if (e.code === 'KeyE') {
      this.rotateSelected(45);
    } else if (e.code === 'KeyG' && this.selectedEntityId && this.cameraMode !== 'walk') {
      this.setGizmoMode('translate');
    } else if (e.code === 'KeyT' && this.selectedEntityId && this.cameraMode !== 'walk') {
      this.setGizmoMode('rotate');
    } else if (e.code === 'KeyD' && this.selectedEntityId && this.cameraMode !== 'walk') {
      e.preventDefault();
      this.duplicateSelected(e.shiftKey);
    } else if (e.code === 'Space') {
      if (this.activeAssemblyId) {
        e.preventDefault();
        this.advanceActiveAssemblyStep();
      }
    } else if (e.code === 'Delete' || e.code === 'Backspace') {
      if (this.selectedEntityId) {
        this.deleteEntity(this.selectedEntityId);
      }
    } else if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      this.undo();
    } else if (e.code === 'Escape') {
      if (this.toolMode === 'delete' || this.toolMode === 'fasten') {
        this.setToolMode('select');
        this.callbacks.onToolModeSync?.('select');
      }
      this.selectEntity(null);
      this.fastenFirstId = null;
      this.emitHud();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.titleDioramaMode) return;

    if (this.cameraMode === 'walk' && this.walkDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.walkYaw -= dx * 0.0042;
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - dy * 0.0038, -1.1, 1.1);
      this.updateWalkCameraOrientation();
      return;
    }

    // Dragging an already-placed item in Select mode
    if (this.draggingEntityId) {
      const entity = this.entities.get(this.draggingEntityId);
      if (entity && entity.body) {
        const snap = this.computePlacementSnap(e.clientX, e.clientY, entity.id, entity.catalogId);
        entity.rootGroup.position.copy(snap.pos);
        if (snap.rotOverride) {
          entity.rootGroup.quaternion.copy(snap.rotOverride);
        }
        entity.body.position.set(snap.pos.x, snap.pos.y, snap.pos.z);
        entity.body.quaternion.set(
          entity.rootGroup.quaternion.x,
          entity.rootGroup.quaternion.y,
          entity.rootGroup.quaternion.z,
          entity.rootGroup.quaternion.w
        );
        entity.body.velocity.set(0, 0, 0);
        entity.body.angularVelocity.set(0, 0, 0);
        if (CATALOG[entity.catalogId].isLamp) this.syncPooledLampLights();
        this.markShadowDirty();
        this.updateJointBrackets();
      }
      return;
    }

    // Throttle placement ghost raycast (~30fps max)
    const now = performance.now();
    if (this.toolMode === 'place' && this.ghostGroup && now - this.lastHoverRaycast > 28) {
      this.lastHoverRaycast = now;
      const snap = this.computePlacementSnap(e.clientX, e.clientY);
      this.ghostPos.copy(snap.pos);
      this.ghostValid = snap.valid;
      this.ghostSnapLabel = snap.snappedTo;

      this.ghostGroup.visible = true;
      this.ghostGroup.position.copy(snap.pos);
      if (snap.rotOverride) {
        this.ghostGroup.quaternion.copy(snap.rotOverride);
      } else {
        this.ghostGroup.rotation.set(0, this.placementRotationY, 0);
      }

      const targetMat = snap.valid ? this.mats.ghostValidMat : this.mats.ghostInvalidMat;
      this.ghostGroup.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          (c as THREE.Mesh).material = targetMat;
        }
      });

      this.snapTickMesh.visible = Boolean(snap.snappedTo && snap.valid);
      this.snapTickMesh.position.set(snap.pos.x, snap.pos.y + 0.01, snap.pos.z);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.titleDioramaMode) return;
    if (e.button === 2) {
      this.rightDownPos = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0) return;
    if (this.isGizmoDragging || this.transformControls.axis !== null) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };

    if (this.cameraMode === 'walk') {
      this.walkDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }

    // Check if grabbing selected entity to move in Select mode
    if (this.toolMode === 'select') {
      const hitEntity = this.raycastEntity(e.clientX, e.clientY);
      if (hitEntity && hitEntity.assemblyState === 'assembled' && hitEntity.id === this.selectedEntityId) {
        this.pushUndoSnapshot();
        this.draggingEntityId = hitEntity.id;
        this.controls.enabled = false;
        this.dragOffset.set(0, 0, 0);
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.titleDioramaMode || e.button !== 0) return;
    if (this.gizmoSuppressClick) {
      this.gizmoSuppressClick = false;
      return;
    }
    if (this.isGizmoDragging || this.transformControls.axis !== null) return;

    if (this.cameraMode === 'walk') {
      this.walkDragging = false;
    }

    if (this.draggingEntityId) {
      const entity = this.entities.get(this.draggingEntityId);
      if (entity?.body) {
        entity.body.wakeUp();
      }
      this.draggingEntityId = null;
      this.wakePhysics(8);
      this.markShadowDirty();
      if (this.cameraMode !== 'walk') this.controls.enabled = true;
      this.audio.playWoodKnock(0.35);
      this.emitHud();
      return;
    }

    // Ignore drags meant for camera orbit
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    // 1. Always allow clicking a flat-pack box or active assembling kit directly!
    const hitEntity = this.raycastEntity(e.clientX, e.clientY);
    if (hitEntity && hitEntity.assemblyState === 'flatpack_box' && this.toolMode !== 'delete') {
      this.unboxFlatPack(hitEntity.id);
      return;
    }
    if (hitEntity && hitEntity.assemblyState === 'assembling' && this.toolMode !== 'delete') {
      this.advanceActiveAssemblyStep(hitEntity.id);
      return;
    }

    // 2. Dispatch by active tool
    if (this.toolMode === 'place') {
      const snap = this.computePlacementSnap(e.clientX, e.clientY);
      if (!snap.valid) {
        this.callbacks.onToast('Place inside the room floor', 'warning');
        return;
      }
      if (!this.canSpawnMore()) return;
      const quat = snap.rotOverride
        ? snap.rotOverride.clone()
        : new THREE.Quaternion().setFromAxisAngle(_up, this.placementRotationY);
      const state: AssemblyState = this.spawnMode === 'flatpack' ? 'flatpack_box' : 'assembled';
      const spawned = this.spawnItem(
        this.activeCatalogId,
        this.activeFinishId,
        snap.pos,
        quat,
        state,
        undefined,
        undefined,
        true
      );
      if (state === 'flatpack_box') {
        this.audio.playCardboardUnfold();
        this.selectEntity(spawned.id);
        this.callbacks.onToast(`${CATALOG[this.activeCatalogId].name} box ready — tap it to open & build!`);
      } else {
        this.audio.playMagneticSnap();
        this.emitBurst(snap.pos, 8, 0xdfc7a1);
      }
    } else if (this.toolMode === 'select') {
      this.selectEntity(hitEntity ? hitEntity.id : null);
    } else if (this.toolMode === 'delete') {
      if (hitEntity) {
        this.deleteEntity(hitEntity.id, true);
      }
    } else if (this.toolMode === 'fasten') {
      if (!hitEntity) {
        this.fastenFirstId = null;
        this.emitHud();
        return;
      }
      if (!this.fastenFirstId) {
        this.fastenFirstId = hitEntity.id;
        this.selectEntity(hitEntity.id);
        this.callbacks.onToast(`Picked ${CATALOG[hitEntity.catalogId].name} — now tap a nearby piece to bolt together`);
      } else if (this.fastenFirstId === hitEntity.id) {
        this.fastenFirstId = null;
        this.emitHud();
      } else {
        this.pushUndoSnapshot();
        this.createJoint(this.fastenFirstId, hitEntity.id);
        this.fastenFirstId = null;
        this.emitHud();
      }
    }
  };

  private raycastEntity(clientX: number, clientY: number): WorldEntity | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const roots: THREE.Object3D[] = [];
    this.entities.forEach((e) => roots.push(e.rootGroup));
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      if (h.object.userData.isAccent) continue;
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        if (cur.userData.entityId && this.entities.has(cur.userData.entityId)) {
          return this.entities.get(cur.userData.entityId)!;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // MAIN SIMULATION & DAMPED RENDER LOOP
  // ---------------------------------------------------------------------------
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Silent adaptive pixel-ratio governor on GPU (zero extra settings UI)
    if (!this.isSoftwareGl && rawDt > 0.001 && rawDt < 0.12) {
      const frameMs = rawDt * 1000;
      this.frameTimeEma = this.frameTimeEma * 0.92 + frameMs * 0.08;
      this.dprEvalAccum += rawDt;
      if (this.frameTimeEma > 28 && this.currentDpr > 1.0 && this.dprEvalAccum > 1.4) {
        this.currentDpr = this.currentDpr > 1.35 ? 1.25 : 1.0;
        this.renderer.setPixelRatio(this.currentDpr);
        this.dprEvalAccum = 0;
        this.dprRestoreAccum = 0;
      } else if (this.frameTimeEma < 13 && this.currentDpr < this.maxDpr) {
        this.dprRestoreAccum += rawDt;
        if (this.dprRestoreAccum > 3.2) {
          this.currentDpr = Math.min(this.maxDpr, this.currentDpr < 1.2 ? 1.25 : this.maxDpr);
          this.renderer.setPixelRatio(this.currentDpr);
          this.dprRestoreAccum = 0;
          this.dprEvalAccum = 0;
        }
      } else {
        this.dprRestoreAccum = 0;
      }
    }

    this.stepSimulation(dt, now * 0.001);

    // Demand-driven shadow pass: only re-render shadow map when geometry or lights changed
    if (this.shadowDirty && !this.isSoftwareGl && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepSimulation(dt: number, elapsedSec: number): void {
    // 1. Title screen gentle diorama camera orbit
    if (this.titleDioramaMode) {
      const angle = elapsedSec * 0.14 + 0.65;
      const radius = 6.2;
      this.camera.position.set(
        Math.sin(angle) * radius,
        3.4 + Math.sin(elapsedSec * 0.25) * 0.25,
        Math.cos(angle) * radius
      );
      this.camera.lookAt(0, 0.72, -0.35);
    } else if (this.cameraMode === 'walk') {
      // Smooth human eye-level WASD walkthrough
      const speed = (this.heldKeys.has('ShiftLeft') ? 3.2 : 1.9) * dt;
      _v1.set(0, 0, 0);
      const forward = _v2.set(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
      const right = _v3.set(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw));
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') || this.walkInput.forward) _v1.add(forward);
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') || this.walkInput.backward) _v1.sub(forward);
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') || this.walkInput.right) _v1.add(right);
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') || this.walkInput.left) _v1.sub(right);
      if (_v1.lengthSq() > 0.001) {
        _v1.normalize().multiplyScalar(speed);
        const dims = ROOM_DIMENSIONS[this.loftConfig.roomSize];
        this.camera.position.x = THREE.MathUtils.clamp(
          this.camera.position.x + _v1.x,
          -dims.width / 2 + 0.35,
          dims.width / 2 - 0.35
        );
        this.camera.position.z = THREE.MathUtils.clamp(
          this.camera.position.z + _v1.z,
          -dims.depth / 2 + 0.35,
          dims.depth / 2 - 0.35
        );
      }
      this.camera.position.y = 1.62;
    } else {
      // Smooth damped camera preset transitions
      if (this.camTargetPos && this.camTargetLook) {
        const alpha = 1 - Math.exp(-6.5 * dt);
        this.camera.position.lerp(this.camTargetPos, alpha);
        this.controls.target.lerp(this.camTargetLook, alpha);
        if (this.camera.position.distanceTo(this.camTargetPos) < 0.03) {
          this.camTargetPos = null;
          this.camTargetLook = null;
        }
      }
      this.controls.update();
    }

    // 2. Seismic wobble forces (zero per-frame allocations)
    if (this.seismicTimer > 0) {
      this.seismicTimer = Math.max(0, this.seismicTimer - dt);
      const waveX = Math.sin(elapsedSec * 19.0) * this.seismicStrength;
      const waveZ = Math.cos(elapsedSec * 15.5) * this.seismicStrength * 0.72;
      this.cameraShake = Math.max(this.cameraShake, this.seismicStrength * 0.015);
      this.wakePhysics(4);
      this.markShadowDirty();

      this.entities.forEach((e) => {
        if (e.body && e.body.mass > 0 && e.assemblyState === 'assembled') {
          e.body.wakeUp();
          _seismicForce.set(waveX * e.body.mass * 0.9, 0, waveZ * e.body.mass * 0.9);
          e.body.applyForce(_seismicForce, e.body.position);
        }
      });
    }

    // Apply decaying camera shake cleanly
    if (this.cameraShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.6;
      this.cameraShake *= Math.exp(-8 * dt);
    } else {
      this.cameraShake = 0;
    }

    // 3. Smart idle sleep: skip cannon-es stepping when all dynamic bodies are asleep
    let anyPhysicsActive = false;
    if (!this.physicsPaused) {
      if (
        this.physicsWakeFrames > 0 ||
        this.seismicTimer > 0 ||
        this.testCrates.length > 0 ||
        this.draggingEntityId !== null ||
        this.isGizmoDragging ||
        this.challengeVerification.status === 'testing'
      ) {
        anyPhysicsActive = true;
      } else {
        this.entities.forEach((e) => {
          if (
            !anyPhysicsActive &&
            e.body &&
            e.body.type === CANNON.Body.DYNAMIC &&
            e.body.sleepState !== CANNON.Body.SLEEPING
          ) {
            anyPhysicsActive = true;
          }
        });
      }

      if (this.physicsWakeFrames > 0) this.physicsWakeFrames--;
      if (anyPhysicsActive) {
        this.world.step(1 / 60, dt, 3);
      }
    }

    // 4. Sync entities, exploded-view damping, part assembly arcs & stability
    let maxTiltDeg = 0;
    let totalMotion = 0;
    let dynamicCount = 0;
    let anyShadowMover = false;
    let anyLampMoved = false;

    this.entities.forEach((e) => {
      if (anyPhysicsActive) {
        const isGizmoHeld = this.isGizmoDragging && e.id === this.selectedEntityId;
        if (e.body && e.id !== this.draggingEntityId && !isGizmoHeld && e.assemblyState !== 'assembling') {
          const isAwake = e.body.sleepState !== CANNON.Body.SLEEPING;
          if (isAwake || this.physicsWakeFrames > 0) {
            const dx = Math.abs(e.rootGroup.position.x - e.body.position.x);
            const dy = Math.abs(e.rootGroup.position.y - e.body.position.y);
            const dz = Math.abs(e.rootGroup.position.z - e.body.position.z);
            const dq = Math.abs(e.rootGroup.quaternion.w - e.body.quaternion.w) + Math.abs(e.rootGroup.quaternion.y - e.body.quaternion.y);
            if (dx + dy + dz + dq > 0.0005) {
              anyShadowMover = true;
              if (CATALOG[e.catalogId].isLamp) anyLampMoved = true;
            }
            e.rootGroup.position.set(e.body.position.x, e.body.position.y, e.body.position.z);
            e.rootGroup.quaternion.set(
              e.body.quaternion.x,
              e.body.quaternion.y,
              e.body.quaternion.z,
              e.body.quaternion.w
            );

            // Contact shadow fades smoothly as object lifts off ground
            const shadowMat = e.contactShadow.material as THREE.MeshBasicMaterial;
            const heightFade = THREE.MathUtils.clamp(1 - e.rootGroup.position.y * 1.4, 0, 1);
            shadowMat.opacity = (CATALOG[e.catalogId].isRug ? 0.18 : 0.48) * heightFade;
          }

          if (e.body.mass > 0 && e.assemblyState === 'assembled') {
            dynamicCount++;
            const speed = isAwake ? e.body.velocity.length() + e.body.angularVelocity.length() * 0.5 : 0;
            totalMotion += speed;
            // Measure upright tilt relative to world up
            _v1.set(0, 1, 0).applyQuaternion(e.rootGroup.quaternion);
            const tiltRad = Math.acos(THREE.MathUtils.clamp(_v1.y, -1, 1));
            const tiltDeg = THREE.MathUtils.radToDeg(tiltRad);
            if (tiltDeg > maxTiltDeg) maxTiltDeg = tiltDeg;
          }
        }
      }

      // Smooth damped Exploded-View inspection
      if (e.assemblyState === 'assembled' && Math.abs(e.explodeCurrent - e.explodeTarget) > 0.001) {
        anyShadowMover = true;
        e.explodeCurrent = THREE.MathUtils.damp(e.explodeCurrent, e.explodeTarget, 8, dt);
        e.modelGroup.children.forEach((part) => {
          const basePos = part.userData.assembledPos as THREE.Vector3 | undefined;
          const expOff = part.userData.explodedOffset as THREE.Vector3 | undefined;
          if (basePos && expOff) {
            part.position.copy(basePos).addScaledVector(expOff, e.explodeCurrent);
          }
        });
      }

      // Smooth flat-pack assembly part arc animations
      if (e.partAnims.length > 0) {
        anyShadowMover = true;
        for (let i = e.partAnims.length - 1; i >= 0; i--) {
          const anim = e.partAnims[i];
          anim.progress = Math.min(1, anim.progress + dt * 2.9);
          const ease = 1 - Math.pow(1 - anim.progress, 3);
          anim.partGroup.position.lerpVectors(anim.startPos, anim.endPos, ease);
          anim.partGroup.position.y += Math.sin(anim.progress * Math.PI) * 0.16;
          anim.partGroup.quaternion.slerpQuaternions(anim.startQuat, anim.endQuat, ease);
          if (anim.progress >= 1) {
            anim.partGroup.position.copy(anim.endPos);
            anim.partGroup.quaternion.copy(anim.endQuat);
            e.partAnims.splice(i, 1);
          }
        }
      }
    });

    // Sync dropped load-test crates
    for (const c of this.testCrates) {
      if (c.body.sleepState !== CANNON.Body.SLEEPING) {
        anyShadowMover = true;
      }
      c.mesh.position.set(c.body.position.x, c.body.position.y, c.body.position.z);
      c.mesh.quaternion.set(
        c.body.quaternion.x,
        c.body.quaternion.y,
        c.body.quaternion.z,
        c.body.quaternion.w
      );
    }

    if (anyLampMoved) this.syncPooledLampLights();
    if (anyShadowMover) this.markShadowDirty();

    // Update brass cam-lock brackets & selection box only when pieces are moving
    const sceneMoving = anyPhysicsActive || anyShadowMover || this.isGizmoDragging || this.draggingEntityId !== null;
    if (this.joints.size > 0 && sceneMoving) this.updateJointBrackets();
    if (this.selectionBox && sceneMoving) this.selectionBox.update();

    // Update animated Allen Key
    if (this.allenKeyTimer > 0) {
      this.allenKeyTimer -= dt;
      this.allenKeyGroup.position.copy(this.allenKeyAnchor);
      this.allenKeyGroup.rotation.y += dt * 16;
      if (this.allenKeyTimer <= 0) {
        this.allenKeyGroup.visible = false;
      }
    }

    // Update pooled particles
    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 4.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += dt * 5;
        p.mesh.rotation.y += dt * 4;
        const frac = Math.max(0, p.life / p.maxLife);
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = frac * 0.85;
        if (p.life <= 0) p.mesh.visible = false;
      }
    }

    // Compute live Stability % only when physics stepped
    if (anyPhysicsActive) {
      const avgMotion = dynamicCount > 0 ? totalMotion / dynamicCount : 0;
      const rawStability = 100 - maxTiltDeg * 1.45 - avgMotion * 16;
      this.stabilityPercent = Math.round(THREE.MathUtils.clamp(rawStability, 0, 100));
    }

    // Update Blueprint Challenge Verification countdown
    if (this.activeChallenge && this.challengeVerification.status === 'testing') {
      this.challengeVerification.elapsed += dt;
      this.challengeVerification.stabilityPercent = this.stabilityPercent;
      this.challengeVerification.maxTiltDeg = Math.max(
        this.challengeVerification.maxTiltDeg,
        Math.round(maxTiltDeg)
      );

      // Fail if structure topples (>38° tilt) or bridge test crate hits floor inside chasm
      let failedReason: string | undefined;
      if (maxTiltDeg > 38) {
        failedReason = 'Structure tipped past 38° — add Cam-Lock joints or widen the base!';
      } else if (this.activeChallenge.id === 'lack_bridge' && this.testCrates.length > 0) {
        const crate = this.testCrates[this.testCrates.length - 1];
        if (crate.mesh.position.y < 0.24) {
          failedReason = 'The 15kg load crate fell onto the chasm floor!';
        }
      }

      if (failedReason) {
        this.challengeVerification.status = 'failed';
        this.challengeVerification.failReason = failedReason;
        this.audio.playFailThud();
        this.emitChallengeUpdate(true);
      } else if (this.challengeVerification.elapsed >= this.challengeVerification.duration) {
        this.challengeVerification.status = 'passed';
        this.challengeVerification.starsEarned =
          this.challengeVerification.maxTiltDeg <= 6 ? 3 : this.challengeVerification.maxTiltDeg <= 16 ? 2 : 1;
        this.audio.playSuccessChord();
        this.emitChallengeUpdate(true);
      }
    }

    // Project 60fps screen-space anchor for FloatingEditWidget (zero DOM reflows, zero allocations)
    if (this.callbacks.onWidgetAnchor) {
      const sel =
        !this.titleDioramaMode && this.cameraMode !== 'walk' && this.selectedEntityId
          ? this.entities.get(this.selectedEntityId)
          : null;
      if (sel && sel.assemblyState === 'assembled') {
        const def = CATALOG[sel.catalogId];
        _v1.copy(sel.rootGroup.position);
        _v1.y += def.size[1] + 0.24;
        _v1.project(this.camera);
        const visible = _v1.z >= -1 && _v1.z <= 1;
        const sx = (_v1.x * 0.5 + 0.5) * this.viewportW;
        const sy = (-_v1.y * 0.5 + 0.5) * this.viewportH;
        if (
          visible !== this.lastAnchorVisible ||
          Math.abs(sx - this.lastAnchorX) >= 0.4 ||
          Math.abs(sy - this.lastAnchorY) >= 0.4
        ) {
          this.lastAnchorVisible = visible;
          this.lastAnchorX = sx;
          this.lastAnchorY = sy;
          this.callbacks.onWidgetAnchor(sx, sy, visible);
        }
      } else if (this.lastAnchorVisible) {
        this.lastAnchorVisible = false;
        this.lastAnchorX = -9999;
        this.lastAnchorY = -9999;
        this.callbacks.onWidgetAnchor(0, 0, false);
      }
    }

    // Diff-gated periodic HUD refresh (~8Hz max, 0Hz when settled/idle)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum > 0.12) {
      this.hudEmitAccum = 0;
      this.emitHud();
      if (this.activeChallenge) {
        this.emitChallengeUpdate();
      }
    }
  }

  private buildHudSnapshot(): EngineHudSnapshot {
    let activeAssembly: ActiveAssemblyInfo | null = null;
    if (this.activeAssemblyId && this.entities.has(this.activeAssemblyId)) {
      const e = this.entities.get(this.activeAssemblyId)!;
      if (e.assemblyState !== 'assembled') {
        const def = CATALOG[e.catalogId];
        activeAssembly = {
          entityId: e.id,
          catalogId: e.catalogId,
          itemName: def.name,
          state: e.assemblyState,
          completedSteps: e.completedSteps,
          totalSteps: def.assemblySteps.length,
          currentStep: def.assemblySteps[e.completedSteps] ?? null,
        };
      }
    } else if (this.selectedEntityId && this.entities.has(this.selectedEntityId)) {
      const sel = this.entities.get(this.selectedEntityId)!;
      if (sel.assemblyState === 'flatpack_box') {
        const def = CATALOG[sel.catalogId];
        activeAssembly = {
          entityId: sel.id,
          catalogId: sel.catalogId,
          itemName: def.name,
          state: 'flatpack_box',
          completedSteps: 0,
          totalSteps: def.assemblySteps.length,
          currentStep: def.assemblySteps[0] ?? null,
        };
      }
    }

    let selectedItem: SelectedEntityInfo | null = null;
    if (this.selectedEntityId && this.entities.has(this.selectedEntityId)) {
      const sel = this.entities.get(this.selectedEntityId)!;
      const def = CATALOG[sel.catalogId];
      let jCount = 0;
      this.joints.forEach((j) => {
        if (j.itemAId === sel.id || j.itemBId === sel.id) jCount++;
      });
      _e1.setFromQuaternion(sel.rootGroup.quaternion, 'YXZ');
      const rawDeg = Math.round(THREE.MathUtils.radToDeg(_e1.y));
      const rotationYDeg = ((rawDeg % 360) + 360) % 360;
      selectedItem = {
        id: sel.id,
        catalogId: sel.catalogId,
        name: def.name,
        finishId: sel.finishId,
        assemblyState: sel.assemblyState,
        mass: def.mass,
        size: def.size,
        elevationCm: Math.max(0, Math.round(sel.rootGroup.position.y * 100)),
        rotationYDeg,
        stackableTop: Boolean(def.stackableTop),
        explodeFactor: sel.explodeTarget,
        jointCount: jCount,
      };
    }

    const activeDef = CATALOG[this.activeCatalogId];
    const hoverMetric: HoverMetricInfo = {
      visible: !this.titleDioramaMode && this.toolMode === 'place' && Boolean(this.ghostGroup?.visible),
      name: activeDef.name,
      dimensionsCm: `${Math.round(activeDef.size[0] * 100)}×${Math.round(activeDef.size[2] * 100)}×${Math.round(activeDef.size[1] * 100)} cm`,
      elevationCm: Math.max(0, Math.round(this.ghostPos.y * 100)),
      massKg: activeDef.mass,
      snappedTo: this.ghostSnapLabel,
      valid: this.ghostValid,
    };

    return {
      itemCount: this.entities.size,
      jointCount: this.joints.size,
      physicsPaused: this.physicsPaused,
      stabilityPercent: this.stabilityPercent,
      hasPreTestSnapshot: Boolean(this.preTestSnapshot),
      canUndo: this.undoStack.length > 0,
      activeAssembly,
      selectedItem,
      gizmoMode: this.gizmoMode,
      fastenFirstId: this.fastenFirstId,
      hoverMetric,
      flatPackCompletedCount: this.flatPackCompletedCount,
      stressTestActive: this.seismicTimer > 0 || this.testCrates.length > 0,
      contextLost: this.contextLost,
    };
  }

  private emitHud(force = false): void {
    const snap = this.buildHudSnapshot();
    const aa = snap.activeAssembly;
    const si = snap.selectedItem;
    const hm = snap.hoverMetric;
    const sig =
      `${snap.itemCount}|${snap.jointCount}|${snap.physicsPaused ? 1 : 0}|${snap.stabilityPercent}|` +
      `${snap.hasPreTestSnapshot ? 1 : 0}|${snap.canUndo ? 1 : 0}|${snap.gizmoMode}|${snap.fastenFirstId ?? ''}|` +
      `${snap.flatPackCompletedCount}|${snap.stressTestActive ? 1 : 0}|${snap.contextLost ? 1 : 0}|` +
      `${aa ? `${aa.entityId}:${aa.state}:${aa.completedSteps}` : ''}|` +
      `${si ? `${si.id}:${si.finishId}:${si.assemblyState}:${si.elevationCm}:${si.rotationYDeg}:${si.explodeFactor.toFixed(2)}:${si.jointCount}` : ''}|` +
      `${hm.visible ? `${hm.name}:${hm.elevationCm}:${hm.snappedTo ?? ''}:${hm.valid ? 1 : 0}` : '0'}`;
    if (!force && sig === this.lastHudSignature) return;
    this.lastHudSignature = sig;
    this.callbacks.onHudUpdate(snap);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.viewportW = w;
    this.viewportH = h;
    this.lastAnchorX = -9999;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);

    this.clearTestCrates();
    this.entities.forEach((e) => this.disposeEntityResources(e));
    this.entities.clear();

    this.transformControls.detach();
    this.scene.remove(this.transformControls.getHelper());
    this.transformControls.dispose();
    this.controls.dispose();
    this.mats.dispose();
    disposeSharedGeometryCache();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom);
    }
  }
}

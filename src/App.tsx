import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Compass,
  Eye,
  Footprints,
  Home,
  Map as MapIcon,
  Play,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BrickeaEngine } from './brickea/BrickeaEngine';
import {
  BLUEPRINT_CHALLENGES,
  DEFAULT_LOFT,
  deleteSavedBuild,
  loadChallengeStars,
  loadSavedBuilds,
  saveBuildToStorage,
  saveChallengeStar,
  SHOWROOM_PRESETS,
} from './brickea/challenges';
import {
  CameraMode,
  CatalogItemId,
  ChallengeDef,
  ChallengeRequirement,
  ChallengeVerificationState,
  DockTab,
  EngineHudSnapshot,
  FinishId,
  GameMode,
  GameScreen,
  LoftConfig,
  SavedBuild,
  SpawnMode,
  ToolMode,
} from './brickea/types';
import { AssemblyManualCard } from './components/AssemblyManualCard';
import { BottomControlDock } from './components/BottomControlDock';
import { ChallengePickerModal, ChallengeResultModal } from './components/ChallengeModal';
import { ConfirmDialog, ConfirmDialogRequest } from './components/ConfirmDialog';
import { FloatingEditWidget } from './components/FloatingEditWidget';
import { TitleScreen } from './components/TitleScreen';
import { WalkPad } from './components/WalkPad';

const INITIAL_HUD: EngineHudSnapshot = {
  itemCount: 0,
  jointCount: 0,
  physicsPaused: false,
  stabilityPercent: 100,
  hasPreTestSnapshot: false,
  canUndo: false,
  activeAssembly: null,
  selectedItem: null,
  gizmoMode: 'translate',
  fastenFirstId: null,
  hoverMetric: {
    visible: false,
    name: 'KALLAX',
    dimensionsCm: '77×39×77 cm',
    elevationCm: 0,
    massKg: 14,
    snappedTo: null,
    valid: true,
  },
  flatPackCompletedCount: 0,
  stressTestActive: false,
  contextLost: false,
};

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BrickeaEngine | null>(null);
  const widgetAnchorRef = useRef<HTMLDivElement | null>(null);

  const [screen, setScreen] = useState<GameScreen>('title');
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>('sandbox');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('catalog');
  const [toolMode, setToolMode] = useState<ToolMode>('place');
  const [spawnMode, setSpawnMode] = useState<SpawnMode>('quick');
  const [activeCatalogId, setActiveCatalogId] = useState<CatalogItemId>('kallax');
  const [activeFinishId, setActiveFinishId] = useState<FinishId>('birch');
  const [gridStep, setGridStep] = useState<number>(0.25);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [loftConfig, setLoftConfig] = useState<LoftConfig>(DEFAULT_LOFT);
  const [muted, setMuted] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmDialogRequest | null>(null);

  const [hud, setHud] = useState<EngineHudSnapshot>(INITIAL_HUD);
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() => loadSavedBuilds());
  const [starsMap, setStarsMap] = useState<Record<string, number>>(() => loadChallengeStars());

  // Challenge state
  const [challengePickerOpen, setChallengePickerOpen] = useState(false);
  const [activeChallenge, setActiveChallenge] = useState<ChallengeDef | null>(null);
  const [challengeReqs, setChallengeReqs] = useState<ChallengeRequirement[]>([]);
  const [challengeVerif, setChallengeVerif] = useState<ChallengeVerificationState>({
    status: 'building',
    elapsed: 0,
    duration: 3,
    stabilityPercent: 100,
    maxTiltDeg: 0,
    starsEarned: 0,
  });
  const [resultDismissed, setResultDismissed] = useState(false);

  // Toast message
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'warning' } | null>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'warning' = 'info') => {
    setToast({ text, tone });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Store activeChallengeId in ref for engine callback
  const activeChallengeRef = useRef<ChallengeDef | null>(null);
  activeChallengeRef.current = activeChallenge;

  // Mount Three.js + cannon-es engine once inside isolated stable ref container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new BrickeaEngine(host, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onChallengeUpdate: (reqs, verif) => {
        setChallengeReqs(reqs);
        setChallengeVerif(verif);
        if (verif.status === 'passed' && activeChallengeRef.current) {
          const updated = saveChallengeStar(activeChallengeRef.current.id, verif.starsEarned);
          setStarsMap(updated);
          setResultDismissed(false);
        } else if (verif.status === 'failed') {
          setResultDismissed(false);
        }
      },
      onToast: (msg, tone) => showToast(msg, tone),
      onToolModeSync: (mode) => setToolMode(mode),
      onWidgetAnchor: (x, y, visible) => {
        const el = widgetAnchorRef.current;
        if (!el) return;
        if (!visible) {
          el.style.opacity = '0';
          return;
        }
        const padX = Math.min(230, window.innerWidth * 0.46);
        const cx = Math.max(padX, Math.min(window.innerWidth - padX, x));
        const cy = Math.max(96, Math.min(window.innerHeight - 215, y));
        el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
      },
    });

    engineRef.current = engine;
    engine.loadSnapshot(SHOWROOM_PRESETS.stockholm.snapshot, true);
    engine.setTitleDioramaMode(true);

    return () => {
      window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Global keyboard shortcut for H (Hide Dock)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'playing' || confirmRequest) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, confirmRequest]);

  const enterSandbox = useCallback(() => {
    setScreen('playing');
    setHasActiveSession(true);
    setGameMode('sandbox');
    setChallengePickerOpen(false);
    setActiveChallenge(null);
    engineRef.current?.clearChallenge();
    engineRef.current?.setTitleDioramaMode(false);
    setCameraMode('orbit');
  }, []);

  const launchChallenge = useCallback((challenge: ChallengeDef) => {
    setScreen('playing');
    setHasActiveSession(true);
    setGameMode('challenge');
    setActiveChallenge(challenge);
    setLoftConfig({ ...challenge.loft });
    setChallengePickerOpen(false);
    setResultDismissed(false);
    setCameraMode('orbit');
    engineRef.current?.setTitleDioramaMode(false);
    engineRef.current?.loadChallenge(challenge);
    if (challenge.recommendedItems[0]) {
      setActiveCatalogId(challenge.recommendedItems[0]);
    }
    setToolMode('place');
    setActiveTab('catalog');
  }, []);

  const startChallenge = useCallback(
    (challenge: ChallengeDef) => {
      if (screen === 'playing' && gameMode === 'sandbox' && hud.itemCount > 0 && hud.canUndo) {
        setChallengePickerOpen(false);
        setConfirmRequest({
          title: `Start "${challenge.title}"?`,
          message:
            'This sets up the challenge room. Save your current room first if you want to keep it.',
          confirmLabel: 'Start Challenge',
          tone: 'primary',
          onConfirm: () => launchChallenge(challenge),
        });
        return;
      }
      launchChallenge(challenge);
    },
    [screen, gameMode, hud.itemCount, hud.canUndo, launchChallenge]
  );

  const handleSelectCatalogItem = useCallback((id: CatalogItemId) => {
    setActiveCatalogId(id);
    setToolMode('place');
    engineRef.current?.setActiveCatalogItem(id);
  }, []);

  const handleSelectFinish = useCallback((id: FinishId) => {
    setActiveFinishId(id);
    engineRef.current?.setActiveFinish(id);
  }, []);

  const handleToolModeChange = useCallback((mode: ToolMode) => {
    setToolMode(mode);
    engineRef.current?.setToolMode(mode);
  }, []);

  const handleSpawnModeChange = useCallback((mode: SpawnMode) => {
    setSpawnMode(mode);
    engineRef.current?.setSpawnMode(mode);
  }, []);

  const handleLoftChange = useCallback((patch: Partial<LoftConfig>) => {
    setLoftConfig((prev) => {
      const next = { ...prev, ...patch };
      if (Object.keys(patch).length === 1 && patch.lightingMood) {
        engineRef.current?.applyLightingMood(patch.lightingMood);
      } else {
        engineRef.current?.rebuildLoft(next);
      }
      return next;
    });
  }, []);

  const handleCameraMode = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.audio.setMuted(next);
      return next;
    });
  }, []);

  const handleRequestLoadPreset = useCallback(
    (pk: 'stockholm' | 'architect' | 'empty') => {
      const preset = SHOWROOM_PRESETS[pk];
      const apply = () => {
        setLoftConfig({ ...preset.snapshot.loft });
        engineRef.current?.loadSnapshotWithUndo(preset.snapshot);
        showToast(
          pk === 'empty' ? 'Room cleared — tap Undo to bring it back' : `Loaded ${preset.name}`,
          'success'
        );
      };

      if (hud.itemCount === 0 && pk !== 'empty') {
        apply();
        return;
      }

      setConfirmRequest({
        title: pk === 'empty' ? 'Clear the whole room?' : `Switch to ${preset.name}?`,
        message:
          pk === 'empty'
            ? 'All furniture in this room will be removed. You can still tap Undo if you change your mind.'
            : 'This replaces the current room layout. You can still tap Undo anytime.',
        confirmLabel: pk === 'empty' ? 'Clear Room' : 'Load Room',
        tone: pk === 'empty' ? 'danger' : 'primary',
        onConfirm: apply,
      });
    },
    [hud.itemCount, showToast]
  );

  const handleRequestLoadSavedBuild = useCallback(
    (build: SavedBuild) => {
      const apply = () => {
        setLoftConfig({ ...build.snapshot.loft });
        engineRef.current?.loadSnapshotWithUndo(build.snapshot);
        showToast(`Opened "${build.name}"`, 'success');
      };

      if (hud.itemCount === 0) {
        apply();
        return;
      }

      setConfirmRequest({
        title: `Open "${build.name}"?`,
        message: 'This replaces the current room. You can still tap Undo anytime.',
        confirmLabel: 'Open Room',
        tone: 'primary',
        onConfirm: apply,
      });
    },
    [hud.itemCount, showToast]
  );

  const handleRequestDeleteSavedBuild = useCallback(
    (build: SavedBuild) => {
      setConfirmRequest({
        title: `Delete "${build.name}"?`,
        message: 'This saved room will be permanently removed from your saved list.',
        confirmLabel: 'Delete Save',
        tone: 'danger',
        onConfirm: () => {
          setSavedBuilds(deleteSavedBuild(build.id));
          showToast(`Deleted "${build.name}"`);
        },
      });
    },
    [showToast]
  );

  const totalStars = Object.values(starsMap).reduce((a, b) => a + b, 0);
  const maxStars = BLUEPRINT_CHALLENGES.length * 3;
  const allReqsMet = challengeReqs.length > 0 && challengeReqs.every((r) => r.met);
  const currentChallengeIdx = activeChallenge
    ? BLUEPRINT_CHALLENGES.findIndex((c) => c.id === activeChallenge.id)
    : -1;

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none">
      {/* Isolated WebGL canvas host — crosshair cursor when Remove Mode is active */}
      <div
        ref={canvasHostRef}
        className={`fixed inset-0 w-full h-full z-0 ${
          screen === 'playing' && toolMode === 'delete' ? 'cursor-crosshair' : ''
        }`}
      />

      {/* WebGL Context Lost Graceful Recovery Notice */}
      {hud.contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4F2EC] p-6">
          <div className="max-w-md bg-white border border-[#1C1F24]/15 rounded-xl p-6 text-center shadow-lg">
            <h2 className="font-display font-bold text-lg text-[#1C1F24]">3D View Paused</h2>
            <p className="text-sm text-[#5C626B] mt-2">
              Waiting for graphics to come back. Your room is safe.
            </p>
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {screen === 'title' && (
        <TitleScreen
          totalStars={totalStars}
          maxStars={maxStars}
          hasActiveSession={hasActiveSession}
          disabled={challengePickerOpen || Boolean(confirmRequest)}
          onEnterSandbox={enterSandbox}
          onOpenChallenges={() => setChallengePickerOpen(true)}
        />
      )}

      {/* ACTIVE GAME HUD (Pointer-pass wrapper, >85% viewport unobstructed) */}
      {screen === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* TOP BAR CORNERS */}
          <div className="flex items-start justify-between p-4 gap-4">
            {/* TOP-LEFT: Brand/Status + Challenge Checklist + Flat-Pack Instruction Card */}
            <div className="flex flex-col gap-2.5 max-w-[320px]">
              <div className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2 bg-[#F9F8F4]/95 border border-[#1C1F24]/12 rounded-xl shadow-sm w-fit">
                <button
                  onClick={() => {
                    setScreen('title');
                    engineRef.current?.setTitleDioramaMode(true);
                  }}
                  className="inline-flex items-center gap-2 hover:opacity-80 cursor-pointer whitespace-nowrap"
                  title="Back to Menu (Your room stays safe)"
                >
                  <svg width="20" height="20" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                    <polygon points="14,2 25,8.5 14,15 3,8.5" fill="#E5A00D" />
                    <polygon points="3,8.5 14,15 14,26 3,19.5" fill="#0058A3" />
                    <polygon points="25,8.5 25,19.5 14,26 14,15" fill="#00437D" />
                  </svg>
                  <span className="font-display font-extrabold text-xs tracking-tight text-[#1C1F24]">
                    BRICKEA
                  </span>
                </button>
                <span className="text-[#1C1F24]/25" aria-hidden="true">·</span>
                <span className="text-xs font-mono text-[#5C626B] tabular-nums whitespace-nowrap">
                  {hud.itemCount} pcs · {hud.jointCount} bolts · {hud.stabilityPercent}%
                </span>
              </div>

              {/* Build Challenge Compact Objective Card */}
              {gameMode === 'challenge' && activeChallenge && !dockCollapsed && (
                <div className="pointer-events-auto bg-[#F9F8F4]/96 border border-[#1C1F24]/14 rounded-xl p-3.5 shadow-md">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-display font-bold text-xs text-[#1C1F24]">
                      {activeChallenge.number}. {activeChallenge.title}
                    </span>
                    <button
                      onClick={() => setChallengePickerOpen(true)}
                      className="text-xs font-semibold text-[#0058A3] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Switch
                    </button>
                  </div>

                  <div className="space-y-1.5 mb-3">
                    {challengeReqs.map((req) => (
                      <div key={req.id} className="flex items-center gap-1.5 text-xs">
                        {req.met ? (
                          <CheckCircle2 className="w-4 h-4 text-[#1B8755] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#1C1F24]/30 shrink-0" />
                        )}
                        <span className={req.met ? 'text-[#1B8755] font-medium' : 'text-[#434952]'}>
                          {req.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {challengeVerif.status === 'testing' ? (
                    <div className="px-3 py-2.5 rounded-lg bg-[#0058A3] text-white text-xs font-mono flex items-center justify-between tabular-nums">
                      <span>Testing...</span>
                      <span>
                        {Math.max(0, challengeVerif.duration - challengeVerif.elapsed).toFixed(1)}s · {challengeVerif.stabilityPercent}%
                      </span>
                    </div>
                  ) : (
                    <button
                      onClick={() => engineRef.current?.startChallengeVerification()}
                      className={`w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        allReqsMet
                          ? 'bg-[#1B8755] hover:bg-[#156D44] text-white'
                          : 'bg-[#EAE7DF] hover:bg-[#DFDBD0] text-[#434952]'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Test My Build</span>
                    </button>
                  )}
                </div>
              )}

              {/* Flat-Pack Instruction Card */}
              {hud.activeAssembly && (
                <AssemblyManualCard
                  info={hud.activeAssembly}
                  onUnbox={() => engineRef.current?.unboxFlatPack(hud.activeAssembly!.entityId)}
                  onNextStep={() => engineRef.current?.advanceActiveAssemblyStep(hud.activeAssembly!.entityId)}
                  onQuickFinish={() => engineRef.current?.quickFinishActiveAssembly()}
                />
              )}
            </div>

            {/* TOP-CENTER: Unmistakable Remove Mode Banner OR Live Placement Readout */}
            {toolMode === 'delete' ? (
              <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-xl bg-[#C93B2B] text-white shadow-lg border border-[#A12C1F]">
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold whitespace-nowrap">
                  Remove Mode — Tap any piece to remove it
                </span>
                <button
                  onClick={() => handleToolModeChange('select')}
                  className="min-h-[32px] px-3 py-1 rounded-lg bg-white text-[#C93B2B] hover:bg-[#F9F8F4] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            ) : (
              hud.hoverMetric.visible &&
              !dockCollapsed && (
                <div className="hidden lg:flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#1C1F24]/90 text-[#F7F6F2] text-xs font-mono tabular-nums shadow-sm">
                  <span className="font-semibold text-[#F2C12E]">{hud.hoverMetric.name}</span>
                  <span className="opacity-40" aria-hidden="true">·</span>
                  <span>{hud.hoverMetric.dimensionsCm}</span>
                  <span className="opacity-40" aria-hidden="true">·</span>
                  <span>Height {hud.hoverMetric.elevationCm}cm</span>
                  {hud.hoverMetric.snappedTo && (
                    <>
                      <span className="opacity-40" aria-hidden="true">·</span>
                      <span className="text-[#8AC4FF]">{hud.hoverMetric.snappedTo}</span>
                    </>
                  )}
                </div>
              )
            )}

            {/* TOP-RIGHT: Camera Switcher, Challenges, Audio Mute */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-0.5 p-1 bg-[#F9F8F4]/95 border border-[#1C1F24]/12 rounded-xl shadow-sm">
                {(
                  [
                    { id: 'orbit', label: 'Look', icon: Eye },
                    { id: 'top', label: 'Top', icon: MapIcon },
                    { id: 'walk', label: 'Walk', icon: Footprints },
                  ] as { id: CameraMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => handleCameraMode(id)}
                    className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      cameraMode === id
                        ? 'bg-[#0058A3] text-white'
                        : 'text-[#5C626B] hover:text-[#1C1F24]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setChallengePickerOpen(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F9F8F4]/95 hover:bg-white border border-[#1C1F24]/12 text-xs font-semibold text-[#1C1F24] shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-[#0058A3]" />
                <span className="hidden md:inline">Challenges</span>
              </button>

              {gameMode === 'challenge' && (
                <button
                  onClick={enterSandbox}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F9F8F4]/95 hover:bg-white border border-[#1C1F24]/12 text-xs font-semibold text-[#1C1F24] shadow-sm cursor-pointer whitespace-nowrap"
                  title="Switch to Free Build Mode"
                >
                  <Home className="w-4 h-4 text-[#5C626B]" />
                  <span className="hidden md:inline">Free Build</span>
                </button>
              )}

              <button
                onClick={handleToggleMute}
                className="w-[42px] h-[42px] inline-flex items-center justify-center rounded-xl bg-[#F9F8F4]/95 hover:bg-white border border-[#1C1F24]/12 text-[#1C1F24] shadow-sm cursor-pointer"
                aria-label={muted ? 'Turn sound on' : 'Mute sound'}
                title={muted ? 'Turn sound on' : 'Mute sound'}
              >
                {muted ? <VolumeX className="w-4 h-4 text-[#C93B2B]" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Subtle Transient Toast */}
          {toast && (
            <div className="fixed top-18 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
              <div
                className={`px-4 py-2 rounded-lg text-xs font-semibold shadow-md border ${
                  toast.tone === 'success'
                    ? 'bg-[#1B8755] text-white border-[#146B43]'
                    : toast.tone === 'warning'
                    ? 'bg-[#C93B2B] text-white border-[#A12C1F]'
                    : 'bg-[#1C1F24]/92 text-[#F7F6F2] border-[#1C1F24]'
                }`}
              >
                {toast.text}
              </div>
            </div>
          )}

          {/* On-Screen Touch Walk Pad (shown strictly in Walk mode) */}
          {cameraMode === 'walk' && (
            <WalkPad
              onWalkInput={(dir, active) => engineRef.current?.setWalkInput(dir, active)}
              onExitWalk={() => handleCameraMode('orbit')}
            />
          )}

          {/* 3D-Anchored Compact Floating Editing Widget (stays available even when dock is hidden) */}
          {cameraMode !== 'walk' &&
            hud.selectedItem &&
            hud.selectedItem.assemblyState === 'assembled' && (
              <FloatingEditWidget
                anchorRef={widgetAnchorRef}
                item={hud.selectedItem}
                gizmoMode={hud.gizmoMode}
                onGizmoModeChange={(mode) => engineRef.current?.setGizmoMode(mode)}
                onRotate90={() => engineRef.current?.rotateSelected(90)}
                onDuplicate={() => engineRef.current?.duplicateSelected(false)}
                onStackCopy={() => engineRef.current?.duplicateSelected(true)}
                onDropToSurface={() => engineRef.current?.dropSelectedToSurface()}
                onDelete={() => {
                  if (hud.selectedItem) engineRef.current?.deleteEntity(hud.selectedItem.id);
                }}
                onClose={() => engineRef.current?.selectEntity(null)}
              />
            )}

          {/* UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK */}
          <BottomControlDock
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((c) => !c)}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            toolMode={toolMode}
            onToolModeChange={handleToolModeChange}
            spawnMode={spawnMode}
            onSpawnModeChange={handleSpawnModeChange}
            activeCatalogId={activeCatalogId}
            onSelectCatalogItem={handleSelectCatalogItem}
            activeFinishId={activeFinishId}
            onSelectFinish={handleSelectFinish}
            gridStep={gridStep}
            onGridStepChange={(s) => {
              setGridStep(s);
              engineRef.current?.setGridStep(s);
            }}
            snapEnabled={snapEnabled}
            onSnapToggle={() => {
              setSnapEnabled((prev) => {
                const next = !prev;
                engineRef.current?.setSnapEnabled(next);
                return next;
              });
            }}
            loftConfig={loftConfig}
            onLoftChange={handleLoftChange}
            hud={hud}
            savedBuilds={savedBuilds}
            recommendedItems={activeChallenge?.recommendedItems}
            onRotate={() => engineRef.current?.rotateSelected(90)}
            onUndo={() => engineRef.current?.undo()}
            onExplodeChange={(v) => engineRef.current?.setSelectedExplode(v)}
            onDisassembleSelected={() => engineRef.current?.disassembleSelected()}
            onUnboltSelected={() => engineRef.current?.unboltSelectedJoints()}
            onDeleteSelected={() => {
              if (hud.selectedItem) engineRef.current?.deleteEntity(hud.selectedItem.id);
            }}
            onTogglePhysics={() => engineRef.current?.setPhysicsPaused(!hud.physicsPaused)}
            onDropCrate={() => engineRef.current?.dropTestCrate()}
            onSeismicShake={(lvl) => engineRef.current?.triggerSeismicShake(lvl)}
            onRestoreSnapshot={() => engineRef.current?.restorePreTestSnapshot()}
            onLoadPreset={handleRequestLoadPreset}
            onSaveBuild={(name) => {
              const snap = engineRef.current?.captureSnapshot();
              if (!snap) return;
              const next = saveBuildToStorage(name, snap);
              setSavedBuilds(next);
              showToast(`Saved "${next[0].name}"!`, 'success');
            }}
            onLoadSavedBuild={handleRequestLoadSavedBuild}
            onDeleteSavedBuild={handleRequestDeleteSavedBuild}
          />
        </div>
      )}

      {/* BUILD CHALLENGE PICKER MODAL */}
      {challengePickerOpen && (
        <ChallengePickerModal
          starsMap={starsMap}
          activeChallengeId={activeChallenge?.id ?? null}
          onSelectChallenge={startChallenge}
          onEnterSandbox={enterSandbox}
          onClose={() => setChallengePickerOpen(false)}
        />
      )}

      {/* CHALLENGE RESULT MODAL */}
      {activeChallenge && !resultDismissed && (
        <ChallengeResultModal
          challenge={activeChallenge}
          verification={challengeVerif}
          hasNextChallenge={currentChallengeIdx >= 0 && currentChallengeIdx < BLUEPRINT_CHALLENGES.length - 1}
          onNextChallenge={() => {
            const next = BLUEPRINT_CHALLENGES[currentChallengeIdx + 1];
            if (next) launchChallenge(next);
          }}
          onRestoreAndRetry={() => {
            setResultDismissed(true);
            engineRef.current?.restorePreTestSnapshot();
          }}
          onDismiss={() => setResultDismissed(true)}
        />
      )}

      {/* CHILD-PROOF CONFIRMATION DIALOG */}
      <ConfirmDialog request={confirmRequest} onCancel={() => setConfirmRequest(null)} />
    </div>
  );
}

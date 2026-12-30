import React, { useState } from 'react';
import {
  Activity,
  Box,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Grid,
  Layers,
  Link2,
  Magnet,
  MousePointer,
  Package,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Sliders,
  Trash2,
  Undo2,
  Weight,
  Wrench,
} from 'lucide-react';
import { CATALOG, CATALOG_LIST, FINISH_LIST, ROOM_DIMENSIONS } from '../brickea/catalog';
import {
  CatalogItemId,
  DockTab,
  EngineHudSnapshot,
  FinishId,
  FloorFinishId,
  LightingMoodId,
  LoftConfig,
  RoomSizeId,
  SavedBuild,
  SpawnMode,
  ToolMode,
  WallColorId,
} from '../brickea/types';

interface BottomControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
  spawnMode: SpawnMode;
  onSpawnModeChange: (mode: SpawnMode) => void;
  activeCatalogId: CatalogItemId;
  onSelectCatalogItem: (id: CatalogItemId) => void;
  activeFinishId: FinishId;
  onSelectFinish: (id: FinishId) => void;
  gridStep: number;
  onGridStepChange: (step: number) => void;
  snapEnabled: boolean;
  onSnapToggle: () => void;
  loftConfig: LoftConfig;
  onLoftChange: (patch: Partial<LoftConfig>) => void;
  hud: EngineHudSnapshot;
  savedBuilds: SavedBuild[];
  recommendedItems?: CatalogItemId[];
  onRotate: () => void;
  onUndo: () => void;
  onExplodeChange: (val: number) => void;
  onDisassembleSelected: () => void;
  onUnboltSelected: () => void;
  onDeleteSelected: () => void;
  onTogglePhysics: () => void;
  onDropCrate: () => void;
  onSeismicShake: (level: 1 | 2) => void;
  onRestoreSnapshot: () => void;
  onLoadPreset: (presetKey: 'stockholm' | 'architect' | 'empty') => void;
  onSaveBuild: (name: string) => void;
  onLoadSavedBuild: (build: SavedBuild) => void;
  onDeleteSavedBuild: (build: SavedBuild) => void;
}

const ProductGlyph: React.FC<{ id: CatalogItemId }> = ({ id }) => {
  switch (id) {
    case 'kallax':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="4" y="4" width="20" height="20" rx="1.5" />
          <line x1="14" y1="4" x2="14" y2="24" />
          <line x1="4" y1="14" x2="24" y2="14" />
        </svg>
      );
    case 'drona':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="6" y="7" width="16" height="15" rx="1.5" />
          <path d="M11 14 H17" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'billy':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="7" y="3" width="14" height="22" rx="1" />
          <line x1="7" y1="8.5" x2="21" y2="8.5" />
          <line x1="7" y1="14" x2="21" y2="14" />
          <line x1="7" y1="19.5" x2="21" y2="19.5" />
        </svg>
      );
    case 'lack_coffee':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="9" width="22" height="3.5" rx="0.8" />
          <line x1="5.5" y1="12.5" x2="5.5" y2="22" />
          <line x1="22.5" y1="12.5" x2="22.5" y2="22" />
          <line x1="6" y1="18" x2="22" y2="18" />
        </svg>
      );
    case 'lack_side':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="6" y="8" width="16" height="3.5" rx="0.8" />
          <line x1="8" y1="11.5" x2="8" y2="22" />
          <line x1="20" y1="11.5" x2="20" y2="22" />
        </svg>
      );
    case 'poang':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M7 22 H20 C22 22 22 15 19 14 H11 L8 6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 17 H20" strokeLinecap="round" />
        </svg>
      );
    case 'alex':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="8" y="4" width="12" height="20" rx="1" />
          <line x1="8" y1="8.5" x2="20" y2="8.5" />
          <line x1="8" y1="13" x2="20" y2="13" />
          <line x1="8" y1="18.5" x2="20" y2="18.5" />
        </svg>
      );
    case 'linnmon':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="12" width="22" height="4" rx="1" />
          <line x1="6" y1="16" x2="6" y2="18.5" />
          <line x1="22" y1="16" x2="22" y2="18.5" />
        </svg>
      );
    case 'raskog':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M8 22 V6 C8 4.5 20 4.5 20 6 V22" />
          <line x1="8" y1="10" x2="20" y2="10" />
          <line x1="8" y1="15" x2="20" y2="15" />
          <line x1="8" y1="20" x2="20" y2="20" />
        </svg>
      );
    case 'fado':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="14" cy="13" r="7.5" />
          <rect x="10.5" y="20.5" width="7" height="3" rx="0.8" />
        </svg>
      );
    case 'fejka':
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M10 17 H18 L17 24 H11 Z" />
          <path d="M14 17 V9 M14 13 L9 8 M14 12 L19 7" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="4" y="8" width="20" height="12" rx="1" />
          <path d="M9 14 L14 10.5 L19 14 L14 17.5 Z" />
        </svg>
      );
  }
};

const PRESET_LABELS: Record<'stockholm' | 'architect' | 'empty', string> = {
  stockholm: 'Stockholm Loft',
  architect: 'Work Studio',
  empty: 'Clear Room',
};

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  activeTab,
  onTabChange,
  toolMode,
  onToolModeChange,
  spawnMode,
  onSpawnModeChange,
  activeCatalogId,
  onSelectCatalogItem,
  activeFinishId,
  onSelectFinish,
  gridStep,
  onGridStepChange,
  snapEnabled,
  onSnapToggle,
  loftConfig,
  onLoftChange,
  hud,
  savedBuilds,
  recommendedItems,
  onRotate,
  onUndo,
  onExplodeChange,
  onDisassembleSelected,
  onUnboltSelected,
  onDeleteSelected,
  onTogglePhysics,
  onDropCrate,
  onSeismicShake,
  onRestoreSnapshot,
  onLoadPreset,
  onSaveBuild,
  onLoadSavedBuild,
  onDeleteSavedBuild,
}) => {
  const [saveName, setSaveName] = useState('');
  const [showSaves, setShowSaves] = useState(false);

  const activeDef = CATALOG[activeCatalogId];
  const visibleFinishes =
    toolMode === 'select' && hud.selectedItem
      ? CATALOG[hud.selectedItem.catalogId].allowedFinishes
      : activeDef.allowedFinishes;
  const currentFinish =
    toolMode === 'select' && hud.selectedItem ? hud.selectedItem.finishId : activeFinishId;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(980px,96vw)] flex flex-col items-center pointer-events-none">
      {/* Collapse / Expand Handle */}
      <button
        onClick={onToggleCollapse}
        className="pointer-events-auto min-h-[30px] inline-flex items-center gap-1.5 px-4 py-1 rounded-t-lg bg-[#F9F8F4]/95 border border-b-0 border-[#1C1F24]/14 text-xs font-semibold text-[#5C626B] hover:text-[#1C1F24] transition-colors cursor-pointer whitespace-nowrap"
        title="Show or hide dock (H)"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {/* Main Dock Body — solid high-legibility paper surface */}
      <div
        className={`pointer-events-auto w-full bg-[#F9F8F4]/96 border border-[#1C1F24]/14 rounded-xl shadow-xl transition-transform duration-200 ease-out ${
          collapsed
            ? 'translate-y-[125%] pointer-events-none opacity-0 h-0 overflow-hidden border-0 p-0'
            : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Top Row: Always-Visible Build | Edit Switch + Section Tabs + Quick Turn & Undo */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[#1C1F24]/10">
          <div className="flex flex-wrap items-center gap-2">
            {/* Always-Visible All-Ages Build | Edit Switch */}
            <div className="flex items-center gap-0.5 bg-[#1C1F24]/8 p-0.5 rounded-lg">
              <button
                onClick={() => onToolModeChange('place')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolMode === 'place'
                    ? 'bg-[#0058A3] text-white shadow-xs'
                    : 'text-[#434952] hover:text-[#1C1F24]'
                }`}
                title="Tap floor or furniture to place pieces"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Build</span>
              </button>
              <button
                onClick={() => onToolModeChange('select')}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  toolMode === 'select'
                    ? 'bg-[#0058A3] text-white shadow-xs'
                    : 'text-[#434952] hover:text-[#1C1F24]'
                }`}
                title="Tap any piece to move, turn, copy, or stack"
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>

            <div className="w-px h-6 bg-[#1C1F24]/12 hidden sm:block" aria-hidden="true" />

            {/* Dock Section Tabs */}
            <div className="flex items-center gap-0.5 bg-[#EAE7DF] p-0.5 rounded-lg">
              {(
                [
                  { id: 'catalog', label: 'Furniture', icon: Box },
                  { id: 'tools', label: 'Tools', icon: Wrench },
                  { id: 'physics', label: 'Test Lab', icon: Activity },
                  { id: 'loft', label: 'Room & Saves', icon: Layers },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => onTabChange(id)}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === id
                      ? 'bg-white text-[#1C1F24] shadow-xs'
                      : 'text-[#5C626B] hover:text-[#1C1F24]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right side quick tools always reachable */}
          <div className="flex items-center gap-1.5">
            {activeTab === 'catalog' && (
              <div className="flex items-center gap-0.5 bg-[#EAE7DF] p-0.5 rounded-lg">
                <button
                  onClick={() => onSpawnModeChange('quick')}
                  className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    spawnMode === 'quick' ? 'bg-[#0058A3] text-white' : 'text-[#5C626B] hover:text-[#1C1F24]'
                  }`}
                  title="Place ready-to-use furniture immediately"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ready-Made</span>
                </button>
                <button
                  onClick={() => onSpawnModeChange('flatpack')}
                  className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    spawnMode === 'flatpack' ? 'bg-[#E5A00D] text-[#1C1F24]' : 'text-[#5C626B] hover:text-[#1C1F24]'
                  }`}
                  title="Drop a cardboard box and build piece by piece"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Build Box</span>
                </button>
              </div>
            )}

            <button
              onClick={onRotate}
              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-xs font-semibold text-[#1C1F24] cursor-pointer whitespace-nowrap shrink-0"
              title="Turn 90° (R)"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Turn</span>
            </button>
            <button
              onClick={onUndo}
              disabled={!hud.canUndo}
              className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] disabled:opacity-40 text-xs font-semibold text-[#1C1F24] cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              title="Undo last step (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="px-3.5 py-2.5">
          {/* 1. FURNITURE CATALOG TAB */}
          {activeTab === 'catalog' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {CATALOG_LIST.map((item) => {
                  const isSelected = toolMode === 'place' && activeCatalogId === item.id;
                  const isRecommended = recommendedItems?.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectCatalogItem(item.id)}
                      className={`group flex flex-col items-start min-w-[106px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-[#0058A3] text-white border-[#0058A3]'
                          : isRecommended
                          ? 'bg-[#FFFDF5] text-[#1C1F24] border-[#E5A00D]/80 hover:border-[#0058A3]'
                          : 'bg-white text-[#1C1F24] border-[#1C1F24]/10 hover:border-[#0058A3]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className={isSelected ? 'text-white' : 'text-[#0058A3]'}>
                          <ProductGlyph id={item.id} />
                        </span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isSelected ? 'text-white/80' : 'text-[#5C626B]'
                          }`}
                        >
                          {item.mass}kg
                        </span>
                      </div>
                      <span className="font-display text-xs font-bold leading-tight whitespace-nowrap">
                        {item.name}
                      </span>
                      <span
                        className={`text-[10px] truncate w-full mt-0.5 ${
                          isSelected ? 'text-white/85' : 'text-[#5C626B]'
                        }`}
                      >
                        {item.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Touch-friendly 28px color swatches + item spec line */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1C1F24]/8">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#5C626B] whitespace-nowrap">Color:</span>
                  <div className="flex items-center gap-1.5">
                    {FINISH_LIST.filter((f) => visibleFinishes.includes(f.id)).map((f) => {
                      const active = currentFinish === f.id;
                      return (
                        <button
                          key={f.id}
                          onClick={() => onSelectFinish(f.id)}
                          title={f.name}
                          aria-label={f.name}
                          className={`w-7 h-7 rounded-md border transition-transform cursor-pointer ${
                            active
                              ? 'scale-105 ring-2 ring-[#0058A3] ring-offset-1 border-[#1C1F24]/30'
                              : 'border-[#1C1F24]/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: f.hex }}
                        />
                      );
                    })}
                  </div>
                  <span className="text-xs text-[#5C626B] hidden sm:inline">
                    {FINISH_LIST.find((f) => f.id === currentFinish)?.name}
                  </span>
                </div>

                <div className="text-xs text-[#5C626B] font-mono tabular-nums">
                  {activeDef.name} · {Math.round(activeDef.size[0] * 100)}×{Math.round(activeDef.size[2] * 100)}cm · {activeDef.assemblySteps.length} parts
                </div>
              </div>
            </div>
          )}

          {/* 2. TOOLS TAB */}
          {activeTab === 'tools' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'place', label: 'Build', icon: Plus },
                      { id: 'select', label: 'Edit', icon: MousePointer },
                      { id: 'fasten', label: 'Bolt Together', icon: Link2 },
                      { id: 'delete', label: 'Remove', icon: Trash2 },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      onClick={() => onToolModeChange(id)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        toolMode === id
                          ? id === 'delete'
                            ? 'bg-[#C93B2B] text-white border-[#C93B2B]'
                            : id === 'fasten'
                            ? 'bg-[#E5A00D] text-[#1C1F24] border-[#E5A00D]'
                            : 'bg-[#0058A3] text-white border-[#0058A3]'
                          : 'bg-white text-[#1C1F24] border-[#1C1F24]/12 hover:border-[#0058A3]/50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Grid & Magnet Snap toggles */}
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAE7DF] text-xs font-medium text-[#1C1F24]">
                    <Grid className="w-3.5 h-3.5 text-[#5C626B]" />
                    {[
                      { val: 0.25, label: '25cm' },
                      { val: 0.5, label: '50cm' },
                      { val: 0, label: 'Free' },
                    ].map((g) => (
                      <button
                        key={g.val}
                        onClick={() => onGridStepChange(g.val)}
                        className={`min-h-[30px] px-2.5 py-0.5 rounded font-mono text-xs cursor-pointer ${
                          gridStep === g.val ? 'bg-white text-[#0058A3] font-semibold' : 'text-[#5C626B]'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={onSnapToggle}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                      snapEnabled
                        ? 'bg-[#0058A3]/10 text-[#0058A3] border-[#0058A3]/30'
                        : 'bg-white text-[#5C626B] border-[#1C1F24]/12'
                    }`}
                  >
                    <Magnet className="w-3.5 h-3.5" />
                    <span>Snap {snapEnabled ? 'On' : 'Off'}</span>
                  </button>
                </div>
              </div>

              {/* Selected Piece Controls (Color + Peek Inside + Unbolt + Take Apart) */}
              {hud.selectedItem ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1C1F24]/10">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-display font-bold text-[#1C1F24]">{hud.selectedItem.name}</span>
                    <span className="text-[#1C1F24]/30" aria-hidden="true">·</span>
                    <span className="font-mono text-xs text-[#5C626B] tabular-nums">
                      Height {hud.selectedItem.elevationCm}cm · {hud.selectedItem.jointCount} bolts
                    </span>
                  </div>

                  {hud.selectedItem.assemblyState === 'assembled' && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1.5" title="Change color">
                        {FINISH_LIST.filter((f) => visibleFinishes.includes(f.id)).map((f) => (
                          <button
                            key={f.id}
                            onClick={() => onSelectFinish(f.id)}
                            title={f.name}
                            aria-label={`Color ${f.name}`}
                            className={`w-7 h-7 rounded-md border cursor-pointer ${
                              currentFinish === f.id
                                ? 'ring-2 ring-[#0058A3] ring-offset-1 border-[#1C1F24]/40'
                                : 'border-[#1C1F24]/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: f.hex }}
                          />
                        ))}
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-[#1C1F24]">
                        <Sliders className="w-3.5 h-3.5 text-[#0058A3]" />
                        <span className="whitespace-nowrap font-semibold">Peek Inside</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={hud.selectedItem.explodeFactor}
                          onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                          className="brickea-slider w-24"
                        />
                      </label>
                      {hud.selectedItem.jointCount > 0 && (
                        <button
                          onClick={onUnboltSelected}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#E5A00D]/20 hover:bg-[#E5A00D]/35 text-xs font-semibold text-[#1C1F24] cursor-pointer whitespace-nowrap"
                        >
                          Unbolt ({hud.selectedItem.jointCount})
                        </button>
                      )}
                      <button
                        onClick={onDisassembleSelected}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-xs font-semibold text-[#1C1F24] cursor-pointer whitespace-nowrap"
                      >
                        Take Apart
                      </button>
                      <button
                        onClick={onDeleteSelected}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#C93B2B]/10 hover:bg-[#C93B2B]/20 text-xs font-semibold text-[#C93B2B] cursor-pointer whitespace-nowrap"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-[#5C626B] pt-1.5 border-t border-[#1C1F24]/8">
                  {toolMode === 'fasten'
                    ? hud.fastenFirstId
                      ? 'Now tap a second nearby piece to bolt them together!'
                      : 'Tap two touching pieces to bolt them together so towers stay strong.'
                    : 'Tip: Switch to Edit (or right-click any piece) to move, lift, turn, copy, or recolor it.'}
                </div>
              )}
            </div>
          )}

          {/* 3. TEST LAB TAB */}
          {activeTab === 'physics' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onTogglePhysics}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                    hud.physicsPaused
                      ? 'bg-[#E5A00D] text-[#1C1F24] border-[#E5A00D]'
                      : 'bg-white text-[#1C1F24] border-[#1C1F24]/15 hover:border-[#0058A3]'
                  }`}
                >
                  {hud.physicsPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{hud.physicsPaused ? 'Start Gravity' : 'Pause Gravity'}</span>
                </button>

                <button
                  onClick={onDropCrate}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1C1F24] hover:bg-[#31363F] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Weight className="w-3.5 h-3.5 text-[#E5A00D]" />
                  <span>Drop Heavy Box</span>
                </button>

                <button
                  onClick={() => onSeismicShake(1)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-[#1C1F24] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5 text-[#0058A3]" />
                  <span>Gentle Shake</span>
                </button>

                <button
                  onClick={() => onSeismicShake(2)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#C93B2B]/12 hover:bg-[#C93B2B]/20 text-[#C93B2B] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Big Shake</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-xs font-mono text-[#5C626B] tabular-nums">
                  Steady{' '}
                  <span
                    className={`font-bold ${
                      hud.stabilityPercent >= 80
                        ? 'text-[#1B8755]'
                        : hud.stabilityPercent >= 50
                        ? 'text-[#B57B00]'
                        : 'text-[#C93B2B]'
                    }`}
                  >
                    {hud.stabilityPercent}%
                  </span>
                </div>

                <button
                  onClick={onRestoreSnapshot}
                  disabled={!hud.hasPreTestSnapshot}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0058A3] hover:bg-[#00437D] disabled:opacity-35 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset After Test</span>
                </button>
              </div>
            </div>
          )}

          {/* 4. ROOM & SAVES TAB */}
          {activeTab === 'loft' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Room Size */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#5C626B]">Room:</span>
                  {(['studio', 'loft', 'showroom'] as RoomSizeId[]).map((sz) => (
                    <button
                      key={sz}
                      onClick={() => onLoftChange({ roomSize: sz })}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        loftConfig.roomSize === sz
                          ? 'bg-[#0058A3] text-white'
                          : 'bg-[#EAE7DF] text-[#1C1F24] hover:bg-[#DFDBD0]'
                      }`}
                    >
                      {ROOM_DIMENSIONS[sz].label}
                    </button>
                  ))}
                </div>

                {/* Floor Material */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#5C626B]">Floor:</span>
                  {(
                    [
                      { id: 'nordic_oak', label: 'Oak' },
                      { id: 'herringbone', label: 'Birch' },
                      { id: 'concrete', label: 'Stone' },
                      { id: 'terrazzo', label: 'Terrazzo' },
                    ] as { id: FloorFinishId; label: string }[]
                  ).map((fl) => (
                    <button
                      key={fl.id}
                      onClick={() => onLoftChange({ floorFinish: fl.id })}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        loftConfig.floorFinish === fl.id
                          ? 'bg-[#1C1F24] text-white'
                          : 'bg-[#EAE7DF] text-[#1C1F24] hover:bg-[#DFDBD0]'
                      }`}
                    >
                      {fl.label}
                    </button>
                  ))}
                </div>

                {/* Lighting Mood */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#5C626B]">Light:</span>
                  {(
                    [
                      { id: 'morning', label: 'Morning' },
                      { id: 'golden', label: 'Sunset' },
                      { id: 'evening', label: 'Cozy Night' },
                    ] as { id: LightingMoodId; label: string }[]
                  ).map((lm) => (
                    <button
                      key={lm.id}
                      onClick={() => onLoftChange({ lightingMood: lm.id })}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        loftConfig.lightingMood === lm.id
                          ? 'bg-[#E5A00D] text-[#1C1F24]'
                          : 'bg-[#EAE7DF] text-[#1C1F24] hover:bg-[#DFDBD0]'
                      }`}
                    >
                      {lm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Wall colors + Starter Rooms + Local Save/Load */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1C1F24]/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#5C626B]">Walls:</span>
                  {(
                    [
                      { id: 'gallery_white', hex: '#F2F0EA', label: 'White' },
                      { id: 'warm_greige', hex: '#DFD9CE', label: 'Warm Sand' },
                      { id: 'mist_blue', hex: '#CFDCE5', label: 'Sky Blue' },
                      { id: 'sage_plaster', hex: '#D1DCCF', label: 'Soft Green' },
                    ] as { id: WallColorId; hex: string; label: string }[]
                  ).map((wc) => (
                    <button
                      key={wc.id}
                      onClick={() => onLoftChange({ wallColor: wc.id })}
                      title={wc.label}
                      aria-label={`Wall color ${wc.label}`}
                      className={`w-7 h-7 rounded-md border cursor-pointer ${
                        loftConfig.wallColor === wc.id
                          ? 'ring-2 ring-[#0058A3] ring-offset-1 border-[#1C1F24]/40'
                          : 'border-[#1C1F24]/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: wc.hex }}
                    />
                  ))}

                  <span className="text-[#1C1F24]/20 mx-1" aria-hidden="true">|</span>
                  <span className="text-xs font-semibold text-[#5C626B]">Rooms:</span>
                  {(['stockholm', 'architect', 'empty'] as const).map((pk) => (
                    <button
                      key={pk}
                      onClick={() => onLoadPreset(pk)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        pk === 'empty'
                          ? 'bg-[#C93B2B]/8 border-[#C93B2B]/25 text-[#C93B2B] hover:bg-[#C93B2B]/15'
                          : 'bg-white border-[#1C1F24]/12 hover:border-[#0058A3] text-[#1C1F24]'
                      }`}
                    >
                      {PRESET_LABELS[pk]}
                    </button>
                  ))}
                </div>

                {/* Save to localStorage + Drawer toggle */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    placeholder="Room name..."
                    className="w-32 min-h-[36px] px-2.5 py-1 rounded-md bg-white border border-[#1C1F24]/15 text-xs text-[#1C1F24] focus:outline-none focus:border-[#0058A3]"
                  />
                  <button
                    onClick={() => {
                      onSaveBuild(saveName);
                      setSaveName('');
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#0058A3] hover:bg-[#00437D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                  <button
                    onClick={() => setShowSaves((s) => !s)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#EAE7DF] hover:bg-[#DFDBD0] text-[#1C1F24] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Saved ({savedBuilds.length})</span>
                  </button>
                </div>
              </div>

              {showSaves && (
                <div className="pt-2 border-t border-[#1C1F24]/10 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                  {savedBuilds.length === 0 ? (
                    <span className="text-xs text-[#5C626B]">No saved rooms yet. Type a name and tap Save.</span>
                  ) : (
                    savedBuilds.map((b) => (
                      <div
                        key={b.id}
                        className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-lg bg-white border border-[#1C1F24]/12 shrink-0"
                      >
                        <button
                          onClick={() => onLoadSavedBuild(b)}
                          className="min-h-[32px] text-xs font-semibold text-[#0058A3] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {b.name}
                        </button>
                        <span className="text-[11px] font-mono text-[#5C626B] tabular-nums">
                          {b.itemCount} pcs
                        </span>
                        <button
                          onClick={() => onDeleteSavedBuild(b)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-[#5C626B] hover:text-[#C93B2B] hover:bg-[#C93B2B]/10 cursor-pointer ml-1"
                          title={`Delete ${b.name}`}
                          aria-label={`Delete saved room ${b.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

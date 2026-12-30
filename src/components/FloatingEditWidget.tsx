import React from 'react';
import {
  ArrowDownToLine,
  Copy,
  Layers,
  Move,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { CATALOG } from '../brickea/catalog';
import { GizmoMode, SelectedEntityInfo } from '../brickea/types';

interface FloatingEditWidgetProps {
  anchorRef: React.RefObject<HTMLDivElement | null>;
  item: SelectedEntityInfo;
  gizmoMode: GizmoMode;
  onGizmoModeChange: (mode: GizmoMode) => void;
  onRotate90: () => void;
  onDuplicate: () => void;
  onStackCopy: () => void;
  onDropToSurface: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export const FloatingEditWidget: React.FC<FloatingEditWidgetProps> = ({
  anchorRef,
  item,
  gizmoMode,
  onGizmoModeChange,
  onRotate90,
  onDuplicate,
  onStackCopy,
  onDropToSurface,
  onDelete,
  onClose,
}) => {
  const isRug = Boolean(CATALOG[item.catalogId].isRug);

  return (
    <div
      ref={anchorRef}
      style={{ opacity: 0, transform: 'translate3d(-9999px, -9999px, 0)' }}
      className="fixed top-0 left-0 z-30 pointer-events-none will-change-transform transition-opacity duration-100"
    >
      <div className="pointer-events-auto bg-[#F9F8F4]/96 border border-[#1C1F24]/15 rounded-xl shadow-lg px-3 py-2 text-[#1C1F24]">
        {/* Header readout row */}
        <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-[#1C1F24]/10">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="font-display font-bold text-xs text-[#1C1F24]">
              {item.name}
            </span>
            <span className="text-[#1C1F24]/25" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-[#5C626B] tabular-nums">
              Height {item.elevationCm}cm · {item.rotationYDeg}°
            </span>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#5C626B] hover:text-[#1C1F24] hover:bg-[#EAE7DF] transition-colors cursor-pointer"
            title="Done editing (Esc)"
            aria-label="Close editing bar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Touch-friendly single-line action row */}
        <div className="flex items-center gap-1.5">
          {/* Segmented Move / Turn Gizmo Mode */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EAE7DF]">
            <button
              onClick={() => onGizmoModeChange('translate')}
              className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                gizmoMode === 'translate'
                  ? 'bg-[#0058A3] text-white'
                  : 'text-[#434952] hover:text-[#1C1F24]'
              }`}
              title="Move & Lift Handles (G)"
            >
              <Move className="w-3.5 h-3.5" />
              <span>Move</span>
            </button>
            <button
              onClick={() => onGizmoModeChange('rotate')}
              className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                gizmoMode === 'rotate'
                  ? 'bg-[#0058A3] text-white'
                  : 'text-[#434952] hover:text-[#1C1F24]'
              }`}
              title="Turn Handle (T)"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Turn</span>
            </button>
          </div>

          <div className="w-px h-6 bg-[#1C1F24]/12 mx-0.5" aria-hidden="true" />

          <button
            onClick={onRotate90}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-xs font-semibold text-[#1C1F24] transition-colors cursor-pointer whitespace-nowrap"
            title="Turn 90° (R)"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>90°</span>
          </button>

          <button
            onClick={onDuplicate}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-xs font-semibold text-[#1C1F24] transition-colors cursor-pointer whitespace-nowrap"
            title="Copy Beside (D)"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>

          {item.stackableTop && (
            <button
              onClick={onStackCopy}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0058A3]/12 hover:bg-[#0058A3]/20 text-xs font-semibold text-[#0058A3] transition-colors cursor-pointer whitespace-nowrap"
              title="Stack Copy On Top (Shift+D)"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Stack</span>
            </button>
          )}

          {!isRug && (
            <button
              onClick={onDropToSurface}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-xs font-semibold text-[#1C1F24] transition-colors cursor-pointer whitespace-nowrap"
              title="Settle onto Floor or Furniture Below"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>Drop</span>
            </button>
          )}

          <button
            onClick={onDelete}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg bg-[#C93B2B]/10 hover:bg-[#C93B2B] text-[#C93B2B] hover:text-white transition-colors cursor-pointer"
            title="Remove Piece (Del)"
            aria-label="Remove selected piece"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

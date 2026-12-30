import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye } from 'lucide-react';

type WalkDir = 'forward' | 'backward' | 'left' | 'right';

interface WalkPadProps {
  onWalkInput: (dir: WalkDir, active: boolean) => void;
  onExitWalk: () => void;
}

export const WalkPad: React.FC<WalkPadProps> = ({ onWalkInput, onExitWalk }) => {
  const bindHold = (dir: WalkDir) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onWalkInput(dir, true);
    },
    onPointerUp: () => onWalkInput(dir, false),
    onPointerLeave: () => onWalkInput(dir, false),
    onPointerCancel: () => onWalkInput(dir, false),
  });

  const btnClass =
    'w-11 h-11 rounded-lg bg-white hover:bg-[#EAE7DF] active:bg-[#0058A3] active:text-white border border-[#1C1F24]/14 flex items-center justify-center text-[#1C1F24] transition-colors cursor-pointer touch-none select-none';

  return (
    <div className="fixed right-4 bottom-48 sm:bottom-44 z-30 pointer-events-auto bg-[#F9F8F4]/95 border border-[#1C1F24]/14 rounded-xl p-2.5 shadow-lg flex flex-col items-center gap-2">
      <div className="grid grid-cols-3 gap-1.5">
        <div />
        <button {...bindHold('forward')} className={btnClass} aria-label="Walk forward" title="Walk Forward (W)">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button {...bindHold('left')} className={btnClass} aria-label="Walk left" title="Walk Left (A)">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button {...bindHold('backward')} className={btnClass} aria-label="Walk backward" title="Walk Backward (S)">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button {...bindHold('right')} className={btnClass} aria-label="Walk right" title="Walk Right (D)">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      <button
        onClick={onExitWalk}
        className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0058A3] hover:bg-[#00437D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
      >
        <Eye className="w-3.5 h-3.5" />
        <span>Exit Walk</span>
      </button>
    </div>
  );
};

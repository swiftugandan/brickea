import React from 'react';
import { FastForward, PackageOpen, Wrench } from 'lucide-react';
import { ActiveAssemblyInfo, HardwareType } from '../brickea/types';

interface AssemblyManualCardProps {
  info: ActiveAssemblyInfo;
  onUnbox: () => void;
  onNextStep: () => void;
  onQuickFinish: () => void;
}

const HARDWARE_LABELS: Record<HardwareType, string> = {
  dowel: 'Wood Peg',
  cam_lock: 'Cam-Lock',
  allen_bolt: 'Bolt',
  clip: 'Snap Clip',
};

const ManualIllustration: React.FC<{ state: 'flatpack_box' | 'assembling'; hardware?: HardwareType }> = ({
  state,
  hardware,
}) => {
  if (state === 'flatpack_box') {
    return (
      <svg viewBox="0 0 120 72" className="w-28 h-16 shrink-0" fill="none" aria-hidden="true">
        <polygon points="18,44 60,26 102,44 60,62" fill="#EFEAE0" stroke="#1C1F24" strokeWidth="1.6" />
        <polygon points="18,44 60,62 60,68 18,50" fill="#DDD5C5" stroke="#1C1F24" strokeWidth="1.5" />
        <polygon points="102,44 60,62 60,68 102,50" fill="#CFC4B0" stroke="#1C1F24" strokeWidth="1.5" />
        <line x1="39" y1="35" x2="81" y2="53" stroke="#0058A3" strokeWidth="1.6" strokeDasharray="3 2" />
        <path d="M60 36 V12 M53 19 L60 11 L67 19" stroke="#0058A3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 72" className="w-28 h-16 shrink-0" fill="none" aria-hidden="true">
      <polygon points="16,46 58,28 96,44 54,62" fill="#F4F2EC" stroke="#1C1F24" strokeWidth="1.5" />
      <polygon points="36,16 72,30 72,42 36,28" fill="#E6EEF7" stroke="#0058A3" strokeWidth="1.5" strokeDasharray="3 2" />
      <path d="M54 24 V44 M49 39 L54 45 L59 39" stroke="#0058A3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {hardware === 'allen_bolt' || hardware === 'cam_lock' ? (
        <g stroke="#1C1F24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M90 14 H108 V34" />
          <path d="M84 22 C84 16 96 16 96 22" stroke="#E5A00D" strokeWidth="1.6" />
        </g>
      ) : (
        <g>
          <rect x="92" y="16" width="8" height="20" rx="3" fill="#DFC7A1" stroke="#1C1F24" strokeWidth="1.5" />
          <line x1="92" y1="22" x2="100" y2="22" stroke="#1C1F24" strokeWidth="1" />
          <line x1="92" y1="28" x2="100" y2="28" stroke="#1C1F24" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
};

export const AssemblyManualCard: React.FC<AssemblyManualCardProps> = ({
  info,
  onUnbox,
  onNextStep,
  onQuickFinish,
}) => {
  const stepNum = Math.min(info.completedSteps + 1, info.totalSteps);

  return (
    <div className="pointer-events-auto w-[312px] bg-[#F9F8F4]/96 border border-[#1C1F24]/15 rounded-xl p-3.5 shadow-md">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#1C1F24]/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-bold text-xs tracking-wide text-[#0058A3] whitespace-nowrap">
            {info.itemName} GUIDE
          </span>
          <span className="text-[#1C1F24]/30" aria-hidden="true">·</span>
          <span className="font-mono text-xs text-[#5C626B] tabular-nums whitespace-nowrap">
            {info.state === 'flatpack_box' ? 'BOXED' : `Step ${stepNum}/${info.totalSteps}`}
          </span>
        </div>
        {info.state === 'assembling' && (
          <button
            onClick={onQuickFinish}
            className="min-h-[30px] px-2 rounded-md inline-flex items-center gap-1 text-xs font-semibold text-[#5C626B] hover:text-[#1C1F24] hover:bg-[#EAE7DF] cursor-pointer whitespace-nowrap shrink-0"
            title="Finish all remaining steps automatically"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>Finish Now</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 mb-3">
        <div className="rounded-lg bg-white border border-[#1C1F24]/10 p-1.5">
          <ManualIllustration state={info.state} hardware={info.currentStep?.hardware} />
        </div>
        <div className="min-w-0 flex-1">
          {info.state === 'flatpack_box' ? (
            <>
              <div className="text-xs font-semibold text-[#1C1F24] leading-snug">
                Cardboard box ready
              </div>
              <p className="text-xs text-[#5C626B] mt-1 leading-relaxed">
                Tap the box or press Open Box to unpack {info.totalSteps} parts.
              </p>
            </>
          ) : (
            <>
              <div className="text-xs font-semibold text-[#1C1F24] leading-snug">
                {info.currentStep?.label}
              </div>
              {info.currentStep && (
                <div className="text-xs font-mono text-[#5C626B] mt-1 tabular-nums">
                  {info.currentStep.hardwareCount}× {HARDWARE_LABELS[info.currentStep.hardware]}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {info.state === 'flatpack_box' ? (
        <button
          onClick={onUnbox}
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0058A3] hover:bg-[#00437D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <PackageOpen className="w-4 h-4" />
          <span>Open Box</span>
        </button>
      ) : (
        <button
          onClick={onNextStep}
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0058A3] hover:bg-[#00437D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Wrench className="w-4 h-4" />
          <span>Add Part {stepNum} (Space)</span>
        </button>
      )}
    </div>
  );
};

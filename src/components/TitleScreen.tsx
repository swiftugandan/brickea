import React, { useEffect } from 'react';
import { ArrowRight, Compass, Star } from 'lucide-react';

interface TitleScreenProps {
  totalStars: number;
  maxStars: number;
  hasActiveSession?: boolean;
  disabled?: boolean;
  onEnterSandbox: () => void;
  onOpenChallenges: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  totalStars,
  maxStars,
  hasActiveSession = false,
  disabled = false,
  onEnterSandbox,
  onOpenChallenges,
}) => {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onEnterSandbox();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, onEnterSandbox]);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle architectural corner stamp top-left */}
      <div className="flex items-center justify-between">
        <div className="pointer-events-auto inline-flex items-center gap-3 px-4 py-2.5 bg-[#F9F8F4]/95 border border-[#1C1F24]/12 rounded-lg shadow-sm">
          {/* Bespoke inline SVG BRICKEA Isometric Brick Mark */}
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <polygon points="14,2 25,8.5 14,15 3,8.5" fill="#E5A00D" />
            <polygon points="3,8.5 14,15 14,26 3,19.5" fill="#0058A3" />
            <polygon points="25,8.5 25,19.5 14,26 14,15" fill="#00437D" />
            <path d="M14 5.8L20 9.2L14 12.6L8 9.2Z" fill="#F9F8F4" opacity="0.35" />
          </svg>
          <span className="font-display font-extrabold tracking-tight text-sm text-[#1C1F24]">
            BRICKEA
          </span>
          <span className="text-[#1C1F24]/30" aria-hidden="true">·</span>
          <span className="text-xs text-[#5C626B]">Build &amp; Play Furniture World</span>
        </div>

        {totalStars > 0 && (
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 bg-[#F9F8F4]/95 border border-[#1C1F24]/12 rounded-lg text-xs text-[#1C1F24] tabular-nums shadow-sm">
            <Star className="w-3.5 h-3.5 text-[#E5A00D] fill-[#E5A00D]" />
            <span className="font-mono font-medium">
              {totalStars}/{maxStars} Stars
            </span>
          </div>
        )}
      </div>

      {/* Bottom-left calm negative-space Hero Lockup (keeps center 3D showroom diorama unobstructed) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="pointer-events-auto max-w-md bg-[#F9F8F4]/95 border border-[#1C1F24]/12 rounded-xl p-6 md:p-7 shadow-lg">
          <div className="flex items-center gap-3.5 mb-3">
            <svg width="42" height="42" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
              <rect x="2" y="2" width="40" height="40" rx="8" fill="#0058A3" />
              <polygon points="22,8 35,15.5 22,23 9,15.5" fill="#F2C12E" />
              <polygon points="9,15.5 22,23 22,36 9,28.5" fill="#F9F8F4" />
              <polygon points="35,15.5 35,28.5 22,36 22,23" fill="#CBD8E6" />
              <line x1="22" y1="23" x2="22" y2="36" stroke="#0058A3" strokeWidth="1.6" />
            </svg>
            <div>
              <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[#1C1F24] leading-none">
                BRICKEA
              </h1>
              <p className="text-xs font-mono text-[#5C626B] mt-1 tracking-wide">
                BUILD ROOMS · SNAP &amp; STACK · REAL PHYSICS
              </p>
            </div>
          </div>

          <p className="text-sm text-[#434952] leading-relaxed mb-5">
            Build cozy rooms or giant towers with classic flat-pack furniture, open cardboard boxes piece by piece, bolt parts together, and test if they stay standing.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onEnterSandbox}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0058A3] hover:bg-[#00437D] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0058A3]"
            >
              <span>{hasActiveSession ? 'Resume My Room' : 'Start Building'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenChallenges}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-[#1C1F24] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0058A3]"
            >
              <Compass className="w-4 h-4 text-[#0058A3]" />
              <span>Build Challenges</span>
            </button>
          </div>
        </div>

        {/* Single flat control-hint line */}
        <div className="pointer-events-auto self-start md:self-end px-4 py-2 bg-[#1C1F24]/90 text-[#F7F6F2] rounded-lg text-xs font-mono tracking-tight">
          Drag to Look · Tap to Build or Edit · R Turn · D Copy · Undo Anytime
        </div>
      </div>
    </div>
  );
};

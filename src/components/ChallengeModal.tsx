import React from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, ShieldAlert, Star, X } from 'lucide-react';
import { BLUEPRINT_CHALLENGES } from '../brickea/challenges';
import { ChallengeDef, ChallengeVerificationState } from '../brickea/types';

interface ChallengePickerModalProps {
  starsMap: Record<string, number>;
  activeChallengeId: string | null;
  onSelectChallenge: (challenge: ChallengeDef) => void;
  onEnterSandbox: () => void;
  onClose: () => void;
}

export const ChallengePickerModal: React.FC<ChallengePickerModalProps> = ({
  starsMap,
  activeChallengeId,
  onSelectChallenge,
  onEnterSandbox,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#1C1F24]/55 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#F9F8F4] border border-[#1C1F24]/15 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1C1F24]/10">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1C1F24]">Build Challenges</h2>
            <p className="text-xs text-[#5C626B] mt-0.5">
              Build each room goal, bolt parts together, and see if your build stays standing.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#5C626B] hover:text-[#1C1F24] hover:bg-[#1C1F24]/5 cursor-pointer"
            aria-label="Close challenges"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-2.5 max-h-[65vh] overflow-y-auto">
          {BLUEPRINT_CHALLENGES.map((ch) => {
            const stars = starsMap[ch.id] ?? 0;
            const isActive = activeChallengeId === ch.id;
            const stressLabel =
              ch.stressTest === 'weight_drop'
                ? 'Heavy Box Drop'
                : ch.stressTest === 'seismic_1'
                ? 'Gentle Shake'
                : ch.stressTest === 'seismic_2'
                ? 'Big Shake'
                : `${ch.holdSeconds}s Balance Test`;

            return (
              <button
                key={ch.id}
                onClick={() => onSelectChallenge(ch)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-4 ${
                  isActive
                    ? 'bg-[#0058A3]/8 border-[#0058A3]'
                    : 'bg-white border-[#1C1F24]/10 hover:border-[#0058A3]/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[#5C626B] font-mono mb-1">
                    <span className="font-semibold text-[#0058A3]">Challenge {ch.number}</span>
                    <span aria-hidden="true">·</span>
                    <span>{stressLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>Hold {ch.holdSeconds}s</span>
                  </div>
                  <div className="font-display font-bold text-sm text-[#1C1F24]">{ch.title}</div>
                  <p className="text-xs text-[#5C626B] mt-1 leading-relaxed">{ch.brief}</p>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= stars ? 'text-[#E5A00D] fill-[#E5A00D]' : 'text-[#1C1F24]/18'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0058A3] whitespace-nowrap">
                    <span>{isActive ? 'Play Again' : 'Play'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 bg-[#EFECE5] border-t border-[#1C1F24]/10">
          <span className="text-xs text-[#5C626B]">Want to build freely with no rules?</span>
          <button
            onClick={onEnterSandbox}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1C1F24] hover:bg-[#31363F] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            Free Build Mode
          </button>
        </div>
      </div>
    </div>
  );
};

interface ChallengeResultModalProps {
  challenge: ChallengeDef;
  verification: ChallengeVerificationState;
  hasNextChallenge: boolean;
  onNextChallenge: () => void;
  onRestoreAndRetry: () => void;
  onDismiss: () => void;
}

export const ChallengeResultModal: React.FC<ChallengeResultModalProps> = ({
  challenge,
  verification,
  hasNextChallenge,
  onNextChallenge,
  onRestoreAndRetry,
  onDismiss,
}) => {
  if (verification.status !== 'passed' && verification.status !== 'failed') return null;
  const passed = verification.status === 'passed';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1C1F24]/50 p-4">
      <div className="w-full max-w-md bg-[#F9F8F4] border border-[#1C1F24]/15 rounded-xl p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-3">
          {passed ? (
            <CheckCircle2 className="w-7 h-7 text-[#1B8755] shrink-0" />
          ) : (
            <ShieldAlert className="w-7 h-7 text-[#C93B2B] shrink-0" />
          )}
          <div>
            <div className="text-xs font-mono text-[#5C626B]">
              Challenge {challenge.number} · {passed ? 'Great Job!' : 'Almost There!'}
            </div>
            <h3 className="font-display text-lg font-bold text-[#1C1F24]">{challenge.title}</h3>
          </div>
        </div>

        {passed ? (
          <div className="flex items-center gap-2 py-3 px-4 rounded-lg bg-white border border-[#1C1F24]/10 mb-4">
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-5 h-5 ${
                    n <= verification.starsEarned
                      ? 'text-[#E5A00D] fill-[#E5A00D]'
                      : 'text-[#1C1F24]/15'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-mono text-[#5C626B] ml-auto tabular-nums">
              Tilt {verification.maxTiltDeg}° · Steady {verification.stabilityPercent}%
            </span>
          </div>
        ) : (
          <p className="text-xs text-[#C93B2B] bg-[#C93B2B]/8 border border-[#C93B2B]/20 rounded-lg p-3 mb-4 leading-relaxed">
            {verification.failReason || 'Something tipped over during the test — try bolting pieces together!'}
          </p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onRestoreAndRetry}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-[#1C1F24] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset &amp; Try Again</span>
          </button>
          {passed && hasNextChallenge ? (
            <button
              onClick={onNextChallenge}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0058A3] hover:bg-[#00437D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>Next Challenge</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={onDismiss}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1C1F24] hover:bg-[#31363F] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Keep Building
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

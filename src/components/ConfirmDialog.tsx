import React, { useEffect } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  request: ConfirmDialogRequest | null;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ request, onCancel }) => {
  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, onCancel]);

  if (!request) return null;

  const isDanger = request.tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1F24]/50 p-4"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="w-full max-w-sm bg-[#F9F8F4] border border-[#1C1F24]/15 rounded-xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 mb-3">
          {isDanger ? (
            <AlertTriangle className="w-6 h-6 text-[#C93B2B] shrink-0 mt-0.5" />
          ) : (
            <HelpCircle className="w-6 h-6 text-[#0058A3] shrink-0 mt-0.5" />
          )}
          <div>
            <h3
              id="confirm-dialog-title"
              className="font-display text-base font-bold text-[#1C1F24]"
            >
              {request.title}
            </h3>
            <p className="text-sm text-[#434952] mt-1 leading-relaxed">
              {request.message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 mt-5">
          <button
            onClick={onCancel}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#EAE7DF] hover:bg-[#DFDBD0] text-sm font-semibold text-[#1C1F24] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0058A3]"
          >
            Keep Building
          </button>
          <button
            onClick={() => {
              request.onConfirm();
              onCancel();
            }}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0058A3] ${
              isDanger
                ? 'bg-[#C93B2B] hover:bg-[#A82E20]'
                : 'bg-[#0058A3] hover:bg-[#00437D]'
            }`}
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

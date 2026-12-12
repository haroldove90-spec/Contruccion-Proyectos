import React, { useState, useEffect } from 'react';
import { AlertTriangle, Power, X } from 'lucide-react';

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  warningNotice?: string;
  confirmLabel?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  requireConfirmText?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  description,
  warningNotice,
  confirmLabel = 'Sí, eliminar',
  secondaryActionLabel,
  onSecondaryAction,
  requireConfirmText,
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const [typedConfirm, setTypedConfirm] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setTypedConfirm('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const confirmWordMatched =
    !requireConfirmText ||
    typedConfirm.trim().toUpperCase() === requireConfirmText.trim().toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={loading ? undefined : onCancel}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-black text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{description}</p>
            {warningNotice && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                {warningNotice}
              </div>
            )}
            {requireConfirmText && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200">
                <label className="block text-[11px] font-bold text-rose-900 mb-1.5">
                  Para confirmar, escribe la palabra{' '}
                  <span className="font-mono font-black px-1.5 py-0.5 bg-white border border-rose-300 rounded">
                    {requireConfirmText}
                  </span>
                </label>
                <input
                  type="text"
                  value={typedConfirm}
                  onChange={(e) => setTypedConfirm(e.target.value)}
                  placeholder={`Escribe ${requireConfirmText} aquí...`}
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-rose-300 rounded-lg focus:outline-hidden focus:border-rose-600 uppercase"
                  autoFocus
                />
              </div>
            )}
          </div>
          {!loading && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>

          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              disabled={loading}
              onClick={onSecondaryAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{secondaryActionLabel}</span>
            </button>
          )}

          <button
            type="button"
            disabled={loading || !confirmWordMatched}
            onClick={onConfirm}
            className={`px-4 py-2 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {loading ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

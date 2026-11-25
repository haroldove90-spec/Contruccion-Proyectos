import React from 'react';
import {
  X,
  FileSpreadsheet,
  FileText,
  Edit3,
  Power,
  Trash2,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import {
  exportRecordDetailToExcel,
  exportRecordDetailToPDF,
  RecordDetailField,
} from '../lib/exportUtils';

interface RecordDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  filename: string;
  isActive: boolean;
  extraBadge?: string;
  fields: RecordDetailField[];
  notes?: string;
  onEdit?: () => void;
  onToggleActive?: () => void;
  onDelete?: () => void;
}

export const RecordDetailModal: React.FC<RecordDetailModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  filename,
  isActive,
  extraBadge,
  fields,
  notes,
  onEdit,
  onToggleActive,
  onDelete,
}) => {
  if (!isOpen) return null;

  const statusLabel = [isActive ? 'Activo' : 'Inactivo', extraBadge]
    .filter(Boolean)
    .join(' · ');

  const handleExportPDF = () => {
    exportRecordDetailToPDF({
      filename,
      title,
      subtitle,
      statusLabel,
      fields,
      notes,
    });
  };

  const handleExportExcel = () => {
    exportRecordDetailToExcel({
      filename,
      title,
      subtitle,
      statusLabel,
      fields,
      notes,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B2545] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-black uppercase tracking-wide">{title}</h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    : 'bg-slate-600 text-slate-200 border border-slate-400/30'
                }`}
              >
                {isActive ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <Ban className="w-3 h-3" />
                )}
                {isActive ? 'Activo' : 'Inactivo'}
              </span>
              {extraBadge && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  {extraBadge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-slate-300 mt-1 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map((field, idx) => (
              <div
                key={`${field.label}-${idx}`}
                className={`p-3 rounded-xl border ${
                  field.highlight
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {field.label}
                </div>
                <div
                  className={`text-xs mt-1 break-words ${
                    field.highlight
                      ? 'font-black text-slate-950 font-mono text-sm'
                      : 'font-semibold text-slate-900'
                  }`}
                >
                  {field.value || '—'}
                </div>
              </div>
            ))}
          </div>

          {notes && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Notas / Observaciones
              </div>
              <p className="text-slate-700 leading-relaxed">{notes}</p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold rounded-xl cursor-pointer transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
            )}
            {onToggleActive && (
              <button
                type="button"
                onClick={() => {
                  onToggleActive();
                  onClose();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-white hover:bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{isActive ? 'Desactivar' : 'Reactivar'}</span>
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Borrar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

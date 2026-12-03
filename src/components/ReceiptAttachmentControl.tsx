import React, { useRef, useState } from 'react';
import { Paperclip, Upload, Link2, X, FileText, Image as ImageIcon, Download, ExternalLink } from 'lucide-react';

interface ReceiptAttachmentInputProps {
  receiptUrl: string;
  receiptName: string;
  onChange: (next: { receiptUrl: string; receiptName: string }) => void;
}

const MAX_FILE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB for PDFs/files directly stored

function compressImageToDataUrl(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export const ReceiptAttachmentInput: React.FC<ReceiptAttachmentInputProps> = ({
  receiptUrl,
  receiptName,
  onChange,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf';
      if (!isImage && !isPdf) {
        setError('Solo se permiten fotos (JPG/PNG/WEBP) o archivos PDF.');
        return;
      }
      if (!isImage && file.size > MAX_FILE_BYTES) {
        setError('El PDF supera 1.5 MB. Puedes pegar un enlace de Google Drive o comprimirlo.');
        return;
      }
      const dataUrl = isImage
        ? await compressImageToDataUrl(file)
        : await readFileAsDataUrl(file);
      onChange({ receiptUrl: dataUrl, receiptName: file.name });
      setShowLinkInput(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar comprobante.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyLink = () => {
    const trimmed = linkDraft.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('El enlace debe comenzar con https:// o http://');
      return;
    }
    setError(null);
    onChange({
      receiptUrl: trimmed,
      receiptName: receiptName || 'Comprobante externo (Enlace)',
    });
    setLinkDraft('');
    setShowLinkInput(false);
  };

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
        <Paperclip className="w-3.5 h-3.5 text-slate-500" />
        <span>Comprobante / Factura / Ticket (Opcional)</span>
      </label>

      {receiptUrl ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {receiptUrl.startsWith('data:image/') ? (
              <ImageIcon className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
            <span className="font-semibold text-emerald-900 truncate">
              {receiptName || 'Comprobante adjunto'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChange({ receiptUrl: '', receiptName: '' })}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
            <span>Quitar</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busy ? 'Cargando...' : 'Subir Foto / PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowLinkInput((v) => !v);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Pegar Enlace (Drive / Factura)</span>
          </button>
        </div>
      )}

      {showLinkInput && !receiptUrl && (
        <div className="flex items-center gap-2">
          <input
            type="url"
            value={linkDraft}
            onChange={(e) => setLinkDraft(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-amber-500"
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            Adjuntar
          </button>
        </div>
      )}

      {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
};

interface ReceiptPreviewModalProps {
  receiptUrl: string;
  receiptName?: string;
  title?: string;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  receiptUrl,
  receiptName,
  title,
  onClose,
}) => {
  const isImage =
    receiptUrl.startsWith('data:image/') ||
    /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(receiptUrl);
  const isPdf =
    receiptUrl.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/i.test(receiptUrl);
  const isSafeExternal = /^https?:\/\//i.test(receiptUrl);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#0B2545] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-black truncate">
              {title || 'Comprobante Digital'}
            </h3>
            <p className="text-[11px] text-slate-300 truncate">
              {receiptName || 'Archivo adjunto'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {receiptUrl.startsWith('data:') ? (
              <a
                href={receiptUrl}
                download={receiptName || 'comprobante'}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar</span>
              </a>
            ) : isSafeExternal ? (
              <a
                href={receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir Enlace</span>
              </a>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center min-h-[280px]">
          {isImage ? (
            <img
              src={receiptUrl}
              alt={receiptName || 'Comprobante'}
              className="max-w-full max-h-[70vh] rounded-xl shadow-md object-contain bg-white"
            />
          ) : isPdf ? (
            <iframe
              src={receiptUrl}
              title={receiptName || 'Comprobante PDF'}
              className="w-full h-[68vh] rounded-xl bg-white border border-slate-200"
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-md space-y-3">
              <FileText className="w-10 h-10 text-[#0B2545] mx-auto" />
              <div className="text-sm font-bold text-slate-900">
                {receiptName || 'Comprobante externo'}
              </div>
              <p className="text-xs text-slate-500 break-all">{receiptUrl}</p>
              {isSafeExternal && (
                <a
                  href={receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold rounded-xl"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir comprobante en nueva pestaña</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface CurrencyInputProps {
  value: string | number;
  onChange: (rawValue: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  title?: string;
  allowNegative?: boolean;
  maxDecimals?: number;
  min?: number;
  max?: number;
  maxTextSize?: 'base' | 'sm' | 'xs';
  autoFocus?: boolean;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLInputElement>) => void;
}

/**
 * Strips any currency symbols, commas, spaces, or non-numeric characters
 * and returns a clean numeric string suitable for parseFloat().
 */
export function sanitizeCurrencyRaw(
  input: string,
  allowNegative = false,
  maxDecimals = 2
): string {
  if (!input) return '';
  let cleaned = input.replace(/[^\d.-]/g, '');

  let isNegative = false;
  if (allowNegative && cleaned.startsWith('-')) {
    isNegative = true;
  }
  cleaned = cleaned.replace(/-/g, '');

  const firstDotIdx = cleaned.indexOf('.');
  let intPart = cleaned;
  let decPart = '';
  let hasDot = false;

  if (firstDotIdx !== -1 && maxDecimals > 0) {
    hasDot = true;
    intPart = cleaned.slice(0, firstDotIdx);
    decPart = cleaned
      .slice(firstDotIdx + 1)
      .replace(/\./g, '')
      .slice(0, maxDecimals);
  } else {
    intPart = cleaned.replace(/\./g, '');
  }

  // Avoid multiple leading zeros like "00012" -> "12", keeping single "0"
  if (intPart.length > 1 && intPart.startsWith('0')) {
    intPart = intPart.replace(/^0+/, '') || '0';
  }

  const sign = isNegative ? '-' : '';
  if (hasDot) {
    return `${sign}${intPart}.${decPart}`;
  }
  return `${sign}${intPart}`;
}

/**
 * Formats a raw numeric string with live thousand-separator commas
 * while preserving trailing decimal points or partial decimals during typing.
 */
export function formatCurrencyForInput(raw: string | number): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  if (!str) return '';

  const isNegative = str.startsWith('-');
  const unsigned = isNegative ? str.slice(1) : str;
  const dotIdx = unsigned.indexOf('.');

  let intPart = dotIdx === -1 ? unsigned : unsigned.slice(0, dotIdx);
  const decPart = dotIdx === -1 ? null : unsigned.slice(dotIdx + 1);

  intPart = intPart.replace(/,/g, '');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const sign = isNegative ? '-' : '';
  if (decPart !== null) {
    return `${sign}${formattedInt}.${decPart}`;
  }
  return `${sign}${formattedInt}`;
}

function pickInputFontClass(
  charCount: number,
  containerWidth: number | null,
  maxTextSize: 'base' | 'sm' | 'xs'
): string {
  const maxPx = maxTextSize === 'base' ? 16 : maxTextSize === 'sm' ? 14 : 12;

  let targetPx = maxPx;
  if (containerWidth && containerWidth > 40) {
    // Subtract ~22px for horizontal padding + breathing room
    const usable = Math.max(48, containerWidth - 22);
    // Monospace digit/comma average width is ~0.62em
    const idealPx = usable / Math.max(1, charCount * 0.63);
    targetPx = Math.min(maxPx, idealPx);
  } else {
    // Smart fallback before ResizeObserver measures
    if (charCount > 17) targetPx = Math.min(maxPx, 9.5);
    else if (charCount > 14) targetPx = Math.min(maxPx, 10.5);
    else if (charCount > 11) targetPx = Math.min(maxPx, 12);
    else targetPx = maxPx;
  }

  if (targetPx >= 15.5) return 'text-base';
  if (targetPx >= 13.5) return 'text-sm';
  if (targetPx >= 11.8) return 'text-xs';
  if (targetPx >= 10.8) return 'text-[11px]';
  if (targetPx >= 9.8) return 'text-[10px]';
  return 'text-[9px]';
}

/**
 * Strip explicit Tailwind text-size utilities from caller className so the
 * auto-sizing class always takes effect cleanly without specificity conflicts.
 */
function stripFontSizeClasses(cls: string): string {
  return cls
    .replace(/\b(?:sm:|md:|lg:|xl:)?text-(?:xs|sm|base|lg|xl|2xl|3xl|\[\d+(?:\.\d+)?px\])\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  placeholder = '0.00',
  className = '',
  disabled = false,
  required = false,
  id,
  name,
  title,
  allowNegative = false,
  maxDecimals = 2,
  min,
  max,
  maxTextSize = 'sm',
  autoFocus = false,
  onBlur,
  onFocus,
  onKeyDown,
  onClick,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCursorRef = useRef<number | null>(null);
  const [widthPx, setWidthPx] = useState<number | null>(null);

  const rawStr = value === null || value === undefined ? '' : String(value);
  const formattedValue = formatCurrencyForInput(rawStr);

  // Measure actual input width so font size auto-fits millions even in narrow columns
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setWidthPx(w);
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, []);

  // Restore cursor position cleanly after comma re-formatting
  useLayoutEffect(() => {
    if (pendingCursorRef.current !== null && inputRef.current) {
      const pos = Math.min(pendingCursorRef.current, formattedValue.length);
      try {
        inputRef.current.setSelectionRange(pos, pos);
      } catch {
        // Ignore if input is not focusable/selectable
      }
      pendingCursorRef.current = null;
    }
  }, [formattedValue]);

  // Keep native HTML5 min/max validity in sync
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!rawStr) {
      el.setCustomValidity('');
      return;
    }
    const num = parseFloat(rawStr);
    if (!Number.isFinite(num)) {
      el.setCustomValidity('Ingresa una cantidad numérica válida.');
    } else if (min !== undefined && num < min) {
      el.setCustomValidity(`El monto mínimo permitido es ${formatCurrencyForInput(min)}.`);
    } else if (max !== undefined && num > max) {
      el.setCustomValidity(`El monto máximo permitido es ${formatCurrencyForInput(max)}.`);
    } else {
      el.setCustomValidity('');
    }
  }, [rawStr, min, max]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value;
    const caret = e.target.selectionStart ?? typed.length;

    // Count meaningful characters (digits, dot, minus) to the left of caret
    const beforeCaret = typed.slice(0, caret);
    const meaningfulLeft = beforeCaret.replace(/[^0-9.-]/g, '').length;

    const sanitized = sanitizeCurrencyRaw(typed, allowNegative, maxDecimals);
    const nextFormatted = formatCurrencyForInput(sanitized);

    // Find corresponding caret index in newly formatted string
    let seen = 0;
    let nextPos = nextFormatted.length;
    if (meaningfulLeft === 0) {
      nextPos = 0;
    } else {
      for (let i = 0; i < nextFormatted.length; i++) {
        if (/[0-9.-]/.test(nextFormatted[i])) {
          seen++;
          if (seen >= meaningfulLeft) {
            nextPos = i + 1;
            break;
          }
        }
      }
    }

    pendingCursorRef.current = nextPos;
    onChange(sanitized);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // If user hits Backspace right after a comma, delete the digit before the comma
    if (e.key === 'Backspace' && inputRef.current) {
      const start = inputRef.current.selectionStart;
      const end = inputRef.current.selectionEnd;
      if (start !== null && start === end && start > 1 && formattedValue[start - 1] === ',') {
        e.preventDefault();
        const withoutDigit =
          formattedValue.slice(0, start - 2) + formattedValue.slice(start);
        const meaningfulLeft = formattedValue
          .slice(0, start - 2)
          .replace(/[^0-9.-]/g, '').length;
        const sanitized = sanitizeCurrencyRaw(withoutDigit, allowNegative, maxDecimals);
        const nextFormatted = formatCurrencyForInput(sanitized);
        let seen = 0;
        let nextPos = 0;
        for (let i = 0; i < nextFormatted.length; i++) {
          if (/[0-9.-]/.test(nextFormatted[i])) {
            seen++;
            if (seen >= meaningfulLeft) {
              nextPos = i + 1;
              break;
            }
          }
        }
        pendingCursorRef.current = meaningfulLeft === 0 ? 0 : nextPos;
        onChange(sanitized);
        return;
      }
    }
    onKeyDown?.(e);
  };

  const displayLen = Math.max(formattedValue.length, placeholder.length > 0 ? Math.min(placeholder.length, 10) : 4);
  const autoFontClass = pickInputFontClass(displayLen, widthPx, maxTextSize);
  const cleanedClassName = stripFontSizeClasses(className);

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      id={id}
      name={name}
      value={formattedValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onBlur={onBlur}
      onFocus={onFocus}
      onClick={onClick}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      autoFocus={autoFocus}
      title={title || (formattedValue ? `$${formattedValue}` : undefined)}
      className={`${cleanedClassName} ${autoFontClass} font-mono tabular-nums min-w-0 tracking-tight`}
    />
  );
};

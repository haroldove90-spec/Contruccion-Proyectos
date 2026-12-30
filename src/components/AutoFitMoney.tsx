import React, { useEffect, useRef, useState } from 'react';

export interface AutoFitMoneyProps {
  /** Pre-formatted currency text such as "$150,000,000.00" or "+$12,500,000.00" */
  text: string;
  /** Maximum font size when the value fits comfortably */
  maxSize?: '2xl' | 'xl' | 'lg' | 'base' | 'sm';
  /** Additional Tailwind classes (colors, weight, margins). Do NOT include text-size classes. */
  className?: string;
  as?: 'div' | 'span';
  title?: string;
}

const MAX_PX_MAP: Record<NonNullable<AutoFitMoneyProps['maxSize']>, number> = {
  '2xl': 24,
  xl: 20,
  lg: 18,
  base: 16,
  sm: 14,
};

function pickDisplayFontClass(
  charCount: number,
  containerWidth: number | null,
  maxSize: NonNullable<AutoFitMoneyProps['maxSize']>
): string {
  const maxPx = MAX_PX_MAP[maxSize];
  let targetPx = maxPx;

  if (containerWidth && containerWidth > 40) {
    // Allow 4px safety margin so digits never kiss or cross the card border
    const usable = Math.max(48, containerWidth - 4);
    // Bold monospace characters average ~0.64em width
    const idealPx = usable / Math.max(1, charCount * 0.65);
    targetPx = Math.min(maxPx, idealPx);
  } else {
    // Smart first-paint fallback before ResizeObserver fires
    if (charCount >= 18) targetPx = Math.min(maxPx, 13);
    else if (charCount >= 15) targetPx = Math.min(maxPx, 15);
    else if (charCount >= 13) targetPx = Math.min(maxPx, 17);
    else if (charCount >= 11) targetPx = Math.min(maxPx, 20);
    else targetPx = maxPx;
  }

  if (targetPx >= 23.5) return 'text-2xl';
  if (targetPx >= 19.5) return 'text-xl';
  if (targetPx >= 17.5) return 'text-lg';
  if (targetPx >= 15.5) return 'text-base';
  if (targetPx >= 13.5) return 'text-sm';
  if (targetPx >= 11.8) return 'text-xs';
  if (targetPx >= 10.8) return 'text-[11px]';
  if (targetPx >= 9.8) return 'text-[10px]';
  return 'text-[9px]';
}

/**
 * Renders formatted currency figures in KPI cards and totals with automatic
 * font-size scaling based on both digit count and live container width so
 * million- and billion-scale amounts never overflow or clip.
 */
export const AutoFitMoney: React.FC<AutoFitMoneyProps> = ({
  text,
  maxSize = '2xl',
  className = '',
  as = 'div',
  title,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [widthPx, setWidthPx] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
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

  const fontSizeClass = pickDisplayFontClass(text.length, widthPx, maxSize);
  const Tag = as;

  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement & HTMLSpanElement>}
      title={title || text}
      className={`w-full min-w-0 font-mono tabular-nums whitespace-nowrap leading-tight tracking-tight ${fontSizeClass} ${className}`}
    >
      {text}
    </Tag>
  );
};

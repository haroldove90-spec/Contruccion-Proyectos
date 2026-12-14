import React, { useState } from 'react';

export const BRAND_LOGO_URL =
  'https://bxuzrkpfpnuutyvwonmb.supabase.co/storage/v1/object/public/logos/cdoltlogo.png';
export const BRAND_LOGO_FALLBACK_URL = '/cdoltlogo.png';
export const BRAND_NAME = 'CDO LT - Control de proyectos';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const [src, setSrc] = useState<string>(BRAND_LOGO_URL);
  const [failedAll, setFailedAll] = useState<boolean>(false);

  // Full-size, unencapsulated responsive heights matching the 1482x500 (~2.96:1) horizontal lockup
  const imgSizing = {
    sm: 'h-10 sm:h-11 lg:h-14 w-auto max-w-[138px] sm:max-w-[155px] lg:max-w-[205px]',
    md: 'h-14 sm:h-16 w-auto max-w-[240px]',
    lg: 'h-16 sm:h-20 w-auto max-w-[280px]',
    xl: 'h-24 sm:h-28 md:h-32 w-auto max-w-[90vw]',
  }[size];

  const fallbackTextSizing = {
    sm: 'text-lg',
    md: 'text-2xl',
    lg: 'text-3xl',
    xl: 'text-4xl',
  }[size];

  const handleImgError = () => {
    if (src === BRAND_LOGO_URL) {
      setSrc(BRAND_LOGO_FALLBACK_URL);
    } else {
      setFailedAll(true);
    }
  };

  if (failedAll) {
    return (
      <div className={`inline-flex flex-col leading-none select-none ${className}`}>
        <span className={`${fallbackTextSizing} font-black tracking-tight text-[#08264A]`}>
          CDO <span className="text-[#00ABD0]">LT</span>
        </span>
        <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#08264A] mt-0.5">
          Control de proyectos
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={BRAND_NAME}
      onError={handleImgError}
      draggable={false}
      className={`${imgSizing} object-contain block shrink-0 select-none ${className}`}
    />
  );
};

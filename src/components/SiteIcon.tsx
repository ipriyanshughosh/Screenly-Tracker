import React, { useMemo, useState } from 'react';
import { getLocalFaviconUrl } from '../shared/browserApi';

interface SiteIconProps {
  domain: string;
  favIconDataUri?: string;
  accentColor?: string;
  size?: 'sm' | 'md';
}

export const SiteIcon: React.FC<SiteIconProps> = ({
  domain,
  favIconDataUri,
  accentColor = '#3B82F6',
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const src = useMemo(() => {
    if (favIconDataUri && favIconDataUri.startsWith('data:image/')) {
      return favIconDataUri;
    }
    return getLocalFaviconUrl(domain, size === 'sm' ? 24 : 32);
  }, [domain, favIconDataUri, size]);

  const boxClass = size === 'sm' ? 'w-5 h-5 rounded-md text-[10px]' : 'w-6 h-6 rounded-md text-[11px]';
  const rootHost = (domain.replace(/^(\*\.|www\.)+/, '').split('/')[0] || '').replace(/^\/+/, '');
  const letter = (rootHost.charAt(0) || '?').toUpperCase();

  if (src && !imgFailed) {
    return (
      <span
        className={`${boxClass} shrink-0 inline-flex items-center justify-center bg-[#18181B] border border-[#27272A] overflow-hidden`}
      >
        <img
          src={src}
          alt=""
          className="w-4 h-4 object-contain"
          onError={() => setImgFailed(true)}
          loading="lazy"
        />
      </span>
    );
  }

  return (
    <span
      className={`${boxClass} shrink-0 inline-flex items-center justify-center font-semibold border`}
      style={{
        backgroundColor: `${accentColor}1A`,
        borderColor: `${accentColor}38`,
        color: accentColor,
      }}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
};

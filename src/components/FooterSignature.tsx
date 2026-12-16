import React from 'react';
import { Lock } from 'lucide-react';

interface FooterSignatureProps {
  compact?: boolean;
}

const AuthorLink: React.FC = () => (
  <a
    href="https://priyanshughosh.pages.dev"
    target="_blank"
    rel="noopener noreferrer"
    className="underline decoration-current/25 underline-offset-2 hover:text-[var(--text-primary)] hover:decoration-current/60 transition-colors"
  >
    Priyanshu Ghosh
  </a>
);

export const FooterSignature: React.FC<FooterSignatureProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <footer className="pt-0.5 text-center select-none">
        <span className="screenly-signature inline-flex items-center gap-1 text-[10px] font-medium tracking-tight">
          <span>Made With</span>
          <span className="screenly-signature-heart text-rose-500/90" aria-label="love">
            ❤️
          </span>
          <span>
            By <AuthorLink />
          </span>
        </span>
      </footer>
    );
  }

  return (
    <footer className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 pt-3 pb-6 text-center select-none flex flex-col items-center gap-1.5">
      <p className="text-[11px] text-zinc-400 leading-relaxed max-w-2xl text-center">
        <Lock
          className="inline-block w-3 h-3 text-emerald-500 align-[-1.5px] mr-1.5"
          aria-hidden="true"
        />
        <span>
          100% Local &amp; Privacy-First — No data is ever sent to the cloud. All tracking logs and
          preferences remain strictly on your device.
        </span>
      </p>
      <span className="screenly-signature inline-flex items-center gap-1 text-xs font-medium tracking-tight">
        <span>Made With</span>
        <span className="screenly-signature-heart text-rose-500/90" aria-label="love">
          ❤️
        </span>
        <span>
          By <AuthorLink />
        </span>
      </span>
    </footer>
  );
};

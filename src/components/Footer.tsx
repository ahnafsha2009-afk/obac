import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { isSafeExternalUrl } from '../lib/urlSafety';

interface FooterProps {
  facebookUrl?: string;
  instagramUrl?: string;
}

function usePointerGlow<T extends HTMLElement>(trackGradientPos = false) {
  const ref = useRef<T | null>(null);

  const updateCoords = (clientX: number, clientY: number, active: boolean) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    el.style.setProperty('--px', `${xPct.toFixed(1)}%`);
    el.style.setProperty('--py', `${yPct.toFixed(1)}%`);
    if (trackGradientPos) {
      el.style.setProperty('--gx', `${xPct.toFixed(1)}%`);
      el.style.setProperty('--gy', `${yPct.toFixed(1)}%`);
    }
    el.style.setProperty('--glow-opacity', active ? '1' : '0');
  };

  const handlers = {
    onPointerEnter: (e: React.PointerEvent<T>) => updateCoords(e.clientX, e.clientY, true),
    onPointerMove: (e: React.PointerEvent<T>) => updateCoords(e.clientX, e.clientY, true),
    onPointerLeave: () => {
      const el = ref.current;
      if (el) el.style.setProperty('--glow-opacity', '0');
    },
    onTouchStart: (e: React.TouchEvent<T>) => {
      const t = e.touches[0];
      if (t) updateCoords(t.clientX, t.clientY, true);
    },
    onTouchMove: (e: React.TouchEvent<T>) => {
      const t = e.touches[0];
      if (t) updateCoords(t.clientX, t.clientY, true);
    },
    onTouchEnd: () => {
      const el = ref.current;
      if (el) {
        setTimeout(() => {
          el.style.setProperty('--glow-opacity', '0');
        }, 280);
      }
    },
  };

  return { ref, handlers };
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path d="M13.5 22v-8.2h2.76l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14A22.7 22.7 0 0 0 14.3 4c-2.46 0-4.14 1.5-4.14 4.26v2.34H7.38v3.2h2.78V22h3.34Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Footer({ facebookUrl, instagramUrl }: FooterProps) {
  const fbGlow = usePointerGlow<HTMLAnchorElement>(false);
  const igGlow = usePointerGlow<HTMLAnchorElement>(true);

  const safeFb = isSafeExternalUrl(facebookUrl, 'https://www.facebook.com');
  const safeIg = isSafeExternalUrl(instagramUrl, 'https://www.instagram.com');

  return (
    <footer className="relative border-t border-[#1C4736] bg-[#06120D] py-14 sm:py-16">
      <div className="mx-auto flex max-w-5xl flex-col items-center px-4 text-center sm:px-6 lg:px-8">
        <p className="font-display text-lg font-bold tracking-tight text-[#F2F7F4] sm:text-xl">
          OBAC | Notre Dame College Adventure Club
        </p>

        <p className="mt-2 text-sm text-[#C8DAD0] sm:text-base">
          Building Leaders on the Trail Since 1966
        </p>

        <div className="mt-7 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row sm:gap-4">
          <motion.a
            ref={fbGlow.ref}
            href={safeFb}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="btn-facebook-glow flex min-h-[48px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#1877F2]/30 transition-shadow hover:shadow-xl hover:shadow-[#1877F2]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-auto"
            {...fbGlow.handlers}
          >
            <span className="relative z-10 flex items-center gap-2.5 whitespace-nowrap">
              <FacebookIcon />
              <span>Follow on Facebook</span>
            </span>
          </motion.a>

          <motion.a
            ref={igGlow.ref}
            href={safeIg}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="btn-instagram-glow flex min-h-[48px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#DD2A7B]/30 transition-shadow hover:shadow-xl hover:shadow-[#F58529]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-auto"
            {...igGlow.handlers}
          >
            <span className="relative z-10 flex items-center gap-2.5 whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
              <InstagramIcon />
              <span>Follow on Instagram</span>
            </span>
          </motion.a>
        </div>

        <p className="mt-8 text-xs text-[#A5BEB1] sm:text-sm">
          Campus Headquarters: Notre Dame College, Dhaka, Bangladesh
        </p>

        <p className="mt-2 text-xs text-[#8CA89A]">
          © OBAC. All Rights Reserved.
        </p>
      </div>
    </footer>
  );
}

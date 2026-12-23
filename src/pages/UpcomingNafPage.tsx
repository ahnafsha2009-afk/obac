import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  Clock,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wallet,
} from 'lucide-react';
import type { NafEventConfig } from '../types/naf';
import {
  DEFAULT_NAF_SEGMENTS,
  formatBdt,
  groupSegmentsByCategory,
  normalizeSegmentItems,
} from '../lib/nafSegments';
import { TRAIL_EASE, VIEWPORT_CONFIG } from '../lib/motion';

interface UpcomingNafPageProps {
  onNavigate: (route: string) => void;
}

const FALLBACK_CONFIG: Pick<
  NafEventConfig,
  | 'editionLabel'
  | 'title'
  | 'subtitle'
  | 'dateLabel'
  | 'venueLabel'
  | 'countdownTargetIso'
  | 'description'
  | 'day1Label'
  | 'day2Label'
  | 'segments'
  | 'segmentItems'
  | 'formFields'
  | 'registrationOpen'
> = {
  editionLabel: '9th Edition · 2027',
  title: '9th National Adventure Festival 2027',
  subtitle:
    'Bangladesh’s flagship inter-college celebration of trail spirit, leadership, navigation, and adventure photography—hosted by Notre Dame College Adventure Club (NDCAC).',
  dateLabel: '26–27 March 2027',
  venueLabel: 'Notre Dame College, Dhaka',
  countdownTargetIso: '2027-03-26T09:00:00+06:00',
  description:
    'Two days of high-energy national competitions, interactive camp-craft arenas, inspiring expedition talks, and brotherhood connecting adventure enthusiasts from schools and colleges across Bangladesh.',
  day1Label: 'Day 1 (26 Mar 2027)',
  day2Label: 'Day 2 (27 Mar 2027)',
  segments: DEFAULT_NAF_SEGMENTS.map((s) => s.name),
  segmentItems: DEFAULT_NAF_SEGMENTS.map((s) => ({ ...s })),
  formFields: {
    phoneRequired: true,
    instituteEnabled: true,
    instituteRequired: true,
    classEnabled: true,
    classRequired: true,
  },
  registrationOpen: true,
};

function computeCountdown(targetIso: string) {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, finished: diff === 0 };
}

export function UpcomingNafPage({ onNavigate }: UpcomingNafPageProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const segmentsRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const backRidgeY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const midRidgeY = useTransform(scrollYProgress, [0, 1], ['0%', '11%']);
  const pineY = useTransform(scrollYProgress, [0, 1], ['0%', '5%']);

  const [config, setConfig] = useState(FALLBACK_CONFIG);
  const [countdown, setCountdown] = useState(() =>
    computeCountdown(FALLBACK_CONFIG.countdownTargetIso)
  );

  useEffect(() => {
    fetch('/api/naf/public', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.config) {
          const items = normalizeSegmentItems(
            json.config.segmentItems ?? json.config.segments,
            FALLBACK_CONFIG.segmentItems
          );
          setConfig({
            ...FALLBACK_CONFIG,
            ...json.config,
            segmentItems: items,
            segments: items.map((s) => s.name),
          });
        }
      })
      .catch(() => {});
  }, []);

  const segmentItems = useMemo(
    () =>
      normalizeSegmentItems(
        config.segmentItems ?? config.segments,
        FALLBACK_CONFIG.segmentItems
      ),
    [config.segmentItems, config.segments]
  );

  const groupedSegments = useMemo(
    () => groupSegmentsByCategory(segmentItems),
    [segmentItems]
  );

  useEffect(() => {
    setCountdown(computeCountdown(config.countdownTargetIso));
    const id = window.setInterval(() => {
      setCountdown(computeCountdown(config.countdownTargetIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [config.countdownTargetIso]);

  const countdownUnits = useMemo(
    () => [
      { label: 'Days', value: String(countdown.days).padStart(2, '0') },
      { label: 'Hours', value: String(countdown.hours).padStart(2, '0') },
      { label: 'Minutes', value: String(countdown.minutes).padStart(2, '0') },
      { label: 'Seconds', value: String(countdown.seconds).padStart(2, '0') },
    ],
    [countdown]
  );

  return (
    <div
      className="relative min-h-screen overflow-x-hidden text-white"
      style={{
        background:
          'linear-gradient(180deg, #2E0020 0%, #4A0024 38%, #6D0428 70%, #2E0020 100%)',
      }}
    >
      {/* Hero with deep maroon-to-crimson gradient & mountain + pine parallax silhouette */}
      <section
        ref={heroRef}
        className="relative flex min-h-[92svh] flex-col justify-center overflow-hidden pb-44 pt-24 sm:pb-56 sm:pt-28"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 18%, rgba(245,197,99,0.22), transparent 62%), linear-gradient(180deg, #2E0020 0%, #4A0024 52%, #85062A 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[16%] h-64 w-64 -translate-x-1/2 rounded-full bg-[#F5C563]/16 blur-[90px]"
        />

        <div className="relative z-20 mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          {/* NAF Emblem */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, ease: TRAIL_EASE }}
            className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border border-[#F5C563]/45 bg-[#2E0020]/60 p-2.5 shadow-[0_0_40px_rgba(245,197,99,0.25)] backdrop-blur-md sm:h-28 sm:w-28"
          >
            <img
              src="/assets/aistudio/Untitled_Design__5__d1640177.png"
              alt="NAF 2027 Emblem"
              className="h-full w-full object-contain drop-shadow-[0_0_14px_rgba(245,197,99,0.5)]"
            />
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: TRAIL_EASE }}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#F5C563]/45 bg-[#2E0020]/50 px-4 py-1.5 text-xs font-bold tracking-[0.18em] uppercase text-[#F5C563] backdrop-blur-sm"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{config.editionLabel}</span>
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.14, ease: TRAIL_EASE }}
            className="mx-auto mt-5 max-w-4xl text-balance font-display text-[clamp(2.2rem,5.8vw,4.5rem)] font-extrabold leading-[1.06] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]"
          >
            {config.title}
          </motion.h1>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.22, ease: TRAIL_EASE }}
            className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-medium text-[#FCE9EE] sm:text-base"
          >
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#F5C563]" />
              {config.dateLabel}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#F5C563]" />
              {config.venueLabel}
            </span>
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.28, ease: TRAIL_EASE }}
            className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#F5DCE4] sm:text-base"
          >
            {config.subtitle}
          </motion.p>

          {/* Live Countdown */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.34, ease: TRAIL_EASE }}
            className="mx-auto mt-9 grid max-w-xl grid-cols-4 gap-2.5 sm:gap-4"
            aria-label="Festival countdown"
          >
            {countdownUnits.map((unit) => (
              <div
                key={unit.label}
                className="rounded-2xl border border-[#F5C563]/40 bg-[#2E0020]/65 px-2 py-3.5 shadow-xl shadow-black/35 backdrop-blur-md sm:py-5"
              >
                <div className="font-display text-2xl font-extrabold text-[#F5C563] tabular-nums sm:text-4xl">
                  {unit.value}
                </div>
                <div className="mt-1 text-[10px] font-semibold tracking-wider uppercase text-[#F5DCE4] sm:text-xs">
                  {unit.label}
                </div>
              </div>
            ))}
          </motion.div>

          {/* CTA Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4, ease: TRAIL_EASE }}
            className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4"
          >
            <button
              type="button"
              onClick={() =>
                segmentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C563] via-[#E9B042] to-[#D4912A] px-7 text-sm font-bold text-[#2E0020] shadow-[0_12px_32px_rgba(245,197,99,0.35)] transition-transform hover:scale-[1.03] active:scale-[0.97] sm:w-auto"
            >
              <Trophy className="h-4 w-4" />
              <span>Choose Segment &amp; Register</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('my-registrations')}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#F5C563]/55 bg-[#2E0020]/65 px-6 text-sm font-semibold text-[#F5C563] backdrop-blur-sm transition-colors hover:border-[#F5C563] hover:bg-[#4A0024] sm:w-auto"
            >
              <ClipboardList className="h-4 w-4" />
              <span>My Registrations</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#F5C563]/35 bg-[#2E0020]/50 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:border-[#F5C563] hover:bg-[#4A0024]/80 sm:w-auto"
            >
              <QrCode className="h-4 w-4 text-[#F5C563]" />
              <span>Gate Scanner</span>
            </button>
          </motion.div>
        </div>

        {/* Parallax Mountain Ridges & Pine Forest Silhouettes */}
        <motion.svg
          style={{ y: backRidgeY }}
          aria-hidden="true"
          viewBox="0 0 1440 280"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-10 z-[5] h-48 w-full will-change-transform sm:h-64"
        >
          <path
            d="M0 280 L0 190 L130 120 L260 172 L410 80 L560 155 L720 62 L890 148 L1060 92 L1210 158 L1340 105 L1440 148 L1440 280 Z"
            fill="#4A0024"
            opacity="0.72"
          />
        </motion.svg>

        <motion.svg
          style={{ y: midRidgeY }}
          aria-hidden="true"
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-4 z-[8] h-40 w-full will-change-transform sm:h-52"
        >
          <path
            d="M0 260 L0 185 L180 108 L340 178 L520 96 L690 174 L860 104 L1030 170 L1240 94 L1440 172 L1440 260 Z"
            fill="#2E0020"
            opacity="0.9"
          />
        </motion.svg>

        <motion.svg
          style={{ y: pineY }}
          aria-hidden="true"
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[12] h-28 w-full will-change-transform sm:h-36"
        >
          <path
            d="M0 180 L0 142 L18 118 L28 140 L44 96 L62 138 L78 110 L96 144 L118 82 L138 142 L156 116 L176 146 L196 98 L216 144 L236 120 L258 148 L284 74 L310 144 L334 112 L354 146 L380 94 L402 142 L428 114 L448 146 L474 84 L498 142 L526 118 L548 148 L576 96 L602 142 L626 112 L648 148 L678 68 L708 142 L732 114 L756 146 L786 92 L812 144 L838 116 L864 148 L896 80 L924 142 L950 112 L974 146 L1004 98 L1030 144 L1056 118 L1082 148 L1110 72 L1138 142 L1164 114 L1190 146 L1220 96 L1246 142 L1272 116 L1298 148 L1328 82 L1356 142 L1382 114 L1408 146 L1428 104 L1440 132 L1440 180 Z"
            fill="#1D0014"
          />
        </motion.svg>
      </section>

      {/* Event Details & Segment Cards (each opens its own registration page) */}
      <section ref={segmentsRef} id="naf-segments" className="relative bg-[#1D0014] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT_CONFIG}
              transition={{ duration: 0.5, ease: TRAIL_EASE }}
              className="lg:sticky lg:top-28 lg:col-span-4"
            >
              <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#F5C563]">
                About the Festival
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
                Two Days of Adventure &amp; Leadership
              </h2>
              <p className="mt-5 text-sm leading-7 text-[#F5DCE4] sm:text-base">
                {config.description}
              </p>
              <div className="mt-6 space-y-2.5 text-sm text-[#FCE9EE]">
                <p className="inline-flex items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-[#F5C563]" />
                  <span>
                    {config.day1Label} &amp; {config.day2Label}
                  </span>
                </p>
                <p className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[#F5C563]" />
                  <span>{config.venueLabel}</span>
                </p>
              </div>
              <div className="mt-7 rounded-2xl border border-[#F5C563]/30 bg-[#2E0020]/60 p-4 text-xs leading-relaxed text-[#F5DCE4]">
                <p className="font-bold text-[#F5C563]">Join multiple segments with one ticket</p>
                <p className="mt-1">
                  Tap any segment to open its dedicated registration page. Sign in with your email (or Facebook), register for as many segments as you like (once per segment), and receive one unified QR ticket once verified.
                </p>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={VIEWPORT_CONFIG}
              transition={{ duration: 0.5, delay: 0.08, ease: TRAIL_EASE }}
              className="lg:col-span-8"
            >
              <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#F5C563]">
                  Event Segments ({segmentItems.length})
                </p>
                <p className="text-xs text-[#E8C5D0]/85">
                  Tap any card to open its registration page
                </p>
              </div>

              <div className="space-y-8">
                {(
                  [
                    {
                      key: 'indoor' as const,
                      label: 'Indoor Segments',
                      items: groupedSegments.indoor,
                      accent: 'text-[#F5C563] border-[#F5C563]/35 bg-[#F5C563]/10',
                    },
                    {
                      key: 'outdoor' as const,
                      label: 'Outdoor Segments',
                      items: groupedSegments.outdoor,
                      accent: 'text-[#FDBA74] border-[#FB923C]/40 bg-[#FB923C]/12',
                    },
                  ]
                )
                  .filter((group) => group.items.length > 0)
                  .map((group) => (
                    <div key={group.key} className="space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#F5C563]/20 pb-2">
                        <h3 className="font-display text-sm font-bold tracking-wide uppercase text-white sm:text-base">
                          {group.label}
                        </h3>
                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${group.accent}`}
                        >
                          {group.items.length}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {group.items.map((seg, idx) => (
                          <button
                            key={`${seg.category}-${seg.slug}`}
                            type="button"
                            onClick={() => onNavigate(`naf/segment/${seg.slug}`)}
                            className="group flex flex-col justify-between gap-3 rounded-2xl border border-[#F5C563]/25 bg-gradient-to-br from-[#3B0022] to-[#260016] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#F5C563] hover:shadow-[0_10px_28px_rgba(245,197,99,0.2)]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5C563]/15 font-mono text-xs font-bold text-[#F5C563]">
                                  {String(idx + 1).padStart(2, '0')}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="font-display text-sm font-bold leading-snug text-white group-hover:text-[#F5C563] sm:text-[15px]">
                                    {seg.name}
                                  </h4>
                                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#E8C5D0]/85">
                                    {seg.fee > 0 ? (
                                      <>
                                        <Wallet className="h-3 w-3 text-[#F5C563]" />
                                        <span className="text-[#F5C563]">Make payment &amp; register</span>
                                      </>
                                    ) : (
                                      <span>Free registration</span>
                                    )}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 rounded-xl border border-[#F5C563]/35 bg-black/30 px-2.5 py-1.5 font-mono text-xs font-bold text-[#F5C563] tabular-nums sm:text-sm">
                                {formatBdt(seg.fee)}
                              </div>
                            </div>

                            <div className="flex items-center justify-between border-t border-[#F5C563]/15 pt-2.5 text-[11px] font-semibold text-[#F5C563]">
                              <span>Register for {seg.name}</span>
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* How Registration Works */}
      <section
        className="relative border-t border-[#F5C563]/20 py-20 sm:py-24"
        style={{
          background: 'linear-gradient(160deg, #2E0020 0%, #4A0024 55%, #6A0426 100%)',
        }}
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold tracking-[0.2em] uppercase text-[#F5C563]">
              Simple 3-Step Flow
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">
              How Registration Works
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                icon: ShieldCheck,
                title: '1. Sign in / Create Account',
                body: 'Click any segment card above to open its page. Sign in with email & password (or Facebook) to keep your submissions secure and private.',
              },
              {
                icon: Wallet,
                title: '2. Make Payment',
                body: 'Fill Name, Phone, Institute, and Class. For paid segments, send the fee via bKash or Nagad Send Money and enter your sender number and Transaction ID.',
              },
              {
                icon: QrCode,
                title: '3. Get One Unified Ticket',
                body: 'Track Pending / Verified status in My Registrations. Once verified, download or print one QR ticket listing all your segments.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="rounded-2xl border border-[#F5C563]/30 bg-[#230016]/75 p-6 backdrop-blur-sm"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5C563]/15 text-[#F5C563]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{step.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#F5DCE4] sm:text-sm">
                    {step.body}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('my-registrations')}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C563] via-[#E9B042] to-[#D4912A] px-7 text-sm font-bold text-[#2E0020] shadow-lg"
            >
              <ClipboardList className="h-4 w-4" />
              <span>Open My Registrations</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

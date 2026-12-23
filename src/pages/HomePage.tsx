import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Mountain,
  Tent,
  Users,
} from 'lucide-react';
import type { ActivityItem, GalleryItem, SiteContent } from '../types/ndcac';
import { SafeImage } from '../components/SafeImage';
import { SlideVisual } from '../components/SlideVisual';
import { TopographicBg } from '../components/TopographicBg';
import { isSafeMediaUrl } from '../lib/urlSafety';
import { normalizeSlide } from '../lib/slideStyle';
import { REVEAL_UP, STAGGER_CONTAINER, STAGGER_ITEM, TRAIL_EASE, VIEWPORT_CONFIG } from '../lib/motion';

interface HomePageProps {
  siteContent: SiteContent;
  gallery: GalleryItem[];
  activities: ActivityItem[];
  onNavigate: (route: string) => void;
}

export function HomePage({ siteContent, gallery, activities, onNavigate }: HomePageProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const mediaY = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const copyY = useTransform(scrollYProgress, [0, 1], ['0%', '8%']);

  const safeVideo = isSafeMediaUrl(siteContent.heroVideoUrl);
  const layoutMode = siteContent.heroLayout === 'framed' ? 'framed' : 'full';

  const slides = useMemo(() => {
    const valid = (siteContent.heroSlides || [])
      .filter((s) => Boolean(isSafeMediaUrl(s.imageUrl)))
      .map((s) => normalizeSlide(s));
    if (valid.length > 0) return valid;
    return [
      normalizeSlide({
        id: 'default-hero',
        imageUrl: siteContent.heroImageUrl,
        caption: '',
        durationSeconds: 5,
      }),
    ];
  }, [siteContent.heroSlides, siteContent.heroImageUrl]);

  const [slideIdx, setSlideIdx] = useState(0);
  const activeSlideIdx = slideIdx < slides.length ? slideIdx : 0;
  const activeSlide = slides[activeSlideIdx];
  const activeDurationMs = activeSlide.durationSeconds * 1000;

  useEffect(() => {
    if (safeVideo || slides.length <= 1) return;
    const timer = window.setTimeout(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, activeDurationMs);
    return () => window.clearTimeout(timer);
  }, [activeSlideIdx, activeDurationMs, slides.length, safeVideo]);

  const stats = [
    { label: 'Founded', value: siteContent.statFounded || '1966' },
    { label: 'Years on the Trail', value: siteContent.statYears || '58+' },
    { label: 'Student Trekkers', value: siteContent.statMembers || '4,200+' },
    { label: 'Expeditions Led', value: siteContent.statExpeditions || '120+' },
  ];

  const introParagraphs = (siteContent.homeIntroBody || '')
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);

  const featuredGallery = gallery.slice(0, 3);
  const indoorCount = activities.filter((a) => a.wing === 'indoor').length;
  const outdoorCount = activities.filter((a) => a.wing === 'outdoor').length;

  const slideIndicators = !safeVideo && slides.length > 1 && (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Hero slideshow">
        {slides.map((s, idx) => {
          const isActive = idx === activeSlideIdx;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Show slide ${idx + 1}${s.caption ? `: ${s.caption}` : ''}`}
              onClick={() => setSlideIdx(idx)}
              className="group flex min-h-[32px] items-center py-2 focus-visible:outline-none"
            >
              <span
                className={`relative block h-1.5 overflow-hidden rounded-full transition-all duration-300 ${
                  isActive ? 'w-10 bg-white/25' : 'w-4 bg-white/30 group-hover:bg-white/55'
                }`}
              >
                {isActive && (
                  <motion.span
                    key={`progress-${activeSlide.id}-${activeSlideIdx}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: activeDurationMs / 1000, ease: 'linear' }}
                    className="absolute inset-0 origin-left rounded-full bg-[#FB923C]"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
      <span className="font-mono text-[11px] text-[#8CA89A] tabular-nums">
        {String(activeSlideIdx + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
      </span>
    </div>
  );

  return (
    <div className="relative">
      {layoutMode === 'framed' ? (
        /* Framed Card Hero Layout (default: keeps thumbnails crisp & balanced) */
        <section
          ref={heroRef}
          className="relative overflow-hidden bg-[#06120D] pt-24 pb-16 sm:pt-28 sm:pb-20 lg:pt-32 lg:pb-24 topo-surface"
        >
          <TopographicBg />
          {/* Ambient radial glow behind the framed card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-[8%] top-[18%] h-[360px] w-[360px] rounded-full bg-[#F97316]/12 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[4%] bottom-[8%] h-[320px] w-[320px] rounded-full bg-[#22C55E]/10 blur-[100px]"
          />

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Copy Zone */}
              <motion.div style={{ y: copyY }} className="lg:col-span-7">
                <motion.p
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, ease: TRAIL_EASE }}
                  className="text-xs font-medium tracking-wider text-[#FB923C] sm:text-sm"
                >
                  {siteContent.clubFullName}
                </motion.p>

                <motion.h1
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.06, ease: TRAIL_EASE }}
                  className="mt-3 max-w-2xl text-balance font-display text-[clamp(2.15rem,4.6vw,3.85rem)] font-extrabold leading-[1.09] tracking-tight text-[#F2F7F4]"
                >
                  {siteContent.heroTitle}
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.56, delay: 0.14, ease: TRAIL_EASE }}
                  className="mt-5 max-w-xl text-sm leading-relaxed text-[#D8E7DF] sm:text-base sm:leading-7"
                >
                  {siteContent.heroSubtitle}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.22, ease: TRAIL_EASE }}
                  className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4"
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onNavigate('indoor-outdoor')}
                    className="btn-trail-primary group flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold sm:w-auto"
                  >
                    <span className="relative z-10">{siteContent.heroCtaLabel || 'Explore Indoor & Outdoor'}</span>
                    <ArrowRight className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onNavigate('about')}
                    className="btn-trail-secondary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold sm:w-auto"
                  >
                    <span>About the Club</span>
                  </motion.button>
                </motion.div>

                <div className="mt-8">{slideIndicators}</div>
              </motion.div>

              {/* Right Framed Slideshow Card */}
              <motion.div
                style={{ y: mediaY }}
                initial={{ opacity: 0, scale: 0.95, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.12, ease: TRAIL_EASE }}
                className="flex justify-center lg:col-span-5 lg:justify-end"
              >
                <div className="relative w-full max-w-[380px] sm:max-w-[430px] lg:max-w-[460px]">
                  <div className="group relative aspect-square w-full overflow-hidden rounded-3xl border border-[#295E49]/80 bg-[#0B1F17] shadow-2xl shadow-black/50">
                    {safeVideo ? (
                      <video
                        src={safeVideo}
                        poster={isSafeMediaUrl(siteContent.heroImageUrl)}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={activeSlide.id}
                          initial={{ opacity: 0, scale: 1.04 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.55, ease: TRAIL_EASE }}
                          className="absolute inset-0 h-full w-full"
                        >
                          <SlideVisual slide={activeSlide} loading="eager" />
                        </motion.div>
                      </AnimatePresence>
                    )}

                    {/* Prev / Next touch-friendly card controls */}
                    {!safeVideo && slides.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                          className="absolute left-3 top-1/2 z-10 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#06120D]/60 text-white backdrop-blur-sm transition-opacity hover:border-[#FB923C] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label="Previous slide"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                          className="absolute right-3 top-1/2 z-10 flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#06120D]/60 text-white backdrop-blur-sm transition-opacity hover:border-[#FB923C] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label="Next slide"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </>
                    )}

                    {/* Caption bar inside bottom of framed card */}
                    {!safeVideo && activeSlide.caption && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-5 pb-4 pt-8">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={activeSlide.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.25 }}
                            className="font-display text-sm font-semibold text-[#F2F7F4] drop-shadow"
                          >
                            {activeSlide.caption}
                          </motion.p>
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>
      ) : (
        /* Full-Screen Banner Hero Layout (great for high-resolution wide landscape photos) */
        <section
          ref={heroRef}
          className="relative flex min-h-[88svh] w-full items-end overflow-hidden bg-[#06120D] pt-20 pb-14 sm:min-h-[92svh] sm:pb-20"
        >
          <motion.div
            style={{ y: mediaY }}
            className="absolute inset-0 z-0 will-change-transform"
          >
            {safeVideo ? (
              <video
                src={safeVideo}
                poster={isSafeMediaUrl(siteContent.heroImageUrl)}
                autoPlay
                loop
                muted
                playsInline
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <AnimatePresence mode="sync" initial={false}>
                <motion.div
                  key={activeSlide.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: TRAIL_EASE }}
                  className="absolute inset-0 h-full w-full"
                >
                  <SlideVisual slide={activeSlide} loading="eager" strongerOverlay />
                </motion.div>
              </AnimatePresence>
            )}
          </motion.div>

          {/* Subtle Prev / Next controls for full-screen slideshow */}
          {!safeVideo && slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                className="absolute left-3 top-1/2 z-20 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#06120D]/45 text-white backdrop-blur-sm transition-colors hover:border-[#FB923C] hover:bg-[#06120D]/75 sm:left-5"
                aria-label="Previous slide"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                className="absolute right-3 top-1/2 z-20 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#06120D]/45 text-white backdrop-blur-sm transition-colors hover:border-[#FB923C] hover:bg-[#06120D]/75 sm:right-5"
                aria-label="Next slide"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <motion.div
            style={{ y: copyY }}
            className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8"
          >
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: TRAIL_EASE }}
              className="text-xs font-medium tracking-wider text-[#FB923C] sm:text-sm"
            >
              {siteContent.clubFullName}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, delay: 0.08, ease: TRAIL_EASE }}
              className="mt-3 max-w-3xl text-balance font-display text-[clamp(2.2rem,5.4vw,4.25rem)] font-extrabold leading-[1.08] tracking-tight text-[#F2F7F4]"
            >
              {siteContent.heroTitle}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.58, delay: 0.16, ease: TRAIL_EASE }}
              className="mt-5 max-w-2xl text-sm leading-relaxed text-[#D8E7DF] sm:text-base sm:leading-7"
            >
              {siteContent.heroSubtitle}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.54, delay: 0.24, ease: TRAIL_EASE }}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('indoor-outdoor')}
                className="btn-trail-primary group flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold sm:w-auto"
              >
                <span className="relative z-10">{siteContent.heroCtaLabel || 'Explore Indoor & Outdoor'}</span>
                <ArrowRight className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('about')}
                className="btn-trail-secondary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-7 py-3 text-sm font-semibold sm:w-auto"
              >
                <span>About the Club</span>
              </motion.button>
            </motion.div>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              {slideIndicators}
              {!safeVideo && activeSlide.caption && (
                <span className="hidden text-xs text-[#C8DAD0]/85 sm:inline">
                  {activeSlide.caption}
                </span>
              )}
            </div>
          </motion.div>
        </section>
      )}

      {/* Legacy Metrics Strip */}
      <section className="relative border-y border-[#1C4736]/80 bg-[#0B1F17]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            className="grid grid-cols-2 divide-y divide-[#1C4736]/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          >
            {stats.map((stat) => (
              <motion.div
                key={stat.label}
                variants={STAGGER_ITEM}
                className="flex flex-col items-start justify-center px-3 py-7 sm:px-6 sm:py-9"
              >
                <span className="font-display text-2xl font-bold tracking-tight text-[#FB923C] tabular-nums sm:text-3xl">
                  {stat.value}
                </span>
                <span className="mt-1 text-xs font-medium text-[#A5BEB1] sm:text-sm">
                  {stat.label}
                </span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Mission & Club Intro */}
      <section className="relative overflow-hidden bg-[#081711] py-20 sm:py-28 topo-surface">
        <TopographicBg />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <motion.div
              variants={REVEAL_UP}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_CONFIG}
              className="lg:col-span-6"
            >
              <p className="text-xs font-medium tracking-wider text-[#FB923C]">
                Who We Are
              </p>
              <h2 className="mt-2 text-balance font-display text-3xl font-bold tracking-tight text-[#F2F7F4] sm:text-4xl">
                {siteContent.homeIntroTitle}
              </h2>
              <div className="mt-6 space-y-4 text-sm leading-7 text-[#C8DAD0] sm:text-base">
                {introParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <motion.button
                  type="button"
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onNavigate('administration')}
                  className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#FB923C] hover:text-[#F97316]"
                >
                  <span>Meet Administration</span>
                  <ArrowUpRight className="h-4 w-4" />
                </motion.button>
                <span className="self-center text-[#295E49]" aria-hidden="true">
                  /
                </span>
                <motion.button
                  type="button"
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onNavigate('community')}
                  className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#C8DAD0] hover:text-[#F2F7F4]"
                >
                  <span>Our Community</span>
                  <ArrowUpRight className="h-4 w-4" />
                </motion.button>
              </div>
            </motion.div>

            <motion.div
              variants={REVEAL_UP}
              custom={0.12}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_CONFIG}
              className="lg:col-span-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('indoor-outdoor')}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1C4736] bg-[#0E261D] p-6 text-left transition-colors hover:border-[#F97316]/60"
                >
                  <Compass className="h-7 w-7 text-[#FB923C]" strokeWidth={1.8} />
                  <div className="mt-6">
                    <h3 className="font-display text-lg font-semibold text-[#F2F7F4]">
                      Indoor Wing
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A5BEB1]">
                      Navigation, knot-tying, leadership workshops, and pre-trek briefings ({indoorCount} programs).
                    </p>
                  </div>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('indoor-outdoor')}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1C4736] bg-[#0E261D] p-6 text-left transition-colors hover:border-[#F97316]/60"
                >
                  <Mountain className="h-7 w-7 text-[#4ADE80]" strokeWidth={1.8} />
                  <div className="mt-6">
                    <h3 className="font-display text-lg font-semibold text-[#F2F7F4]">
                      Outdoor Wing
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A5BEB1]">
                      Ridge expeditions, overnight camps, river trails, and eco-walks ({outdoorCount} programs).
                    </p>
                  </div>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('community')}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1C4736] bg-[#0E261D] p-6 text-left transition-colors hover:border-[#F97316]/60"
                >
                  <Users className="h-7 w-7 text-[#FB923C]" strokeWidth={1.8} />
                  <div className="mt-6">
                    <h3 className="font-display text-lg font-semibold text-[#F2F7F4]">
                      Brotherhood
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A5BEB1]">
                      Peer mentorship linking freshers, senior leads, and faculty guidance.
                    </p>
                  </div>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('alumni')}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1C4736] bg-[#0E261D] p-6 text-left transition-colors hover:border-[#F97316]/60"
                >
                  <Tent className="h-7 w-7 text-[#4ADE80]" strokeWidth={1.8} />
                  <div className="mt-6">
                    <h3 className="font-display text-lg font-semibold text-[#F2F7F4]">
                      Alumni Legacy
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A5BEB1]">
                      Six decades of explorers supporting OBAC from across the globe.
                    </p>
                  </div>
                </motion.button>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Featured Gallery Preview */}
      {featuredGallery.length > 0 && (
        <section className="border-t border-[#1C4736]/80 bg-[#0B1F17] py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#FB923C]">
                  From the Field
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#F2F7F4] sm:text-3xl">
                  Trail Gallery Highlights
                </h2>
              </div>
              <motion.button
                type="button"
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onNavigate('gallery')}
                className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#FB923C] hover:text-[#F97316]"
              >
                <span>View Full Gallery</span>
                <ArrowRight className="h-4 w-4" />
              </motion.button>
            </div>

            <motion.div
              variants={STAGGER_CONTAINER}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_CONFIG}
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              {featuredGallery.map((item) => (
                <motion.button
                  key={item.id}
                  type="button"
                  variants={STAGGER_ITEM}
                  whileHover={{ y: -5 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('gallery')}
                  className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#1C4736] bg-[#081711] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06120D]/90 via-[#06120D]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-xs text-[#FB923C]">
                      {item.category}
                      {item.location ? ` · ${item.location}` : ''}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-semibold text-[#F2F7F4]">
                      {item.title}
                    </h3>
                  </div>
                </motion.button>
              ))}
            </motion.div>
          </div>
        </section>
      )}
    </div>
  );
}

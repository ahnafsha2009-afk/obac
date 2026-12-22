import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, MapPin, Calendar, Expand } from 'lucide-react';
import type { GalleryCategory, GalleryItem } from '../types/ndcac';
import { SafeImage } from '../components/SafeImage';
import { SPRING_SNAPPY, TRAIL_EASE } from '../lib/motion';

interface GalleryPageProps {
  gallery: GalleryItem[];
}

const FILTERS: Array<'All' | GalleryCategory> = ['All', 'Outdoor', 'Indoor', 'Camping', 'Community'];

export function GalleryPage({ gallery }: GalleryPageProps) {
  const [filter, setFilter] = useState<'All' | GalleryCategory>('All');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const items = [...gallery]
    .sort((a, b) => a.order - b.order)
    .filter((item) => (filter === 'All' ? true : item.category === filter));

  const activeItem = selectedIdx !== null ? items[selectedIdx] ?? null : null;

  useEffect(() => {
    if (selectedIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedIdx(null);
      if (e.key === 'ArrowRight') setSelectedIdx((i) => (i === null ? null : (i + 1) % items.length));
      if (e.key === 'ArrowLeft') setSelectedIdx((i) => (i === null ? null : (i - 1 + items.length) % items.length));
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedIdx, items.length]);

  const handleFilterChange = (next: 'All' | GalleryCategory) => {
    setSelectedIdx(null);
    setFilter(next);
  };

  return (
    <div className="relative bg-[#081711] pt-24 pb-20 sm:pt-32 sm:pb-28 topo-surface">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: TRAIL_EASE }}
              className="text-xs font-medium tracking-wider text-[#FB923C]"
            >
              Visual Archive
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06, ease: TRAIL_EASE }}
              className="mt-2 font-display text-[clamp(2rem,4.4vw,3.3rem)] font-bold tracking-tight text-[#F2F7F4]"
            >
              Gallery
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: TRAIL_EASE }}
              className="mt-3 text-sm text-[#C8DAD0] sm:text-base"
            >
              Tap any photograph to inspect it full screen with swipe or arrow navigation.
            </motion.p>
          </div>

          {/* Interactive Filter Tabs */}
          <div
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-1.5"
            role="tablist"
            aria-label="Filter gallery photos"
          >
            {FILTERS.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleFilterChange(cat)}
                  className={`relative min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                    active ? 'text-[#06120D]' : 'text-[#C8DAD0] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="gallery-filter-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-[#F97316]"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid */}
        {items.length === 0 ? (
          <div className="mt-16 rounded-2xl border border-[#1C4736] bg-[#0B1F17] p-12 text-center">
            <p className="font-display text-lg font-semibold text-[#F2F7F4]">No photos in this category yet</p>
            <p className="mt-2 text-sm text-[#A5BEB1]">Add new expedition photos anytime from the Admin Panel.</p>
          </div>
        ) : (
          <motion.div
            layout
            className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            <AnimatePresence mode="popLayout">
              {items.map((item, idx) => (
                <motion.button
                  layout
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.34, ease: TRAIL_EASE }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setSelectedIdx(idx)}
                  className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#1C4736] bg-[#0B1F17] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                  aria-label={`Open ${item.title} in fullscreen`}
                >
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06120D]/90 via-[#06120D]/20 to-transparent opacity-90 transition-opacity group-hover:opacity-100" />
                  <div className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#06120D]/65 text-white backdrop-blur-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <Expand className="h-4 w-4" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-xs text-[#FB923C]">
                      {item.category}
                      {item.dateLabel ? ` · ${item.dateLabel}` : ''}
                    </p>
                    <h2 className="mt-1 font-display text-base font-semibold text-[#F2F7F4] sm:text-lg">
                      {item.title}
                    </h2>
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      <AnimatePresence>
        {activeItem && selectedIdx !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#040B08]/95 p-4 backdrop-blur-md sm:p-8"
            onClick={() => setSelectedIdx(null)}
            role="dialog"
            aria-modal="true"
            aria-label={activeItem.title}
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setSelectedIdx(null)}
              className="absolute right-4 top-4 z-20 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#295E49] bg-[#0B1F17]/90 text-white hover:border-[#F97316]"
              aria-label="Close lightbox"
            >
              <X className="h-5 w-5" />
            </motion.button>

            {items.length > 1 && (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedIdx((selectedIdx - 1 + items.length) % items.length);
                  }}
                  className="absolute left-3 top-1/2 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 items-center justify-center rounded-full border border-[#295E49] bg-[#0B1F17]/85 text-white hover:border-[#F97316] sm:left-6"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="h-6 w-6" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedIdx((selectedIdx + 1) % items.length);
                  }}
                  className="absolute right-3 top-1/2 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 items-center justify-center rounded-full border border-[#295E49] bg-[#0B1F17]/85 text-white hover:border-[#F97316] sm:right-6"
                  aria-label="Next photo"
                >
                  <ChevronRight className="h-6 w-6" />
                </motion.button>
              </>
            )}

            <motion.div
              key={activeItem.id}
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.28, ease: TRAIL_EASE }}
              drag={items.length > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_e, info) => {
                if (info.offset.x < -70) setSelectedIdx((selectedIdx + 1) % items.length);
                if (info.offset.x > 70) setSelectedIdx((selectedIdx - 1 + items.length) % items.length);
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[90svh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#1C4736] bg-[#0B1F17] shadow-2xl"
            >
              <div className="relative flex-1 overflow-hidden bg-black">
                <SafeImage
                  src={activeItem.imageUrl}
                  alt={activeItem.title}
                  loading="eager"
                  className="max-h-[65svh] w-full object-contain"
                />
              </div>
              <div className="flex flex-col gap-2 border-t border-[#1C4736] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F2F7F4] sm:text-xl">
                    {activeItem.title}
                  </h3>
                  {activeItem.caption && (
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#C8DAD0] sm:text-sm">
                      {activeItem.caption}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#A5BEB1] shrink-0">
                  {activeItem.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#FB923C]" />
                      {activeItem.location}
                    </span>
                  )}
                  {activeItem.dateLabel && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#FB923C]" />
                      {activeItem.dateLabel}
                    </span>
                  )}
                  <span className="font-mono text-[#8CA89A] tabular-nums">
                    {selectedIdx + 1} / {items.length}
                  </span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

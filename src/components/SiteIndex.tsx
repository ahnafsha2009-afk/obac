import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import type { CustomPage } from '../types/ndcac';
import { BUILT_IN_INDEX_PAGES } from '../lib/defaultData';
import { STAGGER_CONTAINER, STAGGER_ITEM, VIEWPORT_CONFIG } from '../lib/motion';

interface SiteIndexProps {
  customPages: CustomPage[];
  activeRoute: string;
  onNavigate: (route: string) => void;
}

export function SiteIndex({ customPages, activeRoute, onNavigate }: SiteIndexProps) {
  const entries = [
    ...BUILT_IN_INDEX_PAGES.map((p) => ({
      id: p.id,
      title: p.label,
      summary: p.summary,
    })),
    ...customPages
      .filter((p) => p.visible)
      .sort((a, b) => a.order - b.order)
      .map((p) => ({
        id: `page/${p.slug}`,
        title: p.title,
        summary: p.summary,
      })),
  ];

  return (
    <section
      aria-label="Website Index"
      className="relative border-t border-[#1C4736]/80 bg-[#0A1C15] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#FB923C]">
              Directory
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#F2F7F4] sm:text-3xl">
              Index
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#A5BEB1]">
            Quick access to every section across Notre Dame College Adventure Club.
          </p>
        </div>

        <motion.div
          variants={STAGGER_CONTAINER}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-[#1C4736]/80 bg-[#1C4736]/50 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {entries.map((entry, index) => {
            const isActive = activeRoute === entry.id;
            return (
              <motion.button
                key={entry.id}
                type="button"
                variants={STAGGER_ITEM}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => onNavigate(entry.id)}
                className={`group flex min-h-[118px] flex-col justify-between bg-[#0B1F17] p-5 text-left transition-colors duration-200 hover:bg-[#112D22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F97316] ${
                  isActive ? 'bg-[#123125]' : ''
                }`}
              >
                <div className="flex w-full items-start justify-between gap-3">
                  <span className="font-mono text-[11px] text-[#8CA89A] tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#8CA89A] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F97316]" />
                </div>
                <div className="mt-4">
                  <h3
                    className={`font-display text-base font-semibold transition-colors ${
                      isActive ? 'text-[#FB923C]' : 'text-[#F2F7F4] group-hover:text-[#FB923C]'
                    }`}
                  >
                    {entry.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#A5BEB1]">
                    {entry.summary}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

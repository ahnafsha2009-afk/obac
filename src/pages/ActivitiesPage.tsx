import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Compass, Mountain, MapPin, CalendarClock } from 'lucide-react';
import type { ActivityItem } from '../types/ndcac';
import { SafeImage } from '../components/SafeImage';
import { TopographicBg } from '../components/TopographicBg';
import { SPRING_SNAPPY, STAGGER_CONTAINER, STAGGER_ITEM, TRAIL_EASE, VIEWPORT_CONFIG } from '../lib/motion';

interface ActivitiesPageProps {
  activities: ActivityItem[];
}

type WingFilter = 'all' | 'indoor' | 'outdoor';

function WingSection({
  title,
  subtitle,
  icon,
  accentClass,
  items,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentClass: string;
  items: ActivityItem[];
}) {
  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-2 border-b border-[#1C4736]/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F291F] ${accentClass}`}>
            {icon}
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F2F7F4] sm:text-3xl">
              {title}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#A5BEB1]">{subtitle}</p>
          </div>
        </div>
        <span className="font-mono text-xs text-[#8CA89A] tabular-nums">
          {items.length} {items.length === 1 ? 'program' : 'programs'}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#1C4736] bg-[#0B1F17] p-8 text-center text-sm text-[#A5BEB1]">
          No activities listed in this wing yet. Add entries via the Admin Panel.
        </div>
      ) : (
        <motion.div
          variants={STAGGER_CONTAINER}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {items.map((item) => (
            <motion.article
              key={item.id}
              variants={STAGGER_ITEM}
              whileHover={{ y: -4 }}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#1C4736] bg-[#0B1F17] transition-colors hover:border-[#F97316]/55"
            >
              {item.imageUrl && (
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#0F291F]">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-6">
                <h3 className="font-display text-lg font-semibold text-[#F2F7F4]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm font-medium text-[#C8DAD0]">
                  {item.summary}
                </p>
                {item.description && (
                  <p className="mt-3 flex-1 text-xs leading-relaxed text-[#A5BEB1]">
                    {item.description}
                  </p>
                )}

                {(item.locationLabel || item.scheduleLabel) && (
                  <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#1C4736]/70 pt-4 text-xs text-[#A5BEB1]">
                    {item.locationLabel && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#FB923C]" />
                        {item.locationLabel}
                      </span>
                    )}
                    {item.scheduleLabel && (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5 text-[#4ADE80]" />
                        {item.scheduleLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </motion.article>
          ))}
        </motion.div>
      )}
    </section>
  );
}

export function ActivitiesPage({ activities }: ActivitiesPageProps) {
  const [filter, setFilter] = useState<WingFilter>('all');

  const sorted = [...activities].sort((a, b) => a.order - b.order);
  const indoorItems = sorted.filter((a) => a.wing === 'indoor');
  const outdoorItems = sorted.filter((a) => a.wing === 'outdoor');

  const tabs: Array<{ id: WingFilter; label: string }> = [
    { id: 'all', label: 'All Wings' },
    { id: 'indoor', label: 'Indoor' },
    { id: 'outdoor', label: 'Outdoor' },
  ];

  return (
    <div className="relative bg-[#081711] pt-24 pb-20 sm:pt-32 sm:pb-28 topo-surface">
      <TopographicBg />
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: TRAIL_EASE }}
              className="text-xs font-medium tracking-wider text-[#FB923C]"
            >
              Wings & Programs
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06, ease: TRAIL_EASE }}
              className="mt-2 font-display text-[clamp(2rem,4.4vw,3.3rem)] font-bold tracking-tight text-[#F2F7F4]"
            >
              Indoor & Outdoor
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: TRAIL_EASE }}
              className="mt-3 text-sm text-[#C8DAD0] sm:text-base"
            >
              Every expedition begins indoors with preparation and culminates outdoors on the trail.
            </motion.p>
          </div>

          <div
            className="flex items-center gap-1.5 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-1.5 self-start lg:self-auto"
            role="tablist"
            aria-label="Filter club wings"
          >
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`relative min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
                    active ? 'text-[#06120D]' : 'text-[#C8DAD0] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="wing-filter-pill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-lg bg-[#F97316]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={filter}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: TRAIL_EASE }}
            className="mt-14 space-y-20"
          >
            {(filter === 'all' || filter === 'indoor') && (
              <WingSection
                title="Indoor Wing"
                subtitle="Campus workshops building navigation, knot-tying, first aid, and expedition leadership."
                icon={<Compass className="h-5 w-5" />}
                accentClass="text-[#FB923C]"
                items={indoorItems}
              />
            )}

            {(filter === 'all' || filter === 'outdoor') && (
              <WingSection
                title="Outdoor Wing"
                subtitle="Guided hill-tracts treks, overnight ridge camping, river crossings, and eco-trails."
                icon={<Mountain className="h-5 w-5" />}
                accentClass="text-[#4ADE80]"
                items={outdoorItems}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

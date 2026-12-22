import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ShieldCheck, ArrowUpRight, ChevronDown } from 'lucide-react';
import type { CustomPage } from '../types/ndcac';
import { TRAIL_EASE, SPRING_SNAPPY } from '../lib/motion';

export interface NavItem {
  id: string;
  label: string;
  isCustom?: boolean;
}

interface HeaderProps {
  activeRoute: string;
  onNavigate: (route: string) => void;
  onOpenAdmin: () => void;
  customPages: CustomPage[];
  isAdminAuthed: boolean;
}

export const BUILT_IN_NAV: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'community', label: 'Community' },
  { id: 'administration', label: 'Administration' },
  { id: 'alumni', label: 'Alumni' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'indoor-outdoor', label: 'Indoor & Outdoor' },
];

export function Header({
  activeRoute,
  onNavigate,
  onOpenAdmin,
  customPages,
  isAdminAuthed,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const visibleCustomPages: NavItem[] = customPages
    .filter((p) => p.visible)
    .sort((a, b) => a.order - b.order)
    .map((p) => ({ id: `page/${p.slug}`, label: p.title, isCustom: true }));

  const allNavItems: NavItem[] = [...BUILT_IN_NAV, ...visibleCustomPages];

  const handleSelect = (id: string) => {
    setMenuOpen(false);
    setMoreOpen(false);
    onNavigate(id);
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ${
          scrolled
            ? 'bg-[#081711]/90 backdrop-blur-md border-b border-[#1C4736]/80 shadow-lg shadow-black/20'
            : 'bg-gradient-to-b from-[#06120D]/85 via-[#06120D]/45 to-transparent border-b border-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Brand Wordmark */}
          <motion.button
            type="button"
            onClick={() => handleSelect('home')}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-1.5 py-1 text-left font-display text-lg font-extrabold tracking-tight text-[#F2F7F4] transition-colors hover:text-[#FDBA74] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
            aria-label="OBAC Home"
          >
            <img
              src="/assets/aistudio/Untitled_Design__5__d1640177.png"
              alt="OBAC Emblem"
              className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_0_8px_rgba(245,158,11,0.35)]"
            />
            <span>OBAC</span>
          </motion.button>

          {/* Desktop Navigation (xl+) */}
          <nav
            className="btn-nav-rail hidden xl:flex items-center gap-0.5 rounded-2xl p-1 text-[12.5px] font-semibold 2xl:gap-1 2xl:text-[13px]"
            aria-label="Primary navigation"
          >
            {BUILT_IN_NAV.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={isActive ? undefined : { y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleSelect(item.id)}
                  className={`btn-nav-item shrink-0 whitespace-nowrap rounded-xl px-2.5 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] 2xl:px-3.5 ${
                    isActive
                      ? 'text-[#06120D] hover:bg-transparent'
                      : 'text-[#DCE9E1] hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-surface"
                      transition={SPRING_SNAPPY}
                      className="btn-nav-active-surface absolute inset-0 rounded-xl"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </motion.button>
              );
            })}

            {visibleCustomPages.length > 0 && visibleCustomPages.length <= 2 &&
              visibleCustomPages.map((item) => {
                const isActive = activeRoute === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={isActive ? undefined : { y: -1 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleSelect(item.id)}
                    className={`btn-nav-item shrink-0 whitespace-nowrap rounded-xl px-2.5 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] 2xl:px-3.5 ${
                      isActive
                        ? 'text-[#06120D] hover:bg-transparent'
                        : 'text-[#DCE9E1] hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="nav-active-surface"
                        transition={SPRING_SNAPPY}
                        className="btn-nav-active-surface absolute inset-0 rounded-xl"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </motion.button>
                );
              })}

            {visibleCustomPages.length > 2 && (
              <div className="relative">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setMoreOpen((v) => !v)}
                  className={`btn-nav-item flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-3.5 py-2 ${
                    moreOpen
                      ? 'bg-[#1C4736]/75 text-white'
                      : 'text-[#DCE9E1] hover:text-white'
                  }`}
                >
                  <span className="relative z-10">More Pages</span>
                  <ChevronDown
                    className={`relative z-10 h-3.5 w-3.5 transition-transform duration-200 ${
                      moreOpen ? 'rotate-180 text-[#FB923C]' : 'opacity-80'
                    }`}
                  />
                </motion.button>
                <AnimatePresence>
                  {moreOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: TRAIL_EASE }}
                      className="btn-nav-rail absolute right-0 top-full mt-2.5 w-56 rounded-2xl p-2 shadow-2xl shadow-black/50"
                    >
                      {visibleCustomPages.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => handleSelect(cp.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                            activeRoute === cp.id
                              ? 'btn-nav-active-surface text-[#06120D]'
                              : 'text-[#DCE9E1] hover:bg-[#133427] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{cp.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </nav>

          {/* Compact Desktop (lg) glass rail */}
          <nav
            className="btn-nav-rail hidden lg:flex xl:hidden items-center gap-0.5 rounded-2xl p-1 text-[11.5px] font-semibold"
            aria-label="Primary navigation"
          >
            {BUILT_IN_NAV.map((item) => {
              const isActive = activeRoute === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleSelect(item.id)}
                  className={`btn-nav-item shrink-0 whitespace-nowrap rounded-xl px-2 py-1.5 ${
                    isActive
                      ? 'text-[#06120D] hover:bg-transparent'
                      : 'text-[#DCE9E1] hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-surface-lg"
                      transition={SPRING_SNAPPY}
                      className="btn-nav-active-surface absolute inset-0 rounded-xl"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </motion.button>
              );
            })}

            {visibleCustomPages.length > 0 && (
              <div className="relative">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setMoreOpen((v) => !v)}
                  className={`btn-nav-item flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-xl px-2 py-1.5 ${
                    visibleCustomPages.some((p) => p.id === activeRoute)
                      ? 'btn-nav-active-surface text-[#06120D]'
                      : moreOpen
                        ? 'bg-[#1C4736]/75 text-white'
                        : 'text-[#DCE9E1] hover:text-white'
                  }`}
                >
                  <span className="relative z-10">NAF</span>
                  <ChevronDown
                    className={`relative z-10 h-3 w-3 transition-transform duration-200 ${
                      moreOpen ? 'rotate-180' : ''
                    }`}
                  />
                </motion.button>
                <AnimatePresence>
                  {moreOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: TRAIL_EASE }}
                      className="btn-nav-rail absolute right-0 top-full mt-2.5 w-52 rounded-2xl p-2 shadow-2xl shadow-black/50"
                    >
                      {visibleCustomPages.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => handleSelect(cp.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            activeRoute === cp.id
                              ? 'btn-nav-active-surface text-[#06120D]'
                              : 'text-[#DCE9E1] hover:bg-[#133427] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{cp.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </nav>

          {/* Action Zone: Neon Admin Panel Button + Mobile Hamburger */}
          <div className="flex shrink-0 items-center gap-2.5">
            <motion.button
              type="button"
              onClick={onOpenAdmin}
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.95 }}
              className={`flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDBA74] ${
                activeRoute === 'admin' || isAdminAuthed
                  ? 'btn-admin-neon-active'
                  : 'btn-admin-neon'
              }`}
            >
              <ShieldCheck className="relative z-10 h-4 w-4 shrink-0" strokeWidth={2.3} />
              <span className="relative z-10">Admin Panel</span>
            </motion.button>

            <motion.button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              whileTap={{ scale: 0.92 }}
              className="flex lg:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#295E49] bg-[#0F291F]/85 text-[#F2F7F4] transition-colors hover:border-[#F97316]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              <AnimatePresence mode="wait" initial={false}>
                {menuOpen ? (
                  <motion.span
                    key="close"
                    initial={{ rotate: -90, opacity: 0 }}
                    animate={{ rotate: 0, opacity: 1 }}
                    exit={{ rotate: 90, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    <X className="h-5 w-5" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="open"
                    initial={{ rotate: 90, opacity: 0 }}
                    animate={{ rotate: 0, opacity: 1 }}
                    exit={{ rotate: -90, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Menu className="h-5 w-5" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>

      </header>

      {/* Mobile / Tablet Slide-In Drawer */}
      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.34, ease: TRAIL_EASE }}
              className="absolute right-0 top-0 bottom-0 flex w-[min(86vw,340px)] flex-col border-l border-[#1C4736] bg-[#0B1F17] pt-20 pb-8 shadow-2xl"
              aria-label="Mobile navigation menu"
            >
              <div className="flex-1 overflow-y-auto px-5">
                <p className="mb-3 text-xs font-medium tracking-wider text-[#8CA89A]">
                  Navigate OBAC
                </p>
                <ul className="space-y-2">
                  {allNavItems.map((item, idx) => {
                    const isActive = activeRoute === item.id;
                    return (
                      <motion.li
                        key={item.id}
                        initial={{ opacity: 0, x: 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.04 * idx, duration: 0.28, ease: TRAIL_EASE }}
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => handleSelect(item.id)}
                          className={`flex min-h-[50px] w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-semibold transition-all ${
                            isActive
                              ? 'btn-nav-mobile-active text-[#FDBA74]'
                              : 'btn-nav-mobile text-[#E3EFE8] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          {isActive ? (
                            <span className="h-2 w-2 rounded-full bg-[#F97316] shadow-[0_0_10px_#f97316]" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4 text-[#8CA89A]" />
                          )}
                        </motion.button>
                      </motion.li>
                    );
                  })}
                </ul>
              </div>

              <div className="mt-4 border-t border-[#1C4736]/80 px-5 pt-5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F97316] px-4 py-3 text-sm font-semibold text-[#06120D] transition-colors hover:bg-[#FB923C]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Open Admin Panel</span>
                </motion.button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

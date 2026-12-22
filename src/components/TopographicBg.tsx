import { motion } from 'framer-motion';

export function TopographicBg({ className = '' }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
      aria-hidden="true"
    >
      <motion.svg
        viewBox="0 0 1200 600"
        fill="none"
        className="h-full w-full opacity-[0.09]"
        preserveAspectRatio="xMidYMid slice"
        initial={{ scale: 1.02 }}
        animate={{ scale: [1.02, 1.05, 1.02] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path
          d="M-80 420C140 310 260 480 480 350C700 220 820 410 1050 280C1180 210 1240 240 1290 220"
          stroke="#4ADE80"
          strokeWidth="1.2"
        />
        <path
          d="M-60 470C160 350 300 520 530 390C760 260 880 450 1100 320C1210 260 1260 280 1300 270"
          stroke="#4ADE80"
          strokeWidth="1"
        />
        <path
          d="M-90 360C120 260 240 420 450 290C660 160 800 350 1020 220C1160 140 1220 180 1280 150"
          stroke="#F97316"
          strokeWidth="0.9"
          strokeDasharray="6 8"
        />
        <path
          d="M-40 290C180 190 310 340 520 210C730 80 860 280 1080 150C1190 90 1250 110 1310 90"
          stroke="#4ADE80"
          strokeWidth="0.8"
        />
        <path
          d="M-50 530C190 430 350 560 580 450C810 340 940 500 1150 390C1240 340 1290 360 1320 350"
          stroke="#F97316"
          strokeWidth="0.8"
        />
      </motion.svg>
    </div>
  );
}

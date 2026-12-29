import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { db, auth } from '../firebase';
import {
  doc,
  updateDoc,
  setDoc,
  addDoc,
  collection,
  serverTimestamp,
  increment,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { useLanguage } from '../LanguageContext';

interface RouletteGameProps {
  onClose: () => void;
  userBalance: number;
  onUpdateBalance: (amount: number) => void;
}

// Authentic single-zero European Roulette wheel order (clockwise starting from top 0)
const WHEEL_NUMBERS = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27,
  13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1,
  20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36
]);

type BetKey = 'zero' | 'low12' | 'mid12' | 'high12' | 'red' | 'black' | 'odd' | 'even';

interface BetBoxConfig {
  key: BetKey;
  label: string;
  arLabel: string;
  multiplier: number;
  check: (num: number) => boolean;
}

const BET_BOXES: BetBoxConfig[] = [
  { key: 'zero', label: '0', arLabel: '0', multiplier: 36, check: (n) => n === 0 },
  { key: 'low12', label: '1-12', arLabel: '1-12', multiplier: 3, check: (n) => n >= 1 && n <= 12 },
  { key: 'mid12', label: '13-24', arLabel: '13-24', multiplier: 3, check: (n) => n >= 13 && n <= 24 },
  { key: 'high12', label: '25-36', arLabel: '25-36', multiplier: 3, check: (n) => n >= 25 && n <= 36 },
  { key: 'red', label: 'Red', arLabel: 'Red', multiplier: 2, check: (n) => RED_NUMBERS.has(n) },
  { key: 'black', label: 'Black', arLabel: 'Black', multiplier: 2, check: (n) => n !== 0 && !RED_NUMBERS.has(n) },
  { key: 'odd', label: 'Odd', arLabel: 'Odd', multiplier: 2, check: (n) => n !== 0 && n % 2 === 1 },
  { key: 'even', label: 'Even', arLabel: 'Even', multiplier: 2, check: (n) => n !== 0 && n % 2 === 0 },
];

const EMPTY_BETS: Record<BetKey, number> = {
  zero: 0,
  low12: 0,
  mid12: 0,
  high12: 0,
  red: 0,
  black: 0,
  odd: 0,
  even: 0,
};

interface ChipConfig {
  value: number;
  label: string;
  idKey: string;
  outerStops: [string, string, string];
  innerStops: [string, string, string];
  stroke: string;
  notchDark: string;
  innerStroke: string;
}

const CHIPS: ChipConfig[] = [
  {
    value: 1000,
    label: '1000',
    idKey: 'green',
    outerStops: ['#4ade80', '#16a34a', '#14532d'],
    innerStops: ['#22c55e', '#15803d', '#166534'],
    stroke: '#dcfce7',
    notchDark: '#0f4726',
    innerStroke: '#14532d',
  },
  {
    value: 10000,
    label: '10K',
    idKey: 'blue',
    outerStops: ['#60a5fa', '#2563eb', '#1e3a8a'],
    innerStops: ['#3b82f6', '#1d4ed8', '#1e40af'],
    stroke: '#dbeafe',
    notchDark: '#172554',
    innerStroke: '#1e3a8a',
  },
  {
    value: 100000,
    label: '100K',
    idKey: 'pink',
    outerStops: ['#f9a8d4', '#ec4899', '#9d174d'],
    innerStops: ['#f472b6', '#db2777', '#be185d'],
    stroke: '#fce7f3',
    notchDark: '#831843',
    innerStroke: '#9d174d',
  },
  {
    value: 500000,
    label: '500K',
    idKey: 'purple',
    outerStops: ['#c084fc', '#9333ea', '#581c87'],
    innerStops: ['#a855f7', '#7e22ce', '#6b21a8'],
    stroke: '#f3e8ff',
    notchDark: '#3b0764',
    innerStroke: '#581c87',
  },
];

const BETTING_DURATION = 15;
const SPIN_DURATION_MS = 5200;
const RESULT_DURATION_MS = 4800;

interface RoundRecord {
  id: string;
  number: number;
  myBet: number;
  myWin: number;
  time: string;
}

interface ThrownChip {
  id: string;
  boxKey: BetKey;
  chip: ChipConfig;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  rotation: number;
}

const getNumberColor = (num: number): 'green' | 'red' | 'black' => {
  if (num === 0) return 'green';
  return RED_NUMBERS.has(num) ? 'red' : 'black';
};

const getPocketHex = (num: number): string => {
  const c = getNumberColor(num);
  if (c === 'green') return '#158f44';
  if (c === 'red') return '#c51d24';
  return '#171717';
};

const formatCompact = (n: number): string => {
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}m`;
  if (n >= 10000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return n.toLocaleString('en-US');
};

// Shared low-latency AudioContext
let rouletteAudioCtx: AudioContext | null = null;
const getAudioCtx = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    if (!rouletteAudioCtx) {
      rouletteAudioCtx = new Ctx();
    }
    if (rouletteAudioCtx.state === 'suspended') {
      rouletteAudioCtx.resume().catch(() => {});
    }
    return rouletteAudioCtx;
  } catch {
    return null;
  }
};

// SVG helper for circular wedge path
const describeWedgePath = (
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string => {
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + outerR * Math.cos(rad(startDeg));
  const y1 = cy + outerR * Math.sin(rad(startDeg));
  const x2 = cx + outerR * Math.cos(rad(endDeg));
  const y2 = cy + outerR * Math.sin(rad(endDeg));
  const x3 = cx + innerR * Math.cos(rad(endDeg));
  const y3 = cy + innerR * Math.sin(rad(endDeg));
  const x4 = cx + innerR * Math.cos(rad(startDeg));
  const y4 = cy + innerR * Math.sin(rad(startDeg));
  return [
    `M ${x1} ${y1}`,
    `A ${outerR} ${outerR} 0 0 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${innerR} ${innerR} 0 0 0 ${x4} ${y4}`,
    'Z',
  ].join(' ');
};

// Slim translucent coin balance pill that sizes horizontally to fit the balance
// and only shrinks the font proportionally once it reaches the available space beside the chips.
const AutoFitCoinPill: React.FC<{ value: number }> = ({ value }) => {
  const BASE_FONT = 12.5;
  const MIN_FONT = 6;
  const slotRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(BASE_FONT);

  const formatted = value.toLocaleString('en-US');

  useLayoutEffect(() => {
    const updateSize = () => {
      const slotEl = slotRef.current;
      const measureEl = measureRef.current;
      if (!slotEl || !measureEl) return;

      const slotWidth = slotEl.clientWidth;
      // Reserve horizontal padding (px-2.5 = 20px), border (2px), coin icon (~14px), gap-1.5 (6px), and 1px margin
      const maxTextWidth = Math.max(0, slotWidth - 43);
      const naturalWidth = measureEl.getBoundingClientRect().width;

      if (naturalWidth > maxTextWidth && maxTextWidth > 0) {
        const fitted = Math.max(MIN_FONT, Number(((BASE_FONT * maxTextWidth) / naturalWidth).toFixed(2)));
        setFontSize(fitted);
      } else {
        setFontSize(BASE_FONT);
      }
    };

    updateSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && slotRef.current) {
      ro = new ResizeObserver(updateSize);
      ro.observe(slotRef.current);
    }

    if (typeof document !== 'undefined' && (document as Document & { fonts?: FontFaceSet }).fonts?.ready) {
      (document as Document & { fonts?: FontFaceSet }).fonts!.ready.then(updateSize).catch(() => {});
    }

    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [formatted]);

  return (
    <div ref={slotRef} className="relative flex-1 min-w-0 flex items-center overflow-hidden">
      {/* Offscreen text measurer using exact font styling at BASE_FONT */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className="absolute invisible pointer-events-none font-extrabold tabular-nums leading-none whitespace-nowrap tracking-tight"
        style={{ fontSize: `${BASE_FONT}px` }}
      >
        {formatted}
      </span>

      <div className="inline-flex items-center gap-1.5 h-[28px] min-w-[68px] max-w-full px-2.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 overflow-hidden">
        <i className="fas fa-coins text-yellow-500 text-[12px] shrink-0" />
        <span
          className="font-extrabold text-white tabular-nums leading-none whitespace-nowrap tracking-tight"
          style={{ fontSize: `${fontSize}px` }}
        >
          {formatted}
        </span>
      </div>
    </div>
  );
};

// Glossy poker chip SVG: gray when unselected, assigned solid color when selected (no glow, no press effect)
const CasinoChip: React.FC<{ chip: ChipConfig; selected: boolean; onClick: () => void }> = ({
  chip,
  selected,
  onClick,
}) => {
  const rimNotches = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  const outerGradId = selected ? `chipOuter-${chip.idKey}` : `chipSilverOuter-${chip.idKey}`;
  const innerGradId = selected ? `chipInner-${chip.idKey}` : `chipSilverInner-${chip.idKey}`;
  const outerStops = selected ? chip.outerStops : ['#d4d7dc', '#9ca3af', '#6b7280'];
  const innerStops = selected ? chip.innerStops : ['#c8ccd3', '#959ba4', '#717780'];

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-[48px] h-[48px] rounded-full flex items-center justify-center select-none focus:outline-none cursor-pointer"
      aria-label={`Chip ${chip.label}`}
      aria-pressed={selected}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]">
        <defs>
          <radialGradient id={outerGradId} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={outerStops[0]} />
            <stop offset="48%" stopColor={outerStops[1]} />
            <stop offset="100%" stopColor={outerStops[2]} />
          </radialGradient>
          <radialGradient id={innerGradId} cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor={innerStops[0]} />
            <stop offset="70%" stopColor={innerStops[1]} />
            <stop offset="100%" stopColor={innerStops[2]} />
          </radialGradient>
        </defs>
        {/* Outer body */}
        <circle
          cx="50"
          cy="50"
          r="47"
          fill={`url(#${outerGradId})`}
          stroke={selected ? chip.stroke : '#e5e7eb'}
          strokeWidth="2.5"
        />
        {/* Edge stripes */}
        {rimNotches.map((deg, idx) => (
          <g key={deg} transform={`rotate(${deg} 50 50)`}>
            {idx % 2 === 0 ? (
              <rect x="44" y="3" width="12" height="10" rx="1.5" fill="#f8fafc" opacity="0.95" />
            ) : (
              <rect
                x="46"
                y="5"
                width="8"
                height="6"
                rx="1"
                fill={selected ? chip.notchDark : '#4b5563'}
                opacity="0.7"
              />
            )}
          </g>
        ))}
        {/* Dotted metallic ring */}
        <circle
          cx="50"
          cy="50"
          r="35"
          fill="none"
          stroke={selected ? chip.stroke : '#f1f5f9'}
          strokeWidth="2"
          strokeDasharray="5 4"
          opacity="0.9"
        />
        {/* Inner disk */}
        <circle
          cx="50"
          cy="50"
          r="31"
          fill={`url(#${innerGradId})`}
          stroke={selected ? chip.innerStroke : '#525861'}
          strokeWidth="1.5"
        />
        {/* Gloss arc */}
        <ellipse cx="50" cy="36" rx="22" ry="12" fill="white" opacity="0.2" />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-extrabold tracking-tight tabular-nums text-white ${
          chip.label.length >= 6
            ? 'text-[8.5px]'
            : chip.label.length === 5
              ? 'text-[9.5px]'
              : 'text-[11px]'
        }`}
        style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
      >
        {chip.label}
      </span>
    </button>
  );
};

// Winning glossy sphere badge
const NumberBallBadge: React.FC<{ num: number; size?: 'sm' | 'md' }> = ({ num, size = 'sm' }) => {
  const color = getNumberColor(num);
  const bg =
    color === 'red'
      ? 'radial-gradient(circle at 35% 28%, #ff7070 0%, #e11d2a 55%, #7f0a12 100%)'
      : color === 'green'
        ? 'radial-gradient(circle at 35% 28%, #63ff98 0%, #16a34a 55%, #065f26 100%)'
        : 'radial-gradient(circle at 35% 28%, #777777 0%, #262626 55%, #090909 100%)';

  const dims = size === 'sm' ? 'w-6 h-6 text-[11px]' : 'w-8 h-8 text-[13px]';

  return (
    <div
      className={`${dims} rounded-full flex items-center justify-center font-black text-white relative shrink-0 border border-white/25 tabular-nums`}
      style={{ background: bg, boxShadow: '0 2px 5px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.4)' }}
    >
      <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]">{num}</span>
      <span className="absolute top-[2px] left-[22%] w-[40%] h-[22%] rounded-full bg-white/35 blur-[0.5px] pointer-events-none" />
    </div>
  );
};

export const RouletteGame: React.FC<RouletteGameProps> = ({
  onClose,
  userBalance,
  onUpdateBalance,
}) => {
  const { language, t } = useLanguage();
  const [phase, setPhase] = useState<'betting' | 'spinning' | 'result'>('betting');
  const [timeLeft, setTimeLeft] = useState(BETTING_DURATION);
  const [selectedChip, setSelectedChip] = useState<number>(1000);

  // Local balance guard to prevent negative balances on rapid clicks
  const [localBalance, setLocalBalance] = useState(userBalance);
  const localBalanceRef = useRef(userBalance);
  useEffect(() => {
    localBalanceRef.current = userBalance;
    setLocalBalance(userBalance);
  }, [userBalance]);

  const [isMuted, setIsMuted] = useState(() => localStorage.getItem('roulette_muted') === 'true');
  const [bets, setBets] = useState<Record<BetKey, number>>({ ...EMPTY_BETS });
  const [previousBets, setPreviousBets] = useState<Record<BetKey, number>>({ ...EMPTY_BETS });
  const betsRef = useRef<Record<BetKey, number>>({ ...EMPTY_BETS });
  useEffect(() => {
    betsRef.current = bets;
  }, [bets]);

  // Wheel & ball rotation
  const [wheelRotation, setWheelRotation] = useState(0);
  const [ballAngle, setBallAngle] = useState(0);
  const [ballRadius, setBallRadius] = useState(120); // outer track radius in SVG viewBox (300x300)
  const [ballTransitionMs, setBallTransitionMs] = useState(320);
  const [isSpinTransition, setIsSpinTransition] = useState(false);
  const [customWheelImgError, setCustomWheelImgError] = useState(false);

  // Round result state
  const [winningNumber, setWinningNumber] = useState<number>(9);
  const [lastRoundBet, setLastRoundBet] = useState<number>(0);
  const [lastRoundWin, setLastRoundWin] = useState<number>(0);
  const [history, setHistory] = useState<number[]>([9]);
  const [records, setRecords] = useState<RoundRecord[]>([]);

  // Active modals
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Thrown chips animation state & layout refs
  const [thrownChips, setThrownChips] = useState<ThrownChip[]>([]);
  const tableAssemblyRef = useRef<HTMLDivElement | null>(null);
  const chipButtonRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const betBoxRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const chipSeqRef = useRef(0);

  // Firestore sync
  const [globalSettings, setGlobalSettings] = useState<any>(null);
  const [userStats, setUserStats] = useState<any>(null);
  const userStatsRef = useRef<any>(null);
  const [activeBetsDocs, setActiveBetsDocs] = useState<any[]>([]);
  const [myActiveBetDocId, setMyActiveBetDocId] = useState<string | null>(null);
  const myActiveBetDocIdRef = useRef<string | null>(null);
  useEffect(() => {
    myActiveBetDocIdRef.current = myActiveBetDocId;
  }, [myActiveBetDocId]);

  // Timers cleanup refs
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2200);
  }, []);

  // Synthesized sound effects
  const playSfx = useCallback(
    (type: 'chip' | 'tick' | 'ballDrop' | 'warn' | 'win' | 'lose' | 'clear') => {
      if (isMuted) return;
      try {
        const ctx = getAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (type === 'chip') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1450, now);
          osc.frequency.exponentialRampToValueAtTime(2200, now + 0.045);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.004, now + 0.085);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.09);
        } else if (type === 'tick') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1050 + Math.random() * 250, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.028);
          gain.gain.setValueAtTime(0.075, now);
          gain.gain.exponentialRampToValueAtTime(0.002, now + 0.032);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.036);
        } else if (type === 'ballDrop') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(760, now);
          osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.002, now + 0.11);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (type === 'warn') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, now);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.003, now + 0.08);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.085);
        } else if (type === 'clear') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(260, now);
          osc.frequency.linearRampToValueAtTime(120, now + 0.14);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.002, now + 0.15);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.16);
        } else if (type === 'win') {
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now + idx * 0.075);
            gain.gain.setValueAtTime(0.15, now + idx * 0.075);
            gain.gain.exponentialRampToValueAtTime(0.003, now + idx * 0.075 + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.075);
            osc.stop(now + idx * 0.075 + 0.3);
          });
        } else if (type === 'lose') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(135, now + 0.25);
          gain.gain.setValueAtTime(0.1, now);
          gain.gain.exponentialRampToValueAtTime(0.003, now + 0.27);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.28);
        }
      } catch {
        // Ignore audio errors in restricted contexts
      }
    },
    [isMuted]
  );

  // Sync Firestore settings, user stats, and active bets
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'rouletteGame'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setGlobalSettings(data);
          if (Array.isArray(data.history) && data.history.length > 0) {
            setHistory(data.history.slice(0, 30));
          }
        }
      },
      () => {}
    );

    const unsubActive = onSnapshot(
      collection(db, 'rouletteActiveBets'),
      (snap) => {
        setActiveBetsDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    let unsubUser: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubUser) unsubUser();
      if (user) {
        unsubUser = onSnapshot(
          doc(db, 'users', user.uid),
          (snap) => {
            if (snap.exists()) {
              const d = snap.data();
              setUserStats(d);
              userStatsRef.current = d;
            }
          },
          () => {}
        );
      } else {
        setUserStats(null);
        userStatsRef.current = null;
      }
    });

    return () => {
      unsubSettings();
      unsubActive();
      unsubAuth();
      if (unsubUser) unsubUser();
    };
  }, []);

  const customWheelImage =
    typeof globalSettings?.wheelImage === 'string' && globalSettings.wheelImage.trim().length > 0
      ? globalSettings.wheelImage.trim()
      : null;

  const wheelAngleOffset =
    typeof globalSettings?.wheelAngleOffset === 'number' && Number.isFinite(globalSettings.wheelAngleOffset)
      ? globalSettings.wheelAngleOffset
      : Number(globalSettings?.wheelAngleOffset) || 0;

  const wheelBallRadius =
    typeof globalSettings?.wheelBallRadius === 'number' && Number.isFinite(globalSettings.wheelBallRadius)
      ? globalSettings.wheelBallRadius
      : Number(globalSettings?.wheelBallRadius) || 77.5;

  useEffect(() => {
    setCustomWheelImgError(false);
  }, [customWheelImage]);

  const hasCustomWheel = Boolean(customWheelImage && !customWheelImgError);

  // Aggregate bet totals across all live players in the active round
  const poolTotals = useMemo(() => {
    const perBox: Record<BetKey, number> = { ...EMPTY_BETS };
    let grandTotal = 0;
    const currentUid = auth.currentUser?.uid;

    activeBetsDocs.forEach((docData) => {
      if (currentUid && docData.userId === currentUid) return; // avoid double-counting own local bets
      BET_BOXES.forEach((box) => {
        const val = Number(docData[box.key] || 0);
        if (val > 0) {
          perBox[box.key] += val;
          grandTotal += val;
        }
      });
    });

    // Add local player's bets
    BET_BOXES.forEach((box) => {
      const myVal = bets[box.key] || 0;
      perBox[box.key] += myVal;
      grandTotal += myVal;
    });

    return { perBox, grandTotal };
  }, [activeBetsDocs, bets]);

  const myTotalBet = useMemo(
    () => (Object.values(bets) as number[]).reduce((sum, v) => sum + v, 0),
    [bets]
  );

  // Standard European Roulette: uniform 1/37 probability across all 37 pockets (natural 2.7% house edge)
  const pickFairPocket = useCallback((): number => {
    const count = WHEEL_NUMBERS.length;
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const limit = Math.floor(0x100000000 / count) * count;
      const buf = new Uint32Array(1);
      let val = 0;
      do {
        crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return WHEEL_NUMBERS[val % count];
    }
    return WHEEL_NUMBERS[Math.floor(Math.random() * count)];
  }, []);

  const pickWinningNumber = useCallback((): number => {
    const currentBets = betsRef.current;
    const stats = userStatsRef.current;
    const activeKeys = (Object.keys(currentBets) as BetKey[]).filter((k) => currentBets[k] > 0);

    if (activeKeys.length === 0) {
      return pickFairPocket();
    }

    // Explicit admin overrides only (when toggled in control panel)
    if (stats?.rouletteForcedWin) {
      const winningNums = WHEEL_NUMBERS.filter((num) =>
        BET_BOXES.some((b) => currentBets[b.key] > 0 && b.check(num))
      );
      if (winningNums.length > 0) {
        return winningNums[Math.floor(Math.random() * winningNums.length)];
      }
      return pickFairPocket();
    }

    if (stats?.rouletteForcedLoss) {
      const outcomes = WHEEL_NUMBERS.map((num) => {
        let payout = 0;
        BET_BOXES.forEach((b) => {
          const amt = currentBets[b.key] || 0;
          if (amt > 0 && b.check(num)) {
            payout += amt * b.multiplier;
          }
        });
        return { num, payout };
      });
      const minPayout = Math.min(...outcomes.map((o) => o.payout));
      const safest = outcomes.filter((o) => o.payout === minPayout);
      return safest[Math.floor(Math.random() * safest.length)].num;
    }

    // Default: pure single-zero European Roulette (equal 1/37 odds for every pocket)
    return pickFairPocket();
  }, [pickFairPocket]);

  const finalizeRound = useCallback(
    (num: number) => {
      setWinningNumber(num);
      setPhase('result');

      const currentBets = betsRef.current;
      const totalPlaced = (Object.values(currentBets) as number[]).reduce((a, b) => a + b, 0);
      let totalWin = 0;

      BET_BOXES.forEach((box) => {
        const amt = currentBets[box.key] || 0;
        if (amt > 0 && box.check(num)) {
          totalWin += amt * box.multiplier;
        }
      });

      setLastRoundBet(totalPlaced);
      setLastRoundWin(totalWin);
      setHistory((prev) => [num, ...prev].slice(0, 30));

      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setRecords((prev) => [
        {
          id: `${Date.now()}`,
          number: num,
          myBet: totalPlaced,
          myWin: totalWin,
          time: nowTime,
        },
        ...prev,
      ].slice(0, 40));

      if (totalWin > 0) {
        localBalanceRef.current += totalWin;
        setLocalBalance(localBalanceRef.current);
        onUpdateBalance(totalWin);
        playSfx('win');
      } else if (totalPlaced > 0) {
        playSfx('lose');
      }

      if (totalPlaced > 0) {
        setPreviousBets({ ...currentBets });
      }

      // Persist round stats & clean up active bet doc
      (async () => {
        try {
          const prevHist = Array.isArray(globalSettings?.history) ? globalSettings.history : [];
          const nextHist = [num, ...prevHist].slice(0, 30);
          await setDoc(
            doc(db, 'settings', 'rouletteGame'),
            {
              totalRounds: increment(1),
              totalProfit24h: increment(totalPlaced - totalWin),
              lastNumber: num,
              history: nextHist,
            },
            { merge: true }
          );

          const user = auth.currentUser;
          if (user && totalPlaced > 0) {
            await updateDoc(doc(db, 'users', user.uid), {
              rouletteTotalBet: increment(totalPlaced),
              rouletteTotalWin: increment(totalWin),
              rouletteRounds: increment(1),
            });
          }

          if (myActiveBetDocIdRef.current) {
            await deleteDoc(doc(db, 'rouletteActiveBets', myActiveBetDocIdRef.current)).catch(() => {});
            setMyActiveBetDocId(null);
          }
        } catch (err) {
          console.error('Roulette commit error:', err);
        }
      })();

      // Start next round automatically
      schedule(() => {
        setBets({ ...EMPTY_BETS });
        setThrownChips([]);
        setLastRoundBet(0);
        setLastRoundWin(0);
        setTimeLeft(BETTING_DURATION);
        setPhase('betting');
      }, RESULT_DURATION_MS);
    },
    [globalSettings, onUpdateBalance, playSfx, schedule]
  );

  const startSpin = useCallback(() => {
    setPhase('spinning');
    const chosenNum = pickWinningNumber();
    const sectorIdx = WHEEL_NUMBERS.indexOf(chosenNum);
    const segAngle = 360 / WHEEL_NUMBERS.length;

    // Align pocket center to the calibrated ball landing spot:
    // - Custom wheel image: 0 pocket orientation & ball offset are calibrated directly on unrotated image
    // - Default SVG wheel: pocket 0 starts at 0° edge so its center is +segAngle / 2
    const baseShift = hasCustomWheel ? 0 : segAngle / 2;
    const targetWheelNorm = ((-(sectorIdx * segAngle + baseShift)) % 360 + 360) % 360;
    const currentWheelNorm = ((wheelRotation % 360) + 360) % 360;
    const wheelExtra = 360 * 5 + ((targetWheelNorm - currentWheelNorm) % 360 + 360) % 360;
    const nextWheelRotation = wheelRotation + wheelExtra;

    // Ball orbits counter-clockwise and stops precisely at wheelAngleOffset (matches Control Panel preview 1:1)
    const targetBallNorm = ((wheelAngleOffset % 360) + 360) % 360;
    const currentBallNorm = ((ballAngle % 360) + 360) % 360;
    const ballBackDelta = ((currentBallNorm - targetBallNorm) % 360 + 360) % 360;
    const nextBallAngle = ballAngle - (360 * 7 + ballBackDelta);

    const restR = Math.max(35, Math.min(138, wheelBallRadius));
    const trackR = Math.min(132, Math.max(118, restR + 36));

    setIsSpinTransition(true);
    setBallTransitionMs(260);
    setBallRadius(trackR);
    setWheelRotation(nextWheelRotation);
    setBallAngle(nextBallAngle);

    // Ball rattling tick sequence matching physical deceleration
    let elapsed = 0;
    let delay = 52;
    const stepTick = () => {
      playSfx('tick');
      elapsed += delay;
      if (elapsed < SPIN_DURATION_MS - 1850) {
        delay = 52 + Math.pow(elapsed / SPIN_DURATION_MS, 2.3) * 280;
        schedule(stepTick, delay);
      }
    };
    schedule(stepTick, delay);

    // Realistic drop off the brass deflectors with subtle rebounds into the calibrated pocket well
    schedule(() => {
      setBallTransitionMs(290);
      setBallRadius(restR + 20);
      playSfx('tick');
    }, SPIN_DURATION_MS - 1820);

    schedule(() => {
      setBallTransitionMs(220);
      setBallRadius(restR + 26);
      playSfx('tick');
    }, SPIN_DURATION_MS - 1500);

    schedule(() => {
      setBallTransitionMs(240);
      setBallRadius(Math.max(35, restR - 1.5));
      playSfx('ballDrop');
    }, SPIN_DURATION_MS - 1240);

    schedule(() => {
      setBallTransitionMs(190);
      setBallRadius(restR + 5);
      playSfx('tick');
    }, SPIN_DURATION_MS - 940);

    schedule(() => {
      setBallTransitionMs(210);
      setBallRadius(restR);
      playSfx('tick');
    }, SPIN_DURATION_MS - 680);

    schedule(() => {
      setIsSpinTransition(false);
      finalizeRound(chosenNum);
    }, SPIN_DURATION_MS);
  }, [ballAngle, finalizeRound, hasCustomWheel, pickWinningNumber, playSfx, schedule, wheelAngleOffset, wheelBallRadius, wheelRotation]);

  // Keep latest callbacks in refs so rapid betting & Firestore updates never reset the countdown timer
  const startSpinRef = useRef(startSpin);
  const playSfxRef = useRef(playSfx);
  useEffect(() => {
    startSpinRef.current = startSpin;
  }, [startSpin]);
  useEffect(() => {
    playSfxRef.current = playSfx;
  }, [playSfx]);

  // Continuous, unbreakable 1s countdown loop during betting phase
  useEffect(() => {
    if (phase !== 'betting') return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // React to countdown reaching warning threshold or zero
  useEffect(() => {
    if (phase !== 'betting') return;
    if (timeLeft <= 0) {
      startSpinRef.current();
    } else if (timeLeft <= 3) {
      playSfxRef.current('warn');
    }
  }, [phase, timeLeft]);

  // Launch a colored poker chip flying from the selected chip button into the target betting box
  const tossChipToBox = useCallback((boxKey: BetKey, chipValue: number) => {
    const chipCfg = CHIPS.find((c) => c.value === chipValue) || CHIPS[0];
    const containerEl = tableAssemblyRef.current;
    const boxEl = betBoxRefs.current[boxKey];
    if (!containerEl || !boxEl) return;

    const cRect = containerEl.getBoundingClientRect();
    const bRect = boxEl.getBoundingClientRect();
    const chipEl = chipButtonRefs.current[chipValue];

    // Starting position: center of the selected chip button
    const startX = chipEl
      ? chipEl.getBoundingClientRect().left - cRect.left + chipEl.getBoundingClientRect().width / 2
      : cRect.width / 2;
    const startY = chipEl
      ? chipEl.getBoundingClientRect().top - cRect.top + chipEl.getBoundingClientRect().height / 2
      : cRect.height - 32;

    // Landing position: naturally scattered in the lower area so top bet counters stay uncovered
    const jitterX = (Math.random() - 0.5) * Math.max(18, bRect.width * 0.48);
    const jitterY = (Math.random() - 0.5) * Math.max(6, bRect.height * 0.16);
    const targetX = bRect.left - cRect.left + bRect.width / 2 + jitterX;
    const targetY = bRect.top - cRect.top + bRect.height * 0.72 + jitterY;
    const rotation = (Math.random() - 0.5) * 60;

    chipSeqRef.current += 1;
    const id = `tc-${Date.now()}-${chipSeqRef.current}`;

    setThrownChips((prev) => [
      ...prev,
      { id, boxKey, chip: chipCfg, startX, startY, targetX, targetY, rotation },
    ]);
  }, []);

  // Place bet on one of the 8 boxes
  const handlePlaceBet = async (key: BetKey) => {
    if (phase !== 'betting') return;
    if (localBalanceRef.current < selectedChip) {
      showToast(t('رصيدك غير كافٍ للمراهنة', 'Insufficient coin balance'));
      return;
    }

    const user = auth.currentUser;
    if (!user) return;

    localBalanceRef.current -= selectedChip;
    setLocalBalance(localBalanceRef.current);
    onUpdateBalance(-selectedChip);
    setBets((prev) => ({ ...prev, [key]: (prev[key] || 0) + selectedChip }));
    tossChipToBox(key, selectedChip);
    playSfx('chip');

    try {
      if (!myActiveBetDocIdRef.current) {
        const ref = await addDoc(collection(db, 'rouletteActiveBets'), {
          userId: user.uid,
          userName: userStatsRef.current?.displayName || auth.currentUser?.displayName || 'Player',
          userPhoto: userStatsRef.current?.animatedAvatar || userStatsRef.current?.photoURL || auth.currentUser?.photoURL || '',
          zero: key === 'zero' ? selectedChip : 0,
          low12: key === 'low12' ? selectedChip : 0,
          mid12: key === 'mid12' ? selectedChip : 0,
          high12: key === 'high12' ? selectedChip : 0,
          red: key === 'red' ? selectedChip : 0,
          black: key === 'black' ? selectedChip : 0,
          odd: key === 'odd' ? selectedChip : 0,
          even: key === 'even' ? selectedChip : 0,
          amount: selectedChip,
          createdAt: serverTimestamp(),
        });
        setMyActiveBetDocId(ref.id);
      } else {
        await updateDoc(doc(db, 'rouletteActiveBets', myActiveBetDocIdRef.current), {
          [key]: increment(selectedChip),
          amount: increment(selectedChip),
        });
      }
    } catch (e) {
      console.error('Roulette bet sync error:', e);
    }
  };

  const handleClearBets = () => {
    if (phase !== 'betting' || myTotalBet === 0) return;
    localBalanceRef.current += myTotalBet;
    setLocalBalance(localBalanceRef.current);
    onUpdateBalance(myTotalBet);
    setBets({ ...EMPTY_BETS });
    setThrownChips([]);
    playSfx('clear');
    if (myActiveBetDocIdRef.current) {
      deleteDoc(doc(db, 'rouletteActiveBets', myActiveBetDocIdRef.current)).catch(() => {});
      setMyActiveBetDocId(null);
    }
  };

  const handleRepeatBet = async () => {
    if (phase !== 'betting') return;
    const prevTotal = (Object.values(previousBets) as number[]).reduce((a, b) => a + b, 0);
    if (prevTotal === 0) {
      showToast(t('لا توجد مراهنة سابقة', 'No previous bet to repeat'));
      return;
    }
    if (localBalanceRef.current < prevTotal) {
      showToast(t('الرصيد غير كافٍ لتكرار الرهان', 'Insufficient balance to repeat bet'));
      return;
    }

    localBalanceRef.current -= prevTotal;
    setLocalBalance(localBalanceRef.current);
    onUpdateBalance(-prevTotal);
    setBets({ ...previousBets });
    (Object.keys(previousBets) as BetKey[]).forEach((k) => {
      if (previousBets[k] > 0) {
        const matchedChip =
          [...CHIPS].reverse().find((c) => previousBets[k] >= c.value)?.value ?? selectedChip;
        tossChipToBox(k, matchedChip);
      }
    });
    playSfx('chip');

    const user = auth.currentUser;
    if (user) {
      try {
        if (myActiveBetDocIdRef.current) {
          await deleteDoc(doc(db, 'rouletteActiveBets', myActiveBetDocIdRef.current)).catch(() => {});
        }
        const ref = await addDoc(collection(db, 'rouletteActiveBets'), {
          userId: user.uid,
          userName: userStatsRef.current?.displayName || auth.currentUser?.displayName || 'Player',
          userPhoto: userStatsRef.current?.animatedAvatar || userStatsRef.current?.photoURL || auth.currentUser?.photoURL || '',
          ...previousBets,
          amount: prevTotal,
          createdAt: serverTimestamp(),
        });
        setMyActiveBetDocId(ref.id);
      } catch {}
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      localStorage.setItem('roulette_muted', String(next));
      return next;
    });
  };

  const handleCloseAttempt = () => {
    if (myTotalBet > 0 && phase !== 'result') {
      showToast(t('انتظر نهاية الجولة قبل الإغلاق', 'Wait for the round to finish'));
      return;
    }
    onClose();
  };

  const segAngle = 360 / WHEEL_NUMBERS.length;
  const winColor = getNumberColor(winningNumber);

  // History stats for the history modal
  const historyStats = useMemo(() => {
    let red = 0;
    let black = 0;
    let green = 0;
    history.forEach((n) => {
      if (n === 0) green++;
      else if (RED_NUMBERS.has(n)) red++;
      else black++;
    });
    return { red, black, green, total: history.length || 1 };
  }, [history]);

  // Unique bettors list for players modal
  const activePlayersList = useMemo(() => {
    const map = new Map<string, { name: string; photo: string; total: number; isMe?: boolean }>();
    const currentUid = auth.currentUser?.uid;
    activeBetsDocs.forEach((d) => {
      if (!d.userId) return;
      if (currentUid && d.userId === currentUid) return;
      map.set(d.userId, {
        name: d.userName || 'Player',
        photo: d.userPhoto || '',
        total: Number(d.amount || 0),
      });
    });
    if (currentUid && myTotalBet > 0) {
      map.set(currentUid, {
        name: userStats?.displayName || auth.currentUser?.displayName || t('أنت', 'You'),
        photo: userStats?.animatedAvatar || userStats?.photoURL || auth.currentUser?.photoURL || '',
        total: myTotalBet,
        isMe: true,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [activeBetsDocs, myTotalBet, userStats, t]);

  return (
    <div
      id="roulette-game-overlay"
      className="fixed inset-0 z-[1000] flex flex-col justify-end select-none font-['Cairo']"
      dir="ltr"
    >
      {/* Translucent top backdrop keeping room & seats visible */}
      <div
        className="absolute inset-0 bg-black/25 transition-opacity"
        onClick={handleCloseAttempt}
      />

      {/* Toast notice */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-[1200] px-4 py-2 rounded-xl bg-black/85 border border-amber-400/50 text-amber-200 text-xs font-bold shadow-2xl whitespace-nowrap"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Roulette Assembly */}
      <div
        ref={tableAssemblyRef}
        className="relative w-full max-w-[440px] mx-auto flex flex-col items-center pointer-events-none"
      >
        {/* Protruding Realistic European Roulette Wheel (replaced completely when custom wheel image is set) */}
        <div
          className="relative z-[30] w-[240px] h-[240px] -mb-[78px] pointer-events-auto flex items-center justify-center"
          style={{
            filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.72))',
          }}
        >
          {customWheelImage && !customWheelImgError ? (
            <div className="relative w-full h-full rounded-full overflow-hidden">
              <img
                src={customWheelImage}
                alt="Roulette Wheel"
                draggable={false}
                onError={() => setCustomWheelImgError(true)}
                className="w-full h-full rounded-full object-cover select-none"
                style={{
                  transformOrigin: '50% 50%',
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: isSpinTransition
                    ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.88, 0.16, 1)`
                    : 'none',
                }}
              />
              <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full pointer-events-none">
                <defs>
                  <radialGradient id="rwCustomBall" cx="34%" cy="30%" r="66%">
                    <stop offset="0%" stopColor="#faf8f3" />
                    <stop offset="48%" stopColor="#dcd8cf" />
                    <stop offset="82%" stopColor="#9e998e" />
                    <stop offset="100%" stopColor="#635f57" />
                  </radialGradient>
                </defs>
                <g
                  style={{
                    transformOrigin: '150px 150px',
                    transform: `rotate(${ballAngle}deg)`,
                    transition: isSpinTransition
                      ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.14, 0.89, 0.18, 1)`
                      : 'none',
                  }}
                >
                  <g
                    style={{
                      transform: `translateY(${-ballRadius}px)`,
                      transition: `transform ${ballTransitionMs}ms cubic-bezier(0.24, 0.88, 0.32, 1)`,
                    }}
                  >
                    <ellipse cx="150.6" cy="152.2" rx="5.4" ry="4.6" fill="rgba(0,0,0,0.52)" />
                    <circle cx="150" cy="150" r="5" fill="url(#rwCustomBall)" stroke="#5c574f" strokeWidth="0.3" />
                    <circle cx="148.4" cy="148.3" r="1.4" fill="#ffffff" opacity="0.82" />
                  </g>
                </g>
              </svg>
            </div>
          ) : (
          <svg viewBox="0 0 300 300" className="w-full h-full overflow-visible">
            <defs>
              {/* Turned walnut outer bowl (satin finish, rich depth, zero glow) */}
              <radialGradient id="rwWoodOuter" cx="46%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#7c4f2b" />
                <stop offset="52%" stopColor="#5c361a" />
                <stop offset="82%" stopColor="#3c210e" />
                <stop offset="100%" stopColor="#1e0f05" />
              </radialGradient>
              {/* Sloped wooden ball track groove */}
              <radialGradient id="rwWoodSlope" cx="50%" cy="50%" r="54%">
                <stop offset="0%" stopColor="#1b0e06" />
                <stop offset="76%" stopColor="#3f2411" />
                <stop offset="86%" stopColor="#6c4322" />
                <stop offset="93%" stopColor="#523117" />
                <stop offset="98%" stopColor="#2c170a" />
                <stop offset="100%" stopColor="#180b04" />
              </radialGradient>
              {/* Lathe-turned mahogany center cone */}
              <radialGradient id="rwWoodCone" cx="40%" cy="36%" r="68%">
                <stop offset="0%" stopColor="#8d5c33" />
                <stop offset="42%" stopColor="#663d1e" />
                <stop offset="78%" stopColor="#3e220f" />
                <stop offset="100%" stopColor="#221106" />
              </radialGradient>
              {/* Brushed aged brass rim gradient */}
              <linearGradient id="rwGoldRing" x1="12%" y1="8%" x2="88%" y2="92%">
                <stop offset="0%" stopColor="#c9a55c" />
                <stop offset="28%" stopColor="#8f6b2e" />
                <stop offset="52%" stopColor="#b9934c" />
                <stop offset="78%" stopColor="#6a4b1d" />
                <stop offset="100%" stopColor="#9c7838" />
              </linearGradient>
              {/* Machined brass arm gradient */}
              <linearGradient id="rwBrassArm" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6d4e1f" />
                <stop offset="30%" stopColor="#d4b06a" />
                <stop offset="55%" stopColor="#a9823f" />
                <stop offset="82%" stopColor="#775522" />
                <stop offset="100%" stopColor="#4f3613" />
              </linearGradient>
              {/* Turned brass cap radial */}
              <radialGradient id="rwBrassCap" cx="38%" cy="34%" r="66%">
                <stop offset="0%" stopColor="#dfd0a2" />
                <stop offset="38%" stopColor="#b8914b" />
                <stop offset="78%" stopColor="#765320" />
                <stop offset="100%" stopColor="#4a3110" />
              </radialGradient>
              {/* Metallic divider fret gradient */}
              <linearGradient id="rwFretMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#5e5446" />
                <stop offset="50%" stopColor="#d8ccb4" />
                <stop offset="100%" stopColor="#4c4338" />
              </linearGradient>
              {/* Authentic ivory ball shading */}
              <radialGradient id="rwBall" cx="34%" cy="30%" r="66%">
                <stop offset="0%" stopColor="#faf8f3" />
                <stop offset="48%" stopColor="#dcd8cf" />
                <stop offset="82%" stopColor="#9e998e" />
                <stop offset="100%" stopColor="#635f57" />
              </radialGradient>
              {/* Subtle stationary overhead bowl shadow (no glare/glow) */}
              <radialGradient id="rwBowlDepth" cx="44%" cy="36%" r="62%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.04" />
                <stop offset="68%" stopColor="#000000" stopOpacity="0" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.34" />
              </radialGradient>
              {/* Inner recessed pocket lip shadow */}
              <radialGradient id="rwPocketShade" cx="50%" cy="50%" r="50%">
                <stop offset="70%" stopColor="#000000" stopOpacity="0.42" />
                <stop offset="84%" stopColor="#000000" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
              </radialGradient>
            </defs>

            {/* Outer dark hardwood bumper housing */}
            <circle cx="150" cy="150" r="148.5" fill="#170d06" stroke="#2c1a0c" strokeWidth="1.5" />
            {/* Thin machined brass bezel */}
            <circle cx="150" cy="150" r="146.5" fill="none" stroke="url(#rwGoldRing)" strokeWidth="2.8" />
            <circle cx="150" cy="150" r="144.8" fill="none" stroke="#1b0e05" strokeWidth="1" />

            {/* Carved walnut outer bowl */}
            <circle cx="150" cy="150" r="144" fill="url(#rwWoodOuter)" />

            {/* Subtle lathe-turned walnut wood grain rings */}
            {[140, 136.5, 133.5, 130.5].map((r, i) => (
              <circle
                key={`og-${r}`}
                cx="150"
                cy="150"
                r={r}
                fill="none"
                stroke={i % 2 === 0 ? '#1f0e05' : '#8a5932'}
                strokeWidth={i % 2 === 0 ? '0.9' : '0.6'}
                opacity={i % 2 === 0 ? 0.35 : 0.14}
              />
            ))}

            {/* Sloped wood ball track */}
            <circle cx="150" cy="150" r="128" fill="url(#rwWoodSlope)" stroke="#1d0f05" strokeWidth="2" />
            {[124.5, 121.5, 118.5, 115.5].map((r, i) => (
              <circle
                key={`tg-${r}`}
                cx="150"
                cy="150"
                r={r}
                fill="none"
                stroke={i % 2 === 0 ? '#231107' : '#7b4f2b'}
                strokeWidth="0.65"
                opacity={i % 2 === 0 ? 0.38 : 0.18}
              />
            ))}

            {/* Inner track stepped lip & brass retaining ring */}
            <circle cx="150" cy="150" r="113.2" fill="#0d0805" stroke="url(#rwGoldRing)" strokeWidth="2.2" />
            <circle cx="150" cy="150" r="111.5" fill="#0a0604" />

            {/* 8 Machined 3D brass diamond deflectors (canoe/diamond shapes with cast shadow) */}
            {[0, 45, 90, 135, 180, 225, 270, 315].map((ang) => {
              const isCanoe = ang % 90 === 0;
              return (
                <g key={ang} transform={`rotate(${ang} 150 150)`}>
                  {isCanoe ? (
                    <>
                      {/* Shadow */}
                      <path d="M 150,15.5 L 154.5,24 L 150,32.5 L 145.5,24 Z" fill="rgba(0,0,0,0.48)" transform="translate(0.9, 1.3)" />
                      {/* Dark facet */}
                      <polygon points="150,14.5 154.2,23 150,31.5" fill="#6b4b1e" />
                      {/* Light facet */}
                      <polygon points="150,14.5 145.8,23 150,31.5" fill="#cfb06c" />
                      {/* Center ridge */}
                      <line x1="150" y1="14.5" x2="150" y2="31.5" stroke="#ead8a8" strokeWidth="0.6" opacity="0.7" />
                    </>
                  ) : (
                    <>
                      <polygon points="150,18.5 156,23 150,27.5 144,23" fill="rgba(0,0,0,0.45)" transform="translate(0.8, 1.2)" />
                      <polygon points="150,17.5 155.5,22 150,26.5" fill="#68491d" />
                      <polygon points="150,17.5 144.5,22 150,26.5" fill="#cdb06c" />
                      <line x1="150" y1="17.5" x2="150" y2="26.5" stroke="#e6d3a1" strokeWidth="0.55" opacity="0.65" />
                    </>
                  )}
                </g>
              );
            })}

            {/* Rotating wheel rotor (numbers + recessed pockets + raised frets + turned brass turret) */}
            <g
              style={{
                transformOrigin: '150px 150px',
                transform: `rotate(${wheelRotation}deg)`,
                transition: isSpinTransition
                  ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.88, 0.16, 1)`
                  : 'none',
              }}
            >
              {/* Number slots & recessed pocket wells */}
              {WHEEL_NUMBERS.map((num, idx) => {
                const startDeg = idx * segAngle;
                const endDeg = (idx + 1) * segAngle;
                const midDeg = startDeg + segAngle / 2;
                const fillColor =
                  num === 0 ? '#117a39' : RED_NUMBERS.has(num) ? '#a6191e' : '#161616';
                const pocketFill =
                  num === 0 ? '#0b5426' : RED_NUMBERS.has(num) ? '#650e12' : '#0b0b0b';

                return (
                  <g key={num}>
                    {/* Outer painted number bed */}
                    <path
                      d={describeWedgePath(150, 150, 86.5, 111.2, startDeg, endDeg)}
                      fill={fillColor}
                      stroke="#2a2219"
                      strokeWidth="0.4"
                    />
                    {/* Inner recessed pocket well */}
                    <path
                      d={describeWedgePath(150, 150, 68, 86.5, startDeg, endDeg)}
                      fill={pocketFill}
                      stroke="#18120c"
                      strokeWidth="0.4"
                    />
                    {/* Crisp radial numeral with subtle engraved shadow */}
                    <g transform={`rotate(${midDeg} 150 150)`}>
                      <text
                        x="150"
                        y="52.6"
                        fill="rgba(0,0,0,0.65)"
                        fontSize="10"
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontFamily="sans-serif"
                      >
                        {num}
                      </text>
                      <text
                        x="150"
                        y="52"
                        fill="#efe8d5"
                        fontSize="10"
                        fontWeight="800"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontFamily="sans-serif"
                      >
                        {num}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* 3D Raised metallic pocket frets (separators) */}
              {WHEEL_NUMBERS.map((_, idx) => {
                const startDeg = idx * segAngle;
                return (
                  <g key={`fret-${idx}`} transform={`rotate(${startDeg} 150 150)`}>
                    {/* Shadow line beside fret */}
                    <line x1="150.7" y1="39.2" x2="150.7" y2="82" stroke="rgba(0,0,0,0.5)" strokeWidth="0.9" />
                    {/* Outer flat metal strip on number ring */}
                    <line x1="150" y1="39" x2="150" y2="63.5" stroke="#c3ae83" strokeWidth="0.85" />
                    {/* Raised thicker metallic fret divider inside pocket well */}
                    <line x1="150" y1="63.5" x2="150" y2="82" stroke="url(#rwFretMetal)" strokeWidth="1.7" />
                    <line x1="149.6" y1="63.5" x2="149.6" y2="82" stroke="#efe3c8" strokeWidth="0.45" opacity="0.7" />
                  </g>
                );
              })}

              {/* Recessed pocket depth ring shading */}
              <circle cx="150" cy="150" r="86.5" fill="none" stroke="url(#rwGoldRing)" strokeWidth="1.9" />
              <circle cx="150" cy="150" r="85.2" fill="none" stroke="#000000" strokeWidth="1" opacity="0.45" />
              <circle cx="150" cy="150" r="68" fill="none" stroke="url(#rwGoldRing)" strokeWidth="2.4" />
              <circle cx="150" cy="150" r="86" fill="url(#rwPocketShade)" pointerEvents="none" />

              {/* Center lathe-turned walnut cone */}
              <circle cx="150" cy="150" r="66.8" fill="url(#rwWoodCone)" stroke="#1b0d05" strokeWidth="1.2" />
              {/* Subtle wood lathe rings on center cone */}
              {[61, 54, 46, 38, 30, 22].map((r, i) => (
                <circle
                  key={`cg-${r}`}
                  cx="150"
                  cy="150"
                  r={r}
                  fill="none"
                  stroke={i % 2 === 0 ? '#1d0d05' : '#966539'}
                  strokeWidth={i === 1 ? '0.9' : '0.6'}
                  opacity={i % 2 === 0 ? 0.34 : 0.16}
                />
              ))}
              {/* Subtle inlaid brass trim ring on cone */}
              <circle cx="150" cy="150" r="56.5" fill="none" stroke="#a68142" strokeWidth="0.85" opacity="0.55" />
              <circle cx="150" cy="150" r="24" fill="none" stroke="#a68142" strokeWidth="0.9" opacity="0.5" />

              {/* Sculpted 4-arm turned brass turret spinner */}
              {[35, 125, 215, 305].map((armDeg) => (
                <g key={armDeg} transform={`rotate(${armDeg} 150 150)`}>
                  {/* Cast shadow onto walnut cone */}
                  <rect x="147.8" y="99" width="6.2" height="51" rx="2.8" fill="rgba(0,0,0,0.42)" transform="translate(2, 2.8)" />
                  <circle cx="152" cy="99" r="6.6" fill="rgba(0,0,0,0.38)" />
                  {/* Tapered shaft */}
                  <path
                    d="M 146.5,150 L 147.3,104 L 152.7,104 L 153.5,150 Z"
                    fill="url(#rwBrassArm)"
                    stroke="#432c10"
                    strokeWidth="0.5"
                  />
                  {/* Turned collar rings */}
                  <rect x="145.6" y="128" width="8.8" height="3.2" rx="1.4" fill="url(#rwBrassArm)" stroke="#432c10" strokeWidth="0.45" />
                  <rect x="145.8" y="109" width="8.4" height="3.4" rx="1.5" fill="url(#rwBrassArm)" stroke="#432c10" strokeWidth="0.45" />
                  {/* Brass ball finial */}
                  <circle cx="150" cy="97.5" r="6.2" fill="url(#rwBrassCap)" stroke="#462f11" strokeWidth="0.6" />
                  <circle cx="148.2" cy="95.7" r="1.5" fill="#f3e6c3" opacity="0.6" />
                </g>
              ))}

              {/* Center hub turret base & stepped finial cap */}
              <circle cx="152" cy="152.5" r="17.2" fill="rgba(0,0,0,0.38)" />
              <circle cx="150" cy="150" r="17" fill="url(#rwBrassCap)" stroke="#3e280d" strokeWidth="0.9" />
              <circle cx="150" cy="150" r="13.2" fill="#593a17" stroke="#c39d56" strokeWidth="0.8" />
              <circle cx="150" cy="150" r="9.6" fill="url(#rwBrassCap)" stroke="#4a3111" strokeWidth="0.7" />
              <circle cx="148.2" cy="148.2" r="2.2" fill="#f2e4c2" opacity="0.55" />
            </g>

            {/* Stationary directional bowl shading (adds depth while wheel spins underneath, no glow) */}
            <circle cx="150" cy="150" r="144" fill="url(#rwBowlDepth)" pointerEvents="none" />

            {/* Animated Ivory Roulette Ball with contact shadow & radial bounce */}
            <g
              style={{
                transformOrigin: '150px 150px',
                transform: `rotate(${ballAngle}deg)`,
                transition: isSpinTransition
                  ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.14, 0.89, 0.18, 1)`
                  : 'none',
              }}
            >
              <g
                style={{
                  transform: `translateY(${-ballRadius}px)`,
                  transition: `transform ${ballTransitionMs}ms cubic-bezier(0.24, 0.88, 0.32, 1)`,
                }}
              >
                <ellipse cx="150.6" cy="152.2" rx="5.4" ry="4.6" fill="rgba(0,0,0,0.52)" />
                <circle cx="150" cy="150" r="5" fill="url(#rwBall)" stroke="#5c574f" strokeWidth="0.3" />
                <circle cx="148.4" cy="148.3" r="1.4" fill="#ffffff" opacity="0.82" />
              </g>
            </g>
          </svg>
          )}
        </div>

        {/* Result Banner Overlay across lower half of wheel (Matches Screenshot 1 exactly) */}
        <AnimatePresence>
          {phase === 'result' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute top-[102px] inset-x-3 z-[45] rounded-md border-y border-amber-400/35 px-4 py-1.5 flex flex-col items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.65)]"
              style={{
                background: 'linear-gradient(180deg, rgba(84,48,20,0.82) 0%, rgba(56,28,10,0.9) 100%)',
                backdropFilter: 'blur(3px)',
              }}
            >
              <div className="flex items-center justify-center gap-3">
                {/* Slanted pocket badge with ivory ball */}
                <div
                  className="relative w-11 h-11 rounded-[4px] border border-amber-200/70 overflow-hidden shadow-md shrink-0 flex items-center justify-center"
                  style={{
                    background:
                      winColor === 'red'
                        ? 'linear-gradient(135deg, #b91c1c 0%, #8f1111 49%, #1f1b18 51%, #3d2210 100%)'
                        : winColor === 'green'
                          ? 'linear-gradient(135deg, #16a34a 0%, #117a37 49%, #1f1b18 51%, #3d2210 100%)'
                          : 'linear-gradient(135deg, #27272a 0%, #121212 49%, #3d2210 51%, #261408 100%)',
                  }}
                >
                  <span className="absolute top-0.5 right-1 text-[11px] font-black text-white leading-none drop-shadow">
                    {winningNumber}
                  </span>
                  <div className="absolute bottom-1.5 left-2 w-4 h-4 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-400 shadow-[0_2px_4px_rgba(0,0,0,0.8)]" />
                </div>

                {/* "Number X" headline */}
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[19px] font-bold text-amber-100 tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    Number
                  </span>
                  <span className="text-[28px] font-black text-white leading-none tabular-nums drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]">
                    {winningNumber}
                  </span>
                </div>
              </div>

              {/* My bet / My grades */}
              <div className="mt-1 flex flex-col items-center text-[13px] font-bold leading-snug">
                <div className="flex items-center gap-3 w-36 justify-between">
                  <span className="text-amber-50/95">My bet:</span>
                  <span className="text-[#ffd54f] tabular-nums">{formatCompact(lastRoundBet)}</span>
                </div>
                <div className="flex items-center gap-3 w-36 justify-between">
                  <span className="text-amber-50/95">My grades:</span>
                  <span className={`${lastRoundWin > 0 ? 'text-emerald-300' : 'text-[#ffd54f]'} tabular-nums`}>
                    {formatCompact(lastRoundWin)}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Curved Green Felt Casino Table */}
        <div
          className="relative z-[20] w-full pointer-events-auto pt-3 px-2.5 pb-2 rounded-t-[2.4rem] border-t-[4px] border-x-[3px]"
          style={{
            borderColor: '#b5923e',
            background:
              'radial-gradient(ellipse at 50% 0%, #249e58 0%, #167a42 42%, #0e5830 85%, #093e21 100%)',
            boxShadow:
              'inset 0 2px 10px rgba(255,235,150,0.35), inset 0 10px 28px rgba(0,0,0,0.28), 0 -10px 30px rgba(0,0,0,0.75)',
          }}
        >
          {/* Decorative inner gold hairline around top shoulders */}
          <div className="pointer-events-none absolute inset-[3px] rounded-t-[2.15rem] border-t border-x border-yellow-200/35" />

          {/* Upper Shoulder Controls Row: Left (?) Help Button & Right (Users) Players Button */}
          <div className="flex items-start justify-between px-1.5 min-h-[58px]">
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="w-[35px] h-[35px] rounded-full flex items-center justify-center transition-transform active:scale-90 hover:brightness-110 shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_0_1px_2px_rgba(255,255,255,0.4)] border-2 border-[#a88d4f]/75"
              style={{
                background: 'radial-gradient(circle at 35% 30%, #9b8f4d 0%, #6b6333 65%, #4a431f 100%)',
              }}
              aria-label={t('قواعد اللعبة', 'Game Rules')}
            >
              <span className="text-[#f7e7b3] font-black text-base leading-none drop-shadow">?</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPlayersModal(true)}
              className="w-[35px] h-[35px] rounded-full flex items-center justify-center transition-transform active:scale-90 hover:brightness-110 shadow-[0_3px_6px_rgba(0,0,0,0.45),inset_0_1px_2px_rgba(255,255,255,0.4)] border-2 border-[#a88d4f]/75"
              style={{
                background: 'radial-gradient(circle at 35% 30%, #9b8f4d 0%, #6b6333 65%, #4a431f 100%)',
              }}
              aria-label={t('اللاعبون النشطون', 'Active Players')}
            >
              <i className="fas fa-users text-[#f7e7b3] text-[13px] drop-shadow" />
            </button>
          </div>

          {/* Middle Info Row: New> History Box | Total bet / My bet | Flip Clock Countdown */}
          <div className="flex items-end justify-between gap-2 px-1 mt-1 mb-2.5 min-h-[60px]">
            {/* Left: Compact 3D translucent water-bubble New> box */}
            <div className="w-[62px] flex items-end justify-start">
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="relative w-[48px] rounded-xl overflow-hidden border border-white/20 flex flex-col items-center py-1.5 px-1 active:scale-95 transition-transform"
                style={{
                  background:
                    'linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.08) 48%, rgba(255,255,255,0.04) 78%, rgba(190,255,235,0.12) 100%)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  boxShadow:
                    'inset 0 1px 3px rgba(255,255,255,0.42), inset 0 -2px 5px rgba(255,255,255,0.12), 0 3px 10px rgba(0,0,0,0.16)',
                }}
                title={t('سجل النتائج', 'Result History')}
              >
                {/* Soft glossy water-droplet highlight */}
                <span className="pointer-events-none absolute top-[2px] inset-x-2 h-[34%] rounded-full bg-gradient-to-b from-white/30 to-transparent blur-[1px]" />
                <span className="relative z-10 text-[10px] font-extrabold text-white tracking-tight leading-tight flex items-center gap-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
                  New<span className="text-[9px]">&gt;</span>
                </span>
                <div className="relative z-10 mt-1 flex items-center justify-center">
                  {history.slice(0, 1).map((n, i) => (
                    <NumberBallBadge key={`${n}-${i}`} num={n} size="sm" />
                  ))}
                </div>
              </button>
            </div>

            {/* Center: Total bet & My bet */}
            <div className="flex-1 flex flex-col items-center justify-center pb-0.5 leading-snug">
              <div className="text-[13.5px] font-bold text-amber-50/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                Total bet:{' '}
                <span className="text-[#ffd54f] font-black tabular-nums">
                  {formatCompact(poolTotals.grandTotal)}
                </span>
              </div>
              <div className="text-[13.5px] font-bold text-amber-50/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                My bet:{' '}
                <span className="text-[#ffd54f] font-black tabular-nums">
                  {formatCompact(myTotalBet)}
                </span>
              </div>
            </div>

            {/* Right: Mechanical Flip-Clock Countdown (Matches Screenshot 2) */}
            <div className="w-[62px] flex items-center justify-end">
              {phase === 'betting' ? (
                <div
                  className="relative w-[62px] h-[52px] rounded-xl flex items-center justify-center border border-slate-500/40"
                  style={{
                    background: 'linear-gradient(180deg, #3a4046 0%, #1c2024 45%, #0e1013 100%)',
                    boxShadow:
                      '0 5px 10px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,255,255,0.28)',
                  }}
                >
                  {/* Inner flip card */}
                  <div
                    className="relative w-[48px] h-[34px] rounded-md overflow-hidden flex items-center justify-center border border-slate-700/80"
                    style={{
                      background: 'linear-gradient(180deg, #1b2228 0%, #2a333b 49%, #13181c 51%, #20282e 100%)',
                      boxShadow: 'inset 0 1px 4px rgba(0,0,0,0.75)',
                    }}
                  >
                    <span
                      className={`text-[24px] font-black tabular-nums leading-none tracking-tight ${
                        timeLeft <= 3 ? 'text-rose-400 animate-pulse' : 'text-[#89d4ff]'
                      }`}
                      style={{ textShadow: timeLeft <= 3 ? '0 0 8px rgba(251,113,133,0.7)' : '0 0 8px rgba(125,211,252,0.55)' }}
                    >
                      {timeLeft}
                    </span>
                    {/* Horizontal flip seam */}
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-black/75 shadow-[0_1px_0_rgba(255,255,255,0.12)]" />
                  </div>
                </div>
              ) : (
                <div className="w-[62px] h-[52px] flex items-center justify-center">
                  {phase === 'spinning' && (
                    <div className="w-8 h-8 rounded-full border-2 border-amber-300/30 border-t-amber-300 animate-spin" />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 2 x 4 Betting Grid (Exact Match to Reference Screenshots) */}
          <div className="grid grid-cols-4 gap-2 px-0.5 mb-2.5">
            {BET_BOXES.map((box) => {
              const myAmt = bets[box.key] || 0;
              const totalAmt = poolTotals.perBox[box.key] || 0;
              const isWinningCell = phase === 'result' && box.check(winningNumber);

              return (
                <button
                  key={box.key}
                  ref={(el) => {
                    betBoxRefs.current[box.key] = el;
                  }}
                  type="button"
                  disabled={phase !== 'betting'}
                  onClick={() => handlePlaceBet(box.key)}
                  className={`relative h-[82px] rounded-xl flex flex-col items-center justify-between py-1.5 px-1 select-none focus:outline-none ${
                    phase === 'betting' ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{
                    background: 'linear-gradient(180deg, #218e50 0%, #177842 100%)',
                    border: '1.5px solid #63d997',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -2px 6px rgba(0,0,0,0.18)',
                  }}
                >
                  {/* Crisp on/off blinking yellow highlight border on winning boxes */}
                  {isWinningCell && (
                    <motion.span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-[1.5px] rounded-xl border-[2.5px] border-[#fde047]"
                      initial={{ opacity: 1 }}
                      animate={{ opacity: [1, 1, 0, 0] }}
                      transition={{ duration: 0.8, times: [0, 0.499, 0.5, 1], repeat: Infinity, ease: 'linear' }}
                    />
                  )}

                  {/* Top: myBet / totalBet */}
                  <span className="text-[11px] font-bold text-[#e7f8c3] leading-none tabular-nums">
                    {formatCompact(myAmt)}/{formatCompact(totalAmt)}
                  </span>

                  {/* Middle: Category label */}
                  <span
                    className={`font-extrabold leading-none tracking-tight text-[#0b4726] ${
                      box.key === 'zero'
                        ? 'text-[22px]'
                        : 'text-[19px]'
                    }`}
                  >
                    {box.label}
                  </span>

                  {/* Bottom: Multiplier */}
                  <span className="text-[15px] font-extrabold leading-none tabular-nums text-[#0f5c31]">
                    x{box.multiplier}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Dark Wood & Gold Control Bar */}
        <div
          className="relative z-[25] w-full pointer-events-auto flex items-center justify-between gap-2 px-2.5 py-2 border-t border-amber-400/30"
          style={{
            background: 'linear-gradient(180deg, #1d1e20 0%, #101112 60%, #09090a 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,215,120,0.2)',
          }}
        >
          {/* Left: Slim translucent coin balance pill that fills horizontally to fit the number */}
          <AutoFitCoinPill value={localBalance} />

          {/* Right: 4 Casino Chips (1000, 10K, 100K, 500K) */}
          <div className="flex items-center justify-end gap-1.5 shrink-0">
            {CHIPS.map((chip) => (
              <div
                key={chip.value}
                ref={(el) => {
                  chipButtonRefs.current[chip.value] = el;
                }}
              >
                <CasinoChip
                  chip={chip}
                  selected={selectedChip === chip.value}
                  onClick={() => {
                    setSelectedChip(chip.value);
                    playSfx('chip');
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Thrown Chips Flight & Table Stack Overlay (one thrown chip per tap) */}
        <div className="pointer-events-none absolute inset-0 z-[40] overflow-visible">
          {thrownChips.map((item) => (
            <motion.div
              key={item.id}
              initial={{
                x: item.startX - 16,
                y: item.startY - 16,
                scale: 1.35,
                rotate: 0,
                opacity: 0.98,
              }}
              animate={{
                x: item.targetX - 16,
                y: item.targetY - 16,
                scale: 0.78,
                rotate: item.rotation,
                opacity: 1,
              }}
              transition={{
                duration: 0.34,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="absolute top-0 left-0 w-[32px] h-[32px] rounded-full flex items-center justify-center"
              style={{
                background: `radial-gradient(circle at 35% 30%, ${item.chip.outerStops[0]} 0%, ${item.chip.outerStops[1]} 55%, ${item.chip.outerStops[2]} 100%)`,
                border: `2px solid ${item.chip.stroke}`,
                boxShadow: '0 3px 6px rgba(0,0,0,0.55), inset 0 1px 2px rgba(255,255,255,0.45)',
              }}
            >
              <div
                className="w-[22px] h-[22px] rounded-full flex items-center justify-center"
                style={{
                  background: `radial-gradient(circle at 40% 30%, ${item.chip.innerStops[0]} 0%, ${item.chip.innerStops[1]} 75%, ${item.chip.innerStops[2]} 100%)`,
                  border: `1.5px dashed ${item.chip.stroke}`,
                }}
              >
                <span
                  className={`font-extrabold text-white leading-none tabular-nums tracking-tighter ${
                    item.chip.label.length >= 6
                      ? 'text-[5.5px]'
                      : item.chip.label.length === 5
                        ? 'text-[6px]'
                        : 'text-[7px]'
                  }`}
                  style={{ textShadow: '0 1px 1px rgba(0,0,0,0.85)' }}
                >
                  {item.chip.label}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Rules, Odds & Quick Controls Modal (?) */}
      <AnimatePresence>
        {showRulesModal && (
          <div
            className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowRulesModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              onClick={(e) => e.stopPropagation()}
              dir={language === 'ar' ? 'rtl' : 'ltr'}
              className="w-full max-w-sm rounded-3xl bg-[#0e341e] shadow-2xl overflow-hidden text-white"
            >
              <div className="px-5 py-3.5 bg-black/30 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-black text-base text-amber-200 flex items-center gap-2">
                  <i className="fas fa-circle-question" />
                  {t('قواعد لعبة الروليت', 'Roulette Rules & Payouts')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80 hover:text-white"
                >
                  <i className="fas fa-times text-xs" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <p className="text-emerald-100/90 leading-relaxed">
                  {t(
                    'اختر قيمة الفيش ثم اضغط على أي مربع للرهان خلال 15 ثانية. بعد انتهاء العد التنازلي تدور عجلة الروليت الأوروبية (0-36) وتُسقط الكرة لتحديد الرقم الفائز.',
                    'Choose a chip value and tap any box to bet during the 15-second countdown. When the clock hits 0, the European wheel (0-36) spins and reveals the winning number.'
                  )}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { k: '0', m: 'x36', d: t('الرقم الأخضر 0', 'Green zero') },
                    { k: '1-12 / 13-24 / 25-36', m: 'x3', d: t('العشرات الثلاث', 'Dozens') },
                    { k: 'Red / Black', m: 'x2', d: t('أحمر أو أسود', 'Red or Black') },
                    { k: 'Odd / Even', m: 'x2', d: t('فردي أو زوجي', 'Odd or Even') },
                  ].map((item) => (
                    <div key={item.k} className="bg-black/25 border border-emerald-400/20 rounded-xl p-2.5">
                      <div className="flex items-center justify-between font-black">
                        <span className="text-white text-[11px]">{item.k}</span>
                        <span className="text-amber-300 tabular-nums">{item.m}</span>
                      </div>
                      <div className="text-[10px] text-emerald-200/70 mt-0.5">{item.d}</div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Active Players Modal */}
      <AnimatePresence>
        {showPlayersModal && (
          <div
            className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowPlayersModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              onClick={(e) => e.stopPropagation()}
              dir={language === 'ar' ? 'rtl' : 'ltr'}
              className="w-full max-w-sm min-h-[260px] rounded-3xl bg-[#0e341e] shadow-2xl overflow-hidden text-white max-h-[70vh] flex flex-col"
            >
              <div className="px-5 py-3.5 bg-black/30 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-black text-base text-amber-200 flex items-center gap-2">
                  <i className="fas fa-users" />
                  {t('اللاعبون في هذه الجولة', 'Players This Round')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPlayersModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80"
                >
                  <i className="fas fa-times text-xs" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-2">
                {activePlayersList.length === 0 ? (
                  <p className="text-center text-xs text-emerald-100/60 py-8">
                    {t('لا توجد رهانات نشطة في هذه الجولة بعد', 'No active bets placed in this round yet')}
                  </p>
                ) : (
                  activePlayersList.map((p, idx) => (
                    <div
                      key={`${p.name}-${idx}`}
                      className="flex items-center justify-between bg-black/25 border border-emerald-400/20 rounded-xl px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] font-black text-amber-300 w-4 tabular-nums">{idx + 1}</span>
                        {p.photo ? (
                          /\.(mp4|webm|ogg|mov)(\?|$)/i.test(p.photo) || p.photo.includes('video') ? (
                            <video
                              src={p.photo}
                              autoPlay
                              loop
                              muted
                              playsInline
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <img
                              src={p.photo}
                              alt={p.name}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          )
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-emerald-800 flex items-center justify-center text-xs font-black shrink-0">
                            {p.name.charAt(0)}
                          </div>
                        )}
                        <span className="text-xs font-bold truncate">
                          {p.name} {p.isMe ? `(${t('أنت', 'You')})` : ''}
                        </span>
                      </div>
                      <span className="text-xs font-black text-amber-300 tabular-nums">
                        {p.total.toLocaleString('en-US')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Results History Modal (same size as Players modal, last 26 result circles only) */}
      <AnimatePresence>
        {showHistoryModal && (
          <div
            className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowHistoryModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              onClick={(e) => e.stopPropagation()}
              dir={language === 'ar' ? 'rtl' : 'ltr'}
              className="w-full max-w-sm rounded-3xl bg-[#0e341e] shadow-2xl overflow-hidden text-white max-h-[70vh] flex flex-col"
            >
              <div className="px-5 py-3.5 bg-black/30 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-black text-base text-amber-200 flex items-center gap-2">
                  <i className="fas fa-history" />
                  {t('سجل النتائج', 'Result History')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHistoryModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80"
                >
                  <i className="fas fa-times text-xs" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto flex items-center justify-center">
                <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
                  {history.slice(0, 14).map((n, idx) => (
                    <NumberBallBadge key={`${n}-${idx}`} num={n} size="md" />
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

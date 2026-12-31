import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { db } from '../firebase';

export type LevelIconMap = Record<string, string>;
export type LevelBadgeContext = 'profile' | 'room' | 'leaderboard';

export interface LevelIconStyle {
  mdHeight: number;
  smHeight: number;
  mdGap: number;
  smGap: number;
  profileOffsetX: number;
  roomOffsetX: number;
  leaderboardOffsetX: number;
}

export const DEFAULT_LEVEL_ICON_STYLE: LevelIconStyle = {
  mdHeight: 20,
  smHeight: 15,
  mdGap: 8,
  smGap: 4,
  profileOffsetX: 0,
  roomOffsetX: 0,
  leaderboardOffsetX: 0,
};

export interface LevelIconsState {
  wealth: LevelIconMap;
  charisma: LevelIconMap;
  style: LevelIconStyle;
}

const WEALTH_CACHE_KEY = 'yp_wealth_level_icons';
const CHARISMA_CACHE_KEY = 'yp_charisma_level_icons';
const STYLE_CACHE_KEY = 'yp_level_icon_style';

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
};

export const sanitizeLevelIconStyle = (raw: any): LevelIconStyle => {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LEVEL_ICON_STYLE };
  const legacyOffset = clamp(raw.offsetX, -40, 40, 0);
  return {
    mdHeight: clamp(raw.mdHeight, 12, 48, DEFAULT_LEVEL_ICON_STYLE.mdHeight),
    smHeight: clamp(raw.smHeight, 10, 36, DEFAULT_LEVEL_ICON_STYLE.smHeight),
    mdGap: clamp(raw.mdGap, 0, 24, DEFAULT_LEVEL_ICON_STYLE.mdGap),
    smGap: clamp(raw.smGap, 0, 16, DEFAULT_LEVEL_ICON_STYLE.smGap),
    profileOffsetX:
      raw.profileOffsetX !== undefined
        ? clamp(raw.profileOffsetX, -40, 40, DEFAULT_LEVEL_ICON_STYLE.profileOffsetX)
        : legacyOffset,
    roomOffsetX:
      raw.roomOffsetX !== undefined
        ? clamp(raw.roomOffsetX, -40, 40, DEFAULT_LEVEL_ICON_STYLE.roomOffsetX)
        : legacyOffset,
    leaderboardOffsetX:
      raw.leaderboardOffsetX !== undefined
        ? clamp(raw.leaderboardOffsetX, -40, 40, DEFAULT_LEVEL_ICON_STYLE.leaderboardOffsetX)
        : legacyOffset,
  };
};

const readCache = (key: string): LevelIconMap => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const readStyleCache = (): LevelIconStyle => {
  try {
    const raw = localStorage.getItem(STYLE_CACHE_KEY);
    if (!raw) return { ...DEFAULT_LEVEL_ICON_STYLE };
    return sanitizeLevelIconStyle(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LEVEL_ICON_STYLE };
  }
};

const writeCache = (key: string, data: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
};

const sanitizeIconMap = (raw: any): LevelIconMap => {
  const result: LevelIconMap = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed) {
        result[String(k)] = trimmed;
      }
    }
  }
  return result;
};

// Module-level singleton cache & listeners shared across all views.
let currentState: LevelIconsState = {
  wealth: readCache(WEALTH_CACHE_KEY),
  charisma: readCache(CHARISMA_CACHE_KEY),
  style: readStyleCache(),
};
const subscribers = new Set<(state: LevelIconsState) => void>();
let listenersStarted = false;

const notifySubscribers = () => {
  subscribers.forEach((cb) => cb(currentState));
};

const ensureListeners = () => {
  if (listenersStarted) return;
  listenersStarted = true;

  onSnapshot(
    doc(db, 'settings', 'wealth_level_icons'),
    (snap) => {
      const icons = snap.exists() ? sanitizeIconMap(snap.data()?.icons) : {};
      currentState = { ...currentState, wealth: icons };
      writeCache(WEALTH_CACHE_KEY, icons);
      notifySubscribers();
    },
    () => {
      // Keep cached icons on transient connection error
    }
  );

  onSnapshot(
    doc(db, 'settings', 'charisma_level_icons'),
    (snap) => {
      const icons = snap.exists() ? sanitizeIconMap(snap.data()?.icons) : {};
      currentState = { ...currentState, charisma: icons };
      writeCache(CHARISMA_CACHE_KEY, icons);
      notifySubscribers();
    },
    () => {
      // Keep cached icons on transient connection error
    }
  );

  onSnapshot(
    doc(db, 'settings', 'level_icon_style'),
    (snap) => {
      const style = snap.exists()
        ? sanitizeLevelIconStyle(snap.data())
        : { ...DEFAULT_LEVEL_ICON_STYLE };
      currentState = { ...currentState, style };
      writeCache(STYLE_CACHE_KEY, style);
      notifySubscribers();
    },
    () => {
      // Keep cached style on transient connection error
    }
  );
};

export const useLevelIcons = (): LevelIconsState => {
  const [state, setState] = useState<LevelIconsState>(() => currentState);

  useEffect(() => {
    ensureListeners();
    setState(currentState);
    const listener = (next: LevelIconsState) => setState(next);
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }, []);

  return state;
};

export const useLevelIconStyle = (): LevelIconStyle => {
  return useLevelIcons().style;
};

interface LevelTier {
  name: string;
  color: string;
  bg: string;
  bar: string;
  border: string;
  glow?: string;
}

interface LevelBadgeProps {
  type: 'wealth' | 'charisma';
  level: number;
  tier: LevelTier;
  size?: 'md' | 'sm';
  context?: LevelBadgeContext;
  title?: string;
  className?: string;
  applyOffset?: boolean;
}

const getOffsetForContext = (style: LevelIconStyle, context: LevelBadgeContext): number => {
  if (context === 'room') return style.roomOffsetX;
  if (context === 'leaderboard') return style.leaderboardOffsetX;
  return style.profileOffsetX;
};

export const LevelBadge: React.FC<LevelBadgeProps> = ({
  type,
  level,
  tier,
  size = 'md',
  context,
  title,
  className = '',
  applyOffset = true,
}) => {
  const { wealth, charisma, style } = useLevelIcons();
  const customUrl = (type === 'wealth' ? wealth : charisma)[String(level)] || '';
  const [failedUrl, setFailedUrl] = useState<string>('');

  const resolvedContext: LevelBadgeContext = context ?? (size === 'sm' ? 'leaderboard' : 'profile');
  const offsetX = applyOffset ? getOffsetForContext(style, resolvedContext) : 0;

  const showCustom = Boolean(customUrl) && failedUrl !== customUrl;
  const offsetStyle: React.CSSProperties =
    offsetX !== 0 ? { transform: `translateX(${offsetX}px)` } : {};

  if (showCustom) {
    const heightPx = size === 'sm' ? style.smHeight : style.mdHeight;
    const maxWidthPx = Math.round(heightPx * 4);
    return (
      <img
        src={customUrl}
        alt=""
        title={title}
        decoding="async"
        onError={() => setFailedUrl(customUrl)}
        style={{
          height: `${heightPx}px`,
          maxWidth: `${maxWidthPx}px`,
          ...offsetStyle,
        }}
        className={`w-auto object-contain block shrink-0 select-none ${className}`}
      />
    );
  }

  const iconClass = type === 'wealth' ? 'fas fa-crown' : 'fas fa-heart';

  if (size === 'sm') {
    return (
      <div
        style={offsetStyle}
        className={`flex items-center gap-1 px-1 py-0.5 rounded-full border ${tier.border} ${tier.bg} backdrop-blur-sm shadow-sm ${className}`}
        title={title}
      >
        <div className={`w-3 h-3 rounded-full ${tier.bar} flex items-center justify-center text-[6px] text-white`}>
          <i className={iconClass}></i>
        </div>
        <span className={`text-[7px] font-black ${tier.color}`}>{level}</span>
      </div>
    );
  }

  return (
    <div
      style={offsetStyle}
      className={`flex items-center gap-1.5 px-3 py-1 rounded-full border ${tier.border} ${tier.bg} backdrop-blur-md shadow-lg ${className}`}
      title={title}
    >
      <div className={`w-4 h-4 rounded-full ${tier.bar} flex items-center justify-center text-[8px] text-white`}>
        <i className={iconClass}></i>
      </div>
      <span className={`text-[10px] font-black ${tier.color}`}>{level}</span>
    </div>
  );
};

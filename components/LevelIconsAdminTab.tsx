import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { db } from '../firebase';
import { useLanguage } from '../LanguageContext';
import {
  DEFAULT_LEVEL_ICON_STYLE,
  LevelIconStyle,
  sanitizeLevelIconStyle,
} from './LevelBadge';

interface LevelIconsAdminTabProps {
  type: 'wealth' | 'charisma';
}

const LEVELS = Array.from({ length: 100 }, (_, i) => i + 1);

const findFirstIcon = (map: Record<string, string>): string => {
  for (const lvl of LEVELS) {
    const val = (map[String(lvl)] || '').trim();
    if (val) return val;
  }
  return '';
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accentClass?: string;
  onChange: (next: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'px',
  accentClass = 'accent-purple-500',
  onChange,
}) => (
  <div className="bg-black/25 px-3 py-2 rounded-xl border border-white/5 space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-[10px] font-black">
      <span className="text-white/80 truncate">{label}</span>
      <span className="text-purple-200 whitespace-nowrap shrink-0" dir="ltr">
        {value}{unit}
      </span>
    </div>
    <div className="flex items-center gap-2" dir="ltr">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        className="w-6 h-6 rounded-lg bg-purple-500/20 border border-purple-400/30 text-purple-200 font-black text-xs flex items-center justify-center shrink-0 active:scale-90 transition-transform"
      >
        -
      </button>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`flex-1 ${accentClass} cursor-pointer touch-none h-1.5`}
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        className="w-6 h-6 rounded-lg bg-purple-500/20 border border-purple-400/30 text-purple-200 font-black text-xs flex items-center justify-center shrink-0 active:scale-90 transition-transform"
      >
        +
      </button>
    </div>
  </div>
);

export const LevelIconsAdminTab: React.FC<LevelIconsAdminTabProps> = ({ type }) => {
  const { t } = useLanguage();
  const isWealth = type === 'wealth';
  const docId = isWealth ? 'wealth_level_icons' : 'charisma_level_icons';
  const otherDocId = isWealth ? 'charisma_level_icons' : 'wealth_level_icons';
  const accentText = isWealth ? 'text-amber-300' : 'text-pink-300';
  const accentBg = isWealth
    ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
    : 'bg-pink-500/15 border-pink-400/30 text-pink-200';
  const saveBtnGradient = isWealth
    ? 'from-amber-500 via-yellow-500 to-orange-500'
    : 'from-pink-500 via-rose-500 to-purple-600';

  const [icons, setIcons] = useState<Record<string, string>>({});
  const [otherIcons, setOtherIcons] = useState<Record<string, string>>({});
  const [iconStyle, setIconStyle] = useState<LevelIconStyle>({ ...DEFAULT_LEVEL_ICON_STYLE });
  const [failedPreviews, setFailedPreviews] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [searchLevel, setSearchLevel] = useState('');
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showStylePanel, setShowStylePanel] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    setHasUnsavedChanges(false);
    setSaveMessage(null);
    const unsubMain = onSnapshot(
      doc(db, 'settings', docId),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data()?.icons;
          const next: Record<string, string> = {};
          if (raw && typeof raw === 'object') {
            for (const lvl of LEVELS) {
              const val = raw[String(lvl)];
              if (typeof val === 'string' && val.trim()) {
                next[String(lvl)] = val.trim();
              }
            }
          }
          setIcons(next);
        } else {
          setIcons({});
        }
        setFailedPreviews({});
        setHasUnsavedChanges(false);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      }
    );

    const unsubOther = onSnapshot(
      doc(db, 'settings', otherDocId),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data()?.icons;
          const next: Record<string, string> = {};
          if (raw && typeof raw === 'object') {
            for (const lvl of LEVELS) {
              const val = raw[String(lvl)];
              if (typeof val === 'string' && val.trim()) {
                next[String(lvl)] = val.trim();
              }
            }
          }
          setOtherIcons(next);
        } else {
          setOtherIcons({});
        }
      },
      () => {
        // Ignore transient read errors
      }
    );

    const unsubStyle = onSnapshot(
      doc(db, 'settings', 'level_icon_style'),
      (snap) => {
        setIconStyle(
          snap.exists()
            ? sanitizeLevelIconStyle(snap.data())
            : { ...DEFAULT_LEVEL_ICON_STYLE }
        );
      },
      () => {
        // Ignore transient read errors
      }
    );

    return () => {
      unsubMain();
      unsubOther();
      unsubStyle();
    };
  }, [docId, otherDocId]);

  const filledCount = useMemo(() => {
    let count = 0;
    for (const lvl of LEVELS) {
      if ((icons[String(lvl)] || '').trim()) count++;
    }
    return count;
  }, [icons]);

  const visibleLevels = useMemo(() => {
    const q = searchLevel.trim();
    return LEVELS.filter((lvl) => {
      if (q && !String(lvl).includes(q)) return false;
      if (onlyFilled && !(icons[String(lvl)] || '').trim()) return false;
      return true;
    });
  }, [searchLevel, onlyFilled, icons]);

  const previewWealthUrl = useMemo(
    () => findFirstIcon(isWealth ? icons : otherIcons),
    [isWealth, icons, otherIcons]
  );
  const previewCharismaUrl = useMemo(
    () => findFirstIcon(isWealth ? otherIcons : icons),
    [isWealth, icons, otherIcons]
  );

  const updateStyle = (field: keyof LevelIconStyle, value: number) => {
    setIconStyle((prev) => sanitizeLevelIconStyle({ ...prev, [field]: value }));
    setHasUnsavedChanges(true);
    if (saveMessage) setSaveMessage(null);
  };

  const handleResetStyle = () => {
    setIconStyle({ ...DEFAULT_LEVEL_ICON_STYLE });
    setHasUnsavedChanges(true);
    if (saveMessage) setSaveMessage(null);
  };

  const handleChangeUrl = (lvl: number, value: string) => {
    const key = String(lvl);
    setIcons((prev) => ({ ...prev, [key]: value }));
    setFailedPreviews((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setHasUnsavedChanges(true);
    if (saveMessage) setSaveMessage(null);
  };

  const handleClearLevel = (lvl: number) => {
    const key = String(lvl);
    setIcons((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setFailedPreviews((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setHasUnsavedChanges(true);
    if (saveMessage) setSaveMessage(null);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const cleaned: Record<string, string> = {};
      for (const lvl of LEVELS) {
        const val = (icons[String(lvl)] || '').trim();
        if (val) {
          cleaned[String(lvl)] = val;
        }
      }
      const cleanStyle = sanitizeLevelIconStyle(iconStyle);
      await Promise.all([
        setDoc(doc(db, 'settings', docId), { icons: cleaned }),
        setDoc(doc(db, 'settings', 'level_icon_style'), cleanStyle),
      ]);
      setIcons(cleaned);
      setIconStyle(cleanStyle);
      setHasUnsavedChanges(false);
      setSaveMessage({
        kind: 'success',
        text: isWealth
          ? t('تم حفظ أيقونات مستوى الثروة وإعدادات الحجم والتباعد', 'Wealth level icons and size/spacing saved')
          : t('تم حفظ أيقونات مستوى الجاذبية وإعدادات الحجم والتباعد', 'Charisma level icons and size/spacing saved'),
      });
    } catch {
      setSaveMessage({
        kind: 'error',
        text: t('حدث خطأ أثناء الحفظ، حاول مرة أخرى', 'Failed to save, please try again'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const renderPreviewBadge = (
    badgeType: 'wealth' | 'charisma',
    url: string,
    heightPx: number,
    offsetX: number
  ) => {
    const transformStyle: React.CSSProperties =
      offsetX !== 0 ? { transform: `translateX(${offsetX}px)` } : {};

    if (url) {
      return (
        <img
          src={url}
          alt=""
          style={{
            height: `${heightPx}px`,
            maxWidth: `${Math.round(heightPx * 4)}px`,
            ...transformStyle,
          }}
          className="w-auto object-contain block shrink-0 select-none"
        />
      );
    }

    const isSmall = heightPx <= 16;
    return (
      <div
        style={transformStyle}
        className={`flex items-center rounded-full border backdrop-blur-sm ${
          badgeType === 'wealth'
            ? 'border-amber-400/30 bg-amber-500/15 text-amber-300'
            : 'border-pink-400/30 bg-pink-500/15 text-pink-300'
        } ${isSmall ? 'gap-1 px-1 py-0.5 text-[7px]' : 'gap-1.5 px-2.5 py-0.5 text-[9px]'} font-black`}
      >
        <div
          className={`${isSmall ? 'w-3 h-3 text-[6px]' : 'w-3.5 h-3.5 text-[7px]'} rounded-full ${
            badgeType === 'wealth' ? 'bg-amber-400' : 'bg-pink-400'
          } flex items-center justify-center text-white`}
        >
          <i className={`fas ${badgeType === 'wealth' ? 'fa-crown' : 'fa-heart'}`}></i>
        </div>
        <span>1</span>
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-in fade-in pb-10">
      <div className="bg-[#180e2d]/70 backdrop-blur-md p-3.5 sm:p-5 rounded-[1.75rem] border border-white/10 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${accentBg}`}>
                <i className={`fas ${isWealth ? 'fa-crown' : 'fa-heart'} text-xs`}></i>
              </div>
              <h2 className={`text-sm font-black truncate ${accentText}`}>
                {isWealth
                  ? t('أيقونات مستوى الثروة (1 - 100)', 'Wealth Level Icons (1 - 100)')
                  : t('أيقونات مستوى الجاذبية (1 - 100)', 'Charisma Level Icons (1 - 100)')}
              </h2>
            </div>
            <p className="text-[10px] font-bold text-white/45 mt-1.5 leading-relaxed">
              {t(
                'ضع رابط الأيقونة لكل مستوى وتحكم في حجم الأيقونات والتباعد يمين ويسار، وعند الحفظ يتطبق فوراً في البروفايل وواجهة التطبيق.',
                'Set icon URLs and control icon size and horizontal spacing. Saving applies immediately across profile and app views.'
              )}
            </p>
          </div>
          <div className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-black whitespace-nowrap shrink-0 ${accentBg}`}>
            {filledCount} / 100
          </div>
        </div>

        {/* Size & Spacing Controls */}
        <div className="bg-[#100623]/60 rounded-2xl border border-white/10 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setShowStylePanel((v) => !v)}
              className="flex items-center gap-2 text-xs font-black text-white min-w-0"
            >
              <i className="fas fa-sliders-h text-purple-400 text-[11px]"></i>
              <span className="truncate">{t('التحكم في الحجم والتباعد', 'Size & Spacing Controls')}</span>
              <i className={`fas fa-chevron-${showStylePanel ? 'up' : 'down'} text-[9px] text-white/40`}></i>
            </button>
            <button
              type="button"
              onClick={handleResetStyle}
              className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[9px] font-black text-white/60 hover:text-white active:scale-95 transition-all shrink-0"
            >
              {t('إعادة ضبط', 'Reset')}
            </button>
          </div>

          {showStylePanel && (
            <div className="px-3.5 pb-3.5 space-y-3 border-t border-white/5 pt-3">
              {/* Live Previews */}
              <div className="grid grid-cols-1 gap-2">
                <div className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1 overflow-hidden">
                  <div className="flex items-center justify-between text-[9px] font-black text-white/45">
                    <span>{t('معاينة البروفايل', 'Profile Preview')}</span>
                    <span dir="ltr">{iconStyle.mdHeight}px • gap {iconStyle.mdGap}px • x {iconStyle.profileOffsetX}px</span>
                  </div>
                  <div
                    className="flex items-center justify-center min-h-[34px]"
                    style={{ gap: `${iconStyle.mdGap}px` }}
                  >
                    {renderPreviewBadge('wealth', previewWealthUrl, iconStyle.mdHeight, iconStyle.profileOffsetX)}
                    {renderPreviewBadge('charisma', previewCharismaUrl, iconStyle.mdHeight, iconStyle.profileOffsetX)}
                  </div>
                </div>

                <div className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1 overflow-hidden">
                  <div className="flex items-center justify-between text-[9px] font-black text-white/45">
                    <span>{t('معاينة الغرفة', 'Room Preview')}</span>
                    <span dir="ltr">{iconStyle.mdHeight}px • gap {iconStyle.mdGap}px • x {iconStyle.roomOffsetX}px</span>
                  </div>
                  <div
                    className="flex items-center justify-center min-h-[34px]"
                    style={{ gap: `${iconStyle.mdGap}px` }}
                  >
                    {renderPreviewBadge('wealth', previewWealthUrl, iconStyle.mdHeight, iconStyle.roomOffsetX)}
                    {renderPreviewBadge('charisma', previewCharismaUrl, iconStyle.mdHeight, iconStyle.roomOffsetX)}
                  </div>
                </div>

                <div className="bg-black/40 border border-white/10 rounded-xl px-3 py-2 flex flex-col gap-1 overflow-hidden">
                  <div className="flex items-center justify-between text-[9px] font-black text-white/45">
                    <span>{t('معاينة الصدارة', 'Leaderboard Preview')}</span>
                    <span dir="ltr">{iconStyle.smHeight}px • gap {iconStyle.smGap}px • x {iconStyle.leaderboardOffsetX}px</span>
                  </div>
                  <div
                    className="flex items-center justify-center min-h-[28px]"
                    style={{ gap: `${iconStyle.smGap}px` }}
                  >
                    {renderPreviewBadge('wealth', previewWealthUrl, iconStyle.smHeight, iconStyle.leaderboardOffsetX)}
                    {renderPreviewBadge('charisma', previewCharismaUrl, iconStyle.smHeight, iconStyle.leaderboardOffsetX)}
                  </div>
                </div>
              </div>

              {/* Sliders */}
              <div className="space-y-2">
                <SliderRow
                  label={t('حجم الأيقونات (البروفايل والغرف)', 'Icon Size (Profile & Rooms)')}
                  value={iconStyle.mdHeight}
                  min={12}
                  max={48}
                  accentClass={isWealth ? 'accent-amber-400' : 'accent-pink-400'}
                  onChange={(v) => updateStyle('mdHeight', v)}
                />
                <SliderRow
                  label={t('حجم الأيقونات (واجهة التطبيق والصدارة)', 'Icon Size (Leaderboard)')}
                  value={iconStyle.smHeight}
                  min={10}
                  max={36}
                  accentClass={isWealth ? 'accent-amber-400' : 'accent-pink-400'}
                  onChange={(v) => updateStyle('smHeight', v)}
                />
                <SliderRow
                  label={t('التباعد بين الأيقونات (البروفايل والغرف)', 'Spacing Between Icons (Profile & Rooms)')}
                  value={iconStyle.mdGap}
                  min={0}
                  max={24}
                  accentClass="accent-purple-400"
                  onChange={(v) => updateStyle('mdGap', v)}
                />
                <SliderRow
                  label={t('التباعد بين الأيقونات (واجهة التطبيق والصدارة)', 'Spacing Between Icons (Leaderboard)')}
                  value={iconStyle.smGap}
                  min={0}
                  max={16}
                  accentClass="accent-purple-400"
                  onChange={(v) => updateStyle('smGap', v)}
                />
                <SliderRow
                  label={t('تحريك يمين / يسار (البروفايل)', 'Horizontal Offset (Profile)')}
                  value={iconStyle.profileOffsetX}
                  min={-40}
                  max={40}
                  accentClass="accent-cyan-400"
                  onChange={(v) => updateStyle('profileOffsetX', v)}
                />
                <SliderRow
                  label={t('تحريك يمين / يسار (الغرفة)', 'Horizontal Offset (Room)')}
                  value={iconStyle.roomOffsetX}
                  min={-40}
                  max={40}
                  accentClass="accent-emerald-400"
                  onChange={(v) => updateStyle('roomOffsetX', v)}
                />
                <SliderRow
                  label={t('تحريك يمين / يسار (الصدارة)', 'Horizontal Offset (Leaderboard)')}
                  value={iconStyle.leaderboardOffsetX}
                  min={-40}
                  max={40}
                  accentClass="accent-sky-400"
                  onChange={(v) => updateStyle('leaderboardOffsetX', v)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Controls: Search + Filter + Top Save */}
        <div className="sticky top-0 z-20 bg-[#180e2d]/95 backdrop-blur-md -mx-1 px-1 py-2 rounded-xl space-y-2.5 border-b border-white/5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <i className="fas fa-search absolute top-1/2 -translate-y-1/2 right-3 text-[10px] text-white/35 pointer-events-none"></i>
              <input
                type="text"
                inputMode="numeric"
                value={searchLevel}
                onChange={(e) => setSearchLevel(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                placeholder={t('بحث برقم الليفل (1 - 100)...', 'Jump to level (1 - 100)...')}
                className="w-full bg-black/40 border border-white/10 rounded-xl py-2 pr-8 pl-3 text-[11px] font-bold text-white placeholder:text-white/30 outline-none focus:border-purple-400/50"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyFilled((v) => !v)}
              className={`px-3 py-2 rounded-xl text-[10px] font-black border whitespace-nowrap shrink-0 transition-all ${
                onlyFilled
                  ? 'bg-purple-600 text-white border-purple-400/50 shadow-lg'
                  : 'bg-white/5 text-white/60 border-white/10'
              }`}
            >
              {onlyFilled ? t('المعبأة فقط', 'Filled Only') : t('الكل (100)', 'All (100)')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className={`w-full py-3 rounded-xl font-black text-xs text-white bg-gradient-to-r ${saveBtnGradient} shadow-lg active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 border border-white/15`}
          >
            <i className={`fas ${isSaving ? 'fa-spinner fa-spin' : 'fa-save'} text-[11px]`}></i>
            {isSaving
              ? t('جاري الحفظ...', 'Saving...')
              : isWealth
                ? t('حفظ أيقونات الثروة والإعدادات', 'Save Wealth Icons & Settings')
                : t('حفظ أيقونات الجاذبية والإعدادات', 'Save Charisma Icons & Settings')}
            {hasUnsavedChanges && !isSaving && (
              <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
            )}
          </button>

          {saveMessage && (
            <div
              className={`px-3 py-2 rounded-xl text-[11px] font-black text-center border ${
                saveMessage.kind === 'success'
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                  : 'bg-red-500/15 border-red-400/30 text-red-200'
              }`}
            >
              <i className={`fas ${saveMessage.kind === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'} ml-1.5`}></i>
              {saveMessage.text}
            </div>
          )}
        </div>

        {/* 100 Level Slots */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-white/40">
            <i className="fas fa-spinner fa-spin text-xl"></i>
            <span className="text-[11px] font-bold">{t('جاري التحميل...', 'Loading...')}</span>
          </div>
        ) : visibleLevels.length === 0 ? (
          <div className="py-10 text-center text-[11px] font-bold text-white/40">
            {onlyFilled
              ? t('لا توجد أيقونات مضافة حالياً', 'No custom icons added yet')
              : t('لا يوجد مستوى مطابق للبحث', 'No matching level found')}
          </div>
        ) : (
          <div className="space-y-2">
            {visibleLevels.map((lvl) => {
              const key = String(lvl);
              const url = icons[key] || '';
              const trimmed = url.trim();
              const hasFailed = Boolean(trimmed) && failedPreviews[key] === trimmed;

              return (
                <div
                  key={lvl}
                  className={`flex items-center gap-2 p-2 rounded-2xl border transition-colors ${
                    trimmed
                      ? isWealth
                        ? 'bg-amber-500/[0.06] border-amber-400/20'
                        : 'bg-pink-500/[0.06] border-pink-400/20'
                      : 'bg-black/25 border-white/5'
                  }`}
                >
                  {/* Level Number */}
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center text-[11px] font-black shrink-0 ${
                      trimmed ? accentBg : 'bg-white/5 border-white/10 text-white/55'
                    }`}
                  >
                    {lvl}
                  </div>

                  {/* Preview */}
                  <div className="w-16 h-9 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden px-1">
                    {trimmed && !hasFailed ? (
                      <img
                        src={trimmed}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => setFailedPreviews((prev) => ({ ...prev, [key]: trimmed }))}
                        style={{ height: `${Math.min(30, iconStyle.mdHeight)}px` }}
                        className="w-auto max-w-full object-contain block"
                      />
                    ) : hasFailed ? (
                      <i className="fas fa-triangle-exclamation text-[11px] text-amber-400/80" title={t('الرابط غير صالح', 'Invalid image URL')}></i>
                    ) : (
                      <i className={`fas ${isWealth ? 'fa-crown' : 'fa-heart'} text-[11px] text-white/15`}></i>
                    )}
                  </div>

                  {/* URL Input */}
                  <input
                    type="text"
                    dir="ltr"
                    value={url}
                    onChange={(e) => handleChangeUrl(lvl, e.target.value)}
                    placeholder={`Level ${lvl} icon URL...`}
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-2.5 py-2 text-[10px] font-bold text-white placeholder:text-white/25 outline-none focus:border-purple-400/50"
                  />

                  {/* Clear Button */}
                  <button
                    type="button"
                    onClick={() => handleClearLevel(lvl)}
                    disabled={!url}
                    title={t('مسح', 'Clear')}
                    className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 text-white/40 hover:text-red-300 hover:border-red-400/30 disabled:opacity-25 flex items-center justify-center shrink-0 active:scale-90 transition-all"
                  >
                    <i className="fas fa-times text-[10px]"></i>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Save Button */}
        {visibleLevels.length > 8 && (
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isLoading}
            className={`w-full py-3.5 rounded-xl font-black text-xs text-white bg-gradient-to-r ${saveBtnGradient} shadow-lg active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 border border-white/15`}
          >
            <i className={`fas ${isSaving ? 'fa-spinner fa-spin' : 'fa-save'} text-[11px]`}></i>
            {isSaving
              ? t('جاري الحفظ...', 'Saving...')
              : isWealth
                ? t('حفظ أيقونات الثروة والإعدادات', 'Save Wealth Icons & Settings')
                : t('حفظ أيقونات الجاذبية والإعدادات', 'Save Charisma Icons & Settings')}
          </button>
        )}
      </div>
    </div>
  );
};

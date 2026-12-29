import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from '../firebase';
import { 
  doc, updateDoc, collection, query, limit, 
  onSnapshot, setDoc, where, writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { useLanguage } from '../LanguageContext';

interface GamesControlPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const parseArabicAndEnglishFloat = (str: string): number => {
  if (!str) return NaN;
  const arabicDigits = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
  const persianDigits = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
  let cleaned = String(str).trim();
  for (let i = 0; i < 10; i++) {
    cleaned = cleaned.replace(arabicDigits[i], String(i)).replace(persianDigits[i], String(i));
  }
  cleaned = cleaned.replace(/,/g, '.');
  return parseFloat(cleaned);
};

const toEnglishDigitsOnly = (str: string): string => {
  if (!str) return '';
  const arabicDigits = [/٠/g, /١/g, /٢/g, /٣/g, /٤/g, /٥/g, /٦/g, /٧/g, /٨/g, /٩/g];
  const persianDigits = [/۰/g, /۱/g, /۲/g, /۳/g, /۴/g, /۵/g, /۶/g, /۷/g, /۸/g, /۹/g];
  let out = String(str);
  for (let i = 0; i < 10; i++) {
    out = out.replace(arabicDigits[i], String(i)).replace(persianDigits[i], String(i));
  }
  return out.replace(/[^0-9]/g, '');
};

export const GamesControlPanel: React.FC<GamesControlPanelProps> = ({ isOpen, onClose }) => {
  const { language, t } = useLanguage();
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [fruitsGlobalSettings, setFruitsGlobalSettings] = useState<any>({
    lossThreshold: 10000000,
    globalDifficulty: 'balanced', // 'easy', 'balanced', 'hard'
    totalProfit24h: 0,
    totalRounds: 0
  });
  const [fruitsActiveBets, setFruitsActiveBets] = useState<any[]>([]);
  const [fruitsPlayers, setFruitsPlayers] = useState<any[]>([]);
  const [fruitsSearchQuery, setFruitsSearchQuery] = useState('');
  const [fruitsGameIcon, setFruitsGameIcon] = useState<string | null>(null);
  
  // Aviator States
  const [aviatorGlobalSettings, setAviatorGlobalSettings] = useState<any>({
    totalRounds: 0,
    totalProfit: 0,
    totalVolume: 0,
    gameIcon: null
  });
  const [aviatorGameIcon, setAviatorGameIcon] = useState<string | null>(null);
  const [aviatorPlayers, setAviatorPlayers] = useState<any[]>([]);
  const [aviatorSearchQuery, setAviatorSearchQuery] = useState('');
  const [customMultipliersInput, setCustomMultipliersInput] = useState<{[key: string]: string}>({});
  const [saveFeedback, setSaveFeedback] = useState<{[key: string]: boolean}>({});

  // Lucky77 States
  const [lucky77GlobalSettings, setLucky77GlobalSettings] = useState<any>({
    lossThreshold: 8000000,
    globalDifficulty: 'balanced',
    totalProfit24h: 0,
    totalRounds: 0,
    gameIcon: null
  });
  const [lucky77GameIcon, setLucky77GameIcon] = useState<string | null>(null);
  const [lucky77Players, setLucky77Players] = useState<any[]>([]);
  const [lucky77SearchQuery, setLucky77SearchQuery] = useState('');

  // Roulette States
  const [rouletteGlobalSettings, setRouletteGlobalSettings] = useState<any>({
    lossThreshold: 10000000,
    globalDifficulty: 'balanced',
    globalOutcomeMode: 'random',
    totalProfit24h: 0,
    totalRounds: 0,
    gameIcon: null
  });
  const [rouletteLossThresholdInput, setRouletteLossThresholdInput] = useState<string>('10000000');
  const [rouletteGameIcon, setRouletteGameIcon] = useState<string | null>(null);
  const [rouletteWheelImage, setRouletteWheelImage] = useState<string | null>(null);
  const [rouletteBallAngleOffset, setRouletteBallAngleOffset] = useState<number>(0);
  const [rouletteBallRadius, setRouletteBallRadius] = useState<number>(77.5);
  const [isDraggingBall, setIsDraggingBall] = useState(false);
  const calibrationPreviewRef = useRef<HTMLDivElement | null>(null);
  const [rouletteActiveBets, setRouletteActiveBets] = useState<any[]>([]);
  const [roulettePlayers, setRoulettePlayers] = useState<any[]>([]);
  const [rouletteSearchQuery, setRouletteSearchQuery] = useState('');
  const [isApplyingGlobalMode, setIsApplyingGlobalMode] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'fruits' | 'aviator' | 'lucky77' | 'roulette'>('fruits');

  const handleRefresh = () => {
    setIsRefreshing(true);
    setRefreshTrigger(prev => prev + 1);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 800);
  };

  useEffect(() => {
    if (!isOpen) return;

    // Listen to users for mapping custom IDs / display names
    const unsubUsers = onSnapshot(query(collection(db, "users"), limit(500)), (snap) => {
      setAllUsers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Users snapshot error:", err));

    // Listen to global fruits settings
    const unsubFruitsSettings = onSnapshot(doc(db, "settings", "fruitsGame"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setFruitsGlobalSettings(data);
        setFruitsGameIcon(data.gameIcon || null);
      }
    }, (err) => console.log("Fruits settings snapshot error:", err));

    // Listen to global aviator settings
    const unsubAviatorSettings = onSnapshot(doc(db, "settings", "aviatorGame"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setAviatorGlobalSettings(data);
        setAviatorGameIcon(data.gameIcon || null);
      }
    }, (err) => console.log("Aviator settings snapshot error:", err));

    // Listen to active bets
    const unsubFruitsActiveBets = onSnapshot(collection(db, "fruitsGameActiveBets"), (snap) => {
      setFruitsActiveBets(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Fruits active bets snapshot error:", err));

    // Listen to players with active history/total bets
    const unsubFruitsPlayers = onSnapshot(query(collection(db, "users"), where("fruitsTotalBet", ">", 0), limit(100)), (snap) => {
      setFruitsPlayers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Fruits players snapshot error:", err));

    // Listen to players with active history/total bets in Aviator
    const unsubAviatorPlayers = onSnapshot(query(collection(db, "users"), where("aviatorTotalBet", ">", 0), limit(100)), (snap) => {
      setAviatorPlayers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Aviator players snapshot error:", err));

    // Listen to global lucky77 settings
    const unsubLucky77Settings = onSnapshot(doc(db, "settings", "lucky77Game"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setLucky77GlobalSettings(data);
        setLucky77GameIcon(data.gameIcon || null);
      }
    }, (err) => console.log("Lucky77 settings snapshot error:", err));

    // Listen to players with active history/total bets in Lucky77
    const unsubLucky77Players = onSnapshot(query(collection(db, "users"), where("lucky77TotalBet", ">", 0), limit(100)), (snap) => {
      setLucky77Players(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Lucky77 players snapshot error:", err));

    // Listen to global roulette settings
    const unsubRouletteSettings = onSnapshot(doc(db, "settings", "rouletteGame"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setRouletteGlobalSettings(data);
        if (typeof data.lossThreshold === 'number' && Number.isFinite(data.lossThreshold)) {
          setRouletteLossThresholdInput(String(Math.max(0, Math.round(data.lossThreshold))));
        }
        setRouletteGameIcon(data.gameIcon || null);
        setRouletteWheelImage(data.wheelImage || null);
        setRouletteBallAngleOffset(
          typeof data.wheelAngleOffset === 'number' && Number.isFinite(data.wheelAngleOffset)
            ? data.wheelAngleOffset
            : 0
        );
        setRouletteBallRadius(
          typeof data.wheelBallRadius === 'number' && Number.isFinite(data.wheelBallRadius)
            ? data.wheelBallRadius
            : 77.5
        );
      }
    }, (err) => console.log("Roulette settings snapshot error:", err));

    // Listen to roulette active bets
    const unsubRouletteActiveBets = onSnapshot(collection(db, "rouletteActiveBets"), (snap) => {
      setRouletteActiveBets(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Roulette active bets snapshot error:", err));

    // Listen to roulette players
    const unsubRoulettePlayers = onSnapshot(query(collection(db, "users"), where("rouletteTotalBet", ">", 0), limit(100)), (snap) => {
      setRoulettePlayers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.log("Roulette players snapshot error:", err));

    return () => {
      unsubUsers();
      unsubFruitsSettings();
      unsubAviatorSettings();
      unsubFruitsActiveBets();
      unsubFruitsPlayers();
      unsubAviatorPlayers();
      unsubLucky77Settings();
      unsubLucky77Players();
      unsubRouletteSettings();
      unsubRouletteActiveBets();
      unsubRoulettePlayers();
    };
  }, [isOpen, refreshTrigger]);

  if (!isOpen) return null;

  const applyGlobalRouletteOutcome = async (mode: 'random' | 'forceWin' | 'forceLoss') => {
    if (isApplyingGlobalMode) return;
    setIsApplyingGlobalMode(true);
    try {
      const forcedWin = mode === 'forceWin';
      const forcedLoss = mode === 'forceLoss';

      // 1) Save global mode so any newly joining user also inherits it
      await setDoc(
        doc(db, "settings", "rouletteGame"),
        { globalOutcomeMode: mode },
        { merge: true }
      );

      // 2) Propagate directly to every user's individual forced win/loss flags
      const idSet = new Set<string>();
      allUsers.forEach((u) => u?.id && idSet.add(u.id));
      roulettePlayers.forEach((p) => p?.id && idSet.add(p.id));
      rouletteActiveBets.forEach((b) => b?.userId && idSet.add(b.userId));
      if (auth.currentUser?.uid) idSet.add(auth.currentUser.uid);

      const userIds = Array.from(idSet);
      const CHUNK_SIZE = 400;
      for (let i = 0; i < userIds.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        userIds.slice(i, i + CHUNK_SIZE).forEach((uid) => {
          batch.set(
            doc(db, "users", uid),
            {
              rouletteForcedWin: forcedWin,
              rouletteForcedLoss: forcedLoss,
            },
            { merge: true }
          );
        });
        await batch.commit();
      }
    } catch (err) {
      console.error("Failed to apply global roulette mode:", err);
    } finally {
      setIsApplyingGlobalMode(false);
    }
  };

  const isVideoUrl = (url: string | null) => {
    if (!url) return false;
    return url.match(/\.(mp4|webm|ogg|mov)$/) !== null || url.includes('video');
  };

  // Compile full user listing for user search and custom luck tuning
  const activeUserIdsFromBets = Array.from(new Set(fruitsActiveBets.map(bet => bet.userId).filter(Boolean)));
  const uniquePlayersMap = new Map<string, any>();
  
  // Always include the current user at the top of Fruits
  const currentUid = auth.currentUser?.uid;
  if (currentUid) {
    const adminUserDoc = allUsers.find(u => u.id === currentUid);
    if (adminUserDoc) {
      uniquePlayersMap.set(currentUid, adminUserDoc);
    }
  }

  fruitsPlayers.forEach(p => {
    if (p && p.id) {
      uniquePlayersMap.set(p.id, p);
    }
  });
  
  activeUserIdsFromBets.forEach(uid => {
    if (uid && !uniquePlayersMap.has(uid)) {
      const userDoc = allUsers.find(u => u.id === uid);
      if (userDoc) {
        uniquePlayersMap.set(uid, userDoc);
      } else {
        const betInfo = fruitsActiveBets.find(b => b.userId === uid);
        uniquePlayersMap.set(uid, {
          id: uid,
          displayName: betInfo?.userName || "لاعب نشط",
          photoURL: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a0b2e'/><circle cx='50' cy='35' r='20' fill='%23ffffff' fill-opacity='0.3'/><path d='M25 80c0-15 10-25 25-25s25 10 25 25' fill='%23ffffff' fill-opacity='0.3'/></svg>",
          fruitsTotalBet: betInfo?.amount || 0,
          fruitsTotalWin: 0,
          customId: uid ? uid.substring(0, 8) : ""
        });
      }
    }
  });

  // Always seed general users for fruits so the admin can always find them
  allUsers.slice(0, 50).forEach(u => {
    if (u && u.id && !uniquePlayersMap.has(u.id)) {
      uniquePlayersMap.set(u.id, u);
    }
  });

  if (fruitsSearchQuery.trim()) {
    const searchLower = fruitsSearchQuery.toLowerCase();
    allUsers.forEach(u => {
      const dispName = (u?.displayName || "").toLowerCase();
      const custId = (u?.customId || "").toString().toLowerCase();
      const matches = dispName.includes(searchLower) || custId.includes(searchLower);
      if (matches && u?.id && !uniquePlayersMap.has(u.id)) {
        uniquePlayersMap.set(u.id, u);
      }
    });
  }

  let unifiedFruitsPlayersList = Array.from(uniquePlayersMap.values());

  // Sort current logged-in user at the absolute top of the Fruits control panel
  if (currentUid) {
    unifiedFruitsPlayersList.sort((a, b) => {
      if (a.id === currentUid) return -1;
      if (b.id === currentUid) return 1;
      return 0;
    });
  }

  if (fruitsSearchQuery.trim()) {
    const searchLower = fruitsSearchQuery.toLowerCase();
    unifiedFruitsPlayersList = unifiedFruitsPlayersList.filter(p => {
      const dispName = (p?.displayName || "").toLowerCase();
      const custId = (p?.customId || "").toString().toLowerCase();
      const pId = (p?.id || "").toLowerCase();
      return dispName.includes(searchLower) || custId.includes(searchLower) || pId.includes(searchLower);
    });
  }

  // Compile full user listing for Aviator user search and custom strategy/luck tuning
  const uniqueAviatorPlayersMap = new Map<string, any>();
  
  // ALWAYS add the currently logged-in admin user to Aviator map
  if (currentUid) {
    const adminUserDoc = allUsers.find(u => u.id === currentUid);
    if (adminUserDoc) {
      uniqueAviatorPlayersMap.set(currentUid, adminUserDoc);
    }
  }

  // Seed with actual aviator players
  aviatorPlayers.forEach(p => {
    if (p && p.id) {
      uniqueAviatorPlayersMap.set(p.id, p);
    }
  });
  
  // Seed other general users by default so the listing is never empty
  allUsers.slice(0, 50).forEach(u => {
    if (u && u.id && !uniqueAviatorPlayersMap.has(u.id)) {
      uniqueAviatorPlayersMap.set(u.id, u);
    }
  });

  if (aviatorSearchQuery.trim()) {
    const searchLower = aviatorSearchQuery.toLowerCase();
    allUsers.forEach(u => {
      if (u && u.id) {
        const dispName = (u?.displayName || "").toLowerCase();
        const custId = (u?.customId || "").toString().toLowerCase();
        const matches = dispName.includes(searchLower) || custId.includes(searchLower);
        if (matches && !uniqueAviatorPlayersMap.has(u.id)) {
          uniqueAviatorPlayersMap.set(u.id, u);
        }
      }
    });
  }

  let unifiedAviatorPlayersList = Array.from(uniqueAviatorPlayersMap.values());

  // Sort current logged-in user at the absolute top of the Aviator control panel
  if (currentUid) {
    unifiedAviatorPlayersList.sort((a, b) => {
      if (a.id === currentUid) return -1;
      if (b.id === currentUid) return 1;
      return 0;
    });
  }

  if (aviatorSearchQuery.trim()) {
    const searchLower = aviatorSearchQuery.toLowerCase();
    unifiedAviatorPlayersList = unifiedAviatorPlayersList.filter(p => {
      const dispName = (p?.displayName || "").toLowerCase();
      const custId = (p?.customId || "").toString().toLowerCase();
      const pId = (p?.id || "").toLowerCase();
      return dispName.includes(searchLower) || custId.includes(searchLower) || pId.includes(searchLower);
    });
  }

  // Compile full user listing for Lucky77 user search and custom luck tuning
  const uniqueLucky77PlayersMap = new Map<string, any>();
  
  if (currentUid) {
    const adminUserDoc = allUsers.find(u => u.id === currentUid);
    if (adminUserDoc) {
      uniqueLucky77PlayersMap.set(currentUid, adminUserDoc);
    }
  }

  // Seed with actual lucky77 players
  lucky77Players.forEach(p => {
    if (p && p.id) {
      uniqueLucky77PlayersMap.set(p.id, p);
    }
  });
  
  // Seed other general users by default so the listing is never empty
  allUsers.slice(0, 50).forEach(u => {
    if (u && u.id && !uniqueLucky77PlayersMap.has(u.id)) {
      uniqueLucky77PlayersMap.set(u.id, u);
    }
  });

  if (lucky77SearchQuery.trim()) {
    const searchLower = lucky77SearchQuery.toLowerCase();
    allUsers.forEach(u => {
      if (u && u.id) {
        const dispName = (u?.displayName || "").toLowerCase();
        const custId = (u?.customId || "").toString().toLowerCase();
        const matches = dispName.includes(searchLower) || custId.includes(searchLower);
        if (matches && !uniqueLucky77PlayersMap.has(u.id)) {
          uniqueLucky77PlayersMap.set(u.id, u);
        }
      }
    });
  }

  let unifiedLucky77PlayersList = Array.from(uniqueLucky77PlayersMap.values());

  // Sort current logged-in user at the absolute top of the Lucky77 control panel
  if (currentUid) {
    unifiedLucky77PlayersList.sort((a, b) => {
      if (a.id === currentUid) return -1;
      if (b.id === currentUid) return 1;
      return 0;
    });
  }

  if (lucky77SearchQuery.trim()) {
    const searchLower = lucky77SearchQuery.toLowerCase();
    unifiedLucky77PlayersList = unifiedLucky77PlayersList.filter(p => {
      const dispName = (p?.displayName || "").toLowerCase();
      const custId = (p?.customId || "").toString().toLowerCase();
      const pId = (p?.id || "").toLowerCase();
      return dispName.includes(searchLower) || custId.includes(searchLower) || pId.includes(searchLower);
    });
  }

  // Compile full user listing for Roulette user search and custom luck tuning
  const uniqueRoulettePlayersMap = new Map<string, any>();
  if (currentUid) {
    const adminUserDoc = allUsers.find(u => u.id === currentUid);
    if (adminUserDoc) uniqueRoulettePlayersMap.set(currentUid, adminUserDoc);
  }
  roulettePlayers.forEach(p => {
    if (p && p.id) uniqueRoulettePlayersMap.set(p.id, p);
  });
  allUsers.slice(0, 50).forEach(u => {
    if (u && u.id && !uniqueRoulettePlayersMap.has(u.id)) uniqueRoulettePlayersMap.set(u.id, u);
  });
  if (rouletteSearchQuery.trim()) {
    const searchLower = rouletteSearchQuery.toLowerCase();
    allUsers.forEach(u => {
      if (u && u.id) {
        const dispName = (u?.displayName || "").toLowerCase();
        const custId = (u?.customId || "").toString().toLowerCase();
        if ((dispName.includes(searchLower) || custId.includes(searchLower)) && !uniqueRoulettePlayersMap.has(u.id)) {
          uniqueRoulettePlayersMap.set(u.id, u);
        }
      }
    });
  }
  let unifiedRoulettePlayersList = Array.from(uniqueRoulettePlayersMap.values());
  if (currentUid) {
    unifiedRoulettePlayersList.sort((a, b) => (a.id === currentUid ? -1 : b.id === currentUid ? 1 : 0));
  }
  if (rouletteSearchQuery.trim()) {
    const searchLower = rouletteSearchQuery.toLowerCase();
    unifiedRoulettePlayersList = unifiedRoulettePlayersList.filter(p => {
      const dispName = (p?.displayName || "").toLowerCase();
      const custId = (p?.customId || "").toString().toLowerCase();
      const pId = (p?.id || "").toLowerCase();
      return dispName.includes(searchLower) || custId.includes(searchLower) || pId.includes(searchLower);
    });
  }

  const saveGameIcon = async (docId: string, iconUrl: string | null, feedbackKey: string) => {
    try {
      await setDoc(doc(db, "settings", docId), { gameIcon: iconUrl || null }, { merge: true });
      setSaveFeedback(prev => ({ ...prev, [feedbackKey]: true }));
      setTimeout(() => {
        setSaveFeedback(prev => ({ ...prev, [feedbackKey]: false }));
      }, 2500);
    } catch (err) {
      console.log("Icon save error:", err);
    }
  };

  const saveRouletteWheelImage = async (wheelUrl: string | null) => {
    const cleaned = wheelUrl && wheelUrl.trim() ? wheelUrl.trim() : null;
    try {
      await setDoc(doc(db, "settings", "rouletteGame"), { wheelImage: cleaned }, { merge: true });
      setRouletteWheelImage(cleaned);
      setSaveFeedback(prev => ({ ...prev, wheel_rouletteGame: true }));
      setTimeout(() => {
        setSaveFeedback(prev => ({ ...prev, wheel_rouletteGame: false }));
      }, 2500);
    } catch (err) {
      console.log("Wheel image save error:", err);
    }
  };

  const saveRouletteBallCalibration = async (angleOffset: number, radius: number) => {
    const cleanAngle = Math.round(Math.max(-180, Math.min(180, angleOffset)) * 10) / 10;
    const cleanRadius = Math.round(Math.max(35, Math.min(138, radius)) * 2) / 2;
    try {
      await setDoc(
        doc(db, "settings", "rouletteGame"),
        { wheelAngleOffset: cleanAngle, wheelBallRadius: cleanRadius },
        { merge: true }
      );
      setRouletteBallAngleOffset(cleanAngle);
      setRouletteBallRadius(cleanRadius);
      setSaveFeedback(prev => ({ ...prev, ball_rouletteGame: true }));
      setTimeout(() => {
        setSaveFeedback(prev => ({ ...prev, ball_rouletteGame: false }));
      }, 2500);
    } catch (err) {
      console.log("Ball calibration save error:", err);
    }
  };

  const updateBallFromPointer = (clientX: number, clientY: number) => {
    const el = calibrationPreviewRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // Angle in degrees clockwise from 12 o'clock (-180..+180)
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    // Convert pixel radius to 300x300 SVG viewBox units
    const pxRadius = Math.sqrt(dx * dx + dy * dy);
    const svgRadius = (pxRadius / (rect.width / 2)) * 150;
    setRouletteBallAngleOffset(Math.round(deg * 10) / 10);
    setRouletteBallRadius(Math.round(Math.max(35, Math.min(138, svgRadius)) * 2) / 2);
  };

  const renderSingleGameIconCard = (
    docId: string,
    label: string,
    iconUrl: string | null,
    setIconUrl: (val: string) => void,
    accentClass: string,
    btnClass: string
  ) => {
    const feedbackKey = `icon_${docId}`;
    const isSaved = Boolean(saveFeedback[feedbackKey]);
    return (
      <div className={`bg-white/[0.04] p-2.5 rounded-2xl border ${accentClass} flex items-center gap-2.5`}>
        <div className="w-14 h-14 rounded-xl bg-black/40 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
          {iconUrl ? (
            <img
              src={iconUrl}
              alt={label}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="100%" height="100%" fill="%231a0b36"/><text x="50%" y="52%" font-size="11" dominant-baseline="middle" text-anchor="middle" fill="%23ffffff88">No Img</text></svg>';
              }}
            />
          ) : (
            <i className="fas fa-image text-white/25 text-lg"></i>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[10px] font-black text-white/80 whitespace-nowrap">{label}</label>
            {isSaved && (
              <span className="text-[9px] font-black text-emerald-400 whitespace-nowrap">{t("تم الحفظ", "Saved")}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={iconUrl || ''}
              onChange={(e) => setIconUrl(e.target.value)}
              placeholder={t("رابط صورة اللعبة...", "Game image URL...")}
              dir="ltr"
              className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg py-1.5 px-2 text-[10px] font-bold text-white focus:outline-none focus:border-white/30 text-left"
            />
            <button
              onClick={() => saveGameIcon(docId, iconUrl, feedbackKey)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black text-white whitespace-nowrap shrink-0 active:scale-95 transition-all ${isSaved ? 'bg-emerald-600' : btnClass}`}
            >
              {isSaved ? t("محفوظ", "Saved") : t("حفظ", "Save")}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[600] bg-[#0d051a]/98 backdrop-blur-2xl flex flex-col h-full overflow-hidden text-right" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <header className="px-3.5 py-2.5 border-b border-white/10 flex justify-between items-center bg-[#0d051a] shrink-0">
        <h2 className="text-white font-black text-sm flex items-center gap-2 whitespace-nowrap">
          <i className="fas fa-gamepad text-purple-400 text-xs"></i>
          {t("لوحة تحكم الألعاب", "Games Control Panel")}
        </h2>
        <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/80 hover:bg-white/10 transition-all active:scale-95 shrink-0">
          <i className="fas fa-times text-xs"></i>
        </button>
      </header>

      {/* Tabs Navigation Bar — horizontal text only, no icons */}
      <div className="flex bg-black/40 border-b border-white/5 p-1 gap-1 overflow-x-auto shrink-0">
        <button
          onClick={() => setActiveTab('fruits')}
          className={`flex-1 min-w-fit py-2 px-2.5 text-[11px] font-black rounded-lg transition-all whitespace-nowrap flex items-center justify-center ${
            activeTab === 'fruits'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-500/15'
              : 'text-white/50 hover:text-white/80 hover:bg-white/5'
          }`}
        >
          {t("الفواكه", "Fruits")}
        </button>
        <button
          onClick={() => setActiveTab('aviator')}
          className={`flex-1 min-w-fit py-2 px-2.5 text-[11px] font-black rounded-lg transition-all whitespace-nowrap flex items-center justify-center ${
            activeTab === 'aviator'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/15'
              : 'text-white/50 hover:text-white/80 hover:bg-white/5'
          }`}
        >
          {t("الطائرة", "Aviator")}
        </button>
        <button
          onClick={() => setActiveTab('lucky77')}
          className={`flex-1 min-w-fit py-2 px-2.5 text-[11px] font-black rounded-lg transition-all whitespace-nowrap flex items-center justify-center ${
            activeTab === 'lucky77'
              ? 'bg-amber-600 text-white shadow-md shadow-amber-500/15'
              : 'text-white/50 hover:text-white/80 hover:bg-white/5'
          }`}
        >
          {t("Lucky 77", "Lucky 77")}
        </button>
        <button
          onClick={() => setActiveTab('roulette')}
          className={`flex-1 min-w-fit py-2 px-2.5 text-[11px] font-black rounded-lg transition-all whitespace-nowrap flex items-center justify-center ${
            activeTab === 'roulette'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/15'
              : 'text-white/50 hover:text-white/80 hover:bg-white/5'
          }`}
        >
          {t("الروليت", "Roulette")}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 pb-16">
        {activeTab === 'fruits' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
              <h3 className="text-xs font-black text-purple-200 whitespace-nowrap">{t("لعبة الفواكه", "Fruits Game")}</h3>
              <span className="text-[10px] font-bold text-white/40 whitespace-nowrap">{`${unifiedFruitsPlayersList.length} ${t("لاعب", "Players")}`}</span>
            </div>

            {renderSingleGameIconCard(
              'fruitsGame',
              t("رابط صورة الفواكه", "Fruits Image URL"),
              fruitsGameIcon,
              setFruitsGameIcon,
              'border-purple-500/20',
              'bg-purple-600 hover:bg-purple-500'
            )}

            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-purple-300 whitespace-nowrap">{t("إجمالي الجولات", "Total Rounds")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(fruitsGlobalSettings.totalRounds || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">{t("أرباح 24 ساعة", "24h Profits")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">
                  {Number(fruitsGlobalSettings.totalProfit24h || 0).toLocaleString('en-US')}
                </p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-orange-300 whitespace-nowrap">{t("الرهانات النشطة", "Active Bets")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{fruitsActiveBets.reduce((acc, curr) => acc + (curr.amount || 0), 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-pink-300 whitespace-nowrap">{t("اللاعبين النشطين", "Active Players")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{new Set(fruitsActiveBets.map(b => b.userId)).size}</p>
              </div>
            </div>

            {/* Global Algorithm Settings */}
            <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-2.5">
              <h4 className="text-[11px] font-black text-white whitespace-nowrap">
                {t("الإعدادات العامة للعبة", "Global Game Settings")}
              </h4>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-white/60 block whitespace-nowrap">{t("صعوبة اللعبة", "Game Difficulty")}</label>
                <div className="grid grid-cols-3 gap-1.5 bg-black/30 p-1 rounded-xl border border-white/5">
                  {(['easy', 'balanced', 'hard'] as const).map(mode => (
                    <button
                      key={mode}
                      onClick={() => setDoc(doc(db, "settings", "fruitsGame"), { globalDifficulty: mode }, { merge: true })}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-black transition-all whitespace-nowrap border ${
                        fruitsGlobalSettings.globalDifficulty === mode
                          ? 'bg-purple-600 border-purple-400/50 text-white'
                          : 'bg-transparent border-transparent text-white/50 hover:text-white/80'
                      }`}
                    >
                      {mode === 'easy' ? t('سهل', 'Easy') : mode === 'balanced' ? t('متوازن', 'Balanced') : t('صعب', 'Hard')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-white/60 block">{t("حد تفعيل الخسارة التلقائية", "Loss Threshold")}</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={fruitsGlobalSettings.lossThreshold ?? 0}
                    onChange={e => {
                      let rawVal = e.target.value;
                      const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
                      const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
                      for (let i = 0; i < 10; i++) {
                        rawVal = rawVal.replace(new RegExp(arabicDigits[i], 'g'), String(i))
                                       .replace(new RegExp(persianDigits[i], 'g'), String(i));
                      }
                      const cleaned = rawVal.replace(/[^0-9]/g, '');
                      const val = parseInt(cleaned) || 0;
                      setDoc(doc(db, "settings", "fruitsGame"), { lossThreshold: val }, { merge: true });
                    }}
                    placeholder="10000000"
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg py-1.5 px-2.5 text-xs font-bold text-white tabular-nums outline-none focus:border-purple-500 text-left"
                    dir="ltr"
                    lang="en"
                  />
                  <div className="bg-purple-600/25 px-2.5 flex items-center rounded-lg text-purple-200 text-[10px] font-black border border-purple-500/20 whitespace-nowrap shrink-0">{t("كوينز", "Coins")}</div>
                </div>
              </div>
            </div>

            {/* Players List with Individual Management */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-[11px] font-black text-purple-300 whitespace-nowrap">
                  {t("إدارة اللاعبين", "Players Management")}
                </h4>
                <button
                  onClick={handleRefresh}
                  className="px-2.5 py-1 rounded-lg border border-purple-500/25 bg-purple-500/10 hover:bg-purple-500/20 active:scale-95 text-[10px] text-purple-200 font-black transition-all flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <i className={`fas fa-sync-alt ${isRefreshing ? 'animate-spin' : ''} text-[9px]`}></i>
                  <span>{t("تحديث", "Refresh")}</span>
                </button>
              </div>

              <div className="relative">
                <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-white/30 text-[10px]"></i>
                <input
                  type="text"
                  value={fruitsSearchQuery}
                  onChange={(e) => setFruitsSearchQuery(e.target.value)}
                  placeholder={t("ابحث بالاسم أو ID...", "Search by name or ID...")}
                  className="w-full bg-black/40 border border-white/10 rounded-xl py-2 pr-8 pl-3 text-[11px] font-bold text-white outline-none focus:border-purple-500/50"
                />
              </div>

              {unifiedFruitsPlayersList.length === 0 ? (
                <div className="text-center py-8 bg-white/[0.03] rounded-2xl border border-white/5 text-[11px] font-bold text-white/40">
                  {t("لا يوجد لاعبين مطابقين للبحث", "No matching players found")}
                </div>
              ) : (
                <div className="space-y-2">
                  {unifiedFruitsPlayersList.map(player => {
                    const totalBetAmt = Number(player.fruitsTotalBet || 0);
                    const totalWinAmt = Number(player.fruitsTotalWin || 0);
                    const netProfit = totalWinAmt - totalBetAmt;
                    return (
                      <div key={player.id} className="bg-white/[0.04] p-2.5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-white/10 shrink-0">
                            {player.animatedAvatar ? (
                              isVideoUrl(player.animatedAvatar) ? (
                                <video src={player.animatedAvatar} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                              ) : (
                                <img src={player.animatedAvatar} className="w-full h-full object-cover" />
                              )
                            ) : (
                              <img src={player.photoURL || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a0b2e'/><circle cx='50' cy='35' r='20' fill='%23ffffff' fill-opacity='0.3'/><path d='M25 80c0-15 10-25 25-25s25 10 25 25' fill='%23ffffff' fill-opacity='0.3'/></svg>"} className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-white break-words">{player.displayName || t("لاعب", "Player")}</span>
                              {player.id === currentUid && (
                                <span className="text-[9px] text-purple-200 bg-purple-500/25 px-1.5 py-0.5 rounded font-black whitespace-nowrap">{t("أنت", "You")}</span>
                              )}
                            </div>
                            <p className="text-[9px] text-purple-300/70 font-mono tabular-nums">ID: {player.customId || (player.id || '').substring(0, 8)}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 bg-black/25 rounded-lg p-2 border border-white/5">
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("إجمالي المراهنة", "Total Bet")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums break-all">{totalBetAmt.toLocaleString('en-US')}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("صافي الربح", "Net Profit")}</span>
                            <span className={`text-[11px] font-black tabular-nums break-all ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {netProfit >= 0 ? '+' : ''}{netProfit.toLocaleString('en-US')}
                            </span>
                          </div>
                        </div>

                        <div className="bg-black/20 p-2 rounded-xl border border-white/5 space-y-1.5">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-[10px] font-bold text-white/60 whitespace-nowrap">{t("نسبة الحظ", "Luck Percent")}</span>
                            <span className="text-[11px] font-black text-purple-300 tabular-nums whitespace-nowrap">{player.fruitsLuckPercent ?? 100}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={player.fruitsLuckPercent ?? 100}
                            onChange={e => updateDoc(doc(db, "users", player.id), { fruitsLuckPercent: parseInt(e.target.value) })}
                            className="w-full accent-purple-500 h-1.5 bg-white/10 rounded-full appearance-none outline-none cursor-pointer"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { fruitsForcedWin: !player.fruitsForcedWin, fruitsForcedLoss: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.fruitsForcedWin
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.fruitsForcedWin ? 'fa-toggle-on text-emerald-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.fruitsForcedWin ? t('فوز نشط', 'Win Active') : t('إجبار فوز', 'Force Win')}</span>
                          </button>
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { fruitsForcedLoss: !player.fruitsForcedLoss, fruitsForcedWin: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.fruitsForcedLoss
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.fruitsForcedLoss ? 'fa-toggle-on text-rose-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.fruitsForcedLoss ? t('خسارة نشطة', 'Loss Active') : t('إجبار خسارة', 'Force Loss')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'aviator' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
              <h3 className="text-xs font-black text-indigo-200 whitespace-nowrap">{t("لعبة الطائرة", "Aviator Game")}</h3>
              <span className="text-[10px] font-bold text-white/40 whitespace-nowrap">{`${unifiedAviatorPlayersList.length} ${t("لاعب", "Players")}`}</span>
            </div>

            {renderSingleGameIconCard(
              'aviatorGame',
              t("رابط صورة الطائرة", "Aviator Image URL"),
              aviatorGameIcon,
              setAviatorGameIcon,
              'border-indigo-500/20',
              'bg-indigo-600 hover:bg-indigo-500'
            )}

            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-indigo-300 whitespace-nowrap">{t("إجمالي الجولات", "Total Rounds")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(aviatorGlobalSettings.totalRounds || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">{t("أرباح المنصة", "Platform Profits")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(aviatorGlobalSettings.totalProfit || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-orange-300 whitespace-nowrap">{t("حجم التداول", "Total Volume")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(aviatorGlobalSettings.totalVolume || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-pink-300 whitespace-nowrap">{t("اللاعبين المسجلين", "Registered Players")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{aviatorPlayers.length}</p>
              </div>
            </div>

            {/* Players List with Individual Management */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center gap-2">
                <h4 className="text-[11px] font-black text-indigo-300 whitespace-nowrap">
                  {t("إدارة اللاعبين والمضاعف", "Players & Multiplier")}
                </h4>
                <button
                  onClick={handleRefresh}
                  className="px-2.5 py-1 rounded-lg border border-indigo-500/25 bg-indigo-500/10 hover:bg-indigo-500/20 active:scale-95 text-[10px] text-indigo-200 font-black transition-all flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <i className={`fas fa-sync-alt ${isRefreshing ? 'animate-spin' : ''} text-[9px]`}></i>
                  <span>{t("تحديث", "Refresh")}</span>
                </button>
              </div>

              <div className="relative">
                <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-white/30 text-[10px]"></i>
                <input
                  type="text"
                  value={aviatorSearchQuery}
                  onChange={(e) => setAviatorSearchQuery(e.target.value)}
                  placeholder={t("ابحث بالاسم أو ID...", "Search by name or ID...")}
                  className="w-full bg-black/40 border border-white/10 rounded-xl py-2 pr-8 pl-3 text-[11px] font-bold text-white outline-none focus:border-indigo-500/50"
                />
              </div>

              {unifiedAviatorPlayersList.length === 0 ? (
                <div className="text-center py-8 bg-white/[0.03] rounded-2xl border border-white/5 text-[11px] font-bold text-white/40">
                  {t("لا يوجد لاعبين مطابقين للبحث", "No matching players found")}
                </div>
              ) : (
                <div className="space-y-2">
                  {unifiedAviatorPlayersList.map(player => {
                    const aviTotalBet = Number(player.aviatorTotalBet || 0);
                    const aviTotalWin = Number(player.aviatorTotalWin || 0);
                    const netProfit = aviTotalWin - aviTotalBet;
                    const currentMaxMultiplier = player.aviatorMaxMultiplier;

                    const valStr = customMultipliersInput[player.id] !== undefined
                      ? customMultipliersInput[player.id]
                      : (currentMaxMultiplier !== undefined && currentMaxMultiplier !== null ? String(currentMaxMultiplier) : '');
                    const dbValStr = currentMaxMultiplier !== undefined && currentMaxMultiplier !== null ? String(currentMaxMultiplier) : '';
                    const isChanged = customMultipliersInput[player.id] !== undefined && valStr.trim() !== dbValStr.trim();

                    return (
                      <div key={player.id} className="bg-white/[0.04] p-2.5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-white/10 shrink-0">
                            {player.animatedAvatar ? (
                              isVideoUrl(player.animatedAvatar) ? (
                                <video src={player.animatedAvatar} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                              ) : (
                                <img src={player.animatedAvatar} className="w-full h-full object-cover" />
                              )
                            ) : (
                              <img src={player.photoURL || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a0b2e'/><circle cx='50' cy='35' r='20' fill='%23ffffff' fill-opacity='0.3'/><path d='M25 80c0-15 10-25 25-25s25 10 25 25' fill='%23ffffff' fill-opacity='0.3'/></svg>"} className="w-full h-full object-cover" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-white break-words">{player.displayName || t("لاعب", "Player")}</span>
                              {player.id === auth.currentUser?.uid && (
                                <span className="text-[9px] text-indigo-200 bg-indigo-500/25 px-1.5 py-0.5 rounded font-black whitespace-nowrap">{t("أنت", "You")}</span>
                              )}
                            </div>
                            <p className="text-[9px] text-indigo-300/70 font-mono tabular-nums">ID: {player.customId || (player.id || '').substring(0, 8)}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 bg-black/25 rounded-lg p-2 border border-white/5">
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("مراهنات الطائرة", "Aviator Bets")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums break-all">{aviTotalBet.toLocaleString('en-US')}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("صافي الربح", "Net Profit")}</span>
                            <span className={`text-[11px] font-black tabular-nums break-all ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {netProfit >= 0 ? '+' : ''}{netProfit.toLocaleString('en-US')}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-indigo-200 block">{t("أقصى مضاعف للطائرة", "Max Multiplier Cap")}</label>
                          <div className="grid grid-cols-5 gap-1 p-1 bg-black/30 rounded-xl border border-white/5">
                            {[
                              { label: t('عادي', 'Normal'), value: null },
                              { label: '1.15x', value: 1.15 },
                              { label: '1.5x', value: 1.5 },
                              { label: '2.0x', value: 2.0 },
                              { label: '3.0x', value: 3.0 },
                              { label: '5.0x', value: 5.0 },
                              { label: '10x', value: 10.0 },
                              { label: '30x', value: 30.0 },
                              { label: '50x', value: 50.0 },
                              { label: '100x', value: 100.0 }
                            ].map((opt, i) => {
                              const isActive = opt.value === null
                                ? (currentMaxMultiplier === undefined || currentMaxMultiplier === null || currentMaxMultiplier === 0)
                                : (currentMaxMultiplier === opt.value);
                              return (
                                <button
                                  key={i}
                                  onClick={async () => {
                                    await updateDoc(doc(db, "users", player.id), { aviatorMaxMultiplier: opt.value });
                                    setCustomMultipliersInput(prev => {
                                      const next = { ...prev };
                                      delete next[player.id];
                                      return next;
                                    });
                                  }}
                                  className={`py-1.5 px-1 rounded-lg text-[10px] font-black tabular-nums whitespace-nowrap border transition-all ${
                                    isActive
                                      ? 'bg-indigo-600 border-indigo-400/60 text-white'
                                      : 'bg-transparent border-transparent text-white/55 hover:text-white hover:bg-white/5'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 bg-black/20 p-2 rounded-xl border border-white/5">
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder={t("مضاعف مخصص (مثال 1.76)", "Custom cap (e.g. 1.76)")}
                            value={customMultipliersInput[player.id] !== undefined ? customMultipliersInput[player.id] : (currentMaxMultiplier || '')}
                            onChange={(e) => {
                              let rawVal = e.target.value;
                              const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
                              const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
                              for (let i = 0; i < 10; i++) {
                                rawVal = rawVal.replace(new RegExp(arabicDigits[i], 'g'), String(i))
                                               .replace(new RegExp(persianDigits[i], 'g'), String(i));
                              }
                              const val = rawVal.replace(/[^0-9.]/g, '');
                              const parts = val.split('.');
                              const cleaned = parts[0] + (parts.length > 1 ? '.' + parts.slice(1).join('') : '');
                              setCustomMultipliersInput(prev => ({ ...prev, [player.id]: cleaned }));
                            }}
                            className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg py-1.5 px-2.5 text-[11px] font-bold text-white tabular-nums focus:outline-none focus:border-indigo-500 text-left"
                            dir="ltr"
                            lang="en"
                          />
                          <button
                            onClick={async () => {
                              const valNum = parseArabicAndEnglishFloat(valStr);
                              await updateDoc(doc(db, "users", player.id), {
                                aviatorMaxMultiplier: isNaN(valNum) || valNum <= 1.0 ? null : valNum
                              });
                              setCustomMultipliersInput(prev => {
                                const next = { ...prev };
                                delete next[player.id];
                                return next;
                              });
                              setSaveFeedback(prev => ({ ...prev, [player.id]: true }));
                              setTimeout(() => {
                                setSaveFeedback(prev => ({ ...prev, [player.id]: false }));
                              }, 2500);
                            }}
                            className={`px-3 py-1.5 transition-all active:scale-95 text-[10px] font-black rounded-lg border whitespace-nowrap shrink-0 ${
                              saveFeedback[player.id]
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : isChanged
                                  ? 'bg-indigo-600 border-indigo-400 text-white hover:bg-indigo-500'
                                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            }`}
                            disabled={!isChanged && !saveFeedback[player.id]}
                          >
                            {saveFeedback[player.id] ? t("تم الحفظ", "Saved") : isChanged ? t("حفظ", "Save") : t("محفوظ", "Saved")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'lucky77' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
              <h3 className="text-xs font-black text-amber-200 whitespace-nowrap">{t("Lucky 77", "Lucky 77")}</h3>
              <span className="text-[10px] font-bold text-white/40 whitespace-nowrap">{`${unifiedLucky77PlayersList.length} ${t("لاعب", "Players")}`}</span>
            </div>

            {renderSingleGameIconCard(
              'lucky77Game',
              t("رابط صورة Lucky 77", "Lucky 77 Image URL"),
              lucky77GameIcon,
              setLucky77GameIcon,
              'border-amber-500/20',
              'bg-amber-600 hover:bg-amber-500'
            )}

            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-amber-300 whitespace-nowrap">{t("إجمالي الجولات", "Total Rounds")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(lucky77GlobalSettings?.totalRounds || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">{t("أرباح المنصة", "Platform Profits")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(lucky77GlobalSettings?.totalProfit24h || 0).toLocaleString('en-US')}</p>
              </div>
            </div>

            {/* Global Rules Tuning */}
            <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-2">
              <h4 className="text-[11px] font-black text-white whitespace-nowrap">
                {t("الإعدادات العامة للعبة", "Global Settings")}
              </h4>
              <div className="space-y-1">
                <label className="text-[10px] text-white/60 block font-bold">{t("حد تفعيل الخسارة التلقائية", "Loss Threshold (Coins)")}</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-amber-500 text-left"
                    dir="ltr"
                    placeholder="8000000"
                    defaultValue={lucky77GlobalSettings?.lossThreshold || 8000000}
                    id="lucky77-loss-threshold"
                  />
                  <button
                    onClick={() => {
                      const val = (document.getElementById('lucky77-loss-threshold') as HTMLInputElement)?.value;
                      const parsed = parseInt(val) || 8000000;
                      updateDoc(doc(db, "settings", "lucky77Game"), { lossThreshold: parsed }, { merge: true });
                    }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[10px] font-black whitespace-nowrap shrink-0"
                  >
                    {t("تحديث", "Update")}
                  </button>
                </div>
              </div>
            </div>

            {/* User Tweak List for Lucky77 */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-black text-amber-300 whitespace-nowrap">
                {t("إدارة اللاعبين", "Players Management")}
              </h4>

              <div className="relative">
                <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-white/30 text-[10px]"></i>
                <input
                  type="text"
                  value={lucky77SearchQuery}
                  onChange={(e) => setLucky77SearchQuery(e.target.value)}
                  placeholder={t("ابحث بالاسم أو ID...", "Search by name or ID...")}
                  className="w-full bg-black/40 border border-white/10 rounded-xl py-2 pr-8 pl-3 text-[11px] font-bold text-white focus:outline-none focus:border-amber-500/50"
                />
              </div>

              {unifiedLucky77PlayersList.length === 0 ? (
                <div className="text-center py-8 bg-white/[0.03] rounded-2xl border border-white/5 text-[11px] font-bold text-white/40">
                  {t("لا يوجد لاعبين مطابقين للبحث", "No matching players found")}
                </div>
              ) : (
                <div className="space-y-2">
                  {unifiedLucky77PlayersList.map((player) => {
                    const totalBetAmt = Number(player.lucky77TotalBet || 0);
                    const totalWinAmt = Number(player.lucky77TotalWin || 0);
                    const luckRate = player.lucky77LuckPercent ?? 100;

                    return (
                      <div key={player.id} className="bg-white/[0.04] p-2.5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <img src={player.photoURL || 'https://via.placeholder.com/150'} className="w-9 h-9 rounded-full border border-white/10 object-cover shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-white break-words">{player.displayName || t("لاعب", "Player")}</span>
                              {player.id === currentUid && (
                                <span className="text-[9px] text-[#0d051a] bg-amber-400 px-1.5 py-0.5 rounded font-black whitespace-nowrap">{t("أنت", "You")}</span>
                              )}
                            </div>
                            <p className="text-[9px] text-white/40 font-mono tabular-nums">ID: {player.customId || player.id?.substring(0, 8)}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 bg-black/25 rounded-lg p-2 border border-white/5">
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("إجمالي المراهنات", "Total Bet")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums break-all">{totalBetAmt.toLocaleString('en-US')}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("إجمالي الأرباح", "Total Win")}</span>
                            <span className="text-[11px] font-black text-emerald-400 tabular-nums break-all">{totalWinAmt.toLocaleString('en-US')}</span>
                          </div>
                        </div>

                        <div className="bg-black/20 p-2 rounded-xl border border-white/5 space-y-1.5">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">{t("نسبة الحظ", "Luck Percent")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums whitespace-nowrap">{luckRate}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="300"
                            step="5"
                            value={luckRate}
                            onChange={(e) => updateDoc(doc(db, "users", player.id), { lucky77LuckPercent: parseInt(e.target.value) })}
                            className="w-full accent-amber-500 h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { lucky77ForcedWin: !player.lucky77ForcedWin, lucky77ForcedLoss: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.lucky77ForcedWin
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.lucky77ForcedWin ? 'fa-toggle-on text-emerald-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.lucky77ForcedWin ? t('فوز نشط', 'Win Active') : t('إجبار فوز', 'Force Win')}</span>
                          </button>
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { lucky77ForcedLoss: !player.lucky77ForcedLoss, lucky77ForcedWin: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.lucky77ForcedLoss
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.lucky77ForcedLoss ? 'fa-toggle-on text-rose-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.lucky77ForcedLoss ? t('خسارة نشطة', 'Loss Active') : t('إجبار خسارة', 'Force Loss')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'roulette' && (
          <div className="space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
              <h3 className="text-xs font-black text-emerald-200 whitespace-nowrap">{t("الروليت", "Roulette")}</h3>
              <span className="text-[10px] font-bold text-white/40 whitespace-nowrap">{`${unifiedRoulettePlayersList.length} ${t("لاعب", "Players")}`}</span>
            </div>

            {renderSingleGameIconCard(
              'rouletteGame',
              t("رابط صورة الروليت", "Roulette Image URL"),
              rouletteGameIcon,
              setRouletteGameIcon,
              'border-emerald-500/20',
              'bg-emerald-600 hover:bg-emerald-500'
            )}

            {/* Custom Roulette Wheel Circle Image URL */}
            <div className="bg-white/[0.04] p-2.5 rounded-2xl border border-emerald-500/20 flex items-center gap-2.5">
              <div className="w-14 h-14 rounded-full bg-black/40 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                {rouletteWheelImage ? (
                  <img
                    src={rouletteWheelImage}
                    alt={t("دائرة عجلة الروليت", "Roulette Wheel")}
                    className="w-full h-full object-cover rounded-full"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="100%" height="100%" fill="%230b2416"/><text x="50%" y="52%" font-size="11" dominant-baseline="middle" text-anchor="middle" fill="%23ffffff88">No Img</text></svg>';
                    }}
                  />
                ) : (
                  <i className="fas fa-circle-notch text-white/25 text-lg"></i>
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-black text-white/80 whitespace-nowrap">
                    {t("رابط صورة دائرة العجلة", "Wheel Circle Image URL")}
                  </label>
                  {saveFeedback.wheel_rouletteGame && (
                    <span className="text-[9px] font-black text-emerald-400 whitespace-nowrap">{t("تم الحفظ", "Saved")}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={rouletteWheelImage || ''}
                    onChange={(e) => setRouletteWheelImage(e.target.value)}
                    placeholder={t("رابط صورة العجلة الدائرية...", "Wheel image URL...")}
                    dir="ltr"
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg py-1.5 px-2 text-[10px] font-bold text-white focus:outline-none focus:border-emerald-500/50 text-left"
                  />
                  {rouletteWheelImage && (
                    <button
                      onClick={() => saveRouletteWheelImage(null)}
                      title={t("حذف الصورة", "Remove image")}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-rose-500/20 text-white/60 hover:text-rose-300 border border-white/10 flex items-center justify-center shrink-0 transition-all"
                    >
                      <i className="fas fa-times text-[10px]"></i>
                    </button>
                  )}
                  <button
                    onClick={() => saveRouletteWheelImage(rouletteWheelImage)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black text-white whitespace-nowrap shrink-0 active:scale-95 transition-all ${
                      saveFeedback.wheel_rouletteGame ? 'bg-emerald-600' : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {saveFeedback.wheel_rouletteGame ? t("محفوظ", "Saved") : t("حفظ", "Save")}
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Ball Landing Calibration Preview */}
            <div className="bg-white/[0.04] p-3 rounded-2xl border border-emerald-500/20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-emerald-200 whitespace-nowrap">
                  {t("معاينة وضبط تمركز الكرة على الرقم", "Ball Landing Position Calibration")}
                </span>
                {saveFeedback.ball_rouletteGame && (
                  <span className="text-[9px] font-black text-emerald-400 whitespace-nowrap">{t("تم الحفظ", "Saved")}</span>
                )}
              </div>

              <p className="text-[10px] font-bold text-white/50 leading-snug">
                {t("اسحب الكرة أو اضغط على منتصف رقم 0 في المعاينة أو استخدم الأزرار بالأسفل لتحديد مكان توقفها بالظبط.", "Drag/tap pocket 0 on the preview or use the controls below to set exact ball landing spot.")}
              </p>

              {/* Live Draggable Preview Circle */}
              <div className="flex justify-center py-1">
                <div
                  ref={calibrationPreviewRef}
                  onPointerDown={(e) => {
                    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                    setIsDraggingBall(true);
                    updateBallFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingBall) return;
                    updateBallFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => setIsDraggingBall(false)}
                  onPointerCancel={() => setIsDraggingBall(false)}
                  className="relative w-[196px] h-[196px] rounded-full overflow-hidden border border-white/15 bg-black/50 touch-none cursor-crosshair select-none shrink-0"
                >
                  {rouletteWheelImage ? (
                    <img
                      src={rouletteWheelImage}
                      alt={t("معاينة العجلة", "Wheel Preview")}
                      draggable={false}
                      className="w-full h-full object-cover rounded-full pointer-events-none"
                    />
                  ) : (
                    <svg viewBox="0 0 300 300" className="w-full h-full pointer-events-none">
                      <circle cx="150" cy="150" r="146" fill="#3a200e" stroke="#8f6b2e" strokeWidth="4" />
                      <circle cx="150" cy="150" r="113" fill="#18120c" stroke="#8f6b2e" strokeWidth="2" />
                      {/* Reference European wheel sectors rotated so pocket 0 center is at 12 o'clock */}
                      <g transform={`rotate(${-(360 / 37) / 2} 150 150)`}>
                        {[
                          0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27,
                          13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1,
                          20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
                        ].map((num, idx) => {
                          const seg = 360 / 37;
                          const s = idx * seg;
                          const e = (idx + 1) * seg;
                          const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
                          const x1 = 150 + 111 * Math.cos(rad(s));
                          const y1 = 150 + 111 * Math.sin(rad(s));
                          const x2 = 150 + 111 * Math.cos(rad(e));
                          const y2 = 150 + 111 * Math.sin(rad(e));
                          const x3 = 150 + 68 * Math.cos(rad(e));
                          const y3 = 150 + 68 * Math.sin(rad(e));
                          const x4 = 150 + 68 * Math.cos(rad(s));
                          const y4 = 150 + 68 * Math.sin(rad(s));
                          const reds = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
                          const fill = num === 0 ? '#117a39' : reds.has(num) ? '#a6191e' : '#171717';
                          return (
                            <g key={num}>
                              <path
                                d={`M ${x1} ${y1} A 111 111 0 0 1 ${x2} ${y2} L ${x3} ${y3} A 68 68 0 0 0 ${x4} ${y4} Z`}
                                fill={fill}
                                stroke="#c3ae83"
                                strokeWidth="0.8"
                              />
                              <g transform={`rotate(${s + seg / 2} 150 150)`}>
                                <text x="150" y="53" fill="#efe8d5" fontSize="10" fontWeight="800" textAnchor="middle" dominantBaseline="middle">
                                  {num}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                      </g>
                      <circle cx="150" cy="150" r="66" fill="#4f2d14" stroke="#8f6b2e" strokeWidth="2.5" />
                    </svg>
                  )}

                  {/* Center crosshair guide + movable ball marker */}
                  <svg viewBox="0 0 300 300" className="absolute inset-0 w-full h-full pointer-events-none">
                    <line x1="150" y1="0" x2="150" y2="150" stroke="rgba(255,255,255,0.22)" strokeWidth="1" strokeDasharray="4 4" />
                    <circle cx="150" cy="150" r="3" fill="rgba(255,255,255,0.4)" />
                    <g transform={`rotate(${rouletteBallAngleOffset} 150 150)`}>
                      <line x1="150" y1="150" x2="150" y2={150 - rouletteBallRadius} stroke="rgba(16,185,129,0.75)" strokeWidth="1.2" strokeDasharray="3 3" />
                      <g transform={`translate(0 ${-rouletteBallRadius})`}>
                        <ellipse cx="150.6" cy="152.2" rx="6" ry="5" fill="rgba(0,0,0,0.55)" />
                        <circle cx="150" cy="150" r="5.6" fill="#f5f3ec" stroke="#10b981" strokeWidth="1.2" />
                        <circle cx="148.2" cy="148.2" r="1.5" fill="#ffffff" />
                      </g>
                    </g>
                  </svg>
                </div>
              </div>

              {/* Angle Left / Right Controls */}
              <div className="space-y-1 bg-black/25 p-2 rounded-xl border border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-white/75 whitespace-nowrap">{t("الزاوية (يسار / يمين)", "Angle (Left / Right)")}</span>
                  <span className="text-[10px] font-black text-emerald-300 tabular-nums" dir="ltr">
                    {rouletteBallAngleOffset > 0 ? `+${rouletteBallAngleOffset.toFixed(1)}°` : `${rouletteBallAngleOffset.toFixed(1)}°`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setRouletteBallAngleOffset((v) => Math.round(Math.max(-180, v - 0.5) * 10) / 10)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black text-white shrink-0 whitespace-nowrap"
                  >
                    {t("يسار", "L")}
                  </button>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="0.5"
                    value={rouletteBallAngleOffset}
                    onChange={(e) => setRouletteBallAngleOffset(parseFloat(e.target.value))}
                    className="flex-1 min-w-0 accent-emerald-500 h-1.5 bg-white/15 rounded-full appearance-none cursor-pointer"
                  />
                  <button
                    onClick={() => setRouletteBallAngleOffset((v) => Math.round(Math.min(180, v + 0.5) * 10) / 10)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black text-white shrink-0 whitespace-nowrap"
                  >
                    {t("يمين", "R")}
                  </button>
                </div>
              </div>

              {/* Radius In / Out Controls */}
              <div className="space-y-1 bg-black/25 p-2 rounded-xl border border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-white/75 whitespace-nowrap">{t("البعد عن المركز (داخل / خارج)", "Radius (In / Out)")}</span>
                  <span className="text-[10px] font-black text-emerald-300 tabular-nums" dir="ltr">
                    {rouletteBallRadius.toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setRouletteBallRadius((v) => Math.round(Math.max(35, v - 1) * 2) / 2)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black text-white shrink-0 whitespace-nowrap"
                  >
                    {t("داخل", "In")}
                  </button>
                  <input
                    type="range"
                    min="35"
                    max="138"
                    step="0.5"
                    value={rouletteBallRadius}
                    onChange={(e) => setRouletteBallRadius(parseFloat(e.target.value))}
                    className="flex-1 min-w-0 accent-emerald-500 h-1.5 bg-white/15 rounded-full appearance-none cursor-pointer"
                  />
                  <button
                    onClick={() => setRouletteBallRadius((v) => Math.round(Math.min(138, v + 1) * 2) / 2)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black text-white shrink-0 whitespace-nowrap"
                  >
                    {t("خارج", "Out")}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    setRouletteBallAngleOffset(0);
                    setRouletteBallRadius(77.5);
                  }}
                  className="py-1.5 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black text-white/80 whitespace-nowrap"
                >
                  {t("إعادة ضبط", "Reset")}
                </button>
                <button
                  onClick={() => saveRouletteBallCalibration(rouletteBallAngleOffset, rouletteBallRadius)}
                  className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[10px] font-black text-white whitespace-nowrap active:scale-95 transition-all"
                >
                  {saveFeedback.ball_rouletteGame ? t("تم الحفظ", "Saved") : t("حفظ موضع الكرة", "Save Position")}
                </button>
              </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">{t("إجمالي الجولات", "Total Rounds")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(rouletteGlobalSettings?.totalRounds || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-amber-300 whitespace-nowrap">{t("أرباح المنصة", "Platform Profits")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{Number(rouletteGlobalSettings?.totalProfit24h || 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-orange-300 whitespace-nowrap">{t("الرهانات النشطة", "Active Bets")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{rouletteActiveBets.reduce((acc, curr) => acc + (curr.amount || 0), 0).toLocaleString('en-US')}</p>
              </div>
              <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1 min-h-[56px]">
                <p className="text-[10px] font-bold text-pink-300 whitespace-nowrap">{t("اللاعبين النشطين", "Active Players")}</p>
                <p className="text-xs sm:text-sm font-black text-white tabular-nums break-all leading-tight">{new Set(rouletteActiveBets.map(b => b.userId)).size}</p>
              </div>
            </div>

            {/* Global Config */}
            <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-2.5">
              <h4 className="text-[11px] font-black text-white whitespace-nowrap">
                {t("الإعدادات العامة للروليت", "Roulette Global Settings")}
              </h4>

              <div className="space-y-1">
                <label className="text-[10px] text-white/60 block font-bold">{t("حد تفعيل الخسارة التلقائية", "Loss Threshold (Coins)")}</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    lang="en"
                    dir="ltr"
                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold font-mono text-white tabular-nums focus:outline-none focus:border-emerald-500 text-left"
                    placeholder="10000000"
                    value={rouletteLossThresholdInput}
                    onChange={(e) => setRouletteLossThresholdInput(toEnglishDigitsOnly(e.target.value))}
                    id="roulette-loss-threshold"
                  />
                  <button
                    onClick={() => {
                      const cleaned = toEnglishDigitsOnly(rouletteLossThresholdInput);
                      const parsed = cleaned ? parseInt(cleaned, 10) : 0;
                      setRouletteLossThresholdInput(String(parsed));
                      setDoc(doc(db, "settings", "rouletteGame"), { lossThreshold: parsed }, { merge: true });
                      setSaveFeedback(prev => ({ ...prev, threshold_rouletteGame: true }));
                      setTimeout(() => {
                        setSaveFeedback(prev => ({ ...prev, threshold_rouletteGame: false }));
                      }, 1500);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-black whitespace-nowrap shrink-0"
                  >
                    {saveFeedback.threshold_rouletteGame ? t("تم", "Saved") : t("تحديث", "Update")}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-white/60 block font-bold whitespace-nowrap">{t("وضع النتيجة لجميع المستخدمين", "Global Outcome Mode")}</label>
                <div className="grid grid-cols-3 gap-1.5 bg-black/30 p-1 rounded-xl border border-white/5">
                  {([
                    { key: 'random', ar: 'عشوائي', en: 'Random', activeCls: 'bg-sky-600 text-white border-sky-400/50' },
                    { key: 'forceWin', ar: 'مكسب عام', en: 'Global Win', activeCls: 'bg-emerald-600 text-white border-emerald-400/50' },
                    { key: 'forceLoss', ar: 'خسارة عامة', en: 'Global Loss', activeCls: 'bg-rose-600 text-white border-rose-400/50' },
                  ] as const).map((item) => {
                    const currentMode = rouletteGlobalSettings?.globalOutcomeMode || 'random';
                    const active = currentMode === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={isApplyingGlobalMode}
                        onClick={() => applyGlobalRouletteOutcome(item.key)}
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black border transition-all whitespace-nowrap disabled:opacity-60 ${
                          active
                            ? item.activeCls
                            : 'bg-transparent text-white/50 border-transparent hover:text-white/80'
                        }`}
                      >
                        {t(item.ar, item.en)}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[9.5px] text-white/45 font-bold leading-snug">
                  {(rouletteGlobalSettings?.globalOutcomeMode || 'random') === 'forceWin'
                    ? t("مفعّل للجميع: كل المستخدمين يحققون مكسبًا.", "Active for all: every user wins.")
                    : (rouletteGlobalSettings?.globalOutcomeMode || 'random') === 'forceLoss'
                      ? t("مفعّل للجميع: كل المستخدمين يخسرون.", "Active for all: every user loses.")
                      : t("مفعّل للجميع: نظام عشوائي روليت أوروبية مع تطبيق مستوى الصعوبة بالأسفل.", "Active for all: fair European Roulette with the difficulty below.")}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-white/60 block font-bold whitespace-nowrap">{t("مستوى الصعوبة لجميع المستخدمين", "Global Difficulty")}</label>
                <div className="grid grid-cols-3 gap-1.5 bg-black/30 p-1 rounded-xl border border-white/5">
                  {(['easy', 'balanced', 'hard'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDoc(doc(db, "settings", "rouletteGame"), { globalDifficulty: lvl }, { merge: true })}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all whitespace-nowrap ${
                        (rouletteGlobalSettings?.globalDifficulty || 'balanced') === lvl
                          ? 'bg-emerald-600 text-white border-emerald-400/50'
                          : 'bg-transparent text-white/50 border-transparent hover:text-white/80'
                      }`}
                    >
                      {lvl === 'easy' ? t('سهل', 'Easy') : lvl === 'balanced' ? t('متوازن', 'Balanced') : t('صعب', 'Hard')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Per-User Luck Tuning */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-black text-emerald-300 whitespace-nowrap">
                {t("إدارة اللاعبين", "Players Management")}
              </h4>

              <div className="relative">
                <i className="fas fa-search absolute right-3 top-1/2 -translate-y-1/2 text-white/30 text-[10px]"></i>
                <input
                  type="text"
                  value={rouletteSearchQuery}
                  onChange={(e) => setRouletteSearchQuery(e.target.value)}
                  placeholder={t("ابحث بالاسم أو ID...", "Search by name or ID...")}
                  className="w-full bg-black/40 border border-white/10 rounded-xl py-2 pr-8 pl-3 text-[11px] font-bold text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              {unifiedRoulettePlayersList.length === 0 ? (
                <div className="text-center py-8 bg-white/[0.03] rounded-2xl border border-white/5 text-[11px] font-bold text-white/40">
                  {t("لا يوجد لاعبين مطابقين للبحث", "No matching players found")}
                </div>
              ) : (
                <div className="space-y-2">
                  {unifiedRoulettePlayersList.map((player) => {
                    const totalBetAmt = Number(player.rouletteTotalBet || 0);
                    const totalWinAmt = Number(player.rouletteTotalWin || 0);
                    const luckRate = player.rouletteLuckPercent ?? 100;

                    return (
                      <div key={player.id} className="bg-white/[0.04] p-2.5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <img src={player.photoURL || 'https://via.placeholder.com/150'} className="w-9 h-9 rounded-full border border-white/10 object-cover shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-white break-words">{player.displayName || t("لاعب", "Player")}</span>
                              {player.id === currentUid && (
                                <span className="text-[9px] text-[#0d051a] bg-emerald-400 px-1.5 py-0.5 rounded font-black whitespace-nowrap">{t("أنت", "You")}</span>
                              )}
                            </div>
                            <p className="text-[9px] text-white/40 font-mono tabular-nums">ID: {player.customId || player.id?.substring(0, 8)}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 bg-black/25 rounded-lg p-2 border border-white/5">
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("إجمالي المراهنات", "Total Bet")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums break-all">{totalBetAmt.toLocaleString('en-US')}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold text-white/45 block whitespace-nowrap">{t("إجمالي الأرباح", "Total Win")}</span>
                            <span className="text-[11px] font-black text-emerald-400 tabular-nums break-all">{totalWinAmt.toLocaleString('en-US')}</span>
                          </div>
                        </div>

                        <div className="bg-black/20 p-2 rounded-xl border border-white/5 space-y-1.5">
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-[10px] font-bold text-emerald-300 whitespace-nowrap">{t("نسبة الحظ", "Luck Percent")}</span>
                            <span className="text-[11px] font-black text-white tabular-nums whitespace-nowrap">{luckRate}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="300"
                            step="5"
                            value={luckRate}
                            onChange={(e) => updateDoc(doc(db, "users", player.id), { rouletteLuckPercent: parseInt(e.target.value) })}
                            className="w-full accent-emerald-500 h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { rouletteForcedWin: !player.rouletteForcedWin, rouletteForcedLoss: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.rouletteForcedWin
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.rouletteForcedWin ? 'fa-toggle-on text-emerald-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.rouletteForcedWin ? t('فوز نشط', 'Win Active') : t('إجبار فوز', 'Force Win')}</span>
                          </button>
                          <button
                            onClick={() => updateDoc(doc(db, "users", player.id), { rouletteForcedLoss: !player.rouletteForcedLoss, rouletteForcedWin: false })}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all flex items-center justify-center gap-1 whitespace-nowrap ${
                              player.rouletteForcedLoss
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                : 'bg-white/5 text-white/60 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <i className={`fas ${player.rouletteForcedLoss ? 'fa-toggle-on text-rose-400' : 'fa-toggle-off text-white/30'}`}></i>
                            <span>{player.rouletteForcedLoss ? t('خسارة نشطة', 'Loss Active') : t('إجبار خسارة', 'Force Loss')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

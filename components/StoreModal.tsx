import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { doc, updateDoc, onSnapshot, collection, query, orderBy, addDoc, serverTimestamp, deleteDoc, Timestamp, where, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { useLanguage } from '../LanguageContext';
import { ChatBubbleFrame } from './ChatBubbleFrame';

interface StoreModalProps {
  isOpen: boolean; 
  onClose: () => void;
  user: any; 
  userCoins: number;
  userPhoto: string;
  currentFrame: string | null;
  currentEntry: string | null;
  currentProfileCard?: string | null;
  currentChatBubble?: string | null;
  onOpenWallet: () => void;
}

const parseExpiryDate = (val: any): Date | null => {
  if (!val) return null;
  if (typeof val?.toDate === 'function') {
    try {
      return val.toDate();
    } catch (e) {
      // ignore
    }
  }
  if (val instanceof Date) return val;
  if (typeof val === 'number') {
    return new Date(val > 1e11 ? val : val * 1000);
  }
  if (typeof val === 'string') {
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d;
  }
  if (typeof val?.seconds === 'number') {
    return new Date(val.seconds * 1000);
  }
  if (typeof val?._seconds === 'number') {
    return new Date(val._seconds * 1000);
  }
  return null;
};

export const StoreModal: React.FC<StoreModalProps> = ({ 
  isOpen, 
  onClose, 
  user, 
  userCoins, 
  userPhoto, 
  currentFrame,
  currentEntry,
  currentProfileCard,
  currentChatBubble,
  onOpenWallet 
}) => {
  const { language, t } = useLanguage();
  const [storeTab, setStoreTab] = useState<'frames' | 'entries' | 'chatBubbles' | 'backgrounds' | 'my_bag'>('frames');
  const [bagTab, setBagTab] = useState<'frames' | 'entries' | 'backgrounds' | 'profileCards' | 'chatBubbles'>('frames');
  const [isStoreLoading, setIsStoreLoading] = useState(true);
  const [storeItems, setStoreItems] = useState<{backgrounds: any[], frames: any[], entries: any[], chatBubbles: any[]}>({ backgrounds: [], frames: [], entries: [], chatBubbles: [] });
  const [ownedItems, setOwnedItems] = useState<any[]>([]);
  
  const [purchaseModalItem, setPurchaseModalItem] = useState<any | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  
  const [previewEntryVideo, setPreviewEntryVideo] = useState<string | null>(null);

  const showToast = (kind: 'success' | 'error', text: string) => {
    setActionToast({ kind, text });
    window.setTimeout(() => {
      setActionToast((prev) => (prev?.text === text ? null : prev));
    }, 2400);
  };

  const isVideoUrl = (url: string) => {
    return url.match(/\.(mp4|webm|ogg|mov)$/) !== null || url.includes('video');
  };

  const renderProfileMedia = (url: string, className: string) => {
    if (isVideoUrl(url)) {
      return <video src={url} autoPlay loop muted playsInline className={className} />;
    }
    return <img src={url} className={className} alt="Profile" />;
  };

  useEffect(() => {
    if (isOpen) {
      setIsStoreLoading(true);
      const bgsQuery = query(collection(db, "storeBackgrounds"), orderBy("createdAt", "desc"));
      const framesQuery = query(collection(db, "storeFrames"), orderBy("createdAt", "desc"));
      const entriesQuery = query(collection(db, "storeEntries"), orderBy("createdAt", "desc"));
      const bubblesQuery = query(collection(db, "storeChatBubbles"), orderBy("createdAt", "desc"));

      let bgsLoaded = false;
      let framesLoaded = false;
      let entriesLoaded = false;
      let bubblesLoaded = false;

      const checkDone = () => {
        if (bgsLoaded && framesLoaded && entriesLoaded && bubblesLoaded) setIsStoreLoading(false);
      };

      const unsubBgs = onSnapshot(bgsQuery, (snap) => {
        const bgs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setStoreItems(prev => ({ ...prev, backgrounds: bgs }));
        bgsLoaded = true;
        checkDone();
      }, () => setIsStoreLoading(false));

      const unsubFrames = onSnapshot(framesQuery, (snap) => {
        const frames = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setStoreItems(prev => ({ ...prev, frames: frames }));
        framesLoaded = true;
        checkDone();
      }, () => setIsStoreLoading(false));

      const unsubEntries = onSnapshot(entriesQuery, (snap) => {
        const entries = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setStoreItems(prev => ({ ...prev, entries: entries }));
        entriesLoaded = true;
        checkDone();
      }, () => setIsStoreLoading(false));

      const unsubBubbles = onSnapshot(bubblesQuery, (snap) => {
        const bubbles = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setStoreItems(prev => ({ ...prev, chatBubbles: bubbles }));
        bubblesLoaded = true;
        checkDone();
      }, () => setIsStoreLoading(false));

      return () => {
        unsubBgs();
        unsubFrames();
        unsubEntries();
        unsubBubbles();
      };
    }
  }, [isOpen]);

  useEffect(() => {
    if (user && isOpen) {
       const q = query(collection(db, "users", user.uid, "inventory"), orderBy("purchasedAt", "desc"));
       const unsub = onSnapshot(q, async (snap) => {
         const now = new Date();
         const validItems: any[] = [];
         const expiredDocIds: string[] = [];
         let shouldResetEntry = false;
         let shouldResetFrame = false;
         let shouldResetProfileCard = false;
         let shouldResetChatBubble = false;

         snap.docs.forEach(docSnap => {
           const itemData = { id: docSnap.id, ...docSnap.data() } as any;
           const expDate = parseExpiryDate(itemData.expiresAt);
           if (expDate && expDate.getTime() <= now.getTime()) {
             expiredDocIds.push(docSnap.id);
             if (currentEntry && itemData.type === 'entry' && (itemData.videoUrl === currentEntry || itemData.imageUrl === currentEntry)) {
               shouldResetEntry = true;
             }
             if (currentFrame && itemData.imageUrl && itemData.imageUrl === currentFrame) {
               shouldResetFrame = true;
             }
             if (currentProfileCard && itemData.type === 'profileCard' && (itemData.imageUrl === currentProfileCard || itemData.videoUrl === currentProfileCard)) {
               shouldResetProfileCard = true;
             }
             if (currentChatBubble && itemData.type === 'chatBubble' && itemData.imageUrl === currentChatBubble) {
               shouldResetChatBubble = true;
             }
           } else {
             validItems.push(itemData);
           }
         });

         // Delete expired items from Firestore so they are completely removed from account
         for (const docId of expiredDocIds) {
           try {
             await deleteDoc(doc(db, "users", user.uid, "inventory", docId));
           } catch (e) {
             console.warn("Failed to delete expired inventory item:", docId, e);
           }
         }

         // If active equipped item expired, reset user document field
         if (shouldResetEntry || shouldResetFrame || shouldResetProfileCard || shouldResetChatBubble) {
           const userUpdates: any = {};
           if (shouldResetEntry) userUpdates.currentEntry = null;
           if (shouldResetFrame) userUpdates.currentFrame = null;
           if (shouldResetProfileCard) userUpdates.currentProfileCard = null;
           if (shouldResetChatBubble) {
             userUpdates.currentChatBubble = null;
             userUpdates.currentChatBubbleConfig = null;
           }
           try {
             await updateDoc(doc(db, "users", user.uid), userUpdates);
           } catch (e) {
             console.warn("Failed to reset equipped expired item:", e);
           }
         }

         setOwnedItems(validItems);
       });
       return unsub;
    }
  }, [user, isOpen, currentEntry, currentFrame, currentProfileCard, currentChatBubble]);

  const confirmPurchase = async () => {
    if (!user || !purchaseModalItem) return;
    const price = purchaseModalItem.price || 0;
    const duration = purchaseModalItem.durationDays || 7;

    if (userCoins < price) {
      alert(t("رصيدك غير كافٍ لإتمام عملية الشراء!", "Your balance is insufficient to complete the purchase!"));
      setPurchaseModalItem(null);
      return;
    }

    setIsPurchasing(true);
    try {
      const now = new Date();
      
      // Check if user already owns this item and it hasn't expired
      const inventoryRef = collection(db, "users", user.uid, "inventory");
      const q = query(inventoryRef, where("itemId", "==", purchaseModalItem.id));
      const querySnap = await getDocs(q);
      
      let existingItem: any = null;
      querySnap.forEach(docSnap => {
        const data = docSnap.data();
        if (data.expiresAt && data.expiresAt.toDate() > now) {
          existingItem = { id: docSnap.id, ...data };
        }
      });

      await updateDoc(doc(db, "users", user.uid), {
        coins: userCoins - price
      });

      if (existingItem) {
        // Aggregate duration
        const currentExpiry = existingItem.expiresAt.toDate();
        const newExpiresAt = new Date(currentExpiry.getTime() + duration * 24 * 60 * 60 * 1000);
        
        await updateDoc(doc(db, "users", user.uid, "inventory", existingItem.id), {
          expiresAt: Timestamp.fromDate(newExpiresAt),
          purchasedAt: serverTimestamp()
        });
        setSuccessMsg(t(`تم تجديد المدة بنجاح! تم إضافة ${duration} أيام إلى مدة العنصر الحالية.`, `Duration renewed successfully! Added ${duration} days to the current item duration.`));
        setShowSuccess(true);
      } else {
        // Fresh purchase
        const expiresAt = new Date(now.getTime() + duration * 24 * 60 * 60 * 1000);
        const invDoc: any = {
          itemId: purchaseModalItem.id,
          name: purchaseModalItem.name || 'عنصر',
          imageUrl: purchaseModalItem.imageUrl || null,
          videoUrl: purchaseModalItem.videoUrl || null,
          previewImage: purchaseModalItem.previewImage || null,
          type: purchaseModalItem.type,
          price: price,
          purchasedAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(expiresAt),
          isEquipped: false 
        };
        if (purchaseModalItem.type === 'chatBubble' && purchaseModalItem.bubbleConfig) {
          invDoc.bubbleConfig = purchaseModalItem.bubbleConfig;
        }
        await addDoc(collection(db, "users", user.uid, "inventory"), invDoc);
        setSuccessMsg(t("تم الشراء بنجاح! تم نقل العنصر إلى حقيبتك.", "Purchase successful! The item has been moved to your bag."));
        setShowSuccess(true);
      }

      setPurchaseModalItem(null);
      setStoreTab('my_bag'); 
      setBagTab(
        purchaseModalItem.type === 'frame' ? 'frames' :
        purchaseModalItem.type === 'entry' ? 'entries' :
        purchaseModalItem.type === 'chatBubble' ? 'chatBubbles' :
        'backgrounds'
      );
    } catch (error) {
      console.error(error);
      alert(t("حدث خطأ أثناء الشراء.", "An error occurred during purchase."));
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleWearItem = async (item: any) => {
    if (!user || !item || actionLoadingId) return;
    setActionLoadingId(item.id);
    try {
      const updates: any = {};
      if (item.type === 'frame') {
        if (!item.imageUrl) {
          showToast('error', t('رابط الإطار غير متوفر.', 'Frame URL is missing.'));
          return;
        }
        updates.currentFrame = item.imageUrl;
      }
      if (item.type === 'entry') {
        const entryUrl = item.videoUrl || item.imageUrl;
        if (!entryUrl) {
          showToast('error', t('رابط الدخولية غير متوفر.', 'Entry URL is missing.'));
          return;
        }
        updates.currentEntry = entryUrl;
      }
      if (item.type === 'profileCard') {
        const cardUrl = item.imageUrl || item.videoUrl;
        if (!cardUrl) {
          showToast('error', t('رابط بطاقة الملف غير متوفر.', 'Profile card URL is missing.'));
          return;
        }
        updates.currentProfileCard = cardUrl;
      }
      if (item.type === 'chatBubble') {
        if (!item.imageUrl) {
          showToast('error', t('رابط فقاعة الدردشة غير متوفر.', 'Chat bubble URL is missing.'));
          return;
        }
        updates.currentChatBubble = item.imageUrl;
        updates.currentChatBubbleConfig = item.bubbleConfig || { imageUrl: item.imageUrl };
      }
      
      if (item.type === 'background') {
        await updateDoc(doc(db, "users", user.uid, "inventory", item.id), { isEquipped: true });
      }
      
      if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, "users", user.uid), updates);
      }
      showToast('success', t("تم الارتداء بنجاح", "Successfully equipped"));
    } catch (e) {
      console.error("Failed to equip item:", e);
      showToast('error', t("فشل الارتداء، حاول مرة أخرى.", "Failed to equip. Please try again."));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRemoveItem = async (type: 'frame' | 'entry' | 'background' | 'profileCard' | 'chatBubble', inventoryId?: string) => {
    if (!user || actionLoadingId) return;
    setActionLoadingId(inventoryId || type);
    try {
      const updates: any = {};
      if (type === 'frame') updates.currentFrame = null;
      if (type === 'entry') updates.currentEntry = null;
      if (type === 'profileCard') updates.currentProfileCard = null;
      if (type === 'chatBubble') {
        updates.currentChatBubble = null;
        updates.currentChatBubbleConfig = null;
      }
      
      if (type === 'background' && inventoryId) {
        await updateDoc(doc(db, "users", user.uid, "inventory", inventoryId), { isEquipped: false });
      }
      
      if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, "users", user.uid), updates);
      }
      showToast('success', t("تم الخلع بنجاح", "Successfully unequipped"));
    } catch (e) {
      console.error("Failed to unequip item:", e);
      showToast('error', t("فشل الخلع، حاول مرة أخرى.", "Failed to unequip. Please try again."));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteItem = async (item: any) => {
    if (!user || !item?.id) return;
    const confirmDelete = window.confirm(t(
      `هل أنت متأكد من رغبتك في إزالة "${item.name || 'العنصر'}" نهائياً من حسابك؟`,
      `Are you sure you want to permanently delete "${item.name || 'this item'}" from your account?`
    ));
    if (!confirmDelete) return;

    try {
      await deleteDoc(doc(db, "users", user.uid, "inventory", item.id));

      const updates: any = {};
      if (item.type === 'entry' && currentEntry && (currentEntry === item.videoUrl || currentEntry === item.imageUrl)) {
        updates.currentEntry = null;
      }
      if (item.type === 'frame' && currentFrame && item.imageUrl && currentFrame === item.imageUrl) {
        updates.currentFrame = null;
      }
      if (item.type === 'profileCard' && currentProfileCard && (currentProfileCard === item.imageUrl || currentProfileCard === item.videoUrl)) {
        updates.currentProfileCard = null;
      }
      if (item.type === 'chatBubble' && currentChatBubble && item.imageUrl && currentChatBubble === item.imageUrl) {
        updates.currentChatBubble = null;
        updates.currentChatBubbleConfig = null;
      }
      if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, "users", user.uid), updates);
      }
      setOwnedItems(prev => prev.filter(i => i.id !== item.id));
      alert(t("تمت إزالة العنصر من حسابك بنجاح.", "Item successfully removed from your account."));
    } catch (err) {
      console.error("Error removing item:", err);
      alert(t("حدث خطأ أثناء إزالة العنصر.", "An error occurred while removing the item."));
    }
  };

  const getRemainingDays = (expiresAt: any) => {
    if (!expiresAt) return null;
    const now = new Date();
    const exp = parseExpiryDate(expiresAt);
    if (!exp) return null;
    const diff = exp.getTime() - now.getTime();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return days > 0 ? days : 0;
  };

  if (!isOpen) return null;

  const filteredBagItems = ownedItems.filter(item => {
    if (bagTab === 'frames') return item.type === 'frame';
    if (bagTab === 'entries') return item.type === 'entry';
    if (bagTab === 'backgrounds') return item.type === 'background';
    if (bagTab === 'profileCards') return item.type === 'profileCard';
    if (bagTab === 'chatBubbles') return item.type === 'chatBubble';
    return false;
  });

  return (
    <div className="fixed inset-0 z-[500] bg-[#0d051a]/98 backdrop-blur-2xl flex flex-col animate-in slide-in-from-bottom duration-300 overflow-hidden" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <header className="p-5 flex justify-between items-center border-b border-white/5 bg-[#1a0b2e]">
        <h3 className="text-lg font-black text-white flex items-center gap-2">
          <i className="fas fa-store text-pink-400 text-sm"></i>
          <span>{t("متجر يلا بارتي", "Yalla Party Store")}</span>
        </h3>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setStoreTab('my_bag')} 
            className="w-10 h-10 rounded-xl flex items-center justify-center border border-white/10 bg-white/5 text-white active:scale-95 transition-all"
          >
            <i className="fas fa-shopping-bag text-sm"></i>
          </button>
          <button onClick={onClose} className="w-10 h-10 rounded-xl bg-white/5 text-white flex items-center justify-center border border-white/10 hover:bg-white/10 active:scale-95 transition-all"><i className="fas fa-times"></i></button>
        </div>
      </header>
      
      <div className="flex bg-[#1a0b2e] border-b border-white/5">
        {[
          {id: 'frames', name: t('الإطارات', 'Frames')},
          {id: 'entries', name: t('الدخوليات', 'Entries')},
          {id: 'chatBubbles', name: t('الفقاعات', 'Bubbles')},
          {id: 'backgrounds', name: t('الخلفيات', 'Backgrounds')}
        ].map(tab => (
          <button 
            key={tab.id}
            onClick={() => setStoreTab(tab.id as any)}
            className={`flex-1 py-5 flex flex-col items-center transition-all relative ${storeTab === tab.id ? 'text-purple-400' : 'text-white/40'}`}
          >
            <span className="text-[11px] font-black tracking-wide whitespace-nowrap">{tab.name}</span>
            {storeTab === tab.id && <div className="absolute bottom-0 w-8 h-1 bg-purple-500 rounded-full"></div>}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 scrollbar-hide">
        {isStoreLoading ? (
          <div className="h-full w-full flex flex-col items-center justify-center py-20">
            <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-[10px] font-black text-purple-400 uppercase tracking-widest">{t("جاري تحميل المتجر...", "Loading store...")}</p>
          </div>
        ) : (
          <>
            {storeTab === 'my_bag' && (
              <div className="h-full animate-in fade-in flex flex-col">
                  <div className="flex gap-1 mb-4 p-1 bg-white/5 rounded-2xl border border-white/5 flex-shrink-0 overflow-x-auto scrollbar-hide">
                     <button onClick={() => setBagTab('frames')} className={`flex-1 min-w-[54px] py-2.5 px-1 text-[9px] font-black rounded-xl transition-all whitespace-nowrap ${bagTab === 'frames' ? 'bg-purple-600/30 text-white shadow-lg border border-purple-500/20' : 'text-white/30'}`}>{t("إطارات", "Frames")}</button>
                     <button onClick={() => setBagTab('entries')} className={`flex-1 min-w-[54px] py-2.5 px-1 text-[9px] font-black rounded-xl transition-all whitespace-nowrap ${bagTab === 'entries' ? 'bg-purple-600/30 text-white shadow-lg border border-purple-500/20' : 'text-white/30'}`}>{t("دخوليات", "Entrances")}</button>
                     <button onClick={() => setBagTab('chatBubbles')} className={`flex-1 min-w-[56px] py-2.5 px-1 text-[9px] font-black rounded-xl transition-all whitespace-nowrap ${bagTab === 'chatBubbles' ? 'bg-purple-600/30 text-white shadow-lg border border-purple-500/20' : 'text-white/30'}`}>{t("فقاعات", "Bubbles")}</button>
                     <button onClick={() => setBagTab('backgrounds')} className={`flex-1 min-w-[54px] py-2.5 px-1 text-[9px] font-black rounded-xl transition-all whitespace-nowrap ${bagTab === 'backgrounds' ? 'bg-purple-600/30 text-white shadow-lg border border-purple-500/20' : 'text-white/30'}`}>{t("خلفيات", "Backgrounds")}</button>
                     <button onClick={() => setBagTab('profileCards')} className={`flex-1 min-w-[66px] py-2.5 px-1 text-[9px] font-black rounded-xl transition-all whitespace-nowrap ${bagTab === 'profileCards' ? 'bg-purple-600/30 text-white shadow-lg border border-purple-500/20' : 'text-white/30'}`}>{t("بطاقات الملف", "Profile Cards")}</button>
                  </div>

                  {filteredBagItems.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center py-20 opacity-30 animate-in fade-in zoom-in duration-500">
                      <i className="fas fa-box-open text-6xl mb-4 text-white/20"></i>
                      <p className="text-sm font-black text-white/60 uppercase tracking-widest">{t("لا يوجد شيء هنا", "Nothing here yet")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 pb-10">
                      {filteredBagItems.map((item) => {
                         const isWorn = 
                           item.type === 'frame' ? Boolean(currentFrame && item.imageUrl && currentFrame === item.imageUrl) : 
                           item.type === 'entry' ? Boolean(currentEntry && (currentEntry === item.videoUrl || currentEntry === item.imageUrl)) : 
                           item.type === 'profileCard' ? Boolean(currentProfileCard && (currentProfileCard === item.imageUrl || currentProfileCard === item.videoUrl)) :
                           item.type === 'chatBubble' ? Boolean(currentChatBubble && item.imageUrl && currentChatBubble === item.imageUrl) :
                           Boolean(item.isEquipped);
                         const remainingDays = getRemainingDays(item.expiresAt);
                         const isExpired = remainingDays === 0;
                         
                         const mediaContainerClass = 
                           item.type === 'frame' ? 'w-16 h-16' : 
                           item.type === 'background' ? 'w-full aspect-[9/16]' : 
                           item.type === 'profileCard' ? 'w-full aspect-video rounded-xl overflow-hidden' :
                           item.type === 'chatBubble' ? 'w-full min-h-[72px] rounded-xl flex items-center justify-center' :
                           'w-full aspect-square';

                         return (
                          <div key={item.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3 animate-in fade-in shadow-xl relative overflow-hidden group transition-all hover:bg-white/10">
                            <div className={`${mediaContainerClass} relative flex items-center justify-center rounded-full`}>
                              {item.type === 'frame' ? (
                                <>
                                  <div className="w-[75%] h-[75%] rounded-full overflow-hidden">
                                    {renderProfileMedia(userPhoto, "w-full h-full object-cover")}
                                  </div>
                                  <img src={item.imageUrl} className="absolute inset-0 w-full h-full object-contain pointer-events-none z-20 scale-110" alt="frame" />
                                </>
                              ) : item.type === 'background' && isVideoUrl(item.imageUrl || item.videoUrl || '') ? (
                                <video src={item.imageUrl || item.videoUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                              ) : item.type === 'profileCard' ? (
                                isVideoUrl(item.imageUrl || item.videoUrl || '') ? (
                                  <video src={item.imageUrl || item.videoUrl} autoPlay loop muted playsInline className="w-full h-full object-fill rounded-lg" />
                                ) : (
                                  <img src={item.imageUrl || item.videoUrl} className="w-full h-full object-fill rounded-lg" alt="Profile Card" />
                                )
                              ) : item.type === 'chatBubble' ? (
                                <ChatBubbleFrame imageUrl={item.imageUrl || ''} config={item.bubbleConfig || null}>
                                  <span className="text-[10px] font-bold whitespace-nowrap">{t("مرحباً", "Hello")}</span>
                                </ChatBubbleFrame>
                              ) : (
                                <img src={item.type === 'entry' ? (item.previewImage || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%232e1a4a'/><path d='M30 40l40 10-40 10z' fill='%23ffffff' fill-opacity='0.4'/></svg>") : item.imageUrl} className="w-full h-full object-cover" alt="media" />
                              )}
                              {item.type === 'entry' && (item.videoUrl || item.imageUrl) && (
                                <button onClick={() => setPreviewEntryVideo(item.videoUrl || item.imageUrl)} className="absolute inset-0 bg-black/30 flex items-center justify-center group/item">
                                   <i className="fas fa-play text-white opacity-40 text-2xl transition-transform group-hover/item:scale-125"></i>
                                </button>
                              )}
                            </div>
                            <div className="w-full text-center space-y-1">
                              <span className="text-[11px] font-black text-white truncate block">{t(item.name)}</span>
                              {isExpired ? (
                                <span className="inline-block text-[9px] font-black text-rose-400 bg-rose-500/20 px-2 py-0.5 rounded-full border border-rose-500/30">
                                  {t("منتهية الصلاحية", "Expired")}
                                </span>
                              ) : (
                                <span className="text-[9px] font-black text-purple-400/60 uppercase">
                                  {t("متبقي: ", "Remaining: ") + remainingDays + " " + t("يوم", "days")}
                                </span>
                              )}
                            </div>

                            <div className="w-full flex gap-1.5">
                              {isExpired ? (
                                <button
                                  onClick={() => handleDeleteItem(item)}
                                  className="w-full py-2.5 rounded-xl text-[10px] font-black active:scale-95 transition-all border border-red-500/40 bg-red-500/20 text-red-300 shadow-sm flex items-center justify-center gap-1.5"
                                >
                                  <i className="fas fa-trash-alt text-[10px]"></i>
                                  <span>{t("إزالة من الحساب", "Remove from account")}</span>
                                </button>
                              ) : (
                                <button 
                                  disabled={actionLoadingId === item.id}
                                  onClick={() => isWorn ? handleRemoveItem(item.type, item.id) : handleWearItem(item)}
                                  className={`w-full py-2.5 rounded-xl text-[10px] font-black active:scale-95 transition-all border backdrop-blur-md disabled:opacity-60 flex items-center justify-center gap-1.5 ${isWorn ? 'bg-red-500/15 text-red-400 border-red-500/25 shadow-sm' : 'bg-purple-600/15 text-purple-300 border-purple-500/25 shadow-sm'}`}
                                >
                                  {actionLoadingId === item.id ? (
                                    <i className="fas fa-spinner fa-spin text-[10px]"></i>
                                  ) : (
                                    isWorn ? t('خلع', 'Unequip') : t('ارتداء', 'Equip')
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                         );
                      })}
                    </div>
                  )}
              </div>
            )}

            {storeTab === 'frames' && (
              <>
                {storeItems.frames.length === 0 ? (
                  <div className="w-full flex flex-col items-center justify-center py-24 opacity-30 animate-in fade-in zoom-in duration-500">
                    <i className="fas fa-box-open text-6xl mb-4 text-white/20"></i>
                    <p className="text-sm font-black text-white/60 uppercase tracking-widest">{t("لا يوجد شيء هنا", "Nothing here yet")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {storeItems.frames.map(frame => (
                      <div key={frame.id} className="bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col items-center gap-2 animate-in fade-in shadow-xl hover:bg-white/10 transition-all">
                        <div className="w-20 h-20 relative flex items-center justify-center group">
                          <div className="w-[75%] h-[75%] rounded-full overflow-hidden">
                            {renderProfileMedia(userPhoto, "w-full h-full object-cover")}
                          </div>
                          <img 
                            src={frame.imageUrl} 
                            className="absolute inset-0 w-full h-full object-contain pointer-events-none z-20 scale-110" 
                            alt="frame" 
                          />
                        </div>
                        
                        <div className="w-full space-y-1.5">
                          <div className="text-center">
                            <span className="text-[11px] font-black text-white truncate w-full block opacity-90">{t(frame.name)}</span>
                            <span className="text-[7px] font-black text-white/30 uppercase tracking-widest">{(frame.durationDays || 7) + " " + t("أيام", "days")}</span>
                          </div>
                          <div className="flex items-center gap-1.5 h-7 w-full">
                            <div className="flex-1 h-full flex items-center justify-center gap-1">
                              <span className="text-[10px] font-black text-yellow-500">{frame.price?.toLocaleString('en-US')}</span>
                              <i className="fas fa-coins text-[7px] text-yellow-500"></i>
                            </div>
                            <button 
                              onClick={() => setPurchaseModalItem({...frame, type: 'frame'})} 
                              className="px-3 h-full bg-purple-500/15 text-purple-300 rounded-lg text-[8px] font-black active:scale-95 border border-purple-500/25 transition-all"
                            >
                              {t("شراء", "Buy")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {storeTab === 'entries' && (
              <>
                {storeItems.entries.length === 0 ? (
                  <div className="w-full flex flex-col items-center justify-center py-24 opacity-30 animate-in fade-in zoom-in duration-500">
                    <i className="fas fa-box-open text-6xl mb-4 text-white/20"></i>
                    <p className="text-sm font-black text-white/60 uppercase tracking-widest">{t("لا يوجد شيء هنا", "Nothing here yet")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    {storeItems.entries.map(entry => (
                      <div key={entry.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3 animate-in fade-in shadow-xl hover:bg-white/10 transition-all relative overflow-hidden group">
                        <button 
                          onClick={() => setPreviewEntryVideo(entry.videoUrl)}
                          className="w-full aspect-square rounded-xl overflow-hidden bg-black/40 border border-white/5 shadow-inner relative"
                        >
                          <img src={entry.previewImage} className="w-full h-full object-cover transition-transform group-hover:scale-110" alt="preview" />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                             <i className="fas fa-play text-white opacity-40 text-2xl"></i>
                          </div>
                        </button>
                        <div className="w-full space-y-2">
                          <div className="text-center">
                            <span className="text-[12px] font-black text-white truncate w-full block">{t(entry.name)}</span>
                            <span className="text-[8px] font-black text-white/30 uppercase tracking-widest">{(entry.durationDays || 7) + " " + t("أيام", "days")}</span>
                          </div>
                          <div className="flex items-center gap-1.5 h-7 w-full">
                            <div className="flex-1 h-full flex items-center justify-center gap-1">
                              <span className="text-[10px] font-black text-yellow-500">{entry.price?.toLocaleString('en-US')}</span>
                              <i className="fas fa-coins text-[7px] text-yellow-500"></i>
                            </div>
                            <button 
                              onClick={() => setPurchaseModalItem({...entry, type: 'entry'})} 
                              className="px-3 h-full bg-purple-500/15 text-purple-300 rounded-lg text-[8px] font-black active:scale-95 border border-purple-500/25 transition-all"
                            >
                              {t("شراء", "Buy")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {storeTab === 'chatBubbles' && (
              <>
                {storeItems.chatBubbles.length === 0 ? (
                  <div className="w-full flex flex-col items-center justify-center py-24 opacity-30 animate-in fade-in zoom-in duration-500">
                    <i className="fas fa-comment-dots text-6xl mb-4 text-white/20"></i>
                    <p className="text-sm font-black text-white/60 uppercase tracking-widest">{t("لا يوجد شيء هنا", "Nothing here yet")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {storeItems.chatBubbles.map(bubble => (
                      <div key={bubble.id} className="bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col items-center gap-3 animate-in fade-in shadow-xl hover:bg-white/10 transition-all">
                        <div className="w-full min-h-[82px] rounded-xl bg-black/30 border border-white/5 flex items-center justify-center p-2 overflow-hidden">
                          <ChatBubbleFrame imageUrl={bubble.imageUrl || ''} config={bubble.bubbleConfig || null}>
                            <span className="text-[10px] font-bold whitespace-nowrap">{t("مرحباً", "Hello")}</span>
                          </ChatBubbleFrame>
                        </div>
                        <div className="w-full space-y-2">
                          <div className="text-center">
                            <span className="text-[12px] font-black text-white truncate w-full block">{t(bubble.name)}</span>
                            <span className="text-[8px] font-black text-white/30 uppercase tracking-widest">{(bubble.durationDays || 7) + " " + t("أيام", "days")}</span>
                          </div>
                          <div className="flex items-center gap-1.5 h-7 w-full">
                            <div className="flex-1 h-full flex items-center justify-center gap-1">
                              <span className="text-[10px] font-black text-yellow-500">{(bubble.price || 0).toLocaleString('en-US')}</span>
                              <i className="fas fa-coins text-[7px] text-yellow-500"></i>
                            </div>
                            <button
                              onClick={() => setPurchaseModalItem({ ...bubble, type: 'chatBubble' })}
                              className="px-3 h-full bg-purple-500/15 text-purple-300 rounded-lg text-[8px] font-black active:scale-95 border border-purple-500/25 transition-all"
                            >
                              {t("شراء", "Buy")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {storeTab === 'backgrounds' && (
              <>
                {storeItems.backgrounds.length === 0 ? (
                  <div className="w-full flex flex-col items-center justify-center py-24 opacity-30 animate-in fade-in zoom-in duration-500">
                    <i className="fas fa-box-open text-6xl mb-4 text-white/20"></i>
                    <p className="text-sm font-black text-white/60 uppercase tracking-widest">{t("لا يوجد شيء هنا", "Nothing here yet")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    {storeItems.backgrounds.map(bg => (
                      <div key={bg.id} className="bg-white/5 border border-white/10 rounded-3xl p-3 flex flex-col gap-3 animate-in fade-in shadow-xl hover:bg-white/10 transition-all relative overflow-hidden group">
                        <div className="w-full aspect-[9/16] rounded-2xl overflow-hidden bg-black/40 border border-white/5 shadow-inner relative">
                          {isVideoUrl(bg.imageUrl || '') ? (
                            <video src={bg.imageUrl} autoPlay loop muted playsInline className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                          ) : (
                            <img src={bg.imageUrl} className="w-full h-full object-cover transition-transform group-hover:scale-110" alt="preview" />
                          )}
                        </div>
                        <div className="flex flex-col items-center gap-2">
                          <div className="text-center">
                            <span className="text-[12px] font-black text-white truncate w-full block">{t(bg.name)}</span>
                            <span className="text-[8px] font-black text-white/30 uppercase tracking-widest">{(bg.durationDays || 7) + " " + t("أيام", "days")}</span>
                          </div>
                          
                          <div className="flex items-center justify-center gap-1.5">
                            <span className="text-[11px] font-black text-yellow-500">{(bg.price || 0).toLocaleString('en-US')}</span>
                            <i className="fas fa-coins text-[8px] text-yellow-500"></i>
                          </div>

                          <button 
                            onClick={() => setPurchaseModalItem({...bg, type: 'background'})} 
                            className="w-full py-2.5 bg-purple-600/15 text-purple-300 rounded-xl text-[10px] font-black active:scale-95 border border-purple-500/25 transition-all"
                          >
                            {t("شراء", "Buy")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <div className="p-5 bg-[#1a0b2e] border-t border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full border border-white/10 overflow-hidden bg-slate-900 flex-shrink-0">
            {renderProfileMedia(userPhoto, "w-full h-full object-cover")}
          </div>
          <div className="flex items-center gap-1.5">
            <i className="fas fa-coins text-yellow-500 text-xs"></i>
            <span className="text-sm font-black text-white">{userCoins.toLocaleString('en-US')}</span>
          </div>
        </div>
        <button onClick={() => { onClose(); onOpenWallet(); }} className="bg-white/5 px-4 py-2 rounded-xl border border-white/10 text-[10px] font-black text-purple-400 active:scale-95">{t("شحن رصيد", "Recharge")}</button>
      </div>

      {previewEntryVideo && (
        <div 
          className="fixed inset-0 z-[700] bg-black flex animate-in fade-in duration-300 cursor-pointer"
          onClick={() => setPreviewEntryVideo(null)}
        >
          <video 
            src={previewEntryVideo} 
            autoPlay 
            loop 
            playsInline 
            className="w-full h-full object-cover pointer-events-none"
          />
        </div>
      )}

      {purchaseModalItem && (
        <div className="fixed inset-0 z-[600] bg-black/40 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-[#1a0b2e]/80 backdrop-blur-2xl w-full max-w-[320px] rounded-[2.5rem] border border-white/10 p-8 flex flex-col items-center gap-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-purple-600/20 to-transparent"></div>
            
            <h3 className="text-lg font-black text-white z-10">{t("تأكيد عملية الشراء", "Confirm Purchase")}</h3>
            
            <div className="w-full min-h-[120px] relative flex items-center justify-center z-10">
              {purchaseModalItem.type === 'chatBubble' ? (
                <div className="flex flex-col items-center gap-2 bg-black/30 p-3 rounded-2xl border border-white/10 w-full">
                  <ChatBubbleFrame imageUrl={purchaseModalItem.imageUrl || ''} config={purchaseModalItem.bubbleConfig || null}>
                    <span className="text-[11px] font-bold leading-snug block text-center">
                      {t("مرحباً بكم في الغرفة!", "Welcome to the room!")}
                    </span>
                  </ChatBubbleFrame>
                </div>
              ) : purchaseModalItem.imageUrl ? (
                <div className="w-32 h-32 relative flex items-center justify-center">
                  <div className="w-[70%] h-[70%] rounded-full overflow-hidden">
                    {renderProfileMedia(userPhoto, "w-full h-full object-cover")}
                  </div>
                  {isVideoUrl(purchaseModalItem.imageUrl || purchaseModalItem.videoUrl || '') ? (
                    <video src={purchaseModalItem.imageUrl || purchaseModalItem.videoUrl} autoPlay loop muted playsInline className="absolute inset-0 w-full h-full object-contain z-20 scale-125" />
                  ) : (
                    <img src={purchaseModalItem.imageUrl} className="absolute inset-0 w-full h-full object-contain z-20 scale-125" alt="item" />
                  )}
                </div>
              ) : (
                <div className="w-32 h-32 relative group">
                  <img src={purchaseModalItem.previewImage} className="w-full h-full rounded-2xl object-cover shadow-2xl" alt="item" />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center rounded-2xl">
                    <i className="fas fa-video text-white text-xl"></i>
                  </div>
                </div>
              )}
            </div>

            <div className="text-center z-10">
              <p className="text-base font-black text-white mb-1">{t(purchaseModalItem.name)}</p>
              <div className="flex flex-col items-center justify-center gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-yellow-500">{(purchaseModalItem.price || 0).toLocaleString('en-US')}</span>
                  <i className="fas fa-coins text-sm text-yellow-500"></i>
                </div>
                <span className="text-[10px] font-black text-white/40 uppercase tracking-widest">{t("المدة: ", "Duration: ") + (purchaseModalItem.durationDays || 7) + " " + t("أيام", "days")}</span>
              </div>
            </div>

            <div className="flex flex-col gap-3 w-full z-10">
              <button 
                onClick={confirmPurchase} 
                disabled={isPurchasing} 
                className="w-full bg-purple-600/20 backdrop-blur-md py-4 rounded-2xl font-black text-xs text-white shadow-xl active:scale-95 transition-all flex items-center justify-center gap-3 border border-purple-500/30 hover:bg-purple-600/30"
              >
                {isPurchasing ? <i className="fas fa-spinner animate-spin"></i> : <><i className="fas fa-check-circle text-purple-400"></i><span>{t("تأكيد وشراء الآن", "Confirm & Buy Now")}</span></>}
              </button>
              <button 
                onClick={() => setPurchaseModalItem(null)} 
                disabled={isPurchasing} 
                className="w-full bg-white/5 py-4 rounded-2xl font-black text-xs text-white/40 active:scale-95 transition-all border border-white/5"
              >
                {t("تراجع", "Cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSuccess && (
        <div className="fixed inset-0 z-[700] bg-black/40 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-300">
           <div 
             className="bg-[#1a0b2e]/90 backdrop-blur-2xl w-full max-w-[320px] rounded-[2.5rem] border border-white/10 p-10 flex flex-col items-center gap-6 shadow-2xl relative overflow-hidden text-center"
           >
              <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-purple-500/20 to-transparent"></div>
              
              <div className="w-20 h-20 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 z-10">
                <i className="fas fa-check-circle text-4xl"></i>
              </div>

              <div className="z-10 space-y-2">
                <h3 className="text-lg font-black text-white">{t("تم بنجاح!", "Completed Successfully!")}</h3>
                <p className="text-[11px] font-bold text-white/60 leading-relaxed">{successMsg}</p>
              </div>

              <button 
                onClick={() => setShowSuccess(false)}
                className="w-full py-4 bg-purple-600/20 text-purple-300 font-black text-xs rounded-2xl border border-purple-500/30 active:scale-95 transition-all z-10"
              >
                {t("رائع", "Awesome")}
              </button>
           </div>
        </div>
      )}
      
      {actionToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[800] px-4 py-2.5 rounded-2xl border backdrop-blur-xl shadow-2xl text-[11px] font-black flex items-center gap-2 whitespace-nowrap animate-in fade-in slide-in-from-bottom duration-200 pointer-events-none"
          style={{
            backgroundColor: actionToast.kind === 'success' ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.22)',
            borderColor: actionToast.kind === 'success' ? 'rgba(52, 211, 153, 0.4)' : 'rgba(248, 113, 113, 0.4)',
            color: actionToast.kind === 'success' ? '#a7f3d0' : '#fecaca',
          }}
        >
          <i className={`fas ${actionToast.kind === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}`}></i>
          <span>{actionToast.text}</span>
        </div>
      )}

      <style>{`
        @keyframes frame-slow {
          0%, 100% { transform: scale(1.1) rotate(0deg); }
          50% { transform: scale(1.15) rotate(1deg); }
        }
        .animate-frame-slow { animation: frame-slow 3s ease-in-out infinite; }
      `}</style>
    </div>
  );
};

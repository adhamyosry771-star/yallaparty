
import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, query, where, getDocs, doc, updateDoc, increment, addDoc, serverTimestamp, onSnapshot, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { useLanguage } from '../LanguageContext';

const isVideoUrl = (url?: string | null) => {
  if (!url) return false;
  return url.match(/\.(mp4|webm|ogg|mov)$/) !== null || url.includes('video');
};

interface AgencyManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AgencyRowProps {
  agency: any;
  onToggle: (uid: string, status: boolean) => void;
  onRecharge: (uid: string, name: string, amount: string) => Promise<void>;
  onWithdraw: (uid: string, name: string, amount: string) => Promise<void>;
  isProcessing: boolean;
  confirmToggle: any;
  setConfirmToggle: (val: any) => void;
}

const AgencyRow: React.FC<AgencyRowProps> = ({ agency, onToggle, onRecharge, onWithdraw, isProcessing, confirmToggle, setConfirmToggle }) => {
  const { t } = useLanguage();
  const [localAmount, setLocalAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [actionType, setActionType] = useState<'charge' | 'withdraw' | null>(null);

  const handleAction = async (type: 'charge' | 'withdraw') => {
    if (!localAmount) return;
    setLoading(true);
    setActionType(type);
    try {
      if (type === 'charge') {
        await onRecharge(agency.uid, agency.displayName, localAmount);
      } else {
        await onWithdraw(agency.uid, agency.displayName, localAmount);
      }
      setLocalAmount('');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setActionType(null);
    }
  };

  return (
    <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 space-y-2.5">
      {/* Agent Info & Revoke Row */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <img
            src={agency.animatedAvatar || agency.photoURL || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a0b2e'/><circle cx='50' cy='35' r='20' fill='%23ffffff' fill-opacity='0.3'/><path d='M25 80c0-15 10-25 25-25s25 10 25 25' fill='%23ffffff' fill-opacity='0.3'/></svg>"}
            className="w-9 h-9 rounded-xl object-cover border border-white/10 shrink-0"
            alt=""
            decoding="async"
          />
          <div className="min-w-0 flex-1">
            <h4 className="text-white font-black text-xs truncate leading-tight">
              {agency.displayName}
            </h4>
            <div className="flex items-center gap-1 mt-0.5 text-[10px] font-bold text-white/55 truncate">
              <i className="fas fa-coins text-[9px] text-yellow-400 shrink-0"></i>
              <span className="truncate tabular-nums" dir="ltr">
                {(agency.agencyBalance || 0).toLocaleString('en-US')}
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {confirmToggle?.uid === agency.uid ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggle(agency.uid, true)}
                className="text-[10px] bg-red-500 hover:bg-red-600 text-white px-2.5 py-1.5 rounded-lg font-black whitespace-nowrap active:scale-95 transition-all"
              >
                {t("تأكيد", "Confirm")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmToggle(null)}
                className="text-[10px] bg-white/10 hover:bg-white/15 text-white/85 px-2.5 py-1.5 rounded-lg font-black whitespace-nowrap active:scale-95 transition-all"
              >
                {t("تراجع", "Cancel")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmToggle({ uid: agency.uid, status: true })}
              disabled={isProcessing}
              className="text-[10px] text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 font-black px-2.5 py-1.5 rounded-lg whitespace-nowrap active:scale-95 transition-all disabled:opacity-30"
            >
              {t("سحب الوكالة", "Revoke")}
            </button>
          )}
        </div>
      </div>

      {/* Amount Input */}
      <input
        type="number"
        inputMode="numeric"
        value={localAmount}
        placeholder={t("ادخل المبلغ...", "Enter amount...")}
        className="w-full h-9 bg-black/30 border border-white/10 rounded-xl px-3 text-[11px] text-white placeholder:text-white/30 outline-none focus:border-indigo-400/50 font-bold transition-colors"
        onChange={(e) => setLocalAmount(e.target.value)}
      />

      {/* Action Buttons Grid (Never overlaps) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleAction('charge')}
          disabled={isProcessing || (loading && actionType === 'withdraw') || !localAmount}
          className="h-8 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded-xl text-[10.5px] font-black active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          {loading && actionType === 'charge' ? (
            <i className="fas fa-spinner animate-spin text-[10px]"></i>
          ) : (
            <i className="fas fa-plus text-[9px]"></i>
          )}
          <span>{t("شحن", "Recharge")}</span>
        </button>
        <button
          type="button"
          onClick={() => handleAction('withdraw')}
          disabled={isProcessing || (loading && actionType === 'charge') || !localAmount}
          className="h-8 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-xl text-[10.5px] font-black active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          {loading && actionType === 'withdraw' ? (
            <i className="fas fa-spinner animate-spin text-[10px]"></i>
          ) : (
            <i className="fas fa-minus text-[9px]"></i>
          )}
          <span>{t("سحب رصيد", "Withdraw")}</span>
        </button>
      </div>
    </div>
  );
};

export const AgencyManagementModal: React.FC<AgencyManagementModalProps> = ({ isOpen, onClose }) => {
  const { language: currentLang, t } = useLanguage();
  const [searchId, setSearchId] = useState('');
  const [searching, setSearching] = useState(false);
  const [foundUser, setFoundUser] = useState<any>(null);
  const [agencies, setAgencies] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<{uid: string, status: boolean} | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const q = query(collection(db, "users"), where("isAgency", "==", true));
    const unsub = onSnapshot(q, (snap) => {
      setAgencies(snap.docs.map(doc => ({ uid: doc.id, ...doc.data() })));
    });
    return unsub;
  }, [isOpen]);

  const handleSearch = async () => {
    if (!searchId.trim()) return;
    setSearching(true);
    setFoundUser(null);
    try {
      const q = query(collection(db, "users"), where("customId", "==", searchId.trim()));
      const snap = await getDocs(q);
      if (snap.empty) {
        alert(t("لم يتم العثور على مستخدم بهذا الـ ID", "No user found with this ID"));
      } else {
        setFoundUser({ uid: snap.docs[0].id, ...snap.docs[0].data() });
      }
    } catch (e) {
      alert(t("خطأ في البحث", "Error searching user"));
    } finally {
      setSearching(false);
    }
  };

  const toggleAgency = async (uid: string, currentStatus: any) => {
    const isCurrentlyAgency = !!currentStatus;
    setIsProcessing(true);
    try {
      await updateDoc(doc(db, "users", uid), {
        isAgency: !isCurrentlyAgency,
        agencyBalance: !isCurrentlyAgency ? 250000000 : increment(0)
      });
      
      if (!isCurrentlyAgency) {
        await addDoc(collection(db, "users", uid, "systemNotifications"), {
          title: "وكالة الشحن",
          desc: "تهانينا حصلت على نظام شحن للمستخدمين اصبحت الان وكيل شحن معتمد لدينا وحصلت على رصيد ترحيبي 250,000,000 ذهب",
          icon: 'fa-building-shield',
          type: 'agency_onboarding',
          createdAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, "users", uid, "systemNotifications"), {
          title: "سحب الوكالة",
          desc: "نأسف لإبلاغك بأنه تم سحب صلاحيات وكالة الشحن من حسابك الرسمي",
          icon: 'fa-user-slash',
          type: 'agency_revoked',
          createdAt: serverTimestamp()
        });
      }

      if (foundUser && foundUser.uid === uid) {
        setFoundUser({ ...foundUser, isAgency: !isCurrentlyAgency });
      }
      setConfirmToggle(null);
    } catch (e: any) {
      console.error("Toggle Agency Error:", e);
      alert(`${t("فشلت العملية:", "Operation failed:")} ${e.message || t("خطأ غير معروف", "Unknown error")}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const addBalance = async (uid: string, name: string, inputAmount: string) => {
    const val = parseInt(inputAmount);
    if (isNaN(val) || val <= 0) {
      alert(t("ادخل مبلغ صحيح", "Enter a valid amount"));
      throw new Error("Invalid amount");
    }
    
    setIsProcessing(true);
    try {
      await updateDoc(doc(db, "users", uid), {
        agencyBalance: increment(val)
      });
      
      // Log transaction
      await addDoc(collection(db, "agencyTransactions"), {
        type: 'admin_to_agency',
        adminEmail: 'admin@yalla.com',
        targetUid: uid,
        targetName: name,
        amount: val,
        createdAt: serverTimestamp()
      });

      // Add notification for the agent
      await addDoc(collection(db, "users", uid, "systemNotifications"), {
        title: t("شحن محفظة الوكالة", "Agency Wallet Recharge"),
        desc: `${t("تم إضافة", "Added")} ${val.toLocaleString('en-US')} ${t("رصيد في محفظة الوكالة الخاصة بك من قبل الإدارة", "balance in your agency wallet by the administration")}`,
        icon: 'fa-vault',
        type: 'agency_recharge',
        createdAt: serverTimestamp()
      });

      // No alert here, success is visible by the updated balance in the list (onSnapshot)
    } catch (e: any) {
      alert(`${t("فشل شحن الرصيد:", "Failed to recharge balance:")} ${e.message}`);
      throw e;
    } finally {
      setIsProcessing(false);
    }
  };

  const withdrawBalance = async (uid: string, name: string, inputAmount: string) => {
    const val = parseInt(inputAmount);
    if (isNaN(val) || val <= 0) {
      alert(t("ادخل مبلغ صحيح", "Enter a valid amount"));
      throw new Error("Invalid amount");
    }
    
    setIsProcessing(true);
    try {
      const agencyRef = doc(db, "users", uid);
      const snap = await getDoc(agencyRef);
      const currentBalance = snap.data()?.agencyBalance || 0;
      
      if (currentBalance < val) {
        alert(t("رصيد الوكيل غير كافٍ للسحب", "Insufficient agent balance for withdrawal"));
        throw new Error("Insufficient balance");
      }

      await updateDoc(agencyRef, {
        agencyBalance: increment(-val)
      });
      
      // Log transaction
      await addDoc(collection(db, "agencyTransactions"), {
        type: 'admin_withdraw_agency',
        adminEmail: 'admin@yalla.com',
        targetUid: uid,
        targetName: name,
        amount: val,
        createdAt: serverTimestamp()
      });

      // Add notification for the agent
      await addDoc(collection(db, "users", uid, "systemNotifications"), {
        title: t("سحب من محفظة الوكالة", "Withdrawal from Agency Wallet"),
        desc: `${t("تم سحب", "Withdrew")} ${val.toLocaleString('en-US')} ${t("رصيد من محفظة الوكالة الخاصة بك من قبل الإدارة", "balance from your agency wallet by the administration")}`,
        icon: 'fa-money-bill-transfer',
        type: 'agency_withdrawal',
        createdAt: serverTimestamp()
      });

    } catch (e: any) {
      if (e.message !== "Insufficient balance") {
        alert(`${t("فشل سحب الرصيد:", "Failed to withdraw balance:")} ${e.message}`);
      }
      throw e;
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[600] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
      dir={currentLang === 'ar' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="bg-[#1a0b2e] w-full max-w-[400px] max-h-[82vh] rounded-3xl border border-white/10 flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header */}
        <div className="px-4 py-3 border-b border-white/10 flex justify-between items-center bg-white/[0.03] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-400/20 flex items-center justify-center text-indigo-300 shrink-0">
              <i className="fas fa-building-shield text-sm"></i>
            </div>
            <h3 className="text-sm font-black text-white truncate">
              {t("إدارة الوكالات", "Agency Management")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 flex items-center justify-center border border-white/10 active:scale-90 transition-all shrink-0"
          >
            <i className="fas fa-times text-xs"></i>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 scrollbar-hide">
          {/* Add New Agency Section */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-3 space-y-2.5">
            <label className="text-[10px] font-black text-indigo-300 flex items-center gap-1.5">
              <i className="fas fa-user-plus text-[9px]"></i>
              {t("إضافة وكيل جديد", "Add New Agency Agent")}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchId}
                onChange={e => {
                  setSearchId(e.target.value);
                  if (!e.target.value.trim()) setFoundUser(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearch();
                }}
                placeholder={t("ادخل ID المستخدم...", "Enter User ID...")}
                className="flex-1 min-w-0 h-9 bg-black/30 border border-white/10 rounded-xl px-3 text-[11px] text-white placeholder:text-white/30 outline-none focus:border-indigo-400/50 transition-colors font-bold"
              />
              <button
                type="button"
                onClick={handleSearch}
                disabled={searching || !searchId.trim()}
                className="h-9 px-4 shrink-0 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-white font-black text-[11px] active:scale-95 transition-all disabled:opacity-40 whitespace-nowrap"
              >
                {searching ? <i className="fas fa-spinner animate-spin"></i> : t("بحث", "Search")}
              </button>
            </div>

            {foundUser && (
              <div className="bg-black/25 border border-white/10 rounded-xl p-2.5 space-y-2.5 animate-in fade-in duration-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/10 shrink-0 bg-black/20">
                    {foundUser.animatedAvatar ? (
                      isVideoUrl(foundUser.animatedAvatar) ? (
                        <video src={foundUser.animatedAvatar} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                      ) : (
                        <img src={foundUser.animatedAvatar} className="w-full h-full object-cover" alt="" decoding="async" />
                      )
                    ) : (
                      <img
                        src={foundUser.photoURL || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231a0b2e'/><circle cx='50' cy='35' r='20' fill='%23ffffff' fill-opacity='0.3'/><path d='M25 80c0-15 10-25 25-25s25 10 25 25' fill='%23ffffff' fill-opacity='0.3'/></svg>"}
                        className="w-full h-full object-cover"
                        alt=""
                        decoding="async"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-white font-black text-xs truncate leading-tight">
                      {foundUser.displayName}
                    </h4>
                    <p className="text-[10px] text-white/45 font-bold mt-0.5 truncate" dir="ltr">
                      ID: {foundUser.customId}
                    </p>
                  </div>
                </div>

                {confirmToggle?.uid === foundUser.uid ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => toggleAgency(foundUser.uid, foundUser.isAgency)}
                      disabled={isProcessing}
                      className="h-8 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[10.5px] font-black active:scale-95 transition-all disabled:opacity-50"
                    >
                      {isProcessing ? <i className="fas fa-spinner animate-spin"></i> : t("تأكيد", "Confirm")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmToggle(null)}
                      className="h-8 bg-white/10 hover:bg-white/15 text-white rounded-xl text-[10.5px] font-black active:scale-95 transition-all"
                    >
                      {t("إلغاء", "Cancel")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmToggle({ uid: foundUser.uid, status: foundUser.isAgency })}
                    disabled={isProcessing}
                    className={`w-full h-8 rounded-xl text-[10.5px] font-black active:scale-95 transition-all ${
                      isProcessing ? 'opacity-50 grayscale' : ''
                    } ${
                      foundUser.isAgency
                        ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    }`}
                  >
                    {foundUser.isAgency ? t("سحب الوكالة", "Revoke Agency") : t("تعيين كوكيل", "Appoint Agent")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Current Agencies List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-[10.5px] font-black text-indigo-300">
                {t("الوكلاء الحاليين", "Current Agency Agents")}
              </h4>
              <span className="text-[10px] font-black text-indigo-200 bg-indigo-500/20 border border-indigo-400/20 px-2 py-0.5 rounded-full tabular-nums">
                {agencies.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {agencies.length === 0 ? (
                <div className="text-center py-8 text-white/30 text-[11px] font-bold bg-white/[0.03] rounded-2xl border border-white/10 border-dashed">
                  {t("لا يوجد وكلاء حاليين", "No current agency agents")}
                </div>
              ) : (
                agencies.map((agency) => (
                  <AgencyRow
                    key={agency.uid}
                    agency={agency}
                    onToggle={toggleAgency}
                    onRecharge={addBalance}
                    onWithdraw={withdrawBalance}
                    isProcessing={isProcessing}
                    confirmToggle={confirmToggle}
                    setConfirmToggle={setConfirmToggle}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

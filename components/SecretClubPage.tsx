import React from 'react';
import { Room } from '../types';
import { RoomCard } from './RoomCard';
import { useLanguage } from '../LanguageContext';

interface SecretClubPageProps {
  onBack: () => void;
  userData: any;
  rooms: Room[];
  onRoomClick: (room: Room) => void;
  onCreateRoomClick: () => void;
  designSettings?: any;
}

export const SecretClubPage: React.FC<SecretClubPageProps> = ({
  onBack,
  userData,
  rooms,
  onRoomClick,
  onCreateRoomClick,
  designSettings
}) => {
  const { language, t } = useLanguage();

  // Strictly filter only Secret Club rooms
  const secretRooms = rooms.filter(r => !!r.isSecretClub);

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-[#0d051a] text-white select-none pb-20 animate-in fade-in duration-300" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Top Exclusive Header */}
      <header className="px-4 py-3.5 flex justify-between items-center sticky top-0 z-30 bg-[#0d051a]/90 backdrop-blur-xl border-b border-amber-500/20 shadow-lg">
        <div className="flex items-center gap-2.5">
          <button 
            onClick={onBack}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white/80 active:scale-90 transition-all"
            title={t("رجوع", "Back")}
          >
            <i className={`fas ${language === 'ar' ? 'fa-arrow-right' : 'fa-arrow-left'} text-xs`}></i>
          </button>
          
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500/20 to-purple-600/30 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.2)]">
              <i className="fas fa-user-secret text-sm"></i>
            </div>
            <div>
              <h1 className="text-sm font-black tracking-tight bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 bg-clip-text text-transparent flex items-center gap-1.5">
                <span>{t("النادي السري", "Secret Club")}</span>
                <span className="text-[8px] px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold uppercase tracking-wider">VIP</span>
              </h1>
              <p className="text-[9px] text-white/40 font-bold">
                {t("الغرف الصوتية المشفرة والخاصة", "Encrypted & Private Voice Rooms")}
              </p>
            </div>
          </div>
        </div>

        <button 
          onClick={onBack}
          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-[10px] font-black transition-all flex items-center gap-1.5 active:scale-95"
        >
          <i className="fas fa-sign-out-alt text-[9px] text-rose-400"></i>
          <span>{t("خروج", "Exit")}</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Exclusive VIP Lounge Banner */}
        <div className="relative rounded-3xl overflow-hidden border border-amber-500/30 bg-gradient-to-br from-[#1a0b2e]/90 via-[#260f3d]/70 to-[#0a0314]/90 p-5 shadow-2xl backdrop-blur-xl">
          <div className="absolute top-0 right-0 w-40 h-40 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-600/15 rounded-full blur-2xl pointer-events-none"></div>

          <div className="relative z-10 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase tracking-widest text-amber-400/90 flex items-center gap-1 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
                <i className="fas fa-shield-alt text-[8px]"></i>
                <span>{t("منطقة كبار الشخصيات", "VIP Exclusive Zone")}</span>
              </span>
              <span className="text-[10px] font-black text-white/40 font-mono">
                ID: {userData?.customId || userData?.uid?.substring(0, 8)}
              </span>
            </div>

            <div>
              <h2 className="text-base font-black text-white mb-1">
                {t("مرحباً بك في النادي السري", "Welcome to the Secret Club")}
              </h2>
              <p className="text-[11px] text-white/60 leading-relaxed font-bold">
                {t(
                  "الغرف الصوتية هنا خاصة تماماً ولا تظهر إطلاقاً في الصفحة الرئيسية لأي مستخدم آخر. استمتع بأعلى درجات الخصوصية.",
                  "Voice rooms here are completely private and never appear on the home page for regular users. Enjoy ultimate privacy."
                )}
              </p>
            </div>

            {/* Quick Action Button to Create Secret Room */}
            <button
              onClick={onCreateRoomClick}
              className="mt-1 w-full bg-gradient-to-r from-amber-500 via-amber-600 to-purple-600 hover:from-amber-400 hover:to-purple-500 text-white text-xs font-black py-3 rounded-2xl border border-amber-400/30 shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <i className="fas fa-plus text-xs"></i>
              <span>{t("إنشاء غرفة سرية جديدة", "Create New Secret Room")}</span>
            </button>
          </div>
        </div>

        {/* Secret Rooms Section */}
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-black text-white flex items-center gap-2">
              <i className="fas fa-headphones text-amber-400 text-[10px]"></i>
              <span>{t("الغرف السرية المتاحة", "Available Secret Rooms")}</span>
            </h3>
            <span className="text-[10px] font-black text-amber-400/80 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-lg">
              {secretRooms.length} {t("غرفة", "rooms")}
            </span>
          </div>

          {secretRooms.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {secretRooms.map(room => (
                <div key={room.id} className="relative group">
                  <div className="absolute -top-1.5 -right-1.5 z-20 bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-[7.5px] font-black px-1.5 py-0.5 rounded-full shadow-md flex items-center gap-1 border border-black/20">
                    <i className="fas fa-user-secret text-[7px]"></i>
                    <span>سري</span>
                  </div>
                  <RoomCard 
                    room={room} 
                    design={designSettings} 
                    onClick={onRoomClick} 
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="py-14 px-6 rounded-3xl border border-white/5 bg-white/2 backdrop-blur-sm text-center flex flex-col items-center justify-center gap-3">
              <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400/50 shadow-inner">
                <i className="fas fa-user-secret text-2xl"></i>
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-black text-white/90">
                  {t("لا توجد غرف سرية نشطة حالياً", "No active secret rooms right now")}
                </h4>
                <p className="text-[11px] text-white/40 font-bold max-w-[240px] mx-auto leading-relaxed">
                  {t(
                    "كن أول من يُنشئ غرفة خاصة في النادي السري ويستقبل أصدقائه في مساحة حصرية!",
                    "Be the first to create a private room in the Secret Club and host friends in an exclusive space!"
                  )}
                </p>
              </div>
              <button 
                onClick={onCreateRoomClick}
                className="mt-2 px-5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-black active:scale-95 transition-all flex items-center gap-2"
              >
                <i className="fas fa-plus text-[10px]"></i>
                <span>{t("إطلاق غرفة سرية الآن", "Launch Secret Room Now")}</span>
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

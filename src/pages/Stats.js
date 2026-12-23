import React, { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useUser } from "../context/userContext";
import Animate from "../Components/Animate";
import { formatCompact, formatNumber, getLevelProgress } from "../utils/gameLogic";
import coinSmall from "../images/coinsmall.png";

const HeartIcon = ({ filled }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="30" height="30" stroke={filled ? "none" : "gray"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <defs>
      <linearGradient id="heartGradient" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style={{ stopColor: "#ff4e50", stopOpacity: 1 }} />
        <stop offset="100%" style={{ stopColor: "#f00000", stopOpacity: 1 }} />
      </linearGradient>
    </defs>
    <path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      fill={filled ? "url(#heartGradient)" : "none"}
    />
  </svg>
);

const StatCard = ({ label, value, hint }) => (
  <div className="bg-cards border-[1px] border-borders rounded-[10px] p-4 flex flex-col">
    <span className="text-[#9a96a6] text-[13px]">{label}</span>
    <span className="text-white text-[22px] font-bold">{value}</span>
    {hint && <span className="text-[#9a96a6] text-[11px]">{hint}</span>}
  </div>
);

// Community and personal statistics. Replaces the old "Airdrop" screen, which
// promised a token and prize draws that do not exist.
const Stats = () => {
  const { id, isFavorited, setIsFavorited, favouriteCounts, setFavouriteCounts, users, totalCount, balance, refBonus, tapBalance, level, referrals } = useUser();
  const [liked, setLiked] = useState(isFavorited);
  const [saving, setSaving] = useState(false);

  useEffect(() => setLiked(isFavorited), [isFavorited]);

  const toggleLike = async () => {
    if (!id || saving) return;
    const next = !liked;
    setSaving(true);
    setLiked(next);
    setFavouriteCounts((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      await updateDoc(doc(db, "telegramUsers", id), { favorite: next });
      setIsFavorited(next);
    } catch (error) {
      console.error("Failed to update like:", error);
      setLiked(!next);
      setFavouriteCounts((c) => Math.max(0, c + (next ? -1 : 1)));
    } finally {
      setSaving(false);
    }
  };

  // Keep the counter honest if the server count is briefly behind.
  useEffect(() => {
    if (liked && favouriteCounts === 0) setFavouriteCounts(1);
  }, [liked, favouriteCounts, setFavouriteCounts]);

  return (
    <Animate>
      <div className="h-screen overflow-y-auto flex flex-col pb-[140px]">
        <div className="flex-1 flex flex-col px-6 max-w-[728px] mx-auto w-full space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-white text-[28px] font-bold">Stats</h1>
            <button onClick={toggleLike} disabled={saving} className="flex items-center space-x-2" aria-label={liked ? "Unlike BIRR" : "Like BIRR"}>
              <HeartIcon filled={liked} />
              <span className="text-[#3CA4EB] font-medium">{formatNumber(favouriteCounts)} likes</span>
            </button>
          </div>

          <section className="space-y-2">
            <h2 className="text-[#9d99a9] text-[16px] font-medium">Community</h2>
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Players" value={formatNumber(users)} />
              <StatCard label="Points mined" value={formatCompact(totalCount)} hint="All players, all time" />
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-[#9d99a9] text-[16px] font-medium">You</h2>
            <div className="bg-cards border-[1px] border-borders rounded-[10px] p-4 flex items-center space-x-3">
              <img src={coinSmall} className="w-[40px]" alt="" />
              <div className="flex flex-col">
                <span className="text-[#9a96a6] text-[13px]">Balance (incl. referral bonus)</span>
                <span className="text-white text-[24px] font-bold">{formatNumber(balance + refBonus)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Earned by tapping" value={formatCompact(tapBalance)} />
              <StatCard label="Friends invited" value={formatNumber(referrals.length)} hint={`+${formatCompact(refBonus)} bonus`} />
            </div>
            <div className="bg-cards border-[1px] border-borders rounded-[10px] p-4">
              <div className="flex items-center justify-between pb-2">
                <span className="flex items-center space-x-2">
                  <img src={level.imgUrl} className="w-[28px]" alt="" />
                  <span className="text-white font-semibold">{level.name} league</span>
                </span>
                <span className="text-[#9a96a6] text-[13px]">{Math.round(getLevelProgress(tapBalance))}% to next</span>
              </div>
              <div className="flex w-full p-[4px] items-center bg-energybar rounded-[10px] border-[1px] border-borders">
                <div className="h-[8px] rounded-[8px] bg-btn" style={{ width: `${getLevelProgress(tapBalance)}%` }} />
              </div>
            </div>
          </section>

          <section className="bg-[#323B4F] rounded-[10px] p-4 space-y-1">
            <h2 className="text-white font-semibold">About BIRR points</h2>
            <p className="text-white/70 text-[14px]">
              BIRR points are in-game points for leagues, boosts and leaderboards. They are not a cryptocurrency or token,
              cannot be bought, sold or withdrawn, and have no monetary value.
            </p>
          </section>
        </div>
      </div>
    </Animate>
  );
};

export default Stats;

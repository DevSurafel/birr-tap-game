import React, { useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import { MdOutlineKeyboardArrowRight } from "react-icons/md";
import Animate from "../Components/Animate";
import Spinner from "../Components/Spinner";
import Levels from "../Components/Levels";
import { useUser } from "../context/userContext";
import { avatarColor, formatCompact, formatNumber, initials } from "../utils/gameLogic";
import goldMedal from "../images/gold-medal.png";
import silverMedal from "../images/silver-medal.png";
import bronzeMedal from "../images/bronze-medal.png";
import coinSmall from "../images/coinsmall.png";

const MEDALS = { 1: goldMedal, 2: silverMedal, 3: bronzeMedal };

const Ref = () => {
  const { id, balance, level, refBonus, referrals = [], users, allUsersData = [], loading } = useUser();
  const [showLevels, setShowLevels] = useState(false);
  const [activeIndex, setActiveIndex] = useState(1);

  // allUsersData is already the top players ordered by balance (see userContext).
  const leaderboard = useMemo(
    () =>
      [...allUsersData]
        .sort((a, b) => (b.balance || 0) - (a.balance || 0))
        .map((user, index) => ({
          rank: index + 1,
          userId: user.userId,
          name: user.username || "Unknown",
          balance: user.balance || 0,
          imageUrl: user.level?.imgUrl,
        })),
    [allUsersData]
  );

  const myRank = leaderboard.find((row) => String(row.userId) === String(id));

  if (loading) return <Spinner />;

  return (
    <Animate>
      <Levels showLevels={showLevels} setShowLevels={setShowLevels} />
      <div className="flex-col justify-center w-full px-5 space-y-3">
        <div className="fixed top-0 left-0 right-0 px-5 pt-8">
          <div className="relative flex items-center justify-center space-x-2">
            <img src={coinSmall} className="w-[50px] h-[50px]" alt="" />
            <h1 className="text-[#fff] text-[42px] font-extrabold">{formatNumber(balance + refBonus)}</h1>
          </div>

          <button onClick={() => setShowLevels(true)} className="w-full flex ml-[6px] space-x-1 items-center justify-center">
            <img src={level?.imgUrl} className="w-[25px] relative" alt="" />
            <h2 className="text-[#9d99a9] text-[20px] font-medium">{level?.name}</h2>
            <MdOutlineKeyboardArrowRight className="w-[20px] h-[20px] text-[#9d99a9] mt-[2px]" />
          </button>

          <div className="bg-borders w-full px-5 h-[1px] !mt-5 !mb-5"></div>

          <div className="w-full border-[1px] border-borders rounded-[10px] p-1 flex items-center">
            {["Leaderboard", "Referrals"].map((tab, index) => (
              <button
                key={tab}
                onClick={() => setActiveIndex(index + 1)}
                className={`${activeIndex === index + 1 ? "bg-cards" : ""} rounded-[6px] py-[12px] px-3 w-[50%] flex justify-center text-center items-center`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="!mt-[204px] w-full h-[60vh] flex flex-col overflow-y-auto pb-[100px]">
          {/* Leaderboard */}
          <div className={`${activeIndex === 1 ? "flex" : "hidden"} alltaskscontainer flex-col w-full space-y-2`}>
            <div className="w-full flex justify-between items-center">
              <p className="text-white font-bold">{formatNumber(users)} players</p>
              <p className="text-[#9a96a6] text-[14px]">
                {myRank ? `You are #${myRank.rank}` : `Top ${leaderboard.length}`}
              </p>
            </div>

            <div className="space-y-2">
              {leaderboard.map((item) => (
                <div
                  key={item.userId || item.rank}
                  className={`flex justify-between items-center p-3 rounded-lg ${
                    myRank && item.rank === myRank.rank ? "bg-[#2a3a66] border-[1px] border-[#5078e0]" : "bg-[#1F2942]"
                  }`}
                >
                  <div className="flex items-center space-x-4">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-[13px]"
                      style={{ backgroundColor: avatarColor(item.name) }}
                    >
                      {initials(item.name)}
                    </div>
                    <div>
                      <p className="text-white text-sm font-semibold">
                        #{item.rank} {item.name}
                      </p>
                      <div className="flex items-center space-x-1">
                        <img src={coinSmall} className="w-[20px] h-[20px]" alt="" />
                        <span className="font-medium">{formatCompact(item.balance)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    {MEDALS[item.rank] && <img src={MEDALS[item.rank]} alt={`Rank ${item.rank}`} className="w-4 h-6" />}
                    {item.imageUrl && <img src={item.imageUrl} className="w-[35px] h-[35px]" alt="" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Referrals */}
          <div className={`${activeIndex === 2 ? "flex" : "hidden"} alltaskscontainer flex-col w-full space-y-2`}>
            <h3 className="text-[22px] font-semibold ml-3 pb-[4px]">{referrals.length} referrals</h3>
            <p className="text-[#9a96a6] text-[14px] ml-3 pb-[12px]">You earn 10% of what your friends earn.</p>
            {referrals.length === 0 && (
              <div className="bg-cards rounded-[10px] p-[14px] text-[#9a96a6]">
                No friends yet. Use the Invite button on the Earn screen to share your link.
              </div>
            )}
            {referrals.map((user) => (
              <div key={user.userId} className="bg-cards rounded-[10px] p-[14px] flex flex-wrap justify-between items-center mt-1">
                <div className="flex flex-col flex-1 space-y-1">
                  <div className="text-[#fff] pl-1 text-[16px] font-semibold">{user.username}</div>
                  <div className="flex items-center space-x-1 text-[14px] text-[#e5e5e5]">
                    <img src={user.level?.imgUrl} alt="" className="w-[18px]" />
                    <span className="font-medium text-[#9a96a6]">{user.level?.name}</span>
                    <span className="bg-[#bdbdbd] w-[1px] h-[13px] mx-2"></span>
                    <img src={coinSmall} className="w-[20px]" alt="" />
                    <span className="font-normal text-[#ffffff] text-[15px]">{formatNumber(user.balance)}</span>
                  </div>
                </div>
                <div className="text-[#ffce68] font-semibold text-[14px]">+{formatNumber(Math.floor((user.balance || 0) * 0.1))}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <Outlet />
    </Animate>
  );
};

export default Ref;

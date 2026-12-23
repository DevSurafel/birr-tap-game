import React, { useEffect, useState } from 'react';
import { updateDoc, doc, increment, arrayUnion } from 'firebase/firestore';
import { db } from '../firebase';
import { useUser } from '../context/userContext';
import { IoCheckmarkCircle } from 'react-icons/io5';
import congratspic from "../images/celebrate.gif";
import Animate from '../Components/Animate';
import ref from "../images/ref.webp";
import { useDispatch } from "react-redux";
import { setTask } from '../features/taskSlice';

const friendsRewards = [
  { title: 'Invite 3 friends', referralsRequired: 3, bonusAward: 50000 },
  { title: 'Invite 5 friends', referralsRequired: 5, bonusAward: 150000 },
  { title: 'Invite 10 friends', referralsRequired: 10, bonusAward: 250000 },
  { title: 'Invite 15 friends', referralsRequired: 15, bonusAward: 400000 },
  { title: 'Invite 20 friends', referralsRequired: 20, bonusAward: 600000 },
  { title: 'Invite 25 friends', referralsRequired: 25, bonusAward: 800000 },
  { title: 'Invite 30 friends', referralsRequired: 30, bonusAward: 1000000 },
  { title: 'Invite 35 friends', referralsRequired: 35, bonusAward: 1250000 },
  { title: 'Invite 40 friends', referralsRequired: 40, bonusAward: 1500000 },
  { title: 'Invite 50 friends', referralsRequired: 50, bonusAward: 2000000 },
  { title: 'Invite 60 friends', referralsRequired: 60, bonusAward: 2500000 },
  { title: 'Invite 70 friends', referralsRequired: 70, bonusAward: 3000000 },
  { title: 'Invite 80 friends', referralsRequired: 80, bonusAward: 3500000 },
  { title: 'Invite 90 friends', referralsRequired: 90, bonusAward: 4000000 },
  { title: 'Invite 100 friends', referralsRequired: 100, bonusAward: 5000000 },
];





const ReferralRewards = ({ setNotify }) => {
  const { referrals, setBalance, id, claimedReferralRewards, setClaimedReferralRewards } = useUser();
  const [congrats, setCongrats] = useState(false);
  const dispatch = useDispatch();

  const handleClaim = async (reward) => {
    if (referrals.length >= reward.referralsRequired && !claimedReferralRewards.includes(reward.title)) {
      try {
        const userRef = doc(db, 'telegramUsers', id);
        await updateDoc(userRef, {
          balance: increment(reward.bonusAward),
          claimedReferralRewards: arrayUnion(reward.title),
        });
        setBalance((prev) => prev + reward.bonusAward);
        setClaimedReferralRewards([...claimedReferralRewards, reward.title]);

        setCongrats(true);
        setTimeout(() => setCongrats(false), 4000);
      } catch (error) {
        console.error('Error claiming referral reward:', error);
      }
    } else {
      console.error('Already Claimed');
    }
  };

  const formatNumberClaim = (num) => {
    return new Intl.NumberFormat().format(num).replace(/,/g, " ");
  };

  useEffect(() => {
    const claimable = friendsRewards.some(
      (reward) => referrals.length >= reward.referralsRequired && !claimedReferralRewards.includes(reward.title)
    );
    setNotify(claimable);
    if (claimable) dispatch(setTask(true));
  }, [referrals, claimedReferralRewards, setNotify, dispatch]);


  return (
    <Animate>
      <div className="w-full flex flex-col space-y-4">
        {friendsRewards
          .filter((reward) => !claimedReferralRewards.includes(reward.title))
          .map((reward) => {
            const progress = (referrals.length / reward.referralsRequired) * 100;
            const isClaimable = referrals.length >= reward.referralsRequired && !claimedReferralRewards.includes(reward.title);

            return (
              <div key={reward.title} className='bg-cards rounded-[10px] p-[14px] flex flex-wrap justify-between items-center'>
                <div className='flex flex-1 items-center space-x-1'>
                  <div>
                    <img src={ref} alt="bronze" className='w-[30px] h-[30px] ' />
                  </div>
                  <div className='flex flex-col space-y-1'>
                    <span className='font-semibold'>{reward.title}</span>
                    <div className='flex items-center space-x-1'>
                      <span className="w-[20px] h-[20px]">
                        <img src={require('../images/coinsmall.png')} className="w-full" alt="coin" />
                      </span>
                      <span className='font-medium'>{formatNumberClaim(reward.bonusAward)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    disabled={!isClaimable}
                    onClick={() => handleClaim(reward)}
                    className={` ${isClaimable ? 'bg-btn text-white' : "bg-btn2 text-[#fff6]"} relative rounded-[8px] font-semibold py-2 px-3`}>
                    {isClaimable ? 'Claim' : 'Claim'}
                  </button>
                </div>

                <div className='flex w-full mt-2 p-[4px] items-center bg-energybar rounded-[10px] border-[1px] border-borders'>
                  <div className={`h-[8px] rounded-[8px] ${progress >= 100 ? 'bg-btn' : 'bg-btn'}`} style={{ width: `${progress > 100 ? 100 : progress}%` }}>
                  </div>
                </div>
              </div>
            );
          })}
        
        {/* Congrats Image */}
        <div className="w-full absolute top-[-35px] left-0 right-0 flex justify-center z-20 pointer-events-none select-none">
          {congrats ? <img src={congratspic} alt="congrats" className="w-[80%]" /> : null}
        </div>
        
        {/* Success Notification */}
        <div className={`${congrats === true ? "visible bottom-6" : "invisible bottom-[-10px]"} z-[60] ease-in duration-300 w-full fixed left-0 right-0 px-4`}>
          <div className="w-full text-[#54d192] flex items-center space-x-2 px-4 bg-[#121620ef] h-[50px] rounded-[8px]">
            <IoCheckmarkCircle size={24} />
            <span className="font-medium">Good</span>
          </div>
        </div>
      </div>
    </Animate>
  );
};

export default ReferralRewards;

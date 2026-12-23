import React, { useState, useRef, useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import styled, { keyframes } from "styled-components";
import { MdOutlineKeyboardArrowRight } from "react-icons/md";
import { IoCheckmarkCircle, IoClose } from 'react-icons/io5';
import { db } from '../firebase';
import Animate from '../Components/Animate';
import Spinner from '../Components/Spinner';
import Levels from '../Components/Levels';
import { useUser } from '../context/userContext';
import { SERVER_VALIDATION, syncTaps } from '../utils/api';
import { createTapLimiter, formatNumber, getLevelProgress } from '../utils/gameLogic';
import flash from "../images/flash.webp";
import ref from '../images/ref.webp';
import coinSmall from '../images/coinsmall.png';
import coinBig from '../images/bcen.png';
import boostIcon from '../images/boost.webp';

const BOT_USERNAME = process.env.REACT_APP_BOT_USERNAME || "digital_birr_bot";
const MAX_TAPS_PER_SECOND = 15; // client-side autoclicker guard (server allows 20)
const SAVE_DEBOUNCE_MS = 1000; // save shortly after the player stops tapping
const SAVE_MAX_WAIT_MS = 5000; // ...and at least this often during long sessions
const TURBO_MULTIPLIER = 5;

const slideUp = keyframes`
  0% { opacity: 1; transform: translateY(0); }
  80% { opacity: 1; transform: translateY(-350px); }
  100% { opacity: 0; transform: translateY(-350px); }
`;

const SlideUpText = styled.div`
  position: absolute;
  animation: ${slideUp} 3s ease-out;
  font-size: 2.1em;
  color: #ffffffa6;
  font-weight: 600;
  left: ${({ x }) => x}px;
  top: ${({ y }) => y}px;
  pointer-events: none;
`;

const Container = styled.div`
  position: relative;
  display: inline-block;
  text-align: center;
  width: 100%;
  height: 100%;
`;

function triggerHapticFeedback() {
  const haptic = window.Telegram?.WebApp?.HapticFeedback;
  if (haptic) {
    haptic.impactOccurred('light');
  } else if ('vibrate' in navigator) {
    navigator.vibrate(30);
  }
}

const Plutos = () => {
  const imageRef = useRef(null);
  const [clicks, setClicks] = useState([]);
  const {
    referrals, balance, tapBalance, energy, battery, tapGuru, setIsRefilling, refillIntervalRef,
    refillEnergy, setEnergy, tapValue, setTapBalance, setBalance, refBonus, level, loading, id,
  } = useUser();
  const [copied, setCopied] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showInvitation, setShowInvitation] = useState(false);
  const [throttled, setThrottled] = useState(false);

  // Values accumulated between saves.
  const pendingTapsRef = useRef(0);
  const pendingTurboRef = useRef(false);
  const latestRef = useRef({ balance, tapBalance, energy });
  const debounceTimerRef = useRef(null);
  const firstPendingAtRef = useRef(0);
  const isSavingRef = useRef(false);
  const refillTimeoutRef = useRef(null);
  const tapLimiterRef = useRef(createTapLimiter(MAX_TAPS_PER_SECOND));

  useEffect(() => {
    latestRef.current = { balance, tapBalance, energy };
  }, [balance, tapBalance, energy]);

  const inviteLink = `https://t.me/${BOT_USERNAME}?start=r${id}`;

  const saveProgress = async () => {
    const telegramUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (!telegramUser || isSavingRef.current || pendingTapsRef.current === 0) return;

    const taps = pendingTapsRef.current;
    const turbo = pendingTurboRef.current;
    pendingTapsRef.current = 0;
    pendingTurboRef.current = false;
    firstPendingAtRef.current = 0;
    isSavingRef.current = true;

    try {
      if (SERVER_VALIDATION) {
        // The server decides how many taps count; adopt its numbers.
        const res = await syncTaps(taps, turbo);
        if (res.ok) {
          setBalance(res.balance);
          setTapBalance(res.tapBalance);
          if (!turbo) setEnergy(res.energy);
          if (res.rejectedTaps > 0) setThrottled(true);
        } else {
          console.error('Tap sync rejected:', res.error);
        }
      } else {
        const { balance: b, tapBalance: tb, energy: e } = latestRef.current;
        await updateDoc(doc(db, 'telegramUsers', telegramUser.id.toString()), {
          balance: b,
          energy: e,
          tapBalance: tb,
        });
      }
    } catch (error) {
      console.error('Error saving progress:', error);
    } finally {
      isSavingRef.current = false;
    }
  };

  // Flush unsaved taps when leaving the screen.
  useEffect(() => () => {
    clearTimeout(debounceTimerRef.current);
    clearTimeout(refillTimeoutRef.current);
    saveProgress();
    // eslint-disable-next-line
  }, []);

  const scheduleSave = () => {
    const now = Date.now();
    if (!firstPendingAtRef.current) firstPendingAtRef.current = now;
    clearTimeout(debounceTimerRef.current);
    const waited = now - firstPendingAtRef.current;
    const delay = waited >= SAVE_MAX_WAIT_MS ? 0 : SAVE_DEBOUNCE_MS;
    debounceTimerRef.current = setTimeout(saveProgress, delay);
  };

  const handleTap = (e) => {
    const turbo = tapGuru;
    triggerHapticFeedback();

    if (!turbo && energy < tapValue.value) return;
    if (!tapLimiterRef.current()) {
      setThrottled(true);
      return;
    }

    const { offsetX, target } = e.nativeEvent;
    const animationClass = offsetX < target.clientWidth / 2 ? 'wobble-left' : 'wobble-right';
    const img = imageRef.current;
    if (img) {
      img.classList.remove('wobble-top', 'wobble-bottom', 'wobble-left', 'wobble-right');
      img.classList.add(animationClass);
      setTimeout(() => img.classList.remove(animationClass), 500);
    }

    const rect = e.target.getBoundingClientRect();
    const newClick = { id: `${Date.now()}-${Math.random()}`, x: e.clientX - rect.left, y: e.clientY - rect.top };
    setClicks((prev) => [...prev, newClick]);
    setTimeout(() => setClicks((prev) => prev.filter((c) => c.id !== newClick.id)), 1000);

    const points = tapValue.value * (turbo ? TURBO_MULTIPLIER : 1);
    if (!turbo) setEnergy((prev) => Math.max(prev - tapValue.value, 0));
    setBalance((prev) => prev + points);
    setTapBalance((prev) => prev + points);

    pendingTapsRef.current += 1;
    if (turbo) pendingTurboRef.current = true;
    scheduleSave();

    // Pause refilling while the player is active, resume a second later.
    clearInterval(refillIntervalRef.current);
    setIsRefilling(false);
    clearTimeout(refillTimeoutRef.current);
    refillTimeoutRef.current = setTimeout(() => {
      if (energy < battery.energy) refillEnergy();
    }, 1000);
  };

  useEffect(() => {
    if (!throttled) return undefined;
    const t = setTimeout(() => setThrottled(false), 1500);
    return () => clearTimeout(t);
  }, [throttled]);

  const copyToClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(inviteLink);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = inviteLink;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setShowInvitation(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };

  const shareInvite = () => {
    const text = "Play BIRR with me on Telegram: tap, climb the leagues and earn bonus points together.";
    const url = `https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(text)}`;
    const tg = window.Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, "_blank", "noopener");
  };

  const energyPercentage = battery.energy ? (energy / battery.energy) * 100 : 0;
  const leagueProgress = Math.round(getLevelProgress(tapBalance));

  if (loading) return <Spinner />;

  return (
    <Animate>
      {/* Invite sheet */}
      <div
        className={`${showInvitation ? "visible" : "invisible"} absolute bottom-0 left-0 right-0 h-fit bg-[#1e2340f7] z-[100] rounded-tl-[20px] rounded-tr-[20px] flex justify-center px-4 py-5`}
      >
        <div className="w-full flex flex-col justify-between py-8">
          <button
            onClick={() => setShowInvitation(false)}
            aria-label="Close"
            className="flex items-center justify-center absolute right-8 top-8"
          >
            <IoClose size={24} className="text-[#9a96a6]" />
          </button>

          <div className="w-full flex justify-center flex-col items-center">
            <div className="w-[120px] h-[120px] rounded-[25px] bg-[#252e57] flex items-center justify-center">
              <img alt="" src={ref} className="w-[100px] h-[100px]" />
            </div>
            <h3 className="font-semibold text-[32px] py-4">Your invite link</h3>
            <div className="text-[#9a96a6] text-[13px] break-all text-center">{inviteLink}</div>
            <p className="text-[#9a96a6] text-[13px] pt-3 text-center">
              You get 10% of the points your friends earn, plus bonuses in Tasks &gt; Ref Tasks.
            </p>
          </div>

          <div className="w-full flex space-x-2 pb-6 pt-4">
            <button
              onClick={shareInvite}
              className="bg-gradient-to-b from-[#3a5fd4] to-[#5078e0] text-white w-full py-5 px-3 rounded-[12px] font-semibold text-[20px]"
            >
              Share
            </button>
            <button
              onClick={copyToClipboard}
              className="bg-[#252e57] text-white w-full py-5 px-3 rounded-[12px] font-semibold text-[20px]"
            >
              Copy
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center w-full overflow-hidden">
        {/* Quick stats */}
        <div className="border-[1px] border-borders flex items-center justify-between mx-[25px] p-2 bg-[#1F2942] rounded-lg">
          <div className="flex items-center space-x-1" title="Points per tap">
            <img src={coinSmall} className="w-[22px]" alt="" />
            <span className="text-[#fff] text-[15px] font-bold">+{tapValue.value}{tapGuru ? ` x${TURBO_MULTIPLIER}` : ""}</span>
          </div>
          <div className="h-[20px] w-[1px] bg-[#FFFFFF33]" />
          <div className="flex items-center space-x-1" title="Friends invited">
            <img src={ref} className="w-[25px]" alt="" />
            <span className="text-[#fff] text-[15px] font-bold">{referrals.length}</span>
          </div>
          <div className="h-[20px] w-[1px] bg-[#FFFFFF33]" />
          <div className="flex items-center space-x-1" title="Progress to the next league">
            <img src={boostIcon} className="w-[20px]" alt="" />
            <span className="text-[#fff] text-[15px] font-bold">{leagueProgress}%</span>
          </div>
        </div>

        {/* League + invite */}
        <div className="flex items-center justify-between m-1 p-1 mt-[0.5px] rounded-lg w-full">
          <button
            onClick={() => setShowLevels(true)}
            className="flex border-[1px] border-borders items-center justify-center w-auto max-w-[200px] bg-[#1F2942] rounded-lg ml-4 p-1"
          >
            <img src={level.imgUrl} className="w-[30px] mr-2" alt="" />
            <h2 className="text-[17px] font-normal text-white">{level.name}</h2>
            <MdOutlineKeyboardArrowRight className="w-[30px] h-[30px] text-[#9d99a9] mt-[2px]" />
          </button>

          <button
            onClick={() => setShowInvitation(true)}
            className="flex items-center border-[1px] border-borders p-1 bg-[#1F2942] rounded-lg justify-center w-[110px] mr-6 text-white text-[17px]"
          >
            <img src={ref} className="w-[37px] mr-1" alt="" />
            Invite
            <MdOutlineKeyboardArrowRight className="w-[24px] h-[24px] text-[#9d99a9]" />
          </button>
        </div>

        {/* Balance */}
        <div className="flex space-x-[2px] justify-center items-center">
          <img src={coinSmall} className="w-[40px] mt-1" alt="" />
          <h1 className="text-[#fff] text-[42px] font-extrabold">{formatNumber(balance + refBonus)}</h1>
        </div>
        <p className="text-center text-[11px] text-[#9a96a6] -mt-1">In-game points. No monetary value.</p>

        {/* Coin */}
        <div className="relative flex items-center justify-center w-full pb-24">
          <div className="bg-[#35389e] blur-[50px] absolute rotate-[35deg] w-[400px] h-[160px] top-10 -left-40 rounded-full"></div>

          <div className={`${tapGuru ? 'block' : 'hidden'} pyro`}>
            <div className="before"></div>
            <div className="after"></div>
          </div>

          <div className="w-[350px] h-[350px] relative flex items-center justify-center">
            <img src="/lihgt.webp" alt="" className={`mb-12 ml-3 absolute w-[330px] rotate-45 ${tapGuru ? 'block' : 'hidden'}`} />

            <div className="image-container mb-10">
              <Container>
                <img
                  onPointerDown={handleTap}
                  ref={imageRef}
                  src={coinBig}
                  alt="Tap the coin"
                  draggable={false}
                  className="wobble-image !w-[250px] select-none"
                />
                {clicks.map((click) => (
                  <SlideUpText key={click.id} x={click.x} y={click.y}>
                    +{tapValue.value * (tapGuru ? TURBO_MULTIPLIER : 1)}
                  </SlideUpText>
                ))}
              </Container>
            </div>
          </div>
        </div>

        {/* Energy */}
        <div className="flex flex-col space-y-6 fixed bottom-[120px] left-0 right-0 justify-center items-center px-5">
          <div className="flex flex-col items-center justify-center w-full">
            <div className="flex pb-[6px] space-x-1 items-center justify-center text-[#fff]">
              <img alt="" src={flash} className="w-[20px]" />
              <div>
                <span className="text-[14px] font-bold">{energy.toFixed(0)}</span>
                <span className="text-[14px] font-medium"> / {battery.energy}</span>
              </div>
              {throttled && <span className="text-[12px] text-[#ffce68] pl-2">Slow down a little</span>}
            </div>
            <div className="flex w-full p-[4px] h-[20px] items-center bg-energybar rounded-[12px] border-[1px] border-borders2">
              <div
                className="bg-[#D329E9] h-full rounded-full transition-width duration-100"
                style={{ width: `${energyPercentage}%` }}
              ></div>
            </div>
          </div>
        </div>

        <div className={`${copied ? "visible bottom-6" : "invisible bottom-[-10px]"} z-[60] ease-in duration-300 w-full fixed left-0 right-0 px-4`}>
          <div className="w-full text-[#54d192] flex items-center space-x-2 px-4 bg-[#121620ef] h-[50px] rounded-[8px]">
            <IoCheckmarkCircle size={24} />
            <span className="font-medium">Invite link copied</span>
          </div>
        </div>

        <Levels showLevels={showLevels} setShowLevels={setShowLevels} />
      </div>
    </Animate>
  );
};

export default Plutos;

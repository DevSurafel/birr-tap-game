import React, { useEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { doc, increment, runTransaction } from "firebase/firestore";
import claimImage from "../images/claim.webp";
import coinSmall from "../images/coinsmall.png";
import { db } from "../firebase";
import { useUser } from "../context/userContext";
import { checkMembership } from "../utils/checkMembership";
import { SERVER_VALIDATION, claimTask } from "../utils/api";
import { formatNumber } from "../utils/gameLogic";

const MEMBER_STATUSES = ["member", "administrator", "creator"];
const RETRY_SECONDS = 10;

// Pays a task reward once, directly in Firestore (used when server validation is off).
async function claimInFirestore(userId, task) {
  const userRef = doc(db, "telegramUsers", userId);
  const taskRef = doc(db, "userTasks", `${userId}_${task.id}`);
  return runTransaction(db, async (tx) => {
    const taskSnap = await tx.get(taskRef);
    if (taskSnap.exists() && taskSnap.data().completed) return false;
    tx.set(taskRef, { userId, taskId: task.id, completed: true }, { merge: true });
    tx.update(userRef, { balance: increment(task.reward) });
    return true;
  });
}

function openLink(url) {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg && tg.openTelegramLink && url.startsWith("https://t.me/")) {
    tg.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

/**
 * One configurable task screen (replaces the four near-identical Task* components).
 * `task` comes from src/config/socialTasks.json.
 */
const SocialTask = ({ task, open, onClose, completed, onCompleted }) => {
  const { id, setBalance } = useUser();
  const [stage, setStage] = useState("start"); // start -> check -> verified
  const [checking, setChecking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [retryIn, setRetryIn] = useState(null);
  const [message, setMessage] = useState("");
  const [showClaimSheet, setShowClaimSheet] = useState(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Telegram's native back button closes the task screen.
  useEffect(() => {
    const backButton = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.BackButton;
    if (!backButton || !open) return undefined;
    backButton.show();
    backButton.onClick(onClose);
    return () => {
      backButton.offClick(onClose);
      backButton.hide();
    };
  }, [open, onClose]);

  useEffect(() => {
    if (retryIn === null) return undefined;
    if (retryIn <= 0) {
      setRetryIn(null);
      setStage("start");
      return undefined;
    }
    const t = setTimeout(() => setRetryIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [retryIn]);

  if (!open) return null;

  const handleGo = () => {
    openLink(task.url);
    timers.current.push(setTimeout(() => setStage("check"), 2000));
  };

  const handleCheck = async () => {
    if (!id || checking) return;
    setChecking(true);
    setMessage("");
    const data = await checkMembership(task.chatId, id);
    setChecking(false);
    if (data.ok && MEMBER_STATUSES.includes(data.result && data.result.status)) {
      setStage("verified");
    } else {
      setMessage(task.failMessage);
      setRetryIn(RETRY_SECONDS);
    }
  };

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    setMessage("");
    try {
      if (SERVER_VALIDATION) {
        const res = await claimTask(task.id);
        if (res.ok) {
          setBalance(res.balance);
          onCompleted(task.id, task.reward);
        } else if (res.status === 409) {
          onCompleted(task.id, 0);
        } else {
          setMessage(res.status === 403 ? task.failMessage : "Could not claim right now. Please try again.");
          return;
        }
      } else {
        const paid = await claimInFirestore(id, task);
        if (paid) setBalance((b) => b + task.reward);
        onCompleted(task.id, paid ? task.reward : 0);
      }
      setShowClaimSheet(false);
      onClose();
    } catch (e) {
      console.error("Claim failed:", e);
      setMessage("Could not claim right now. Please try again.");
    } finally {
      setClaiming(false);
    }
  };

  const buttonBase = "flex font-medium py-[6px] px-4 rounded-[8px] items-center justify-center text-[16px]";

  return (
    <div className="fixed z-[70] inset-0 flex justify-center taskbg px-[16px] h-full">
      <div className="w-full flex flex-col items-center justify-start pt-6">
        <div className="flex justify-end w-full">
          <button onClick={onClose} aria-label="Close task" className="p-1">
            <IoClose size={24} className="text-[#9a96a6]" />
          </button>
        </div>

        <div className="flex flex-col w-full">
          <h1 className="text-[20px] font-semibold">{task.title}</h1>
          <p className="text-[#9a96a6] text-[16px] font-medium pt-1 pb-10">{task.description}</p>

          {completed && (
            <p className="w-full text-center text-[14px] font-semibold text-[#49ee49] pb-4">Task completed</p>
          )}

          <div className="bg-cards rounded-[10px] p-[14px] flex items-center space-x-2">
            <img src={coinSmall} className="w-[50px]" alt="" />
            <div className="flex flex-col space-y-1">
              <span className="font-semibold">Reward</span>
              <span className="font-medium">{formatNumber(task.reward)} points</span>
            </div>
          </div>

          <h2 className="text-[20px] font-semibold pt-6 pb-4 px-2">Your task</h2>
          <div className="bg-cards rounded-[10px] p-[14px] flex justify-between items-center">
            <div className="flex flex-col space-y-1 flex-1 pr-2">
              <span className="font-semibold">{task.actionLabel}</span>
              {message && <span className="text-[#ea5b48] text-[12px]">{message}</span>}
            </div>
            {!completed && stage === "start" && (
              <button onClick={handleGo} className={`${buttonBase} bg-btn hover:bg-[#1e3356] ease-in duration-300`}>
                Go
              </button>
            )}
            {!completed && stage === "check" && (
              <button onClick={handleCheck} disabled={checking || retryIn !== null} className={`${buttonBase} bg-btn`}>
                {checking ? "Checking..." : retryIn !== null ? `Retry in ${retryIn}s` : "Check"}
              </button>
            )}
            {!completed && stage === "verified" && <span className={`${buttonBase} text-[#7cf47c]`}>Done</span>}
          </div>

          <button
            onClick={() => setShowClaimSheet(true)}
            disabled={completed || stage !== "verified"}
            className={`my-6 w-full py-5 px-3 flex items-center rounded-[12px] justify-center text-center text-[20px] font-medium ${
              completed || stage !== "verified" ? "text-[#6a6978] bg-btn2" : "text-[#f4f4f4] bg-btn"
            }`}
          >
            {completed ? "Mission completed" : "Finish mission"}
          </button>
        </div>

        {showClaimSheet && (
          <div className="absolute bottom-0 left-0 right-0 h-[76vh] bg-[#1e2340f7] z-[100] rounded-tl-[20px] rounded-tr-[20px] flex justify-center px-4 py-5">
            <div className="flex flex-col justify-between w-full py-8">
              <div className="flex flex-col items-center justify-center w-full">
                <div className="w-[120px] h-[120px] rounded-[14px] bg-[#252e57] flex items-center justify-center">
                  <img alt="" src={claimImage} />
                </div>
                <h3 className="font-semibold text-[28px] py-4">Congratulations</h3>
                <p className="pb-6 text-[#9a96a6] text-[16px]">You have completed the mission</p>
                <div className="flex items-center space-x-2">
                  <img src={coinSmall} className="w-[25px]" alt="" />
                  <div className="font-bold text-[20px]">{formatNumber(task.reward)}</div>
                </div>
              </div>
              <div className="flex flex-col items-center w-full pb-12 space-y-2">
                {message && <span className="text-[#ea5b48] text-[14px]">{message}</span>}
                <button
                  onClick={handleClaim}
                  disabled={claiming}
                  className="bg-gradient-to-b from-[#3a5fd4] to-[#5078e0] w-full py-5 px-3 flex items-center justify-center text-center rounded-[12px] font-semibold text-[22px]"
                >
                  {claiming ? "Claiming..." : "Claim"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SocialTask;

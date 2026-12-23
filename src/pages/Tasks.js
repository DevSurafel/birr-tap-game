import React, { useCallback, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { IoCheckmarkSharp, IoCheckmarkCircle } from "react-icons/io5";
import { MdOutlineKeyboardArrowRight } from "react-icons/md";
import { doc, getDoc } from "firebase/firestore";

import Animate from "../Components/Animate";
import Spinner from "../Components/Spinner";
import Levels from "../Components/Levels";
import MilestoneRewards from "../Components/MilestoneRewards";
import ReferralRewards from "../Components/Rewards";
import SocialTask from "../Components/SocialTask";
import SOCIAL_TASKS from "../config/socialTasks.json";
import { db } from "../firebase";
import { useUser } from "../context/userContext";
import { formatNumber } from "../utils/gameLogic";

import congratspic from "../images/celebrate.gif";
import coinSmall from "../images/coinsmall.png";
import taskBook from "../images/taskbook.png";

const TABS = ["Social", "Leagues", "Ref Tasks"];

const redDotStyle = {
  width: "10px",
  height: "10px",
  backgroundColor: "red",
  borderRadius: "50%",
  position: "absolute",
  top: "15px",
  right: "42%",
};

const TaskCard = ({ title, reward, completed, onClick }) => (
  <button
    onClick={onClick}
    className="bg-cards rounded-[10px] p-[14px] flex justify-between items-center w-full"
    aria-label={`${title} task`}
  >
    <div className="flex items-center flex-1 space-x-2">
      <img src={taskBook} alt="" className="w-[50px]" />
      <div className="flex flex-col space-y-1 text-left">
        <span className="font-semibold">{title}</span>
        <div className="flex items-center space-x-1">
          <img src={coinSmall} className="w-[20px] h-[20px]" alt="" />
          <span className="font-medium">{formatNumber(reward)}</span>
        </div>
      </div>
    </div>
    {completed ? (
      <IoCheckmarkSharp className="w-[20px] h-[20px] text-[#5bd173] mt-[2px]" />
    ) : (
      <MdOutlineKeyboardArrowRight className="w-[20px] h-[20px] text-[#e0e0e0] mt-[2px]" />
    )}
  </button>
);

const Tasks = () => {
  const { id, balance, refBonus, level } = useUser();

  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState({}); // { [taskId]: boolean }
  const [openTaskId, setOpenTaskId] = useState(null);
  const [showLevels, setShowLevels] = useState(false);
  const [activeIndex, setActiveIndex] = useState(1);
  const [notify, setNotify] = useState(false);
  const [notifyRef, setNotifyRef] = useState(false);
  const [congrats, setCongrats] = useState(false);
  const [notifyBalance, setNotifyBalance] = useState(0);

  // Load which social tasks this user already completed.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const entries = await Promise.all(
          SOCIAL_TASKS.map(async (task) => {
            const snap = await getDoc(doc(db, "userTasks", `${id}_${task.id}`));
            return [task.id, snap.exists() && Boolean(snap.data().completed)];
          })
        );
        if (!cancelled) setCompleted(Object.fromEntries(entries));
      } catch (error) {
        console.error("Error checking tasks:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const closeTask = useCallback(() => setOpenTaskId(null), []);

  const handleCompleted = useCallback((taskId, reward) => {
    setCompleted((prev) => ({ ...prev, [taskId]: true }));
    if (reward > 0) {
      setNotifyBalance(reward);
      setCongrats(true);
      setTimeout(() => setCongrats(false), 4000);
    }
  }, []);

  if (loading) return <Spinner />;

  const openTask = SOCIAL_TASKS.find((t) => t.id === openTaskId);

  return (
    <Animate>
      <div className="flex-col justify-center w-full px-5 space-y-3">
        <div className="fixed top-0 left-0 right-0 px-5 pt-8">
          <div className="relative flex items-center justify-center space-x-2">
            <img src={coinSmall} className="w-[50px] h-[50px]" alt="" />
            <h1 className="text-[#fff] text-[42px] font-extrabold">{formatNumber(balance + refBonus)}</h1>
          </div>

          <button onClick={() => setShowLevels(true)} className="w-full flex ml-[6px] space-x-1 items-center justify-center">
            <img src={level.imgUrl} className="w-[35px] relative" alt="" />
            <h2 className="text-[#9d99a9] text-[20px] font-medium">{level.name}</h2>
            <MdOutlineKeyboardArrowRight className="w-[20px] h-[20px] text-[#9d99a9] mt-[2px]" />
          </button>

          <div className="bg-borders w-full px-5 h-[1px] !mt-5 !mb-5" />

          <div className="w-full border-[1px] border-borders rounded-[10px] p-1 flex items-center">
            {TABS.map((tab, index) => (
              <button
                key={tab}
                onClick={() => setActiveIndex(index + 1)}
                className={`${activeIndex === index + 1 ? "bg-cards" : ""} rounded-[6px] py-[12px] px-3 w-[33%] flex justify-center text-center items-center relative`}
              >
                {tab}
                {index === 1 && notify && <div style={redDotStyle} />}
                {index === 2 && notifyRef && <div style={redDotStyle} />}
              </button>
            ))}
          </div>
        </div>

        <div className="!mt-[204px] w-full h-[60vh] flex flex-col overflow-y-auto pb-[160px]">
          <div className={`${activeIndex === 1 ? "flex" : "hidden"} alltaskscontainer flex-col w-full space-y-2`}>
            {SOCIAL_TASKS.map((task) => (
              <TaskCard
                key={task.id}
                title={task.title}
                reward={task.reward}
                completed={Boolean(completed[task.id])}
                onClick={() => setOpenTaskId(task.id)}
              />
            ))}
          </div>
          <div className={`${activeIndex === 2 ? "flex" : "hidden"} alltaskscontainer flex-col w-full space-y-2`}>
            <MilestoneRewards setNotify={setNotify} />
          </div>
          <div className={`${activeIndex === 3 ? "flex" : "hidden"} alltaskscontainer flex-col w-full space-y-2`}>
            <ReferralRewards setNotify={setNotifyRef} />
          </div>
        </div>

        {openTask && (
          <SocialTask
            task={openTask}
            open
            onClose={closeTask}
            completed={Boolean(completed[openTask.id])}
            onCompleted={handleCompleted}
          />
        )}
        <Levels showLevels={showLevels} setShowLevels={setShowLevels} />

        <div className="w-full absolute top-[-35px] left-0 right-0 flex justify-center z-20 pointer-events-none select-none">
          {congrats && <img src={congratspic} alt="" className="w-[80%]" />}
        </div>
        <div
          className={`${congrats ? "visible bottom-6" : "invisible bottom-[-10px]"} z-[60] ease-in duration-300 w-full fixed left-0 right-0 px-4`}
        >
          <div className="w-full text-[#54d192] flex items-center space-x-2 px-4 bg-[#121620ef] h-[50px] rounded-[8px]">
            <IoCheckmarkCircle size={24} />
            <span className="font-medium">+{formatNumber(notifyBalance)} points</span>
          </div>
        </div>
      </div>
      <Outlet />
    </Animate>
  );
};

export default Tasks;

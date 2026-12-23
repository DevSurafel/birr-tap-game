import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  getDocs,
  collection,
  limit,
  orderBy,
  query,
  where,
  getCountFromServer,
  getAggregateFromServer,
  sum,
  count as countAggregate,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  calculateReferralBonus,
  getLevelForTapBalance,
  isSameUtcDay,
  parseReferrerId,
  restoreEnergy,
} from '../utils/gameLogic';

const UserContext = createContext();

export const useUser = () => useContext(UserContext);

const LEADERBOARD_SIZE = 100;
const TURBO_SECONDS = 22;

const toDate = (value) => {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate(); // Firestore Timestamp
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const UserProvider = ({ children }) => {
  const [balance, setBalance] = useState(0);
  const [tapBalance, setTapBalance] = useState(0);
  const [level, setLevel] = useState(getLevelForTapBalance(0));
  const [tapValue, setTapValue] = useState({ level: 1, value: 1 });
  const [cardsValue, setCardsValue] = useState({ level: 0, value: 0 });
  const [timeRefill, setTimeRefill] = useState({ level: 1, duration: 10, step: 600 });
  const [id, setId] = useState("");
  const [loading, setLoading] = useState(true);
  const [energy, setEnergy] = useState(500);
  const [openInfoTwo, setOpenInfoTwo] = useState(false);
  const [battery, setBattery] = useState({ level: 1, energy: 500 });
  const [initialized, setInitialized] = useState(false);
  const [refBonus, SetRefBonus] = useState(0);
  const [manualTasks, setManualTasks] = useState([]);
  const [userManualTasks, setUserManualTasks] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [claimedMilestones, setClaimedMilestones] = useState([]);
  const [claimedReferralRewards, setClaimedReferralRewards] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const telegramUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const [refiller, setRefiller] = useState(0);
  const [count, setCount] = useState(0);
  const [tapGuru, setTapGuru] = useState(false);
  const [mainTap, setMainTap] = useState(true);
  const [time, setTime] = useState(TURBO_SECONDS);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [freeGuru, setFreeGuru] = useState(3);
  const [fullTank, setFullTank] = useState(3);
  const [timeSta, setTimeSta] = useState(null);
  const [timeStaTank, setTimeStaTank] = useState(null);
  const [timeSpin, setTimeSpin] = useState(new Date());
  const [username, setUsername] = useState("");
  const [userNo, setUserNo] = useState(0);
  const [idme, setIdme] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [dividedCount, setDividedCount] = useState(0);
  const [users, setUsers] = useState(0);
  const [dividedUsers, setDividedUsers] = useState(0);
  const [profitPerHour, setProfitPerHour] = useState(0);
  const [allUsersData, setAllUsersData] = useState([]);
  const [favouriteCounts, setFavouriteCounts] = useState(0);
  const [isFavorited, setIsFavorited] = useState(false);

  const refillIntervalRef = useRef(null);
  const [isRefilling, setIsRefilling] = useState(false);
  const refillDuration = timeRefill.duration * 60 * 1000;
  const refillSteps = timeRefill.step;
  const incrementValue = refiller / refillSteps;

  const refillEnergy = () => {
    if (isRefilling || !refiller) return;

    setIsRefilling(true);
    clearInterval(refillIntervalRef.current);
    refillIntervalRef.current = setInterval(() => {
      setEnergy((prevEnergy) => {
        if (isNaN(prevEnergy) || prevEnergy >= refiller) {
          clearInterval(refillIntervalRef.current);
          setIsRefilling(false);
          return refiller;
        }
        const newEnergy = Math.min(prevEnergy + incrementValue, refiller);
        if (!isNaN(newEnergy)) {
          localStorage.setItem('energy', newEnergy);
          localStorage.setItem('lastRefillTime', Date.now());
        }
        return newEnergy;
      });
    }, refillDuration / refillSteps);
  };

  useEffect(() => {
    if (energy < refiller && !isRefilling) {
      refillEnergy();
    }
    // eslint-disable-next-line
  }, [energy, isRefilling, refiller]);

  useEffect(() => () => clearInterval(refillIntervalRef.current), []);

  // Turbo ("Tap Guru") countdown.
  useEffect(() => {
    let timerId;
    if (isTimerRunning && time > 0) {
      timerId = setInterval(() => setTime((prevTime) => prevTime - 1), 1000);
    } else if (time === 0) {
      setTapGuru(false);
      setMainTap(true);
      setIsTimerRunning(false);
    }
    return () => clearInterval(timerId);
  }, [isTimerRunning, time]);

  const startTimer = useCallback(() => {
    setTime(TURBO_SECONDS);
    setTapGuru(true);
    setIsTimerRunning(true);
  }, []);

  const updateReferrals = async (userRef, userData) => {
    const referralsList = userData.referrals || [];

    const updatedReferrals = await Promise.all(referralsList.map(async (referral) => {
      try {
        const referralDoc = await getDoc(doc(db, 'telegramUsers', referral.userId));
        if (referralDoc.exists()) {
          const referralData = referralDoc.data();
          return { ...referral, balance: referralData.balance || 0, level: referralData.level };
        }
      } catch (e) {
        console.error('Could not refresh referral', referral.userId, e);
      }
      return referral;
    }));

    const bonus = calculateReferralBonus(updatedReferrals);
    SetRefBonus(bonus);
    setReferrals(updatedReferrals);

    try {
      await updateDoc(userRef, {
        referrals: updatedReferrals,
        refBonus: bonus,
        totalBalance: (Number(userData.balance) || 0) + bonus,
      });
    } catch (error) {
      console.error('Error updating referrer bonus:', error);
    }
  };

  const sendUserData = async () => {
    if (!telegramUser) {
      setLoading(false);
      return;
    }

    const { id: userId, username: tgUsername, first_name: firstName, last_name: lastName } = telegramUser;
    const userIdStr = userId.toString();
    const finalUsername = tgUsername || `${firstName}`;
    let referrerId = parseReferrerId(window.location.search);
    if (referrerId === userIdStr) referrerId = null; // no self-referrals

    try {
      const userRef = doc(db, 'telegramUsers', userIdStr);
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setBalance(userData.balance || 0);
        setProfitPerHour(userData.profitPerHour || 0);
        setTapBalance(userData.tapBalance || 0);
        setTapValue(userData.tapValue || { level: 1, value: 1 });
        setCardsValue(userData.cardValue || { level: 0, value: 0 });
        setFreeGuru(userData.freeGuru ?? 3);
        setFullTank(userData.fullTank ?? 3);
        setTimeSta(userData.timeSta);
        setTimeStaTank(userData.timeStaTank);
        setTimeSpin(userData.timeSpin);
        setUserNo(userData.userNo || 0);
        setClaimedMilestones(userData.claimedMilestones || []);
        setClaimedReferralRewards(userData.claimedReferralRewards || []);
        setIsFavorited(Boolean(userData.favorite));
        const userBattery = userData.battery || { level: 1, energy: 500 };
        setBattery(userBattery);
        setRefiller(userBattery.energy);
        setTimeRefill(userData.timeRefill || { level: 1, duration: 10, step: 600 });
        setLevel(getLevelForTapBalance(userData.tapBalance || 0));
        setId(userIdStr);
        SetRefBonus(userData.refBonus || 0);
        setInitialized(true);
        setLoading(false);
        await updateReferrals(userRef, userData);
        return;
      }

      const userData = {
        userId: userIdStr,
        username: finalUsername,
        userNo,
        firstName: firstName || "",
        lastName: lastName || "",
        totalBalance: 0,
        balance: 0,
        freeGuru: 3,
        fullTank: 3,
        tapBalance: 0,
        timeSta: null,
        timeStaTank: null,
        favorite: false,
        timeSpin: new Date(),
        tapValue: { level: 1, value: 1 },
        timeRefill: { level: 1, duration: 10, step: 600 },
        level: getLevelForTapBalance(0),
        energy: 500,
        battery: { level: 1, energy: 500 },
        refereeId: referrerId || null,
        referrals: []
      };

      await setDoc(userRef, userData);
      setEnergy(500);
      setBattery(userData.battery);
      setRefiller(userData.battery.energy);
      setTapValue(userData.tapValue);
      setTimeRefill(userData.timeRefill);
      setFreeGuru(userData.freeGuru);
      setFullTank(userData.fullTank);
      setId(userIdStr);

      if (referrerId) {
        const referrerRef = doc(db, 'telegramUsers', referrerId);
        const referrerDoc = await getDoc(referrerRef);
        if (referrerDoc.exists()) {
          await updateDoc(referrerRef, {
            referrals: arrayUnion({
              userId: userIdStr,
              username: finalUsername,
              balance: 0,
              level: getLevelForTapBalance(0),
            })
          });
        }
      }

      setInitialized(true);
      setLoading(false);
    } catch (error) {
      console.error('Error saving user in Firestore:', error);
      setLoading(false);
    }
  };

  const fetchData = async (userId) => {
    if (!userId) return;
    try {
      const [tasksSnap, userDoc, manualSnap] = await Promise.all([
        getDocs(collection(db, 'tasks')),
        getDoc(doc(db, 'telegramUsers', userId)),
        getDocs(collection(db, 'manualTasks')),
      ]);
      setTasks(tasksSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setCompletedTasks(userData.tasksCompleted || []);
        setUserManualTasks(userData.manualTasks || []);
      }
      setManualTasks(manualSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error("Error fetching data: ", error);
    }
  };

  // Keeps the stored league in sync with lifetime tap balance.
  const updateUserLevel = async (userId, newTapBalance) => {
    const newLevel = getLevelForTapBalance(newTapBalance);
    if (newLevel.id !== level.id) {
      setLevel(newLevel);
      try {
        await updateDoc(doc(db, 'telegramUsers', userId), { level: newLevel });
      } catch (e) {
        console.error('Could not save level', e);
      }
    }
  };

  useEffect(() => {
    sendUserData();
    // eslint-disable-next-line
  }, []);

  // Restore energy that refilled while the app was closed.
  useEffect(() => {
    if (!id || !refiller) return;
    const restored = restoreEnergy({
      storedEnergy: localStorage.getItem('energy') ?? refiller,
      lastRefillTime: localStorage.getItem('lastRefillTime'),
      now: Date.now(),
      maxEnergy: refiller,
      durationMinutes: timeRefill.duration,
      steps: timeRefill.step,
    });
    setEnergy(restored);
    localStorage.setItem('energy', restored);
    localStorage.setItem('lastRefillTime', Date.now());
    fetchData(id);
    // eslint-disable-next-line
  }, [id, refiller]);

  // Daily boosters reset at 00:00 UTC.
  const resetDailyBoosters = async () => {
    try {
      const userRef = doc(db, 'telegramUsers', id.toString());
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) return;
      const userData = userDoc.data();
      const now = new Date();
      const updates = {};

      if (userData.freeGuru <= 0 && !isSameUtcDay(toDate(userData.timeSta), now)) {
        updates.freeGuru = 3;
        updates.timeSta = now;
      }
      if (userData.fullTank <= 0 && !isSameUtcDay(toDate(userData.timeStaTank), now)) {
        updates.fullTank = 3;
        updates.timeStaTank = now;
      }
      if (Object.keys(updates).length) {
        await updateDoc(userRef, updates);
        if (updates.freeGuru) setFreeGuru(3);
        if (updates.fullTank) setFullTank(3);
      }
    } catch (e) {
      console.error('Could not reset daily boosters', e);
    }
  };

  useEffect(() => {
    if (id) resetDailyBoosters();
    // eslint-disable-next-line
  }, [id]);

  // Community-wide stats. Aggregation queries count on the server instead of
  // downloading every user document (the old code scanned the collection 3 times).
  const fetchCommunityStats = async () => {
    const usersRef = collection(db, "telegramUsers");
    try {
      const [totals, favourites, newest] = await Promise.all([
        getAggregateFromServer(usersRef, { players: countAggregate(), points: sum('balance') }),
        getCountFromServer(query(usersRef, where('favorite', '==', true))),
        getDocs(query(usersRef, orderBy('userNo', 'desc'), limit(1))),
      ]);
      const playerCount = totals.data().players || 0;
      const totalPoints = totals.data().points || 0;
      setUsers(playerCount);
      setDividedUsers(playerCount / 2);
      setTotalCount(totalPoints);
      setDividedCount(totalPoints / 4);
      setFavouriteCounts(favourites.data().count);
      const top = newest.docs[0];
      setUserNo(top ? (Number(top.data().userNo) || 0) + 1 : 1);
    } catch (e) {
      console.error("Error fetching community stats: ", e);
    }
  };

  // Real leaderboard: the top players by balance, not an arbitrary 300 users.
  const fetchLeaderboard = async () => {
    try {
      const snap = await getDocs(query(collection(db, "telegramUsers"), orderBy('balance', 'desc'), limit(LEADERBOARD_SIZE)));
      setAllUsersData(snap.docs.map((d) => {
        const data = d.data();
        return { userId: data.userId || d.id, username: data.username, balance: data.balance || 0, level: data.level };
      }));
    } catch (error) {
      console.error("Error fetching leaderboard: ", error);
    }
  };

  useEffect(() => {
    if (telegramUser?.username) setUsername(telegramUser.username);
    if (telegramUser?.id) setIdme(telegramUser.id);
    fetchCommunityStats();
    fetchLeaderboard();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (id) updateUserLevel(id, tapBalance);
    // eslint-disable-next-line
  }, [tapBalance, id]);

  // Never leave the spinner up forever if Firestore is slow or unreachable.
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <UserContext.Provider value={{
      balance,
      battery,
      freeGuru,
      fullTank,
      isFavorited,
      setIsFavorited,
      allUsersData,
      setFullTank,
      timeStaTank,
      setTimeStaTank,
      timeSta,
      userNo,
      timeSpin,
      setTimeSpin,
      setFreeGuru,
      time,
      setTime,
      startTimer,
      tapGuru,
      setTapGuru,
      mainTap,
      setMainTap,
      timeRefill,
      setTimeRefill,
      refiller,
      setRefiller,
      count,
      setCount,
      isRefilling,
      setIsRefilling,
      refillIntervalRef,
      setBattery,
      refillEnergy,
      tapValue,
      setTapValue,
      cardsValue,
      setCardsValue,
      tapBalance,
      setTapBalance,
      profitPerHour,
      setProfitPerHour,
      level,
      energy,
      setEnergy,
      setBalance,
      setLevel,
      loading,
      setLoading,
      id,
      setId,
      sendUserData,
      initialized,
      setInitialized,
      refBonus,
      SetRefBonus,
      manualTasks,
      setManualTasks,
      userManualTasks,
      setUserManualTasks,
      tasks,
      setTasks,
      setFavouriteCounts,
      completedTasks,
      setCompletedTasks,
      claimedMilestones,
      setClaimedMilestones,
      referrals,
      claimedReferralRewards,
      setClaimedReferralRewards,
      idme,
      setIdme,
      totalCount,
      setTotalCount,
      dividedCount,
      setDividedCount,
      users,
      setUsers,
      dividedUsers,
      setDividedUsers,
      username,
      setUsername,
      openInfoTwo,
      favouriteCounts,
      setOpenInfoTwo,
      refreshLeaderboard: fetchLeaderboard,
    }}>
      {children}
    </UserContext.Provider>
  );
};

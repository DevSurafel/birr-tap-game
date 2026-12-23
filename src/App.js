import React, { useEffect } from "react";
import { Outlet } from "react-router-dom";
import "./App.css";
import "./fire.scss";
import { AnimatePresence } from "framer-motion";
import Footer from "./Components/Footer";
import Maintenance from "./Components/Maintenance";
import { UserProvider } from "./context/userContext";
import DeviceCheck from "./Components/DeviceCheck";

// Set REACT_APP_MAINTENANCE=true at build time to show the maintenance screen.
export const IS_IN_MAINTENANCE = process.env.REACT_APP_MAINTENANCE === "true";

const App = () => {
  // Mini App polish: no long-press context menu or view-source shortcuts.
  useEffect(() => {
    const handleContextMenu = (event) => event.preventDefault();
    const handleKeyDown = (event) => {
      if ((event.ctrlKey && (event.key === "u" || event.key === "s")) || (event.ctrlKey && event.shiftKey && event.key === "i")) {
        event.preventDefault();
      }
    };
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const tele = window.Telegram?.WebApp;
    if (!tele) return;
    tele.ready();
    tele.expand();
    if (tele.setHeaderColor) tele.setHeaderColor("#191b33");
    if (tele.HapticFeedback) tele.HapticFeedback.impactOccurred("medium");
  }, []);

  if (IS_IN_MAINTENANCE) return <Maintenance />;

  return (
    <DeviceCheck>
      <div className="flex justify-center w-full">
        <div className="flex flex-col w-full pt-8 space-y-3">
          <UserProvider>
            <AnimatePresence mode="wait">
              <Outlet />
            </AnimatePresence>
          </UserProvider>
          <div id="footermain" className="flex flex-col bg-[#1a1f2e] space-y-6 fixed bottom-0 py-6 left-0 right-0 justify-center items-center px-5">
            <Footer />
          </div>
        </div>
      </div>
    </DeviceCheck>
  );
};

export default App;

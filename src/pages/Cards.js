import React, { useState } from "react";
import { IoClose } from "react-icons/io5";
import { useUser } from "../context/userContext";
import { formatCompact, formatNumber } from "../utils/gameLogic";
import coinSmall from "../images/coinsmall.png";

// Mining cards are a planned feature: each card will raise the player's points
// per hour. Nothing can be bought yet, so the screen is an honest preview.
const CARDS = [
  { title: "Binance", image: require("../images/binance.png"), price: 16100, perHour: 200000 },
  { title: "Dogs", image: require("../images/dog.png"), price: 900, perHour: 100000 },
  { title: "SOL", image: require("../images/sol.png"), price: 25000, perHour: 1900000 },
  { title: "Ethereum", image: require("../images/Ethreum.png"), price: 12000, perHour: 200000 },
  { title: "Litecoin", image: require("../images/litecoin.png"), price: 2510, perHour: 4000000 },
  { title: "Bitcoin", image: require("../images/bitcoincash.png"), price: 20000, perHour: 1200000 },
  { title: "Tether", image: require("../images/tether.png"), price: 16100, perHour: 9000000 },
  { title: "Notcoin", image: require("../images/notcoin.png"), price: 6000, perHour: 100000 },
];

const Cards = () => {
  const { balance, refBonus } = useUser();
  const [selected, setSelected] = useState(null);

  return (
    <div className="w-full">
      {selected && (
        <div className="absolute bottom-0 left-0 right-0 h-fit bg-[#1e2340f7] z-[100] rounded-tl-[20px] rounded-tr-[20px] flex justify-center px-4 py-5">
          <div className="w-full flex flex-col justify-between py-8">
            <button onClick={() => setSelected(null)} aria-label="Close" className="flex items-center justify-center absolute right-8 top-8">
              <IoClose size={24} className="text-[#9a96a6]" />
            </button>
            <div className="w-full flex justify-center flex-col items-center text-center">
              <div className="w-[120px] h-[120px] rounded-[25px] bg-[#252e57] flex items-center justify-center">
                <img alt="" src={selected.image} className="w-[100px] h-[100px]" />
              </div>
              <h3 className="font-semibold text-[32px] py-4">{selected.title} card</h3>
              <p className="text-[16px] text-[#9a96a6]">
                Mining cards will raise your points per hour. They are not available yet.
              </p>
            </div>
            <div className="w-full flex justify-center pb-6 pt-4">
              <button disabled className="w-full py-5 px-3 bg-btn2 text-[#9a96a6] rounded-[12px] font-semibold text-[22px]">
                Coming soon
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full items-center justify-center pb-2 flex">
        <h2 className="text-[#9d99a9] text-[20px] font-medium">Your total balance</h2>
      </div>
      <div className="flex space-x-1 ml-[-8px] justify-center items-center">
        <img src={coinSmall} className="w-[50px] h-[50px]" alt="" />
        <h1 className="text-[#fff] text-[42px] font-extrabold">{formatNumber(balance + refBonus)}</h1>
      </div>
      <p className="text-center text-[13px] text-[#ffce68] pt-1">Mining cards are coming soon</p>

      <div className="bg-borders w-full px-5 h-[1px] !mt-3 !mb-5"></div>

      <div className="max-h-[400px] overflow-y-scroll grid grid-cols-2 gap-3 mx-5 pb-[120px]">
        {CARDS.map((item) => (
          <button
            key={item.title}
            onClick={() => setSelected(item)}
            className="border-[1px] border-borders rounded-[8px] p-[16px] flex flex-col items-start bg-cards opacity-80"
          >
            <div className="flex w-full items-center">
              <img src={item.image} alt="" className="w-[40px] h-[40px] mr-[12px]" />
              <div className="flex flex-1 flex-col items-start">
                <span className="text-white font-semibold">{item.title}</span>
                <span className="text-gray-400 text-[10px] font-medium">Cost</span>
                <span className="flex items-center text-[14px] font-medium">
                  <img src={coinSmall} alt="" className="w-[16px] h-[16px] mr-2" />
                  {formatCompact(item.price)}
                </span>
              </div>
            </div>
            <hr className="w-full my-[8px] border-gray-600" />
            <div className="flex justify-between w-full items-center">
              <span className="text-gray-400 text-[12px]">per hour</span>
              <span className="flex items-center text-[16px] font-semibold">
                <img src={coinSmall} className="w-5 h-5 mr-1" alt="" />
                {formatCompact(item.perHour)}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default Cards;

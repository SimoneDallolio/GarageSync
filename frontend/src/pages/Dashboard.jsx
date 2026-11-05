import { useState } from "react";

import BottomNav from "../components/BottomNav";
import Calendar from "./Calendar";
import Groups from "./Groups";
import Home from "./Home";
import Profile from "./Profile";
import Vehicles from "./Vehicles";

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("home");
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  const navigateFromHome = (tab, groupId = null) => {
    setSelectedGroupId(groupId);
    setActiveTab(tab);
  };

  const page =
    activeTab === "home" ? (
      <Home onNavigate={navigateFromHome} />
    ) : activeTab === "profile" ? (
      <Profile />
    ) : activeTab === "groups" ? (
      <Groups selectedGroupId={selectedGroupId} />
    ) : activeTab === "vehicles" ? (
      <Vehicles />
    ) : (
      <Calendar onNavigate={navigateFromHome} />
    );

  return (
    <>
      <div className="pb-20">{page}</div>
      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </>
  );
}

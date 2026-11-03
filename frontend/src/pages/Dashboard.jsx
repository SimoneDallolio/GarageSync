import { useState } from "react";

import BottomNav from "../components/BottomNav";
import Home from "./Home";
import Profile from "./Profile";

// Per ora la dashboard coincide con Home: qui verranno aggiunte le altre route.
export default function Dashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("home");
  const [currentUser, setCurrentUser] = useState(user);

  // Stato semplice per due viste: evita di introdurre React Router prima che serva.
  return <><div className="pb-20">{activeTab === "home" ? <Home /> : <Profile user={currentUser} onUserChange={setCurrentUser} onLogout={onLogout} />}</div><BottomNav activeTab={activeTab} onChange={setActiveTab} /></>;
}

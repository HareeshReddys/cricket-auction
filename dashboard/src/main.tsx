import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Studio from "./studio";
import Home from "./home";
import Account from "./account";
import Registration from "./registration";
import Live from "./results";
import PlayerCard from "./player-card";
import PlayerEdit from "./player-edit";
import Directory from "./register-directory";
import Login from "./login";
import Contact from "./contact";
import SupportInbox from "./support-inbox";
import { API } from "./client";
import { useScrollReveal } from "./scroll-reveal";
import "./styles.css";
import "./theme.css";
function App() {
  useScrollReveal();
  const [hash, setHash] = useState(location.hash.slice(1) || "/");
  useEffect(() => {
    const update = () => setHash(location.hash.slice(1) || "/");
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const url = new URL(hash, "https://app.local"),
    parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === 'dashboard') return <Studio/>;
  if (parts[0] === 'account') return <Account/>;
  if (parts[0] === 'contact') return <Contact/>;
  if (parts[0] === 'support') return <SupportInbox/>;
  if (parts[0] === 'player-edit' && parts[1] && parts[2]) return <PlayerEdit id={parts[1]} regId={parts[2]} token={url.searchParams.get('token') || ''}/>;
  if (parts[0] === 'player-card' && parts[1] && parts[2]) return <PlayerCard id={parts[1]} regId={parts[2]} token={url.searchParams.get('token') || ''}/>;
  if (parts[0] === "register" && parts[1])
    return <Registration id={parts[1]} />;
  if (parts[0] === "live" && parts[1]) return <Live id={parts[1]} />;
  if (parts[0] === "register") return <Directory key="register"/>;
  if (parts[0] === "live") return <Directory key="live" mode="live"/>;
  if (["login", "invite", "setup"].includes(parts[0]))
    return (
      <Login
        key={parts[0]}
        mode={parts[0]}
        token={url.searchParams.get("token") || ""}
        returnTo={url.searchParams.get("returnTo") || "/dashboard"}
      />
    );
  if (parts[0] === "auction" && parts[1])
    return (
      <iframe
        title="Tournament auction dashboard"
        className="auction-frame"
        src={
          import.meta.env.BASE_URL +
          "auction.html?t=" +
          encodeURIComponent(parts[1])
        }
      />
    );
  return <Home section={url.searchParams.get("section") || ""}/>;
}
sessionStorage.setItem("boundary_api_url", API);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch(() => {});

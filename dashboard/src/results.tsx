"use client";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import { ArrowLeft, ArrowUpRight, Radio, Trophy, Users, Wallet, MapPin, CalendarDays, ChevronRight } from "lucide-react";
import { route } from "./client";
import { request, money } from "./studio";
import SocialFooter from "./social-footer";
import { BrandLogo, FollowButton } from "./brand";
import { roles } from "../../backend/src/domain";
import EntityLogo from "./entity-logo";

type Player = { playerNumber: string; hometown: string; availability: string; id: string; name: string; role: string; photo: string; originalPhoto: string; status: string; soldTo: string | null; soldPrice: number; basePrice: number };
type Team = { id: string; name: string; color: string; budget: number; initialBudget: number; logo?: string };
type LiveData = { archived?: boolean; version: string | number; teams: Team[]; players: Player[]; currentPlayer: Player | null };
export default function Live({ id }: { id: string }) {
  const [t, setT] = useState<any>(null), [data, setData] = useState<LiveData | null>(null),
    [error, setError] = useState(""), [last, setLast] = useState(""), [selectedId, setSelectedId] = useState<string | null>(null), [roleFilter, setRoleFilter] = useState("All");
  const revision = useRef<string | number>(-1);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    revision.current = -1; setData(null); setT(null); setSelectedId(null); setRoleFilter("All"); setError("");
    async function tick() {
      try {
        if (document.visibilityState === "visible") {
          const d = await request("/api/tournaments/" + id + "/live?version=" + encodeURIComponent(revision.current));
          if (cancelled) return;
          if (!d.unchanged) { revision.current = d.version; setData(d); }
          setLast(new Date().toLocaleTimeString()); setError("");
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e.message);
          if (e.status === 403 || e.status === 404) { setData(null); revision.current = -1; }
          if (e.status === 404) setT(null);
        }
      }
      finally { if (!cancelled) timer = setTimeout(tick, 3000); }
    }
    request("/api/tournaments/" + id).then(d => { if (!cancelled) setT(d.tournament); })
      .catch(e => { if (!cancelled) setError(e.message); });
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [id]);
  const closed = data?.archived ?? !!t?.settings.archived;
  const selected = data?.teams.find(team => team.id === selectedId);
  const squad = data?.players.filter(p => p.soldTo === selected?.id) || [];
  const totalSpent = data?.teams.reduce((sum, team) => sum + team.initialBudget - team.budget, 0) || 0;
  const roster = selected ? squad : data?.players || [];
  const filteredTeams = data?.teams.filter(team => roleFilter === "All" || data.players.some(p => p.soldTo === team.id && p.role === roleFilter)) || [];
  function openTeam(teamId: string | null) { setSelectedId(teamId); }
  const roleGroups = [...roles, ...new Set(squad.map(p => p.role).filter(role => !roles.includes(role)))];
  return (
    <div className="spectator-page">
      <div className="spectator-shell">
        <header className="spectator-top"><BrandLogo edition="AUCTION LIVE" />
          <div className="spectator-top-actions"><FollowButton /><span className={"broadcast-status" + (error ? " interrupted" : closed ? " is-closed" : "")}><i />{error ? "Reconnecting" : closed ? "Closed tournament" : data?.currentPlayer ? "Auction in progress" : data ? "Live results" : "Connecting"}</span>{t?.settings.registrationOpen && <a href={route("/register/" + id)}>Register <ArrowUpRight size={14} /></a>}</div>
        </header>
        <main>
          <section className="spectator-hero"><div className="spectator-hero-copy"><span className="spectator-kicker">THE STAGE IS SET. THE GAME IS ON.</span><h1>{t?.name || "Auction night."}</h1><p>Big picks. Bold teams.<br />Follow every winning moment.</p><div className="spectator-meta">{t?.settings.venue && <span><MapPin size={14} />{t.settings.venue}</span>}{t?.settings.date && <span><CalendarDays size={14} />{t.settings.date}</span>}</div></div><div className="hero-emblem" aria-hidden="true"><>{t?.settings.logo ? <EntityLogo src={t.settings.logo} name={t.name} className="live-tournament-logo" /> : <Trophy strokeWidth={1} />}</><span>EVERY PICK<br /><b>CHANGES THE GAME.</b></span></div></section>
          {error && <div className="spectator-error" role="alert">{error}{data && " · Showing the last received results."}</div>}
          {data ? <>
            <section className="spectator-stats" aria-label="Auction summary"><div><Users size={20} /><span><strong>{data.teams.length.toString().padStart(2, "0")}</strong><small>Competing teams</small></span></div><div><Trophy size={20} /><span><strong>{data.players.length.toString().padStart(2, "0")}</strong><small>Players signed</small></span></div><div><Wallet size={20} /><span><strong>{money(totalSpent)}</strong><small>Total auction spend</small></span></div></section>
            <section className={"on-block" + (data.currentPlayer ? " is-active" : "")} aria-label="Current auction player" aria-live="polite">
              <div className="on-block-label"><Radio size={18} /><span>{data.currentPlayer ? "ON THE BLOCK" : closed ? "CLOSED TOURNAMENT RESULTS" : "FROM THE AUCTION FLOOR"}</span></div>
              {data.currentPlayer ? <div className="on-block-content"><PlayerPhoto p={data.currentPlayer} /><div><span className="spectator-kicker">BIDDING NOW</span><h2>{data.currentPlayer.name}</h2></div><div className="on-block-price"><small>Base price</small><strong>{money(data.currentPlayer.basePrice)}</strong><span>Team assignment follows the winning bid</span></div></div> : <div className="on-block-idle"><h2>{closed ? "The season’s results, all together." : "The next big moment is coming."}</h2><p>{closed ? "This tournament is closed. Explore team squads and confirmed sale amounts below." : "The current player appears here when the organizer opens a bid or reveals a draw."}</p></div>}
            </section>
            <div className="live-roster-layout">
              <aside className="role-sidebar" aria-label="Filter signed players by role">
                <span className="spectator-kicker">PLAYER ROLES</span>
                <h2>{selected ? "Squad breakdown" : "Signed players"}</h2>
                <p>{selected ? selected.name : "Across all teams"}</p>
                <nav aria-label="Player role filters">
                  {["All", ...roles].map(role => <button key={role} className={roleFilter === role ? "selected" : ""} aria-pressed={roleFilter === role} onClick={() => setRoleFilter(role)}><span>{role === "All" ? "All players" : role}</span><b>{role === "All" ? roster.length : roster.filter(p => p.role === role).length}</b></button>)}
                </nav>
                <small>Completed signings only. Players waiting for a bid stay private.</small>
              </aside>
              <div className="live-roster-content">
            {selected ? <section className="squad-section" aria-labelledby="squad-title"><button className="back-to-teams" onClick={() => openTeam(null)}><ArrowLeft size={16} /> All teams</button><div className="squad-header" style={{ "--team-color": selected.color } as CSSProperties}><EntityLogo src={selected.logo} name={selected.name} className="team-crest" /><div><span className="spectator-kicker">THE SQUAD</span><h2 id="squad-title">{selected.name}</h2><p>{squad.length} {squad.length === 1 ? "player" : "players"} signed · {money(selected.initialBudget - selected.budget)} spent</p></div><div className="squad-budget"><small>Remaining purse</small><strong>{money(selected.budget)}</strong></div></div>{squad.length ? <div className="squad-role-groups">{roleGroups.filter(role => roleFilter === "All" || roleFilter === role).map(role => { const players = squad.filter(p => p.role === role); return players.length ? <section className="squad-role-group" key={role} aria-label={role + " players"}><h3 className="squad-role-heading">{role}<span>{players.length}</span></h3><div className="squad-grid">{players.map(p => <SoldPlayer p={p} key={p.id} />)}</div></section> : null; })}{roleFilter !== "All" && !squad.some(p => p.role === roleFilter) && <div className="spectator-empty"><h3>No {roleFilter.toLowerCase()} signings yet.</h3><p>Choose another role or All players to view the rest of the squad.</p></div>}</div> : <div className="spectator-empty"><Trophy size={30} /><h3>The squad starts here.</h3><p>This team’s confirmed signings will appear after the organizer completes a sale.</p></div>}</section> : <section className="teams-section" aria-labelledby="teams-title"><div className="spectator-section-heading"><div><span className="spectator-kicker">THE CONTENDERS</span><h2 id="teams-title">{roleFilter === "All" ? "Pick a team. Meet the squad." : roleFilter + " signings by team"}</h2></div><span>{filteredTeams.length} teams <ChevronRight size={16} /></span></div><div className="spectator-team-grid">{filteredTeams.map((team, i) => { const count = data.players.filter(p => p.soldTo === team.id && (roleFilter === "All" || p.role === roleFilter)).length; const spent = team.initialBudget - team.budget; return <button className="spectator-team-card" style={{ "--team-color": team.color } as CSSProperties} key={team.id} onClick={() => openTeam(team.id)} aria-label={`View ${team.name} squad, ${count} ${count === 1 ? 'player' : 'players'}`}><div className="team-card-top"><EntityLogo src={team.logo} name={team.name} className="team-crest" /><span>TEAM {(i + 1).toString().padStart(2, "0")}</span><ArrowUpRight size={20} /></div><h3>{team.name}</h3><div className="team-card-info"><span><strong>{count.toString().padStart(2, "0")}</strong> {roleFilter === "All" ? "Players signed" : roleFilter + " signed"}</span><span><strong>{money(team.budget)}</strong> Purse remaining</span></div><div className="purse-track" aria-hidden="true"><i style={{ width: `${team.initialBudget ? Math.max(0, Math.min(100, spent / team.initialBudget * 100)) : 0}%` }} /></div><div className="team-card-bottom"><span>{money(spent)} spent</span><b>View squad <ChevronRight size={14} /></b></div></button>; })}</div>{!!data.teams.length && !filteredTeams.length && <div className="spectator-empty"><h3>No {roleFilter.toLowerCase()} signings yet.</h3><p>Choose All players to see every team.</p></div>}{!data.teams.length && <div className="spectator-empty"><h3>The line-up is taking shape.</h3><p>Teams appear here as the organizer adds them.</p></div>}</section>}
              </div>
            </div>
            <div className="spectator-sync"><i />{error ? "Connection interrupted" : "Results refresh every 3 seconds"}<span>Last checked {last}</span></div>
          </> : !error && <div className="spectator-empty" role="status">Connecting to the auction floor…</div>}
        </main>
        <SocialFooter />
      </div>
    </div>
  );
}
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join("").toUpperCase(); }
function PlayerPhoto({ p }: { p: Player }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [p.photo, p.originalPhoto]);
  return p.photo && !failed ? <a className="spectator-photo" href={p.originalPhoto || p.photo} target="_blank" rel="noopener noreferrer" aria-label={`Open original photo of ${p.name}`}><img src={p.originalPhoto || p.photo} alt={p.name} loading="lazy" onError={() => setFailed(true)} /></a> : <div className="spectator-photo photo-fallback" aria-label={`No photo for ${p.name}`}>{initials(p.name)}</div>;
}
function SoldPlayer({ p }: { p: Player }) {
  return <article className="squad-player squad-player-compact"><PlayerPhoto p={p} /><div className="squad-player-info"><h3 title={p.name}>{p.name}</h3><p className="squad-sale-amount"><span>Sold for</span><strong>{money(p.soldPrice)}</strong></p></div></article>;
}

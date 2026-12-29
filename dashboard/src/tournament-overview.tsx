import { useEffect, useState } from 'react';
import { Trophy, Radio, Archive, ArrowUpRight } from 'lucide-react';
import { request, route } from './client';
export type PublicTournament={id:string;name:string;date:string;venue:string;fee:number;logo:string;registrationOpen:boolean;liveEnabled:boolean;archived:boolean;isAuctionLive:boolean};
export function usePublicTournaments(){
 const [events,setEvents]=useState<PublicTournament[]|null>(null),[error,setError]=useState('');
 useEffect(()=>{let cancelled=false,timer:ReturnType<typeof setTimeout>;async function tick(){try{if(document.visibilityState==='visible'){const d=await request('/api/public-tournaments');if(!cancelled){setEvents(d.tournaments);setError('')}}}catch(e:any){if(!cancelled)setError(e.message)}finally{if(!cancelled)timer=setTimeout(tick,5000)}}tick();return()=>{cancelled=true;clearTimeout(timer)}},[]);
 return {events,error};
}
export function TournamentSummary({events}:{events:PublicTournament[]|null}){
 const all=events || [];
 return <div className="tournament-summary" aria-label="Public tournament summary">{[
 {icon:Trophy,label:'Public tournaments',count:all.length},
 {icon:Trophy,label:'Active tournaments',count:all.filter(t=>!t.archived).length},
 {icon:Archive,label:'Closed tournaments',count:all.filter(t=>t.archived).length},
 {icon:Radio,label:'Auctions in progress',count:all.filter(t=>t.isAuctionLive).length},
 ].map(item=><div key={item.label} className={'tournament-stat'+(item.label==='Auctions in progress'?' live':'')}><item.icon size={19}/><span><strong>{events?item.count:'—'}</strong><small>{item.label}</small></span></div>)}</div>;
}
export function HomeTournamentOverview(){
 const {events,error}=usePublicTournaments(),live=events?.filter(t=>t.isAuctionLive) || [];
 return <section className="home-section home-tournament-overview" id="home-live"><div className="home-overview-heading"><div><span className="home-section-kicker">FROM THE TOURNAMENT FLOOR</span><h2>Tournaments, at a glance.</h2><p>Active seasons, closed seasons and the auctions happening now.</p></div><a href={route('/live')}>All tournaments <ArrowUpRight size={16}/></a></div><TournamentSummary events={events}/>{error&&<p className="tournament-refresh-error" role="status">{events?'Updates interrupted. Showing the last received status.':error}</p>}<div className="home-live-now"><span><Radio size={17}/> AUCTIONS IN PROGRESS</span>{live.length?<div>{live.map(event=><a key={event.id} href={route('/live/'+event.id)}><i/><strong>{event.name}</strong><span>Watch live <ArrowUpRight size={14}/></span></a>)}</div>:<p>{events?'No auction bidding is in progress right now. Browse the tournament directory for active events and closed results.':'Checking current auction status…'}</p>}</div><p className="tournament-summary-note">Closed tournaments are archived seasons. Registration availability is shown separately. Status refreshes every 5 seconds.</p></section>;
}

"use client";
import { useEffect, useState } from 'react';
import { Radio, ArrowUpRight } from 'lucide-react';
import { request, money } from './studio';
import { BrandLogo, FollowButton } from './brand';
import SocialFooter from './social-footer';
import EntityLogo from './entity-logo';
import { route } from './client';
import { TournamentSummary, usePublicTournaments, type PublicTournament } from './tournament-overview';
export default function Page({mode='register'}:{mode?:'register'|'live'}){
 return mode==='live'?<TournamentDirectory/>:<RegistrationDirectory/>;
}
function RegistrationDirectory(){
 const [items,setItems]=useState<PublicTournament[]|null>(null),[error,setError]=useState('');
 useEffect(()=>{let cancelled=false;request('/api/open-tournaments').then(d=>{if(!cancelled)setItems(d.tournaments)}).catch(e=>{if(!cancelled)setError(e.message)});return()=>{cancelled=true}},[]);
 return <div className="public-shell tournament-directory"><header className="public-top"><BrandLogo edition="FIND YOUR NEXT GAME"/><FollowButton/><a href={route('/dashboard')}>Organizer workspace ↗</a></header><section className="public-hero"><span className="eyebrow">YOUR NEXT INNINGS</span><h1>Find your tournament.</h1><p>Choose a tournament below to register as a player.</p></section>{error&&<div className="error">{error}</div>}<div className="live-teams">{items?.map(t=><EventCard key={t.id} event={t} registrationOnly/>)}</div>{!items&&!error&&<div className="empty-state">Loading tournaments…</div>}{items?.length===0&&<div className="empty-state">No tournaments are open for registration yet. Check back soon.</div>}<SocialFooter/></div>;
}
function TournamentDirectory(){
 const {events,error}=usePublicTournaments();const [filter,setFilter]=useState('all');
 const items=(events || []).filter(t=>filter==='all'||filter==='live'&&t.isAuctionLive||filter==='active'&&!t.archived||filter==='closed'&&t.archived);
 const filters=[['all','All',events?.length || 0],['live','Bidding now',events?.filter(t=>t.isAuctionLive).length || 0],['active','Active',events?.filter(t=>!t.archived).length || 0],['closed','Closed',events?.filter(t=>t.archived).length || 0]];
 return <div className="public-shell tournament-directory"><header className="public-top"><BrandLogo edition="TOURNAMENTS & AUCTIONS"/><FollowButton/><a href={route('/dashboard')}>Organizer workspace ↗</a></header><section className="public-hero"><span className="eyebrow">EVERY SEASON. EVERY AUCTION.</span><h1>Follow the tournament.</h1><p>See which tournaments are active, explore closed seasons and follow the auction happening now.</p></section><TournamentSummary events={events}/><p className="tournament-summary-note">Closed means archived. “Bidding now” appears only while a verified player is actively on the auction floor.</p>{error&&<div className="error" role="status">{error}{events&&' · Showing the last received status.'}</div>}<nav className="tournament-filters" aria-label="Filter tournaments">{filters.map(([id,label,count])=><button key={id} className={filter===id?'selected':''} aria-pressed={filter===id} onClick={()=>setFilter(String(id))}>{label}<span>{count}</span></button>)}</nav><div className="live-teams">{items.map(t=><EventCard key={t.id} event={t}/>)}</div>{!events&&!error&&<div className="empty-state">Loading tournament status…</div>}{events&&!items.length&&<div className="empty-state">{filter==='live'?'No auction bidding is in progress right now.':filter==='closed'?'No closed public tournaments yet.':filter==='active'?'No active public tournaments right now.':'No public tournaments are available yet.'}</div>}<p className="tournament-summary-note">Status refreshes every 5 seconds. Private tournaments and tournaments in Trash are not listed.</p><SocialFooter/></div>;
}
function EventCard({event:t,registrationOnly=false}:{event:PublicTournament;registrationOnly?:boolean}){
 const target=registrationOnly||!t.liveEnabled?'/register/':'/live/';
 return <a className={'panel live-team directory-event'+(t.isAuctionLive?' bidding-now':'')} href={route(target+t.id)}><div className="directory-event-status"><span className={t.isAuctionLive?'bidding':t.archived?'closed':'active'}>{t.isAuctionLive?<><Radio size={12}/>Auction in progress</>:t.archived?'Closed tournament':'Active tournament'}</span>{!registrationOnly&&<small>{t.registrationOpen?'Registration open':'Registration closed'}</small>}</div><div className="directory-tournament-title"><EntityLogo src={t.logo} name={t.name}/><h2>{t.name}</h2></div><p>{t.date||'Date to be announced'} · {t.venue||'Venue to be announced'}</p><b>{registrationOnly?money(t.fee)+' entry · Register now':t.liveEnabled?t.isAuctionLive?'Watch the auction now':t.archived?'View closed tournament results':'View teams & live results':'Player registration'}<ArrowUpRight size={15}/></b></a>;
}

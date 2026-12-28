import { useCallback, useEffect, useState } from 'react';
import { request, route } from './client';
import { BrandLogo, FollowButton } from './brand';
import SocialFooter from './social-footer';
export type CardData = { tournament:string; player:{regId:string;name:string;playerNumber:string;role:string;hometown:string;status:string;reason:string;photo:string;checkedAt:string}; whatsappGroup:string; hasWhatsAppGroup:boolean };
export function PlayerCardView({ data }: { data:CardData }) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const p=data.player;
  async function download(){
    setBusy(true);setError('');
    try{
      const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1200;
      const ctx=canvas.getContext('2d')!;
      ctx.fillStyle='#0b1527';ctx.fillRect(0,0,900,1200);
      ctx.fillStyle='#67dfc4';ctx.fillRect(0,0,900,12);
      function text(value:string,y:number,size:number,color='#edf2fa'){ctx.fillStyle=color;ctx.font=`600 ${size}px Arial`;ctx.textAlign='center';ctx.fillText(value,450,y,800)}
      text('AUCTION DASHBOARD · PLAYER CARD',65,23,'#67dfc4');
      text(data.tournament,120,34);
      ctx.fillStyle='#172b43';ctx.fillRect(150,160,600,530);
      if(p.photo){
        const response=await fetch(p.photo);if(!response.ok)throw new Error('Photo could not be loaded. Refresh your status and retry.');
        const bitmap=await createImageBitmap(await response.blob());
        const scale=Math.min(600/bitmap.width,530/bitmap.height);
        ctx.drawImage(bitmap,450-bitmap.width*scale/2,425-bitmap.height*scale/2,bitmap.width*scale,bitmap.height*scale);bitmap.close();
      }else text(p.name.slice(0,2).toUpperCase(),450,100,'#67dfc4');
      text(p.name,760,45);text('PLAYER '+p.playerNumber,815,27,'#67dfc4');
      text(p.role+(p.hometown?' · '+p.hometown:''),865,25,'#b6c7dd');
      text(p.status==='Pending'?'PENDING VERIFICATION':p.status.toUpperCase(),950,32,p.status==='Verified'?'#67dfc4':p.status==='Rejected'?'#ffadb9':'#e7c58e');
      text(p.regId,1015,23,'#b6c7dd');
      text('Status checked: '+new Date(p.checkedAt).toLocaleString(),1080,19,'#9bafc9');
      text('Status shown at download time. Reopen your private card link for updates.',1120,17,'#9bafc9');
      text('Vlogs by Hareesh',1160,20,'#67dfc4');
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Download failed.')),'image/png'));
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=p.playerNumber+'-player-card.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
    }catch(e:any){setError(e.message)}finally{setBusy(false)}
  }
  return <><article className="download-player-card"><span className="eyebrow">PLAYER REGISTRATION CARD</span><h2>{data.tournament}</h2><div className="card-portrait">{p.photo?<img src={p.photo} alt={p.name}/>:<span>{p.name.slice(0,2).toUpperCase()}</span>}</div><h1>{p.name}</h1><strong>Player {p.playerNumber}</strong><p>{p.role}{p.hometown?' · '+p.hometown:''}</p><span className={'registration-status status-'+p.status.toLowerCase()}>{p.status==='Pending'?'Pending verification':p.status}</span><small>{p.regId}</small><small>Checked {new Date(p.checkedAt).toLocaleString()}</small></article>
  {p.status==='Rejected'&&p.reason&&<div className="panel"><h3>Organizer’s comment</h3><p className="card-rejection-reason">{p.reason}</p></div>}
  <div className="player-card-actions"><button className="button primary" onClick={download} disabled={busy}>{busy?'Preparing image…':'Download player card (PNG)'}</button>{p.status==='Verified'&&data.whatsappGroup&&<a className="button whatsapp-button" href={data.whatsappGroup} target="_blank" rel="noopener noreferrer">Join tournament WhatsApp group ↗</a>}</div>
  {p.status==='Pending'&&data.hasWhatsAppGroup&&<p className="card-help">Once verified, you’ll receive access to the tournament WhatsApp group invitation here.</p>}
  <p className="card-help">The downloaded card records this status at download time. Keep your card link private and reopen it for updates.</p>{error&&<p className="error" role="alert">{error}</p>}</>;
}
export default function PlayerCard({id,regId,token}:{id:string;regId:string;token:string}){
  const [data,setData]=useState<CardData|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(async()=>{setBusy(true);setError('');try{setData(await request('/api/tournaments/'+id+'/player-card',{method:'POST',body:JSON.stringify({regId,token})}))}catch(e:any){setError(e.message)}finally{setBusy(false)}},[id,regId,token]);
  useEffect(()=>{setData(null);load()},[load]);
  return <div className="public-shell player-card-page"><header className="public-top"><BrandLogo edition="PLAYER CARD"/><FollowButton/></header>{error&&<p className="error" role="alert">{error}</p>}{data?<><PlayerCardView data={data}/>{data.player.status==='Rejected'&&<div className="player-card-actions"><a className="button primary" href={route('/player-edit/'+id+'/'+regId+'?token='+encodeURIComponent(token))}>Edit details & resubmit →</a></div>}</>:<p>{busy?'Loading your player card…':'Use the private card link provided after registration.'}</p>}<div className="player-card-actions"><button className="button secondary" onClick={load} disabled={busy}>{busy?'Checking…':'Refresh verification status'}</button><a href={route('/register/'+id)}>Tournament registration</a></div><SocialFooter/></div>;
}

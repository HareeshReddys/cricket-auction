import { useEffect, useState } from 'react';
import { ArrowLeft, Mail, RefreshCw } from 'lucide-react';
import { BrandLogo } from './brand';
import { request, route } from './client';
import SocialFooter from './social-footer';
type Message={id:string;name:string;email:string;subject:string;message:string;status:'new'|'read';created_at:string};
export default function SupportInbox(){
 const [messages,setMessages]=useState<Message[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setBusy(true);setError('');try{setMessages((await request('/api/support/messages')).messages)}catch(e:any){setError(e.message)}finally{setBusy(false)}}
 useEffect(()=>{load()},[]);
 async function mark(message:Message){try{await request('/api/support/messages/'+message.id,{method:'PATCH',body:JSON.stringify({status:message.status==='new'?'read':'new'})});setMessages(items=>items.map(item=>item.id===message.id?{...item,status:item.status==='new'?'read':'new'}:item))}catch(e:any){setError(e.message)}}
 return <div className="public-shell support-inbox"><header className="public-top"><BrandLogo edition="SUPPORT INBOX"/><a href={route('/dashboard')}><ArrowLeft size={15}/> Dashboard</a></header><section className="panel"><div className="support-inbox-heading"><div><span className="eyebrow">PLATFORM ADMINISTRATION</span><h1>Support inbox</h1><p>Latest 100 requests submitted through the contact page.</p></div><button className="button secondary" onClick={load} disabled={busy}><RefreshCw size={16}/>{busy?'Loading…':'Refresh'}</button></div>{error&&<p className="error" role="alert">{error} <a href={route('/login?returnTo='+encodeURIComponent('/support'))}>Administrator sign in</a></p>}{!busy&&!error&&!messages.length&&<div className="empty-state"><Mail size={28}/><p>No support messages yet.</p></div>}<div className="support-message-list">{messages.map(message=><article key={message.id} className={'support-message '+message.status}><div className="support-message-heading"><h2>{message.subject}</h2><span>{message.status==='new'?'New':'Read'}</span></div><p>{message.name} · <a href={'mailto:'+encodeURIComponent(message.email)}>{message.email}</a></p><small>{new Date(message.created_at).toLocaleString()}</small><p className="support-message-body">{message.message}</p><button className="button secondary" onClick={()=>mark(message)}>Mark as {message.status==='new'?'read':'new'}</button></article>)}</div></section><SocialFooter/></div>;
}

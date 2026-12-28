// Normal WhatsApp: prepare a message; the organizer reviews it and presses Send.
function ownerWhatsAppURL(phone,message){
 var digits=String(phone||'').replace(/[\s()+-]/g,'');
 if(/^[6-9]\d{9}$/.test(digits))digits='91'+digits;
 return /^[1-9]\d{7,14}$/.test(digits)?'https://wa.me/'+digits+'?text='+encodeURIComponent(message):'';
}
function ownerWhatsAppMessage(p){
 var name=currentTournament.name,group=currentTournament.settings.whatsappGroup||'';
 if(p.Status==='Verified')return 'Hi '+p.Name+', your registration for '+name+' is verified.'+(group?'\nJoin our tournament WhatsApp group: '+group:'');
 if(p.Status==='Rejected')return 'Hi '+p.Name+', your registration for '+name+' could not be approved.'+(p.RejectionReason?'\nReason: '+p.RejectionReason:'')+'\nPlease contact the organizer if you need help.';
 return 'Hi '+p.Name+', your registration for '+name+' is '+String(p.Status||'Pending').toLowerCase()+'.';
}
function updateWhatsAppPreview(id){
 var p=allPlayers.find(function(p){return p.RegID===id}),input=document.getElementById('ownerWhatsAppText'),link=document.getElementById('ownerWhatsAppLink');if(!p||!input||!link)return;
 var url=ownerWhatsAppURL(p.Phone,input.value);link.hidden=!url;if(url)link.href=url;
}
async function preparePlayerCard(id){
 var out=document.getElementById('ownerPlayerCardLink');if(!out)return;
 try{var d=await call(apiRoot+'/card-access',{regId:id});if(document.getElementById('ownerPlayerCardLink')!==out)return;out.href='./#/player-card/'+encodeURIComponent(tournamentId)+'/'+encodeURIComponent(id)+'?token='+encodeURIComponent(d.token);out.hidden=false;out.textContent='Open player card & download ↗';if(allPlayers.find(function(p){return p.RegID===id})?.Status==='Rejected'){var input=document.getElementById('ownerWhatsAppText');if(input&&!input.value.includes('Edit your player details:')){var editURL=new URL('./#/player-edit/'+encodeURIComponent(tournamentId)+'/'+encodeURIComponent(id)+'?token='+encodeURIComponent(d.token),location.href).href;input.value+='\nEdit your player details: '+editURL;updateWhatsAppPreview(id)}}}catch(e){notify(e.message)}
}
var viewPlayerBeforeWhatsApp=viewPlayer;
viewPlayer=function(id){
 viewPlayerBeforeWhatsApp(id);var p=allPlayers.find(function(p){return p.RegID===id});if(!p)return;
 var section=document.createElement('section');section.className='owner-whatsapp-panel';
 var title=document.createElement('h4');title.textContent='WhatsApp message & player card';section.appendChild(title);
 var help=document.createElement('p');help.textContent='Uses the WhatsApp account signed in on this device. Review this message, open the chat, then press Send in WhatsApp. Nothing is sent automatically.';section.appendChild(help);
 var label=document.createElement('label');label.textContent='Message preview (you can edit)';label.htmlFor='ownerWhatsAppText';section.appendChild(label);
 var input=document.createElement('textarea');input.id='ownerWhatsAppText';input.className='inp';input.rows=5;input.maxLength=4000;input.value=ownerWhatsAppMessage(p);input.oninput=function(){updateWhatsAppPreview(id)};section.appendChild(input);
 var actions=document.createElement('div');actions.className='owner-whatsapp-actions';
 var link=document.createElement('a');link.id='ownerWhatsAppLink';link.className='btn btn-g';link.target='_blank';link.rel='noopener noreferrer';link.textContent=p.Status==='Verified'?'Invite player via WhatsApp ↗':p.Status==='Rejected'?'Send rejection comment via WhatsApp ↗':'Open prepared WhatsApp chat ↗';actions.appendChild(link);
 if(!ownerWhatsAppURL(p.Phone,'')){var note=document.createElement('p');note.textContent='No valid registered phone number. A direct WhatsApp chat cannot be prepared.';section.appendChild(note)}
 if(p.Status==='Verified'&&!currentTournament.settings.whatsappGroup){var note=document.createElement('p');note.textContent='Add your group invitation link in Tournament settings to include it in the verification message.';section.appendChild(note)}
 var card=document.createElement('button');card.className='btn btn-ghost';card.textContent='Prepare private player card link';card.onclick=function(){preparePlayerCard(id)};actions.appendChild(card);section.appendChild(actions);
 var cardLink=document.createElement('a');cardLink.id='ownerPlayerCardLink';cardLink.hidden=true;cardLink.target='_blank';cardLink.rel='noopener noreferrer';section.appendChild(cardLink);
 var demo=document.createElement('a');demo.href='./#/whatsapp-demo'+(currentTournament.settings.whatsappGroup?'?group='+encodeURIComponent(currentTournament.settings.whatsappGroup):'');demo.target='_blank';demo.rel='noopener noreferrer';demo.textContent='Try sample WhatsApp messages ↗';section.appendChild(demo);
 document.getElementById('dmBody').prepend(section);updateWhatsAppPreview(id);if(p.Status==='Rejected'){link.hidden=true;preparePlayerCard(id)}
};
doStatus=async function(id,status,reason){
 var saved=await mutate('updateStatus',{regId:id,status:status,reason:reason||''});
 if(saved&&(status==='Verified'||status==='Rejected'))viewPlayer(id);
 return saved;
};

// Private card links are prepared only when the organizer requests them.
async function preparePlayerCard(id){
 var out=document.getElementById('ownerPlayerCardLink');if(!out)return;
 try{
  var d=await call(apiRoot+'/card-access',{regId:id});if(document.getElementById('ownerPlayerCardLink')!==out)return;
  out.href='./#/player-card/'+encodeURIComponent(tournamentId)+'/'+encodeURIComponent(id)+'?token='+encodeURIComponent(d.token);
  out.hidden=false;out.textContent='Open player card & download ↗';
 }catch(e){notify(e.message)}
}
var viewPlayerBeforeCard=viewPlayer;
viewPlayer=function(id){
 viewPlayerBeforeCard(id);if(!allPlayers.some(function(p){return p.RegID===id}))return;
 var section=document.createElement('section');section.className='owner-player-card-panel';
 var title=document.createElement('h4');title.textContent='Player card';section.appendChild(title);
 var help=document.createElement('p');help.textContent='Prepare a private link to download the player card and check verification. Rejected players can correct their details and resubmit from this page.';section.appendChild(help);
 var button=document.createElement('button');button.className='btn btn-ghost';button.textContent='Prepare private player card link';button.onclick=function(){preparePlayerCard(id)};section.appendChild(button);
 var link=document.createElement('a');link.id='ownerPlayerCardLink';link.hidden=true;link.target='_blank';link.rel='noopener noreferrer';section.appendChild(link);
 document.getElementById('dmBody').prepend(section);
};

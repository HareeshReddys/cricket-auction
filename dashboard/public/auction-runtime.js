/* Transport adapter for the original auction workflow. Server is the source of truth. */
var tournamentId=new URLSearchParams(location.search).get('t'),apiRoot='/api/tournaments/'+tournamentId;
var backend=sessionStorage.getItem('boundary_api_url')||'';SCRIPT_URL=apiRoot+'/legacy';
function isPhotoURL(s){return typeof s==='string'&&(s.startsWith('https://')||s.startsWith('http://127.0.0.1:')||s.startsWith('/api/assets/'))}
if(!sessionStorage.getItem('boundary_session'))top.location.href='./#/login?returnTo='+encodeURIComponent('/auction/'+tournamentId);

var serverRevision=0,serverVersion=-1,mutationPending=false,fetchPending=false,currentTournament=null;
function escJs(s){return String(s||'').replace(/[\\'"<>&\r\n]/g,function(c){return '\\x'+c.charCodeAt(0).toString(16).padStart(2,'0')});}
function csvSafe(v){var s=String(v==null?'':v);return /^[=+@\-\t\r]/.test(s)?"'"+s:s;}
async function call(path,body){var r=await fetch(backend+path,{cache:'no-store',headers:{Authorization:'Bearer '+sessionStorage.getItem('boundary_session')},...(body?{method:'POST',headers:{Authorization:'Bearer '+sessionStorage.getItem('boundary_session'),'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});var d=await r.json();if(!r.ok||d.success===false)throw new Error(d.error||'Request failed');return d;}
function indicate(message,error){document.getElementById('saveIndicator').textContent=message;document.getElementById('saveIndicator').style.color=error?'#fca5a5':'#d2ed85';}
function failure(e){var el=document.getElementById('persistentError');el.hidden=false;el.textContent=e.message+' ';var btn=document.createElement('button');btn.textContent='Refresh';btn.onclick=function(){loadData()};el.appendChild(btn);indicate('Changes not saved',true);}
function renderEverything(){updateAll();renderTeamSetup();renderPlayerSetup();renderStartHint();renderAuction();renderTeams();renderUnsold();document.querySelectorAll('img').forEach(function(i){i.loading='lazy'})}
async function snapshot(){
 var d=await call(apiRoot+'/snapshot');currentTournament=d.tournament;serverRevision=d.revision;serverVersion=d.tournament.version;allPlayers=d.players.slice().reverse();teams=d.teams;auctPlayers=[];mergeAuctState(d.auctState);
 document.title=currentTournament.name+' · '+(document.querySelector('.auction-brand')?.dataset.brand||'Auction Dashboard');document.getElementById('tournamentName').textContent=currentTournament.name;
 document.getElementById('registrationLink').href='./#/register/'+tournamentId;
 var tournamentLogo=document.getElementById('tournamentWorkspaceLogo');if(tournamentLogo){tournamentLogo.hidden=!currentTournament.settings.logo;if(currentTournament.settings.logo)tournamentLogo.src=backend+currentTournament.settings.logo;else tournamentLogo.removeAttribute('src')}
 document.getElementById('liveAudienceLink').href='./#/live/'+tournamentId;document.getElementById('liveAudienceLink').hidden=!currentTournament.settings.liveEnabled;
 var base=document.getElementById('defBase');if(base&&!base.dataset.configured){base.value=currentTournament.settings.basePrice;base.dataset.configured='true'}
 var budget=document.getElementById('tBudget');if(budget&&!budget.dataset.configured){budget.value=currentTournament.settings.teamBudget;budget.dataset.configured='true'}
 autoSyncVerified();document.getElementById('app').style.display='block';sessionStorage.setItem('boundary_snapshot_'+tournamentId,JSON.stringify(d));renderEverything();
 indicate(currentTournament.settings.archived?'Archived · read only':'All changes saved');document.getElementById('persistentError').hidden=true;
}
loadAuctionState=function(){};clearAuctionState=function(){};
updateAll=function(){autoSyncVerified();updateStats();renderTable();renderRecent();updateBadges()};
doLogin=function(){loadData()};
loadData=async function(){if(mutationPending||fetchPending)return;fetchPending=true;try{await snapshot()}catch(e){failure(e);if(!allPlayers.length)restoreSnapshot()}finally{fetchPending=false;if(typeof renderRandomDraw==='function')renderRandomDraw()}};
fetchAllPlayers=async function(){var d=await call(SCRIPT_URL+'?action=getAll');return d.data};
loadAuctionFromSheet=function(){return loadData()};
hardReset=function(){loadData()};
async function mutate(action,body){
 if(mutationPending||fetchPending){notify('Please wait for the current request.');return false}
 mutationPending=true;document.getElementById('saveBlocker').hidden=false;indicate('Saving…');
 try{await call(SCRIPT_URL,Object.assign({action:action},body));await snapshot();return true}
 catch(e){hideSoldCelebration();document.getElementById('unsoldStamp').style.display='none';try{await snapshot()}catch(_){}failure(e);return false}
 finally{mutationPending=false;document.getElementById('saveBlocker').hidden=true;if(typeof renderRandomDraw==='function')renderRandomDraw()}
}
saveAuctionToSheet=function(t,a){return mutate('saveAuction',{teams:t,auctState:a,revision:serverRevision})};
saveAuctionState=function(){return saveAuctionToSheet(teams,auctPlayers.map(function(p){return {id:p.id,basePrice:p.basePrice,status:p.status,soldTo:p.soldTo,soldPrice:p.soldPrice,isFree:p.isFree||false,comment:p.comment||''}}))};
doStatus=async function(id,status,reason){await mutate('updateStatus',{regId:id,status:status,reason:reason||''})};
confirmReject=function(){var id=rejectTarget,reason=document.getElementById('rejectReason').value.trim();closeM('rejectModal');rejectTarget=null;if(id)doStatus(id,'Rejected',reason)};
confirmDelete=async function(){var id=deleteTarget;closeDel();deleteTarget=null;if(id)await mutate('deletePlayer',{regId:id})};
resetFullAuction=async function(){if(confirm('Reset teams and auction results for this tournament? Registrations will be kept.'))await saveAuctionToSheet([],[])};
setBase=function(id,val){var base=Number(val);if(!Number.isSafeInteger(base)||base<0){notify('Enter a valid base price');return}auctPlayers=auctPlayers.map(function(p){return p.id===id?Object.assign({},p,{basePrice:base}):p});saveAuctionState()};
applyAllBase=function(){var base=Number(document.getElementById('defBase').value);if(!Number.isSafeInteger(base)||base<0)return;auctPlayers=auctPlayers.map(function(p){return p.status==='pending'?Object.assign({},p,{basePrice:base}):p});saveAuctionState()};
loadPlayers=async function(){await loadData();document.getElementById('loadMsg').style.display='block';document.getElementById('loadMsg').textContent='Verified registrations are added automatically.'};
removeTeam=function(id){if(auctPlayers.some(function(p){return p.soldTo===id})){notify('Reset the team’s sold players before removing it.');return}teams=teams.filter(function(t){return t.id!==id});saveAuctionState()};
importTeams=async function(){var code=prompt('Paste the teams code from this tournament:');if(!code)return;try{var d=JSON.parse(decodeURIComponent(escape(atob(code.trim()))));await saveAuctionToSheet(d.teams,d.auctState||[])}catch(e){failure(new Error('Invalid team import code.'))}};
var originalFreeAdd=confirmFreeAdd;
confirmFreeAdd=function(){var team=teams.find(function(t){return t.id===document.getElementById('freeAddTeamId').value});var n=Number(document.getElementById('freeAmount').value);if(!team||!Number.isSafeInteger(n)||n<0||n>team.budget){notify('Enter an amount within the team budget.');return}originalFreeAdd()};
// Both outcomes are confirmed by the server before feedback is shown.
function auctionOutcomeState(id, status, teamId, price) {
 return auctPlayers.map(function(p){return {id:p.id,basePrice:p.basePrice,status:p.id===id?status:p.status,soldTo:p.id===id?teamId:p.soldTo,soldPrice:p.id===id?price:p.soldPrice,isFree:p.id===id?false:!!p.isFree,comment:p.comment||''}});
}
assignTeam=async function(id){
 if(mutationPending||fetchPending||!bidPlayer||currentTournament?.settings.archived)return;
 var p=Number(document.getElementById('bidInp').value),t=teams.find(function(t){return t.id===id}),player=bidPlayer;
 if(!t||!Number.isSafeInteger(p)||p<player.basePrice||p>t.budget){notify('Bid must meet the base price and team budget.');return}
 if(await saveAuctionToSheet(teams,auctionOutcomeState(player.id,'sold',id,p))){closeM('bidModal');bidPlayer=null;showSoldCelebration(player.name,player.role,p,t.name,t.color)}
};
handleUnsold=async function(){
 if(mutationPending||fetchPending||!bidPlayer||currentTournament?.settings.archived)return;
 var player=bidPlayer;
 if(await saveAuctionToSheet(teams,auctionOutcomeState(player.id,'unsold',null,0))){closeM('bidModal');bidPlayer=null;showUnsoldStamp(player.name)}
};
// Poll only a tiny version response. Do not disrupt an active bid or form.
setInterval(async function(){if(document.visibilityState!=='visible'||mutationPending||fetchPending||document.querySelector('.overlay.open')||document.activeElement?.matches('input,textarea,select'))return;try{var d=await call(apiRoot+'/version');if(d.version!==serverVersion)await loadData()}catch(e){indicate('Connection interrupted · retrying',true)}},3000);
window.addEventListener('beforeunload',function(e){if(mutationPending){e.preventDefault();e.returnValue=''}});
loadData();

function restoreSnapshot(){try{var d=JSON.parse(sessionStorage.getItem('boundary_snapshot_'+tournamentId)||'null');if(!d)return;allPlayers=d.players;teams=d.teams;auctPlayers=[];mergeAuctState(d.auctState);document.getElementById('app').style.display='block';renderEverything();indicate('Offline · cached player list · edits disabled',true);document.getElementById('saveBlocker').hidden=false;document.querySelector('#saveBlocker>div').textContent='Offline — reconnect before editing auction data';}catch(_){}}
var originalOpenPhoto=openPhoto;
openPhoto=function(src,name,valid){var p=allPlayers.find(function(p){return p.PhotoURL===src||p.PhotoThumbURL===src});return originalOpenPhoto(p?p.PhotoURL:src,name,valid)};
function previewURL(src){var p=allPlayers.find(function(p){return p.PhotoURL===src});return p&&p.PhotoThumbURL?p.PhotoThumbURL:src;}
var syncBeforePlayerDetails=autoSyncVerified;
autoSyncVerified=function(){syncBeforePlayerDetails();auctPlayers=auctPlayers.map(function(p){var r=allPlayers.find(function(r){return r.RegID===p.id});return Object.assign({},p,{playerNumber:r?.PlayerNumber||'',hometown:r?.From||''})})};

// CricHeroes profiles open on CricHeroes, using that browser's own login session.
function cricHeroesURL(value){
 try{var u=new URL(String(value||'').trim()),m=/^\/player-profile\/([1-9][0-9]*)\/([a-zA-Z0-9_-]+)(?:\/stats)?\/?$/.exec(u.pathname);
 if(u.protocol!=='https:'||!['cricheroes.com','www.cricheroes.com','cricheroes.in','www.cricheroes.in'].includes(u.hostname)||u.port||u.username||u.password||!m)return '';
 return 'https://cricheroes.com/player-profile/'+m[1]+'/'+m[2]+'/stats';
 }catch(_){return ''}
}
function cricHeroesMarkup(id){
 var p=allPlayers.find(function(p){return p.RegID===id});if(!p)return '';
 var url=cricHeroesURL(p.CricHeroesProfileURL)||cricHeroesURL(p.CricHeroesNum);
 return '<div class="ch-profile">'+playerIdentityMarkup(id,true)
 +(url?'<a class="ch-stats" href="'+url+'" target="_blank" rel="noopener noreferrer" aria-label="View CricHeroes stats for '+esc(p.Name)+'">View CricHeroes stats ↗</a>':'<small>Profile link needed to view stats</small>')
 +(!currentTournament?.settings.archived?'<button type="button" class="ch-edit" onclick="event.stopPropagation();editCricHeroes(\''+escJs(id)+'\')">'+(url?'Edit profile link':'Add profile link')+'</button>':'')+'</div>';
}
function playerIdentityMarkup(id,editable){
 var p=allPlayers.find(function(r){return r.RegID===id});if(!p)return '';
 return '<div class="player-identity"><span class="player-number">Player '+esc(p.PlayerNumber||'number pending')+'</span><span class="player-from">From: '+esc(p.From||'Location not provided')+'</span>'
 +(editable&&!currentTournament?.settings.archived?'<button class="ch-edit" type="button" onclick="editPlayerHometown(\''+escJs(id)+'\')">'+(p.From?'Edit town / village':'Add town / village')+'</button>':'')+'</div>';
}
async function editPlayerHometown(id){
 var p=allPlayers.find(function(r){return r.RegID===id});if(!p||mutationPending||fetchPending)return;
 var hometown=prompt('Public town / village for '+p.Name+'\nUse a town or village only. Private address and phone numbers stay private.',p.From||'');
 if(hometown===null)return;if(hometown.trim().length>100){notify('Use 100 characters or fewer.');return}
 mutationPending=true;document.getElementById('saveBlocker').hidden=false;indicate('Saving player details…');
 try{await call(apiRoot+'/player-profile',{regId:id,hometown:hometown});await snapshot();
 if(document.getElementById('detailModal').classList.contains('open'))viewPlayer(id);
 var panel=document.getElementById('bidCricHeroes');if(panel&&bidPlayer?.id===id)panel.innerHTML=cricHeroesPanel(id);
 }catch(e){failure(e)}finally{mutationPending=false;document.getElementById('saveBlocker').hidden=true}
}
function cricHeroesPanel(id){return cricHeroesMarkup(id)+'<p class="ch-help">Opens CricHeroes in a new tab. Use your own CricHeroes login; some insights require Pro. Your auction stays open.</p>'}
async function editCricHeroes(id){
 var p=allPlayers.find(function(p){return p.RegID===id});if(!p||mutationPending||fetchPending)return;
 var value=prompt('CricHeroes profile for '+p.Name+'\nOpen their CricHeroes profile → Share → Copy link.\nA registered mobile number is not a profile ID. Leave empty to remove the link.',p.CricHeroesProfileURL||cricHeroesURL(p.CricHeroesNum)||'');
 if(value===null)return;var url=cricHeroesURL(value);
 if(value.trim()&&!url){notify('Paste a full https://cricheroes.com/player-profile/… link.');return}
 mutationPending=true;document.getElementById('saveBlocker').hidden=false;indicate('Saving profile…');
 try{await call(apiRoot+'/cricheroes',{regId:id,profileURL:url});await snapshot();
 if(document.getElementById('detailModal').classList.contains('open'))viewPlayer(id);
 var panel=document.getElementById('bidCricHeroes');if(panel&&bidPlayer?.id===id)panel.innerHTML=cricHeroesPanel(id);
 }catch(e){failure(e)}finally{mutationPending=false;document.getElementById('saveBlocker').hidden=true}
}
var originalViewPlayer=viewPlayer;
viewPlayer=function(id){originalViewPlayer(id);var p=allPlayers.find(function(p){return p.RegID===id});if(!p)return;var panel=document.createElement('section');panel.className='ch-detail';panel.innerHTML=cricHeroesPanel(id);document.getElementById('dmBody').prepend(panel);if(p.CustomFields?.length){var answers=document.createElement('section');answers.className='custom-registration-answers';answers.innerHTML='<h4>Registration answers</h4>'+p.CustomFields.map(function(field){var value=p.CustomAnswers?.[field.id];return '<div class="irow"><span class="il">'+esc(field.label)+'</span><span class="iv">'+esc(typeof value==='boolean'?(value?'Yes':'No'):value==null||value===''?'—':value)+'</span></div>'}).join('');document.getElementById('dmBody').appendChild(answers)}};
var originalOpenBid=openBid;
openBid=function(id){originalOpenBid(id);if(!bidPlayer)return;var panel=document.getElementById('bidCricHeroes');if(!panel){panel=document.createElement('section');panel.id='bidCricHeroes';document.getElementById('bidCricNum').after(panel)}document.getElementById('bidCricNum').hidden=true;panel.innerHTML=cricHeroesPanel(id)};

// Serialize live announcements so a quick reveal/close cannot publish out of order.
var announcedPlayerId=null,liveAnnouncementQueue=Promise.resolve();
function publishLivePlayer(id){
 var previous=announcedPlayerId;announcedPlayerId=id;
 if(!id&&!previous)return liveAnnouncementQueue;
 liveAnnouncementQueue=liveAnnouncementQueue.catch(function(){}).then(function(){
  return call(apiRoot+'/live-player',{regId:id,previousRegId:previous});
 }).catch(function(e){notify('Live audience update failed: '+e.message)});
 return liveAnnouncementQueue;
}
var openBidBeforeLive=openBid;
openBid=function(id){openBidBeforeLive(id);var contact=document.getElementById('bidPhone');if(contact){contact.textContent='';contact.hidden=true}if(bidPlayer)publishLivePlayer(bidPlayer.id)};
var closeBeforeLive=closeM;
closeM=function(id){var player=id==='bidModal'&&bidPlayer?bidPlayer.id:null;closeBeforeLive(id);if(player&&announcedPlayerId===player)publishLivePlayer(null)};

function teamLogoMarkup(team){
 if(!team.logo)return '';
 return '<div class="team-logo-cover"><img src="'+esc(backend+team.logo)+'" alt="'+esc(team.name)+' logo" loading="lazy" onerror="this.parentElement.hidden=true"/></div>';
}
var renderTeamSetupBeforeLogos=renderTeamSetup;
renderTeamSetup=function(){
 renderTeamSetupBeforeLogos();
 document.querySelectorAll('#teamSetupList > div > div').forEach(function(row,index){
  var team=teams[index];if(!team)return;row.classList.add('team-setup-logo-row');
  if(team.logo){var logo=document.createElement('div');logo.innerHTML=teamLogoMarkup(team);row.prepend(logo.firstElementChild)}
  var controls=document.createElement('div');controls.className='team-logo-controls';
  var label=document.createElement('label');label.textContent=team.logo?'Replace team logo':'Upload team logo';
  var input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.disabled=!!currentTournament?.settings.archived;
  input.setAttribute('aria-label','Upload logo for '+team.name);input.onchange=function(){if(input.files?.[0])uploadTeamLogo(team.id,input.files[0])};
  label.appendChild(input);controls.appendChild(label);
  if(team.logo){var remove=document.createElement('button');remove.type='button';remove.textContent='Remove logo';remove.disabled=!!currentTournament?.settings.archived;remove.onclick=function(){saveTeamLogo(team.id,'')};controls.appendChild(remove)}
  row.appendChild(controls);
 });
};
function saveTeamLogo(teamId,url){
 if(mutationPending||fetchPending||currentTournament?.settings.archived)return;
 return saveAuctionToSheet(teams.map(function(t){return t.id===teamId?Object.assign({},t,{logo:url}):t}),auctPlayers.map(function(p){return {id:p.id,basePrice:p.basePrice,status:p.status,soldTo:p.soldTo,soldPrice:p.soldPrice,isFree:!!p.isFree,comment:p.comment||''}}));
}
async function uploadTeamLogo(teamId,file){
 if(mutationPending||fetchPending||currentTournament?.settings.archived)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024||!file.size){notify('Choose a JPG, PNG or WebP up to 12 MB.');return}
 mutationPending=true;document.getElementById('saveBlocker').hidden=false;indicate('Uploading team logo…');
 try{
  var image=await new Promise(function(resolve,reject){var reader=new FileReader();reader.onload=function(){resolve(reader.result)};reader.onerror=function(){reject(new Error('Could not read image.'))};reader.readAsDataURL(file)});
  var uploaded=await call(apiRoot+'/team-logo',{image:image});
  mutationPending=false;
  await saveTeamLogo(teamId,uploaded.url);
 }catch(e){failure(e)}finally{mutationPending=false;document.getElementById('saveBlocker').hidden=true}
}

// Organizer-only registration details; never included in the audience cards.
function registrationDetailsMarkup(id){
 var p=allPlayers.find(function(p){return p.RegID===id});if(!p)return '';
 var rows=[['Address',p.Address]];
 (p.CustomFields||[]).forEach(function(field){if(field.type==='info')return;var value=p.CustomAnswers?.[field.id];rows.push([field.label,typeof value==='boolean'?(value?'Yes':'No'):value])});
 return '<dl class="auction-registration-details">'+rows.filter(function(row){return row[1]!=null&&row[1]!==''}).map(function(row){return '<div><dt>'+esc(row[0])+'</dt><dd>'+esc(row[1])+'</dd></div>'}).join('')+'</dl>';
}
var openBidWithProfile=openBid;
openBid=function(id){
 openBidWithProfile(id);if(!bidPlayer)return;
 var portrait=document.querySelector('#bidPhotoWrap img');if(portrait&&isPhotoURL(bidPlayer.photo))portrait.src=bidPlayer.photo;
 var profile=document.querySelector('#bidModal .bpc');
 if(!profile.querySelector('.bid-player-details')){
  var details=document.createElement('div');details.className='bid-player-details';
  Array.from(profile.children).forEach(function(child){if(child.id!=='bidPhotoWrap')details.appendChild(child)});
  profile.appendChild(details);
 }
 var extra=document.getElementById('bidRegistrationDetails');
 if(!extra){extra=document.createElement('div');extra.id='bidRegistrationDetails';profile.querySelector('.bid-player-details').appendChild(extra)}
 extra.innerHTML=registrationDetailsMarkup(id);
};

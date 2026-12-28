import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {groupInvite,whatsappChat,registrationMessage} from '../backend/src/whatsapp.ts';
import {settingsOf} from '../backend/src/domain.ts';

test('WhatsApp group settings only accept official invitation URLs',()=>{
 const group='https://chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV';
 assert.equal(groupInvite(group+'?mode=sample'),group);assert.equal(settingsOf({whatsappGroup:group}).whatsappGroup,group);
 assert.equal(groupInvite(''),'');
 for(const value of ['javascript:alert(1)','https://chat.whatsapp.com.evil.test/ABCDEFGHIJKLMNOPQRSTUV','https://evil.test/','http://chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV','https://user@chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV'])assert.throws(()=>settingsOf({whatsappGroup:value}));
});
test('normal WhatsApp prepares encoded messages without sending; dashboard and demo match',async()=>{
 const source=await fs.readFile(new URL('../dashboard/public/auction-whatsapp.js',import.meta.url),'utf8');
 const c=vm.createContext({currentTournament:{name:'Cricket & Friends',settings:{whatsappGroup:'https://chat.whatsapp.com/ABCDEFGHIJKLMNOPQRSTUV'}}});
 vm.runInContext(source.slice(0,source.indexOf('function updateWhatsAppPreview')),c);
 for(const status of ['Pending','Verified','Rejected']){
  const p={Name:'Test Player',Status:status,RejectionReason:'Photo unclear & incomplete'};
  const message=registrationMessage(p.Name,c.currentTournament.name,status,p.RejectionReason,c.currentTournament.settings.whatsappGroup);
  assert.equal(c.ownerWhatsAppMessage(p),message);
  for(const phone of ['9876500011','+91 98765 00011','+44 7700 900123','invalid',''])assert.equal(c.ownerWhatsAppURL(phone,message),whatsappChat(phone,message));
  const url=new URL(whatsappChat('9876500011',message));assert.equal(url.hostname,'wa.me');assert.equal(url.pathname,'/919876500011');assert.equal(url.searchParams.get('text'),message);
  assert.equal(message.includes('Join our tournament WhatsApp group'),status==='Verified');
 }
});

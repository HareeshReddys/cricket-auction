import { brand } from './brand';
import contact from '../support-contact.json';
import './whatsapp.css';

export const whatsAppHref = 'https://wa.me/' + brand.supportPhone.replace(/\D/g, '') + '?text=' + encodeURIComponent(contact.whatsappMessage);
export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d={contact.whatsappIconPath}/></svg>;
}
export function WhatsAppLink() {
  return <a className="support-whatsapp" href={whatsAppHref} target="_blank" rel="noopener noreferrer" aria-label="Message Auction Dashboard on WhatsApp" title="Message us on WhatsApp"><WhatsAppIcon/></a>;
}

export function groupInvite(value: unknown): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && url.hostname === 'chat.whatsapp.com' && !url.port && !url.username && !url.password && /^\/[A-Za-z0-9]{20,30}\/?$/.test(url.pathname))
      return 'https://chat.whatsapp.com/' + url.pathname.split('/')[1];
  } catch {}
  throw new Error('Enter a valid WhatsApp group invitation link from https://chat.whatsapp.com/.');
}
export function whatsappChat(phone: string, message: string): string {
  let digits = phone.replace(/[\s()+-]/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) digits = '91' + digits;
  if (!/^[1-9]\d{7,14}$/.test(digits)) return '';
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
}
export function registrationMessage(name: string, tournament: string, status: string, reason = '', group = '') {
  if (status === 'Verified') return `Hi ${name}, your registration for ${tournament} is verified.${group ? '\nJoin our tournament WhatsApp group: ' + group : ''}`;
  if (status === 'Rejected') return `Hi ${name}, your registration for ${tournament} could not be approved.${reason ? '\nReason: ' + reason : ''}\nPlease contact the organizer if you need help.`;
  return `Hi ${name}, your registration for ${tournament} is ${status.toLowerCase()}.`;
}

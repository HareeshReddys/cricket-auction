import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('cricket results show the exact sale amount, safely label players, switch decisions and dismiss', () => {
  const listeners = {}, timers = new Map();
  let timerId = 0;
  function overlay() {
    const fields = new Map();
    return { style: { display: 'none' }, innerHTML: '', querySelector(selector) {
      if (!fields.has(selector)) fields.set(selector, { textContent: '', onclick: null });
      return fields.get(selector);
    } };
  }
  const sold = overlay(), unsold = overlay();
  const context = vm.createContext({
    document: {
      getElementById: id => id === 'soldCelebration' ? sold : unsold,
      addEventListener: (type, listener) => { listeners[type] = listener; },
    },
    stopConfetti() {}, fmt: value => '₹' + value.toLocaleString('en-IN'),
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    showSoldCelebration() {}, hideSoldCelebration() {}, showUnsoldStamp() {},
  });
  vm.runInContext(fs.readFileSync('dashboard/public/auction-feedback.js', 'utf8'), context);
  const name = '<img src=x onerror=alert(1)>';
  context.showSoldCelebration(name, 'Batsman', 12500, 'Sample XI', '#78debd');
  assert.equal(sold.style.display, 'grid');
  assert.equal(sold.querySelector('#soldPriceEl').textContent, '₹12,500');
  assert.equal(sold.querySelector('#soldPlayerName').textContent, name);
  assert.ok(!sold.innerHTML.includes(name));
  assert.match(sold.innerHTML, /result-shot-ball/);
  assert.equal(timers.size, 1);
  context.showUnsoldStamp('Sample Player');
  assert.equal(sold.style.display, 'none');
  assert.equal(unsold.style.display, 'grid');
  assert.match(unsold.innerHTML, /result-umpire-arm/);
  assert.match(unsold.innerHTML, />OUT</);
  assert.match(unsold.innerHTML, />UNSOLD</);
  assert.equal(unsold.querySelector('#unsoldPlayerName').textContent, 'Sample Player');
  assert.equal(timers.size, 1);
  listeners.keydown({ key: 'Escape' });
  assert.equal(unsold.style.display, 'none');
  assert.equal(timers.size, 0);
  context.showSoldCelebration('Next Player', 'Bowler', 3000, 'Team B');
  sold.querySelector('button').onclick();
  assert.equal(sold.style.display, 'none');
  context.showUnsoldStamp('Next Player');
  [...timers.values()][0]();
  assert.equal(unsold.style.display, 'none');
});

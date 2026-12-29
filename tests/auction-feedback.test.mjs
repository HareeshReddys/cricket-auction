import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('original sold celebration and unsold stamp show safe names and exact price, and dismiss cleanly', () => {
  const elements = new Map(), listeners = new Map(), timers = new Map();
  let timerId = 0;
  const element = id => {
    if (id === 'confettiCanvas') return null;
    if (!elements.has(id)) elements.set(id, { style: { display: 'none' }, textContent: '', innerHTML: '' });
    return elements.get(id);
  };
  const context = vm.createContext({
    document: { getElementById: element, addEventListener: (event, cb) => listeners.set(event, cb) },
    window: { matchMedia: () => ({ matches: true }) },
    fmt: value => '₹' + value.toLocaleString('en-IN'), rbc: () => 'batter',
    esc: value => String(value).replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    confettiTimer: null, confettiInterval: null, unsoldTimer: null,
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; }, clearTimeout(id) { timers.delete(id); },
  });
  const original = fs.readFileSync('index.html', 'utf8').split('// CELEBRATION')[1].split('</script>')[0];
  vm.runInContext(original, context);
  vm.runInContext(fs.readFileSync('dashboard/public/auction-feedback.js', 'utf8'), context);
  const unsafeName = '<img src=x onerror=alert(1)>';
  context.showSoldCelebration(unsafeName, 'Batsman', 12500, '<Sample XI>', '#67dfc4');
  assert.equal(element('soldCelebration').style.display, 'block');
  assert.equal(element('soldPlayerName').textContent, unsafeName);
  assert.equal(element('soldPriceEl').textContent, '₹12,500');
  assert.match(element('soldTeamEl').innerHTML, /&lt;Sample XI&gt;/);
  context.showUnsoldStamp('Sample Player');
  assert.equal(element('soldCelebration').style.display, 'none');
  assert.equal(element('unsoldStamp').style.display, 'block');
  assert.equal(element('unsoldPlayerName').textContent, 'Sample Player');
  listeners.get('keydown')({ key: 'Escape' });
  assert.equal(element('unsoldStamp').style.display, 'none');
  context.showSoldCelebration('Another Player', 'Bowler', 3000, 'Team B', '#67dfc4');
  assert.equal(element('unsoldStamp').style.display, 'none');
  assert.equal(element('soldCelebration').style.display, 'block');
});

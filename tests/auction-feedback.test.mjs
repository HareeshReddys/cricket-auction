import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('sold and unsold outcomes are plain text without fullscreen animation', () => {
  const messages = [];
  const sold = { style: { display: 'none' } }, unsold = { style: { display: 'none' } };
  const context = vm.createContext({
    document: { getElementById: id => id === 'soldCelebration' ? sold : unsold },
    notify: message => messages.push(message), fmt: value => '₹' + value.toLocaleString('en-IN'),
  });
  vm.runInContext(fs.readFileSync('dashboard/public/auction-feedback.js', 'utf8'), context);
  context.showSoldCelebration('Sample Player', 'Batsman', 12500, 'Sample XI');
  assert.equal(messages[0], 'Sample Player sold to Sample XI for ₹12,500.');
  context.showUnsoldStamp('Sample Player');
  assert.equal(messages[1], 'Sample Player marked unsold.');
  assert.equal(sold.style.display, 'none');
  assert.equal(unsold.style.display, 'none');
  context.hideSoldCelebration();
  assert.equal(sold.style.display, 'none');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source = await fs.readFile(new URL('../dashboard/public/auction-draw.js', import.meta.url), 'utf8');
function fixture() {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', appendChild() {}, insertBefore() {} });
    return elements.get(id);
  }
  const calls = [], feedback = [];
  const c = vm.createContext({
    document: { getElementById: element, createElement: () => ({ innerHTML: '' }), querySelector: element },
    auctPlayers: [
      { id: 'a', name: 'Alice', status: 'unsold', basePrice: 100, role: 'Batter', photo: 'https://example.test/alice.jpg' },
      { id: 'b', name: 'Bob', status: 'unsold', basePrice: 100 },
      { id: 'c', name: 'Pending', status: 'pending', basePrice: 100 },
      { id: 'd', name: 'Sold', status: 'sold', basePrice: 100, soldTo: 't', soldPrice: 100 },
      { id: 'e', name: 'Rejected', status: 'unsold', basePrice: 100 },
    ],
    allPlayers: ['a', 'b', 'c', 'd', 'e'].map(id => ({ RegID: id, Status: id === 'e' ? 'Rejected' : 'Verified' })),
    teams: [{ id: 't', name: 'Titans', budget: 500, color: '#aabbcc' }],
    mutationPending: false, fetchPending: false, currentTournament: { settings: { archived: false } },
    esc: s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    fmt: n => '₹' + n, isPhotoURL: s => !!s, previewURL: s => s,
    updateAll() {}, goPage() {}, showSoldCelebration(...args) { feedback.push({ type: 'sold', args }); }, showUnsoldStamp(name) { feedback.push({ type: 'unsold', name }); },
    announcedPlayerId: null, publishLivePlayer() {},
    registrationDetailsMarkup() { return ''; },
    playerIdentityMarkup() { return '<div>Player P-001 · From: Hyderabad</div>'; },
    Math: { random: () => 0, floor: Math.floor },
  });
  c.saveAuctionToSheet = async (teams, state) => {
    calls.push({ teams, state });
    c.auctPlayers = state.map(p => ({ ...c.auctPlayers.find(a => a.id === p.id), ...p }));
    return true;
  };
  vm.runInContext(source, c);
  return { c, calls, feedback, element, html: () => element('randomDrawContent').innerHTML };
}

test('draw includes pending and unsold players, excludes sold and unverified players, and hides identity until reveal', () => {
  const { c, html } = fixture();
  assert.deepEqual(Array.from(c.drawEligiblePlayers(), p => p.id), ['a', 'b', 'c']);
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'a');
  assert.doesNotMatch(html(), /Alice|alice.jpg/);
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'a');
  c.revealDrawPlayer();
  assert.match(html(), /Alice/);
  assert.match(html(), /alice.jpg/);
  c.skipDrawPlayer();
  assert.equal(c.auctPlayers[0].status, 'unsold');
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'b');
  c.skipDrawPlayer();
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'c');
  c.revealDrawPlayer();
  c.skipDrawPlayer();
  assert.equal(c.auctPlayers[2].status, 'pending');
  assert.equal(c.drawAvailablePlayers().length, 0);
  c.startNextDrawRound();
  assert.equal(c.randomDraw.round, 2);
  assert.equal(c.drawAvailablePlayers().length, 3);
});

test('a pending player can be drawn and sold directly without being marked unsold first', async () => {
  const { c, calls } = fixture();
  c.Math.random = () => 0.99;
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'c');
  c.revealDrawPlayer();
  c.randomDraw.team = 't';
  c.randomDraw.price = '100';
  await c.confirmDrawSale();
  const sold = calls[0].state.find(p => p.id === 'c');
  assert.equal(sold.status, 'sold');
  assert.equal(sold.soldTo, 't');
  assert.equal(sold.soldPrice, 100);
  assert.equal(c.drawEligiblePlayers().some(p => p.id === 'c'), false);
});

test('only revealing a draw announces the player to the audience, and skipping clears the announcement', () => {
  const { c } = fixture();
  const announcements = [];
  c.publishLivePlayer = id => { c.announcedPlayerId = id; announcements.push(id); };
  c.drawRandomPlayer();
  assert.deepEqual(announcements, []);
  c.revealDrawPlayer();
  assert.deepEqual(announcements, ['a']);
  c.skipDrawPlayer();
  assert.deepEqual(announcements, ['a', null]);
});

test('sale checks reveal, team, integer price, base price and remaining budget before persisting', async () => {
  const { c, calls } = fixture();
  c.drawRandomPlayer();
  c.randomDraw.team = 't';
  await c.confirmDrawSale();
  assert.equal(calls.length, 0);
  c.revealDrawPlayer();
  for (const price of ['', '99', '-1', '100.5', '501', 'Infinity']) {
    c.randomDraw.price = price;
    await c.confirmDrawSale();
    assert.equal(calls.length, 0);
  }
  c.randomDraw.price = '200';
  c.randomDraw.team = 'missing';
  await c.confirmDrawSale();
  assert.equal(calls.length, 0);
  c.randomDraw.team = 't';
  await c.confirmDrawSale();
  const sold = calls[0].state.find(p => p.id === 'a');
  assert.equal(sold.status, 'sold');
  assert.equal(sold.soldTo, 't');
  assert.equal(sold.soldPrice, 200);
  assert.equal(sold.isFree, false);
  assert.equal(c.randomDraw.id, null);
  assert.match(c.randomDraw.message, /Alice sold to Titans/);
});

test('failed save keeps selection and does not optimistically change records; duplicate save is blocked', async () => {
  const { c, calls } = fixture();
  c.drawRandomPlayer(); c.revealDrawPlayer(); c.randomDraw.team = 't';
  let finish;
  let requests = 0;
  c.saveAuctionToSheet = () => { requests++; return new Promise(resolve => { finish = resolve; }); };
  const saving = c.confirmDrawSale();
  await c.confirmDrawSale();
  assert.equal(requests, 1);
  assert.equal(c.auctPlayers[0].status, 'unsold');
  assert.equal(c.teams[0].budget, 500);
  finish(false); await saving;
  assert.equal(c.randomDraw.id, 'a');
  assert.equal(c.randomDraw.revealed, true);
  assert.equal(c.randomDraw.saving, false);
  assert.equal(calls.length, 0);
});

test('refresh removes an ineligible selection and actions respect archive and in-flight requests', () => {
  const { c, html } = fixture();
  c.fetchPending = true; c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, null);
  c.fetchPending = false;
  c.currentTournament.settings.archived = true; c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, null);
  c.currentTournament.settings.archived = false; c.drawRandomPlayer();
  c.auctPlayers[0].status = 'sold'; c.updateAll();
  assert.equal(c.randomDraw.id, null);
  assert.match(html(), /no longer eligible/);
});

test('Random Draw Unsold requires reveal, saves without a team, clears the live player and returns next round', async () => {
  const { c, calls, html } = fixture();
  const announcements = [];
  c.publishLivePlayer = id => { c.announcedPlayerId = id; announcements.push(id); };
  c.Math.random = () => 0.99;
  c.drawRandomPlayer();
  assert.equal(c.randomDraw.id, 'c');
  assert.doesNotMatch(html(), /markDrawUnsold/);
  await c.markDrawUnsold();
  assert.equal(calls.length, 0);
  c.revealDrawPlayer();
  assert.match(html(), /onclick="markDrawUnsold\(\)"[^>]*>Unsold</);
  assert.equal(c.randomDraw.team, '');
  await c.markDrawUnsold();
  assert.equal(calls.length, 1);
  const unsold = calls[0].state.find(p => p.id === 'c');
  assert.equal(unsold.status, 'unsold');
  assert.equal(unsold.soldTo, null);
  assert.equal(unsold.soldPrice, 0);
  assert.equal(unsold.isFree, false);
  assert.equal(c.teams[0].budget, 500);
  assert.equal(c.randomDraw.id, null);
  assert.deepEqual(announcements, ['c', null]);
  assert.match(c.randomDraw.message, /Pending marked unsold/);
  assert.equal(c.drawAvailablePlayers().some(p => p.id === 'c'), false);
  c.drawRandomPlayer(); c.skipDrawPlayer();
  c.drawRandomPlayer(); c.skipDrawPlayer();
  c.startNextDrawRound();
  assert.equal(c.drawAvailablePlayers().some(p => p.id === 'c'), true);
});

test('unsold failures preserve the revealed selection, block duplicate actions and keep budgets unchanged', async () => {
  const { c } = fixture();
  c.Math.random = () => 0.99;
  c.drawRandomPlayer(); c.revealDrawPlayer();
  let finish, requests = 0;
  c.saveAuctionToSheet = () => { requests++; return new Promise(resolve => { finish = resolve; }); };
  const saving = c.markDrawUnsold();
  await c.markDrawUnsold();
  c.skipDrawPlayer();
  c.randomDraw.team = 't';
  await c.confirmDrawSale();
  assert.equal(requests, 1);
  assert.equal(c.auctPlayers[2].status, 'pending');
  assert.equal(c.randomDraw.id, 'c');
  finish(false); await saving;
  assert.equal(c.randomDraw.id, 'c');
  assert.equal(c.randomDraw.revealed, true);
  assert.equal(c.randomDraw.saving, false);
  assert.equal(c.randomDraw.seen.has('c'), false);
  assert.equal(c.teams[0].budget, 500);
  assert.match(c.randomDraw.message, /could not be saved/);
  c.currentTournament.settings.archived = true;
  await c.markDrawUnsold();
  assert.equal(requests, 1);
  c.currentTournament.settings.archived = false;
  c.fetchPending = true;
  await c.markDrawUnsold();
  assert.equal(requests, 1);
});


test('Sold opens team and amount inputs; selecting a team does not replace the native dropdown', () => {
  const { c, html, element } = fixture();
  c.drawRandomPlayer(); c.revealDrawPlayer();
  assert.match(html(), /onclick="openDrawSale\(\)"[^>]*>Sold</);
  assert.doesNotMatch(html(), /id="drawTeam"/);
  c.openDrawSale();
  assert.match(html(), /id="drawTeam"/);
  assert.match(html(), /Sold amount/);
  const before = html();
  c.selectDrawTeam('t');
  assert.equal(c.randomDraw.team, 't');
  assert.equal(element('drawConfirmSale').disabled, false);
  assert.equal(html(), before);
});

test('a completed background refresh re-enables Random Draw controls and preserves team and amount', async () => {
  const { c, html } = fixture();
  c.drawRandomPlayer(); c.revealDrawPlayer(); c.openDrawSale();
  c.selectDrawTeam('t'); c.randomDraw.price = '200';
  const runtime = await fs.readFile(new URL('../dashboard/public/auction-runtime.js', import.meta.url), 'utf8');
  vm.runInContext(runtime.match(/^loadData=async function.*$/m)[0], c);
  c.snapshot = async () => {
    assert.equal(c.fetchPending, true);
    c.renderRandomDraw();
    assert.match(html(), /id="drawTeam"[^>]* disabled/);
  };
  await c.loadData();
  assert.equal(c.fetchPending, false);
  assert.doesNotMatch(html(), /id="drawTeam"[^>]* disabled/);
  assert.match(html(), /value="t" selected/);
  assert.match(html(), /id="drawPrice"[^>]*value="200"/);
});

test('draw feedback is displayed only after successful saves, and unsold needs no team or amount', async () => {
  const { c, feedback } = fixture();
  c.drawRandomPlayer(); c.revealDrawPlayer();
  c.randomDraw.price = '';
  await c.markDrawUnsold();
  assert.deepEqual(feedback, [{ type: 'unsold', name: 'Alice' }]);
  c.drawRandomPlayer(); c.revealDrawPlayer(); c.randomDraw.team = 't'; c.randomDraw.price = '200';
  c.saveAuctionToSheet = async () => false;
  await c.confirmDrawSale();
  assert.equal(feedback.length, 1);
  await c.markDrawUnsold();
  assert.equal(feedback.length, 1);
});

test('live-auction sale and unsold feedback wait for successful persistence', async () => {
  const { c, feedback, element } = fixture();
  const runtime = await fs.readFile(new URL('../dashboard/public/auction-runtime.js', import.meta.url), 'utf8');
  vm.runInContext(runtime.split('// Both outcomes are confirmed by the server before feedback is shown.')[1].split('// Poll only a')[0], c);
  c.closeM = () => {};
  c.bidPlayer = c.auctPlayers[2];
  element('bidInp').value = '200';
  let resolve, savedState;
  c.saveAuctionToSheet = async (_, state) => { savedState = state; return new Promise(done => { resolve = done; }); };
  const sale = c.assignTeam('t');
  assert.equal(feedback.length, 0);
  assert.equal(savedState.find(p => p.id === 'c').soldTo, 't');
  assert.equal(savedState.find(p => p.id === 'c').soldPrice, 200);
  resolve(true); await sale;
  assert.equal(feedback[0].type, 'sold');
  c.bidPlayer = c.auctPlayers[2];
  element('bidInp').value = '';
  const unsold = c.handleUnsold();
  assert.equal(feedback.length, 1);
  assert.equal(savedState.find(p => p.id === 'c').status, 'unsold');
  assert.equal(savedState.find(p => p.id === 'c').soldTo, null);
  resolve(false); await unsold;
  assert.equal(feedback.length, 1);
  assert.equal(c.bidPlayer.id, 'c');
  const retry = c.handleUnsold();
  resolve(true); await retry;
  assert.equal(feedback[1].type, 'unsold');
});

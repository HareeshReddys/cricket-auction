/* Random round for all verified, unassigned players. Auction records and budgets use the existing API. */
var randomDraw = { id: null, revealed: false, seen: new Set(), round: 1, team: '', price: '', saving: false, saleOpen: false, message: '' };

function drawEligiblePlayers() {
  return auctPlayers.filter(function(p) {
    return (p.status === 'pending' || p.status === 'unsold') && !p.soldTo && allPlayers.some(function(r) { return r.RegID === p.id && r.Status === 'Verified'; });
  });
}
function drawAvailablePlayers() {
  return drawEligiblePlayers().filter(function(p) { return !randomDraw.seen.has(p.id); });
}
function drawLocked() {
  return mutationPending || fetchPending || randomDraw.saving || !currentTournament || currentTournament.settings.archived;
}
function drawSelectedPlayer() {
  return drawEligiblePlayers().find(function(p) { return p.id === randomDraw.id; });
}
function drawRandomPlayer() {
  if (drawLocked() || randomDraw.id) return;
  var pool = drawAvailablePlayers();
  if (!pool.length) return;
  var p = pool[Math.floor(Math.random() * pool.length)];
  randomDraw.id = p.id;
  randomDraw.revealed = false;
  randomDraw.team = '';
  randomDraw.saleOpen = false;
  randomDraw.price = String(p.basePrice);
  randomDraw.message = '';
  renderRandomDraw();
}
function revealDrawPlayer() {
  if (drawLocked() || !drawSelectedPlayer()) return;
  randomDraw.revealed = true;
  publishLivePlayer(randomDraw.id);
  renderRandomDraw();
}
function skipDrawPlayer() {
  if (drawLocked() || !drawSelectedPlayer()) return;
  randomDraw.seen.add(randomDraw.id);
  if (announcedPlayerId === randomDraw.id) publishLivePlayer(null);
  randomDraw.id = null;
  randomDraw.message = 'Player skipped for this round and remains available for the next round.';
  renderRandomDraw();
}
function startNextDrawRound() {
  if (drawLocked() || randomDraw.id || drawAvailablePlayers().length) return;
  randomDraw.seen.clear();
  randomDraw.round++;
  randomDraw.message = 'New round ready. Skipped and unsold players are available again.';
  renderRandomDraw();
}
function openDrawSale() {
  if (drawLocked() || !randomDraw.revealed || !drawSelectedPlayer()) return;
  randomDraw.saleOpen = true;
  renderRandomDraw();
}
function selectDrawTeam(value) {
  randomDraw.team = value;
  var confirm = document.getElementById('drawConfirmSale');
  if (confirm) confirm.disabled = drawLocked() || !value;
}
async function confirmDrawSale() {
  if (drawLocked() || !randomDraw.revealed) return;
  var p = drawSelectedPlayer(), team = teams.find(function(t) { return t.id === randomDraw.team; });
  var price = Number(randomDraw.price);
  if (!p || !team || !randomDraw.price.trim() || !Number.isSafeInteger(price) || price < p.basePrice || price > team.budget) {
    randomDraw.message = 'Select a team and enter a whole-number price at least equal to the base price and within its remaining budget.';
    renderRandomDraw();
    return;
  }
  var id = p.id;
  randomDraw.saving = true;
  renderRandomDraw();
  // Keep local records unchanged until the server accepts the sale and refreshes.
  var state = auctPlayers.map(function(a) {
    return { id: a.id, basePrice: a.basePrice, status: a.id === id ? 'sold' : a.status,
      soldTo: a.id === id ? team.id : a.soldTo, soldPrice: a.id === id ? price : a.soldPrice,
      isFree: a.id === id ? false : !!a.isFree, comment: a.comment || '' };
  });
  try {
    var saved = await saveAuctionToSheet(teams, state);
    if (saved) {
      if (announcedPlayerId === id) publishLivePlayer(null);
      randomDraw.seen.add(id);
      randomDraw.id = null;
      randomDraw.message = p.name + ' sold to ' + team.name + ' for ' + fmt(price) + '. Team roster and budget updated.';
      showSoldCelebration(p.name, p.role, price, team.name, team.color);
    } else {
      randomDraw.message = 'Sale could not be confirmed. Check the connection or refresh message above before retrying.';
    }
  } finally {
    randomDraw.saving = false;
    renderRandomDraw();
  }
}
async function markDrawUnsold() {
  if (drawLocked() || !randomDraw.revealed) return;
  var p = drawSelectedPlayer();
  if (!p) return;
  var id = p.id;
  randomDraw.saving = true;
  renderRandomDraw();
  var state = auctPlayers.map(function(a) {
    return { id: a.id, basePrice: a.basePrice, status: a.id === id ? 'unsold' : a.status,
      soldTo: a.id === id ? null : a.soldTo, soldPrice: a.id === id ? 0 : a.soldPrice,
      isFree: a.id === id ? false : !!a.isFree, comment: a.comment || '' };
  });
  try {
    var saved = await saveAuctionToSheet(teams, state);
    if (saved) {
      if (announcedPlayerId === id) publishLivePlayer(null);
      randomDraw.seen.add(id);
      randomDraw.id = null;
      randomDraw.message = p.name + ' marked unsold. Available again in the next round.';
      showUnsoldStamp(p.name);
    } else {
      randomDraw.message = 'Unsold status could not be saved. Check the connection or refresh message above before retrying.';
    }
  } finally {
    randomDraw.saving = false;
    renderRandomDraw();
  }
}
function renderRandomDraw() {
  var el = document.getElementById('randomDrawContent');
  if (!el) return;
  var eligible = drawEligiblePlayers(), available = drawAvailablePlayers(), p = drawSelectedPlayer();
  if (randomDraw.id && !p && !randomDraw.saving) {
    randomDraw.id = null;
    randomDraw.message = 'The selected player is no longer eligible. Draw another player.';
  }
  var disabled = drawLocked() ? ' disabled' : '';
  document.getElementById('nb-draw').textContent = eligible.length;
  var html = '<div class="draw-heading"><div><div class="draw-eyebrow">PLAYER DRAW · ROUND ' + randomDraw.round + '</div><h1>Random Draw</h1><p>Draw any available player, reveal their card, then choose a team and sale price.</p></div>'
    + '<div class="draw-count"><strong>' + eligible.length + '</strong><span>Available players</span></div></div>'
    + '<div class="draw-summary">' + available.length + ' left to draw this round · Skipped and unsold players return next round. All verified players waiting for auction or marked unsold are eligible.</div>';
  if (currentTournament?.settings.archived) html += '<p class="draw-notice">This tournament is archived. Random Draw is read only.</p>';
  if (randomDraw.message) html += '<p class="draw-notice" role="status">' + esc(randomDraw.message) + '</p>';
  if (!p) {
    html += '<section class="draw-stage"><div class="draw-mystery" aria-hidden="true">?</div><h2>' + (!eligible.length ? 'No available players' : available.length ? 'Who gets the next chance?' : 'Round complete') + '</h2><p>'
      + (!eligible.length ? 'All verified, unassigned players appear here automatically. Players already assigned to teams are excluded.' : available.length ? 'Each player gets one draw per round. Reveal the card when you’re ready.' : 'Start the next round to draw from the remaining available players again.') + '</p>';
    if (available.length) html += '<button class="draw-button" onclick="drawRandomPlayer()"' + disabled + '>↻<span>Draw player</span></button>';
    else if (eligible.length) html += '<button class="btn btn-gold" onclick="startNextDrawRound()"' + disabled + '>Start next round</button>';
    html += '</section>';
  } else if (!randomDraw.revealed) {
    html += '<section class="draw-stage"><div class="draw-mystery" aria-hidden="true">?</div><h2>Your player is ready</h2><p>One player has been randomly selected. Reveal their identity to continue.</p><button class="btn btn-gold" onclick="revealDrawPlayer()"' + disabled + '>Reveal player</button><button class="btn btn-ghost" onclick="skipDrawPlayer()"' + disabled + '>Skip this draw</button></section>';
  } else {
    html += '<section class="draw-result"><div class="draw-profile"><div class="draw-player">';
    if (isPhotoURL(p.photo)) html += '<img class="draw-photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + '"/>';
    else html += '<div class="draw-photo draw-placeholder" aria-label="No player photo">🏏</div>';
    html += '</div><div class="draw-player-details"><h2>' + esc(p.name) + '</h2>' + playerIdentityMarkup(p.id, true) + '<p>' + esc(p.role) + '</p><p>Base price <strong>' + fmt(p.basePrice) + '</strong></p>'
      + (p.availability ? '<p>' + esc(p.availability) + '</p>' : '') + registrationDetailsMarkup(p.id) + '</div></div><div class="draw-sale"><h2>Auction decision</h2>';
    if (randomDraw.saleOpen) {
      html += '<p>Choose the winning team and sold amount, then confirm the sale.</p><label for="drawTeam">Team</label><select class="inp" id="drawTeam" onchange="selectDrawTeam(this.value)"' + disabled + '><option value="">Choose a team</option>';
      teams.forEach(function(t) {
        html += '<option value="' + esc(t.id) + '"' + (t.id === randomDraw.team ? ' selected' : '') + (t.budget < p.basePrice ? ' disabled' : '') + '>' + esc(t.name) + ' · ' + fmt(t.budget) + ' left' + (t.budget < p.basePrice ? ' (low budget)' : '') + '</option>';
      });
      html += '</select><label for="drawPrice">Sold amount</label><input class="inp" id="drawPrice" type="number" min="' + p.basePrice + '" step="1" value="' + esc(randomDraw.price) + '" oninput="randomDraw.price=this.value"' + disabled + '/><p class="draw-hint">Minimum ' + fmt(p.basePrice) + '. Team budgets are checked before saving.</p>'
        + (!teams.length ? '<p class="draw-notice">Add a team in Auction Setup to assign this player.</p>' : '');
    } else {
      html += '<p>Sold: choose a team and amount. Unsold: no team or amount needed.</p>';
    }
    html += '<div class="draw-actions">' + (randomDraw.saleOpen
      ? '<button id="drawConfirmSale" class="btn btn-gold" onclick="confirmDrawSale()"' + (disabled || (!randomDraw.team ? ' disabled' : '')) + '>' + (randomDraw.saving ? 'Saving…' : 'Confirm sold') + '</button>'
      : '<button class="btn btn-gold" onclick="openDrawSale()"' + disabled + '>Sold</button>')
      + '<button class="btn draw-unsold" onclick="markDrawUnsold()"' + disabled + '>Unsold</button><button class="btn btn-ghost" onclick="skipDrawPlayer()"' + disabled + '>Skip this round</button></div></div></section>';

  }
  el.innerHTML = html;
}

var drawNav = document.createElement('button');
drawNav.className = 'nav-btn';
drawNav.innerHTML = 'Random Draw <span class="nbadge" id="nb-draw">0</span>';
drawNav.onclick = function() { goPage('random-draw', drawNav); renderRandomDraw(); };
document.querySelector('.nav').appendChild(drawNav);
var drawPage = document.createElement('div');
drawPage.id = 'page-random-draw';
drawPage.className = 'page';
drawPage.innerHTML = '<div class="container" id="randomDrawContent"></div>';
document.getElementById('app').insertBefore(drawPage, document.querySelector('.auction-creator-footer'));
var updateBeforeRandomDraw = updateAll;
updateAll = function() { updateBeforeRandomDraw(); renderRandomDraw(); };
renderRandomDraw();

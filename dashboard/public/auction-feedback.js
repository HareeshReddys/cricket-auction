/* Original, silent cricket feedback for both auction sales and Random Draw. */
(function () {
  var timer = null;
  var shot = '<svg viewBox="0 0 420 220" aria-hidden="true" focusable="false"><ellipse cx="210" cy="205" rx="190" ry="46" fill="#246c59"/><path d="m70 213 202-62 65 21-182 48" fill="#bca779"/><path d="m257 164 63 19" stroke="#fff2cf" stroke-width="2"/><g stroke="#f6dfaa" stroke-width="4"><path d="M276 168v-43m10 46v-43m10 46v-43m-25-5 30 9"/></g><g fill="#b5e7dd"><circle cx="322" cy="77" r="14"/><path d="m307 94 25-2 12 53-36 2Z"/><path d="m310 144-11 49m29-49 26 45" fill="none" stroke="#b5e7dd" stroke-width="13" stroke-linecap="round"/></g><g class="result-bat"><path d="m322 105-30 24-13-20" fill="none" stroke="#b5e7dd" stroke-width="10" stroke-linecap="round"/><path d="M279 108v-24" stroke="#73cbb6" stroke-width="7"/><path d="M270 81h18V32q-9-8-18 0Z" fill="#f0d8a4"/></g><g class="result-shot-ball"><circle r="8" fill="#ee6c7e"/><path d="M-2-7Q3 0-2 7" fill="none" stroke="#fff" stroke-width="1.2"/></g><path d="M360 41h17m-8-8v16" stroke="#97e6cf" opacity=".5"/></svg>';
  var umpire = '<svg viewBox="0 0 260 220" aria-hidden="true" focusable="false"><ellipse cx="130" cy="207" rx="75" ry="9" fill="#0004"/><path d="m109 148-5 56m41-56 11 56" stroke="#293b53" stroke-width="20" stroke-linecap="round"/><path d="M105 86h42l10 73h-63Z" fill="#f0f5f8"/><circle cx="126" cy="65" r="20" fill="#d7a47d"/><path d="M97 55h59m-49-3 4-15h29l6 15" stroke="#f0f5f8" stroke-width="9" stroke-linecap="round"/><path d="m103 96-23 39 18 16" fill="none" stroke="#f0f5f8" stroke-width="14" stroke-linecap="round"/><g class="result-umpire-arm"><path d="m145 96 32-15V44" fill="none" stroke="#f0f5f8" stroke-width="14" stroke-linecap="round"/><path d="M177 44V23" stroke="#d7a47d" stroke-width="9" stroke-linecap="round"/><circle cx="177" cy="43" r="7" fill="#d7a47d"/></g></svg>';
  function close() {
    clearTimeout(timer);
    stopConfetti();
    ['soldCelebration', 'unsoldStamp'].forEach(function (id) { document.getElementById(id).style.display = 'none'; });
  }
  function open(id, content) {
    close();
    var overlay = document.getElementById(id);
    overlay.className = 'cricket-result-overlay';
    overlay.innerHTML = '<section class="cricket-result-card" role="status" aria-live="polite">' + content + '<button type="button" class="cricket-result-close" aria-label="Close auction result">✕</button><small class="cricket-result-hint">Click outside or press Esc to continue</small></section>';
    overlay.style.display = 'grid';
    overlay.querySelector('button').onclick = close;
    timer = setTimeout(close, 5500);
    return overlay;
  }
  showSoldCelebration = function (name, role, price, team, color) {
    var overlay = open('soldCelebration', '<div class="result-kicker">WHAT A SHOT!</div><div class="result-cricket-art">' + shot + '</div><div class="result-scoreboard"><span>SOLD FOR</span><strong id="soldPriceEl"></strong></div><h2 id="soldPlayerName"></h2><p id="soldTeamEl"></p>');
    overlay.querySelector('#soldPriceEl').textContent = fmt(price);
    overlay.querySelector('#soldPlayerName').textContent = name;
    overlay.querySelector('#soldTeamEl').textContent = 'Sold to ' + team;
  };
  hideSoldCelebration = close;
  showUnsoldStamp = function (name) {
    var overlay = open('unsoldStamp', '<div class="result-kicker">THE UMPIRE’S CALL</div><div class="result-cricket-art result-umpire">' + umpire + '</div><div class="result-out">OUT</div><div class="result-unsold-label">UNSOLD</div><h2 id="unsoldPlayerName"></h2><p>Another chance in the next round.</p>');
    overlay.querySelector('#unsoldPlayerName').textContent = name;
  };
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
  document.addEventListener('click', function (event) { if (event.target.classList?.contains('cricket-result-overlay')) close(); });
})();

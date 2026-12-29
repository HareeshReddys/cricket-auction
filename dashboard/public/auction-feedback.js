/* Plain auction outcomes. No fullscreen overlays, confetti or outcome animations. */
function hideSoldCelebration() {
  ['soldCelebration', 'unsoldStamp'].forEach(function(id) {
    var element = document.getElementById(id);
    if (element) element.style.display = 'none';
  });
}
function showSoldCelebration(name, role, price, team) {
  notify(name + ' sold to ' + team + ' for ' + fmt(price) + '.');
}
function showUnsoldStamp(name) {
  notify(name + ' marked unsold.');
}

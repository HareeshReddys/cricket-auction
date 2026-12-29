/* Use the original sold celebration and unsold stamp after a confirmed save. */
var originalSoldFeedback = showSoldCelebration;
var originalUnsoldFeedback = showUnsoldStamp;
hideSoldCelebration = function() {
  if (confettiTimer) clearTimeout(confettiTimer);
  stopConfetti();
  var overlay = document.getElementById('soldCelebration');
  if (overlay) overlay.style.display = 'none';
};
showSoldCelebration = function(name, role, price, team, color) {
  hideUnsoldFeedback();
  originalSoldFeedback(name, role, price, team, color);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) stopConfetti();
};
function hideUnsoldFeedback() {
  if (unsoldTimer) clearTimeout(unsoldTimer);
  var overlay = document.getElementById('unsoldStamp');
  if (overlay) overlay.style.display = 'none';
}
showUnsoldStamp = function(name) {
  hideSoldCelebration();
  originalUnsoldFeedback(name);
};
document.addEventListener('keydown', function(event) {
  if (event.key === 'Escape') { hideSoldCelebration(); hideUnsoldFeedback(); }
});

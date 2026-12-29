import { useEffect } from 'react';

// Progressive enhancement: content stays visible if motion or browser support is unavailable.
const revealTargets = [
  '.home-section-heading', '.home-overview-heading', '.home-features > article',
  '.home-steps > article', '.home-payments > div', '.home-destination-grid > a',
  '.home-contact-cta > div', '.home-live-now', '.tournament-summary',
  '.tournament-card', '.spectator-team-card', '.squad-player', '.dashboard-footer',
].join(',');

export function useScrollReveal() {
  useEffect(() => {
    if (!('IntersectionObserver' in window) || !('animate' in Element.prototype)) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const seen = new WeakSet<Element>();
    const animations = new Map<Element, Animation>();
    let observer: IntersectionObserver | undefined;
    let frame = 0;
    const finish = (element: Element) => {
      animations.get(element)?.cancel();
      animations.delete(element);
    };
    const scan = () => {
      frame = 0;
      if (preference.matches || !observer) return;
      document.querySelectorAll(revealTargets).forEach(element => {
        if (seen.has(element)) return;
        seen.add(element);
        const rect = element.getBoundingClientRect();
        // Only reveal content reached by scrolling; never replay on a polling refresh.
        if (rect.top >= window.innerHeight - 24) observer!.observe(element);
      });
    };
    const configure = () => {
      observer?.disconnect();
      animations.forEach(animation => animation.cancel());
      animations.clear();
      if (preference.matches) return;
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          observer!.unobserve(entry.target);
          if (entry.target.contains(document.activeElement)) return;
          const animation = entry.target.animate([
            { opacity: 0.3, transform: 'translateY(22px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ], { duration: 580, easing: 'cubic-bezier(.2,.7,.2,1)' });
          animations.set(entry.target, animation);
          animation.onfinish = () => finish(entry.target);
        });
      }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });
      scan();
    };
    const mutations = new MutationObserver(records => {
      if (records.some(record => record.addedNodes.length) && !frame)
        frame = requestAnimationFrame(scan);
      animations.forEach((_, element) => { if (!element.isConnected) finish(element); });
    });
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      animations.forEach((_, element) => { if (element.contains(event.target as Element)) finish(element); });
    };
    configure();
    mutations.observe(document.getElementById('root')!, { childList: true, subtree: true });
    preference.addEventListener('change', configure);
    document.addEventListener('focusin', focus);
    return () => {
      observer?.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      animations.forEach(animation => animation.cancel());
      preference.removeEventListener('change', configure);
      document.removeEventListener('focusin', focus);
    };
  }, []);
}

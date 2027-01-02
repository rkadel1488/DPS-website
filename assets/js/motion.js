/* Scroll motion for every page, with GSAP ScrollTrigger. main.js loads it, except for visitors who ask for less motion.
   Without this file the pages are complete, just still. */
(() => {
  gsap.registerPlugin(ScrollTrigger);

  // Blocks below the screen rise in as they are reached. Only the outermost match moves.
  const blocks = '.section-header, .card, .about-split-layout > *, .about-media-stack, .about-text-content, .stat-item, .bento-tile, .course-card, .video-card, .testimonial-card, .faq-item, .admission-form-wrap, .added-picture';
  const items = gsap.utils.toArray(blocks).filter(el =>
    !el.parentElement.closest(blocks) && el.getBoundingClientRect().top > innerHeight);
  // The CSS hover transitions would fight with GSAP, so they pause until each block has arrived.
  gsap.set(items, { opacity: 0, y: 32, transition: 'none' });
  ScrollTrigger.batch(items, {
    start: 'top 92%',
    once: true,
    onEnter: batch => gsap.to(batch, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: i => Math.min(i, 5) * 0.08, clearProps: 'opacity,transform,transition' }),
  });

  // Home page: the crest lifts away as the page scrolls past the opening.
  if (document.querySelector('.intro')) {
    gsap.to('.intro .hero-video-content', { yPercent: -24, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.intro', start: 'top top', end: 'bottom 30%', scrub: true } });
  }

  // Home page: the milestone line draws with the scroll, and each year lights up as it passes.
  const timeline = document.querySelector('.timeline');
  if (timeline) {
    const steps = [...timeline.children];
    const light = p => steps.forEach((step, i) => step.classList.toggle('ahead', p < i / steps.length));
    light(0);
    gsap.fromTo(timeline, { '--p': 0 }, {
      '--p': 1, ease: 'none',
      scrollTrigger: { trigger: timeline, start: 'top 85%', end: 'bottom 60%', scrub: 0.4 },
      onUpdate() { light(this.progress()); },
    });
  }

  // Late pictures, filters and opened answers change the page height, so measure again.
  let wait;
  new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => ScrollTrigger.refresh(), 200); }).observe(document.body);
})();

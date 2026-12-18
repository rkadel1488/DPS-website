/* Effects for the polished redesign. Without this file the page is complete, just still. */
document.addEventListener('DOMContentLoaded', () => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Headlines rise in word by word.
  document.querySelectorAll('.hero-title').forEach(title => {
    const words = title.textContent.trim().split(/\s+/);
    title.replaceChildren(...words.flatMap((text, i) => {
      const word = document.createElement('span');
      const inner = document.createElement('span');
      word.className = 'word';
      inner.style.setProperty('--i', i);
      inner.textContent = text;
      word.append(inner);
      return [word, ' '];
    }));
  });

  // Pause button for the opening video.
  const video = document.getElementById('introVideo');
  const pause = document.querySelector('.intro-pause');
  pause.addEventListener('click', () => (video.paused ? video.play() : video.pause()));
  const showState = () => {
    pause.setAttribute('aria-label', video.paused ? 'Play background video' : 'Pause background video');
    pause.firstElementChild.className = `fa-solid fa-${video.paused ? 'play' : 'pause'}`;
  };
  ['play', 'pause'].forEach(name => video.addEventListener(name, showState));
  showState();

  // Photo strip: arrows, and back to the start when a filter is chosen.
  const strip = document.querySelector('.gallery-grid');
  const slide = (dir) => strip.scrollBy({ left: dir * strip.clientWidth * 0.7, behavior: still ? 'auto' : 'smooth' });
  document.querySelector('[data-strip="prev"]').addEventListener('click', () => slide(-1));
  document.querySelector('[data-strip="next"]').addEventListener('click', () => slide(1));
  document.querySelectorAll('.filter-btn').forEach(btn => btn.addEventListener('click', () => strip.scrollTo({ left: 0 })));

  // Light under the cursor on buttons.
  document.addEventListener('pointermove', (e) => {
    const btn = e.target.closest?.('.btn');
    if (!btn) return;
    const box = btn.getBoundingClientRect();
    btn.style.setProperty('--mx', `${e.clientX - box.left}px`);
    btn.style.setProperty('--my', `${e.clientY - box.top}px`);
  }, { passive: true });

  if (still) return;

  // Partner logos: repeat the row so it can loop without a gap.
  const partners = document.querySelector('.partners-wrap');
  const track = document.createElement('div');
  track.className = 'partners-track';
  track.append(...partners.children);
  const logos = [...track.children];
  for (let i = 0; i < 3; i++) {
    logos.forEach(logo => {
      const copy = logo.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.append(copy);
    });
  }
  partners.append(track);

  // Sections fade up once; neighbours follow each other.
  const seen = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    seen.unobserve(target);
    target.classList.add('seen');
    // Then hand the element back to its own hover transitions.
    setTimeout(() => target.classList.remove('reveal', 'seen'), 1600);
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.section-header, .about-media-stack, .about-text-content, .stat-item, .bento-tile, .course-card, .video-card, .testimonial-card, .faq-item, .admission-form-wrap').forEach(el => {
    el.style.setProperty('--d', `${Math.min([...el.parentElement.children].indexOf(el), 5) * 80}ms`);
    el.classList.add('reveal');
    seen.observe(el);
  });

  // Milestone line follows the scroll position.
  const timeline = document.querySelector('.timeline');
  const steps = [...timeline.children];
  let queued = false;
  const draw = () => {
    queued = false;
    const box = timeline.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - box.top) / (box.height + innerHeight * 0.25)));
    timeline.style.setProperty('--p', p);
    steps.forEach((step, i) => step.classList.toggle('ahead', p < i / steps.length));
  };
  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(draw); }
  }, { passive: true });
  addEventListener('resize', draw);
  draw();
});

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

  if (still) return;

  // The 3D ridge comes after everything else, and never for visitors who save data.
  if (!navigator.connection?.saveData) {
    addEventListener('load', () => import('./hero-3d.js')
      .then(({ startHero }) => startHero(document.querySelector('.intro'), video))
      .catch(() => {})); // no 3D here: the video opening stays as it is
  }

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
});

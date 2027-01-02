/**
 * DELHI PUBLIC SCHOOL, BIRATNAGAR
 * Master Interactive Scripts
 */

const SCRIPTS = document.currentScript.src.replace(/[^/]*$/, '');

// Smooth scrolling to a section can be cut off while the page loads, so finish the jump afterwards.
window.addEventListener('load', () => {
  if (window.scrollY < 50) document.querySelector(':target')?.scrollIntoView({ behavior: 'instant' });
});

document.addEventListener('DOMContentLoaded', () => {
  initStickyNav();
  initMobileDrawer();
  initHeroSlider();
  initGalleryFilter();
  initStaffDirectory();
  initLightboxModal();
  initNoticePopup();
  initVideoModal();
  initFaqSearch();
  initStatsCounter();
  initForms();
  initBackgroundVideo();
  initCopyrightYear();
  initButtonLight();
  initMotion();
});

/* ==========================================================================
   1. STICKY NAVIGATION
   ========================================================================== */
function initStickyNav() {
  const nav = document.querySelector('.main-nav-wrapper');
  if (!nav) return;

  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      nav.classList.add('scrolled');
    } else {
      nav.classList.remove('scrolled');
    }
  }, { passive: true });
}

/* ==========================================================================
   2. MOBILE NAVIGATION DRAWER
   ========================================================================== */
function initMobileDrawer() {
  const toggleBtn = document.querySelector('.mobile-toggle-btn');
  const closeBtn = document.querySelector('.drawer-close-btn');
  const drawer = document.querySelector('.mobile-drawer');
  const overlay = document.querySelector('.mobile-drawer-overlay');

  if (!drawer || !toggleBtn) return;

  drawer.inert = true; // keep the closed menu out of keyboard and screen reader reach
  toggleBtn.setAttribute('aria-expanded', 'false');

  function openDrawer() {
    drawer.inert = false;
    toggleBtn.setAttribute('aria-expanded', 'true');
    closeBtn?.focus({ preventScroll: true });
    drawer.classList.add('open');
    if (overlay) overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    if (drawer.contains(document.activeElement)) toggleBtn.focus({ preventScroll: true });
    drawer.inert = true;
    toggleBtn.setAttribute('aria-expanded', 'false');
    drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  toggleBtn.addEventListener('click', openDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer.classList.contains('open')) closeDrawer();
  });
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (overlay) overlay.addEventListener('click', closeDrawer);

  // Close drawer on clicking inner anchor links
  drawer.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      closeDrawer();
    });
  });
}

/* ==========================================================================
   3. HERO SLIDER (7 SMART PILLARS)
   ========================================================================== */
function initHeroSlider() {
  const slider = document.querySelector('.hero-slider');
  if (!slider) return;

  const slides = slider.querySelectorAll('.hero-slide');
  const dotsContainer = document.querySelector('.hero-dots');
  const prevBtn = document.querySelector('.hero-arrow.prev');
  const nextBtn = document.querySelector('.hero-arrow.next');

  if (!slides.length) return;

  let current = 0;
  let timer = null;
  const interval = 5500;

  // Create indicator dots dynamically if container exists
  if (dotsContainer) {
    dotsContainer.innerHTML = '';
    slides.forEach((_, idx) => {
      const dot = document.createElement('button');
      dot.className = `hero-dot ${idx === 0 ? 'active' : ''}`;
      dot.setAttribute('aria-label', `Go to slide ${idx + 1}`);
      dot.addEventListener('click', () => {
        goToSlide(idx);
        restartTimer();
      });
      dotsContainer.appendChild(dot);
    });
  }

  const dots = dotsContainer ? dotsContainer.querySelectorAll('.hero-dot') : [];

  function updateSlides() {
    slides.forEach((slide, i) => {
      if (i === current) {
        slide.classList.add('active');
      } else {
        slide.classList.remove('active');
      }
    });

    dots.forEach((dot, i) => {
      if (i === current) {
        dot.classList.add('active');
      } else {
        dot.classList.remove('active');
      }
    });
  }

  function nextSlide() {
    current = (current + 1) % slides.length;
    updateSlides();
  }

  function prevSlide() {
    current = (current - 1 + slides.length) % slides.length;
    updateSlides();
  }

  function goToSlide(idx) {
    current = idx;
    updateSlides();
  }

  function startTimer() {
    clearInterval(timer); // a second timer would double the slide speed
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    timer = setInterval(nextSlide, interval);
  }

  function restartTimer() {
    clearInterval(timer);
    startTimer();
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      nextSlide();
      restartTimer();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      prevSlide();
      restartTimer();
    });
  }

  slider.addEventListener('mouseenter', () => clearInterval(timer));
  slider.addEventListener('mouseleave', () => startTimer());

  startTimer();
}

/* ==========================================================================
   4. CELEBRATION GALLERY FILTER
   ========================================================================== */
function initGalleryFilter() {
  const filterBtns = document.querySelectorAll('.gallery-filter-nav .filter-btn');
  const items = document.querySelectorAll('.gallery-grid .gallery-item');

  if (!filterBtns.length || !items.length) return;

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const filter = btn.getAttribute('data-filter');

      items.forEach(item => {
        const cat = item.getAttribute('data-category');
        if (filter === 'all' || cat === filter) {
          item.classList.remove('hidden');
        } else {
          item.classList.add('hidden');
        }
      });
    });
  });
}

/* ==========================================================================
   4B. FACULTY DIRECTORY SEARCH & FILTER
   ========================================================================== */
function initStaffDirectory() {
  const search = document.getElementById('staffSearch');
  if (!search) return;

  const btns = document.querySelectorAll('.staff-filters .filter-btn');
  const cards = document.querySelectorAll('.staff-card');
  let filter = 'all';

  const update = () => {
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    cards.forEach(card => {
      const text = card.querySelector('.staff-name').textContent + '\n' + card.querySelector('.staff-role').textContent;
      card.hidden = !(filter === 'all' || card.dataset.dept.split(' ').includes(filter)) || !text.toLowerCase().includes(query);
      if (!card.hidden) shown++;
    });
    document.getElementById('staffCount').textContent = shown;
    document.querySelector('.staff-empty').hidden = shown > 0;
  };

  search.addEventListener('input', update);
  btns.forEach(btn => btn.addEventListener('click', () => {
    filter = btn.dataset.filter;
    btns.forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-pressed', b === btn);
    });
    update();
  }));
  update(); // the browser may have kept an earlier search
}

/* ==========================================================================
   5. LIGHTBOX MODAL (FOR GALLERY & TIMELINE)
   ========================================================================== */
function initLightboxModal() {
  const modal = document.getElementById('lightboxModal');
  if (!modal) return;

  const modalImg = modal.querySelector('.lightbox-img');
  const modalTitle = modal.querySelector('.modal-title');
  const closeBtn = modal.querySelector('.modal-close-btn');

  // Trigger items
  const triggers = document.querySelectorAll('[data-lightbox]');

  triggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      const src = trigger.getAttribute('data-img-src') || trigger.querySelector('img')?.src;
      const title = trigger.getAttribute('data-caption') || trigger.querySelector('img')?.alt || 'DPS Biratnagar Photo';

      if (src && modalImg) {
        modalImg.src = src;
        if (modalTitle) modalTitle.textContent = title;
        modal.showModal();
      }
    });
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => modal.close());
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });
}

/* Pop-up notice on the home page: shown once per visit, and again when the picture changes. */
async function initNoticePopup() {
  const popup = document.querySelector('[data-notice="on"]');
  if (!popup) return;
  const img = popup.querySelector('img');
  const link = popup.querySelector('a');
  if (link.getAttribute('href') === '#') link.removeAttribute('href');
  popup.querySelector('.modal-close-btn').addEventListener('click', () => popup.close());
  popup.addEventListener('click', (e) => {
    if (e.target === popup) popup.close();
  });

  const seen = 'notice:' + img.getAttribute('src');
  // Storage can be blocked. The notice then shows on every visit to the page.
  try { if (sessionStorage.getItem(seen)) return; } catch { /* show it */ }
  try { await img.decode(); } catch { return; } // no empty box if the picture cannot load
  popup.showModal();
  try { sessionStorage.setItem(seen, '1'); } catch { /* shown again next time */ }
}

/* ==========================================================================
   6. ACCESSIBLE VIDEO PLAYER MODAL
   ========================================================================== */
function initVideoModal() {
  const modal = document.getElementById('videoModal');
  if (!modal) return;

  const iframe = modal.querySelector('iframe');
  const modalTitle = modal.querySelector('.modal-title');
  const closeBtn = modal.querySelector('.modal-close-btn');

  const triggers = document.querySelectorAll('[data-video-id]');

  triggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      const videoId = trigger.getAttribute('data-video-id');
      const title = trigger.getAttribute('data-video-title') || 'DPS Biratnagar Video';

      if (videoId && iframe) {
        iframe.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
        if (modalTitle) modalTitle.textContent = title;
        modal.showModal();
      }
    });
  });

  function stopAndClose() {
    if (iframe) iframe.src = '';
    modal.close();
  }

  if (closeBtn) closeBtn.addEventListener('click', stopAndClose);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) stopAndClose();
  });
  modal.addEventListener('cancel', () => {
    if (iframe) iframe.src = '';
  });
}

/* ==========================================================================
   7. INTERACTIVE FAQ INSTANT SEARCH
   ========================================================================== */
function initFaqSearch() {
  const input = document.getElementById('faqSearchInput');
  const items = document.querySelectorAll('.faq-accordion-list .faq-item');

  if (!input || !items.length) return;

  input.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();

    items.forEach(item => {
      const q = item.querySelector('.faq-question')?.textContent.toLowerCase() || '';
      const a = item.querySelector('.faq-answer')?.textContent.toLowerCase() || '';

      if (!query || q.includes(query) || a.includes(query)) {
        item.style.display = '';
        if (query) item.setAttribute('open', '');
      } else {
        item.style.display = 'none';
        item.removeAttribute('open');
      }
    });
  });
}

/* ==========================================================================
   8. ANIMATED STATS COUNTER
   ========================================================================== */
function initStatsCounter() {
  const statNumbers = document.querySelectorAll('.stat-number');
  if (!statNumbers.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.getAttribute('data-target'), 10);
        const prefix = el.getAttribute('data-prefix') || '';
        const suffix = el.getAttribute('data-suffix') || '';

        if (!isNaN(target)) {
          let count = 0;
          const duration = 1800;
          const stepTime = 25;
          const steps = duration / stepTime;
          const increment = target / steps;

          const counter = setInterval(() => {
            count += increment;
            if (count >= target) {
              el.textContent = `${prefix}${target}${suffix}`;
              clearInterval(counter);
            } else {
              el.textContent = `${prefix}${Math.floor(count)}${suffix}`;
            }
          }, stepTime);
        }
        obs.unobserve(el);
      }
    });
  }, { threshold: 0.25 });

  statNumbers.forEach(num => observer.observe(num));
}

/* ==========================================================================
   9. FORM SUBMISSION (ADMISSIONS, CONTACT, FEEDBACK, NEWSLETTER)
   ========================================================================== */
// Web app URL from google-form-receiver.gs (setup steps are in that file).
const FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycbz48w-2MhjC3pNw3Lq0s24-UnkYkeatPFIlbDhnz_X3nEXRZcqYuc8djgoowacMm8it/exec';

function initForms() {
  document.querySelectorAll('form[data-form]').forEach(form => {
    const message = document.createElement('div');
    message.setAttribute('role', 'status');
    form.after(message);
    const show = (kind, text) => {
      message.className = kind && `form-message ${kind}`;
      message.innerHTML = text; // only text written in this file or the page, never what a visitor typed
      if (kind) message.scrollIntoView({ block: 'nearest' });
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const originalText = btn.innerHTML;

      const data = new FormData(form);
      const body = new URLSearchParams({ form: form.dataset.form });
      new Set(data.keys()).forEach(key => body.set(key, data.getAll(key).join(', ')));

      show('', '');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';

      try {
        if (!FORM_ENDPOINT) throw new Error('FORM_ENDPOINT is not set in main.js');
        const response = await fetch(FORM_ENDPOINT, { method: 'POST', body });
        const result = await response.json();
        if (!result.ok) throw new Error('Submission was rejected');

        if (form.id === 'feedbackForm') showFeedbackSuccess();
        else show('success', form.dataset.success);
        form.reset();
      } catch (err) {
        console.error('Form submission failed:', err);
        show('error', 'Sorry, we could not confirm that your form was sent. Please try again, or contact us at <a href="tel:+9779820756608">+977 9820756608</a> or <a href="mailto:tn.dps2026@gmail.com">tn.dps2026@gmail.com</a>.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
      }
    });
  });
}

/* ==========================================================================
   10. BACKGROUND VIDEO AUTOPLAY HANDLER
   ========================================================================== */
function initBackgroundVideo() {
  const bgVideos = document.querySelectorAll('.video-background');
  if (!bgVideos.length) return;

  bgVideos.forEach(video => {
    video.muted = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      video.autoplay = false;
      video.pause();
      return;
    }
    const attemptPlay = () => {
      video.play().catch(() => {
        // Autoplay policy prevented playback, attach user event listeners
        const unlock = () => {
          video.play().catch(() => {});
          ['click', 'touchstart', 'scroll'].forEach(evt => {
            window.removeEventListener(evt, unlock);
          });
        };
        ['click', 'touchstart', 'scroll'].forEach(evt => {
          window.addEventListener(evt, unlock, { once: true, passive: true });
        });
      });
    };
    attemptPlay();
  });
}

/* ==========================================================================
   11. COPYRIGHT YEAR
   ========================================================================== */
function initCopyrightYear() {
  const text = document.querySelector('.footer-bottom div')?.firstChild;
  if (text) text.textContent = text.textContent.replace(/\b20\d\d\b/, new Date().getFullYear());
}

/* ==========================================================================
   12. MOTION
   ========================================================================== */
/* Light under the cursor on buttons. */
function initButtonLight() {
  document.addEventListener('pointermove', (e) => {
    const btn = e.target.closest?.('.btn');
    if (!btn) return;
    const box = btn.getBoundingClientRect();
    btn.style.setProperty('--mx', `${e.clientX - box.left}px`);
    btn.style.setProperty('--my', `${e.clientY - box.top}px`);
  }, { passive: true });
}

/* Loaded from here so that no page needs its own script tags. */
function initMotion() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ['vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'motion.js'].forEach(file => {
    const script = document.createElement('script');
    script.src = SCRIPTS + file;
    script.async = false; // keeps this order
    document.head.append(script);
  });
}

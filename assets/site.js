// Mobile menu toggle
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.querySelector('.menu-btn');
  const list = document.querySelector('nav ul');
  if (btn && list) btn.addEventListener('click', () => {
    const open = list.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
  });
  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
});

// Forms: send through FormSubmit without leaving the page; plain POST is the fallback.
document.querySelectorAll('form.js-form').forEach(form => {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const status = form.querySelector('.form-status');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    status.textContent = 'Sending...';
    try {
      const res = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
        method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || String(data.success) === 'false') throw new Error(data.message || res.status);
      form.reset();
      status.textContent = 'Thank you! It has been sent, and you will hear back by email.';
    } catch (err) {
      status.textContent = 'Sorry, that did not go through. Please email support@xpektgames.com instead.';
    } finally { btn.disabled = false; }
  });
});

// Gameplay clips: play while on screen, with a pause button. Without this script the browser's own controls show.
(() => {
  const clips = document.querySelectorAll('.clip video');
  if (!clips.length || !('IntersectionObserver' in window)) return;
  const ICONS = { play: '<path d="M3 1v14l11-7z"/>', pause: '<path d="M3 1h4v14H3zM9 1h4v14H9z"/>' };
  // Visitors who ask for less motion start with every clip paused.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stopped = new Set(calm ? clips : []);
  const play = v => v.play().catch(() => {});
  const seen = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) target.pause();
    else if (!stopped.has(target)) play(target);
  }), { threshold: .25 });
  clips.forEach(v => {
    v.controls = false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clip-toggle';
    const show = () => {
      btn.setAttribute('aria-label', v.paused ? 'Play clip' : 'Pause clip');
      btn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${v.paused ? ICONS.play : ICONS.pause}</svg>`;
    };
    btn.addEventListener('click', () => {
      if (v.paused) { stopped.delete(v); play(v); } else { stopped.add(v); v.pause(); }
    });
    v.addEventListener('play', show);
    v.addEventListener('pause', show);
    show();
    v.parentElement.append(btn);
    seen.observe(v);
  });
})();

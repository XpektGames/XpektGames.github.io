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
// FormSubmit can take very long to answer (even after the email arrived), so after a few seconds
// the visitor gets a ready-written email instead. Only a real answer is shown as a success.
const SLOW_AFTER = 5000;
document.querySelectorAll('form.js-form').forEach(form => {
  const status = form.querySelector('.form-status');
  const btn = form.querySelector('button[type=submit]');
  const email = form.action.split('/').pop();
  const say = (text, withEmail) => {
    status.textContent = text;
    if (!withEmail) return;
    const link = document.createElement('a');
    const fields = [...new FormData(form)].filter(([name]) => !name.startsWith('_'));
    link.href = 'mailto:' + email
      + '?subject=' + encodeURIComponent(form.elements._subject.value)
      + '&body=' + encodeURIComponent(fields.map(([name, value]) => name + ': ' + value).join('\r\n'));
    link.textContent = email;
    status.append(' ', link);
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    btn.disabled = true;
    say('Sending...');
    let slow = false;
    const timer = setTimeout(() => {
      slow = true;
      say("This is taking longer than usual and isn't confirmed yet. You can keep waiting, or send it by email instead:", true);
    }, SLOW_AFTER);
    let result = 'unknown';
    try {
      // keepalive lets the request finish even if the visitor leaves the page.
      const res = await fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
        method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form), keepalive: true
      });
      const data = await res.json().catch(() => ({}));
      if (String(data.success) === 'false' || (res.status >= 400 && res.status < 500)) result = 'failed';
      else if (res.ok) result = 'sent';
    } catch (err) {
      // A quick network error means it never left; after a long wait it may have arrived.
      if (!slow) result = 'failed';
    }
    clearTimeout(timer);
    btn.disabled = false;
    if (result === 'sent') {
      form.reset();
      say('Thank you! It has been sent, and you will hear back by email.');
    } else if (result === 'failed') {
      say('Sorry, that did not go through. Please try again, or send it by email:', true);
    } else {
      say("We couldn't confirm that it arrived. To be sure, please send it by email:", true);
    }
  });
});

// Gameplay clips: one at a time, with arrows; the text follows the clip.
// The clip on screen plays by itself (muted, looping) and has a pause button.
(() => {
  const root = document.querySelector('.clips');
  if (!root) return;
  const rows = [...root.querySelectorAll('.clip-row')];
  const clips = rows.map(r => r.querySelector('.clip'));
  const texts = rows.map(r => r.querySelector('.clip-text'));
  const videos = clips.map(c => c.querySelector('video'));
  const names = texts.map(t => t.querySelector('h3').textContent);

  const make = (tag, className, label, html = '') => {
    const el = document.createElement(tag);
    el.className = className;
    if (tag === 'button') el.type = 'button';
    if (label) el.setAttribute('aria-label', label);
    el.innerHTML = html;
    return el;
  };
  const chevron = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const stage = make('div', 'slider-stage');
  const panel = make('div', 'slider-text');
  const strip = make('div', 'slider-thumbs');
  const prev = make('button', 'slider-arrow slider-prev', 'Previous clip', chevron('M15 4l-8 8 8 8'));
  const next = make('button', 'slider-arrow slider-next', 'Next clip', chevron('M9 4l8 8-8 8'));
  const toggle = make('button', 'clip-toggle');
  const thumbs = videos.map((v, i) => {
    const b = make('button', '', names[i]);
    const img = new Image();
    img.src = v.getAttribute('poster').replace('.jpg', '-thumb.jpg');
    img.alt = '';
    b.append(img);
    b.addEventListener('click', () => go(i));
    return b;
  });
  strip.append(...thumbs);
  stage.append(...clips, prev, next, toggle);
  panel.append(...texts);
  root.replaceChildren(stage, strip, panel);
  root.classList.add('slider');

  let at = 0;
  let onScreen = !('IntersectionObserver' in window);
  let stopped = false;
  const showToggle = () => {
    const paused = videos[at].paused;
    toggle.setAttribute('aria-label', paused ? 'Play clip' : 'Pause clip');
    toggle.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${paused ? 'M3 1v14l11-7z' : 'M3 1h4v14H3zM9 1h4v14H9z'}"/></svg>`;
  };
  const update = () => {
    videos.forEach((v, i) => { if (i !== at) v.pause(); });
    const v = videos[at];
    if (onScreen && !stopped) {
      v.play().catch(() => {});
      videos[(at + 1) % videos.length].preload = 'auto';
    } else v.pause();
    showToggle();
  };
  const go = i => {
    at = (i + videos.length) % videos.length;
    [clips, texts].forEach(list => list.forEach((el, n) => el.classList.toggle('is-on', n === at)));
    thumbs.forEach((b, n) => n === at ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    if (videos[at].readyState) videos[at].currentTime = 0;
    stopped = false;
    update();
  };

  videos.forEach(v => {
    v.controls = false;
    v.muted = true;
    v.addEventListener('play', showToggle);
    v.addEventListener('pause', showToggle);
  });
  prev.addEventListener('click', () => go(at - 1));
  next.addEventListener('click', () => go(at + 1));
  toggle.addEventListener('click', () => { stopped = !videos[at].paused; update(); });
  root.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') go(at - 1);
    else if (e.key === 'ArrowRight') go(at + 1);
  });
  // Swipe on touch screens
  let startX = 0, startY = 0;
  stage.addEventListener('touchstart', e => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1));
  }, { passive: true });
  // If a browser refuses to start the clip (battery or data saver), try again at the first touch anywhere.
  document.addEventListener('pointerup', e => { if (!toggle.contains(e.target)) update(); }, { once: true });

  go(0);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }, { threshold: .25 }).observe(stage);
  }
})();

// Dev log squares: arrows for older and newer ones, shown only when there is more to see that way.
(() => {
  const row = document.querySelector('.devlog-row');
  if (!row) return;
  const arrow = (className, label, d, dir) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slider-arrow ' + className;
    b.setAttribute('aria-label', label);
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    b.addEventListener('click', () => {
      const smooth = !matchMedia('(prefers-reduced-motion:reduce)').matches;
      row.scrollBy({ left: dir * row.lastElementChild.offsetWidth, behavior: smooth ? 'smooth' : 'auto' });
    });
    row.parentElement.append(b);
    return b;
  };
  const newer = arrow('slider-prev', 'Newer dev logs', 'M15 4l-8 8 8 8', -1);
  const older = arrow('slider-next', 'Previous dev logs', 'M9 4l8 8-8 8', 1);
  const update = () => {
    newer.hidden = row.scrollLeft < 8;
    older.hidden = row.scrollLeft > row.scrollWidth - row.clientWidth - 8;
  };
  row.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();

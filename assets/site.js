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

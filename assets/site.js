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

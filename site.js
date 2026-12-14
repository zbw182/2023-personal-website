(() => {
  const root = document.documentElement;
  const saved = localStorage.getItem('theme');
  const preferred = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  const initial = saved || preferred;

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    const btn = document.getElementById('toggle');
    if (btn) btn.textContent = theme === 'light' ? '[dark]' : '[light]';
  }

  applyTheme(initial);

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(root.getAttribute('data-theme') || initial);

    const toggle = document.getElementById('toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        localStorage.setItem('theme', next);
        applyTheme(next);
      });
    }

    const filterBtns = document.querySelectorAll('.filters button');
    const courses = document.querySelectorAll('.course-item');
    if (filterBtns.length && courses.length) {
      filterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          filterBtns.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const filter = btn.dataset.filter;
          courses.forEach((c) => {
            c.hidden = filter !== 'all' && c.dataset.category !== filter;
          });
        });
      });
    }
  });
})();

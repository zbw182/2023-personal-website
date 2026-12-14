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

    // Lightbox for photos.html
    const photoItems = Array.from(document.querySelectorAll('.photo-item'));
    const lightbox = document.getElementById('lightbox');
    if (photoItems.length && lightbox) {
      const lbImg = document.getElementById('lightbox-img');
      const lbCap = document.getElementById('lightbox-caption');
      const prevBtn = document.getElementById('lightbox-prev');
      const nextBtn = document.getElementById('lightbox-next');
      const closeBtn = document.getElementById('lightbox-close');
      let idx = 0;

      const items = photoItems.map((el) => {
        const img = el.querySelector('img');
        return { src: img.src, alt: img.alt, caption: el.dataset.caption || img.alt };
      });

      function render() {
        lbImg.src = items[idx].src;
        lbImg.alt = items[idx].alt;
        lbCap.textContent = items[idx].caption;
      }

      function open(i) {
        idx = i;
        render();
        lightbox.classList.add('active');
        document.body.style.overflow = 'hidden';
      }

      function close() {
        lightbox.classList.remove('active');
        document.body.style.overflow = '';
      }

      photoItems.forEach((el, i) => el.addEventListener('click', () => open(i)));
      prevBtn.addEventListener('click', (e) => { e.stopPropagation(); idx = (idx - 1 + items.length) % items.length; render(); });
      nextBtn.addEventListener('click', (e) => { e.stopPropagation(); idx = (idx + 1) % items.length; render(); });
      closeBtn.addEventListener('click', close);
      lightbox.addEventListener('click', (e) => { if (e.target === lightbox) close(); });
      document.addEventListener('keydown', (e) => {
        if (!lightbox.classList.contains('active')) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowLeft') { idx = (idx - 1 + items.length) % items.length; render(); }
        if (e.key === 'ArrowRight') { idx = (idx + 1) % items.length; render(); }
      });
    }

    // Filter tabs for umich.html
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

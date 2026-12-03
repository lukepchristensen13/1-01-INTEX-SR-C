(() => {
  const sidebar = document.getElementById('admin-sidebar');
  const mobileMenu = document.querySelector('.admin-mobile-menu');
  const sidebarBackdrop = document.querySelector('.admin-sidebar-backdrop');
  const mobileViewport = window.matchMedia('(max-width: 930px)');

  document.querySelectorAll('.admin-nav-group-toggle').forEach((toggle) => {
    const group = document.getElementById(toggle.getAttribute('aria-controls'));
    if (!group) return;
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      group.hidden = expanded;
    });
  });

  const setSidebarOpen = (open) => {
    if (!sidebar || !mobileMenu || !sidebarBackdrop) return;
    sidebar.classList.toggle('is-open', open);
    mobileMenu.setAttribute('aria-expanded', String(open));
    mobileMenu.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    sidebarBackdrop.hidden = !open;
    document.body.classList.toggle('admin-menu-open', open);
  };

  mobileMenu?.addEventListener('click', () => {
    setSidebarOpen(mobileMenu.getAttribute('aria-expanded') !== 'true');
  });
  sidebarBackdrop?.addEventListener('click', () => setSidebarOpen(false));
  sidebar?.querySelectorAll('.admin-nav a').forEach((link) => {
    link.addEventListener('click', () => {
      if (mobileViewport.matches) setSidebarOpen(false);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileViewport.matches) setSidebarOpen(false);
  });
  mobileViewport.addEventListener('change', (event) => {
    if (!event.matches) setSidebarOpen(false);
  });

  const search = document.getElementById('workspace-search');
  if (!search) return;

  const rows = [...document.querySelectorAll('.admin-main tbody tr')]
    .filter((row) => !row.querySelector('.empty-state'));
  const contentGroups = [...document.querySelectorAll('.admin-content-group')];
  if (!rows.length && !contentGroups.length) {
    search.closest('.global-search').hidden = true;
    return;
  }

  const status = document.createElement('span');
  status.className = 'search-status';
  status.setAttribute('aria-live', 'polite');
  search.closest('.global-search').insertAdjacentElement('afterend', status);

  const filterRows = () => {
    const term = search.value.trim().toLocaleLowerCase();
    let shown = 0;
    if (rows.length) {
      rows.forEach((row) => {
        const matches = !term || row.textContent.toLocaleLowerCase().includes(term);
        row.hidden = !matches;
        if (matches) shown += 1;
      });
    } else {
      contentGroups.forEach((group) => {
        const matches = !term || group.textContent.toLocaleLowerCase().includes(term);
        group.hidden = !matches;
        if (matches) shown += 1;
      });
    }
    status.textContent = term ? (shown ? shown + ' shown' : 'No matches') : '';
  };

  search.addEventListener('input', filterRows);
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      search.focus();
    }
    if (event.key === 'Escape' && document.activeElement === search) {
      search.value = '';
      filterRows();
      search.blur();
    }
  });

  const openDialog = document.querySelector('[data-open-dialog]');
  const dialog = document.getElementById('inquiry-create-dialog');
  if (openDialog && dialog && typeof dialog.showModal === 'function') {
    openDialog.addEventListener('click', () => dialog.showModal());
    document.querySelectorAll('[data-dialog-close]').forEach((button) => button.addEventListener('click', () => dialog.close()));
    if (openDialog.dataset.openDialog === 'true') dialog.showModal();
  }
})();

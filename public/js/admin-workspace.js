(() => {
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
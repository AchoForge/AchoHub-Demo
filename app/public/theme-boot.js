(function () {
  var preference = 'auto';
  try {
    var stored = window.localStorage.getItem('achohub.theme');
    if (stored === 'light' || stored === 'dark' || stored === 'auto' || stored === 'gremio') preference = stored;
  } catch (e) {}
  var systemDark = false;
  try {
    systemDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {}
  var dark = preference === 'dark' || preference === 'auto' && systemDark;
  document.documentElement.setAttribute('data-theme', preference === 'gremio' ? 'gremio' : dark ? 'dark' : 'light');
})();

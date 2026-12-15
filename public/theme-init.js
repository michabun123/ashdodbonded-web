// Runs before the first paint, so a dark screen never flashes white. The app takes over afterwards (lib/theme.ts).
(function () {
    var chosen = null;
    try { chosen = localStorage.getItem('sclad.theme'); } catch (e) { /* storage blocked */ }
    document.documentElement.dataset.theme = chosen === 'dark' || chosen === 'light' ? chosen
        : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
})();

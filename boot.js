// Applica il tema scelto prima che l'app si carichi, per evitare un lampo di bianco.
(() => {
  try {
    const theme = JSON.parse(localStorage.getItem('stokly:theme'));
    const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (dark) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0b111f');
  } catch {
    // Si resta sul tema chiaro.
  }
})();

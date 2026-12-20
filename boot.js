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

// Rete di sicurezza: se dopo qualche secondo l'app non è partita (per esempio un browser troppo vecchio per eseguirla)
// si spiega il motivo, invece di lasciare una schermata di avvio che sembra bloccata. Quando l'app parte, la schermata
// di avvio viene sostituita e il messaggio sparisce con lei.
setTimeout(() => {
  const boot = document.querySelector('#app > .boot');
  if (!boot) return;
  const note = document.createElement('p');
  note.className = 'boot-note';
  note.setAttribute('role', 'status');
  note.textContent = 'STOKLY ci sta mettendo più del solito ad avviarsi. Se resta così, il browser potrebbe essere troppo vecchio: '
    + 'serve Safari su iOS o iPadOS 15.4 o successivo, oppure Chrome, Edge o Firefox aggiornati.';
  boot.append(note);
}, 8000);

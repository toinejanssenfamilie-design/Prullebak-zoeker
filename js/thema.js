// Zet het gekozen thema en 'Minder beweging' voordat de pagina getekend wordt.
try { const o = JSON.parse(localStorage.getItem('pb_v3') || localStorage.getItem('pb_v2') || '{}'), h = document.documentElement; if (o.theme === 'light' || o.theme === 'dark') h.dataset.theme = o.theme; if (o.beweging === 'minder') h.setAttribute('data-rustig', ''); } catch { /* geen opslag */ }

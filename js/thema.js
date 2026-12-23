// Zet het gekozen thema voordat de pagina getekend wordt.
try { const t = JSON.parse(localStorage.getItem('pb_v2') || '{}').theme; if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { /* geen opslag */ }

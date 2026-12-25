// Begint meteen met het ophalen van het overzicht, terwijl de rest van de pagina nog laadt. js/gegevens.js pakt het op.
window.PBIndex ||= fetch('data/gebied.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);

// Begint meteen met het ophalen van de bakken, terwijl de rest van de pagina nog laadt. js/app.js pakt het op.
window.PBData ||= fetch('data/bakken.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);

// Geopend vanaf het beginscherm? Dan meteen zoeken. In een gewone browser blijft de uitleg staan.
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) location.replace('./?doe=zoek');

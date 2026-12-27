#!/usr/bin/env bash
# Haalt per land OpenStreetMap op bij Geofabrik en houdt alleen toiletten, water en plekken waarvan OpenStreetMap zegt dat er een toilet is over.
# Buiten Nederland ook de namen van plaatsen, om op te zoeken. Eén keer per week is genoeg: is de bewaarde lijst nog vers, dan slaan we het land over.
# Land voor land, en het grote bestand gaat meteen weer weg. Lukt een land niet, dan gaan de andere gewoon door.
set -uo pipefail
mkdir -p werk
vers() { [ -f "$1" ] && node -e "process.exit(Date.now()-new Date(JSON.parse(require('fs').readFileSync('$1')).at)<6*864e5?0:1)"; }
haal() { local uit=$1 u; shift; for u in "$@"; do curl -fsSL --connect-timeout 20 --retry 3 --retry-delay 15 --retry-all-errors -A 'Pinloo/5 (wekelijkse bouw)' -o "$uit" "$u" && { echo "$u"; return 0; }; done; return 1; }
land() {   # code, naam bij Geofabrik, bewaarde lijst
  if vers "werk/$3.json"; then echo "$1: lijst is nog vers."; return 0; fi
  command -v osmium >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq osmium-tool >/dev/null; }
  local T; T=$(mktemp -d); rm -f "werk/$1.geojsonseq" "werk/$1-plaatsen.geojsonseq"
  # Eerst Geofabrik. Is die er niet, dan OpenStreetMap Frankrijk: dezelfde gegevens, andere server.
  haal "$T/l.osm.pbf" "https://download.geofabrik.de/europe/$2-latest.osm.pbf" "https://download.openstreetmap.fr/extracts/europe/${2//-/_}-latest.osm.pbf" \
  && { osmium fileinfo -g header.option.osmosis_replication_timestamp "$T/l.osm.pbf" > "werk/$1-datum.txt" 2>/dev/null || true; } \
  && osmium tags-filter "$T/l.osm.pbf" nwr/amenity=toilets,drinking_water nwr/toilets nwr/toilets:wheelchair nwr/toilets:access nwr/building=toilets nwr/drinking_water=yes nwr/man_made=water_tap,water_point --no-progress -o "$T/k.osm.pbf" \
  && osmium export "$T/k.osm.pbf" -f geojsonseq --add-unique-id=type_id --no-progress -o "$T/k.seq" \
  && { [ "$1" = nl ] || { osmium tags-filter "$T/l.osm.pbf" n/place=city,town,village,suburb --no-progress -o "$T/p.osm.pbf" && osmium export "$T/p.osm.pbf" -f geojsonseq --add-unique-id=type_id --no-progress -o "$T/p.seq" && mv "$T/p.seq" "werk/$1-plaatsen.geojsonseq"; }; } \
  && mv "$T/k.seq" "werk/$1.geojsonseq" && wc -l "werk/$1.geojsonseq" || { rm -f "werk/$1.geojsonseq"; echo "::warning::$2 ophalen mislukt, we gebruiken de bewaarde lijst"; }
  rm -rf "$T"
}
land nl netherlands osm8
land pt portugal osm-pt   # alleen Madeira blijft over, zie LANDEN in js/basis.js
land be belgium osm-be
land gb united-kingdom osm-gb
land de germany osm-de

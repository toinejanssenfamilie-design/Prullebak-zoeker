#!/usr/bin/env bash
# Haalt Nederland op bij Geofabrik en houdt alleen bakken, wc's, water en inleverpunten over.
# Eén keer per week is genoeg: is de bewaarde lijst nog vers, dan slaan we dit over.
set -euo pipefail
mkdir -p werk
if [ -f werk/osm2.json ] && node -e "process.exit(Date.now()-new Date(JSON.parse(require('fs').readFileSync('werk/osm2.json')).at)<6*864e5?0:1)"; then echo 'OSM-lijst is nog vers.'; exit 0; fi
command -v osmium >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq osmium-tool >/dev/null; }
T=$(mktemp -d)
curl -fsSL --retry 6 --retry-delay 20 --retry-all-errors -A 'Binloo/4 (wekelijkse bouw)' -o "$T/nl.osm.pbf" https://download.geofabrik.de/europe/netherlands-latest.osm.pbf
osmium fileinfo -g header.option.osmosis_replication_timestamp "$T/nl.osm.pbf" > werk/osm-datum.txt || true
osmium tags-filter "$T/nl.osm.pbf" nwr/amenity=waste_basket,waste_disposal,recycling,toilets,drinking_water,vending_machine nwr/man_made=water_tap,water_point nwr/toilets=yes nwr/toilets:wheelchair=yes,limited,no nwr/building=toilets n/bin=yes nwr/recycling:batteries=yes --no-progress -o "$T/klein.osm.pbf"
osmium export "$T/klein.osm.pbf" -f geojsonseq --add-unique-id=type_id --no-progress -o werk/osm.geojsonseq --overwrite
rm -rf "$T"; wc -l werk/osm.geojsonseq

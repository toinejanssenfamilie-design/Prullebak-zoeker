#!/usr/bin/env bash
# Haalt Nederland op bij Geofabrik en houdt alleen toiletten, water en plekken waar meestal een toilet is over.
# Eén keer per week is genoeg: is de bewaarde lijst nog vers, dan slaan we dit over.
set -euo pipefail
mkdir -p werk
if [ -f werk/osm7.json ] && node -e "process.exit(Date.now()-new Date(JSON.parse(require('fs').readFileSync('werk/osm7.json')).at)<6*864e5?0:1)"; then echo 'OSM-lijst is nog vers.'; exit 0; fi
command -v osmium >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq osmium-tool >/dev/null; }
T=$(mktemp -d)
curl -fsSL --retry 6 --retry-delay 20 --retry-all-errors -A 'Pinloo/5 (wekelijkse bouw)' -o "$T/nl.osm.pbf" https://download.geofabrik.de/europe/netherlands-latest.osm.pbf
osmium fileinfo -g header.option.osmosis_replication_timestamp "$T/nl.osm.pbf" > werk/osm-datum.txt || true
osmium tags-filter "$T/nl.osm.pbf" nwr/amenity=toilets,drinking_water,fuel,library,hospital,townhall,restaurant,cafe,pub,bar,biergarten nwr/toilets nwr/toilets:wheelchair nwr/toilets:access nwr/building=toilets nwr/drinking_water=yes nwr/man_made=water_tap,water_point nwr/shop=mall,department_store,garden_centre nwr/highway=services nwr/brand=McDonald\'s,KFC,HEMA,IKEA,Intratuin 'nwr/brand=Burger King,La Place,de Bijenkorf' --no-progress -o "$T/klein.osm.pbf"
osmium export "$T/klein.osm.pbf" -f geojsonseq --add-unique-id=type_id --no-progress -o werk/osm.geojsonseq --overwrite
rm -rf "$T"; wc -l werk/osm.geojsonseq

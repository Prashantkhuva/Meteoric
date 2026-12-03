# Lead hunter data

## world-cities.json

Offline city list used for the admin lead search city autocomplete. No runtime network calls.

- Source: GeoNames `cities15000.zip` (cities with population above 15,000), region names from `admin1CodesASCII.txt`, country names from `countryInfo.txt`.
- Attribution: City data from GeoNames (https://www.geonames.org/), licensed under CC BY 4.0.
- Downloaded: 2026-12-03.
- Fields per row: `name`, `region`, `country`, `countryCode`. Sorted by population, largest first.
- To refresh, download the same files again from https://download.geonames.org/export/dump/ and rebuild the JSON with the same fields.

## business-types.json

Hand-written list of about 210 business types for the Business type autocomplete. Not copied from any third-party list. No attribution needed. Edit the JSON array directly; keep entries unique.

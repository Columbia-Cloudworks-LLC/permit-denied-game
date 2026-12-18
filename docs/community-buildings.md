# Community buildings in generated towns

The 890 expanded destinations draw community buildings from the lazy atlas catalog.
The existing building count, campaign core, dispatch building and landmark are retained.
A design is skipped when the survey cannot fit it without displacing an occupied lot,
crossing a road or failing terrain and driveway checks. Normal street stock fills unused slots.
The Asset Test Yard remains unrestricted.

| Population | Churches | Library probability | Grocers |
| --- | --- | --- | --- |
| Under 2,500 | 1–2 | 32% | 1 |
| 2,500–49,999 | 2–3 | 80% | 1–2 |
| 50,000 or more | 3–4 | 96% | 2–3 |

These are requested counts before parcel fitting. Each design can appear once per
town. The existing small grocery and branch library remain separate designs.
Large stores favor commercial corridors. Public buildings favor central streets.
Industrial and farm workshop streets are excluded. Yard-only parking paintings
are omitted because the town builds its own ground, lot approaches and driveways.

## City evidence

The two lists in src/world/communityBuildings.ts are independent. Each listed
destination can receive one fictional building from that family. Unlisted cities,
anonymous campaigns and other authored plans receive no random picks from either family.
Chicago, New York City and Los Angeles retain their original authored-plan pools.
Both the [mosque directory](https://manaratislam.com/en/mosques/united-states)
and the [synagogue directory](https://kosherplanit.com/shuls/) list those three cities.
The lists are deliberately incomplete. Absence means unverified or not selected.
The art styles are design choices and do not reproduce local buildings. No real
addresses, coordinates or congregation names are used by the game.

Checked December 17, 2026. To add a city, check evidence for the city proper,
match its region and destination ID in places.ts, and update the appropriate list.
A nearby suburb, similar name or regional weight alone is insufficient.

### Mosques

- [US city directory](https://manaratislam.com/en/mosques/united-states) covers Baltimore MD, Buffalo NY, Houston TX, Kansas City MO, Paterson NJ, Philadelphia PA and San Diego CA. Also checked [Kansas City](https://alinshirah.com/) and [Paterson](https://masjidadamnj.com/).
- [Fresno CA](https://masjidfresno.org/), [Dallas TX](https://planomasjid.org/dfw-masajids/), [Fort Worth TX](https://www.ahmadiyya.us/mosques/bait-ul-qayyum-fort-worth/), [Tucson AZ](https://ictucson.org/), [Fargo ND](https://www.islamnd.org/contact), [Saskatoon SK](https://islamiccenter.sk.ca/), [Cleveland OH](https://www.iucmasjid.org/about).
- [Orlando FL](https://icorlando.org/), [Memphis TN](https://www.masjid-alnoor.org/), [Charlotte NC](https://iccharlotte.org/main), [Jacksonville FL](https://icnef.org/directions-a-address/), [Brooklyn NY](https://fatihmosque.com/), [Wichita KS](https://myisw.org/), [Aurora IL](https://alabraar.org/).

### Synagogues

- [City directory](https://kosherplanit.com/shuls/) covers Baltimore MD, Brooklyn NY, Charlotte NC, Cincinnati OH, Cleveland OH, Dallas TX, Houston TX, Jacksonville FL, Kansas City MO, Memphis TN, Orlando FL, Philadelphia PA, Rochester NY, San Diego CA, Tucson AZ and Virginia Beach VA. Also checked [Cleveland](https://www.shiva.com/synagogues), [Kansas City](https://thenewreformtemple.com/) and [Orlando](https://www.sojc.org/visit).
- [Buffalo NY](https://www.chabad.org/jewish-centers/location/1-91/Buffalo-New-York-USA), [Saskatoon SK](https://agudasisrael.org/about/), [Savannah GA](https://www.savj.org/community-center/congregation-mickve-israel), [Wichita KS](https://www.aacwichita.com/services), [Tampa FL](https://www.chabadoftampabay.com/).

Run node scripts/verify-destination-layouts.mjs --jsonl to inspect the assets
array for each finished town. The verifier rejects unauthorized or duplicate
mosques and synagogues even when a different placement path introduces them.

"""Read local GeoNames dumps and audit the compact atlas extract. See docs/destinations.md."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile

# GeoNames uses numeric admin1 codes for Canada and postal abbreviations for US states.
PROVINCES = dict(enumerate('AB BC MB NB NL _ NS ON PE QC SK YT NT NU'.split(), 1))
EXTRA = {'5854788', '4736260', '5847768'}  # Washington Place, Texas State Capitol and Kalapana
PPL = {'PPL', 'PPLL', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPLC'}
locked = {}
for filename in ('places.tsv', 'extra.tsv'):
    for line in Path(__file__).with_name(filename).read_text(encoding='utf-8').splitlines():
        fields = line.split('\t')
        if fields[0] in locked:
            raise ValueError(f'Duplicate site: {fields[0]}')
        locked[fields[0]] = fields[:7]
seen = set()
for name in ('cities500', 'US', 'CA'):
    with ZipFile(Path(argv[1]) / (name + '.zip')) as archive:
        for raw in archive.open(name + '.txt'):
            if b'\tP\t' not in raw and raw.split(b'\t', 1)[0].decode() not in EXTRA:
                continue
            row = raw.decode().split('\t')
            key, code = row[0], row[10]
            if key in seen or (row[7] not in PPL and key not in EXTRA):
                continue
            if row[8] == 'CA' and code.isnumeric():
                code = PROVINCES.get(int(code))
                if not code or code == '_':
                    continue
            elif row[8] != 'US':
                continue
            fields = [key, row[1], row[8] + '-' + code, row[5], row[4], row[14], row[7]]
            if '--audit' in argv:
                if key in locked and fields != locked[key]:
                    raise ValueError(f'Upstream record changed: {locked[key]} -> {fields}')
            else:
                print(*fields, sep='\t')
            seen.add(key)
if '--audit' in argv:
    missing = locked.keys() - seen
    if missing:
        raise ValueError(f'Sites missing from input: {missing}')
    print(f'All {len(locked)} selected records match the source dumps.')

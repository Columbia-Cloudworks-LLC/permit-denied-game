"""Regenerate the compact city envelopes from Ottawa's two public LOD1 DXFs.

Run offline with Python, pyproj and Shapely 2. This reader is deliberately
specific to the City's polyface DXF export. See docs/ottawa.md for inputs.
"""

import json
import math
import sys
from zipfile import ZipFile

from pyproj import Transformer
from shapely import Polygon, get_parts
from shapely.ops import unary_union

origin = Transformer.from_crs(4326, 32189, always_xy=True).transform(-75.695, 45.42472222)
angle = math.radians(31.75)


def project(point):
    x, y = [round(p - o, 2) for p, o in zip(point, origin)]
    return (
        640 + (x * math.cos(angle) + y * math.sin(angle)) / 2,
        535 + (x * math.sin(angle) - y * math.cos(angle)) / 2,
    )


def buildings(path):
    with ZipFile(path) as archive:
        name, = archive.namelist()
        if name not in ("LOWERTOWN WEST.dxf", "CENTRETOWN.dxf"):
            raise ValueError(name)
        raw = archive.read(name).decode("latin1").replace("\r", "")
    for poly in raw.split("\nPOLYLINE\n")[1:]:
        vertices, faces = [], []
        for row in poly.split("\nVERTEX\n")[1:]:
            parts = row.split("\n  0\n")[0].split("\n")
            codes = dict(zip((s.strip() for s in parts[::2]), parts[1::2]))
            if "71" not in codes:
                vertices.append([float(codes[k]) for k in ("10", "20", "30")])
                continue
            # Negative indices hide an edge, but still reference a valid vertex.
            ids = [abs(int(codes.get(str(k), 0))) for k in range(71, 75)]
            points = [vertices[i - 1][:2] for i in ids if i]
            if len(points) >= 3 and Polygon(points).area > .005:
                faces.append(Polygon(points))
        if not faces:
            continue
        heights = [pt[2] for pt in vertices]
        height = round(max(heights) - min(heights), 2)
        outline = unary_union(faces).buffer(0).simplify(.25)
        for part in get_parts(outline):
            if part.area >= 3:
                yield Polygon([project(pt) for pt in part.exterior.coords]), height


def lots(paths):
    for path in paths:
        for shape, height in buildings(path):
            a, b, c, e = shape.bounds
            x, y = (a + c) / 2, (b + e) / 2 + 200
            w, d = (c - a) * 2, (e - b) * 2
            # Exclude utility fragments, sprawling complexes and very sparse
            # envelopes. The game checks the dry-land and street masks separately.
            if not (2 < x < 1098 and 2 < y < 998 and min(w, d) > 4 and max(w, d) < 170):
                continue
            if not (5 < height < 145 and w * d * height < 348000 and shape.area > .09 * w * d):
                continue
            plaza = x < 615 and y < 734
            museum = x < 706 and 386 < y < 735
            canal = x < 710 and y > 738
            market = abs(x - 812) < 9 and abs(y - 648) < 29
            church = abs(x - 748) < 21 and abs(y - 467) < 15
            if (plaza or museum or canal or market or church) and not (x < 600 and y >= 734):
                continue
            yield [round(n, 1) for n in (x, y, w, d, height)]


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: ottawa-survey.py lowertown-west.zip centretown.zip > ottawaBlocks.json")
    rows = sorted(lots(sys.argv[1:]), key=lambda r: -r[2] * r[3] * r[4])
    if not rows:
        raise ValueError("Missing survey geometry")
    print("[\n" + ",\n".join(json.dumps(r, separators=(",", ":")) for r in rows) + "\n]")

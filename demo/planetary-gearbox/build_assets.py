#!/usr/bin/env python3
"""Generate the Planetary Gearbox demonstration GLB assets (pure stdlib).

Produces three revisions of the same assembly that differ only in the
carrier design, matching the demo narrative:

- gearbox_v1.glb: solid disc carrier
- gearbox_v2.glb: three-arm carrier (clearance revision)
- gearbox_v3.glb: three-arm carrier with material-removal pockets

No measured values are encoded: geometry is illustrative only.
"""

import json
import math
import struct
import sys
from pathlib import Path

OUT = Path(__file__).parent


# ---------------------------------------------------------------------------
# Mesh building (flat-shaded triangles: vertices duplicated per face)
# ---------------------------------------------------------------------------

class MeshBuilder:
    def __init__(self):
        self.positions = []
        self.normals = []

    def tri(self, a, b, c):
        ax, ay, az = a
        bx, by, bz = b
        cx, cy, cz = c
        ux, uy, uz = bx - ax, by - ay, bz - az
        vx, vy, vz = cx - ax, cy - ay, cz - az
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        l = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        n = (nx / l, ny / l, nz / l)
        self.positions += [a, b, c]
        self.normals += [n, n, n]


def ring_pts(r_pts):
    """list of (x,y) boundary points, ccw"""
    return r_pts


def gear_profile(teeth, r_root, r_tip, n_flank=1):
    """Star-shaped boundary (ccw): trapezoid teeth. Returns 4*teeth points."""
    pts = []
    for i in range(teeth):
        a0 = 2 * math.pi * i / teeth
        step = 2 * math.pi / teeth
        # root -> tip -> tip -> root over the tooth pitch
        segs = [(0.00, r_root), (0.20, r_root), (0.30, r_tip),
                (0.55, r_tip), (0.65, r_root)]
        # simplify: each tooth contributes 4 edges via 5 points -> use 4 points
        # (last point of tooth i is the first of tooth i+1)
        for f, r in [(0.00, r_root), (0.20, r_root), (0.30, r_tip), (0.55, r_tip)]:
            a = a0 + step * f
            pts.append((r * math.cos(a), r * math.sin(a)))
        # closing root point at end of pitch handled by next tooth's first point
    # add the descending flank: insert midpoint? keep trapezoid: the edge from
    # last tip point to next tooth's first root point forms the flank.
    return pts


def extrude_star(mb, boundary, z0, z1):
    """Extrude a star-shaped (radially monotone) 2D boundary into a solid."""
    n = len(boundary)
    cx, cy = 0.0, 0.0
    top_c, bot_c = (cx, cy, z1), (cx, cy, z0)
    for i in range(n):
        j = (i + 1) % n
        p0 = (*boundary[i], z0)
        p1 = (*boundary[j], z0)
        p2 = (*boundary[j], z1)
        p3 = (*boundary[i], z1)
        # side wall
        mb.tri(p0, p1, p2)
        mb.tri(p0, p2, p3)
        # top face (fan)
        mb.tri(top_c, p3, p2)
        # bottom face (fan, reversed)
        mb.tri(bot_c, p1, p0)


def extrude_annulus(mb, outer, inner, z0, z1):
    """Prism between two same-length ccw loops (outer and inner boundary)."""
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        ob0, ob1 = (*outer[i], z0), (*outer[j], z0)
        ot0, ot1 = (*outer[i], z1), (*outer[j], z1)
        ib0, ib1 = (*inner[i], z0), (*inner[j], z0)
        it0, it1 = (*inner[i], z1), (*inner[j], z1)
        # top annulus face
        mb.tri(ot0, it0, ot1)
        mb.tri(ot1, it0, it1)
        # bottom annulus face
        mb.tri(ob0, ob1, ib0)
        mb.tri(ob1, ib1, ib0)
        # outer wall
        mb.tri(ob0, ot0, ob1)
        mb.tri(ob1, ot0, ot1)
        # inner wall
        mb.tri(ib0, ib1, it0)
        mb.tri(ib1, it1, it0)


def box(mb, cx, cy, cz, sx, sy, sz):
    x0, x1 = cx - sx / 2, cx + sx / 2
    y0, y1 = cy - sy / 2, cy + sy / 2
    z0, z1 = cz - sz / 2, cz + sz / 2
    v = [
        (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1),
    ]
    faces = [
        (0, 1, 2, 3), (4, 6, 5, 7),  # -z, +z
        (0, 4, 5, 1), (2, 6, 7, 3),  # -y, +y
        (0, 3, 7, 4), (1, 5, 6, 2),  # -x, +x
    ]
    for a, b, c, d in faces:
        mb.tri(v[a], v[b], v[c])
        mb.tri(v[a], v[c], v[d])


def cylinder(mb, cx, cy, r, z0, z1, n=48):
    pts = [(cx + r * math.cos(2 * math.pi * i / n),
            cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    tmp = MeshBuilder()
    # local star extrude centered at origin boundary -> then translate verts
    start = len(mb.positions)
    for i in range(n):
        j = (i + 1) % n
        p0, p1 = (*pts[i], z0), (*pts[j], z0)
        p2, p3 = (*pts[j], z1), (*pts[i], z1)
        mb.tri(p0, p1, p2)
        mb.tri(p0, p2, p3)
        mb.tri((cx, cy, z1), p3, p2)
        mb.tri((cx, cy, z0), p1, p0)


def circle_pts(r, n, phase=0.0):
    return [(r * math.cos(phase + 2 * math.pi * i / n),
             r * math.sin(phase + 2 * math.pi * i / n)) for i in range(n)]


def internal_gear_inner(teeth, r_root, r_tip):
    """Inner toothed boundary for a ring gear (internal teeth point inward:
    'tip' of each tooth is the smaller radius)."""
    pts = []
    for i in range(teeth):
        a0 = 2 * math.pi * i / teeth
        step = 2 * math.pi / teeth
        for f, r in [(0.00, r_root), (0.20, r_root), (0.30, r_tip), (0.55, r_tip)]:
            a = a0 + step * f
            pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


# ---------------------------------------------------------------------------
# Assembly
# ---------------------------------------------------------------------------

STEEL = (0.62, 0.66, 0.72, 1.0)
STEEL_DARK = (0.40, 0.58, 0.78, 1.0)
BRASS = (0.85, 0.62, 0.25, 1.0)
HOUSING = (0.22, 0.24, 0.30, 1.0)

Z_GEAR0, Z_GEAR1 = 0.0, 9.0       # gear plane thickness
Z_CARRIER0, Z_CARRIER1 = -6.0, -2.5  # carrier plate behind gears


def planet_centers(r=17.0, k=3):
    return [(r * math.cos(2 * math.pi * i / k + math.pi / 2),
             r * math.sin(2 * math.pi * i / k + math.pi / 2)) for i in range(k)]


def build(version):
    """version: 1 solid disc carrier, 2 arm carrier, 3 pocketed-arm carrier."""
    parts = []  # (MeshBuilder, baseColor)

    # Sun gear (center)
    sun = MeshBuilder()
    extrude_star(sun, gear_profile(16, 6.5, 8.5), Z_GEAR0, Z_GEAR1)
    # sun shaft bore collar
    cylinder(sun, 0, 0, 2.2, Z_GEAR0 - 1.0, Z_GEAR1 + 3.5)
    parts.append((sun, STEEL))

    # Planet gears
    for px, py in planet_centers():
        pl = MeshBuilder()
        pl_boundary = [(px + x, py + y) for x, y in gear_profile(12, 6.0, 8.2)]
        extrude_star(pl, pl_boundary, Z_GEAR0, Z_GEAR1)
        cylinder(pl, px, py, 2.6, Z_GEAR0 - 0.5, Z_GEAR1 + 2.0)  # planet pin
        parts.append((pl, BRASS))

    # Ring gear (internal teeth)
    ring = MeshBuilder()
    outer = circle_pts(32.0, 144)
    inner = internal_gear_inner(32, 26.6, 24.4)
    # loops need equal counts: resample outer to len(inner)
    outer = circle_pts(32.0, len(inner))
    extrude_annulus(ring, outer, inner, Z_GEAR0 - 1.5, 4.0)
    # mounting flange tabs
    for i in range(4):
        a = 2 * math.pi * i / 4
        box(ring, 34.5 * math.cos(a), 34.5 * math.sin(a), 1.2, 7, 7, 3)
    parts.append((ring, HOUSING))

    # Carrier (behind the gears): geometry differs per revision
    car = MeshBuilder()
    centers = planet_centers()
    if version == 1:
        # V1: solid disc carrier (full plate) + pin bosses
        cylinder(car, 0, 0, 27.0, Z_CARRIER0, Z_CARRIER1, n=96)
        # center hole suggestion: darker hub raised
        cylinder(car, 0, 0, 5.0, Z_CARRIER0 - 1.0, Z_CARRIER1 + 1.0)
        for px, py in centers:
            cylinder(car, px, py, 4.2, Z_CARRIER0, Z_GEAR0)  # pin boss to gear plane
    else:
        # V2/V3: central hub + three arms out to the planet pins
        cylinder(car, 0, 0, 7.5, Z_CARRIER0, Z_CARRIER1)
        for i, (px, py) in enumerate(centers):
            ang = math.atan2(py, px)
            ux, uy = math.cos(ang), math.sin(ang)          # radial dir
            vx, vy = -uy, ux                              # tangent dir
            r_inner, r_outer = 5.0, 19.5                  # arm span
            zmid = (Z_CARRIER0 + Z_CARRIER1) / 2
            zt = Z_CARRIER1 - Z_CARRIER0                   # arm thickness
            if version == 2:
                # V2: solid trapezoidal arm (single box along radial dir)
                L = r_outer - r_inner
                cxp, cyp = (ux * (r_inner + L / 2), uy * (r_inner + L / 2))
                # orient box along arm: build with two rails? simple: rotate approx by steps
                # use box aligned along direction via corner boxes
                seg = MeshBuilder()
                # approximate arm with box in local frame via manual verts
                w_in, w_out = 5.0, 8.0
                p = [
                    (ux * r_inner - vx * w_in / 2, uy * r_inner - vy * w_in / 2),
                    (ux * r_inner + vx * w_in / 2, uy * r_inner + vy * w_in / 2),
                    (ux * r_outer + vx * w_out / 2, uy * r_outer + vy * w_out / 2),
                    (ux * r_outer - vx * w_out / 2, uy * r_outer - vy * w_out / 2),
                ]
                extrude_star(car, p, Z_CARRIER0, Z_CARRIER1)
            else:
                # V3: arm as two rails + distal cap -> rectangular pocket opening
                w_in, w_out = 6.5, 10.0
                rail = 1.0          # rail width (tangential)
                gap_l = 9.0         # pocket length (radial)
                g0, g1 = r_inner + 2.6, r_inner + 2.6 + gap_l
                # rails
                for s in (-1, 1):
                    pts_rail = [
                        (ux * g0 + vx * s * (w_in / 2 - rail / 2) * 0 + vx * s * w_in / 2,
                         uy * g0 + vy * s * w_in / 2),
                        (ux * g0 + vx * s * (w_in / 2 - rail), uy * g0 + vy * s * (w_in / 2 - rail)),
                        (ux * g1 + vx * s * (w_out / 2 - rail), uy * g1 + vy * s * (w_out / 2 - rail)),
                        (ux * g1 + vx * s * w_out / 2, uy * g1 + vy * s * w_out / 2),
                    ]
                    extrude_star(car, pts_rail, Z_CARRIER0, Z_CARRIER1)
                # inner and distal caps bridging the rails
                for (ra, rb) in [(r_inner, g0), (g1, r_outer)]:
                    wa, wb = (w_in, w_in) if ra == r_inner else (w_out, w_out)
                    pts_cap = [
                        (ux * ra - vx * wa / 2, uy * ra - vy * wa / 2),
                        (ux * ra + vx * wa / 2, uy * ra + vy * wa / 2),
                        (ux * rb + vx * wb / 2, uy * rb + vy * wb / 2),
                        (ux * rb - vx * wb / 2, uy * rb - vy * wb / 2),
                    ]
                    extrude_star(car, pts_cap, Z_CARRIER0, Z_CARRIER1)
            # pin boss on each arm end (same both versions)
            cylinder(car, px, py, 4.2, Z_CARRIER0, Z_GEAR0)
    parts.append((car, STEEL_DARK))

    return parts


def tilt(parts):
    """Bake a 3/4 presentation angle into all geometry: tip the gear axis
    60deg toward the viewer, then yaw 35deg, so the default camera sees the
    assembly in perspective rather than face-on."""
    ax, ay = math.radians(115), math.radians(30)
    ca, sa, cb, sb = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay)
    for mb, _ in parts:
        for coll in (mb.positions, mb.normals):
            for i, (x, y, z) in enumerate(coll):
                y1 = y * ca - z * sa
                z1 = y * sa + z * ca
                x2 = x * cb + z1 * sb
                z2 = -x * sb + z1 * cb
                coll[i] = (x2, y1, z2)
    return parts


def parts_to_glb(parts):
    """Assemble parts into a single GLB (one mesh per part/material)."""
    parts = tilt(parts)
    positions, normals, indices, accessors, views = [], [], [], [], []
    bin_blob = bytearray()
    meshes = []
    materials = []

    def add_accessor(data_bytes, comp, count, ctype, target, minmax=None):
        off = len(bin_blob)
        bin_blob.extend(data_bytes)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data_bytes),
                      "target": target})
        acc = {"bufferView": len(views) - 1, "componentType": comp,
               "count": count, "type": ctype}
        if minmax:
            acc.update(minmax)
        accessors.append(acc)
        return len(accessors) - 1

    for mb, color in parts:
        nv = len(mb.positions)
        base = len(positions)
        positions += mb.positions
        normals += mb.normals
        indices += list(range(base, base + nv))
        materials.append({"pbrMetallicRoughness": {
            "baseColorFactor": list(color),
            "metallicFactor": 0.85,
            "roughnessFactor": 0.35}})
        meshes.append({"primitives": [{
            "attributes": {},
            "material": len(materials) - 1,
            "mode": 4}]})

    flat_pos = [c for v in positions for c in v]
    flat_nrm = [c for v in normals for c in v]
    pos_bytes = struct.pack(f"<{len(flat_pos)}f", *flat_pos)
    nrm_bytes = struct.pack(f"<{len(flat_nrm)}f", *flat_nrm)
    idx_bytes = struct.pack(f"<{len(indices)}I", *indices)

    xs = flat_pos[0::3]; ys = flat_pos[1::3]; zs = flat_pos[2::3]
    a_pos = add_accessor(pos_bytes, 5126, len(positions), "VEC3", 34962,
                         {"min": [min(xs), min(ys), min(zs)],
                          "max": [max(xs), max(ys), max(zs)]})
    a_nrm = add_accessor(nrm_bytes, 5126, len(normals), "VEC3", 34962)
    a_idx = add_accessor(idx_bytes, 5125, len(indices), "SCALAR", 34963)

    # Split indices per part so each mesh keeps its own material.
    cursor = 0
    mesh_nodes = []
    node_children = []
    nodes = []
    for mi, (mb, color) in enumerate(parts):
        cnt = len(mb.positions)
        sub = indices[cursor:cursor + cnt]
        sub_bytes = struct.pack(f"<{len(sub)}I", *sub)
        # rebuild accessors per part for simplicity
        cursor += cnt

    # Simpler: one index accessor shared; per-primitive uses offsets? Not
    # allowed — rebuild per-part accessors below instead.
    accessors.clear(); views.clear(); bin_blob = bytearray()
    meshes = []
    cursor = 0
    for mi, (mb, color) in enumerate(parts):
        nv = len(mb.positions)
        flat_p = [c for v in mb.positions for c in v]
        flat_n = [c for v in mb.normals for c in v]
        idx = list(range(nv))
        pb = struct.pack(f"<{len(flat_p)}f", *flat_p)
        nb = struct.pack(f"<{len(flat_n)}f", *flat_n)
        ib = struct.pack(f"<{len(idx)}I", *idx)
        xs = flat_p[0::3]; ys = flat_p[1::3]; zs = flat_p[2::3]
        ap = add_accessor(pb, 5126, nv, "VEC3", 34962,
                          {"min": [min(xs), min(ys), min(zs)],
                           "max": [max(xs), max(ys), max(zs)]})
        an = add_accessor(nb, 5126, nv, "VEC3", 34962)
        ai = add_accessor(ib, 5125, nv, "SCALAR", 34963)
        meshes.append({"primitives": [{
            "attributes": {"POSITION": ap, "NORMAL": an},
            "indices": ai,
            "material": mi,
            "mode": 4}]})
        cursor += nv

    nodes = [{"mesh": i, "name": name}
             for i, name in enumerate(
                 ["SunGear", "PlanetGear1", "PlanetGear2", "PlanetGear3",
                  "RingGear", "Carrier"])]
    gltf = {
        "asset": {"version": "2.0", "generator": "projectory-demo-gearbox"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    bin_pad = bytes(-len(bin_blob) % 4)
    bin_blob += bin_pad
    total = 12 + 8 + len(js) + 8 + len(bin_blob)
    glb = struct.pack("<III", 0x46546C67, 2, total)
    glb += struct.pack("<II", len(js), 0x4E4F534A) + js
    glb += struct.pack("<II", len(bin_blob), 0x004E4942) + bin_blob
    return glb


NAMES = {1: "gearbox_v1.glb", 2: "gearbox_v2.glb", 3: "gearbox_v3.glb"}

if __name__ == "__main__":
    for v in (1, 2, 3):
        glb = parts_to_glb(build(v))
        path = OUT / NAMES[v]
        path.write_bytes(glb)
        tris = sum(len(mb.positions) // 3 for mb, _ in build(v))
        print(f"{path.name}: {len(glb):,} bytes, {tris} triangles")

#!/usr/bin/env python3
"""Seed the Planetary Gearbox demonstration project through the public API.

Reproducible on any backend (local or production): pass --api, --email and
--password for the demo account. The script never overwrites existing
projects — it creates a new project each run unless --project-id is given.

Stages (run in order):
  models   create the project and upload gearbox_v1..v3.glb as revisions
  images   upload rendered PNGs (cover_*.png) as gallery images
  comments post revision-scoped feedback matching the design changes
  all      models + images + comments

Example (local):
  python3 seed.py --stage all \
    --api http://127.0.0.1:8299 --email demo@example.com --password 'DemoPass26'
"""

import argparse
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent

REVISIONS = [
    ("gearbox_v1.glb", "v1",
     "Initial planetary gearbox concept: sun gear, three planet gears and "
     "internal ring gear on a solid disc carrier."),
    ("gearbox_v2.glb", "v2",
     "Carrier revised to a three-arm design to improve clearance around the "
     "ring gear wall and reduce material in low-stress regions."),
    ("gearbox_v3.glb", "v3",
     "Carrier refined further: material-removal pockets added between the "
     "arm rails while keeping the pin bosses unchanged."),
]

COMMENTS = [
    ("v1", "carrier",
     "The solid disc carrier is easy to manufacture but leaves little "
     "clearance near the ring gear - worth revisiting before prototyping."),
    ("v2", "carrier arms",
     "The three-arm carrier opens up the assembly nicely. Pin bosses look "
     "consistent with v1, so the gear train stays aligned."),
    ("v3", "arm pockets",
     "The pockets in each arm read clearly and keep the pin bosses intact. "
     "Nice iteration - the design intent is easy to follow across revisions."),
]

PROJECT = {
    "title": "Planetary Gearbox — Battlebot Drive System",
    "description": (
        "Two-stage planetary gearbox concept for a battlebot drivetrain. "
        "Sun gear input, three planet gears on a custom carrier, internal "
        "ring gear output stage. Modeled as a design study: three revisions "
        "show the carrier evolving from a solid disc to a pocketed arm "
        "design. Geometry is illustrative, not a validated engineering model."
    ),
    "subject": "Mechanical Engineering",
    "project_date": "Fall 2026",
    "technologies": ["CAD Design", "FEA Analysis", "MATLAB", "Python", "3D Printing"],
}


def req(api, method, path, token=None, json_body=None, form=None, file=None):
    url = f"{api}{path}"
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if json_body is not None:
        data = json.dumps(json_body).encode()
        headers["Content-Type"] = "application/json"
    elif form is not None or file is not None:
        import mimetypes
        import uuid
        boundary = uuid.uuid4().hex
        body = bytearray()
        for k, v in (form or {}).items():
            body += f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
        if file:
            fname, fbytes = file
            ctype = mimetypes.guess_type(fname)[0] or "application/octet-stream"
            body += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; '
                     f'filename="{fname}"\r\nContent-Type: {ctype}\r\n\r\n').encode()
            body += fbytes + b"\r\n"
        body += f"--{boundary}--\r\n".encode()
        data = bytes(body)
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
    else:
        data = None
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r) as resp:
            return json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:300]
        raise SystemExit(f"{method} {path} -> {e.code}: {detail}")


def login(api, email, password):
    out = req(api, "POST", "/auth/login", json_body={"email": email, "password": password})
    return out["access_token"]


def revisions_by_label(api, pid, token):
    revs = req(api, "GET", f"/projects/{pid}/model/revisions", token)
    return {r["version_label"]: r["id"] for r in revs}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8299")
    ap.add_argument("--email", required=True)
    ap.add_argument("--password", required=True)
    ap.add_argument("--project-id", type=int, default=None,
                    help="existing demo project id (skip creation)")
    ap.add_argument("--stage", choices=["models", "images", "comments", "all"],
                    default="all")
    args = ap.parse_args()

    token = login(args.api, args.email, args.password)
    pid = args.project_id

    if args.stage in ("models", "all"):
        if pid is None:
            pid = req(args.api, "POST", "/projects", token, PROJECT)["id"]
            print(f"created project {pid}")
        for fname, label, note in REVISIONS:
            req(args.api, "PUT", f"/projects/{pid}/model", token,
                form={"version_label": label, "change_note": note},
                file=(fname, (HERE / fname).read_bytes()))
            print(f"uploaded {fname} as {label}")

    if args.stage in ("images", "all"):
        if pid is None:
            raise SystemExit("images stage needs --project-id")
        for png in sorted(HERE.glob("cover_*.png")):
            req(args.api, "POST", f"/projects/{pid}/images", token,
                form={"label": png.stem.replace("_", " ")},
                file=(png.name, png.read_bytes()))
            print(f"uploaded image {png.name}")

    if args.stage in ("comments", "all"):
        if pid is None:
            raise SystemExit("comments stage needs --project-id")
        rev_ids = revisions_by_label(args.api, pid, token)
        for label, component, body in COMMENTS:
            req(args.api, "POST", f"/projects/{pid}/comments", token,
                json_body={"body": body, "revision_id": rev_ids[label],
                           "component": component})
            print(f"commented on {label} ({component})")

    print("done")


if __name__ == "__main__":
    main()

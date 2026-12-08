# Planetary Gearbox demo assets

Illustrative demo project assets for the Projectory revision workflow. These
files live outside `app/` — they are seed/demo data, not application code, and
are only uploaded when `seed.py` is run explicitly.

## Assets

- `gearbox_v1.glb` — initial concept: sun gear, three planet gears, internal
  ring gear, solid disc carrier.
- `gearbox_v2.glb` — carrier revised to a three-arm design for clearance around
  the ring gear; pin bosses unchanged.
- `gearbox_v3.glb` — carrier refined with material-removal pockets between the
  arm rails; pin bosses unchanged.
- `cover_gearbox_v{1,2,3}.png` — gallery images rendered from the actual models
  in the app's own ModelViewer.

All GLBs are self-contained binary glTF (~300 KB), share the same scale and
orientation, and contain six named nodes: `SunGear`, `PlanetGear1..3`,
`RingGear`, `Carrier`.

## Regenerate the models

    python3 build_assets.py

Pure standard-library Python; writes the three GLBs next to the script.

## Seed a demo project

Requires a running backend and an existing account. The script creates a
project titled "Planetary Gearbox Assembly" owned by that account, uploads the
three GLBs as revisions v1→v3 with change notes, posts one revision-scoped
comment per revision, and uploads the three cover images. It never touches
other users' data; re-running creates a fresh project unless `--project-id`
targets an existing project it owns.

    python3 seed.py --api http://127.0.0.1:8299 \
        --email demo@example.com --password <password>

Stages can run independently: `--stage models|comments|images`, with
`--project-id <id>` for the later stages.

For production, point `--api` at https://projectory-backend.onrender.com using
a dedicated demo account — do not run against real student data.

Nothing here fabricates engineering validation: change notes describe geometry
intent only (no FEA, stress, or mass-reduction claims).

# Stitch reference export

Durable copy of the Stitch export supplied for the Stitch-led UI redesign (#33). It replaces the ignored local `temp/stitch_secret_mission_christmas/` folder, so the design no longer depends on one machine.

- `_1/` … `_9/`, `qr_code/`: one `code.html` per screen. Open a file directly in a browser; it loads Tailwind and fonts from public CDNs.
- `secret_mission_christmas_design_system.md`: Stitch's original design-system notes.

The files are kept verbatim (Prettier ignores them). Do not edit them to match the app; record adaptations instead.

- Screen-to-surface mapping and required gameplay adaptations: `docs/design-system.md` → "Stitch screen mapping".
- Per-prototype deviations and owner review notes: `docs/design/prototype-review.md`.

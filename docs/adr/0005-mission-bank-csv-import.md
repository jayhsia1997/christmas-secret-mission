# Mission Bank from CSV import; no Host mission editor in MVP

Canonical Mission templates live in `docs/secret_mission_christmas.csv` (bilingual copy, level, points 10/20/30) and are imported into Firebase by a repo script into a global Mission Bank. At Game start the app draws a per-Game Mission Catalog and assigns one Easy, one Medium, and one Hard per Player without reuse. MVP has no in-app Host CRUD for missions—change the CSV and re-run the import. Scoring uses each Mission's `points`; Accusation success is +20 / failure −10 to match that scale.

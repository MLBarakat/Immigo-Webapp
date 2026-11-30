# Onboarding artwork (PR-G1)

These files are copied from the checksummed design pack at
`docs/plans/assets/PLAN-REC-01/v4/source/art/`.

- `hero_trim.png` — trimmed, background-free flag-and-Capitol artwork for step 1.
- `wave.png` — decorative wave used behind the pinned footer on all three steps.
- `logo_icon.svg` — local logo lockup; the live modal still uses the existing logo asset.

The plan calls for WebP at 780 px and 1170 px. This PR ships the processed PNGs
because the repository has no WebP encoder dependency. Follow-up: convert to
WebP with an approved tool and update the imports without adding a runtime
dependency.

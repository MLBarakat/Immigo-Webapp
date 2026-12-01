# Onboarding artwork

Generated from the two original artwork files, which are kept as the source of truth in
`docs/plans/assets/onboarding-art-source/`:

- `immigo_welcome_background_top.svg` (flag and Capitol) becomes `hero-780.webp` and `hero-1170.webp`.
- `immigo_welcome_background_bottom.svg` (stars-and-stripes wave) becomes `wave-780.webp` and `wave-1170.webp`.

The originals are JPEGs wrapped in SVG on an opaque cream background. `scripts/build-onboarding-art.py`
extracts them, scales the cream to pure white so the art blends into a white page, keys the hero's
flat background to transparency (only the border-connected part, so the flag's white stripes survive),
trims it, and exports WebP at 780 px and 1170 px wide (2x and 3x of a 390 px phone).

To regenerate (needs Pillow, NumPy and SciPy; it is not part of the app build):

    python3 scripts/build-onboarding-art.py

`OnboardingShell` loads both sizes through `srcset`. The files total about 106 KB, versus about
410 KB for the two original SVGs.

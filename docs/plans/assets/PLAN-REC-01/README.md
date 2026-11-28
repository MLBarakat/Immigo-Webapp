# Design references for PLAN-REC-01 (onboarding v2)

Place this folder at `docs/plans/assets/PLAN-REC-01/` (delete any existing folder of that name first;
on macOS and Windows `V2`/`v2` are the same name, so a leftover folder can overwrite files).

**Reference only. Do not copy the HTML/CSS into the app.** Rebuild the screens in React with the app's Tailwind
tokens and i18n, as PLAN-REC-01 section 6 says.

| File | What it shows | Used by |
|---|---|---|
| `v4/1-onboarding-flow.png` | The three agreed screens: Welcome, Learning Goal, Learning Mode (recommended) | PLAN section 6.1-6.3 |
| `v4/2-learning-goal-states.png` | One question open at a time, collapsed answers, the optional filing-date and age/residency blocks and their inline insights | PLAN section 6.2 |
| `v4/3-icon-inventory.png` | All 31 option icons (every one unique) | PLAN section 6.5 |
| `v2/1-final-screens.png` | Earlier three-screen reference (Welcome, Mode, Microphone). The microphone step was dropped; use v4 for the flow | background art placement |
| `v2/2-font-size-setting.png` | Layout at the app's 80% / 100% / 125% font sizes | PLAN section 6.4 |
| `v2/3-art-cropping.png` | Hero artwork cropping from 320px phones to landscape and tablet | PLAN section 6.4 |
| `*/source/` | Mockup HTML and processed artwork, visual reference only | - |

## Integrity check (do this before starting)
```
sha256sum -c SHA256SUMS        # macOS: shasum -a 256 -c SHA256SUMS
file v4/*.png v2/*.png         # every .png must say "PNG image data"
```
If a `.png` reports "ASCII text" or "HTML document", the files were copied with shifted names. Re-copy from the original zip.

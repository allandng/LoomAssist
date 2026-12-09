# Onboarding

The full-bleed first-run walkthrough at /onboarding: welcome, the account choice, and the steps after it.

## Sub-features

- The welcome copy carries no key hint (`ON1`).
- At 960 the Continue button can be scrolled into the window and nothing covers it (`SI1`).

## How to get to it (user POV)

- A first launch with no `loom:onboarded` flag lands here. Continue walks the steps.

## Driving it with verify-loomassist

- case `onboarding` (layout sizes) sets `loom:onboarding:step` in sessionStorage, reads step 1, continues to step 2 and scrolls.

## Gotchas

- Every plan sets `loom:onboarded` so other pages do not redirect here.
- The page has no sidebar or top bar, so shell checks do not apply.

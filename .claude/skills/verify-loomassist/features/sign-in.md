# Sign-in

The full-bleed sign-in card at /auth/sign-in: provider buttons, email and password, and Continue without an account.

## Sub-features

- At every size Continue without an account can be scrolled into the window and nothing covers it (`SI1`).

## How to get to it (user POV)

- From onboarding's account step, or /auth/sign-in. Local mode is the default, so most users never need it.

## Driving it with verify-loomassist

- case `sign-in` (layout sizes) scrolls the card and reads the last button.

## Gotchas

- Without `SUPABASE_URL` the provider buttons answer 503. The case never presses them and types no credentials.

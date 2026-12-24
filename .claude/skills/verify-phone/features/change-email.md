# Change your email

A person moves their sign-in to a new address, with a code sent to it. The old address is told.

## Sub-features

- `email-code`: ask for a code.
- `email-wrong-code`: a wrong code changes nothing.
- `email-changed`: the right code changes the address everywhere.

## How to get to it (user POV)

- More, then your name at the top, then "Change email".

## Driving it with verify-phone

Preconditions: the baseline.

- **All three:** `V drive change-email`. `change-email-submit` with a wrong code shows `change-email-message`. The code from `inbox-new-address.json` ends on "Your email has changed." Profile shows the new address, and `inbox-old-address.json` has one email, "Your Flump sign-in email was changed".

## Gotchas

- WorkOS is stood in for, so this proves the app and the backend, not WorkOS's own rules on codes and addresses.

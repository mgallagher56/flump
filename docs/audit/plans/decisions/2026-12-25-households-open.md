# Households open before the new terms apply (25 December 2026)

The last condition for opening households was a privacy notice and terms that cover them, released and in force. Privacy notice 0.20 and terms 0.11 were released on 24 December 2026 and apply from 12 January 2027.

The owner asked on 25 December 2026: "can we turn it on now?" They were told that:

- the terms promise at least 14 days' notice of a change, so opening now breaks that promise
- two people would share figures before the notice that explains it applies
- only the owner has an account, and a new person agrees to the newest terms when they sign up.

They answered: "We have no users so this doesn't matter".

- **The condition is now "released".** `HOUSEHOLD_LAUNCH_CONDITIONS_MET` is true, and `HOUSEHOLD_ENABLED` is set in the live environment once the release with it is out.
- **The website follows.** The marketing site reads which areas are open when it is built, so it is rebuilt after the switch goes on.
- **The legal pages do not change.** Their dates stay as published, and the 14 days' notice stands for every other change.
- **To close households again,** unset `HOUSEHOLD_ENABLED`. What people saved is kept.

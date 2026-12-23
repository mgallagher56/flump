# When Home stops sending people to set-up (24 December 2026)

The owner filled an account through a connected AI app and said: "when I click the home icon now it takes me back to the onboarding pages, even though I have loads of figures entered."

- **Cause:** Home opens only once the profile's `onboardingCompleted` is true, and only the last set-up screen saved it. A saved import never did, however much it added.
- **Rule:** saving an import that writes a balance or adds an account, or a change set that adds a record, marks set-up as finished in the same transaction. One that only changes or deletes records, or writes nothing, does not. Undoing the import leaves set-up finished: Home and its checklist show what to add.
- **Accounts already filled this way** are corrected once, by a migration.
- **What set-up would have asked** stays on Home's checklist and in Profile. Sending these people through set-up instead would add accounts and budget lines beside the imported ones and count them twice.

## Save and exit

He then said: "if I press save and exit, it takes me to the Accounts page, then if I click the logo or home nav item it brings me back to the set up again".

- **Cause:** "Save and exit" saved the answers but not that the person had left, so Home could not tell them from someone new.
- **Rule:** leaving is saved (`setup` in the profile's `introsSeen`), and Home and every page of the phone app open from then on (`isSetUpDue`).
- **Carrying on:** Home shows "Finish setting up" only while there is no account and no budget line. On web it is a row in the checklist's place; on the phone it is the checklist's first step until the phone gets the same row.
- **No double counting:** finishing set-up adds a starting account or budget line only for a kind the person does not already hold (`heldSeedKeys`). An import, or a row added by hand, is the fuller record.

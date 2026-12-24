# Reminders come at 9am or later (2026-12-24)

Preferences said the phone's date reminders and check-in day reminder come "at 9am". On Android they can come later.

- **Cause.** Both are scheduled for 9am on the phone's clock. Android 12 and later delivers a scheduled notification at the exact minute only to an app that holds its exact alarm permission. Without it Android picks the moment: never early, often within the hour, and later with battery saver on or the phone off.
- **Not chosen: exact timing.** `SCHEDULE_EXACT_ALARM` is denied by default from Android 14, so each person would have to allow it in the phone's settings. Google Play keeps `USE_EXACT_ALARM` for alarm and calendar apps.
- **Decision.** Both lines now say "at 9am or later". One wording serves iPhone and Android, and it gives no limit that Flump cannot keep.
- **Sign-off.** `fable-decider` (an independent Fable decider, not the owner) approved both lines on 24 December 2026. They replace the words signed on 22 December 2026 under "Date reminders on the phone" in [DECISIONS.md](../DECISIONS.md), where "nothing is sent late" still holds in one sense: a reminder whose time has passed before it is scheduled is never sent.

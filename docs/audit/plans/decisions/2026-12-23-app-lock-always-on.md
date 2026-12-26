# App lock is always on (23 December 2026)

Changed in part by [the app's own PIN](./2026-12-25-app-pin.md) (25 December 2026): Flump no longer opens with the phone's passcode, a phone with no screen lock can open it, and the setting is in Profile, Security.

App lock on the phone was a switch, off by default (E12 S9, 27 November 2026). A list of ways to lower the household risks proposed offering it before someone joins a household. The owner said: "the proposed changes sound good. implement them and set the app lock to be always required the same as it would for a bank".

- **For everyone signed in**, household or not. There is no switch and no way to turn it off in Flump. Settings, This phone says so.
- **When it asks.** On opening Flump and after a minute away. The phone's prompt comes up by itself; once cancelled, the person presses Unlock. Someone who has just typed their sign-in is not asked again. "Sign in again" opens a browser: a sign-in that goes through counts the same way, and one left open and abandoned for a minute locks Flump.
- **A phone with no screen lock cannot open Flump.** It asks the person to set one, and they can still use the website.
- **Screenshots are always off on Android** while someone is signed in, because the lock blocks them. This was so before for anyone who had it on.
- **Home screen widgets.** On 23 December 2026 the owner had chosen "Off at first, hidden with App lock" for figures there. With the lock always on that would hide them always, so they now follow their own switch, off at first, and Hide amounts. This part was the builder's choice, not the owner's words.
- **The end-to-end test build has no lock**, because a simulator has no screen lock. A release build cannot be that build.

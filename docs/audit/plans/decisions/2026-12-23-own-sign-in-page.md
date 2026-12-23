# Flump's own sign-in page (23 December 2026)

WorkOS's hosted sign-in page can only use Flump's own web address for $99 a month, which the owner turned down on 21 December 2026. After a trial and a plan to close its gaps, the owner on 23 December: "push forward". On its look: "Can we match the WorkOS sign in page styling and options?"

What follows is the building session's design.

- **Off until the owner says.** `OWN_SIGN_IN` on web and the backend. The public privacy notice and the cookies page change before it goes on.
- **WorkOS stays behind it.** Accounts, sessions and codes are still WorkOS's. Its page stays one link away, for passkeys and passwords and for anything ours cannot do.
- **Same options, one card.** An emailed code, Google, Microsoft and Apple, then "Use a passkey or password".
- **A human check, normally unseen.** Cloudflare Turnstile, free, shown only when Cloudflare needs the person to act.
- **Cloudflare's script on the sign-in pages alone.** The way in and out of them loads a new document, so the wider policy never covers the rest of the app.
- **Two cookies.** One for ten minutes between the two steps, and one for 180 days that keeps a stranger from using up someone's codes. Neither is for counting or advertising.
- **Every check is on the backend,** so web and the phone app share them.

**Sign-off.** An independent `fable-decider` signed the guard changes on 23 December: `require` in the phone's lazy loader alone, `sign-in` in the module boundaries with no imports, `sign_in_codes` in `MIGRATION_ONLY_TABLES`, and the device cookie that account deletion clears. It recommends two security exceptions, which are the owner's to allow: the three sign-in routes in `UNGUARDED_ALLOWLIST`, and Cloudflare in the policy of the sign-in pages. The owner allowed both the same day.

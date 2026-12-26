# The website signs people out by itself (26 December 2026)

The owner asked: "because we hold users financial information, what sort of web app security should we have in terms of automatically signing users out? For example if they were on a shared computer or close a tab/window and think they are signed out but someone else can reopen the browser and they would still be signed in".

He was recommended "signing people out after 15 minutes unused, or about a minute after they close the last tab, unless they turn on 'Keep me signed in on this browser'", with 12 hours at most and "Sign out everywhere", for the website only. He answered "Yes". Stricter limits of 5 to 10 minutes for everyone, and leaving it as it was, were turned down.

The builder chose these:

- **The website holds the limits, not WorkOS.** The phone app shares the WorkOS application, so a shorter setting there would sign people out of the phone. WorkOS also counts a session as used when its token is refreshed, which an open page does with nobody there.
- **The server decides.** Each request carries a signed record of the sign-in: whose it is, when it started and when it was last used. A missing, changed or mismatched record ends the sign-in, so deleting it gains nothing. The page's own clock only gives the warning and clears the screen on time.
- **One more minute on the server.** A page in use tells the server at most once a minute, so the server allows 16 minutes. The page still acts at 15.
- **Use means a press, a key, a scroll or opening a page.** What a page loads by itself does not count, or a page left open would never end.
- **A cookie says that a tab is open.** The last page to close leaves it a minute to live, which covers a reload. Another open tab writes it again at once, so nothing counts tabs. When the page itself goes to another site, such as Stripe, it gets 15 minutes, so paying does not sign anybody out.
- **The WorkOS session ends too**, so a copy of the old cookie stops working once its access token runs out, within minutes. If WorkOS cannot be reached, the person is still signed out in the browser.
- **A page cannot end a sign-in that is still in use.** The server looks at the record first. A tab that slept while another was used gets the time left and carries on.
- **"Keep me signed in" is off to begin with** and belongs to one browser and one person. Signing out turns it off. "Sign in again" before a sensitive change keeps it.
- **"Sign out everywhere" ends the other sign-ins first**, then this one, so a failure leaves the person signed in to try again.

What it does not do:

- A browser without the Navigation API (older Safari and Firefox) cannot say that it is going to a payment page, so coming back after a minute asks for a new sign-in. The payment itself is not affected.
- A browser that is killed, or loses power, cannot shorten the open tab cookie. If it brings its tabs back, the 15 minutes still apply.
- Everybody who was signed in when this is released signs in once more, because their sign-in has no record.

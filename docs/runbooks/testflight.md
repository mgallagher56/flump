# Runbook: iPhone and iPad builds on TestFlight

How an iPhone and iPad build of Flump gets to testers. Expo (EAS) builds the app, signs it and uploads it to App Store Connect, and TestFlight gives it to testers. Nothing here sends the app to the App Store: that is a separate step in App Store Connect.

"App release" (`.github/workflows/app-release.yml`) builds the iPhone app along with the Android one: `google-play.md` says when it runs and holds the token it needs. The app's number in App Store Connect is `ascAppId` in `apps/mobile/eas.json`.

## First build (owner, once)

1. **Membership.** [developer.apple.com/account](https://developer.apple.com/account) shows the membership as active, and [App Store Connect](https://appstoreconnect.apple.com) opens with no agreement waiting to be accepted.
2. **Settings of a store build.** The same Expo `production` variables as Android (`google-play.md`, "Setting up", step 3). `EXPO_PUBLIC_REVENUECAT_IOS_KEY` is optional: without it nobody can buy Plus in the app.
3. **Build and upload.** On a computer signed in to Expo, from the repository's top folder, on an up-to-date `main`:

   ```bash
   bun install --cwd scripts/eas-cli --frozen-lockfile --ignore-scripts
   cd apps/mobile
   ../../scripts/eas-cli/node_modules/.bin/eas build --platform ios --profile production --auto-submit
   ```

   It asks for the Apple Account that holds the membership, its password and a code. Choose the team Flump Tech Ltd. Say yes to a new distribution certificate, provisioning profile and App Store Connect API key. Expo keeps the certificate, profile and key. None of them is ever put in the repository, a log or a message.

The command registers `io.flump.app` with Apple, makes the app in App Store Connect, and makes an internal testing group, "Team (Expo)", with the account's admins in it. That group gets every later build. If the name "Flump" is taken on the App Store, Expo warns and names the app "Flump" with six letters and numbers after it in brackets: change it in App Store Connect. If the group is missing, make an internal group by hand under TestFlight.

## Testers

- **Internal:** up to 100 people on the App Store Connect team. No review by Apple. Add them under Users and Access, then to the group under TestFlight.
- **External:** up to 10,000 people, by email or a public link. Apple reviews the first build of each version, and needs a description, a feedback email and a test sign-in.

Testers install Apple's TestFlight app and open the invitation email on the device. A build stops working 90 days after its upload.

## Version numbers

Expo keeps the build number and adds one for each store build, as on Android. The version people see is `version` in `apps/mobile/app.config.ts`, the same for both stores.

## When it fails

| What it says                                                            | Why                                                                                                                    |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| "App Store Connect API Keys cannot be set up in --non-interactive mode" | Expo has no upload key for the app. Run the command of the first build, step 3, and say yes to a new key               |
| Apple refuses the signing certificate                                   | It ends after a year, or was revoked, and a nightly build does not replace it. Run the same command and make a new one |
| Expo says the month's builds are used up                                | The free plan's 15 iPhone builds are gone until the 1st                                                                |
| Uploaded, but not in TestFlight                                         | Apple is still processing it, or has emailed the account holder a reason for refusing it                               |

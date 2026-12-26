# Runbook: Android releases on Google Play

How a new Android version gets to testers without anyone opening the Play Console. The owner asked for the service account on 24 December 2026.

"App release" (`.github/workflows/app-release.yml`) builds the Android and iPhone apps at 04:00 UTC on any day when a release pull request merged in the 24 hours before. It builds the newest `main`. Once a day, because Expo's free plan has 15 builds a month for each phone and stops until the 1st when they run out (owner, 25 December 2026). A release pull request opens for web, backend and marketing changes only, so after a change to the phone app alone, or to have a version sooner, start it by hand: **Actions, "App release", Run workflow**, from `main` only. A build by hand counts towards the 15. It does not wait for `main`'s checks: if those fail, the phone version still reaches testers.

For Android, it asks Expo (EAS) for a store build. Expo builds it, signs it, and uploads it to the **internal testing** track. Follow it at expo.dev, in the project's Builds and Submissions. `testflight.md` has the iPhone side.

| What                            | Where it is kept                                                 | What it can do                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Google Play service account key | Expo, the project's Credentials                                  | upload and roll out to the testing tracks (internal, closed and open) of Flump only                                                              |
| Android upload key (keystore)   | Expo, made on the first build                                    | sign uploads; Google holds the key that signs what people install                                                                                |
| `EXPO_TOKEN`                    | GitHub, the `google-play` environment, which only `main` can use | what its robot user's Developer role allows: start builds, send updates and manage the project's credentials, so it can reach the two keys above |

None of them is ever put in the repository, a log or a message.

## Setting up (owner, once)

1. **Service account.** In a Google Cloud project, turn on the [Google Play Android Developer API](https://console.cloud.google.com/apis/library/androidpublisher.googleapis.com) and make a service account with no roles. In the Play Console, Users and permissions, invite its email. Leave account permissions empty. Under app permissions, for Flump only, tick "View app information (read-only)" and "Release apps to testing tracks".
2. **Its key.** Make a JSON key. In Expo, open the project, Credentials, the Android application identifier, and add it under "Google service account key for Expo Submit". Then delete the file. If the identifier is not there yet, step 4 adds it.
3. **Settings of a store build.** In Expo, Environment variables, the `production` environment, set `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WORKOS_CLIENT_ID`, `EXPO_PUBLIC_MARKETING_URL` and `EXPO_PUBLIC_WEB_APP_URL`, as plain text: they are public. `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` is optional: without it nobody can buy Plus in the app (`staging.md` section 4.4). The other optional ones are in `apps/mobile/README.md`. Never set `EXPO_PUBLIC_WORKOS_API_URL` there. A store build stops if one of the four is missing or unsafe (`apps/mobile/scripts/check-store-config.ts`). Without that check the build would pass, reach testers, and only then say "This build is misconfigured".
4. **First build, by hand.** Step 5 needs its file, and Expo makes the upload key for that name if it has none. On a computer signed in to Expo, from the repository's top folder:

   ```bash
   bun install --cwd scripts/eas-cli --frozen-lockfile --ignore-scripts
   cd apps/mobile
   ../../scripts/eas-cli/node_modules/.bin/eas build --platform android --profile production
   ```

5. **First upload, by hand.** Download the `.aab` from Expo. In the Play Console, Internal testing, make a tester list and a release, choose the Google-generated signing key, upload the file and roll it out. Google's guide to its API asks for the first one to be made there.
6. **Token.** Keep to this order, and do not run "App release" before it is finished.
   1. In GitHub, Settings, Environments, open `google-play`, or make it. It may be there already with no protection: GitHub makes a missing environment by itself when a workflow asks for it.
   2. Under deployment branches and tags, choose "Selected branches and tags" and add `main` alone. Without this, any branch can read the token.
   3. Under Settings, Secrets and variables, Actions, check that there is no repository secret called `EXPO_TOKEN`, and delete it if there is. The workflow would use it, and every branch can read it.
   4. In Expo, make a robot user with the **Developer** role, the lowest that can start builds, and an access token for it. Do not use a token of your own: it could do everything you can.
   5. Save it in the `google-play` environment as the secret `EXPO_TOKEN`.

RevenueCat needs a service account too, with financial permissions (`revenuecat.md`). Make a separate one, so that neither key can do the other's job.

## Expo's build tool

`scripts/eas-cli` holds the tool with its own lockfile, which Renovate updates and the Dependency audit checks. It pins `tar` and `ws` above what the tool asks for, because the versions it asks for have known faults. Remove each pin when a new version of the tool no longer needs it.

## What is uploaded

Expo gets a copy of the working folder, less what `.easignore` names: the git history, the visual regression tests and the docs. That takes the upload from about 290 MB to 14 MB. Expo stops reading `.gitignore` once `.easignore` exists, so a rule added to one belongs in both, and one that starts with `!` needs placing by hand; `scripts/easignore.test.ts` checks it.

## Version numbers

Google refuses a version code it has seen before. Expo keeps the number and adds one for each store build (`appVersionSource: "remote"` and `autoIncrement` in `apps/mobile/eas.json`). The version people see is `version` in `apps/mobile/app.config.ts`.

## Going to production

Nothing here does it. The service account cannot, until the owner adds "Release to production, exclude devices, and use Play App Signing" to it. Until then, promote a tested release in the Play Console.

## When it fails

| What it says                                                  | Why                                                                                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "CI Pipeline has not passed on this commit"                   | main's CI run failed or has not finished, so nothing was built. Once it is green, run the workflow by hand                                                    |
| "The google-play environment has no EXPO_TOKEN secret"        | step 6                                                                                                                                                        |
| Google says the bundle is signed with the wrong key           | the keystore in Expo was removed or replaced, and Expo made another. Put the old one back, or ask for an upload key reset in the Play Console (App integrity) |
| `EXPO_PUBLIC_...` "is not set"                                | step 3                                                                                                                                                        |
| "Package not found"                                           | the app is not in the Play Console under this package name, or step 5 has not been done                                                                       |
| "The caller does not have permission"                         | step 1: the invitation, the app it covers, or the permission                                                                                                  |
| "Only releases with status draft may be created on draft app" | Google still counts the app as a draft. Roll out the release in step 5 and finish the set-up tasks on the Play Console dashboard                              |

If a key may have leaked, delete it in Google Cloud (Service accounts, Keys), make a new one and replace it in Expo. For the token, revoke it in Expo.

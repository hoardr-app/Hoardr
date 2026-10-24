yes# Phase B — manual test run

Phase B added the social layer: profiles, follows, a feed, posts, reactions, comments, notifications and push. It's 10 commits on `phase-b-social` (B0–B9). According to `docs/FRONTEND_PLAN.md` ("Phase B status"), it was run on an Android emulator against the mock server, and the 139 Jest tests, `tsc` and `eslint` all pass.

## What changed, by commit

| Commit | What it adds |
|---|---|
| **B0** `8f9aae4` | App ID renamed to `com.hoardr.app`. Firebase is wired for push only (FCM), plus the Android 13+ notification permission. |
| **B1** `f1fd602` | The social API in `openapi.yaml` and in the mock server (`mock-server/src/social.js`). It adds seeded users and posts, and a dev-only `POST /dev/simulate` route for testing alone. |
| **B2** `07d2d08` | Shared building blocks: `Avatar`, `InfiniteList`, a common photo upload path (item photos now use it too), and relative times ("5m"). |
| **B3** `ff3601e` | A Profile tab, other users' profiles with follow/unfollow, edit profile (name, bio, avatar), follower/following lists, user search, and read-only views of other users' public collections. The camera UI moved to `shared/camera`. |
| **B4** `a81052d` | A Feed tab with Following and Everyone views, post cards, a post screen with comments, and a Posts section on profiles. |
| **B5** `23b3660` | Reactions (one per person, shown instantly and undone if the server call fails), adding and deleting comments, and deleting your own posts. These actions need a connection and say so when you're offline. |
| **B6** `03948eb` | A post composer with text, an optional photo from camera or gallery, and an optional item from one of your public collections. Your own public, synced items get a "Share this find" button. Item photos and avatars can now also come from the gallery. |
| **B7** `0317162` | A notifications bell with the unread count in the Feed header, a badge on the Feed tab, and an inbox. Opening the inbox marks everything read and highlights the new ones. Data refreshes when the app comes back to the foreground. |
| **B8** `23ce992` | Push notifications: the permission prompt, device token registration, an in-app banner for pushes that arrive while the app is open, and tap-to-open (also from a cold start). Signing out unregisters the device first. |
| **B9** `6b3c15d` | Fixed a bug where comment counts in the feed could lag behind the post screen. Added the "Phase B status" notes. |

## Setup

- **The app ID changed in B0** from `com.hoardrapp` to `com.hoardr.app`. The old app on a device is a separate app with no Firebase in it. Opening it with the new JavaScript fails at startup with `[runtime not ready]: Error: No Firebase App`. Build and install the new app (`npm run android`, or `cd android && ./gradlew installDebug`) and open **Hoardr** from that install. You can uninstall the old one with `adb uninstall com.hoardrapp`.
- Start the mock server with `npm run mock-server`, then `npm run android`.
- Log in as `demo@hoardr.app` / `password123`. The seeded users `mira@`, `jonas@`, `ana@` and `sam@hoardr.app` use the same password.
- **Android 17 debug builds** ask for "nearby devices" on first launch. Allow it, or the app stays stuck on "Loading from 10.0.2.2:8081".
- The emulator needs `-gpu swiftshader_indirect` on this machine: `emulator -avd Medium_Phone_API_37.0 -no-snapshot-load -gpu swiftshader_indirect -cores 4`
- Restarting the mock server forgets every session, so the app signs you out and you have to log in again.
- To create notifications for the demo user without a second device, run:
  `curl -X POST localhost:4000/dev/simulate -H "Content-Type: application/json" -d "{\"action\":\"comment\"}"`
  The action can be `react`, `comment` or `follow`.

## Test checklist

**Already checked on the emulator (worth repeating quickly):**
1. Log in. The notification permission prompt appears and the device is registered.
2. The Feed tab shows Following and Everyone, and the bell and tab badge show the unread count.
3. After a simulated comment, the inbox highlights it. Tapping it opens the post with the new comment.
4. Add a comment: it appears and the comment count goes up, in the feed too.
5. React 👍: it highlights right away.
6. In the composer, link an item (only public collections are offered) and post. The post appears at the top of the feed.
7. Search for Sam and follow him. The button and follower count update.

**Not tested yet, so these need the most attention:**
- **Photos:** a post with a camera photo and with a gallery photo, changing your avatar, and adding an item photo from the gallery.
- **The comment box with a full on-screen keyboard.** The emulator only had a floating input bar.
- **A real push arriving and being tapped,** both with the app in the background and fully closed. This needs the Firebase service-account key: `FIREBASE_SERVICE_ACCOUNT=<path> npm run mock-server`. Without it, the mock server only logs `[push] not configured` and the in-app banner can't appear. The inbox and badge still update every 60 seconds or when you return to the app.
- **Deleting:** your own post, your own comment, and someone else's comment on your post.
- **Offline:** reacting, commenting or posting should explain that you're offline.
- **Others' profiles:** opening another user's public collection and item, and the follower/following lists.
- **Edit profile:** name and bio.
- **"Share this find"** on one of your own public items.
- **"Mark all read"** in the inbox: the highlight on new notifications clears right away, and so does tapping a single one.
- **Tab bar icons** show on all five tabs.
- **Sign out:** it should finish quickly and work again on the next login.
- **Deep links** (`hoardr://posts/<id>`, `hoardr://users/<id>`, `hoardr://notifications`), via `adb shell am start -a android.intent.action.VIEW -d "<link>"`.

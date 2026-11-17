# UniGo — 5-minute demo script

| Who | Device | Account | Opens |
|---|---|---|---|
| **A — the student** (presenter) | Phone, or the phone paired with the projected laptop | none needed: opening the site creates a fresh HKU account called "Student" with 110 points | `unigo.easytrans.io` |
| **B — the observer / staff** (teammate) | Second phone or a laptop window | the same: just open the site | Campus Explorer, later `/staff` |

Nobody signs in. The email + code sign-in still exists and appears after **Sign out** (step 6). The staff PIN is **2580**. Presenter tools: **Profile → Demo tools** (`/demo`).

## Pairing: present from the phone, show it on the big screen

1. On both the phone and the projected laptop: **Profile → Pair devices** (or open `/pair`).
2. Type the **same 6-digit number** on both and tap **Pair**. The first device waits up to 2 minutes for the second.
3. Both show a **Paired** pill. The second device is now on the first one's account and repeats its screens, scrolling, taps and typing; a report, redemption or claim is sent once.

Use one device at a time; whichever was touched last leads. The Report trackpad is steered per device, but the area it selects shows on both. To stop: **Paired** pill → **Unpair**. Device B stays unpaired.

## Before class

1. Any device: **Profile → Demo tools → Reset demo data**, untick **Keep accounts signed in**, **Reset now**. Then reload each device: it gets a new account. (A device that has used Sign out shows Welcome; tap **Get started** and sign in with any `…@connect.hku.hk` address, or clear the site data to return to automatic entry.)
2. Device B: **Campus Explorer** → the **›** on the Chi Wah card → **3/F**. Leave it there.
3. Device A: stay on Home.

If anything goes wrong during the demo, repeat step 1.

## The demo

Words in **bold** are what you tap.

### 1. Home (0:00 – 0:20) — device A
- Open the site: you are on Home. *"No sign-up for today: every visitor gets a student account with 110 welcome points."*

### 2. See how busy campus is (0:20 – 1:20) — device A
- **Campus Explorer**. Buildings are coloured by crowd, each with a word and a percentage; the legend shows the five levels and "N student reports · updated …".
- Tap **Main Library**: the card shows its crowd, *"Indoor map not available yet"*. Tap **Chi Wah**, then the **›** on its card.
- Indoor plan: **3/F** → tap **Window seats** → **›**. Show the level, noise, power outlets, "Last updated: No recent reports" and the typical day. *"Nobody reported it in the last half hour, so this is what is usual for this hour."*
- Optional: **See N quieter places** → tap a place → walk time, arrival time and steps → **Start walking**.

### 3. Report and watch it update live (1:20 – 2:30) — devices A and B
- Device A: back to the indoor plan → **Report** in the tab bar → the **Chi Wah** pin → **3/F** → tap **Window seats** on the plan (or drag in the trackpad and release over it) → **Report Window seats**.
- Choose **5** and **Loud** → **Submit report · +10 pts** → "Report submitted", **+10 points**, balance **120 pts**.
- Hold up device B (Chi Wah 3/F, untouched): within about three seconds **Window seats turns red, Full 90%**.
- Optional: **Demo tools → Simulate other students** to move another area while the class watches.

### 4. Spend the points (2:30 – 3:40) — devices A and B
- Device A: **Redeem rewards** → **Café voucher HK$20** → **Confirm redemption · 100 pts** → "Reward redeemed", new balance **20 pts** → the **Wallet** link.
- The pass shows a QR code and `UNIGO-XXXX-XXXX`.
- Device B plays the café: open `/staff` (or scan the QR, or tap **Simulate staff scan** on device A). PIN **2580**, type the code if needed, **Look up code** → **Confirm redemption**.
- Device A, untouched: the pass becomes **Voucher redeemed**. Same code again on device B → "Already used at …".

### 5. Beyond Campus (3:40 – 4:30) — device A
- **Back to Wallet** → back → **Beyond Campus**: four places near HKU with walking times from **HKU · Exit B1**.
- Tap the location row → **HKU** → **Exit A2**: the walking times change. Show **Filters** or search if there is time.
- Tap **10% off lunch** on #24 Foodstation → **Claim offer** → **View in Wallet**. *"Offers are free; using one at the shop earns 20 points."*
- Back: the coupon is under Active, the used voucher under Used & expired.

### 6. Sign-in and guests (4:30 – 5:00) — device A
- Home → **Profile** → **Sign out** → **Get started**.
- **Use another email** → any non-HKU address → **Continue** → tap the "Simulated email" card → **Verify email** → a name → **Start exploring**. *"No real email is sent in the demo."*
- Open **Report & Earn**: *"Verify your HKU email to unlock."* Guests can still browse the map and the places.

## If someone asks

| Question | Show |
|---|---|
| "Can I spam reports?" | Report the same area again: "Report not accepted" with the time you can report it again (one per area per 30 minutes). Points stop at 50 a day; later reports still count. |
| "What if one person lies?" | A report 2 or more levels away from the others counts for much less. Demo tools: simulate 5 reports at "1 Empty" on Window seats and the level drops. |
| "What if I don't have enough points?" | Rewards → Bookstore voucher → **Confirm redemption**: "Unable to redeem" with required, balance and still needed. |
| "Can I redeem the same voucher again?" | Café voucher → **Confirm redemption**: "Unable to redeem", once every 7 days, with the date it is available again. |
| "How do you know it's a student?" | With real sign-in the role comes from the email domain on the server: `@connect.hku.hk` / `@hku.hk` are HKU members, everything else is a guest. The automatic entry is a demo shortcut. |
| "Why only Chi Wah indoors?" | The prototype covers one building in depth; the others show their crowd on the map. |

## After class

**Demo tools → Reset demo data** (accounts not kept) so the public site is clean.

The script is also an automated test: `npx playwright test tests/e2e/demo-script.spec.ts`.

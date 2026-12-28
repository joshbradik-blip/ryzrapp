# Setup saved to the account

Profile answers, injuries, plan and companion are saved to `public.user_setup`,
one private row per account, so signing in on a new phone skips setup.

| File | Role |
|---|---|
| `src/lib/accountSetup.ts` | What is saved, whose it is, which copy wins. Pure TS, `npm run test:account` |
| `src/store/setupSync.ts` | Carries it out: sign-in check, compare, save, sign-out |
| `src/screens/onboarding/RestoreSetupScreen.tsx` | "Looking for your saved plan", with a way past it |
| `supabase/migrations/20261228210000_user_setup.sql` | Table, RLS, server-set revision |

## Rules

- **No one waits who doesn't have to.** With a finished setup on the phone the
  app opens as before and the check runs behind it. A brand-new account goes
  straight to setup. Only a returning user on an empty phone sees the restore
  screen, and "Set up now" always gets past it.
- **One person's setup never reaches another.** The phone remembers whose setup
  it holds (`ownerId`). A different account signing in clears it first. Anything
  the first account had not received is set aside on the phone for its owner.
- **An empty phone never overwrites the account.**
- **Newest change wins** between two phones, compared at launch and sign-in.
  Merely looking at the app before that comparison does not count as a change.
- Subscription tier is never saved here. It comes from RevenueCat.

Saves go 3 seconds after a change, when the app goes to the background, and
before signing out. A failed save stays marked and is retried.

Installs from before this feature have no `ownerId`. Someone already signed in
is taken as the owner; a just-created account is not. An older account signing
in to such a phone keeps what is there unless their account has a saved copy.

Library exercises are saved by id. An exercise a version doesn't know is
dropped, so never reuse an id for a different movement.

Deleting an account deletes the row (`on delete cascade`) and clears the phone.

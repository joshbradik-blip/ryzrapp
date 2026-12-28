# Coach Ryz guided setup

Setup by conversation, for people who find forms hard. Ryz asks, the user talks
(or taps, or types), he fills in the profile, and the user confirms it.

## How an answer becomes a field

1. The phone's speech recognition turns talk into text (`expo-speech-recognition`).
2. Plain answers ("61", "no") are read in code. The rest go to Haiku, which
   returns JSON of what was *said*, in the units it was said in.
3. `coerceAnswer` converts, range-checks and matches ids. Bad values are dropped
   and the question is asked again. A bare "75" for weight is asked again too.
4. Ryz says back what he took down, and the review shows all of it.

One answer can fill several fields; anything volunteered is not asked again.

## Rules worth keeping

- **Injuries** are always asked about, only grow during the conversation, and
  lead the review. "No" to "anything else?" keeps what is known.
- Nothing is saved until the review is confirmed. The exception is choosing the
  typed form partway: age, height and weight carry over if all three are known.
- Talking is never required: tap, type and the full form are on every question.

## Settings

- Off switch: `app_config` row `guided_setup_enabled` = `false`. The typed
  questionnaire becomes the custom path again. No row means on.
- Voice: `COACH_RYZ_VOICE_ID` in `src/constants/voices.ts`, spoken live through
  the `elevenlabs-tts` function, falling back to the phone's voice.
- "Ryz" is respelled "Rise" for speech in `spoken()`.

## Sign-up screen

Ryz greets people on sign-up and log-in (`AuthLayout`). Apple (iPhone only),
Google and email are equal buttons on one screen; the email form opens only for
those who choose it. Apple sign-in was confirmed on a real iPhone on Dec 28 2026
(1.0.23). Google on iPhone is still unconfirmed.

## Check on real phones

- iPhone: Ryz's volume after the first use of the microphone.
- Android: whether a thinking pause cuts the user off (3s is requested, but
  phones may ignore it).

# Changelog

## 1.5.1 (2026-12-12)

- When Run now can't start Claude, the message says your note or question is safe and which run will pick it up. It no longer sounds like the phone link is wrong.
- If the sheet's token for starting Claude stops working, Settings shows how to make a new one.

## 1.5.0 (2026-12-11)

- Lift is a tracker on any day. Each of your lifts shows its best and its last session, and tapping one opens its bests, a chart and every session. Recent sessions show their numbers, and a star marks a new best that week.
- One lift typed two ways now counts as one ("Bench Press" and "Bench press", "Pull Up" and "Pull ups"), so last time and the next suggestion use your whole history.
- Fixed: a logged set disappeared from its card as soon as it was sent, until the next sync. It stays now, and the rest timer counts again.
- BJJ shows your notes like a notebook: the last three sessions, then every session by month. Mat time shows your total hours, the next round number and hours per month.
- Dance puts your last class on top with its stills, then every earlier class with a still and the moves that came up. Moves get a still too, and show a level only once you've set one.
- Notes you sent more than two days ago fold under "Sent earlier", since their tips are in your notes by then.

## 1.4.0 (2026-12-10)

- Add class videos is rebuilt: each video is read in seconds without playing it. The app takes the sound straight out of the file and a still every few seconds, keeps both on the phone, and says when you can delete the video from Photos. They send in the background, and the routine files your teacher's words with the best stills.
- A video is filed under the day it was filmed, even when you add it later.
- If a video can't be read, the app says which one and to keep it.

## 1.3.0 (2026-12-10)

- Class videos in Dance: each move shows your teacher's words from class videos apart from your own cues, with a row of stills from the video. Tap a still to see it large with Claude's caption.
- A page for every class: open it from Last class or the new Classes list to see that day's stills and every tip, grouped by move.
- Before the social counts a move you have only seen in a class video as one you're learning, until you set its level.

## 1.2.3 (2026-12-09)

- New name and icon: Training Notes, since the app covers the whole week now. iPhone keeps a home-screen icon as it was added, so the new name and icon show once the app is added to the home screen again. The web address stays the same.

## 1.2.2 (2026-12-01)

- Class videos: when you pick several, the app now says they are read one after another with no Save button, and says so if another recording is still running instead of ignoring the pick.

## 1.2.1 (2026-11-30)

- Add several class videos at once (BJJ, Dance, Think): pick as many as you like and they are read one after another, each sent as its own note. Keep the app open until the last one finishes.

## 1.2.0 (2026-11-28)

- Add a class video: pick the breakdown video from the phone and its sound is sent like a voice note (about as long as the video, keep the app open). Filed with the tag breakdown.

## 1.1.0 (2026-11-22)

- Add a photo to a typed note (handouts, whiteboards) on BJJ, Dance and Think. The routine reads it when filing.

## 1.0.0 (2026-11-21)

- Six tabs: Today, BJJ, Run, Lift, Dance, Think. Today shows what is on from your week (tell the app your
  week once), each with one tap: Record opens a recording with the activity, style and hours filled in.
- Voice notes can't be lost any more: kept on the phone as you talk, sent while you talk, finished if the
  app was closed, and kept until they are transcribed. Play or save the audio any time.
- Everything you save waits safely on the phone until it is in the sheet; Undo after Remove, and a
  Removed items list in Settings.
- Lift: one tap per set (Log set), so several weights in one day just work; next weights from how it
  felt, a rest timer, personal bests, history, and a progress chart.
- Run: today's session on top, the report form only when needed, a calmer coach log (latest reply in
  full, the rest one line each), runs on any weekday (Wednesday), progress charts.
- Dance: talk through the class; moves build up by style with your cues, a level per move, the last
  class before the next, and Before the social in big text for a dark room.
- Think: concepts from the meetup in your words, researched by Claude with sources, this week's
  practice and a question to bring.
- BJJ on one tab: search, Before class with To try and a recall card, Ask, Stats.


## Sheet script v5 (2026-11-21)

- One paste for everything in the whole-week rework (it also covers the pending Lift and Dance paste).
- Notes and questions carry an activity (BJJ, dance, philosophy and more); a note with none is BJJ, as before.
- Lifting takes any exercise name and how a set felt; App · Marks (append-only) and App · Journal are new.
- Safer data: the routine can fill an empty field but never change his words once written, every change to a
  filled cell is copied to App · History first, and an item he removed can be restored.
- The script reports its version, so the app knows what is live.

## 0.12.0 (2026-11-21)

- New Dance screen, one tap from the Lift tab (Lift | Dance switch at the top): save cues per move, see moves with their cues in collapsible sections, and a "Remind me of a move" button for before class. Needs the updated Code.gs pasted (same paste as the Lift tab).

## 0.11.1 (2026-11-21)

- Lift tab: bench press added, and the exercise dropdown is now full width and taller so it is easier to tap. Bench press also needs the updated Code.gs pasted (same paste as the Lift tab).

## 0.11.0 (2026-11-20)

- New Lift tab (six tabs in the bottom bar): quick log for squat, deadlift, chin ups and pull ups, a next-session suggestion, and history grouped by day in collapsible sections. Needs the updated Code.gs pasted once to save lifts.

## 0.10.1 (2026-11-13)

- Home shows hours and sessions for this month and last month.

## 0.10.0 (2026-11-12)

- New "Before class" screen (button on Home): your last 3 sessions plus one older topic to review. The topic changes daily.

## 0.9.2 (2026-11-12)

- Usability pass, part 2: Search opens with the keyboard ready, and the Log screen remembers if you left "Type instead" open. One tap less each time.

## 0.9.1 (2026-11-11)

- Usability pass: Home is back in the bottom bar (one tap instead of two, it holds decisions and the run log). Stats opens from a button on Home. The More menu is gone.

## 0.9.0 (2026-11-10)

- Pull down from the top of any screen to sync. A small spinner shows next to the status line while it syncs.

## 0.8.0 (2026-11-10)

- Bottom bar tidied: Log, Run, Search, Ask and a More menu (Stats, Home).
- Run: the coach log sits in its own collapsible section, closed by default, open when there is a new reply.

## 0.7.4 (2026-11-09)

- Search: more spelling variants count as the same thing (body lock / bodylock, single leg / singleleg, shrimp / hip escape and more).

## 0.7.3 (2026-11-09)

- Record screen: a Test switch. A recording saved with it on is transcribed but never filed in the sheet.

## 0.7.2 (2026-11-09)

- Run tab: a "Your paces" card at the top (easy, long, tempo, fast km, race pace), each session in
  This week shows its paces in blue (both paces for mixed sessions, e.g. fast km and easy km), and
  the full plan lists every day with its pace.
- The app updates itself: when a new version is live it reloads once, and the offline cache checks
  with the server instead of reusing a 10-minute-old copy.

## 0.7.1 (2026-11-09)

- Run tab: every session in This week shows its pace and how it should feel, with "How to run
  these" underneath, and a "Run types and paces" section explains easy, long, tempo, fast km, race
  pace, strides and time trials.
- Speed sessions are in whole km (fast km alternating with easy km, tempo and race-pace blocks) so
  Strava's automatic km splits show every part; no more 800 m reps with timed jogs.

## 0.7.0 (2026-11-09)

- Run tab: a running coach for the half marathon. Add Strava screenshots after a run (shrunk on the
  phone to ~50-200 KB), tap how it felt and any pain, and send. Outside 09:00-18:00 that starts a
  run and the reply shows up in about 5 minutes; in quiet hours it waits for 18:05 (or Reply now).
- The tab shows the race countdown, this week's runs with what was logged, the long-run ladder and
  spare weeks, the coach's replies, the run log, the full plan, and a fuel/water/race-day guide.
- Ask the coach anything (a week without lifting, a missed week); the plan changes in the sheet.
- One-tap next-morning pain check on the latest run; "No pain" doesn't start a run.
- Routine: coach chore and weekly close (`COACH.md`), `tools/coach.mjs` for the arithmetic
  (10% long-run steps, the 30-day spike check, Daniels VDOT paces).
- Sheet script v4 (one redeploy): coach messages and screenshot slices from the phone, checked.

## 0.6.1 (2026-11-08)

- Topic index, part 2d: 4 more topics (35 in total).

## 0.6.0 (2026-11-08)

- Search: topic chips (most tips first) filter the tips by topic, with the topic summary on top.

## 0.5.1 (2026-11-07)

- Analysis: fun facts card (longest streak, busiest month, longest session, most drilled topic, totals).

## 0.5.0 (2026-11-06)

- Log screen rebuilt around recording: a big Record button, a timer, Pause/Continue, and Stop that
  saves and starts filing straight away (outside 09:00-18:00; then a File now button). Typing moved
  under "Type instead". Each training day is one card with its clips and the sheet row it landed in.
- Sheet script v3 (needs one redeploy): a save can no longer leave a junk row (it rolls back), a
  dropdown on Location no longer rejects a new gym, a day's clips go into that day's row (including
  a row he started himself), new dates go in date order, and old date-only rows can be pruned.
- Bottom bar fits five tabs.

## 0.4.5 (2026-11-06)

- Recording: Pause and Continue buttons (the timer skips paused time), the screen stays awake while recording, and Cancel recording needs a second tap so a slip does not lose a long recording.

## 0.4.4 (2026-11-05)

- Sheet script fix: adding a session to Sheet1 no longer stops half way when the new row has a dropdown rule. Needs the updated script pasted into Apps Script and redeployed.

## 0.4.3 (2026-11-05)

- Stop and save on the record screen no longer hangs when the phone already ended the recording. It saves what was captured, or says no audio was captured.

## 0.4.2 (2026-11-04)

- The date on the Log screen is always today unless a note is half written. It resets after sending.

## 0.4.1 (2026-11-03)

- Stats screen now lists topics (guards, positions, techniques) per gym instead of common words.

## 0.4.0 (2026-11-03)

- New Stats screen: hours, sessions and most common words per gym. Sessions since 1 October show as GB SG there.

## 0.3.1 (2026-11-02)

- Rows marked hidden (cleanup at his request) no longer show anywhere in the app.

## 0.3.0 (2026-11-02)

- Record button on Log: voice notes upload in slices and are transcribed with Whisper in the next run (free per use).
- Rate each filed note 1-5; Home compares typed and recorded accuracy.
- Run now button on Home (Apps Script calls the routine's API trigger, max once per 10 minutes, 8 a day).
- Decisions show as buttons on Home; the routine decides small things itself.

## 0.2.4 (2026-11-02)

- Topic index, part 2c: 5 more topics (31 in total).

## 0.2.3 (2026-11-02)

- Topic index, part 2b: 5 more topics (26 in total).

## 0.2.2 (2026-11-01)

- Topic index, part 2a: 6 more topics with summaries (21 in total), shown first in Search.

## 0.2.1 (2026-11-01)

- Topic index, part 1: 15 topics with summaries now live in the sheet, and Search shows the matching summary first.

## 0.2.0 (2026-10-31)

- Offline-safe saving: the app opens with no signal, and a note saved offline is queued on the phone and sent when it is back online (no duplicates).

## 0.1.0 (2026-10-31)

- First version: Log, Search, Ask and Home screens on GitHub Pages.
- Apps Script API on the sheet: Sheet1 append-only, separate phone and routine tokens.
- Twice-daily routine files dictated notes, answers questions and builds one backlog item.

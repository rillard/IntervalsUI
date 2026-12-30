# IntervalsUI training calendar

A small, dependency-free single page app for viewing planned Intervals.icu workouts in a month calendar.

## Run locally

From this folder, serve the files over localhost so browser requests to the Intervals.icu API have a normal web origin:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

The calendar starts with labeled sample workouts. Select **Connect Intervals.icu**, enter your personal API key from **Settings → Developer Settings**, and use athlete ID `0` for your own account. The app loads calendar events, activities, and daily wellness records for the visible weeks. Available sleep duration, HRV, and resting heart rate are shown on their calendar days. Those values must first be synced into Intervals.icu (for example, through its Garmin Connect integration). Your credentials are held in this browser tab's session storage and requests go directly from your browser to `https://intervals.icu/api/v1`.

This browser key flow is intended for a personal app. A public, multi-user version should use OAuth with a server-side authorization-code exchange so no OAuth client secret is shipped to the browser.

Detailed activity streams are cached in this browser's local storage for up to 24 hours (up to 8 activities) so reopening a session does not repeat the API request.

## Records and activity details

Select **★ Records** and choose **Last 90 days** or **This year** to see current best efforts for cycling, running or swimming. The rolling period includes today and the previous 89 local calendar days. The calendar year starts on January 1. Neither depends on configured seasons.

**History** shows when records were earned, by month. Calendar badges compare each effort with earlier results in its own 90-day window and calendar year. Cycling compares power over selected durations from 5 seconds to 60 minutes. Running and swimming compare times at standard distances, using the best effort of the day. First efforts establish a baseline and ties earn no new badge. A result that beats both benchmarks counts once. Open an activity to see the previous results and improvements.

Green marks a year best, blue a 90-day best and silver an Intervals.icu season best. Gold requires a native achievement verified against the earlier all-time curve. All comparisons depend on available Intervals.icu data.

Estimated FTP and threshold heart rate increases appear only in completed activity details and are excluded from record counts. When Intervals.icu supplies both watts and duration for the effort behind an estimated FTP increase, the app shows them together. It never uses effort power as your FTP.

Open a completed activity to compare it with its paired plan and inspect its intervals and zone times. Power, heart rate and pace zones are independent. Sweet spot overlaps other power zones and is excluded from the total used to calculate percentages. The interval table loads on demand.

## Weekly progress

**Done** includes all completed activities. **Left** counts unpaired workouts scheduled for today or later. **Plan** includes the original plans, even when their paired activities are displayed instead. Weekly compliance compares paired work against completed and missed plans using training load, or duration when load is unavailable. Ignored pairs are excluded. Activity cards use Intervals.icu compliance when available. Green indicates 80–120%, amber covers the rest of 50–150%, and red marks results outside that range.

Select **Weekly targets** in a connected calendar to set or edit one sport's goals for a Monday–Sunday week. Minutes, kilometres and TSS are saved as Intervals.icu target events. Progress bars show actual work only. Cycling totals include virtual rides.

Run the calculation tests with `node --test tests/*.test.mjs` using a recent Node.js version. The browser app requires no build step.

## Daily and weekly notes

When connected, choose **Add note** from a day's menu or **Add week note** from a week number. Enter a title, optional details and a color. Daily notes appear in the day cell. Weekly notes appear above the Monday–Sunday summary.

Select a note card to edit or delete it. Changes sync to Intervals.icu. Notes are excluded from training totals and from day and week workout actions, including bulk deletion.

## Copy a training week

Select a week number and choose **Copy week**. Select the destination week number and choose **Paste week**. You can change months and paste the same week more than once. If the destination already has plans, the calendar asks before adding more.

Each plan keeps its weekday and local start time. Synced plans are created in Intervals.icu and local plans stay in this browser. Paired workouts copy the original plan. Completed activities, wellness data and sample workouts are excluded.

## Delete a week's planned workouts

Select the week number and choose **Delete planned workouts**. Check the Monday–Sunday date range and workout count before confirming. This permanently deletes synced plans from Intervals.icu and local plans from this browser, including plans paired with completed activities. Completed activities and wellness data stay on the calendar.

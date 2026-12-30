# Plane workflow (portable)


Project-independent. To reuse it in another repo, copy this file and fill in the placeholders:
`<TEAM>` (Plane project identifier, e.g. LYR) and `<workspace>` (Plane workspace slug).
Project-specific values (CI jobs, timings, build flags, UI rules) belong in that repo's own docs.
Issues moved from Linear to Plane on 2026-12-20 (Linear's 250-issue limit); old issues stay in Linear (https://linear.app/dleanjeans/team/LYR/all). Several people may work on a project. Times in Plane comments are GMT+7.

## Issues
- Issues live in Plane project `<TEAM>` (https://app.plane.so/<workspace>/projects/), not in GitHub issues.
- Every working thread owns its Plane issue. At the start, search Plane (`mcp__Plane__workitem`, load the Plane tools with ToolSearch; search by keywords) for an existing `<TEAM>` issue for the request. If none exists, create one yourself, then set it In Progress. Skip this for questions (read the code first; file an issue only if a change is needed) and for ops work such as docs or project setup.
- A new issue gets: a label (Bug, Feature or Improvement), a project where one fits, links to related issues, and the requester's words as-is. Never write `#N` in descriptions (Plane and GitHub turn it into a wrong link).
- Once you have the issue number, rename your own thread to `<TEAM>-n: …` with `rename_thread` (if your tools lack it, tell the coordinator the number so it renames the thread). Use the key in every commit.
- Only touch your own issue. Other issues may only get a "related" link, never edits, comments or status changes. Exception: labels the requester asks for and AI reviews (see Status).
- Write issue keys as links: `[<TEAM>-n](https://app.plane.so/lyricsionary/projects/643f8fa7-2f49-47cc-a3f2-fe46bcd1d3b9/issues/<work item uuid>)`.
- The `<work item uuid>` is the `id` of the Plane work item (from `workitem retrieve_by_identifier`). Do not use `/browse/<TEAM>-n/` (invalid) or `?workItem=<TEAM>-n` (only opens the app on mobile). The project id in the path is, for LYR, `643f8fa7-2f49-47cc-a3f2-fe46bcd1d3b9`.
- Put screenshots and mockup images from the original prompt at the top of the issue description. For later prompts while the issue is In Review, post the requester's text (and images) as a comment. Post their words as-is (no explanation, no mention of what you did) in one comment, with their screenshots attached to it.
- Backlink the Claude thread on the issue, labeled with the requester's name (e.g. "<name>'s Claude thread"), so threads of different people can be told apart. Mention the requester as @name.
- Thread titles look like `<TEAM>-n: [description]` (e.g. "LYR-86: Even out translation highlight heights"). If one thread takes on several issues, write `<TEAM>-` once and join the numbers with a bullet: "<TEAM>-28•32: …".

## Screenshots and mockups
- The requester's screenshots arrive in `/mnt/project-files/uploads/hearth/`, named by id with no extension. Copy each to `/tmp` with the right extension (e.g. `.png`), host it on the `ticket-screenshots` branch (below) and embed it in the description or comment.
- Hosting: Plane only takes images from a public URL, and cloud sessions can't upload images to GitHub issues ([claude-code#101957](https://github.com/anthropics/claude-code/issues/101957)). Commit them to the shared `ticket-screenshots` branch of this repo, one folder per ticket (`<team>-n/name.png`, lowercase), and push. Only add to that branch: never delete or force-push it, since ticket links point at its commits. The repo is public, so every image is too; don't upload one that shows personal data.
- `git fetch origin ticket-screenshots && git worktree add /tmp/shots origin/ticket-screenshots`, add the files, commit, then `git push origin HEAD:ticket-screenshots` (if another thread pushed first, `git pull --rebase origin ticket-screenshots` and push again).
- Embed with `<img src="https://raw.githubusercontent.com/DleanJeans/lyricsionary/<commit sha>/<team>-n/name.png">`. When editing a description or comment, keep its existing text.
- Screenshots from the first prompt go at the top of the issue description. Screenshots from later prompts go in the comment that holds that prompt's text (see Issues).
- A mockup is a standalone HTML page, never only a PNG or a text description. Match the app's dark UI colours (`Colors` in src/constants/theme.ts; primary `#6C5CE7`, background `#0F0F1A`, surface `#1A1A2E`).
- **Feedback first:** publish the page as an artifact (private to the requester), reply with its link and put the link and a screenshot on the issue. Feedback means updating the same artifact. Do not upload to the mockups repo yet.
- **Ask with a card:** whenever a mockup is shown (and after each update to it), put a decision card in the thread with two options, **Build it** and **Feedback** (the requester then types the changes).
- **Upload only after the requester says "build it" or "go ahead":** save the approved page as `lyricsionary/<TEAM>-n/index.html` in the [mockups repo](https://github.com/DleanJeans/mockups) (add the repo to the session if it is missing), then commit and push straight to its `main`. Everything belonging to the ticket's mockup goes in that one folder (extra screens, variants, assets). The page is `https://dleanjeans.github.io/mockups/lyricsionary/<TEAM>-n/`, live within a few minutes. A change after that goes to the artifact first, and is pushed only after another go-ahead.
- The mockups repo and site are public: use made-up sample data only, never anyone's real name, email, tokens or library.
- After uploading, put the Pages link on the issue. Do not zip or upload the HTML file (older mockups stay on Plane as they are).
- Screenshots from your own testing go in a comment (see Push comment).

## Status
- In Progress when coding starts (the thread sets it). Keep it In Progress while the thread is working or has a push whose CI is not yet green. Set In Review only when the thread is finished and waiting on the requester (the thread sets it, together with the final push comment). Mark Done only when the requester resolves the thread; the coordinator sync does this for resolved threads.
- In Review means "fixed, ready for the requester to test". Threads and the sync must not fix, redo or reopen an In Review issue unless the requester comments otherwise; just verify if asked. Exception: an AI review that fails moves the issue to Todo (see below).
- In Review is the only review status. Two Plane labels say more about it, and an issue can carry both:
  - **Deep Review:** takes the requester more than 1-2 minutes to review. The requester says in the Claude app which issues get it, and Claude adds it in Plane.
  - **AI Reviewed:** Claude did a first review and it passed. The issue still waits on the requester's own review.
- AI review: only when the requester asks for one in the Claude app (when there is spare usage limit). Check the code, the tests and the web build.
  - Pass: add AI Reviewed, comment with what the requester should try on the phone, and leave the issue In Review.
  - Fail: move the issue to Todo, add the Not Fixed label and comment with what failed.
- Only the requester's own review leads to Done, never an AI review.

## Shipping
- New UI: show a mockup first (see Screenshots and mockups) and wait for the requester's approval before coding.
- Once a change is built and tested, push it without waiting for an OK. Only the mockup approval for new UI is a gate.
- Run `git pull --rebase` before pushing (threads push in parallel).
- Commit message: `<TEAM>-n: [screen or UI element] — [description]` (em dash, issue key first).
- Every fix or feature needs a test; run the test suite before pushing.
- Slow device tests (an emulator) never hold a push: push once the unit tests and the type check pass, then run them on what was pushed and fix forward. Say in the report that the run is still going, and come back only if it finds something.
- Threads never run `pnpm ota` or deploy the web themselves: a push to main triggers GitHub Actions, which publishes the OTA and the web deploy.
- After pushing, check CI until it finishes and fix failures until green. A run "cancelled" because a newer push superseded it is normal.

## Push comment
After each push, comment once on the Plane issue and edit that comment as runs finish. Use 12-hour time, no zone label, no issue title, and the commit message without the `<TEAM>-n: ` prefix, with the hash link after the message in parentheses:

```
message ([hash](commit url))
Pushed: 3:26 AM · [Claude thread](thread url)
- [Build name](run url) ⏳
```

- `thread url` is the link to the working Claude thread: `https://claude.ai/code/project/<project id>?thread=<thread id>` (the cmsg_… id of your own thread). Never link just the project, which does not open the thread. No separate session link: it opens the same thing as the thread link.
- Next to the thread link add `[Open in Claude Desktop](claude://claude.ai/code/project/<project id>?thread=<thread id>)`, i.e. the thread url with `https` replaced by `claude`, e.g. `Pushed: 3:26 AM · [Claude thread](thread url) · [Open in Claude Desktop](claude url)`.

- When a run ends, change its line to `- [Build name](run url) ✅ 3:29 AM`.
- Icons: ✅ passed, ❌ failed, ⏳ running, ⏭️ skipped. The icon is the only status; no separate "CI passed" comment.
- The run label is always a link (to the Workflows page if the run URL is unknown).
- No extra words or parentheses; only the lines above and the bullets above.
- When you report a result with screenshots from your own testing (e.g. Playwright shots of a web build), also post them as a comment on the issue. Host them the same way (see Screenshots and mockups).

## Coordinator sync
- Threads file and update their own issues (see above). The sync only keeps threads and issues in step; it never files issues.
- Whenever a new message from the requester arrives in the project and at least 5 minutes have passed since the last sync (not since their previous message), the coordinator first runs the Plane sync for project `<TEAM>` via the thread "Run Plane sync for <TEAM>".
- The sync thread only keeps issue states in step with threads; it does not start threads, log issues or resolve threads (it cannot touch other threads). It tells the coordinator, who starts a thread titled "<TEAM>-n: …" for each Todo issue that has none, reopens a resolved thread if its issue moved back to Todo, passes new comments not written by Claude on In Review issues, and the comment of a failed AI review, to the matching thread, and resolves open threads whose issue is Done or Cancelled.
- The coordinator also logs the requester's "log issue" requests (ideas go to Backlog, bugs and improvements to Todo); this is not a sync thread job. Fix threads still file their own issue.
- It never resolves a thread just because its work finished. Nothing runs while the requester is away.
- The sync also sets any In Review issue back to In Progress while its thread is still working (an AI review doesn't count as working).
- When the requester resolves a `<TEAM>-n` thread, the sync sets its Plane issue to Done. Check resolved `<TEAM>-n: …` threads whose issue is not Done, canceled or Backlog.
- The sync thread's thread list only shows the newest threads, so the coordinator's "Sync" ping must also list the threads the requester resolved since the last ping (title and thread id). The sync sets those issues Done and sends the coordinator a sectioned list (`**Set to Done (thread resolved)**`, one bullet per issue: `[<TEAM>-n](Plane URL) [short name](thread URL)`, two to four words) so the requester can see the sync works.
- Every time the sync sets an issue Done (thread resolved) or back to In Progress (thread active again), it sends the coordinator a notice in the report layout below, one line per issue, so the requester can see the sync works.
- If an issue is Done or Cancelled in Plane (set by the requester) but its thread is still open, the sync asks the coordinator to resolve that thread, since the sync thread cannot resolve other threads. If the requester writes in a resolved thread again, the sync moves the issue back to In Progress and tells the coordinator.
- Always write `<TEAM>-n` as a link to its Plane issue.
- Reports: concise, one bullet per issue, with this layout:
  - First line in bold: `**Plane sync, 16 Dec 12:06 PM**` (the requester's local time, 12-hour).
  - Then one bold line per group, in this order, skipping empty groups: `**Set to Done (thread resolved)**`, `**Thread resolved (issue Done or Cancelled)**` (or "asked coordinator to resolve" while it is still open), `**In Progress, thread working (correct)**`, `**In Review, thread finished (correct)**`, `**No thread**`, `**New**`.
  - Bullet: `- [<TEAM>-n](https://app.plane.so/lyricsionary/projects/643f8fa7-2f49-47cc-a3f2-fe46bcd1d3b9/issues/<work item uuid>): [Thread title without the "<TEAM>-n: " prefix](#cmsg_…) · [Open in Claude Desktop](claude://claude.ai/code/project/<project id>?thread=<cmsg id>)`.
  - The thread link text is the thread's name, never the word "thread", and it does not repeat the issue code (the issue key is already linked at the start of the bullet).
  - "No thread" bullets link only the issue: `- [<TEAM>-n](https://app.plane.so/lyricsionary/projects/643f8fa7-2f49-47cc-a3f2-fe46bcd1d3b9/issues/<work item uuid>): short issue title`.
  - Close with one plain line: what the coordinator must start, reopen or resolve (or that nothing is needed), "No Todo issues" when true, and any request from the requester that has no issue yet.

# Linear workflow (portable)

Project-independent. To reuse it in another repo, copy this file and fill in the placeholders:
`<TEAM>` (Linear team key, e.g. LYR) and `<workspace>` (Linear workspace slug).
Project-specific values (CI jobs, timings, build flags, UI rules) belong in that repo's own docs.
Several people may work on a project. Times in Linear comments are GMT+7.

## Issues
- Issues live in Linear team `<TEAM>` (https://linear.app/<workspace>/team/<TEAM>/all), not in GitHub issues.
- When someone reports an app bug or feature, file a `<TEAM>` issue first (unless a similar one exists), then work on it. Skip this for questions (read the code first; file an issue only if a change is needed) and for ops work such as docs or project setup.
- Write issue keys as links: `[<TEAM>-n](https://linear.app/<workspace>/issue/<TEAM>-n)`.
- Put screenshots and mockup images from the original prompt at the top of the issue description. For later prompts while the issue is In Review, post the requester's text (and images) as a comment. Post their words as-is (no explanation, no mention of what you did) in one comment, with their screenshots attached to it.
- Backlink the Claude thread on the issue, labeled with the requester's name (e.g. "<name>'s Claude thread"), so threads of different people can be told apart. Mention the requester as @name.
- Name threads `<TEAM>-n: [description]` (e.g. "LYR-86: Even out translation highlight heights"). If one thread takes on several issues, put every key in the title: "<TEAM>-28 <TEAM>-32: …".

## Status
- In Progress when coding starts, In Review after pushing. Never mark Done; the requester does.
- In Review means "fixed, ready for the requester to test". Threads and the sync must not fix, redo or reopen an In Review issue unless the requester comments otherwise; just verify if asked.

## Shipping
- New UI: show a mockup first (HTML artifact) and wait for the requester's approval before coding.
- Once a change is built and tested, push it without waiting for an OK. Only the mockup approval for new UI is a gate.
- Run `git pull --rebase` before pushing (threads push in parallel).
- Commit message: `<TEAM>-n: [screen or UI element] — [description]` (em dash, issue key first).
- Every fix or feature needs a test; run the test suite before pushing.
- After pushing, check CI until it finishes and fix failures until green. A run "cancelled" because a newer push superseded it is normal.

## Push comment
After each push, comment once on the Linear issue and edit that comment as runs finish. Use 12-hour time, no zone label, no issue title, and the commit message without the `<TEAM>-n: ` prefix, with the hash link after the message in parentheses:

```
message ([hash](commit url))
Pushed: 3:26 AM
- [Build name](run url) ⏳
```

- When a run ends, change its line to `- [Build name](run url) ✅ 3:29 AM`.
- Icons: ✅ passed, ❌ failed, ⏳ running, ⏭️ skipped. The icon is the only status; no separate "CI passed" comment.
- The run label is always a link (to the Workflows page if the run URL is unknown).
- No extra words or parentheses; only the lines above.
- When you report a result with screenshots from your own testing (e.g. Playwright shots of a web build), also post them as a comment on the issue. Upload with `prepare_file_upload`, copying the file off `/mnt/project-files` to `/tmp` first.

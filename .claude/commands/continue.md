---
description: Pick up the project where the last session stopped, using only the repository
argument-hint: "[optional: extra instruction]"
---

Resume work on this repository. Extra instruction from the owner, if any: $ARGUMENTS

Use only the repository. Do not rely on earlier conversations, account memory or files outside it.

## 1. Restore context (read only)

1. Read `CLAUDE.md`, `PROGRESS.md` and `TASK.md` completely.
2. Run `git branch --show-current`, `git status`, `git log --oneline -10`, and `git fetch` followed by `git status -sb`.
   - Not on `main`: stop and explain. Do not switch.
   - Behind or diverged from `origin/main`: stop and explain. Do not pull, reset or merge without approval.
   - Uncommitted changes: read the whole diff. It is unfinished work from an earlier session; never discard, stash or overwrite it.
3. Read `AUDIT_LOG.md`: the coverage table and the newest entries. Compare the commits and uncommitted changes since the newest audit with its areas, and note unresolved findings, unverified fixes and areas that need a new check. Do not start another full audit.
4. Read the documents linked from the current task, and find its code with `docs/PROJECT_MAP.md`.

## 2. Check what is really done

Do not trust the notes blindly. Compare the current task's acceptance criteria with the code and its tests, and run the relevant tests, unless `AUDIT_LOG.md` has a pass for exactly this source. If the notes, Git and the code disagree, the code wins: correct `PROGRESS.md` and `TASK.md`.

- Task finished but not recorded: verify it fully, then mark it DONE.
- No task IN_PROGRESS: take the next eligible task (rules in `TASK.md`).
- Nothing eligible: say what each BLOCKED task needs from the owner, and stop.

## 3. Report, then carry on

Give a short summary:

- Previous task and its status
- Already completed
- Remaining
- Findings still open, and areas to check again because they changed
- Next step

Then continue straight away, without asking the owner to repeat anything. Do not restart finished work, repeat existing code, widen the task, or reverse a recorded decision without a demonstrated reason.

Follow the work loop and the audit rules in `CLAUDE.md`; queue new problems without asking. Ask before any commit, push, deploy or change to a hosted service.

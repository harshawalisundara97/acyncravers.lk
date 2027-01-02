---
description: Add an idea to the task queue without implementing it
argument-hint: <the idea>
---

The owner submitted this idea:

<idea>
$ARGUMENTS
</idea>

Record it in `TASK.md`. **Do not implement it**, and do not touch the task that is IN_PROGRESS or any uncommitted work.

1. If the idea is empty, ask for it and stop.
2. Read `TASK.md` (rules, queue and backlog). Look at the code only as far as needed to understand what exists today; find it with `docs/PROJECT_MAP.md`.
3. Look for the same idea under any name: TASK.md, `AUDIT_LOG.md`, the "Was" IDs, `docs/MARKETPLACE_FEATURE_BACKLOG.md`, and finished work in `docs/IMPLEMENTATION_PLAN.md`.
   - Already built: say where, change nothing, stop.
   - Already queued: improve that task if the idea adds something. If it is in the backlog, tell the owner; asking for it here counts as approval, so move it to READY (or BLOCKED) as in step 5.
   - A necessary part of an existing task that is not DONE: add it to that task's description and acceptance criteria. If that task is IN_PROGRESS, add it but do not start on it now.
   - Independent: create a new task.
4. For a new task, take the highest `TASK-` number in `TASK.md` plus one. Never reuse a number. Fill in every field: title, description (including related improvements it needs), reason, acceptance criteria that can be tested, priority P0–P3, dependencies, status.
5. Status: READY if it can be built now; BLOCKED if it waits for an owner decision, account or outside answer (write which); BACKLOG only if the owner said "maybe later".
6. Place it in the queue by priority, after existing tasks of the same priority. Check that the ID is unique.
7. The repository is public: never write secrets, customer data, or how to exploit an open weakness. For a security weakness, write a neutral title and ask the owner where to keep the details.
8. Do not commit.

Then confirm, briefly:

- Task ID and title
- One-sentence description
- Priority and status
- Queue position (count READY and IN_PROGRESS tasks in order; for BLOCKED say what it waits for)
- New task, or merged into which task

If you were in the middle of another task, go back to it.

# Scripts

## Work Hord

add a script /scripts/work_hard.sh, similar to /scripts/simple_scenario.sh that simulates the following:

the scenrio runs for 60 seconds
there are 10 columns:
- backlog
- analysis
- analysis done
- development
- development done
- ops
- ops done
- qa
- done
- rejected

5 workers work on tasks in parallel
the workers are named: PO, Analyst, Developer, Ops and QA
the workers are organised like this
- the po:
  - outbox: backlog
- the analyst:
  - inbox: backlog, workspace: analysis, outbox: analysis done
- the developer
  - inbox: analysis done, workspace: development, outbox: developlent done
- the ops
  - inbox: development done, workspace: ops, outbox: ops done
- the qa
  - inbox: ops done, workspace: qa, outbox: done or rejected

Except for the PO, workers do nothing if there is nothing in their inbox or workspace.

The PO generates 1 task per second
The analyst takes one item at a time in their workspace, thinks for about 1.2 seconds, then moves the task to their outbox
The developer takes one item at a time in their workspace, thinks for about 2 seconds, then moves the task to their outbox
The ops takes one item at a time in their workspace, thinks for about 1.5 seconds, then moves the task to their outbox
The ops takes one item at a time in their workspace, thinks for about 0.9 seconds, then has a 9/10 probability to move the task to done, otherwise they reject the task

All 5 workers work in parallel for the duration of the simulation. Thinking time is random with an average given in the requirements above.
Make the length of the simulation an optional parameter TIME that defaults to 60
Parameters should be provided as `./scripts/work_hard.sh TIME=30`.

starting an iteration is done by calling `curl -X POST -d "duration=[duration in miliseconds]" http://localhost:3000/api/games/dummy/iterations`
creating an item and adding it to the backlog is done by calling `curl -X POST -d "taskId=[id]" http://localhost:3000/api/games/dummy/tasks`
moving an item to the next column is done by calling `curl -X POST http://localhost:3000/api/games/dummy/tasks/[id]/move`
rejecting a task is done by calling `curl -X POST http://localhost:3000/api/games/dummy/tasks/[id]/reject`

# Kanban

create a second script /scripts/local_wip.sh

this script has the same requirements as above. However, all workers limit their work in progress to 4:
- workers, including the PO, are not allowed to start a new task if their outbox contains 4 or more work items
- the QA worker's outbox is not constrained
- make parameters optional with the same defaults (WIP default 4, BASE_URL default localhost, TIME default 60) 

## Limit WIP

create a third script /scripts/global_wip.sh
this script has the same requirements as above, with an extra constraint:
- the total work in progress is the number of tasks that have been created and are not done or rejected
- the PO is not allowed to create a task if the total work in progress is 10 or more
- make this wip-limit an optional parameter WIP that defaults to 10

Make sure there is the least duplication between the scripts. Common functions can be moved to common script files.

Update readme.md accordingly

## Drum Buffer Rope

create a fourth script /scripts/drum_buffer_rope.sh
this script has the same requirements as /scripts/work_hard.sh, with an extra constraint:
- the developer is the bottleneck (the drum)
- the buffer is the number of tasks released but not yet past the drum: backlog, analysis, analysis done and development
- the PO is not allowed to create a task if the buffer contains 3 or more tasks (the rope)
- the other workers have no WIP limits
- make the buffer size an optional parameter BUFFER that defaults to 3

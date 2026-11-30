# Joining and reconnecting

How players join a game, what happens when their phone disconnects, and why that matters for a workshop.

## The workshop flow we want to support

1. Players scan the QR code on the invite page and are each assigned a column.
2. They play round 1.
3. Debrief and preparation of round 2. Phones are typically switched off, which **disconnects every player's socket**.
4. When round 2 starts, **every returning player must get back their previous column**.
5. Occasionally someone actually leaves. The facilitator shows the QR code again, and a newcomer takes over the empty column.

## Algorithm history

| Period | Commits | Behaviour |
|---|---|---|
| Apr 2022 – Mar 2026 | `69621eb`, `56d2c90` … `4a64562` | **Old.** `/join` picks the first free column and reserves it for 5s. The column page has no checks. The socket joins unconditionally. |
| Mar 2026 – now | `23b93aa`, `6b72271`, `e431de3`, `f71941a` | **Current.** `/join` redirects to Todo, and the column route cascades to the next open column. The socket only joins if the column is still reserved, otherwise it sends `ColumnTaken` and the client restarts at `/join`. |

The change fixed **two people ending up on the same column**, but **broke reconnecting**: a disconnect erases ownership, so a returning player is treated as a newcomer.

## Old algorithm: reconnecting works (by accident)

Relevant code at `4a64562`: `routes/game_web.js` (`/join` → `game.findFreeWork(5000)`), `socketapi.js` (unconditional `JoinGame` on connect, `LeaveGame` on disconnect).

The reconnecting page still knows its own column id (it's in the URL and in `data-work-column-id`), and the server accepts it without checking.

```mermaid
sequenceDiagram
    autonumber
    actor A as Phone A
    actor B as Phone B
    participant H as HTTP routes
    participant S as Socket server
    participant C as Column state

    rect rgb(230, 240, 255)
    Note over A,C: Round 1 - joining
    B->>H: GET /join
    H->>C: findFreeWork - Todo is open
    Note over C: Todo reserved 5s
    H-->>B: 302 /games/g/todo
    B->>S: connect workColumnId=todo
    S->>C: JoinGame - no checks
    Note over C: Todo count=1
    A->>H: GET /join
    H->>C: findFreeWork - Dev is open
    H-->>A: 302 /games/g/dev
    A->>S: connect workColumnId=dev
    S->>C: JoinGame
    Note over C: Dev count=1
    end

    rect rgb(255, 240, 230)
    Note over A,C: Debrief - phones off
    A--xS: disconnect
    S->>C: LeaveGame
    B--xS: disconnect
    S->>C: LeaveGame
    Note over C: Todo count=0, Dev count=0
    end

    rect rgb(230, 255, 235)
    Note over A,C: Round 2 prep - A wakes first
    A->>S: auto-reconnect workColumnId=dev
    S->>C: JoinGame - no checks
    Note over C: Dev count=1, A on Dev
    B->>S: auto-reconnect workColumnId=todo
    S->>C: JoinGame - no checks
    Note over C: Todo count=1, B on Todo
    end
```

**Weaknesses:**

- No protection. Anyone with a column URL could open that column, and two players could share one (count = 2).
- If someone scanned the QR code during the debrief, `findFreeWork` would hand them a column whose owner's phone was off.

## Current algorithm: players get shuffled

Relevant code: `routes/game_web.js` (`/join` → Todo, cascade via `game.nextPlayerColumn`, `/full`), `socketapi.js` (`isColumnReserved` check, `ColumnTaken`), `web/src/index.js` (redirect to `/join` on `ColumnTaken`).

```mermaid
sequenceDiagram
    autonumber
    actor A as Phone A
    actor B as Phone B
    participant H as HTTP routes
    participant S as Socket server
    participant C as Column state

    rect rgb(230, 240, 255)
    Note over A,C: Round 1 - B on Todo, A on Dev (via cascade + 5s reservation)
    Note over C: Todo count=1, Dev count=1
    end

    rect rgb(255, 240, 230)
    Note over A,C: Debrief - phones off
    A--xS: disconnect
    S->>C: LeaveGame - Dev freed
    B--xS: disconnect
    S->>C: LeaveGame - Todo freed
    Note over C: Todo open, Dev open, no memory of owners
    end

    rect rgb(255, 230, 230)
    Note over A,C: Round 2 prep - A wakes first
    A->>S: auto-reconnect workColumnId=dev
    S->>C: isColumnReserved(dev)?
    C-->>S: false - open, not reserved
    S-->>A: ColumnTaken
    A->>H: GET /join
    H-->>A: 302 /games/g/todo
    A->>H: GET /games/g/todo
    H->>C: Todo open - reserve 5s
    A->>S: connect workColumnId=todo
    S->>C: JoinGame
    Note over C: A is now on Todo

    B->>S: auto-reconnect workColumnId=todo
    S->>C: isColumnReserved(todo)?
    C-->>S: false - taken by A
    S-->>B: ColumnTaken
    B->>H: GET /join
    H-->>B: 302 /games/g/todo
    B->>H: GET /games/g/todo
    H-->>B: taken - 302 /games/g/dev
    B->>H: GET /games/g/dev
    H->>C: Dev open - reserve 5s
    B->>S: connect workColumnId=dev
    S->>C: JoinGame
    Note over C: B is now on Dev - columns swapped
    end
```

Whoever wakes up first takes the earliest free column.

**Other issues in the current code:**

- `Column.reserve()` starts a `setTimeout` that is never cancelled. A timer left over from an earlier reservation can clear a newer one, which bounces the player with `ColumnTaken`.
- If loading the page and connecting the socket takes longer than 5s, the reservation runs out and the player is bounced.

## Proposed design: session-based column ownership

**Status: proposal, not implemented.**

- **Identity:** use `express-session` (already set up in `app.js`). Claiming a column stores `seats[gameId] = columnId` in the session. The session is shared with socket.io via `io.engine.use(sessionMiddleware)`. Give the cookie a `maxAge` (e.g. 12h): a browser-session cookie can be thrown away when the phone kills the browser during the debrief.
- **Ownership:** each column holds `ownerId` and `connected`. A column is *open* only when it has no owner. A disconnect sets `connected = false` but **keeps the owner**.
- **Routes:** `/join` and `/:gameId/:columnId` check the session first. An owner goes straight to their column. Anyone else is cascaded past owned columns. A column is claimed as soon as the page is requested, which replaces the 5s reservation and its race conditions.
- **Socket:** a connection from the owner's session marks the column connected. Any other session gets `ColumnTaken`.
- **Facilitator:** the invite page shows each column as connected or disconnected, with a **"Free this column"** button. Freeing clears the owner and broadcasts an event.

```mermaid
sequenceDiagram
    autonumber
    actor A as Phone A
    actor B as Phone B
    actor N as Newcomer
    actor F as Facilitator
    participant H as HTTP routes
    participant S as Socket server
    participant C as Column state

    rect rgb(230, 240, 255)
    Note over A,C: Round 1 - joining claims ownership
    B->>H: GET /join (no seat in session)
    H->>C: first unowned column = Todo
    Note over C: Todo owner=B
    H-->>B: 302 /games/g/todo + session seat=todo
    B->>S: connect (session B)
    S->>C: owner matches - connected
    A->>H: GET /join (no seat in session)
    H->>C: first unowned column = Dev
    Note over C: Dev owner=A
    H-->>A: 302 /games/g/dev + session seat=dev
    A->>S: connect (session A)
    S->>C: owner matches - connected
    end

    rect rgb(255, 240, 230)
    Note over A,C: Debrief - phones off
    A--xS: disconnect
    S->>C: Dev connected=false, owner kept
    B--xS: disconnect
    S->>C: Todo connected=false, owner kept
    N->>H: GET /join (scans too early)
    H->>C: unowned columns?
    C-->>H: none
    H-->>N: 302 /games/g/full
    end

    rect rgb(230, 255, 235)
    Note over A,C: Round 2 prep - A returns, B has left
    A->>S: auto-reconnect (session A)
    S->>C: owner of Dev is A - connected
    Note over C: A back on Dev
    Note over F: Todo stays disconnected - B has left
    F->>H: Free Todo column
    H->>C: Todo owner=none
    S-->>F: ColumnFreed - invite page updates
    F->>F: show QR code again
    N->>H: GET /join (no seat in session)
    H->>C: first unowned column = Todo
    Note over C: Todo owner=N
    H-->>N: 302 /games/g/todo + session seat=todo
    N->>S: connect (session N)
    S->>C: owner matches - connected
    end

    rect rgb(245, 245, 245)
    Note over B,C: Later - B comes back
    B->>H: GET /join (session seat=todo)
    H->>C: owner of Todo is N, not B - seat is stale
    C-->>H: no unowned columns
    H-->>B: 302 /games/g/full
    end
```

**Limits:**

- *Disconnected* doesn't mean *gone*. During the debrief every column is disconnected, so freeing a column is a manual decision by the facilitator, not a timeout.
- Ownership belongs to one browser on one device. If a player switches phone or browser, uses a private tab or clears cookies, the facilitator frees their column and they rescan.
- Game state and sessions are in memory. A server restart, or the host putting the app to sleep, loses everything.

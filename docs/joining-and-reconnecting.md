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
| Mar 2026 – Nov 2026 | `23b93aa`, `6b72271`, `e431de3`, `f71941a` | **Reservation.** `/join` redirects to Todo, and the column route cascades to the next open column. The socket only joins if the column is still reserved, otherwise it sends `ColumnTaken` and the client restarts at `/join`. |
| Nov 2026 – now | `ae07805` | **Session ownership.** The session identifies the phone. A column belongs to the phone that claimed it until the facilitator frees it. Disconnecting keeps ownership. |

The reservation change fixed **two people ending up on the same column**, but **broke reconnecting**: a disconnect erases ownership, so a returning player is treated as a newcomer.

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

## Reservation algorithm (Mar – Nov 2026): players get shuffled

Relevant code at `8a5c8fc`: `routes/game_web.js` (`/join` → Todo, cascade via `game.nextPlayerColumn`, `/full`), `socketapi.js` (`isColumnReserved` check, `ColumnTaken`), `web/src/index.js` (redirect to `/join` on `ColumnTaken`).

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

**Other issues in that code:**

- `Column.reserve()` starts a `setTimeout` that is never cancelled. A timer left over from an earlier reservation can clear a newer one, which bounces the player with `ColumnTaken`.
- If loading the page and connecting the socket takes longer than 5s, the reservation runs out and the player is bounced.

## Current design: session-based column ownership

Specified by `spec/joining.spec.js` (the rules) and `spec/joining.e2e.spec.js` (HTTP, cookie and socket wiring).

- **Identity** (`app.js`, `routes/game_web.js`): the first visit to `/join` gives the phone a `playerId` in its `express-session`. The session cookie has a 12h `maxAge`, so it survives the phone killing the browser during the debrief. The session is shared with socket.io in `socketapi.js`.
- **Ownership** (`application/domain/Game.js`): each player column holds an `ownerId` and a number of open `connections`. A column is *open* only when it has no owner. Its status is `open`, `connected` or `disconnected`.
- **Commands** (`application/api/commands/player.js`):
  - `JoinGame({ gameId, playerId })`: returns the player's own column, or claims the first open one (todo first). Returns `undefined` when the game is full.
  - `ConnectPlayer({ gameId, playerId, columnId })`: returns `false` when the player doesn't own that column.
  - `DisconnectPlayer({ gameId, playerId, columnId })`: the player keeps the column. Connections are counted, so a phone that reconnects before the server notices its old socket is gone stays `connected`.
  - `FreeColumn({ gameId, columnId })`: the facilitator gives the column back to the pool.
- **Events**: `PlayerJoined` (column claimed), `PlayerConnected` (first connection), `PlayerDisconnected` (last connection closed), `ColumnFreed`.
- **Routes**: `/join` redirects to the player's column, or to `/full`. A player column page is only served to its owner; anyone else is redirected to `/join`. There is no reservation timeout any more. The column headers on the board open a column with `?watch`: the facilitator sees that player's screen (and can click around in it) without claiming the column. A watching page connects its socket without a column, so it never gets `ColumnTaken`.
- **Socket**: a connection from the owner's session marks the column connected. Any other session gets `ColumnTaken`, and the client restarts at `/join`.
- **Facilitator** (`web/views/games/invite.handlebars`, `web/src/Players.js`): the invite page and the board show each column's player as connected or faded (disconnected). The invite page has a **"Free this column"** button on held columns (`POST /api/games/:gameId/columns/:columnId/free`). A player whose column is freed while their page is open is sent back to `/join`.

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
    B->>H: GET /join (new session)
    H->>C: first unowned column = Todo
    Note over C: Todo owner=B
    H-->>B: 302 /games/g/todo
    B->>S: connect (session B)
    S->>C: owner matches - connected
    A->>H: GET /join (new session)
    H->>C: first unowned column = Dev
    Note over C: Dev owner=A
    H-->>A: 302 /games/g/dev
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
    N->>H: GET /join (new session)
    H->>C: first unowned column = Todo
    Note over C: Todo owner=N
    H-->>N: 302 /games/g/todo
    N->>S: connect (session N)
    S->>C: owner matches - connected
    end

    rect rgb(245, 245, 245)
    Note over B,C: Later - B comes back
    B->>H: GET /join (session B)
    H->>C: B owns no column
    C-->>H: no unowned columns
    H-->>B: 302 /games/g/full
    end
```

**Limits:**

- *Disconnected* doesn't mean *gone*. During the debrief every column is disconnected, so freeing a column is a manual decision by the facilitator, not a timeout.
- Ownership belongs to one browser on one device. If a player switches phone or browser, uses a private tab or clears cookies, the facilitator frees their column and they rescan.
- Game state and sessions are in memory. A server restart, or the host putting the app to sleep, loses everything.

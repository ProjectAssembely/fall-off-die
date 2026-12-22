# Fall off = die

A 3D block knockout game for 2 to 10 players. NPCs fill any spot without a real person.

Play it at https://projectassembely.github.io/fall-off-die/

- `data.js`: items, platforms and numbers. Start here to change the game.
- `game.js`: the game itself.
- `direct.js`: online play. Browsers connect straight to each other through [PeerJS](https://peerjs.com) and its free public matching server.

There is no build step. Serve the folder and open `index.html`.

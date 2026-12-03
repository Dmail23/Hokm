# Hokm Online

Play Hokm (the Persian trick-taking card game) online with friends. Four players, two teams, partners sit across from each other. Empty seats are filled by computer players.

## Rules in this version
- The Hakem (ruler) sees their first five cards and picks the trump suit.
- Follow the suit led if you can. Highest trump wins a trick, otherwise the highest card of the suit led.
- First team to 7 tricks wins the game, so you don't play all 13.
- Whoever wins the last trick becomes the next Hakem.

## Run it
You need [Node.js](https://nodejs.org) 18 or newer. There is nothing to install.

```
node server.js
```

Open http://localhost:3000. The terminal also prints a same-Wi-Fi address for friends on your network.

## Put it online
GitHub stores the code but can't run the server, so use a host that runs Node apps (Render, Railway, Fly.io and similar). Use `npm start` as the start command. The server reads the `PORT` environment variable.

To play from your own computer instead, run a tunnel such as `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000` and send friends the address it gives you.

## Notes
- Game state lives in memory, so restarting the server ends all games.
- Players are identified by a random ID stored in their browser. There are no accounts.

# Game server

What visitors of the game share: whispers, cookies, the altar and the leaderboard of the day.
The game works without it, these parts then show "offline".

The messages are those of [folio-2025](https://github.com/brunosimon/folio-2025), whose own server is not public.
This one is written from what the game sends and expects.

## Run

```
npm install
npm run dev     # for the game on localhost
npm test
```

## On the home server

It runs in one small container that only that machine can reach. Copy this folder there, then:

```
docker compose up -d --build
```

The Cloudflare tunnel sends `wss://drive.shivanshmishra.in/live` to it. In its `config.yml`, above the
entry of the game itself:

```yaml
  - hostname: drive.shivanshmishra.in
    path: ^/live$
    service: http://localhost:4030
```

## Take something away

```
docker exec drive-server node src/admin.js
docker exec drive-server node src/admin.js remove <whisper id>
docker exec drive-server node src/admin.js remove-scores <tag>
```

## Rules

- Whispers: 30 characters, one for each visitor, 30 in all. Links, phone numbers and slurs (English and Hindi) are
  refused. No filter catches everything, hence the commands above.
- Leaderboard: ten best laps, starts over at midnight UTC. A lap counts only when its checkpoint times agree.
  A visitor who writes their own client can still make one up.
- Altar: every 20 sacrifices start a cataclysm of five minutes.
- Only the game's own addresses may connect (`ORIGINS`), and each visitor can only send so much.
- Kept in one file: whispers with their flag and place, scores, counts, and the random number that the game gave
  each browser. No addresses.

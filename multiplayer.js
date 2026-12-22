const MP_URL = "https://sun-egg-blaster-multiplayer.sun0000000006660000.workers.dev";

const mp = {
  ws: null,
  room: "",
  player: 0,
  opponentScore: 0,
  lastScore: -1,
  finished: false,
  opponentFinished: false,
  started: false
};

const panel = document.createElement("div");
panel.id = "mp-panel";
panel.style.cssText = `
position:fixed;inset:0;z-index:99;background:#e6e1d3;
display:flex;align-items:center;justify-content:center;
padding:20px;font-family:Comic Sans MS,cursive;
`;
panel.innerHTML = `
<div style="background:#fff9e9;border:3px solid #222;border-radius:16px;
padding:22px;width:min(340px,100%);text-align:center;color:#222">
<h2>🥚 SUN EGG BLASTER</h2>
<h3>ONLINE 1 VS 1</h3>
<button id="mp-single">SINGLE PLAYER</button>
<hr>
<button id="mp-create">CREATE ROOM</button>
<p>OR JOIN A ROOM</p>
<input id="mp-code" maxlength="6" placeholder="ROOM CODE"
style="padding:12px;width:85%;text-align:center;font-size:20px">
<button id="mp-join">JOIN ROOM</button>
<p id="mp-status">Choose a game mode</p>
<p id="mp-room"></p>
<p id="mp-score"></p>
<button id="mp-back">BACK</button>
</div>`;

document.body.appendChild(panel);

panel.querySelectorAll("button").forEach(b => {
  b.style.cssText += `
  display:block;width:100%;padding:12px;margin:9px 0;
  border:2px solid #222;border-radius:9px;
  background:#ffcf33;font-weight:bold;font-size:16px`;
});

const status = panel.querySelector("#mp-status");
const roomText = panel.querySelector("#mp-room");
const scoreText = panel.querySelector("#mp-score");

function mpStatus(s) {
  status.textContent = s;
}

function mpSend(data) {
  if (mp.ws && mp.ws.readyState === WebSocket.OPEN) {
    mp.ws.send(JSON.stringify(data));
  }
}

function mpConnect(room) {
  mp.room = room;
  mp.finished = false;
  mp.opponentFinished = false;
  mp.opponentScore = 0;
  mp.lastScore = -1;
  mp.started = false;

  mpStatus("Connecting to room...");
  roomText.textContent = "ROOM: " + room;

  mp.ws = new WebSocket(MP_URL.replace(/^http/, "ws") + "/ws/" + room);

  mp.ws.onmessage = event => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }

    if (msg.type === "connected") {
      mp.player = msg.player;
      mpStatus("Connected as Player " + mp.player);
    }

    if (msg.type === "players") {
      if (msg.count === 2 && !mp.started) {
        mp.started = true;
        panel.style.display = "none";
        start();
      } else if (msg.count === 1) {
        mpStatus("Waiting for Player 2...");
      }
    }

    if (msg.type === "game" && msg.data) {
      if (msg.data.type === "score") {
        mp.opponentScore = Number(msg.data.score) || 0;
        mp.opponentFinished = !!msg.data.finished;
        scoreText.textContent =
          "Your score: " + score + " | Opponent: " + mp.opponentScore;

        if (mp.finished && mp.opponentFinished) mpResult();
      }
    }

    if (msg.type === "player_left") {
      mpStatus("Opponent disconnected");
    }
  };

  mp.ws.onclose = () => {
    if (mp.started && !mp.finished) {
      mpStatus("Connection lost");
    }
  };

  mp.ws.onerror = () => mpStatus("Connection error. Try again.");
}

async function mpCreate() {
  mpStatus("Creating room...");
  try {
    const r = await fetch(MP_URL + "/api/create", { method: "POST" });
    const data = await r.json();
    if (!data.success) throw Error("Room creation failed");
    mpConnect(data.room);
  } catch (e) {
    mpStatus("Could not create room. Check internet.");
  }
}

function mpJoin() {
  const code = panel.querySelector("#mp-code").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    mpStatus("Enter a valid 6-character code");
    return;
  }
  mpConnect(code);
}

function mpResult() {
  const result = score > mp.opponentScore ? "YOU WIN! 🏆" :
    score < mp.opponentScore ? "YOU LOSE!" : "DRAW!";
  mpStatus(result);
  roomText.textContent = "Final score: " + score +
    " - " + mp.opponentScore;
  panel.style.display = "flex";
}

panel.querySelector("#mp-single").onclick = () => {
  panel.style.display = "none";
  start();
};

panel.querySelector("#mp-create").onclick = mpCreate;
panel.querySelector("#mp-join").onclick = mpJoin;

panel.querySelector("#mp-back").onclick = () => {
  if (mp.ws) mp.ws.close();
  mp.started = false;
  panel.style.display = "flex";
  mpStatus("Choose a game mode");
  roomText.textContent = "";
};

setInterval(() => {
  if (!mp.started || !mp.ws ||
      mp.ws.readyState !== WebSocket.OPEN) return;

  if (score !== mp.lastScore || S === "over" && !mp.finished) {
    mp.lastScore = score;
    if (S === "over") mp.finished = true;

    mpSend({
      type: "score",
      score: score,
      finished: mp.finished
    });

    scoreText.textContent =
      "Your score: " + score + " | Opponent: " + mp.opponentScore;
  }

  if (mp.finished && mp.opponentFinished) mpResult();
}, 250);

// Automatically join a room from the Telegram match link.
const autoRoom = new URLSearchParams(window.location.search).get("room");

if (autoRoom && /^[A-Z0-9]{6}$/i.test(autoRoom.trim())) {
  mpConnect(autoRoom.trim().toUpperCase());
}

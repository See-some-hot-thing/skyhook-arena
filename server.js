const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static("public"));

const rooms = new Map();
const TICK = 50;
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));

function roomFor(code) {
  if (!rooms.has(code)) rooms.set(code, { players: new Map(), shots: [] });
  return rooms.get(code);
}
function publicPlayers(room) {
  return [...room.players.values()].map(p => ({
    id:p.id, name:p.name, team:p.team, x:p.x, y:p.y, z:p.z,
    yaw:p.yaw, hp:p.hp, score:p.score, sliding:p.sliding
  }));
}
function leave(socket) {
  const code = socket.data.room;
  if (!code || !rooms.has(code)) return;
  const room = rooms.get(code);
  room.players.delete(socket.id);
  socket.leave(code);
  io.to(code).emit("state", {players:publicPlayers(room), shots:room.shots});
  if (!room.players.size) rooms.delete(code);
  socket.data.room = null;
}
io.on("connection", socket => {
  socket.on("join", ({room:rawRoom, name, team}, cb) => {
    leave(socket);
    const code = String(rawRoom || "lobby").trim().slice(0,24) || "lobby";
    const r = roomFor(code);
    if (r.players.size >= 3) return cb?.({ok:false, error:"Room is full (maximum 3 players)."});
    const chosen = team === "blue" ? "blue" : "red";
    const count = [...r.players.values()].filter(p=>p.team===chosen).length;
    if (count >= 2) return cb?.({ok:false, error:"That team is full. Choose the other team."});
    const p = {id:socket.id, name:String(name||"Player").slice(0,16), team:chosen,
      x:chosen==="red"?-4:4, y:1, z:0, yaw:chosen==="red"?Math.PI:0,
      hp:100, score:0, sliding:false, vx:0, vz:0, lastShot:0};
    r.players.set(socket.id,p); socket.data.room=code; socket.join(code);
    cb?.({ok:true, id:socket.id, room:code, team:chosen});
    io.to(code).emit("state", {players:publicPlayers(r), shots:r.shots});
  });
  socket.on("input", data => {
    const code=socket.data.room, r=rooms.get(code), p=r?.players.get(socket.id);
    if (!p || !data) return;
    p.x=clamp(Number(data.x)||0,-19,19); p.y=clamp(Number(data.y)||1,0.8,8);
    p.z=clamp(Number(data.z)||0,-19,19); p.yaw=Number(data.yaw)||0;
    p.sliding=!!data.sliding;
  });
  socket.on("shoot", data => {
    const code=socket.data.room, r=rooms.get(code), p=r?.players.get(socket.id);
    if (!p || Date.now()-p.lastShot<350) return;
    p.lastShot=Date.now();
    const yaw=Number(data?.yaw)||p.yaw;
    r.shots.push({id:Math.random().toString(36).slice(2), owner:p.id, team:p.team,
      x:p.x, y:p.y+0.25, z:p.z, dx:Math.sin(yaw), dz:Math.cos(yaw), born:Date.now()});
    io.to(code).emit("state", {players:publicPlayers(r), shots:r.shots});
  });
  socket.on("disconnect",()=>leave(socket));
});
setInterval(()=>{
  const now=Date.now();
  for (const [code,r] of rooms) {
    for (const s of r.shots) { s.x += s.dx*0.9; s.z += s.dz*0.9; }
    r.shots=r.shots.filter(s=>now-s.born<1600 && Math.abs(s.x)<22 && Math.abs(s.z)<22);
    for (const s of [...r.shots]) {
      for (const p of r.players.values()) {
        if (p.id===s.owner || p.team===s.team) continue;
        if (Math.hypot(p.x-s.x,p.z-s.z)<1.1 && Math.abs(p.y-s.y)<2) {
          p.hp-=25; r.shots=r.shots.filter(x=>x!==s);
          if (p.hp<=0) {
            const attacker=r.players.get(s.owner);
            if(attacker) attacker.score++;
            p.hp=100; p.x=p.team==="red"?-4:4; p.z=0; p.y=1;
          }
          break;
        }
      }
    }
    io.to(code).emit("state",{players:publicPlayers(r),shots:r.shots});
  }
},TICK);
const port=process.env.PORT||3000;
server.listen(port,()=>console.log(`Skyhook Arena running on http://localhost:${port}`));
import {Game} from "./game.js";
import {CONFIG,DEFAULT_BUTTONS} from "./config.js";
import {playSound} from "./sounds.js";
const $=id=>document.getElementById(id), socket=io();
let game, myId=null, joined=false, yawTouch=false, fireHeld=false;
const input={forward:0,back:0,left:0,right:0};let lastSend=0;
function savePositions(){const d={};for(const id of Object.keys(DEFAULT_BUTTONS)){const e=$(id);d[id]={left:e.style.left,right:e.style.right,bottom:e.style.bottom}}localStorage.setItem("skyhook-buttons",JSON.stringify(d))}
function loadPositions(){try{const d=JSON.parse(localStorage.getItem("skyhook-buttons")||"{}");for(const [id,v] of Object.entries(d)){const e=$(id);if(e){e.style.left=v.left;e.style.right=v.right;e.style.bottom=v.bottom}}}catch{}}
function makeDraggable(el){let start=null;el.addEventListener("pointerdown",e=>{if(e.target===el){start={x:e.clientX,y:e.clientY,left:el.offsetLeft,top:el.offsetTop};el.setPointerCapture(e.pointerId)}});el.addEventListener("pointermove",e=>{if(!start)return;el.style.left=Math.max(0,start.left+e.clientX-start.x)+"px";el.style.top=Math.max(0,start.top+e.clientY-start.y)+"px";el.style.right="auto";el.style.bottom="auto"});el.addEventListener("pointerup",()=>{start=null;savePositions()})}
function join(team){const room=$("roomCode").value.trim()||"arena-1";socket.emit("join",{room,name:$("playerName").value||"Player",team},res=>{if(!res?.ok){$("joinError").textContent=res?.error||"Could not join";return}myId=res.id;joined=true;$("joinPanel").classList.add("hidden");$("hud").classList.remove("hidden");$("status").textContent=`Room ${res.room} · ${res.team} team`;game=new Game(null,sendLocal);loadPositions();["stick","jumpBtn","slideBtn","hookBtn","fireLeft","fireRight"].forEach(id=>makeDraggable($(id)));setupControls()})}
$("redTeam").onclick=()=>join("red");$("blueTeam").onclick=()=>join("blue");
function sendLocal(p){const now=Date.now();if(now-lastSend>45){socket.emit("input",{x:p.x,y:p.y,z:p.z,yaw:p.yaw,sliding:p.sliding});lastSend=now}if(p.sliding&&Date.now()>p.slideUntil)p.sliding=false;$("health").textContent=`HP ${Math.round(p.hp??100)}`}
socket.on("state",s=>{if(!game)return;game.updatePlayers(s.players,myId);game.updateShots(s.shots);$("scoreboard").innerHTML=s.players.map(p=>`<div style="color:${p.team==="red"?"#ff7784":"#79b8ff"}">${p.name} · ${p.team.toUpperCase()} · ${p.score} pts · ${p.hp} HP</div>`).join("")});
function shoot(){if(!game)return;socket.emit("shoot",{yaw:game.local.yaw});playSound("shot")}
function bindHold(id,fn){const el=$(id);el.addEventListener("pointerdown",e=>{e.preventDefault();fn(true)});["pointerup","pointercancel","pointerleave"].forEach(ev=>el.addEventListener(ev,e=>fn(false)))}
function setupControls(){
 $("jumpBtn").onclick=()=>{game.jump();playSound("jump")};
 $("slideBtn").onclick=()=>game.slide();
 $("hookBtn").onclick=()=>{game.hook();playSound("hook")};
 bindHold("fireLeft",v=>{if(v)shoot()});bindHold("fireRight",v=>{if(v)shoot()});
 const stick=$("stick"),knob=$("knob");let active=false,cx=0,cy=0;
 stick.onpointerdown=e=>{active=true;stick.setPointerCapture(e.pointerId);const r=stick.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;moveStick(e)};
 stick.onpointermove=e=>{if(active)moveStick(e)};stick.onpointerup=stick.onpointercancel=()=>{active=false;knob.style.transform="";input.forward=input.back=input.left=input.right=0};
 function moveStick(e){const dx=e.clientX-cx,dy=e.clientY-cy,lim=42,len=Math.hypot(dx,dy)||1,x=dx/len*Math.min(lim,len),y=dy/len*Math.min(lim,len);knob.style.transform=`translate(${x}px,${y}px)`;input.left=x< -10;input.right=x>10;input.forward=y< -10;input.back=y>10}
 let lastX=0,lastY=0,look=false;
 game.renderer.domElement.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&e.button===0){look=true;lastX=e.clientX;lastY=e.clientY}});
 addEventListener("pointerup",()=>look=false);
 addEventListener("pointermove",e=>{if(look&&game){game.local.yaw-=(e.clientX-lastX)*.004*Number($("sensitivity").value);game.local.pitch-=(e.clientY-lastY)*.003*Number($("sensitivity").value);game.local.pitch=Math.max(-1.1,Math.min(1.1,game.local.pitch));lastX=e.clientX;lastY=e.clientY}});
 addEventListener("keydown",e=>{if(e.repeat)return;if(e.code==="KeyW")input.forward=1;if(e.code==="KeyS")input.back=1;if(e.code==="KeyA")input.left=1;if(e.code==="KeyD")input.right=1;if(e.code==="Space")game.jump();if(e.code==="ShiftLeft")game.slide();if(e.code==="KeyE")game.hook();if(e.code==="Enter")shoot()});
 addEventListener("keyup",e=>{if(e.code==="KeyW")input.forward=0;if(e.code==="KeyS")input.back=0;if(e.code==="KeyA")input.left=0;if(e.code==="KeyD")input.right=0});
}
$("settingsBtn").onclick=()=>$("settings").classList.remove("hidden");$("closeSettings").onclick=()=>$("settings").classList.add("hidden");
$("rightFireToggle").onchange=e=>$("fireRight").classList.toggle("hidden",!e.target.checked);
$("resetControls").onclick=()=>{localStorage.removeItem("skyhook-buttons");location.reload()};
$("sensitivity").value=localStorage.getItem("skyhook-sensitivity")||"1";$("sensitivity").oninput=e=>localStorage.setItem("skyhook-sensitivity",e.target.value);
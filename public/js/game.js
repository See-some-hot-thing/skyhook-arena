import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import {CONFIG} from "./config.js";
export class Game {
 constructor(canvas,onLocal){
  this.onLocal=onLocal;this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x91b5d8);
  this.scene.fog=new THREE.Fog(0x91b5d8,28,65);
  this.camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,100);
  this.renderer=new THREE.WebGLRenderer({antialias:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.setSize(innerWidth,innerHeight);document.body.prepend(this.renderer.domElement);
  this.clock=new THREE.Clock();this.players=new Map();this.shots=new Map();
  this.local={x:0,y:1,z:0,yaw:0,pitch:0,vy:0,sliding:false,slideUntil:0,grounded:true};
  this.buildMap();this.camera.position.set(0,2,5);this.animate();
  addEventListener("resize",()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight)});
 }
 buildMap(){
  this.scene.add(new THREE.HemisphereLight(0xffffff,0x34445c,2));
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(8,18,10);this.scene.add(sun);
  const floor=new THREE.Mesh(new THREE.BoxGeometry(40,.5,40),new THREE.MeshStandardMaterial({color:CONFIG.colors.floor}));floor.position.y=-.3;this.scene.add(floor);
  const grid=new THREE.GridHelper(40,40,0x526783,0x2a3b55);grid.position.y=-.03;this.scene.add(grid);
  const mat=new THREE.MeshStandardMaterial({color:0x344e70});
  for(let i=-16;i<=16;i+=8){for(let j=-16;j<=16;j+=8){if(Math.abs(i)+Math.abs(j)<12)continue;const h=1.5+(Math.abs(i*j)%3);const b=new THREE.Mesh(new THREE.BoxGeometry(2.6,h,2.6),mat);b.position.set(i,h/2,j);this.scene.add(b)}}
  const platformMat=new THREE.MeshStandardMaterial({color:0x526d91});
  for(const [x,z] of [[-8,-7],[8,7],[-8,8],[8,-8]]){const p=new THREE.Mesh(new THREE.BoxGeometry(5,.7,5),platformMat);p.position.set(x,2,z);this.scene.add(p)}
 }
 makePlayer(p){
  const group=new THREE.Group();const color=CONFIG.colors[p.team]||0xffffff;
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.7,4,8),new THREE.MeshStandardMaterial({color}));body.position.y=.85;group.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.28,12,10),new THREE.MeshStandardMaterial({color:0xf2c7a5}));head.position.y=1.55;group.add(head);
  const visor=new THREE.Mesh(new THREE.BoxGeometry(.38,.12,.12),new THREE.MeshStandardMaterial({color:0x111827}));visor.position.set(0,1.58,.24);group.add(visor);
  this.scene.add(group);return group;
 }
 updatePlayers(list,myId){
  const alive=new Set();
  for(const p of list){alive.add(p.id);let obj=this.players.get(p.id);if(!obj){obj=this.makePlayer(p);this.players.set(p.id,obj)}
   obj.position.set(p.x,p.y-1,p.z);obj.rotation.y=p.yaw;
   if(p.id===myId)this.local.hp=p.hp;
  }
  for(const [id,obj] of this.players)if(!alive.has(id)){this.scene.remove(obj);this.players.delete(id)}
 }
 updateShots(list){
  const alive=new Set();
  for(const s of list){alive.add(s.id);let m=this.shots.get(s.id);if(!m){m=new THREE.Mesh(new THREE.SphereGeometry(.13,8,8),new THREE.MeshBasicMaterial({color:s.team==="red"?0xff6b76:0x6bb5ff}));this.scene.add(m);this.shots.set(s.id,m)}m.position.set(s.x,s.y,s.z)}
  for(const [id,m] of this.shots)if(!alive.has(id)){this.scene.remove(m);this.shots.delete(id)}
 }
 move(input,dt){
  const p=this.local;const speed=p.sliding?CONFIG.slideSpeed:CONFIG.playerSpeed;
  const forward=(input.forward?1:0)-(input.back?1:0), side=(input.right?1:0)-(input.left?1:0);
  p.x+=(-Math.sin(p.yaw)*forward+Math.cos(p.yaw)*side)*speed*dt*60;
  p.z+=(-Math.cos(p.yaw)*forward-Math.sin(p.yaw)*side)*speed*dt*60;
  p.x=THREE.MathUtils.clamp(p.x,-19,19);p.z=THREE.MathUtils.clamp(p.z,-19,19);
  p.vy-=CONFIG.gravity*dt*60;p.y+=p.vy*dt*60;
  if(p.y<=1){p.y=1;p.vy=0;p.grounded=true}
  this.camera.position.set(p.x,p.y+CONFIG.cameraHeight-1,p.z);
  this.camera.rotation.order="YXZ";this.camera.rotation.y=p.yaw;this.camera.rotation.x=p.pitch;
  this.onLocal?.({...p});
 }
 animate=()=>{requestAnimationFrame(this.animate);this.renderer.render(this.scene,this.camera)};
 jump(){if(this.local.grounded){this.local.vy=CONFIG.jumpVelocity;this.local.grounded=false}}
 slide(){this.local.sliding=true;this.local.slideUntil=Date.now()+CONFIG.slideDuration}
 hook(){const p=this.local;const dir=new THREE.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw));p.x+=dir.x*CONFIG.hookRange*.65;p.z+=dir.z*CONFIG.hookRange*.65;p.x=THREE.MathUtils.clamp(p.x,-19,19);p.z=THREE.MathUtils.clamp(p.z,-19,19)}
}
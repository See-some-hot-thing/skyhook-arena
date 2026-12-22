import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { CONFIG } from "./config.js";

export class Game {
  constructor(input, onLocal) {
    this.input = input;
    this.onLocal = onLocal;
    this.myId = null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CONFIG.colors.sky);
    this.scene.fog = new THREE.Fog(CONFIG.colors.sky, 26, 65);

    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 120);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    document.body.prepend(this.renderer.domElement);

    this.clock = new THREE.Clock();
    this.players = new Map();
    this.shots = new Map();

    this.local = {
      x: 0, y: 1, z: 0, yaw: 0, pitch: 0,
      vy: 0, hp: 100, sliding: false, slideUntil: 0,
      grounded: true, lastHook: 0
    };

    this.buildMap();
    addEventListener("resize", this.onResize);
    this.rafId = requestAnimationFrame(this.animate);
  }

  onResize = () => {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  };

  buildMap() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x34445c, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(10, 20, 12);
    this.scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(CONFIG.arenaSize, 0.5, CONFIG.arenaSize),
      new THREE.MeshStandardMaterial({ color: CONFIG.colors.floor })
    );
    floor.position.y = -0.25;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(CONFIG.arenaSize, CONFIG.arenaSize, 0x526783, 0x2a3b55);
    grid.position.y = 0.01;
    this.scene.add(grid);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x344e70 });
    for (let i = -16; i <= 16; i += 8) {
      for (let j = -16; j <= 16; j += 8) {
        if (Math.abs(i) + Math.abs(j) < 12) continue;
        const h = 1.6 + (Math.abs(i * j) % 3);
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.6), wallMat);
        box.position.set(i, h / 2, j);
        this.scene.add(box);
      }
    }

    const platMat = new THREE.MeshStandardMaterial({ color: 0x526d91 });
    for (const [x, z] of [[-8, -7], [8, 7], [-8, 8], [8, -8]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(5, 0.7, 5), platMat);
      p.position.set(x, 2, z);
      this.scene.add(p);
    }
  }

  makePlayer(p) {
    const group = new THREE.Group();
    const color = CONFIG.colors[p.team] || 0xffffff;
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.42, 0.7, 4, 8),
      new THREE.MeshStandardMaterial({ color })
    );
    body.position.y = 0.85;
    group.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf2c7a5 })
    );
    head.position.y = 1.55;
    group.add(head);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.12, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x111827 })
    );
    visor.position.set(0, 1.58, -0.24);
    group.add(visor);

    this.scene.add(group);
    return group;
  }

  setSpawn(spawn) {
    if (!spawn) return;
    this.local.x = spawn.x;
    this.local.y = spawn.y;
    this.local.z = spawn.z;
    if (typeof spawn.yaw === "number") this.local.yaw = spawn.yaw;
    this.local.vy = 0;
  }

  updatePlayers(list, myId) {
    this.myId = myId;
    const alive = new Set();
    for (const p of list) {
      alive.add(p.id);
      let obj = this.players.get(p.id);
      if (!obj) {
        obj = this.makePlayer(p);
        this.players.set(p.id, obj);
      }
      obj.visible = p.id !== myId; // Hide own body so camera isn't blocked
      obj.position.set(p.x, p.y - 1, p.z);
      obj.rotation.y = p.yaw;
      if (p.id === myId) this.local.hp = p.hp;
    }
    for (const [id, obj] of this.players) {
      if (!alive.has(id)) {
        this.scene.remove(obj);
        this.players.delete(id);
      }
    }
  }

  updateShots(list) {
    const alive = new Set();
    for (const s of list) {
      alive.add(s.id);
      let m = this.shots.get(s.id);
      if (!m) {
        m = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          new THREE.MeshBasicMaterial({ color: s.team === "red" ? 0xff6b76 : 0x6bb5ff })
        );
        this.scene.add(m);
        this.shots.set(s.id, m);
      }
      m.position.set(s.x, s.y, s.z);
    }
    for (const [id, m] of this.shots) {
      if (!alive.has(id)) {
        this.scene.remove(m);
        this.shots.delete(id);
      }
    }
  }

  move(input, dt) {
    const p = this.local;
    const scale = dt * 60;

    if (p.sliding && Date.now() > p.slideUntil) p.sliding = false;

    const speed = p.sliding ? CONFIG.slideSpeed : CONFIG.playerSpeed;
    const forward = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const side = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    const len = Math.hypot(forward, side) || 1;
    const f = forward / len;
    const s = side / len;

    p.x += (-Math.sin(p.yaw) * f + Math.cos(p.yaw) * s) * speed * scale;
    p.z += (-Math.cos(p.yaw) * f - Math.sin(p.yaw) * s) * speed * scale;
    p.x = THREE.MathUtils.clamp(p.x, -19, 19);
    p.z = THREE.MathUtils.clamp(p.z, -19, 19);

    p.vy -= CONFIG.gravity * scale;
    p.y += p.vy * scale;
    if (p.y <= 1) {
      p.y = 1;
      p.vy = 0;
      p.grounded = true;
    }

    const eyeH = p.sliding ? CONFIG.slideCameraHeight : CONFIG.cameraHeight;
    this.camera.position.set(p.x, p.y + eyeH - 1, p.z);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = p.yaw;
    this.camera.rotation.x = p.pitch;

    this.onLocal?.(p);
  }

  jump() {
    if (this.local.grounded) {
      this.local.vy = CONFIG.jumpVelocity;
      this.local.grounded = false;
      return true;
    }
    return false;
  }

  slide() {
    this.local.sliding = true;
    this.local.slideUntil = Date.now() + CONFIG.slideDuration;
  }

  hook() {
    const now = Date.now();
    if (now - this.local.lastHook < CONFIG.hookCooldown) return false;
    this.local.lastHook = now;
    const p = this.local;
    // Fixed forward grapple dash matching camera direction
    p.x += -Math.sin(p.yaw) * CONFIG.hookRange * 0.65;
    p.z += -Math.cos(p.yaw) * CONFIG.hookRange * 0.65;
    p.vy = Math.max(p.vy, 0.08);
    p.grounded = false;
    p.x = THREE.MathUtils.clamp(p.x, -19, 19);
    p.z = THREE.MathUtils.clamp(p.z, -19, 19);
    return true;
  }

  animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.move(this.input, dt);
    this.renderer.render(this.scene, this.camera);
  };
}

import * as THREE from 'three';

// The Watcher has no usable sight. It builds a rough position estimate from
// sounds, investigates that estimate, then searches nearby before giving up.
const SPEED = { patrol: 0.95, investigate: 1.9, search: 1.45, hunt: 4.0 };
const PATROL = [[0, -12], [0, 4], [0, 19], [-4.5, -2], [4.5, 12], [-12, 15], [12, 6], [0, -31], [-5, -25], [13, -20]];
const CATCH = 0.82;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class Watcher {
  constructor(game, nav) {
    this.game = game;
    this.nav = nav;
    this.mixer = null;
    this.animationActions = new Map();
    this.currentAction = null;
    this.currentAnimation = null;
    this.body = this.build();
    game.view.scene.add(this.body);
    const imported = this.game.assets.models?.watcher;
    if (imported?.animations?.length) {
      this.mixer = new THREE.AnimationMixer(this.body);
      for (const clip of imported.animations) {
        const action = this.mixer.clipAction(clip);
        if (clip.name === 'Attack') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.animationActions.set(clip.name, action);
      }
    }
    this.reset();
  }

  build() {
    const imported = this.game.assets.models?.watcher;
    if (imported?.scene && imported.animations?.length) {
      const model = imported.scene;
      model.name = 'Watcher_RiggedGLB';
      model.traverse((object) => {
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        object.frustumCulled = false;
        // Player interactions raycast only authored world interactables.
        object.raycast = () => {};
      });
      return model;
    }
    return this.buildProcedural();
  }

  buildProcedural() {
    const source = this.game.assets.materials.bark;
    const skinMap = source.map.clone();
    const skinNormal = source.normalMap.clone();
    const skinRoughness = source.roughnessMap.clone();
    for (const map of [skinMap, skinNormal, skinRoughness]) {
      map.repeat.set(1.25, 1.5);
      map.needsUpdate = true;
    }
    const skin = new THREE.MeshStandardMaterial({
      map: skinMap,
      normalMap: skinNormal,
      roughnessMap: skinRoughness,
      color: 0x77716a,
      roughness: 0.94,
      emissive: 0x080706,
    });
    skin.normalScale.set(0.62, 0.62);

    const shadow = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.98 });
    const inner = new THREE.MeshStandardMaterial({ color: 0x211a19, roughness: 0.82 });
    const tooth = new THREE.MeshStandardMaterial({ color: 0xaaa18c, roughness: 0.68 });
    const root = new THREE.Group();
    root.name = 'Watcher_Root';

    const mesh = (parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const object = new THREE.Mesh(geometry, material);
      object.position.set(x, y, z);
      object.scale.set(sx, sy, sz);
      object.castShadow = true;
      object.receiveShadow = true;
      // Interactions use the level's object raycast, not the enemy's tiny details.
      object.raycast = () => {};
      parent.add(object);
      return object;
    };
    const capsule = (radius, length, segments = 10) => new THREE.CapsuleGeometry(radius, length, 5, segments);

    // A narrow, forward-leaning rib cage keeps the silhouette readable at range.
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 1.22, 0.02);
    root.add(this.pelvis);
    mesh(this.pelvis, capsule(0.135, 0.43, 12), skin, 0, 0.05, 0.03, 0.9, 1.05, 0.82);
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.22, 0.045);
    this.pelvis.add(this.torso);
    const chest = mesh(this.torso, capsule(0.17, 0.57, 14), skin, 0, 0.2, 0.06, 1.0, 1.08, 0.88);
    chest.rotation.x = 0.42;
    mesh(this.torso, new THREE.SphereGeometry(0.19, 18, 14), skin, 0, 0.48, 0.12, 0.94, 0.78, 0.76);

    // Asymmetric ribs and vertebral ridges give the torso a less toy-like outline.
    this.ribs = [];
    for (let i = 0; i < 7; i++) {
      const rib = mesh(this.torso, new THREE.TorusGeometry(0.135 - i * 0.006, 0.014, 6, 18, Math.PI * 0.9), skin,
        0, 0.02 + i * 0.105, 0.1 + i * 0.025, 1.05, 0.83, 0.72);
      rib.rotation.x = Math.PI / 2 + 0.36;
      rib.rotation.z = i % 2 ? 0.05 : -0.04;
      this.ribs.push(rib);
    }
    this.spines = [];
    for (let i = 0; i < 7; i++) {
      const spine = mesh(this.torso, new THREE.ConeGeometry(0.036 + (i % 2) * 0.008, 0.23 + (i % 3) * 0.045, 6), shadow,
        (i % 2 ? 0.02 : -0.02), 0.01 + i * 0.105, -0.105 - i * 0.018);
      spine.rotation.x = -1.16;
      spine.rotation.z = (i % 2 ? 1 : -1) * 0.12;
      this.spines.push(spine);
    }

    // Neck vertebrae are independent overlapping forms, not a single smooth tube.
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.66, 0.19);
    this.torso.add(this.neck);
    for (let i = 0; i < 4; i++) {
      mesh(this.neck, new THREE.SphereGeometry(0.085 - i * 0.008, 12, 10), skin,
        0, i * 0.095, i * 0.035, 0.85, 1.1, 0.82);
    }

    // Articulated limbs use nested pivots so the gait can bend at the knee/elbow.
    const makeLimb = ({ x, y, z = 0, upper, lower, radius, foot = false, arm = false }) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      root.add(pivot);
      const upperMesh = mesh(pivot, capsule(radius, upper, 10), skin, 0, -upper / 2, 0, 1, 1, 0.92);
      if (arm) upperMesh.rotation.z = x > 0 ? -0.1 : 0.1;
      const joint = new THREE.Group();
      joint.position.y = -upper;
      pivot.add(joint);
      mesh(joint, new THREE.SphereGeometry(radius * 0.9, 10, 8), skin, 0, 0, 0);
      mesh(joint, capsule(radius * 0.72, lower, 9), skin, 0, -lower / 2, 0, 1, 1, 0.9);
      const end = new THREE.Group();
      end.position.y = -lower;
      joint.add(end);
      if (foot) {
        mesh(end, new THREE.SphereGeometry(0.105, 12, 9), skin, 0, -0.015, 0.09, 0.78, 0.5, 1.6);
        for (let i = -1; i <= 1; i++) {
          const claw = mesh(end, new THREE.ConeGeometry(0.018, 0.15, 5), shadow, i * 0.047, -0.015, 0.2);
          claw.rotation.x = -Math.PI / 2 + 0.18;
          claw.rotation.z = -i * 0.12;
        }
      } else {
        mesh(end, new THREE.SphereGeometry(0.075, 12, 9), skin, 0, -0.03, 0.02, 0.9, 0.8, 0.85);
        for (let i = -1; i <= 1; i++) {
          const finger = new THREE.Group();
          finger.position.set(i * 0.045, -0.035, 0.055);
          end.add(finger);
          mesh(finger, capsule(0.014, 0.13, 6), skin, 0, -0.065, 0.025);
          const claw = mesh(finger, new THREE.ConeGeometry(0.012, 0.11, 5), shadow, 0, -0.15, 0.07);
          claw.rotation.x = -Math.PI / 2 + 0.22;
        }
      }
      return { pivot, joint, end };
    };

    this.legs = [
      makeLimb({ x: -0.105, y: 1.2, upper: 0.62, lower: 0.57, radius: 0.075, foot: true }),
      makeLimb({ x: 0.105, y: 1.2, upper: 0.62, lower: 0.57, radius: 0.075, foot: true }),
    ];
    this.arms = [
      makeLimb({ x: -0.28, y: 1.83, z: 0.03, upper: 0.7, lower: 0.77, radius: 0.052, arm: true }),
      makeLimb({ x: 0.28, y: 1.83, z: 0.03, upper: 0.7, lower: 0.77, radius: 0.052, arm: true }),
    ];
    // Raised shoulder plates break the otherwise symmetrical human outline.
    for (const side of [-1, 1]) {
      const shoulder = mesh(this.torso, new THREE.SphereGeometry(0.12, 12, 10), skin, side * 0.2, 0.59, 0.04, 1.1, 0.8, 1.0);
      shoulder.rotation.z = side * 0.25;
      const tendon = mesh(this.torso, capsule(0.025, 0.38, 7), skin, side * 0.19, 0.35, -0.09, 1, 1, 0.8);
      tendon.rotation.z = side * 0.32;
    }

    // Head: sealed eye sockets, broad listening structures and a hinged jaw.
    this.head = new THREE.Group();
    this.head.position.set(0, 2.02, 0.43);
    root.add(this.head);
    const skull = mesh(this.head, new THREE.SphereGeometry(0.18, 22, 18), skin, 0, 0.02, 0.015, 0.92, 1.22, 1.18);
    skull.rotation.x = -0.1;
    for (const side of [-1, 1]) {
      const socket = mesh(this.head, new THREE.SphereGeometry(0.052, 12, 10), shadow, side * 0.071, 0.035, 0.15, 1.05, 0.9, 0.48);
      socket.rotation.z = side * -0.12;
      const ridge = mesh(this.head, new THREE.CapsuleGeometry(0.022, 0.12, 4, 8), skin, side * 0.073, 0.105, 0.125);
      ridge.rotation.z = side * 0.7;
      const ear = mesh(this.head, new THREE.ConeGeometry(0.095, 0.36, 10), skin, side * 0.21, 0.09, -0.015, 0.72, 1, 0.38);
      ear.rotation.z = -side * 1.05;
      const earCavity = mesh(this.head, new THREE.SphereGeometry(0.038, 10, 8), inner, side * 0.2, 0.08, 0.035, 0.72, 1.2, 0.3);
      earCavity.rotation.z = -side * 0.35;
    }
    mesh(this.head, new THREE.SphereGeometry(0.064, 12, 10), shadow, 0, -0.09, 0.158, 0.7, 1.42, 0.46);
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.11, 0.13);
    this.head.add(this.jaw);
    mesh(this.jaw, new THREE.SphereGeometry(0.095, 14, 10), skin, 0, -0.065, 0.015, 0.82, 0.48, 0.8);
    for (let i = -1; i <= 1; i++) {
      const toothTip = mesh(this.jaw, new THREE.ConeGeometry(0.012, 0.045, 5), tooth, i * 0.035, -0.01, 0.085);
      toothTip.rotation.x = Math.PI;
    }

    // Thin forearm wraps and uneven dorsal growths add texture at medium distance.
    this.wraps = [];
    for (const arm of this.arms) {
      const wrap = mesh(arm.joint, new THREE.TorusGeometry(0.052, 0.009, 5, 12), inner, 0, -0.12, 0);
      wrap.rotation.x = Math.PI / 2;
      this.wraps.push(wrap);
    }

    root.traverse((object) => {
      if (object.isMesh) {
        object.frustumCulled = true;
        object.userData.watcherPart = true;
      }
    });
    return root;
  }

  reset() {
    this.active = false;
    this.body.visible = false;
    this.state = 'patrol';
    this.path = [];
    this.goal = null;
    this.lastHeard = null;
    this.lastSeen = null;
    this.sight = 0;
    this.visionRepath = 0;
    this.searchCenter = null;
    this.searchCount = 0;
    this.huntTimer = 0;
    this.threat = 0;
    this.stride = 0;
    this.alert = 0;
    this.pound = 0;
    this.listen = 0;
    this.repath = 0;
    this.voice = 2;
    this.beat = 0;
    this.door = null;
    this.grace = 0;
    this.attacking = false;
    this.attackTimer = 0;
    this.attackCooldown = 0;
    this.hideInspect = 0;
    this.body.position.set(0, 0, 0);
    if (this.mixer) {
      for (const action of this.animationActions.values()) action.stop();
      this.currentAction = null;
      this.currentAnimation = null;
      this.playAnimation('Idle', true);
    }
  }

  playAnimation(name, immediate = false) {
    if (!this.mixer) return;
    const next = this.animationActions.get(name) ?? this.animationActions.get('Idle');
    if (!next || next === this.currentAction) return;
    const previous = this.currentAction;
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (previous && !immediate) next.crossFadeFrom(previous, 0.22, true);
    else if (previous) previous.stop();
    this.currentAction = next;
    this.currentAnimation = name;
  }

  /** Appear at the patrol point farthest from the player, deaf for `grace` seconds. */
  wake(grace = 0) {
    const { player } = this.game;
    const candidates = this.patrolPoints();
    const [x, z] = [...candidates].sort(
      (a, b) => Math.hypot(b[0] - player.x, b[1] - player.z) - Math.hypot(a[0] - player.x, a[1] - player.z),
    )[0];
    this.reset();
    Object.assign(this, { x, z, grace, active: true });
    this.body.position.set(x, 0, z);
    this.body.visible = true;
  }

  /** Only places on this side of the gate, unless it stands open. */
  patrolPoints() {
    return PATROL.filter(([, z]) => this.game.level.gateOpen || z > -18);
  }

  hear(x, z, radius, event = { kind: 'world', confidence: 0.55 }) {
    if (!this.active || this.grace > 0) return;
    const d = Math.hypot(x - this.x, z - this.z);
    const transmission = this.nav.soundTransmission({ x: this.x, z: this.z }, { x, z });
    const effectiveRadius = radius * transmission;
    if (d > effectiveRadius) return;

    const strength = clamp(1 - d / Math.max(0.01, effectiveRadius), 0, 1);
    const repeated = this.lastHeard && this.game.elapsed - this.lastHeard.at < 7
      && Math.hypot(x - this.lastHeard.x, z - this.lastHeard.z) < 8;
    const confidence = clamp(strength * 0.58 + transmission * 0.18 + (event.confidence ?? 0.55) * 0.24 + (repeated ? 0.12 : 0), 0, 1);
    const decoy = event.kind === 'decoy';
    const loud = !decoy && radius >= 18 && transmission > 0.55 && strength > 0.18;

    this.alert = clamp(this.alert + (loud ? 0.65 : 0.16 + strength * 0.36) + (repeated ? 0.16 : 0), 0, 1.5);
    this.lastHeard = { x, z, at: this.game.elapsed, confidence, kind: event.kind ?? 'world' };
    this.searchCenter = { x, z };
    this.searchCount = 0;

    if (!decoy && (loud || this.alert >= 1.05 || (this.state === 'hunt' && this.huntTimer > 0))) {
      if (this.state !== 'hunt') this.roar();
      this.state = 'hunt';
      this.huntTimer = Math.max(this.huntTimer, loud ? 7 : 4.5);
    } else {
      this.state = 'investigate';
      this.huntTimer = 0;
    }

    // The estimate is noisy. The Watcher does not receive the player's live position.
    const blur = (1 - confidence) * 3.2 + (1 - transmission) * 1.8;
    this.goal = {
      x: x + (Math.random() - 0.5) * blur,
      z: z + (Math.random() - 0.5) * blur,
    };
    this.path = [];
    this.listen = 0;
    this.repath = 0;
  }

  /** Field-of-view, obstruction and flashlight exposure checks. The player is only
   * revealed after a short awareness build-up; lost sight leaves a finite last-known position.
   */
  updateVision(dt) {
    const { player, flashlight, view } = this.game;
    this.visionRepath = Math.max(0, this.visionRepath - dt);
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const distance = Math.hypot(dx, dz);
    const hidden = player.hiding;
    const flashlightOn = Boolean(flashlight?.on);
    let beamExposure = false;

    if (!hidden && flashlightOn && distance < 30 && distance > 0.001) {
      const beam = view.camera.getWorldDirection(new THREE.Vector3());
      const toWatcher = new THREE.Vector3(-dx, 0, -dz).normalize();
      beamExposure = beam.x * toWatcher.x + beam.z * toWatcher.z > 0.91
        && this.nav.clearLine({ x: this.x, z: this.z }, { x: player.x, z: player.z });
    }

    const range = player.crouched ? 12 : 18;
    const inRange = distance <= (beamExposure ? 30 : range);
    const facing = this.body.rotation.y;
    const forwardX = Math.sin(facing);
    const forwardZ = Math.cos(facing);
    const facingDot = distance > 0.001 ? (forwardX * dx + forwardZ * dz) / distance : 1;
    const inFov = facingDot > (beamExposure ? -0.05 : 0.34);
    const clear = inRange && this.nav.clearLine({ x: this.x, z: this.z }, { x: player.x, z: player.z });
    const visible = !hidden && clear && (inFov || beamExposure);

    if (visible && this.grace <= 0) {
      const visibilityRate = beamExposure ? 2.25 : player.crouched ? 0.72 : 1.15;
      this.sight = Math.min(1, this.sight + dt * visibilityRate);
      if (this.sight >= 0.48) {
        const firstSight = this.state !== 'hunt' || !this.lastSeen;
        this.lastSeen = { x: player.x, z: player.z, at: this.game.elapsed };
        this.searchCenter = { x: player.x, z: player.z };
        this.searchCount = 0;
        this.alert = 1.5;
        this.state = 'hunt';
        this.huntTimer = Math.max(this.huntTimer, 8);
        if (firstSight) this.roar();
        if (this.visionRepath <= 0) {
          this.setGoal(player.x, player.z);
          this.path = [];
          this.visionRepath = 0.42;
        }
        return true;
      }
    } else {
      this.sight = Math.max(0, this.sight - dt * 0.62);
    }

    // The Watcher pursues the last confirmed position, never the live player through cover.
    if (this.lastSeen && this.game.elapsed - this.lastSeen.at <= 8 && this.state === 'hunt') {
      this.huntTimer = Math.max(this.huntTimer, 0.2);
      if (this.visionRepath <= 0 && !visible) {
        this.setGoal(this.lastSeen.x, this.lastSeen.z);
        this.path = [];
        this.visionRepath = 0.65;
      }
    } else if (this.lastSeen && this.game.elapsed - this.lastSeen.at > 8) {
      this.lastSeen = null;
    }
    return false;
  }

  /** Distance, approximate obstruction loss and stereo position of creature sounds. */
  heard(range) {
    const { player } = this.game;
    const dx = this.x - player.x;
    const dz = this.z - player.z;
    const d = Math.hypot(dx, dz) || 1;
    const pan = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d;
    const transmission = this.nav.soundTransmission({ x: this.x, z: this.z }, { x: player.x, z: player.z });
    return [Math.max(0, 1 - d / range) ** 2 * transmission, pan * 0.85];
  }

  roar() {
    const [level, pan] = this.heard(45);
    this.game.audio.growl(Math.max(level, 0.12), pan);
  }

  setGoal(x, z) {
    this.goal = { x, z };
  }

  chooseSearchPoint() {
    if (!this.searchCenter || this.searchCount >= 3) return false;
    const base = this.searchCenter;
    const radius = 1.8 + this.searchCount * 1.55 + (1 - (this.lastHeard?.confidence ?? 0.5)) * 2.2;
    const candidates = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.35;
      const distance = radius * (0.72 + Math.random() * 0.38);
      candidates.push({ x: base.x + Math.cos(angle) * distance, z: base.z + Math.sin(angle) * distance });
    }
    candidates.sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z));
    for (const point of candidates) {
      const path = this.nav.path(this.x, this.z, point.x, point.z);
      if (path.length) {
        this.state = 'search';
        this.goal = point;
        this.searchCount++;
        this.path = [];
        this.repath = 0;
        return true;
      }
    }
    return false;
  }

  choosePatrolPoint() {
    const points = this.patrolPoints();
    const choices = points.filter(([x, z]) => Math.hypot(x - this.x, z - this.z) > 7);
    const [x, z] = (choices.length ? choices : points)[Math.floor(Math.random() * (choices.length || points.length))];
    this.setGoal(x, z);
  }

  afterListening() {
    if (this.state === 'hunt' || this.state === 'investigate') {
      this.state = 'search';
      this.searchCount = 0;
      if (!this.chooseSearchPoint()) this.beginPatrol();
      return;
    }
    if (this.state === 'search') {
      if (!this.chooseSearchPoint()) this.beginPatrol();
      return;
    }
    this.choosePatrolPoint();
  }

  beginPatrol() {
    this.state = 'patrol';
    this.alert = Math.min(this.alert, 0.25);
    this.huntTimer = 0;
    this.searchCenter = null;
    this.searchCount = 0;
    this.listen = 0;
    this.choosePatrolPoint();
  }

  update(dt) {
    if (!this.active) return;
    this.grace = Math.max(0, this.grace - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attacking) {
      const distance = Math.hypot(this.game.player.x - this.x, this.game.player.z - this.z);
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      if (distance > 1.8) {
        this.attacking = false;
        this.attackTimer = 0;
        this.attackCooldown = 0.85;
      } else if (this.attackTimer === 0) {
        this.attacking = false;
        this.attackCooldown = 2.0;
        if (distance < CATCH) {
          this.game.die();
          return;
        }
      }
      if (this.attacking) {
        this.animate(dt, false);
        this.sounds(dt);
        const proximity = clamp(1 - (distance - 1.8) / 10, 0, 1);
        this.threat = proximity;
        return;
      }
    }
    this.alert = Math.max(0, this.alert - dt * 0.09);
    this.repath -= dt;
    if (this.state === 'hunt') {
      this.huntTimer = Math.max(0, this.huntTimer - dt);
      if (this.huntTimer === 0) this.state = 'search';
    }

    if (this.goal && this.repath <= 0) {
      this.path = this.nav.path(this.x, this.z, this.goal.x, this.goal.z);
      this.goal = null;
      this.repath = 0.35;
      if (!this.path.length) this.listen = Math.max(this.listen, 1.25);
    }

    let moving = false;
    if (this.pound > 0) {
      this.breakDoor(dt);
    } else if (this.listen > 0) {
      this.listen = Math.max(0, this.listen - dt);
      if (this.listen === 0) this.afterListening();
    } else if (this.path.length) {
      moving = this.walk(dt);
    } else {
      // Reaching a remembered sound is not enough to reveal the player's new position.
      if (this.state === 'hunt' || this.state === 'investigate') this.listen = 1.5 + Math.random() * 0.8;
      else if (this.state === 'search') this.listen = 2.0 + Math.random() * 1.2;
      else this.choosePatrolPoint();
    }

    const { player } = this.game;
    const distance = Math.hypot(player.x - this.x, player.z - this.z);
    this.updateVision(dt);
    if (player.hiding && this.grace <= 0
      && ['investigate', 'search', 'hunt'].includes(this.state)
      && distance < 2.7) {
      this.hideInspect += dt;
      this.path = [];
      this.goal = null;
      this.listen = Math.max(this.listen, 0.15);
      if (this.hideInspect >= 2.6) {
        this.game.die();
        return;
      }
    } else {
      this.hideInspect = 0;
    }
    if (this.mixer && this.grace <= 0 && !player.hiding) {
      if (!this.attacking && this.attackCooldown <= 0 && distance < 1.5) {
        this.attacking = true;
        this.attackTimer = 0.82;
        this.path = [];
        this.goal = null;
        this.playAnimation('Attack');
        this.roar();
      }
    }
    this.animate(dt, moving);
    this.sounds(dt);

    const proximity = clamp(1 - (distance - 1.8) / 10, 0, 1);
    const stateWeight = this.state === 'hunt' ? 1 : this.state === 'investigate' ? 0.38 : this.state === 'search' ? 0.28 : 0.08;
    this.threat = Math.max(proximity * stateWeight, this.sight * 0.65);
    if (!player.hiding && !this.mixer && distance < CATCH && this.grace <= 0) this.game.die();
  }

  walk(dt) {
    const next = this.path[0];
    const dx = next.x - this.x;
    const dz = next.z - this.z;
    const distance = Math.hypot(dx, dz);
    const step = SPEED[this.state] * dt;

    const door = this.game.level.doors.find((candidate) => !candidate.open
      && candidate.blockedBy(this.x + (dx / (distance || 1)) * 0.3, this.z + (dz / (distance || 1)) * 0.3, 0.3));
    if (door) {
      this.door = door;
      this.pound = this.state === 'hunt' ? 2.4 : 4.2;
      this.knock = 0;
      return false;
    }

    if (distance <= step) {
      this.path.shift();
      this.x = next.x;
      this.z = next.z;
    } else if (distance > 0.0001) {
      this.x += (dx / distance) * step;
      this.z += (dz / distance) * step;
    }
    if (distance > 0.05) {
      const turn = Math.atan2(dx, dz) - this.body.rotation.y;
      this.body.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 5.5);
    }
    return true;
  }

  // A closed door delays the creature and reveals its location; it is not a permanent safe room.
  breakDoor(dt) {
    this.pound -= dt;
    this.knock -= dt;
    if (this.knock <= 0) {
      const [level, pan] = this.heard(30);
      this.game.audio.thud(level, pan);
      this.knock = 0.82;
    }
    if (this.pound <= 0 && this.door && !this.door.open) {
      this.door.set(true);
      this.door.speed = 5.4;
      const [level] = this.heard(30);
      this.game.audio.creak(level);
    }
  }

  animate(dt, moving) {
    const rate = this.state === 'hunt' ? 2.3 : this.state === 'investigate' ? 1.65 : 1.25;
    const previousStep = Math.floor(this.stride / Math.PI);
    if (moving) this.stride += SPEED[this.state] * dt * rate;
    if (Math.floor(this.stride / Math.PI) !== previousStep) {
      const [level, pan] = this.heard(22);
      this.game.audio.creatureStep(level, pan);
    }

    if (this.mixer) {
      const clip = this.attacking ? 'Attack' : this.state === 'hunt'
        ? (moving ? 'Sprint' : 'Listen')
        : this.state === 'search'
          ? (moving ? 'Stalk' : 'Search')
          : this.state === 'investigate'
            ? (moving ? 'Stalk' : 'Listen')
            : (moving ? 'Stalk' : 'Idle');
      this.playAnimation(clip);
      this.mixer.timeScale = this.state === 'hunt' ? 1.16 : this.state === 'investigate' ? 1.05 : 1;
      this.mixer.update(dt);
      this.body.position.set(this.x, 0, this.z);
      return;
    }

    const swing = moving ? Math.sin(this.stride) : 0;
    const reverse = moving ? Math.sin(this.stride + Math.PI) : 0;
    this.legs.forEach(({ pivot, joint }, index) => {
      const gait = index ? reverse : swing;
      pivot.rotation.x = gait * (this.state === 'hunt' ? 0.68 : 0.48);
      joint.rotation.x = Math.max(0, -gait) * 0.72;
    });
    this.arms.forEach(({ pivot, joint }, index) => {
      const gait = index ? reverse : swing;
      pivot.rotation.x = (this.state === 'hunt' ? -0.68 : -0.18) + gait * 0.38;
      pivot.rotation.z = (index ? 0.14 : -0.14) + gait * 0.08;
      joint.rotation.x = -0.28 + Math.max(0, gait) * 0.22;
    });

    const time = this.game.elapsed;
    const listening = this.listen > 0 || this.state === 'search';
    const breath = Math.sin(time * 2.1) * 0.018;
    this.pelvis.rotation.x = 0.03 + (moving ? -0.08 : breath);
    this.torso.rotation.x = 0.42 + (moving ? Math.abs(swing) * 0.06 : breath * 0.7);
    this.torso.rotation.z = Math.sin(time * 0.8) * 0.025 + (moving ? swing * 0.025 : 0);
    this.head.rotation.set(
      Math.sin(time * 1.7) * (listening ? 0.05 : 0.018),
      listening ? Math.sin(time * 2.4) * 0.58 : Math.sin(time * 0.65) * 0.2,
      listening ? Math.sin(time * 3.1) * 0.14 : Math.sin(time * 0.9) * 0.035,
    );
    this.jaw.rotation.x = 0.08 + Math.max(0, Math.sin(time * (this.state === 'hunt' ? 4.8 : 1.5))) * (this.state === 'hunt' ? 0.3 : 0.08);
    this.ribs.forEach((rib, i) => { rib.rotation.z = Math.sin(time * 1.8 + i * 0.4) * 0.018; });
    this.spines.forEach((spine, i) => { spine.rotation.z = (i % 2 ? 1 : -1) * (0.12 + Math.sin(time * 1.6 + i) * 0.025); });
    this.body.position.set(this.x, moving ? Math.abs(swing) * 0.045 : Math.abs(breath) * 0.35, this.z);
  }

  sounds(dt) {
    this.voice -= dt;
    if (this.voice <= 0) {
      const [level, pan] = this.heard(30);
      if (this.state === 'hunt') this.game.audio.growl(level, pan);
      else if (this.state === 'search' || this.state === 'investigate') this.game.audio.clicks(level * 0.72, pan);
      else this.game.audio.clicks(level * 0.38, pan);
      this.voice = this.state === 'hunt' ? 2.1 : this.state === 'search' ? 3.4 : 4.2 + Math.random() * 3.2;
    }
    this.beat -= dt;
    if (this.beat <= 0 && this.threat > 0.15) {
      this.game.audio.heartbeat(this.threat);
      this.beat = 1.35 - this.threat * 0.72;
    }
  }
}

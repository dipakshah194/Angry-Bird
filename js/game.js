// Main Game Controller for Feather Fury
// Coordinates slingshot aiming, bird abilities, impact damage, explosions,
// camera tracking, UI overlays, and localStorage progression.

(function (global) {
  'use strict';

  const GROUND_Y = global.GROUND_Y || 560;
  const SLING_X = 220;
  const SLING_Y = GROUND_Y - 96;
  const MAX_PULL = 118;
  const LAUNCH_POWER = 7.45; // pull_px * LAUNCH_POWER => max ~879 px/s

  const MATERIALS = {
    glass: {
      density: 0.72,
      restitution: 0.15,
      friction: 0.48,
      hp: 36,
      threshold: 28,
      score: 300,
      color: '#8ce9ff'
    },
    wood: {
      density: 1.0,
      restitution: 0.14,
      friction: 0.68,
      hp: 76,
      threshold: 42,
      score: 500,
      color: '#c88242'
    },
    stone: {
      density: 1.95,
      restitution: 0.12,
      friction: 0.78,
      hp: 165,
      threshold: 62,
      score: 800,
      color: '#8b949e'
    },
    tnt: {
      density: 1.0,
      restitution: 0.15,
      friction: 0.7,
      hp: 26,
      threshold: 30,
      score: 1000,
      color: '#e03131'
    },
    rubber: {
      density: 1.8,
      restitution: 0.96,
      friction: 0.25,
      hp: 99999,
      threshold: 99999,
      score: 0,
      color: '#be4bdb'
    },
    boulder: {
      density: 2.5,
      restitution: 0.14,
      friction: 0.32,
      hp: 320,
      threshold: 90,
      score: 1200,
      color: '#868e96'
    }
  };

  const BIRD_DEFS = {
    red: {
      name: 'Red',
      radius: 18,
      density: 1.6,
      hint: 'Tap mid-air: Battle Shockwave',
      color: '#e03131'
    },
    yellow: {
      name: 'Chuck',
      radius: 17,
      density: 1.45,
      hint: 'Tap mid-air: Turbo Dash',
      color: '#fcc419'
    },
    blue: {
      name: 'Blues',
      radius: 14,
      density: 1.3,
      hint: 'Tap mid-air: Triple Split',
      color: '#339af0'
    },
    black: {
      name: 'Bomb',
      radius: 21,
      density: 2.0,
      hint: 'Tap mid-air: Detonate Blast',
      color: '#2b2d42'
    },
    white: {
      name: 'Matilda',
      radius: 20,
      density: 1.55,
      hint: 'Tap mid-air: Drop Egg Bomb',
      color: '#fff9f0'
    }
  };

  const PIG_DEFS = {
    minion: { hp: 36, threshold: 24, score: 5000, density: 1.0 },
    helmet: { hp: 72, threshold: 34, score: 6500, density: 1.2 },
    king: { hp: 118, threshold: 38, score: 10000, density: 1.35 }
  };

  const BIRD_DAMAGE_MULT = {
    red: { wood: 1.25, glass: 1.2, stone: 1.0, tnt: 1.5, boulder: 0.9, pig: 1.4 },
    yellow: { wood: 2.4, glass: 1.2, stone: 0.9, tnt: 1.5, boulder: 0.85, pig: 1.3 },
    blue: { wood: 0.85, glass: 2.7, stone: 0.65, tnt: 1.5, boulder: 0.6, pig: 1.2 },
    black: { wood: 1.5, glass: 1.6, stone: 2.2, tnt: 2.0, boulder: 1.8, pig: 1.6 },
    white: { wood: 1.2, glass: 1.35, stone: 1.0, tnt: 1.5, boulder: 0.8, pig: 1.3 }
  };

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new global.Renderer(this.canvas);
      this.sfx = new global.SoundFX();

      // DOM elements
      this.hudEl = document.getElementById('hud');
      this.bottomBarEl = document.getElementById('bottom-bar');
      this.menuEl = document.getElementById('screen-menu');
      this.resultEl = document.getElementById('screen-result');
      this.levelGridEl = document.getElementById('level-grid');
      this.hudLevelNameEl = document.getElementById('hud-level-name');
      this.hudScoreEl = document.getElementById('hud-score');
      this.hudBestEl = document.getElementById('hud-best');
      this.abilityHintEl = document.getElementById('ability-hint');
      this.rosterEl = document.getElementById('bird-roster');
      this.totalStarsEl = document.getElementById('total-stars-label');

      // Progress storage
      this.progress = this.loadProgress();

      // Game State
      this.mode = 'menu'; // 'menu' | 'playing' | 'result'
      this.currentLevelIdx = 0;
      this.score = 0;
      this.world = null;
      this.sling = { x: SLING_X, y: SLING_Y };
      this.groundY = GROUND_Y;
      this.queue = [];
      this.usedBirds = [];
      this.activeBird = null;
      this.extraBirds = [];
      this.aiming = false;
      this.panning = false;
      this.panStart = { x: 0, camX: 0 };
      this.manualPanTimer = 0;
      this.peekFortress = false;
      this.launchVel = null;
      this.turnState = 'ready'; // 'ready' | 'aiming' | 'flying' | 'settling' | 'ended'
      this.turnTimer = 0;
      this.spawnGrace = 0;
      this.time = 0;
      this.shake = 0;
      this.threatNear = false;

      this.particles = [];
      this.shockwaves = [];
      this.floatingTexts = [];
      this.flightTrails = [];
      this.windZones = [];
      this._trailAccum = 0;

      this.camera = {
        x: 620,
        y: GROUND_Y - 190,
        targetX: 620,
        targetY: GROUND_Y - 190,
        zoom: 0.9,
        targetZoom: 0.9
      };

      this.bindUI();
      this.bindInput();
      this.syncMuteIcon();
      this.renderMenu();
      // Start an idle background scene behind menu
      this.setupLevel(0, true);

      this._lastFrame = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    loadProgress() {
      try {
        const raw = localStorage.getItem('featherFury_progress');
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            unlocked: Math.max(1, parsed.unlocked || 1),
            stars: parsed.stars || {},
            best: parsed.best || {}
          };
        }
      } catch (e) {}
      return { unlocked: 1, stars: {}, best: {} };
    }

    saveProgress() {
      try {
        localStorage.setItem('featherFury_progress', JSON.stringify(this.progress));
      } catch (e) {}
    }

    bindUI() {
      document.getElementById('btn-levels').addEventListener('click', () => this.showMenu());
      document.getElementById('btn-restart').addEventListener('click', () => this.startLevel(this.currentLevelIdx));
      document.getElementById('btn-peek').addEventListener('click', () => {
        this.peekFortress = !this.peekFortress;
        this.manualPanTimer = 0;
      });
      document.getElementById('btn-mute').addEventListener('click', () => {
        this.sfx.toggleMute();
        this.syncMuteIcon();
      });

      document.getElementById('btn-play-next').addEventListener('click', () => {
        const idx = Math.min(global.LEVELS.length - 1, this.progress.unlocked - 1);
        this.startLevel(idx);
      });

      document.getElementById('btn-result-menu').addEventListener('click', () => this.showMenu());
      document.getElementById('btn-result-retry').addEventListener('click', () => this.startLevel(this.currentLevelIdx));
      document.getElementById('btn-result-next').addEventListener('click', () => {
        const nextIdx = this.currentLevelIdx + 1;
        if (nextIdx < global.LEVELS.length) this.startLevel(nextIdx);
        else this.showMenu();
      });

      window.addEventListener('keydown', (e) => {
        if (this.mode !== 'playing') return;
        if (e.code === 'Space') {
          e.preventDefault();
          this.triggerActiveAbility();
        } else if (e.key === 'r' || e.key === 'R') {
          this.startLevel(this.currentLevelIdx);
        } else if (e.key === 'v' || e.key === 'V') {
          this.peekFortress = !this.peekFortress;
          this.manualPanTimer = 0;
        } else if (e.key === 'm' || e.key === 'M') {
          this.sfx.toggleMute();
          this.syncMuteIcon();
        } else if (e.key === 'Escape') {
          this.showMenu();
        }
      });
    }

    syncMuteIcon() {
      document.getElementById('icon-sound-on').classList.toggle('hidden', this.sfx.muted);
      document.getElementById('icon-sound-off').classList.toggle('hidden', !this.sfx.muted);
    }

    showMenu() {
      this.mode = 'menu';
      this.hudEl.classList.add('hidden');
      this.bottomBarEl.classList.add('hidden');
      this.resultEl.classList.add('hidden');
      this.menuEl.classList.remove('hidden');
      this.renderMenu();
    }

    renderMenu() {
      this.levelGridEl.innerHTML = '';
      let totalStars = 0;
      const maxStars = global.LEVELS.length * 3;

      global.LEVELS.forEach((lvl, idx) => {
        const levelNum = idx + 1;
        const locked = levelNum > this.progress.unlocked;
        const stars = this.progress.stars[lvl.id] || 0;
        const best = this.progress.best[lvl.id] || 0;
        totalStars += stars;

        const card = document.createElement('button');
        card.className = 'level-card' + (locked ? ' locked' : '');
        card.disabled = locked;

        let starsHtml = '';
        for (let s = 1; s <= 3; s++) {
          starsHtml += `<span class="${s <= stars ? 'lit' : ''}">★</span>`;
        }

        card.innerHTML = `
          <div class="level-num">${locked ? '🔒' : levelNum}</div>
          <div class="level-name">${lvl.name}</div>
          <div class="level-stars">${starsHtml}</div>
          <div class="level-best">${best > 0 ? 'Best: ' + best.toLocaleString() : locked ? 'Locked' : 'Ready'}</div>
        `;
        if (!locked) {
          card.addEventListener('click', () => this.startLevel(idx));
        }
        this.levelGridEl.appendChild(card);
      });

      this.totalStarsEl.textContent = `★ ${totalStars} / ${maxStars}`;
    }

    startLevel(idx) {
      this.currentLevelIdx = idx;
      this.mode = 'playing';
      this.menuEl.classList.add('hidden');
      this.resultEl.classList.add('hidden');
      this.hudEl.classList.remove('hidden');
      this.bottomBarEl.classList.remove('hidden');
      this.setupLevel(idx, false);
    }

    setupLevel(idx, previewOnly) {
      const lvl = global.LEVELS[idx];
      this.score = 0;
      this.particles = [];
      this.shockwaves = [];
      this.floatingTexts = [];
      this.flightTrails = [];
      this.windZones = lvl.windZones ? lvl.windZones.map((w) => ({ ...w })) : [];
      this.extraBirds = [];
      this.aiming = false;
      this.panning = false;
      this.peekFortress = false;
      this.manualPanTimer = previewOnly ? 0 : 1.4; // Brief peek on level start
      this.launchVel = null;
      this.turnState = 'ready';
      this.turnTimer = 0;
      this.spawnGrace = 0.45;
      this.shake = 0;

      // Setup physics world
      this.world = new global.PhysicsWorld({
        gravity: 520,
        onImpact: (a, b, impulse, cx, cy) => this.handleImpact(a, b, impulse, cx, cy)
      });

      // Ground static body
      this.world.addBody({
        shape: 'box',
        x: 700,
        y: GROUND_Y + 120,
        width: 4400,
        height: 240,
        isStatic: true,
        restitution: 0.15,
        friction: 0.85,
        kind: 'ground'
      });

      // Build level blocks, boulders, golden eggs & pigs
      const items = lvl.build();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind === 'block') {
          const mat = MATERIALS[it.material];
          this.world.addBody({
            shape: it.shape || 'box',
            x: it.x,
            y: it.y,
            width: it.width,
            height: it.height,
            radius: it.radius,
            angle: it.angle || 0,
            isStatic: Boolean(it.isStatic),
            density: mat.density,
            restitution: mat.restitution,
            friction: mat.friction,
            kind: 'block',
            userData: {
              material: it.material,
              hp: mat.hp,
              maxHp: mat.hp,
              threshold: mat.threshold,
              score: mat.score
            }
          });
        } else if (it.kind === 'goldenEgg') {
          this.world.addBody({
            shape: 'circle',
            x: it.x,
            y: it.y,
            radius: it.radius || 16,
            density: 0.9,
            restitution: 0.35,
            friction: 0.5,
            kind: 'goldenEgg',
            userData: { score: it.score || 3000 }
          });
        } else if (it.kind === 'pig') {
          const def = PIG_DEFS[it.variant];
          this.world.addBody({
            shape: 'circle',
            x: it.x,
            y: it.y,
            radius: it.radius,
            density: def.density,
            restitution: 0.2,
            friction: 0.6,
            kind: 'pig',
            userData: {
              variant: it.variant,
              hp: def.hp,
              maxHp: def.hp,
              threshold: def.threshold,
              score: def.score
            }
          });
        }
      }

      // Setup bird queue
      this.queue = lvl.birds.map((type) => ({
        type,
        radius: BIRD_DEFS[type].radius
      }));
      this.usedBirds = [];
      this.loadNextBird();

      // HUD updates
      this.hudLevelNameEl.textContent = `Level ${lvl.id}: ${lvl.name}`;
      this.updateScoreHUD();
      this.renderRoster();
      this.updateAbilityHint();

      // Camera initial position (look at fortress briefly if playing)
      if (previewOnly) {
        this.camera.x = 680;
        this.camera.targetX = 680;
      } else {
        this.camera.x = 960;
        this.camera.targetX = 960;
      }
      this.camera.y = GROUND_Y - 175;
      this.camera.targetY = GROUND_Y - 175;
    }

    loadNextBird() {
      if (this.queue.length === 0) {
        this.activeBird = null;
        return false;
      }
      const next = this.queue.shift();
      this.activeBird = {
        type: next.type,
        radius: next.radius,
        x: SLING_X,
        y: SLING_Y,
        launched: false,
        abilityUsed: false,
        body: null
      };
      this.turnState = 'ready';
      this.turnTimer = 0;
      this.renderRoster();
      this.updateAbilityHint();
      return true;
    }

    renderRoster() {
      this.rosterEl.innerHTML = '';
      const total = [];
      this.usedBirds.forEach((t) => total.push({ type: t, used: true }));
      if (this.activeBird && !this.activeBird.launched) {
        total.push({ type: this.activeBird.type, used: false });
      }
      this.queue.forEach((q) => total.push({ type: q.type, used: false }));

      total.forEach((item) => {
        const pip = document.createElement('div');
        pip.className = `roster-pip ${item.type}${item.used ? ' used' : ''}`;
        pip.title = BIRD_DEFS[item.type].name;
        this.rosterEl.appendChild(pip);
      });
    }

    updateScoreHUD() {
      const lvl = global.LEVELS[this.currentLevelIdx];
      const best = Math.max(this.score, this.progress.best[lvl.id] || 0);
      this.hudScoreEl.textContent = this.score.toLocaleString();
      this.hudBestEl.textContent = best.toLocaleString();
    }

    updateAbilityHint() {
      if (
        this.mode === 'playing' &&
        this.activeBird &&
        this.activeBird.launched &&
        !this.activeBird.abilityUsed
      ) {
        this.abilityHintEl.textContent = BIRD_DEFS[this.activeBird.type].hint;
        this.abilityHintEl.classList.remove('hidden');
      } else {
        this.abilityHintEl.classList.add('hidden');
      }
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const wx = (sx - rect.width * 0.5) / this.camera.zoom + this.camera.x;
      const wy = (sy - rect.height * 0.5) / this.camera.zoom + this.camera.y;
      return { x: wx, y: wy };
    }

    bindInput() {
      const getPt = (e) => {
        if (e.touches && e.touches.length > 0) {
          return { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
        return { x: e.clientX, y: e.clientY };
      };

      const onDown = (e) => {
        if (this.mode !== 'playing') return;
        this.sfx.ensureContext();
        const pt = getPt(e);
        const worldPt = this.screenToWorld(pt.x, pt.y);

        // Mid-air ability activation!
        if (this.turnState === 'flying' && this.activeBird && !this.activeBird.abilityUsed) {
          this.triggerActiveAbility();
          return;
        }

        // Grab bird in slingshot
        if (this.turnState === 'ready' && this.activeBird && !this.activeBird.launched) {
          const dist = Math.hypot(worldPt.x - SLING_X, worldPt.y - SLING_Y);
          if (dist <= 95) {
            this.aiming = true;
            this.turnState = 'aiming';
            this.peekFortress = false;
            this.manualPanTimer = 0;
            this.canvas.classList.add('grabbing');
            this.updateAim(worldPt);
            return;
          }
        }

        // Otherwise start panning the camera
        this.panning = true;
        this.panStart = { x: pt.x, camX: this.camera.targetX };
        this.canvas.classList.add('grabbing');
      };

      const onMove = (e) => {
        if (this.mode !== 'playing') return;
        const pt = getPt(e);
        if (this.aiming) {
          if (e.cancelable) e.preventDefault();
          const worldPt = this.screenToWorld(pt.x, pt.y);
          this.updateAim(worldPt);
        } else if (this.panning) {
          if (e.cancelable) e.preventDefault();
          const dx = (this.panStart.x - pt.x) / this.camera.zoom;
          this.camera.targetX = Math.max(260, Math.min(1260, this.panStart.camX + dx));
          this.camera.x = this.camera.targetX;
          this.manualPanTimer = 2.5;
        }
      };

      const onUp = () => {
        if (this.aiming) {
          this.aiming = false;
          this.canvas.classList.remove('grabbing');
          this.releaseShot();
        }
        if (this.panning) {
          this.panning = false;
          this.canvas.classList.remove('grabbing');
        }
      };

      this.canvas.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);

      this.canvas.addEventListener('touchstart', onDown, { passive: false });
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onUp);
    }

    updateAim(worldPt) {
      let dx = worldPt.x - SLING_X;
      let dy = worldPt.y - SLING_Y;
      const dist = Math.hypot(dx, dy);

      if (dist > MAX_PULL) {
        dx = (dx / dist) * MAX_PULL;
        dy = (dy / dist) * MAX_PULL;
      }
      // Prevent aiming slightly below ground
      const maxBelowGround = GROUND_Y - this.activeBird.radius - SLING_Y;
      if (dy > maxBelowGround) dy = maxBelowGround;

      this.activeBird.x = SLING_X + dx;
      this.activeBird.y = SLING_Y + dy;

      const pullDist = Math.hypot(dx, dy);
      if (pullDist > 18) {
        this.launchVel = {
          x: -dx * LAUNCH_POWER,
          y: -dy * LAUNCH_POWER
        };
        this.sfx.playStretch(pullDist / MAX_PULL);
      } else {
        this.launchVel = null;
      }
    }

    releaseShot() {
      if (!this.activeBird) return;
      if (!this.launchVel) {
        // Cancelled pull
        this.activeBird.x = SLING_X;
        this.activeBird.y = SLING_Y;
        this.turnState = 'ready';
        return;
      }

      const b = this.activeBird;
      const def = BIRD_DEFS[b.type];
      const body = this.world.addBody({
        shape: 'circle',
        x: b.x,
        y: b.y,
        radius: b.radius,
        vx: this.launchVel.x,
        vy: this.launchVel.y,
        density: def.density,
        restitution: 0.34,
        friction: 0.52,
        noAirDrag: true,
        kind: 'bird',
        userData: {
          type: b.type,
          abilityUsed: false,
          hitCount: 0
        }
      });

      b.launched = true;
      b.body = body;
      this.flightTrails = [];
      this._trailAccum = 0;
      this.launchVel = null;
      this.turnState = 'flying';
      this.turnTimer = 0;
      this.usedBirds.push(b.type);

      this.sfx.playLaunch(b.type);
      this.renderRoster();
      this.updateAbilityHint();
    }

    triggerActiveAbility() {
      const b = this.activeBird;
      if (!b || !b.launched || b.abilityUsed || !b.body || b.body.removed) return;

      b.abilityUsed = true;
      b.body.userData.abilityUsed = true;
      this.updateAbilityHint();
      this.sfx.playAbility(b.type);

      const body = b.body;
      if (b.type === 'yellow') {
        // Turbo Dash forward along velocity vector
        const speed = Math.hypot(body.vx, body.vy) || 1;
        const boost = Math.max(820, speed * 2.15);
        body.vx = (body.vx / speed) * boost;
        body.vy = (body.vy / speed) * boost * 0.72;
        this.spawnBurst(body.x, body.y, '#fcc419', 16, 'circle');
        this.shockwaves.push({
          x: body.x,
          y: body.y,
          maxRadius: 55,
          age: 0,
          maxAge: 0.25,
          color: 'rgba(252, 196, 25, ALPHA)'
        });
      } else if (b.type === 'blue') {
        // Split into 3 birds in a tight vertical spread
        const speed = Math.hypot(body.vx, body.vy) || 350;
        const baseAngle = Math.atan2(body.vy, body.vx);
        [-0.22, 0.22].forEach((offset) => {
          const ang = baseAngle + offset;
          const clone = this.world.addBody({
            shape: 'circle',
            x: body.x,
            y: body.y + offset * 40,
            radius: body.radius,
            vx: Math.cos(ang) * speed * 1.05,
            vy: Math.sin(ang) * speed * 1.05,
            density: body.density,
            restitution: 0.34,
            friction: 0.52,
            noAirDrag: true,
            kind: 'bird',
            userData: { type: 'blue', abilityUsed: true, hitCount: 0 }
          });
          this.extraBirds.push(clone);
        });
        this.spawnBurst(body.x, body.y, '#74c0fc', 16, 'circle');
      } else if (b.type === 'black') {
        // Massive explosion!
        this.detonateExplosion(body.x, body.y, 175, 160);
        this.spawnBurst(body.x, body.y, '#2b2d42', 14, 'circle');
        this.world.removeBody(body);
        b.body = null;
      } else if (b.type === 'white') {
        // Matilda drops an explosive egg straight down and shoots upward-forward!
        const egg = this.world.addBody({
          shape: 'circle',
          x: body.x,
          y: body.y + body.radius + 8,
          radius: 12,
          vx: body.vx * 0.15,
          vy: 460,
          density: 1.6,
          restitution: 0.1,
          friction: 0.5,
          noAirDrag: true,
          kind: 'eggBomb',
          userData: {}
        });
        this.extraBirds.push(egg);
        body.vy = -440;
        body.vx = Math.max(260, body.vx * 1.15);
        this.spawnBurst(body.x, body.y, '#fff9f0', 14, 'circle');
      } else {
        // Red Battle Cry Shockwave
        this.detonateExplosion(body.x, body.y, 92, 65, 'rgba(224, 49, 49, ALPHA)', true);
      }
    }

    detonateExplosion(x, y, radius, damagePower, waveColor = 'rgba(255, 146, 43, ALPHA)', gentle = false) {
      if (!gentle) {
        this.sfx.playExplosion(1);
        this.shake = Math.max(this.shake, 16);
        this.spawnBurst(x, y, '#ff922b', 22, 'circle');
        this.spawnBurst(x, y, '#ffd43b', 16, 'circle');
        this.spawnBurst(x, y, '#495057', 14, 'circle');
      } else {
        this.shake = Math.max(this.shake, 6);
      }

      this.shockwaves.push({
        x,
        y,
        maxRadius: radius,
        age: 0,
        maxAge: 0.35,
        color: waveColor
      });

      this.world.wakeAll();

      const snapshot = this.world.bodies.slice();
      for (let i = 0; i < snapshot.length; i++) {
        const target = snapshot[i];
        if (target.removed || target.isStatic) continue;
        const dx = target.x - x;
        const dy = target.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;

        const falloff = Math.max(0.15, 1 - dist / radius);
        const nx = dist > 1 ? dx / dist : 0;
        const ny = dist > 1 ? dy / dist : -1;

        const pushMag = (gentle ? 240 : 560) * falloff;
        target.applyImpulse(nx * pushMag, ny * pushMag - 90 * falloff, target.x, target.y);

        if (target.kind === 'block' || target.kind === 'pig') {
          this.damageBody(target, damagePower * falloff);
        } else if (target.kind === 'goldenEgg') {
          this.collectGoldenEgg(target);
        }
      }
    }

    collectGoldenEgg(egg) {
      if (egg.removed) return;
      this.world.removeBody(egg);
      this.sfx.playBonusEgg();
      this.spawnBurst(egg.x, egg.y, '#ffd43b', 18, 'circle');
      this.spawnBurst(egg.x, egg.y, '#fff9db', 10, 'circle');
      this.addScore(egg.userData.score || 3000, egg.x, egg.y - 16, '#ffd43b');
    }

    handleImpact(a, b, impulse, cx, cy) {
      if (this.spawnGrace > 0) return;

      // Explosive egg dropped by Matilda
      if (a.kind === 'eggBomb' && !a.removed) {
        this.world.removeBody(a);
        this.detonateExplosion(a.x, a.y, 138, 135);
        return;
      }
      if (b.kind === 'eggBomb' && !b.removed) {
        this.world.removeBody(b);
        this.detonateExplosion(b.x, b.y, 138, 135);
        return;
      }

      // Golden Egg collectible pickup on impact
      if (a.kind === 'goldenEgg' && !a.removed && impulse > 10) {
        this.collectGoldenEgg(a);
      }
      if (b.kind === 'goldenEgg' && !b.removed && impulse > 10) {
        this.collectGoldenEgg(b);
      }

      // Rubber bumper boing sound + sparkle
      if (
        (a.kind === 'block' && a.userData.material === 'rubber') ||
        (b.kind === 'block' && b.userData.material === 'rubber')
      ) {
        if (impulse > 45) {
          this.sfx.playImpact('rubber', Math.min(1, impulse / 240));
          this.spawnBurst(cx, cy, '#e599f7', 5, 'circle');
        }
      }

      // Turn off exact-trajectory drag after bird hits something
      if (a.kind === 'bird') {
        a.noAirDrag = false;
        a.userData.hitCount++;
        if (this.activeBird && a === this.activeBird.body && a.userData.hitCount === 1) {
          this.updateAbilityHint();
        }
      }
      if (b.kind === 'bird') {
        b.noAirDrag = false;
        b.userData.hitCount++;
      }

      this.applyCollisionDamage(a, b, impulse, cx, cy);
      this.applyCollisionDamage(b, a, impulse, cx, cy);
    }

    applyCollisionDamage(target, other, impulse, cx, cy) {
      if (target.removed || target.isStatic) return;
      if (target.kind !== 'block' && target.kind !== 'pig') return;

      const ud = target.userData;
      if (impulse <= ud.threshold) return;

      let mult = 1.0;
      if (other.kind === 'bird') {
        const bType = other.userData.type;
        const mKey = target.kind === 'pig' ? 'pig' : ud.material;
        mult = (BIRD_DAMAGE_MULT[bType] && BIRD_DAMAGE_MULT[bType][mKey]) || 1.0;
      }

      const dmg = (impulse - ud.threshold) * 0.44 * mult;
      if (dmg < 2) return;

      const matSound = target.kind === 'pig' ? 'wood' : ud.material;
      this.sfx.playImpact(matSound, Math.min(1, dmg / 50));

      if (dmg > 26) {
        this.shake = Math.max(this.shake, Math.min(8, dmg * 0.08));
        this.spawnBurst(
          cx,
          cy,
          target.kind === 'pig' ? '#9ef06c' : MATERIALS[ud.material].color,
          4,
          'rect'
        );
      }

      this.damageBody(target, dmg);
    }

    damageBody(body, dmg) {
      if (body.removed || !body.userData) return;
      body.userData.hp -= dmg;
      if (body.userData.hp <= 0) {
        this.destroyBody(body);
      }
    }

    destroyBody(body) {
      if (body.removed) return;
      const ud = body.userData;
      this.world.wakeAll();
      this.world.removeBody(body);

      const pts = ud.score || 500;
      this.addScore(pts, body.x, body.y - 12);

      if (body.kind === 'pig') {
        this.sfx.playPigPop();
        this.spawnBurst(body.x, body.y, '#9ef06c', 16, 'circle');
        this.spawnBurst(body.x, body.y, '#ffffff', 8, 'circle');
      } else if (body.kind === 'block') {
        if (ud.material === 'tnt') {
          this.detonateExplosion(body.x, body.y, 170, 155);
          return;
        }
        this.sfx.playBreak(ud.material);
        this.spawnBurst(body.x, body.y, MATERIALS[ud.material].color, 12, 'rect');
      }
    }

    addScore(points, x, y, color = '#ffd43b') {
      if (this.mode !== 'playing') return;
      this.score += points;
      this.updateScoreHUD();
      if (x !== undefined && y !== undefined) {
        this.floatingTexts.push({
          text: `+${points.toLocaleString()}`,
          x,
          y,
          vy: -45,
          age: 0,
          maxAge: 1.05,
          color
        });
      }
    }

    spawnBurst(x, y, color, count, shape = 'circle') {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 240;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          angle: Math.random() * Math.PI * 2,
          angVel: (Math.random() - 0.5) * 12,
          size: shape === 'rect' ? 7 + Math.random() * 7 : 3 + Math.random() * 4.5,
          color,
          shape,
          age: 0,
          maxAge: 0.45 + Math.random() * 0.45
        });
      }
    }

    countRemainingPigs() {
      let count = 0;
      for (let i = 0; i < this.world.bodies.length; i++) {
        if (this.world.bodies[i].kind === 'pig') count++;
      }
      return count;
    }

    areBodiesSettled() {
      for (let i = 0; i < this.world.bodies.length; i++) {
        const b = this.world.bodies[i];
        if (b.isStatic || b.sleeping) continue;
        // Ignore bodies that flew far out of the arena
        if (b.x < -300 || b.x > 1950 || b.y > GROUND_Y + 150) {
          this.world.removeBody(b);
          continue;
        }
        const speedSq = b.vx * b.vx + b.vy * b.vy;
        if (speedSq > 26 * 26 || Math.abs(b.angVel) > 0.35) {
          return false;
        }
      }
      return true;
    }

    updateTurnFlow(dt) {
      if (this.mode !== 'playing' || this.turnState === 'ended') return;

      // Check threat proximity for scared pig expressions
      this.threatNear = false;
      if (this.activeBird && this.activeBird.body && !this.activeBird.body.removed) {
        const ab = this.activeBird.body;
        const speedSq = ab.vx * ab.vx + ab.vy * ab.vy;
        if (speedSq > 80 * 80) {
          for (let i = 0; i < this.world.bodies.length; i++) {
            const p = this.world.bodies[i];
            if (p.kind !== 'pig') continue;
            if (Math.hypot(p.x - ab.x, p.y - ab.y) < 190) {
              this.threatNear = true;
              break;
            }
          }
        }
      }

      if (this.turnState === 'flying') {
        this.turnTimer += dt;

        // Leave flight trail dots
        const ab = this.activeBird && this.activeBird.body;
        if (ab && !ab.removed && ab.userData.hitCount === 0) {
          this._trailAccum += dt;
          if (this._trailAccum >= 0.045) {
            this._trailAccum = 0;
            this.flightTrails.push({
              x: ab.x,
              y: ab.y,
              r: 3.2,
              color: 'rgba(255, 255, 255, 0.72)'
            });
            if (this.flightTrails.length > 70) this.flightTrails.shift();
          }
        }

        // Check early win or settled state
        if (this.turnTimer > 1.0) {
          const pigsLeft = this.countRemainingPigs();
          const settled = this.areBodiesSettled();
          if (pigsLeft === 0 && (settled || this.turnTimer > 2.2)) {
            this.finishLevel(true);
            return;
          }
          if (settled || this.turnTimer > 7.5) {
            if (pigsLeft === 0) {
              this.finishLevel(true);
            } else if (!this.loadNextBird()) {
              this.finishLevel(false);
            }
          }
        }
      } else if (this.turnState === 'ready') {
        // Also check if pigs died from delayed collapse
        if (this.spawnGrace <= 0 && this.countRemainingPigs() === 0) {
          this.finishLevel(true);
        }
      }
    }

    finishLevel(won) {
      if (this.turnState === 'ended') return;
      this.turnState = 'ended';
      this.abilityHintEl.classList.add('hidden');

      const lvl = global.LEVELS[this.currentLevelIdx];

      if (won) {
        // Unused birds bonus (+10,000 each) — add before switching mode to 'result'
        const unusedCount = this.queue.length + (this.activeBird && !this.activeBird.launched ? 1 : 0);
        if (unusedCount > 0) {
          for (let i = 0; i < unusedCount; i++) {
            this.addScore(10000, SLING_X - 40 - i * 44, GROUND_Y - 55, '#51cf66');
          }
        }
        this.mode = 'result';
        this.sfx.playWin();

        let stars = 1;
        if (this.score >= lvl.starThresholds[2]) stars = 3;
        else if (this.score >= lvl.starThresholds[1]) stars = 2;

        const prevBest = this.progress.best[lvl.id] || 0;
        const isRecord = this.score > prevBest;
        this.progress.best[lvl.id] = Math.max(prevBest, this.score);
        this.progress.stars[lvl.id] = Math.max(this.progress.stars[lvl.id] || 0, stars);
        if (this.currentLevelIdx + 2 > this.progress.unlocked) {
          this.progress.unlocked = Math.min(global.LEVELS.length, this.currentLevelIdx + 2);
        }
        this.saveProgress();

        this.showResultModal(true, stars, unusedCount, isRecord);
      } else {
        this.mode = 'result';
        this.sfx.playFail();
        this.showResultModal(false, 0, 0, false);
      }
    }

    showResultModal(won, stars, unusedCount, isRecord) {
      const lvl = global.LEVELS[this.currentLevelIdx];
      const titleEl = document.getElementById('result-title');
      const starsEl = document.getElementById('result-stars');
      const scoreEl = document.getElementById('result-score');
      const bestEl = document.getElementById('result-best');
      const subEl = document.getElementById('result-subtitle');
      const nextBtn = document.getElementById('btn-result-next');

      titleEl.textContent = won ? 'Level Cleared!' : 'Pigs Survived!';
      titleEl.classList.toggle('failed', !won);

      const starSpans = starsEl.querySelectorAll('.star');
      starSpans.forEach((sp, i) => {
        sp.classList.remove('earned');
        if (won && i < stars) {
          setTimeout(() => sp.classList.add('earned'), 160 * (i + 1));
        }
      });

      scoreEl.textContent = this.score.toLocaleString();
      bestEl.textContent = (this.progress.best[lvl.id] || this.score).toLocaleString();

      if (won) {
        const parts = [];
        if (unusedCount > 0) parts.push(`+${(unusedCount * 10000).toLocaleString()} unused bird bonus`);
        if (isRecord) parts.push('New High Score!');
        subEl.textContent = parts.join(' • ') || 'Nice shooting!';
      } else {
        subEl.textContent = 'Aim for weak supports or use mid-air bird abilities!';
      }

      const hasNext = this.currentLevelIdx + 1 < global.LEVELS.length;
      nextBtn.classList.toggle('hidden', !won || !hasNext);

      this.resultEl.classList.remove('hidden');
    }

    updateCamera(dt) {
      const viewW = this.canvas.clientWidth || 1200;
      const idealZoom = Math.max(0.66, Math.min(1.02, viewW / 1280));
      this.camera.targetZoom = idealZoom;

      if (this.mode === 'menu') {
        this.camera.targetX = 760 + Math.sin(this.time * 0.25) * 140;
      } else if (this.peekFortress) {
        this.camera.targetX = 1010;
      } else if (this.manualPanTimer > 0) {
        this.manualPanTimer -= dt;
      } else if (this.turnState === 'flying' && this.activeBird && this.activeBird.body && !this.activeBird.body.removed) {
        const bx = this.activeBird.body.x;
        this.camera.targetX = Math.max(460, Math.min(1080, bx + 140));
      } else if (this.aiming) {
        this.camera.targetX = 520;
      } else {
        this.camera.targetX = 630;
      }

      const lerp = 1 - Math.exp(-5.5 * dt);
      this.camera.x += (this.camera.targetX - this.camera.x) * lerp;
      this.camera.y += (this.camera.targetY - this.camera.y) * lerp;
      this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * lerp;
    }

    updateEffects(dt) {
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 32);
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += 380 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.angVel * dt;
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.age += dt;
        if (sw.age >= sw.maxAge) this.shockwaves.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.age += dt;
        if (ft.age >= ft.maxAge) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
      }
    }

    applyWindForces(dt) {
      if (!this.windZones || this.windZones.length === 0) return;
      const bodies = this.world.bodies;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.isStatic || b.sleeping) continue;
        if (b.kind !== 'bird' && b.kind !== 'eggBomb') continue;
        for (let w = 0; w < this.windZones.length; w++) {
          const wz = this.windZones[w];
          if (b.x >= wz.x && b.x <= wz.x + wz.width && b.y >= wz.y && b.y <= wz.y + wz.height) {
            b.vx += wz.fx * dt;
            b.vy += wz.fy * dt;
          }
        }
      }
    }

    loop(now) {
      const dt = Math.min(0.033, Math.max(0.001, (now - this._lastFrame) / 1000));
      this._lastFrame = now;
      this.time += dt;

      if (this.spawnGrace > 0) this.spawnGrace -= dt;

      if (this.world) {
        this.applyWindForces(dt);
        this.world.step(dt);
        this.updateTurnFlow(dt);
      }

      this.updateCamera(dt);
      this.updateEffects(dt);
      this.renderer.render(this, dt);

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.game = new Game();
  });
})(window);

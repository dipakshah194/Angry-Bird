// Canvas Renderer for Feather Fury
// Handles parallax sky/hills, wooden slingshot, trajectory preview,
// detailed blocks, animated birds & pigs, particles, shockwaves, and floating scores.

(function (global) {
  'use strict';

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.clouds = [
        { x: 140, y: 110, s: 1.0, speed: 9 },
        { x: 480, y: 75, s: 0.78, speed: 6 },
        { x: 860, y: 135, s: 1.15, speed: 11 },
        { x: 1260, y: 85, s: 0.9, speed: 7 },
        { x: 1640, y: 120, s: 1.05, speed: 8 }
      ];
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
        this.canvas.width = Math.floor(w * dpr);
        this.canvas.height = Math.floor(h * dpr);
      }
      return { width: w, height: h, dpr };
    }

    render(state, dt) {
      const { width, height, dpr } = this.resize();
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Update ambient clouds
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.x += c.speed * dt;
        if (c.x > 2100) c.x = -220;
      }

      // 1. Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#59b5f7');
      sky.addColorStop(0.58, '#a6dcff');
      sky.addColorStop(1, '#e7f5ff');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Sun glow
      const sunX = width * 0.82 - state.camera.x * 0.04;
      const sunY = height * 0.17;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 110);
      sunGrad.addColorStop(0, 'rgba(255, 250, 210, 0.98)');
      sunGrad.addColorStop(0.32, 'rgba(255, 232, 140, 0.55)');
      sunGrad.addColorStop(1, 'rgba(255, 232, 140, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
      ctx.fill();

      // 2. Parallax Clouds & Hills (screen space with parallax offset)
      this.drawClouds(ctx, state.camera.x);
      this.drawParallaxHills(ctx, width, height, state.camera.x, state.camera.y, state.camera.zoom, state.groundY);

      // 3. World Transform (camera + screen shake)
      const shakeX = state.shake > 0.2 ? (Math.random() - 0.5) * state.shake * 2 : 0;
      const shakeY = state.shake > 0.2 ? (Math.random() - 0.5) * state.shake * 2 : 0;

      ctx.save();
      ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
      ctx.scale(state.camera.zoom, state.camera.zoom);
      ctx.translate(-state.camera.x, -state.camera.y);

      // 4. World Ground & Wind Zones
      this.drawGround(ctx, state.groundY);
      this.drawWindZones(ctx, state.windZones, state.time);

      // 5. Slingshot Back Fork & Back Band
      this.drawSlingshotBack(ctx, state);

      // 6. Trajectory Preview (when aiming)
      if (state.aiming && state.launchVel) {
        this.drawTrajectory(ctx, state.activeBird, state.launchVel, state.world.gravity, state.windZones);
      }

      // 7. Waiting Birds Queue on the grass left of slingshot
      this.drawWaitingBirds(ctx, state);

      // 8. Flight Trail Dots
      this.drawFlightTrails(ctx, state.flightTrails);

      // 9. Physics Bodies (Blocks, Pigs, Birds, Egg Bombs, Golden Eggs)
      const bodies = state.world.bodies;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.kind === 'ground') continue;
        if (b.kind === 'block') this.drawBlock(ctx, b, state.time);
        else if (b.kind === 'pig') this.drawPig(ctx, b, state.time, state.threatNear);
        else if (b.kind === 'bird') this.drawBirdBody(ctx, b);
        else if (b.kind === 'eggBomb') this.drawEggBomb(ctx, b);
        else if (b.kind === 'goldenEgg') this.drawGoldenEgg(ctx, b, state.time);
      }

      // Draw active bird sitting in slingshot before launch
      if (state.activeBird && !state.activeBird.launched && !state.activeBird.body) {
        this.drawBirdSprite(
          ctx,
          state.activeBird.x,
          state.activeBird.y,
          state.activeBird.radius,
          0,
          state.activeBird.type,
          false
        );
      }

      // 10. Slingshot Front Band & Front Fork (drawn over the bird!)
      this.drawSlingshotFront(ctx, state);

      // 11. Shockwaves, Particles & Floating Score Popups
      this.drawShockwaves(ctx, state.shockwaves);
      this.drawParticles(ctx, state.particles);
      this.drawFloatingTexts(ctx, state.floatingTexts);

      ctx.restore();
      ctx.restore();
    }

    drawClouds(ctx, camX) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const px = c.x - camX * 0.14;
        const py = c.y;
        const s = c.s;
        ctx.beginPath();
        ctx.arc(px, py, 24 * s, 0, Math.PI * 2);
        ctx.arc(px + 22 * s, py - 8 * s, 28 * s, 0, Math.PI * 2);
        ctx.arc(px + 48 * s, py - 2 * s, 22 * s, 0, Math.PI * 2);
        ctx.arc(px + 25 * s, py + 8 * s, 22 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawParallaxHills(ctx, width, height, camX, camY, zoom, groundY) {
      // Exact screen Y of the ground line so hills always sit right behind the grass
      const horizonY = height * 0.5 + (groundY - camY) * zoom;

      // Distant blue-green mountains
      ctx.fillStyle = '#8cc7a6';
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let sx = -40; sx <= width + 60; sx += 40) {
        const wx = sx + camX * 0.22;
        const hill = Math.sin(wx * 0.0045) * 46 + Math.cos(wx * 0.009) * 24;
        ctx.lineTo(sx, horizonY - 95 - hill);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Closer lush hills
      ctx.fillStyle = '#62b36f';
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let sx = -40; sx <= width + 60; sx += 35) {
        const wx = sx + camX * 0.42;
        const hill = Math.sin(wx * 0.007 + 1.2) * 28 + Math.cos(wx * 0.013) * 14;
        ctx.lineTo(sx, horizonY - 40 - hill);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }

    drawGround(ctx, groundY) {
      const startX = -1000;
      const totalW = 4400;

      // Deep soil
      const soilGrad = ctx.createLinearGradient(0, groundY, 0, groundY + 420);
      soilGrad.addColorStop(0, '#6e4726');
      soilGrad.addColorStop(1, '#3b2412');
      ctx.fillStyle = soilGrad;
      ctx.fillRect(startX, groundY, totalW, 520);

      // Soil pebbles
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let x = -400; x < 2400; x += 95) {
        ctx.beginPath();
        ctx.ellipse(x + 22, groundY + 42, 12, 7, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + 64, groundY + 76, 8, 5, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Grass rim
      ctx.fillStyle = '#40a83f';
      ctx.fillRect(startX, groundY - 4, totalW, 18);
      ctx.fillStyle = '#63cc53';
      ctx.fillRect(startX, groundY - 4, totalW, 7);

      // Grass blades
      ctx.fillStyle = '#40a83f';
      for (let x = -300; x < 2300; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, groundY);
        ctx.lineTo(x + 6, groundY - 9);
        ctx.lineTo(x + 12, groundY);
        ctx.fill();
      }
    }

    drawSlingshotBack(ctx, state) {
      const s = state.sling;
      const anchorX = s.x;
      const anchorY = s.y;
      const groundY = state.groundY;

      // Base shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.ellipse(anchorX, groundY + 2, 32, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk + Back fork
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outline
      ctx.strokeStyle = '#361d0c';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(anchorX, groundY);
      ctx.lineTo(anchorX, anchorY + 34);
      ctx.lineTo(anchorX + 14, anchorY - 4);
      ctx.stroke();

      // Wood fill
      ctx.strokeStyle = '#7c4723';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(anchorX, groundY);
      ctx.lineTo(anchorX, anchorY + 34);
      ctx.lineTo(anchorX + 14, anchorY - 4);
      ctx.stroke();

      // Back elastic band
      const birdPos = this._getSlingBirdAttach(state);
      ctx.strokeStyle = '#2d170c';
      ctx.lineWidth = state.aiming ? 6 : 7;
      ctx.beginPath();
      ctx.moveTo(anchorX + 14, anchorY - 2);
      ctx.lineTo(birdPos.x, birdPos.y);
      ctx.stroke();
    }

    drawSlingshotFront(ctx, state) {
      const s = state.sling;
      const anchorX = s.x;
      const anchorY = s.y;
      const birdPos = this._getSlingBirdAttach(state);

      // Pouch behind band
      if (state.activeBird && !state.activeBird.launched) {
        ctx.fillStyle = '#3b2110';
        ctx.beginPath();
        ctx.arc(birdPos.x - 4, birdPos.y + 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }

      // Front elastic band
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#472512';
      ctx.lineWidth = state.aiming ? 6 : 7;
      ctx.beginPath();
      ctx.moveTo(anchorX - 13, anchorY + 2);
      ctx.lineTo(birdPos.x, birdPos.y);
      ctx.stroke();

      // Front fork
      ctx.strokeStyle = '#361d0c';
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY + 36);
      ctx.lineTo(anchorX - 14, anchorY);
      ctx.stroke();

      ctx.strokeStyle = '#9b5c31';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY + 36);
      ctx.lineTo(anchorX - 14, anchorY);
      ctx.stroke();
    }

    _getSlingBirdAttach(state) {
      if (state.activeBird && !state.activeBird.launched) {
        const dx = state.activeBird.x - state.sling.x;
        const dy = state.activeBird.y - state.sling.y;
        const len = Math.hypot(dx, dy) || 1;
        const offset = state.aiming ? 10 : 0;
        return {
          x: state.activeBird.x + (dx / len) * offset,
          y: state.activeBird.y + (dy / len) * offset
        };
      }
      return { x: state.sling.x, y: state.sling.y + 2 };
    }

    drawWindZones(ctx, windZones, time) {
      if (!windZones || windZones.length === 0) return;
      for (let i = 0; i < windZones.length; i++) {
        const wz = windZones[i];
        ctx.save();
        // Soft translucent column
        const grad = ctx.createLinearGradient(wz.x, wz.y + wz.height, wz.x, wz.y);
        grad.addColorStop(0, 'rgba(116, 235, 213, 0.24)');
        grad.addColorStop(0.6, 'rgba(159, 226, 255, 0.14)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(wz.x, wz.y, wz.width, wz.height);

        // Animated swirling wind streaks
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        const dirLen = Math.hypot(wz.fx, wz.fy) || 1;
        const ux = wz.fx / dirLen;
        const uy = wz.fy / dirLen;
        const count = Math.max(4, Math.floor(wz.width / 26));
        for (let k = 0; k < count; k++) {
          const frac = ((time * 0.95 + k * 0.27) % 1);
          const sx = wz.x + ((k + 0.5) / count) * wz.width + Math.sin(time * 3 + k) * 6;
          const sy = wz.y + wz.height - frac * wz.height;
          ctx.globalAlpha = Math.sin(frac * Math.PI) * 0.75;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + ux * 24, sy + uy * 24);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawTrajectory(ctx, bird, vel, gravity, windZones) {
      let x = bird.x;
      let y = bird.y;
      let vx = vel.x;
      let vy = vel.y;
      const simDt = 0.022;
      const subPerDot = 3;
      const dots = 24;

      for (let d = 1; d <= dots; d++) {
        for (let s = 0; s < subPerDot; s++) {
          let ax = 0;
          let ay = gravity;
          if (windZones) {
            for (let w = 0; w < windZones.length; w++) {
              const wz = windZones[w];
              if (x >= wz.x && x <= wz.x + wz.width && y >= wz.y && y <= wz.y + wz.height) {
                ax += wz.fx;
                ay += wz.fy;
              }
            }
          }
          vx += ax * simDt;
          vy += ay * simDt;
          x += vx * simDt;
          y += vy * simDt;
        }
        const alpha = Math.max(0.08, 0.88 - (d / dots) * 0.8);
        const r = Math.max(2.2, 5.2 - (d / dots) * 2.8);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.strokeStyle = `rgba(40, 25, 15, ${(alpha * 0.65).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    drawWaitingBirds(ctx, state) {
      const queue = state.queue;
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        const bx = state.sling.x - 62 - i * 44;
        const by = state.groundY - item.radius;
        // Subtle hop animation
        const hop = Math.abs(Math.sin(state.time * 2.6 + i * 1.4)) * 4;
        this.drawBirdSprite(ctx, bx, by - hop, item.radius, 0, item.type, false);
      }
    }

    drawFlightTrails(ctx, trails) {
      for (let i = 0; i < trails.length; i++) {
        const p = trails[i];
        ctx.fillStyle = p.color || 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBlock(ctx, body, time) {
      const ud = body.userData;
      const mat = ud.material;
      const hpRatio = Math.max(0, ud.hp / ud.maxHp);

      if (body.shape === 'circle') {
        // Heavy Rolling Boulder
        const r = body.radius;
        ctx.save();
        ctx.translate(body.x, body.y);
        ctx.rotate(body.angle);
        const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
        grad.addColorStop(0, '#ced4da');
        grad.addColorStop(0.65, '#868e96');
        grad.addColorStop(1, '#495057');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2b3035';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // Rock facets
        ctx.fillStyle = 'rgba(33, 37, 41, 0.25)';
        ctx.beginPath();
        ctx.arc(-r * 0.32, r * 0.28, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.35, -r * 0.18, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      const w = body.width;
      const h = body.height;
      const hw = w * 0.5;
      const hh = h * 0.5;

      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);

      if (mat === 'wood') {
        ctx.fillStyle = '#c88242';
        ctx.strokeStyle = '#5c3412';
        ctx.lineWidth = 2;
        ctx.fillRect(-hw, -hh, w, h);
        // Wood highlight & grain
        ctx.fillStyle = '#dc9959';
        ctx.fillRect(-hw + 2, -hh + 2, w - 4, Math.min(5, h * 0.25));
        ctx.strokeStyle = 'rgba(92, 52, 18, 0.32)';
        ctx.lineWidth = 1;
        if (w >= h) {
          ctx.beginPath();
          ctx.moveTo(-hw + 4, 0);
          ctx.lineTo(hw - 4, 0);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -hh + 4);
          ctx.lineTo(0, hh - 4);
          ctx.stroke();
        }
        ctx.strokeStyle = '#4a290e';
        ctx.lineWidth = 2;
        ctx.strokeRect(-hw, -hh, w, h);
      } else if (mat === 'glass') {
        ctx.fillStyle = 'rgba(138, 224, 255, 0.68)';
        ctx.fillRect(-hw, -hh, w, h);
        // Diagonal ice sheen
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.moveTo(-hw + 3, -hh + 2);
        ctx.lineTo(-hw + Math.min(w * 0.55, 20), -hh + 2);
        ctx.lineTo(-hw + 3, -hh + Math.min(h * 0.7, 16));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#3899c4';
        ctx.lineWidth = 2;
        ctx.strokeRect(-hw, -hh, w, h);
      } else if (mat === 'stone') {
        ctx.fillStyle = '#8b949e';
        ctx.fillRect(-hw, -hh, w, h);
        ctx.fillStyle = '#adb5bd';
        ctx.fillRect(-hw + 2, -hh + 2, w - 4, Math.min(5, h * 0.25));
        ctx.fillStyle = '#6c757d';
        ctx.fillRect(-hw + 2, hh - Math.min(5, h * 0.25), w - 4, Math.min(3, h * 0.2));
        ctx.strokeStyle = '#3e454d';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(-hw, -hh, w, h);
      } else if (mat === 'tnt') {
        ctx.fillStyle = '#d93829';
        ctx.fillRect(-hw, -hh, w, h);
        ctx.fillStyle = '#f8d775';
        ctx.fillRect(-hw + 3, -8, w - 6, 16);
        ctx.strokeStyle = '#5c1811';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-hw, -hh, w, h);
        ctx.fillStyle = '#2b1810';
        ctx.font = '900 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TNT', 0, 1);
      } else if (mat === 'rubber') {
        // Bouncy Bumper Pad
        const r = Math.min(8, hw, hh);
        ctx.fillStyle = '#9c36b5';
        ctx.strokeStyle = '#4a1259';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, w, h, r);
        ctx.fill();
        ctx.stroke();
        // Neon top cushion
        ctx.fillStyle = '#e599f7';
        ctx.beginPath();
        ctx.roundRect(-hw + 3, -hh + 2, w - 6, Math.max(4, h * 0.34), Math.max(2, r - 2));
        ctx.fill();
      }

      // Damage cracks overlay
      if (hpRatio < 0.72 && mat !== 'tnt' && mat !== 'rubber') {
        ctx.strokeStyle = mat === 'glass' ? 'rgba(255,255,255,0.85)' : 'rgba(30, 18, 10, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.35, -hh * 0.4);
        ctx.lineTo(0, 0);
        ctx.lineTo(hw * 0.4, -hh * 0.2);
        if (hpRatio < 0.4) {
          ctx.moveTo(0, 0);
          ctx.lineTo(-hw * 0.2, hh * 0.45);
          ctx.moveTo(0, 0);
          ctx.lineTo(hw * 0.35, hh * 0.35);
        }
        ctx.stroke();
      }

      ctx.restore();
    }

    drawPig(ctx, body, time, threatNear) {
      const ud = body.userData;
      const r = body.radius;
      const hpRatio = ud.hp / ud.maxHp;

      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);

      // Ears
      ctx.fillStyle = '#6ec946';
      ctx.strokeStyle = '#255c14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-r * 0.68, -r * 0.72, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.68, -r * 0.72, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Body circle
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, '#9ef06c');
      grad.addColorStop(1, '#58b435');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#255c14';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Helmet for helmet pig
      if (ud.variant === 'helmet') {
        ctx.fillStyle = '#adb5bd';
        ctx.strokeStyle = '#343a40';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 1.03, Math.PI * 1.04, Math.PI * 1.96);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Crown for King pig
      if (ud.variant === 'king') {
        ctx.fillStyle = '#ffd43b';
        ctx.strokeStyle = '#8f5500';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.84);
        ctx.lineTo(-r * 0.62, -r * 1.32);
        ctx.lineTo(-r * 0.22, -r * 1.04);
        ctx.lineTo(0, -r * 1.42);
        ctx.lineTo(r * 0.22, -r * 1.04);
        ctx.lineTo(r * 0.62, -r * 1.32);
        ctx.lineTo(r * 0.55, -r * 0.84);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Eyes
      const blink = Math.sin(time * 2.1 + body.id) > 0.96;
      const scared = threatNear || hpRatio < 0.55;
      const eyeR = scared ? r * 0.24 : r * 0.2;
      [-1, 1].forEach((side) => {
        const ex = side * r * 0.42;
        const ey = -r * 0.1;
        if (blink && !scared) {
          ctx.strokeStyle = '#1b3d0e';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ex - eyeR, ey);
          ctx.lineTo(ex + eyeR, ey);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#1b3d0e';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#141414';
          ctx.beginPath();
          ctx.arc(ex - side * 1, ey, eyeR * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Snout
      ctx.fillStyle = '#a9f578';
      ctx.strokeStyle = '#255c14';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.14, r * 0.34, r * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Nostrils
      ctx.fillStyle = '#1d490f';
      ctx.beginPath();
      ctx.arc(-r * 0.12, r * 0.14, r * 0.075, 0, Math.PI * 2);
      ctx.arc(r * 0.12, r * 0.14, r * 0.075, 0, Math.PI * 2);
      ctx.fill();

      // Mouth / bruise when hurt
      if (hpRatio < 0.65) {
        ctx.strokeStyle = '#255c14';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, r * 0.62, r * 0.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawBirdBody(ctx, body) {
      const ud = body.userData;
      this.drawBirdSprite(
        ctx,
        body.x,
        body.y,
        body.radius,
        body.angle,
        ud.type,
        ud.abilityUsed
      );
    }

    drawBirdSprite(ctx, x, y, r, angle, type, abilityUsed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // Tail feathers
      ctx.fillStyle = '#1d1d1f';
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, 0);
      ctx.lineTo(-r * 1.38, -r * 0.28);
      ctx.lineTo(-r * 1.25, 0);
      ctx.lineTo(-r * 1.38, r * 0.24);
      ctx.closePath();
      ctx.fill();

      if (type === 'yellow') {
        // Triangular body for Chuck
        ctx.fillStyle = '#fcc419';
        ctx.strokeStyle = '#5c3c00';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.15);
        ctx.quadraticCurveTo(r * 1.2, r * 0.5, r * 0.95, r * 0.82);
        ctx.quadraticCurveTo(0, r * 1.05, -r * 0.95, r * 0.82);
        ctx.quadraticCurveTo(-r * 1.2, r * 0.5, 0, -r * 1.15);
        ctx.fill();
        ctx.stroke();
      } else {
        let primary = '#e03131';
        let dark = '#7a1212';
        let belly = '#ffd8c2';
        if (type === 'blue') {
          primary = '#339af0';
          dark = '#114477';
          belly = '#cfe8ff';
        } else if (type === 'black') {
          primary = '#2b2d42';
          dark = '#11121c';
          belly = '#6c757d';
        } else if (type === 'white') {
          primary = '#fff9f0';
          dark = '#7d6e5d';
          belly = '#ffe3e3';
        }

        // Crest / Fuse
        if (type === 'black') {
          ctx.strokeStyle = '#5c4028';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.9);
          ctx.quadraticCurveTo(r * 0.2, -r * 1.35, r * 0.35, -r * 1.32);
          ctx.stroke();
          ctx.fillStyle = abilityUsed ? '#868e96' : '#ff922b';
          ctx.beginPath();
          ctx.arc(r * 0.36, -r * 1.32, r * 0.16, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = primary;
          ctx.beginPath();
          ctx.ellipse(-r * 0.1, -r * 1.04, r * 0.28, r * 0.16, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Main circular body
        ctx.fillStyle = primary;
        ctx.strokeStyle = dark;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Belly patch
        ctx.fillStyle = belly;
        ctx.beginPath();
        ctx.arc(r * 0.1, r * 0.45, r * 0.55, Math.PI * 1.05, Math.PI * 1.95);
        ctx.fill();
      }

      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1b1b1b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r * 0.18, -r * 0.14, r * 0.23, 0, Math.PI * 2);
      ctx.arc(r * 0.54, -r * 0.14, r * 0.21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(r * 0.24, -r * 0.14, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.58, -r * 0.14, r * 0.085, 0, Math.PI * 2);
      ctx.fill();

      // Fierce eyebrows
      ctx.strokeStyle = '#1a120b';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.44);
      ctx.lineTo(r * 0.36, -r * 0.28);
      ctx.lineTo(r * 0.72, -r * 0.42);
      ctx.stroke();

      // Beak
      ctx.fillStyle = '#ff922b';
      ctx.strokeStyle = '#7c3800';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.34, 0);
      ctx.lineTo(r * 0.96, r * 0.14);
      ctx.lineTo(r * 0.34, r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    drawEggBomb(ctx, body) {
      const r = body.radius;
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);
      ctx.fillStyle = '#fff5f5';
      ctx.strokeStyle = '#c92a2a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.88, r * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath();
      ctx.arc(0, 2, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawGoldenEgg(ctx, body, time) {
      const r = body.radius;
      const pulse = 1 + Math.sin(time * 5 + body.id) * 0.08;
      ctx.save();
      ctx.translate(body.x, body.y);
      // Warm aura
      const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.8 * pulse);
      aura.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
      aura.addColorStop(1, 'rgba(255, 224, 102, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.8 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(body.angle);
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
      grad.addColorStop(0, '#fff9db');
      grad.addColorStop(0.55, '#ffd43b');
      grad.addColorStop(1, '#e67700');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#733b00';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.85, r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawShockwaves(ctx, shockwaves) {
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const t = sw.age / sw.maxAge;
        const radius = sw.maxRadius * t;
        const alpha = Math.max(0, 1 - t);
        ctx.strokeStyle = sw.color.replace('ALPHA', alpha.toFixed(2));
        ctx.lineWidth = Math.max(2, (1 - t) * 10);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, 1 - p.age / p.maxAge);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawFloatingTexts(ctx, texts) {
      for (let i = 0; i < texts.length; i++) {
        const ft = texts[i];
        const alpha = Math.max(0, 1 - ft.age / ft.maxAge);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 20px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#2b190c';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color || '#ffd43b';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }
  }

  global.Renderer = Renderer;
})(window);

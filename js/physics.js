// 2D Rigid-Body Physics Engine (SAT + Sequential Impulse Solver)
// Supports Circles and Oriented Boxes (OBBs) with multi-point edge clipping,
// accumulated impulses, Coulomb friction, and sleep stabilization.

(function (global) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function cross2D(ax, ay, bx, by) {
    return ax * by - ay * bx;
  }

  class RigidBody {
    constructor(opts) {
      this.id = opts.id || RigidBody._nextId++;
      this.shape = opts.shape || 'box'; // 'box' | 'circle'
      this.x = opts.x || 0;
      this.y = opts.y || 0;
      this.vx = opts.vx || 0;
      this.vy = opts.vy || 0;
      this.angle = opts.angle || 0;
      this.angVel = opts.angVel || 0;

      this.width = opts.width || 40;
      this.height = opts.height || 40;
      this.radius = opts.radius || 20;

      this.isStatic = Boolean(opts.isStatic);
      this.density = opts.density !== undefined ? opts.density : 1.0;
      this.restitution = opts.restitution !== undefined ? opts.restitution : 0.2;
      this.friction = opts.friction !== undefined ? opts.friction : 0.65;
      this.gravityScale = opts.gravityScale !== undefined ? opts.gravityScale : 1.0;
      this.noAirDrag = Boolean(opts.noAirDrag);

      this.sleeping = false;
      this.sleepTimer = 0;
      this.canSleep = opts.canSleep !== undefined ? opts.canSleep : true;

      // Custom game metadata
      this.kind = opts.kind || 'block'; // 'ground' | 'block' | 'pig' | 'bird'
      this.userData = opts.userData || null;
      this.removed = false;

      this.computeMass();
      this.aabb = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
      this.updateAABB();
    }

    computeMass() {
      if (this.isStatic) {
        this.mass = 0;
        this.invMass = 0;
        this.inertia = 0;
        this.invInertia = 0;
        return;
      }
      // Scale pixels -> meters (~50px = 1m) so mass/inertia numbers stay well-conditioned
      const scale = 0.02;
      if (this.shape === 'circle') {
        const r = this.radius * scale;
        this.mass = Math.PI * r * r * this.density;
        this.inertia = 0.5 * this.mass * (this.radius * this.radius);
      } else {
        const w = this.width * scale;
        const h = this.height * scale;
        this.mass = w * h * this.density;
        this.inertia = (this.mass * (this.width * this.width + this.height * this.height)) / 12;
      }
      this.invMass = this.mass > 0 ? 1 / this.mass : 0;
      this.invInertia = this.inertia > 0 ? 1 / this.inertia : 0;
    }

    wake() {
      if (!this.isStatic) {
        this.sleeping = false;
        this.sleepTimer = 0;
      }
    }

    applyImpulse(ix, iy, contactX, contactY) {
      if (this.isStatic) return;
      this.wake();
      this.vx += ix * this.invMass;
      this.vy += iy * this.invMass;
      if (contactX !== undefined && contactY !== undefined) {
        const rx = contactX - this.x;
        const ry = contactY - this.y;
        this.angVel += cross2D(rx, ry, ix, iy) * this.invInertia;
      }
    }

    updateAABB() {
      if (this.shape === 'circle') {
        this.aabb.minX = this.x - this.radius;
        this.aabb.maxX = this.x + this.radius;
        this.aabb.minY = this.y - this.radius;
        this.aabb.maxY = this.y + this.radius;
      } else {
        const hw = this.width * 0.5;
        const hh = this.height * 0.5;
        const c = Math.abs(Math.cos(this.angle));
        const s = Math.abs(Math.sin(this.angle));
        const ex = hw * c + hh * s;
        const ey = hw * s + hh * c;
        this.aabb.minX = this.x - ex;
        this.aabb.maxX = this.x + ex;
        this.aabb.minY = this.y - ey;
        this.aabb.maxY = this.y + ey;
      }
    }

    getVertices() {
      const hw = this.width * 0.5;
      const hh = this.height * 0.5;
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      const x = this.x;
      const y = this.y;
      return [
        { x: x + (-hw * c - -hh * s), y: y + (-hw * s + -hh * c) }, // top-left
        { x: x + (hw * c - -hh * s), y: y + (hw * s + -hh * c) },  // top-right
        { x: x + (hw * c - hh * s), y: y + (hw * s + hh * c) },    // bottom-right
        { x: x + (-hw * c - hh * s), y: y + (-hw * s + hh * c) }   // bottom-left
      ];
    }
  }
  RigidBody._nextId = 1;

  function aabbOverlap(a, b) {
    return (
      a.minX <= b.maxX &&
      a.maxX >= b.minX &&
      a.minY <= b.maxY &&
      a.maxY >= b.minY
    );
  }

  // Collision Detection Helpers
  function collideCircleCircle(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const r = a.radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= r * r) return null;

    const dist = Math.sqrt(distSq);
    let nx = 1;
    let ny = 0;
    let pen = r;
    if (dist > 1e-5) {
      nx = dx / dist;
      ny = dy / dist;
      pen = r - dist;
    }
    const cx = a.x + nx * (a.radius - pen * 0.5);
    const cy = a.y + ny * (a.radius - pen * 0.5);
    return {
      nx,
      ny,
      contacts: [{ x: cx, y: cy, pen }]
    };
  }

  function collideCircleBox(circle, box) {
    const c = Math.cos(-box.angle);
    const s = Math.sin(-box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    // Circle center in box's local space
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;

    const hw = box.width * 0.5;
    const hh = box.height * 0.5;

    let closestX = clamp(lx, -hw, hw);
    let closestY = clamp(ly, -hh, hh);

    let inside = false;
    if (lx === closestX && ly === closestY) {
      inside = true;
      const dLeft = Math.abs(lx + hw);
      const dRight = Math.abs(hw - lx);
      const dTop = Math.abs(ly + hh);
      const dBottom = Math.abs(hh - ly);
      const minD = Math.min(dLeft, dRight, dTop, dBottom);
      if (minD === dLeft) closestX = -hw;
      else if (minD === dRight) closestX = hw;
      else if (minD === dTop) closestY = -hh;
      else closestY = hh;
    }

    const diffX = lx - closestX;
    const diffY = ly - closestY;
    const distSq = diffX * diffX + diffY * diffY;
    if (!inside && distSq >= circle.radius * circle.radius) return null;

    const dist = Math.sqrt(distSq);
    let lnx, lny, pen;
    if (dist > 1e-5) {
      lnx = diffX / dist;
      lny = diffY / dist;
      if (inside) {
        lnx = -lnx;
        lny = -lny;
        pen = circle.radius + dist;
      } else {
        pen = circle.radius - dist;
      }
    } else {
      lnx = 0;
      lny = -1;
      pen = circle.radius;
    }

    // Transform normal (points from box -> circle) and contact point back to world
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    const nx = lnx * wc - lny * ws;
    const ny = lnx * ws + lny * wc;

    const wx = box.x + (closestX * wc - closestY * ws);
    const wy = box.y + (closestX * ws + closestY * wc);

    return {
      nx,
      ny,
      contacts: [{ x: wx, y: wy, pen }]
    };
  }

  function clipSegmentToLine(vIn, nx, ny, offset) {
    const out = [];
    if (vIn.length === 0) return out;
    if (vIn.length === 1) {
      const d = nx * vIn[0].x + ny * vIn[0].y - offset;
      if (d <= 0) out.push(vIn[0]);
      return out;
    }
    const d0 = nx * vIn[0].x + ny * vIn[0].y - offset;
    const d1 = nx * vIn[1].x + ny * vIn[1].y - offset;
    if (d0 <= 0) out.push(vIn[0]);
    if (d1 <= 0) out.push(vIn[1]);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      out.push({
        x: vIn[0].x + t * (vIn[1].x - vIn[0].x),
        y: vIn[0].y + t * (vIn[1].y - vIn[0].y)
      });
    }
    return out;
  }

  function collideBoxBox(a, b) {
    const cA = Math.cos(a.angle), sA = Math.sin(a.angle);
    const cB = Math.cos(b.angle), sB = Math.sin(b.angle);

    const axesA = [
      { x: cA, y: sA },
      { x: -sA, y: cA }
    ];
    const axesB = [
      { x: cB, y: sB },
      { x: -sB, y: cB }
    ];

    const vertsA = a.getVertices();
    const vertsB = b.getVertices();

    function projectVerts(verts, axis) {
      let min = verts[0].x * axis.x + verts[0].y * axis.y;
      let max = min;
      for (let i = 1; i < 4; i++) {
        const p = verts[i].x * axis.x + verts[i].y * axis.y;
        if (p < min) min = p;
        if (p > max) max = p;
      }
      return { min, max };
    }

    let minOverlap = Infinity;
    let bestAxis = null;
    let bestSource = 'A';

    for (let i = 0; i < 2; i++) {
      const axis = axesA[i];
      const pA = projectVerts(vertsA, axis);
      const pB = projectVerts(vertsB, axis);
      const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = axis;
        bestSource = 'A';
      }
    }

    for (let i = 0; i < 2; i++) {
      const axis = axesB[i];
      const pA = projectVerts(vertsA, axis);
      const pB = projectVerts(vertsB, axis);
      const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
      if (overlap <= 0) return null;
      // Slight bias so reference axis doesn't flicker unnecessarily
      if (overlap < minOverlap * 0.995) {
        minOverlap = overlap;
        bestAxis = axis;
        bestSource = 'B';
      }
    }

    // Ensure normal points from A -> B
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    let nx = bestAxis.x;
    let ny = bestAxis.y;
    if (abX * nx + abY * ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Reference body & incident body for edge clipping
    let refBody, incVerts, refNormalX, refNormalY;
    if (bestSource === 'A') {
      refBody = a;
      incVerts = vertsB;
      refNormalX = nx;
      refNormalY = ny;
    } else {
      refBody = b;
      incVerts = vertsA;
      refNormalX = -nx;
      refNormalY = -ny;
    }

    const refVerts = refBody.getVertices();
    // Find reference edge whose outward normal matches refNormal most closely
    let bestRefIdx = 0;
    let maxDot = -Infinity;
    for (let i = 0; i < 4; i++) {
      const v1 = refVerts[i];
      const v2 = refVerts[(i + 1) % 4];
      const ex = v2.x - v1.x;
      const ey = v2.y - v1.y;
      const len = Math.hypot(ex, ey) || 1;
      // Clockwise vertices -> outward normal is (ey, -ex) / len
      const enx = ey / len;
      const eny = -ex / len;
      const d = enx * refNormalX + eny * refNormalY;
      if (d > maxDot) {
        maxDot = d;
        bestRefIdx = i;
      }
    }

    const rv1 = refVerts[bestRefIdx];
    const rv2 = refVerts[(bestRefIdx + 1) % 4];
    const sideDirX = rv2.x - rv1.x;
    const sideDirY = rv2.y - rv1.y;
    const sideLen = Math.hypot(sideDirX, sideDirY) || 1;
    const tX = sideDirX / sideLen;
    const tY = sideDirY / sideLen;
    const rNormX = tY;
    const rNormY = -tX;

    // Find incident edge on incVerts most anti-parallel to rNorm
    let bestIncIdx = 0;
    let minIncDot = Infinity;
    for (let i = 0; i < 4; i++) {
      const v1 = incVerts[i];
      const v2 = incVerts[(i + 1) % 4];
      const ex = v2.x - v1.x;
      const ey = v2.y - v1.y;
      const len = Math.hypot(ex, ey) || 1;
      const enx = ey / len;
      const eny = -ex / len;
      const d = enx * rNormX + eny * rNormY;
      if (d < minIncDot) {
        minIncDot = d;
        bestIncIdx = i;
      }
    }

    let clipped = [incVerts[bestIncIdx], incVerts[(bestIncIdx + 1) % 4]];
    const offset1 = tX * rv2.x + tY * rv2.y;
    clipped = clipSegmentToLine(clipped, tX, tY, offset1);
    if (clipped.length === 0) return null;

    const offset2 = -tX * rv1.x - tY * rv1.y;
    clipped = clipSegmentToLine(clipped, -tX, -tY, offset2);
    if (clipped.length === 0) return null;

    const refOffset = rNormX * rv1.x + rNormY * rv1.y;
    const contacts = [];
    for (let i = 0; i < clipped.length; i++) {
      const p = clipped[i];
      const sep = rNormX * p.x + rNormY * p.y - refOffset;
      if (sep <= 0.5) {
        contacts.push({
          x: p.x,
          y: p.y,
          pen: Math.max(0, -sep)
        });
      }
    }

    if (contacts.length === 0) return null;
    return { nx, ny, contacts };
  }

  class PhysicsWorld {
    constructor(opts = {}) {
      this.gravity = opts.gravity !== undefined ? opts.gravity : 520;
      this.bodies = [];
      this.onImpact = opts.onImpact || null;
      this.time = 0;
    }

    addBody(opts) {
      const body = opts instanceof RigidBody ? opts : new RigidBody(opts);
      this.bodies.push(body);
      return body;
    }

    removeBody(body) {
      body.removed = true;
      const idx = this.bodies.indexOf(body);
      if (idx !== -1) this.bodies.splice(idx, 1);
    }

    wakeAll() {
      for (let i = 0; i < this.bodies.length; i++) {
        this.bodies[i].wake();
      }
    }

    wakeNear(x, y, radius) {
      const rSq = radius * radius;
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (b.isStatic || !b.sleeping) continue;
        const dx = b.x - x;
        const dy = b.y - y;
        if (dx * dx + dy * dy <= rSq) {
          b.wake();
        }
      }
    }

    step(dt) {
      const clampedDt = Math.min(dt, 0.033);
      if (clampedDt <= 0) return;

      const substeps = 2;
      const subDt = clampedDt / substeps;
      for (let s = 0; s < substeps; s++) {
        this.stepSub(subDt);
      }
      this.time += clampedDt;
    }

    stepSub(dt) {
      const bodies = this.bodies;
      const n = bodies.length;

      // 1. Integrate gravity into velocities
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.isStatic || b.sleeping) continue;
        b.vy += this.gravity * b.gravityScale * dt;
        if (!b.noAirDrag) {
          b.vx *= 0.999;
          b.vy *= 0.999;
          b.angVel *= 0.994;
        }
        b.updateAABB();
      }

      // 2. Broadphase & Narrowphase
      const manifolds = [];
      for (let i = 0; i < n; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const b = bodies[j];
          if (a.isStatic && b.isStatic) continue;
          if ((a.isStatic || a.sleeping) && (b.isStatic || b.sleeping)) continue;
          if (!aabbOverlap(a.aabb, b.aabb)) continue;

          let res = null;
          if (a.shape === 'circle' && b.shape === 'circle') {
            res = collideCircleCircle(a, b);
          } else if (a.shape === 'circle' && b.shape === 'box') {
            res = collideCircleBox(a, b);
            if (res) {
              // collideCircleBox returns normal from box -> circle; flip to A -> B (circle -> box)
              res.nx = -res.nx;
              res.ny = -res.ny;
            }
          } else if (a.shape === 'box' && b.shape === 'circle') {
            res = collideCircleBox(b, a);
          } else {
            res = collideBoxBox(a, b);
          }

          if (!res || res.contacts.length === 0) continue;

          // Wake sleeping body if hit by fast-moving body
          const relSpeedSq =
            (a.vx - b.vx) * (a.vx - b.vx) + (a.vy - b.vy) * (a.vy - b.vy);
          if (relSpeedSq > 1600) {
            a.wake();
            b.wake();
          }

          const restitution = Math.min(a.restitution, b.restitution);
          const friction = Math.sqrt(a.friction * b.friction);

          const contactStates = res.contacts.map((c) => ({
            x: c.x,
            y: c.y,
            pen: c.pen,
            normalImpulse: 0,
            tangentImpulse: 0,
            bias: 0
          }));

          manifolds.push({
            a,
            b,
            nx: res.nx,
            ny: res.ny,
            restitution,
            friction,
            contacts: contactStates
          });
        }
      }

      // 3. Precompute contact effective masses & restitution bias
      for (let m = 0; m < manifolds.length; m++) {
        const man = manifolds[m];
        const { a, b, nx, ny } = man;
        const tx = -ny;
        const ty = nx;

        for (let k = 0; k < man.contacts.length; k++) {
          const c = man.contacts[k];
          const rax = c.x - a.x;
          const ray = c.y - a.y;
          const rbx = c.x - b.x;
          const rby = c.y - b.y;

          const rAxN = cross2D(rax, ray, nx, ny);
          const rBxN = cross2D(rbx, rby, nx, ny);
          const kNorm =
            a.invMass +
            b.invMass +
            rAxN * rAxN * a.invInertia +
            rBxN * rBxN * b.invInertia;
          c.massNormal = kNorm > 0 ? 1 / kNorm : 0;

          const rAxT = cross2D(rax, ray, tx, ty);
          const rBxT = cross2D(rbx, rby, tx, ty);
          const kTang =
            a.invMass +
            b.invMass +
            rAxT * rAxT * a.invInertia +
            rBxT * rBxT * b.invInertia;
          c.massTangent = kTang > 0 ? 1 / kTang : 0;

          // Relative velocity at contact for restitution
          const vax = a.vx - a.angVel * ray;
          const vay = a.vy + a.angVel * rax;
          const vbx = b.vx - b.angVel * rby;
          const vby = b.vy + b.angVel * rbx;
          const vn = (vbx - vax) * nx + (vby - vay) * ny;
          const restThresh = man.restitution > 0.7 ? -30 : -70;
          c.bias = vn < restThresh ? -man.restitution * vn : 0;
        }
      }

      // 4. Sequential Impulse Velocity Iterations
      const velIters = 10;
      for (let iter = 0; iter < velIters; iter++) {
        for (let m = 0; m < manifolds.length; m++) {
          const man = manifolds[m];
          const { a, b, nx, ny, friction } = man;
          const tx = -ny;
          const ty = nx;

          for (let k = 0; k < man.contacts.length; k++) {
            const c = man.contacts[k];
            const rax = c.x - a.x;
            const ray = c.y - a.y;
            const rbx = c.x - b.x;
            const rby = c.y - b.y;

            // Normal impulse
            let vax = a.vx - a.angVel * ray;
            let vay = a.vy + a.angVel * rax;
            let vbx = b.vx - b.angVel * rby;
            let vby = b.vy + b.angVel * rbx;
            let rvx = vbx - vax;
            let rvy = vby - vay;

            const vn = rvx * nx + rvy * ny;
            let dPn = (-vn + c.bias) * c.massNormal;
            const prevPn = c.normalImpulse;
            c.normalImpulse = Math.max(prevPn + dPn, 0);
            dPn = c.normalImpulse - prevPn;

            const pnx = dPn * nx;
            const pny = dPn * ny;
            a.vx -= pnx * a.invMass;
            a.vy -= pny * a.invMass;
            a.angVel -= cross2D(rax, ray, pnx, pny) * a.invInertia;
            b.vx += pnx * b.invMass;
            b.vy += pny * b.invMass;
            b.angVel += cross2D(rbx, rby, pnx, pny) * b.invInertia;

            // Tangent (friction) impulse
            vax = a.vx - a.angVel * ray;
            vay = a.vy + a.angVel * rax;
            vbx = b.vx - b.angVel * rby;
            vby = b.vy + b.angVel * rbx;
            rvx = vbx - vax;
            rvy = vby - vay;

            const vt = rvx * tx + rvy * ty;
            let dPt = -vt * c.massTangent;
            const maxPt = friction * c.normalImpulse;
            const prevPt = c.tangentImpulse;
            c.tangentImpulse = clamp(prevPt + dPt, -maxPt, maxPt);
            dPt = c.tangentImpulse - prevPt;

            const ptx = dPt * tx;
            const pty = dPt * ty;
            a.vx -= ptx * a.invMass;
            a.vy -= pty * a.invMass;
            a.angVel -= cross2D(rax, ray, ptx, pty) * a.invInertia;
            b.vx += ptx * b.invMass;
            b.vy += pty * b.invMass;
            b.angVel += cross2D(rbx, rby, ptx, pty) * b.invInertia;
          }
        }
      }

      // 5. Integrate Positions
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.isStatic || b.sleeping) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.angVel * dt;
      }

      // 6. Direct Positional Stabilization (prevents sinking without adding bounce energy)
      const slop = 0.25;
      const percent = 0.42;
      for (let m = 0; m < manifolds.length; m++) {
        const man = manifolds[m];
        const { a, b, nx, ny } = man;
        const invMassSum = a.invMass + b.invMass;
        if (invMassSum === 0) continue;

        let maxPen = 0;
        for (let k = 0; k < man.contacts.length; k++) {
          if (man.contacts[k].pen > maxPen) maxPen = man.contacts[k].pen;
        }
        const corr = (Math.max(maxPen - slop, 0) / invMassSum) * percent;
        if (corr > 0) {
          const cx = corr * nx;
          const cy = corr * ny;
          if (!a.isStatic) {
            a.x -= cx * a.invMass;
            a.y -= cy * a.invMass;
          }
          if (!b.isStatic) {
            b.x += cx * b.invMass;
            b.y += cy * b.invMass;
          }
        }
      }

      // 7. Update AABBs & Sleep Evaluation
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (b.isStatic) continue;
        b.updateAABB();
        if (!b.canSleep || b.sleeping) continue;

        const speedSq = b.vx * b.vx + b.vy * b.vy;
        if (speedSq < 180 && Math.abs(b.angVel) < 0.22) {
          b.sleepTimer += dt;
          if (b.sleepTimer >= 0.45) {
            b.sleeping = true;
            b.vx = 0;
            b.vy = 0;
            b.angVel = 0;
          }
        } else {
          b.sleepTimer = 0;
        }
      }

      // 8. Dispatch Impact Events for gameplay damage & audio
      if (this.onImpact) {
        for (let m = 0; m < manifolds.length; m++) {
          const man = manifolds[m];
          let totalImpulse = 0;
          let sumX = 0;
          let sumY = 0;
          for (let k = 0; k < man.contacts.length; k++) {
            totalImpulse += man.contacts[k].normalImpulse;
            sumX += man.contacts[k].x;
            sumY += man.contacts[k].y;
          }
          if (totalImpulse > 20) {
            const count = man.contacts.length;
            this.onImpact(
              man.a,
              man.b,
              totalImpulse,
              sumX / count,
              sumY / count
            );
          }
        }
      }
    }
  }

  global.PhysicsWorld = PhysicsWorld;
  global.RigidBody = RigidBody;
})(window);

// The painter: terrain, buildings, colonists, raiders, weather and
// night, all drawn on one canvas. Nothing here changes the world —
// it only reads it, so a staged screenshot is the same frame the
// live game shows. Glow is a pre-rendered radial sprite, never a
// per-entity shadowBlur, so the frame stays cheap with a full colony.
import {
  MAP_H, MAP_W, PALETTE, TILE, T_FOREST, T_GRASS, T_PATH, T_ROCK,
  T_SOIL, T_WATER,
} from './config.js';
import { seasonOf, tileAt } from './world.js';
import { isNight } from './sim.js';

export const MAP_OFFSET_X = 250;
export const MAP_OFFSET_Y = 66;
export const MAP_PIXEL_W = MAP_W * TILE;
export const MAP_PIXEL_H = MAP_H * TILE;

const ROLE_COLOR = {
  farmer: '#7fb069', woodcutter: '#b08954', miner: '#8d8578',
  builder: '#d96c2c', forager: '#c98bb9', idle: '#6b7c93',
};

function makeGlowSprite() {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 120;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(60, 60, 4, 60, 60, 60);
  grad.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  grad.addColorStop(0.5, 'rgba(255, 150, 60, 0.18)');
  grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 120, 120);
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const glow = makeGlowSprite();
  const smoke = [];
  let smokeTimer = 0;

  function resize(dpr) {
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 720;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawTerrain(world, time) {
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const t = tileAt(world, x, y);
        const px = MAP_OFFSET_X + x * TILE;
        const py = MAP_OFFSET_Y + y * TILE;
        drawTile(t, px, py, time);
      }
    }
  }

  function drawTile(t, px, py, time) {
    const v = t.variant;
    if (t.terrain === T_GRASS) {
      ctx.fillStyle = v < 0.33 ? '#6da055' : v < 0.66 ? '#77aa5e' : '#679a52';
      ctx.fillRect(px, py, TILE, TILE);
      if (v > 0.8) {
        ctx.fillStyle = '#5d8f4c';
        ctx.fillRect(px + 6, py + 8, 3, 3);
        ctx.fillRect(px + 20, py + 18, 3, 3);
      }
    } else if (t.terrain === T_SOIL) {
      ctx.fillStyle = '#8a6b45';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#7a5c38';
      for (let r = 0; r < 3; r++) ctx.fillRect(px + 3, py + 6 + r * 8, TILE - 6, 2);
    } else if (t.terrain === T_PATH) {
      ctx.fillStyle = '#c9b183';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#bfa87a';
      ctx.fillRect(px + 4, py + 4, 5, 4);
      ctx.fillRect(px + 18, py + 20, 5, 4);
    } else if (t.terrain === T_FOREST) {
      ctx.fillStyle = '#6da055';
      ctx.fillRect(px, py, TILE, TILE);
      const sway = Math.sin(time * 1.2 + t.x * 1.7 + t.y) * 1.5;
      ctx.fillStyle = '#2f5d33';
      ctx.beginPath();
      ctx.arc(px + 15 + sway, py + 14, 11, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#3f7a3d';
      ctx.beginPath();
      ctx.arc(px + 13 + sway, py + 12, 8, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(px + 13, py + 20, 4, 6);
    } else if (t.terrain === T_ROCK) {
      ctx.fillStyle = '#9a938a';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#7d766c';
      ctx.beginPath();
      ctx.arc(px + 15, py + 16, 9, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#b5aea2';
      ctx.beginPath();
      ctx.arc(px + 12, py + 13, 5, 0, 6.29);
      ctx.fill();
    } else if (t.terrain === T_WATER) {
      ctx.fillStyle = '#4d7ea8';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      const wob = Math.sin(time * 2 + t.x) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 5, py + 12 + wob);
      ctx.lineTo(px + 14, py + 12 + wob);
      ctx.moveTo(px + 16, py + 20 - wob);
      ctx.lineTo(px + 25, py + 20 - wob);
      ctx.stroke();
    }
    // Farm crops grow through four visible stages on soil tiles.
    if (t.building && t.building.kind === 'farm' && t.building.done) {
      const stage = t.farmStage;
      if (stage > 0) {
        const h = [0, 7, 12, 17, 21][stage];
        const col = stage >= 4 ? '#e8b84b' : stage >= 2 ? '#5b8c4a' : '#8fc47a';
        ctx.fillStyle = col;
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(px + 5 + i * 8, py + 26 - h, 4, h);
        }
      }
    }
  }

  function drawBuilding(world, b, time) {
    const px = MAP_OFFSET_X + b.x * TILE;
    const py = MAP_OFFSET_Y + b.y * TILE;
    if (!b.done) {
      // A construction site: scaffolding and a progress bar.
      ctx.strokeStyle = '#8a6b45';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 4, py + 6, TILE - 8, TILE - 12);
      ctx.beginPath();
      ctx.moveTo(px + 4, py + 6);
      ctx.lineTo(px + TILE - 4, py + TILE - 6);
      ctx.moveTo(px + TILE - 4, py + 6);
      ctx.lineTo(px + 4, py + TILE - 6);
      ctx.stroke();
      ctx.fillStyle = '#2a2118';
      ctx.fillRect(px + 2, py + TILE - 6, TILE - 4, 4);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(px + 2, py + TILE - 6, (TILE - 4) * b.progress, 4);
      return;
    }
    switch (b.kind) {
      case 'house': {
        ctx.fillStyle = '#a9805a';
        ctx.fillRect(px + 4, py + 12, TILE - 8, TILE - 14);
        ctx.fillStyle = '#a34a2e';
        ctx.beginPath();
        ctx.moveTo(px + 2, py + 13);
        ctx.lineTo(px + 15, py + 2);
        ctx.lineTo(px + TILE - 2, py + 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5b3a22';
        ctx.fillRect(px + 12, py + 19, 6, 9);
        ctx.fillStyle = '#ffd977';
        ctx.fillRect(px + 6, py + 15, 4, 4);
        ctx.fillStyle = '#6b4a2a';
        ctx.fillRect(px + 21, py + 4, 3, 8);
        break;
      }
      case 'farm': {
        ctx.strokeStyle = '#6b4a2a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        break;
      }
      case 'lumber': {
        ctx.fillStyle = '#8a5a33';
        ctx.fillRect(px + 4, py + 16, TILE - 8, 8);
        ctx.fillStyle = '#a9805a';
        ctx.fillRect(px + 6, py + 12, TILE - 12, 5);
        ctx.fillStyle = '#5b3a22';
        ctx.beginPath();
        ctx.arc(px + 9, py + 12, 4, 0, 6.29);
        ctx.arc(px + 21, py + 12, 4, 0, 6.29);
        ctx.fill();
        break;
      }
      case 'quarry': {
        ctx.fillStyle = '#7d766c';
        ctx.fillRect(px + 4, py + 14, 9, 9);
        ctx.fillRect(px + 15, py + 10, 10, 9);
        ctx.fillRect(px + 8, py + 5, 9, 8);
        ctx.fillStyle = '#b5aea2';
        ctx.fillRect(px + 6, py + 16, 5, 3);
        break;
      }
      case 'workshop': {
        ctx.fillStyle = '#7a5c38';
        ctx.fillRect(px + 3, py + 10, TILE - 6, TILE - 12);
        ctx.fillStyle = '#5b3a22';
        ctx.beginPath();
        ctx.moveTo(px + 1, py + 11);
        ctx.lineTo(px + 15, py + 1);
        ctx.lineTo(px + TILE - 1, py + 11);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#3a3f4a';
        ctx.fillRect(px + 11, py + 17, 8, 6);
        break;
      }
      case 'granary': {
        ctx.fillStyle = '#b08954';
        ctx.fillRect(px + 6, py + 10, TILE - 12, TILE - 12);
        ctx.fillStyle = '#8a5a33';
        ctx.beginPath();
        ctx.arc(px + 15, py + 10, 9, 3.14, 0);
        ctx.fill();
        ctx.fillStyle = '#e8b84b';
        ctx.fillRect(px + 9, py + 15, 4, 4);
        ctx.fillRect(px + 17, py + 15, 4, 4);
        break;
      }
      case 'well': {
        ctx.strokeStyle = '#7d766c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px + 15, py + 17, 7, 0, 6.29);
        ctx.stroke();
        ctx.fillStyle = '#4d7ea8';
        ctx.beginPath();
        ctx.arc(px + 15, py + 17, 4, 0, 6.29);
        ctx.fill();
        ctx.fillStyle = '#a34a2e';
        ctx.fillRect(px + 5, py + 4, TILE - 10, 3);
        break;
      }
      case 'market': {
        ctx.fillStyle = '#e8e0cc';
        ctx.fillRect(px + 3, py + 14, TILE - 6, 6);
        ctx.fillStyle = '#d96c2c';
        for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 6, py + 6, 3, 8);
        ctx.fillStyle = '#f2e8d5';
        for (let i = 0; i < 3; i++) ctx.fillRect(px + 6 + i * 6, py + 6, 3, 8);
        ctx.fillStyle = '#e8b84b';
        ctx.fillRect(px + 6, py + 16, 4, 3);
        ctx.fillRect(px + 20, py + 16, 4, 3);
        break;
      }
      case 'wall': {
        ctx.fillStyle = '#8d8578';
        ctx.fillRect(px + 1, py + 6, TILE - 2, TILE - 8);
        ctx.fillStyle = '#6e675c';
        ctx.fillRect(px + 1, py + 14, TILE - 2, 2);
        ctx.fillRect(px + 1, py + 22, TILE - 2, 2);
        if (b.hp > 0 && b.maxHp > 0 && b.hp < b.maxHp) {
          ctx.fillStyle = '#b3372e';
          ctx.fillRect(px + 2, py + 2, (TILE - 4) * (b.hp / b.maxHp), 3);
        }
        break;
      }
      case 'torch': {
        ctx.fillStyle = '#5b3a22';
        ctx.fillRect(px + 13, py + 12, 4, 12);
        const flick = Math.sin(time * 9 + b.x) * 1.5;
        ctx.fillStyle = '#f5a623';
        ctx.beginPath();
        ctx.arc(px + 15, py + 9 + flick, 5, 0, 6.29);
        ctx.fill();
        ctx.fillStyle = '#ffd977';
        ctx.beginPath();
        ctx.arc(px + 15, py + 10 + flick, 2.5, 0, 6.29);
        ctx.fill();
        break;
      }
      case 'townhall': {
        ctx.fillStyle = '#a9805a';
        ctx.fillRect(px + 2, py + 8, TILE - 4, TILE - 10);
        ctx.fillStyle = '#1e3a2f';
        ctx.beginPath();
        ctx.moveTo(px, py + 9);
        ctx.lineTo(px + 15, py - 2);
        ctx.lineTo(px + TILE, py + 9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8b84b';
        ctx.beginPath();
        ctx.arc(px + 15, py + 15, 4, 0, 6.29);
        ctx.fill();
        ctx.fillStyle = '#d96c2c';
        ctx.fillRect(px + 13, py + 22, 4, 6);
        break;
      }
      default:
        break;
    }
  }

  function drawColonist(c, time) {
    const px = MAP_OFFSET_X + c.x;
    const py = MAP_OFFSET_Y + c.y;
    const bob = c.state === 'walking' ? Math.sin(c.bobPhase) * 1.5 : Math.sin(time * 2 + c.id) * 0.8;
    const col = ROLE_COLOR[c.role] || '#6b7c93';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py + 9, 7, 3, 0, 0, 6.29);
    ctx.fill();
    // Body and head.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py + 2 + bob * 0.3, 6, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(px, py - 6 + bob * 0.3, 4.5, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath();
    ctx.arc(px, py - 8 + bob * 0.3, 4.5, 3.4, 6.0);
    ctx.fill();
    // The tool swings while the colonist works.
    if (c.state === 'working' && c.swing > 0) {
      const ang = -0.9 + (1 - c.swing) * 1.6;
      ctx.save();
      ctx.translate(px + 6, py + 2);
      ctx.rotate(ang);
      ctx.strokeStyle = '#5b3a22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(8, -4);
      ctx.stroke();
      ctx.fillStyle = c.role === 'miner' ? '#9aa0a8' : '#c9c2b4';
      ctx.fillRect(6, -8, 5, 4);
      ctx.restore();
    }
    // A carried load rides on the back.
    if (c.carry > 0 && c.carryKind) {
      ctx.fillStyle = c.carryKind === 'wood' ? '#8a5a33' : c.carryKind === 'food' ? '#e8b84b' : '#8d8578';
      ctx.fillRect(px - 8, py - 2, 4, 5);
    }
    // Name and role, always legible over the map. Neighbours get
    // alternating heights so two labels never print on one line,
    // and the label is clamped inside the map.
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = `${c.name} · ${c.role}`;
    const w = ctx.measureText(label).width + 8;
    const labelY = py - 26 - (c.id % 2) * 12;
    const labelX = Math.max(MAP_OFFSET_X + w / 2, Math.min(MAP_OFFSET_X + MAP_PIXEL_W - w / 2, px));
    ctx.fillStyle = 'rgba(20, 42, 34, 0.82)';
    ctx.beginPath();
    ctx.roundRect(labelX - w / 2, labelY, w, 13, 4);
    ctx.fill();
    ctx.fillStyle = '#f2e8d5';
    ctx.fillText(label, labelX, labelY + 10);
    // A thin health bar only when hurt or hungry.
    if (c.health < 100 || c.hunger < 30) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(px - 9, py + 12, 18, 3);
      ctx.fillStyle = c.health < 50 ? '#b3372e' : '#e8b84b';
      ctx.fillRect(px - 9, py + 12, 18 * (c.health / 100), 3);
    }
  }

  function drawRaider(r, time) {
    const px = MAP_OFFSET_X + r.x;
    const py = MAP_OFFSET_Y + r.y;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py + 9, 7, 3, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#5a2e2e';
    ctx.beginPath();
    ctx.arc(px, py + 2, 6.5, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#d8cbb2';
    ctx.beginPath();
    ctx.arc(px, py - 6, 4.5, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#b3372e';
    ctx.fillRect(px - 5, py - 9, 10, 2);
    if (r.swing > 0) {
      ctx.save();
      ctx.translate(px + 6, py + 2);
      ctx.rotate(-0.8 + (1 - r.swing) * 1.4);
      ctx.strokeStyle = '#3a3f4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(9, -3);
      ctx.stroke();
      ctx.restore();
    }
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd0c8';
    ctx.fillText('RAIDER', px, py - 14);
    void time;
  }

  function drawNight(world) {
    const night = isNight(world);
    if (!night && world.hour >= 6 && world.hour < 18) return;
    let alpha = 0;
    if (world.hour >= 21 || world.hour < 5) alpha = 0.42;
    else if (world.hour >= 18) alpha = 0.22 * ((world.hour - 18) / 3);
    else if (world.hour < 6) alpha = 0.42 * (1 - (world.hour - 5) / 1);
    if (alpha <= 0) return;
    ctx.fillStyle = `rgba(23, 32, 66, ${alpha})`;
    ctx.fillRect(MAP_OFFSET_X, MAP_OFFSET_Y, MAP_PIXEL_W, MAP_PIXEL_H);
    // Torchlight cuts holes in the dark.
    ctx.globalCompositeOperation = 'lighter';
    for (const b of world.buildings) {
      if (b.kind === 'torch' && b.done) {
        const px = MAP_OFFSET_X + b.x * TILE + 15 - 60;
        const py = MAP_OFFSET_Y + b.y * TILE + 15 - 60;
        ctx.drawImage(glow, px, py);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawWeather(world, dt, time) {
    if (world.weather === 'storm') {
      ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 40; i++) {
        const x = MAP_OFFSET_X + ((i * 67 + time * 220) % MAP_PIXEL_W);
        const y = MAP_OFFSET_Y + ((i * 43 + time * 320) % MAP_PIXEL_H);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 10);
        ctx.stroke();
      }
    }
    if (world.weather === 'blizzard' || seasonOf(world) === 'Winter') {
      // Winter lays a pale sheet over the whole valley.
      ctx.fillStyle = 'rgba(235, 242, 248, 0.18)';
      ctx.fillRect(MAP_OFFSET_X, MAP_OFFSET_Y, MAP_PIXEL_W, MAP_PIXEL_H);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 70; i++) {
        const x = MAP_OFFSET_X + ((i * 91 + time * 24) % MAP_PIXEL_W);
        const y = MAP_OFFSET_Y + ((i * 57 + time * 40) % MAP_PIXEL_H);
        ctx.fillRect(x, y, 2, 2);
      }
    }
    void dt;
  }

  function drawSmoke(world, dt) {
    smokeTimer += dt;
    if (smokeTimer > 0.5) {
      smokeTimer = 0;
      for (const b of world.buildings) {
        if ((b.kind === 'house' || b.kind === 'townhall') && b.done) {
          smoke.push({
            x: MAP_OFFSET_X + b.x * TILE + 22, y: MAP_OFFSET_Y + b.y * TILE + 2,
            life: 0, max: 2.2,
          });
        }
      }
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i];
      s.life += dt;
      if (s.life > s.max) { smoke.splice(i, 1); continue; }
      const p = s.life / s.max;
      ctx.fillStyle = `rgba(220, 220, 220, ${0.35 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(s.x + p * 8, s.y - p * 22, 2 + p * 4, 0, 6.29);
      ctx.fill();
    }
  }

  function drawGhost(world, ghost) {
    if (!ghost) return;
    const px = MAP_OFFSET_X + ghost.x * TILE;
    const py = MAP_OFFSET_Y + ghost.y * TILE;
    ctx.fillStyle = ghost.ok ? 'rgba(91, 140, 74, 0.45)' : 'rgba(179, 55, 46, 0.45)';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = ghost.ok ? '#5b8c4a' : '#b3372e';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    if (!ghost.ok && ghost.why) {
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b3372e';
      ctx.fillText(ghost.why, px + TILE / 2, py - 6);
    }
  }

  function drawTrader(world) {
    if (!world.traderHere) return;
    const px = MAP_OFFSET_X + 12 * TILE + 15;
    const py = MAP_OFFSET_Y + 17 * TILE + 15;
    ctx.fillStyle = '#7a4a8a';
    ctx.beginPath();
    ctx.arc(px, py + 2, 7, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(px, py - 6, 5, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#e8b84b';
    ctx.beginPath();
    ctx.arc(px, py - 10, 5, 3.14, 0);
    ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e8d5';
    ctx.fillText('Trader Orin', px, py - 16);
  }

  return {
    resize,
    render(world, ghost, dt, time) {
      ctx.clearRect(0, 0, canvas.clientWidth || 1280, canvas.clientHeight || 720);
      // Map frame.
      ctx.fillStyle = PALETTE.pineDark;
      ctx.fillRect(MAP_OFFSET_X - 6, MAP_OFFSET_Y - 6, MAP_PIXEL_W + 12, MAP_PIXEL_H + 12);
      drawTerrain(world, time);
      for (const b of world.buildings) drawBuilding(world, b, time);
      drawTrader(world);
      const bodies = [];
      for (const c of world.colonists) if (c.alive) bodies.push({ y: c.y, draw: () => drawColonist(c, time) });
      for (const r of world.raiders) if (r.alive) bodies.push({ y: r.y, draw: () => drawRaider(r, time) });
      bodies.sort((a, b) => a.y - b.y);
      for (const b of bodies) b.draw();
      drawNight(world);
      drawWeather(world, dt, time);
      drawSmoke(world, dt);
      drawGhost(world, ghost);
      // Map border.
      ctx.strokeStyle = PALETTE.parchment;
      ctx.lineWidth = 2;
      ctx.strokeRect(MAP_OFFSET_X - 6, MAP_OFFSET_Y - 6, MAP_PIXEL_W + 12, MAP_PIXEL_H + 12);
    },
  };
}

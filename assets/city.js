/*
  Palette, and the random numbers the city is built from
  planCity: the buildings and windows of the three layers
  drawSky, drawBuildings, lightWindows, drawHaze, drawTrack, drawTrain, drawQuay: the skyline
  drawTrainInWater: the train's lights, for the reflection
*/

const CITY = {
  night: '#12151e', haze: '#a5bac6',
  amber: '#fec08d', paper: '#fce0b7', rose: '#fc849c', aqua: '#97eaf0',
};

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const alpha = (hex, opacity) => `rgba(${rgb(hex).join(',')},${opacity})`;

/** A function that returns the next number of a fixed series, from 0 to 1. */
const randomSeries = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (list, random) => list[Math.floor(random() * list.length)];


/* Buildings */

const LAYERS = [
  {
    name: 'far', seed: 91, widths: [34, 74], heights: [.34, .8], gap: [.86, .2],
    face: '#2c3560', foot: '#6b4470', shine: .12,
    paneSize: .6, paneLight: .55, litShare: .5,
    edgeShare: .16, edgeWidth: 1.2, stripShare: .22, stripWidth: 1.4, stripLight: .6,
    crowns: ['setback', 'mast', 'slant', 'flat', 'notch', 'mast'],
  },
  {
    name: 'mid', seed: 4407, widths: [52, 100], heights: [.4, 1.08], gap: [.9, .5],
    face: '#1b2546', foot: '#43345c', shine: .2,
    paneSize: .86, paneLight: .85, litShare: .56,
    edgeShare: .42, edgeWidth: 2, stripShare: .42, stripWidth: 2.2, stripLight: .9,
    crowns: ['setback', 'mast', 'slant', 'arch', 'notch', 'setback'],
  },
  {
    name: 'near', seed: 733, widths: [70, 128], heights: [.16, .62], gap: [1.02, 1.1],
    face: '#11162a', foot: '#1d1c33', shine: .2,
    paneSize: 1, paneLight: 1, litShare: .5,
    edgeShare: .4, edgeWidth: 2, stripShare: .2, stripWidth: 2.2, stripLight: .9,
    crowns: ['notch', 'flat', 'slant', 'setback', 'flat'],
  },
];

/** Window width, window height, gap across, gap up. */
const PANES = {
  grid: [4, 5, 4, 6],
  bands: [18, 2.6, 3, 5.4],
  strips: [2.6, 13, 6, 3],
  pairs: [3.2, 6, 3, 7],
  panes: [8, 8, 5, 8],
};
const PATTERNS = ['grid', 'bands', 'strips', 'pairs', 'panes', 'grid'];
const WINDOW_HUES = [CITY.amber, CITY.amber, CITY.paper, CITY.amber, CITY.aqua, CITY.paper, CITY.rose];
const EDGE_HUES = [CITY.rose, CITY.aqua, CITY.amber];
const STRIP_HUES = [CITY.aqua, CITY.rose, CITY.aqua, CITY.amber];

/** Place across the width, spread and height of each peak of the skyline. */
const PEAKS = [[.12, .13, .75], [.34, .09, .5], [.6, .12, .9], [.85, .13, 1]];
const skylineAt = (across) => {
  const peaks = PEAKS.map(([centre, spread, height]) => height * Math.exp(-(((across - centre) / spread) ** 2)));
  return Math.min(1, .16 + Math.max(0, ...peaks));
};

/**
 * The layers, back to front, each with its buildings.
 * composed: the ground height the buildings are chosen for. ground: the height they are stretched to.
 */
function planCity(width, scale, composed, ground) {
  return LAYERS.map((layer) => {
    const random = randomSeries(layer.seed);
    const buildings = [];
    let x = -20 * random() - 10;
    while (x < width + 10) {
      const w = (layer.widths[0] + (layer.widths[1] - layer.widths[0]) * random()) * scale;
      const peak = skylineAt((x + w / 2) / width);
      const [lowest, highest] = layer.heights;
      const building = {
        x,
        w,
        h: composed * Math.min(.97, lowest + (highest - lowest) * peak * (.62 + .46 * random())),
        crown: pick(layer.crowns, random),
        pattern: pick(PATTERNS, random),
        hue: pick(WINDOW_HUES, random),
        edge: random() < layer.edgeShare ? pick(EDGE_HUES, random) : null,
        side: layer.name === 'far' ? 0 : .16 + random() * .1,
        start: random() * .9,
        lean: random() < .5 ? -1 : 1,
        strip: random() < layer.stripShare ? pick(STRIP_HUES, random) : null,
      };
      random(); // Tomo approved this skyline in design round 4: one call fewer reshuffles every building.
      building.windows = planWindows(building, layer, random, scale);
      if (Math.abs(ground - composed) >= 1) {
        building.h *= ground / composed;
        const ownRandom = randomSeries(layer.seed * 7919 + buildings.length * 104729);
        building.windows = planWindows(building, layer, ownRandom, scale);
      }
      buildings.push(building);
      x += w * (layer.gap[0] + random() * layer.gap[1]);
    }
    return { ...layer, buildings };
  });
}

function planWindows(building, layer, random, scale) {
  const size = Math.max(.72, scale) * layer.paneSize;
  const [w, h, gapAcross, gapUp] = PANES[building.pattern].map((length) => length * size);
  const slope = hasSlopedRoof(building) ? .34 : 0;
  const windows = [];
  for (const tier of tiersOf(building)) {
    const inner = tier.w * (1 - building.side) - 10 * size;
    const columns = Math.max(1, Math.floor((inner + gapAcross) / (w + gapAcross)));
    const left = tier.x + 5 * size + (inner - (columns * (w + gapAcross) - gapAcross)) / 2;
    const rows = Math.floor((tier.top - 12 * size - tier.w * slope) / (h + gapUp));
    for (let row = 0; row < rows; row++) {
      const floor = random();
      const floorLight = floor < .16 ? .12 : floor > .86 ? 1.6 : 1;
      for (let column = 0; column < columns; column++) {
        if (building.pattern === 'pairs' && column % 3 === 2) continue;
        windows.push({
          x: left + column * (w + gapAcross),
          up: row * (h + gapUp) + gapUp + h,
          w,
          h,
          lit: random() < layer.litShare * floorLight,
          hue: random() < .86 ? building.hue : pick(WINDOW_HUES, random),
          light: (.45 + random() * .55) * layer.paneLight,
          litAt: random() < .3 ? 0 : building.start + (row / rows) * .55 + random() * .35,
        });
      }
    }
  }
  return windows;
}

const hasSlopedRoof = ({ crown }) => ['slant', 'arch'].includes(crown);

function tiersOf({ x, w, h, crown }) {
  if (crown === 'setback') {
    return [
      { x, w, top: h * .68 },
      { x: x + w * .14, w: w * .72, top: h * .88 },
      { x: x + w * .3, w: w * .4, top: h },
    ];
  }
  if (crown === 'notch') return [{ x, w: w * .56, top: h }, { x: x + w * .56, w: w * .44, top: h * .84 }];
  return [{ x, w, top: h }];
}

/** The y of a slanted or arched roof at its left and right ends. */
function roofEnds({ w, h, crown, lean }, ground) {
  const low = ground - h + w * .34;
  const high = ground - h;
  if (crown === 'arch') return [low, low];
  return lean < 0 ? [low, high] : [high, low];
}

function traceRoof(context, building, ground) {
  const { x, w, h, crown } = building;
  const right = roofEnds(building, ground)[1];
  const top = ground - h - w * .1;
  if (crown === 'arch') context.bezierCurveTo(x, top, x + w, top, x + w, right);
  else context.lineTo(x + w, right);
}

function traceBuilding(context, building, ground) {
  const { x, w } = building;
  context.beginPath();
  if (hasSlopedRoof(building)) {
    context.moveTo(x, ground);
    context.lineTo(x, roofEnds(building, ground)[0]);
    traceRoof(context, building, ground);
    context.lineTo(x + w, ground);
  } else {
    for (const tier of tiersOf(building)) context.rect(tier.x, ground - tier.top, tier.w, tier.top);
  }
}

function drawBuildings(context, layer, ground) {
  for (const building of layer.buildings) {
    if (building.crown === 'mast') drawMast(context, layer, building, ground);
    drawFace(context, layer, building, ground);
    if (building.strip) drawStrip(context, layer, building, ground);
    if (building.edge && building.crown !== 'mast') drawEdge(context, layer, building, ground);
  }
}

function drawMast(context, layer, { x, w, h }, ground) {
  const roof = ground - h;
  context.fillStyle = layer.face;
  context.fillRect(x + w * .34, roof - 7, w * .3, 8);
  context.fillRect(x + w * .48, roof - w * .5, 1.6, w * .5);
  context.fillStyle = CITY.rose;
  context.beginPath();
  context.arc(x + w * .48 + .8, roof - w * .5, 1.8, 0, 7);
  context.fill();
}

function drawFace(context, layer, building, ground) {
  const face = context.createLinearGradient(0, ground - building.h, 0, ground);
  face.addColorStop(0, layer.face);
  face.addColorStop(1, layer.foot);
  traceBuilding(context, building, ground);
  context.fillStyle = face;
  context.fill();

  context.save();
  context.clip();
  for (const { x, w, top } of tiersOf(building)) {
    if (building.side) {
      context.fillStyle = alpha('#05070d', .42);
      context.fillRect(x + w * (1 - building.side), ground - top - 2, w * building.side + 1, top + 2);
    }
    context.fillStyle = alpha(CITY.haze, layer.shine);
    context.fillRect(x, ground - top, 1, top);
  }
  context.fillStyle = alpha(CITY.haze, .055);
  for (const pane of building.windows) context.fillRect(pane.x, ground - pane.up, pane.w, pane.h);
  context.restore();
}

function drawStrip(context, layer, building, ground) {
  const tier = tiersOf(building).at(-1);
  const x = tier.x + tier.w * (building.lean < 0 ? .03 : .97 - building.side);
  const belowRoof = hasSlopedRoof(building) ? building.w * .36 : 6;
  context.save();
  context.globalAlpha = layer.stripLight;
  setNeon(context, building.strip, layer.stripWidth, 10);
  context.beginPath();
  context.moveTo(x, ground - tier.top + belowRoof);
  context.lineTo(x, ground - tier.top * .34);
  context.stroke();
  context.restore();
}

function drawEdge(context, layer, building, ground) {
  context.save();
  setNeon(context, building.edge, layer.edgeWidth, 9);
  context.beginPath();
  if (hasSlopedRoof(building)) {
    context.moveTo(building.x, roofEnds(building, ground)[0]);
    traceRoof(context, building, ground);
  } else {
    tiersOf(building).forEach((tier, index, tiers) => {
      const y = ground - tier.top + 1;
      const right = tier.x + tier.w;
      const above = building.crown === 'setback' && tiers[index + 1];
      context.moveTo(tier.x, y);
      context.lineTo(above ? above.x : right, y);
      if (above) {
        context.moveTo(above.x + above.w, y);
        context.lineTo(right, y);
      }
    });
  }
  context.stroke();
  context.restore();
}

function setNeon(context, hue, width, glow) {
  context.strokeStyle = context.shadowColor = hue;
  context.lineWidth = width;
  context.shadowBlur = glow;
}

/** Lights the windows whose time is after `from`, up to and including `to`, in seconds. */
function lightWindows(context, layer, ground, from, to) {
  for (const building of layer.buildings) {
    context.save();
    traceBuilding(context, building, ground);
    context.clip();
    for (const pane of building.windows) {
      if (!pane.lit || pane.litAt <= from || pane.litAt > to) continue;
      context.fillStyle = alpha(pane.hue, pane.light);
      context.fillRect(pane.x, ground - pane.up, pane.w, pane.h);
    }
    context.restore();
  }
}


/* Sky, haze and quay */

function drawSky(context, width, height, ground) {
  const sky = context.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, CITY.night);
  sky.addColorStop(.5, '#192236');
  sky.addColorStop(1, '#6b4470');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
}

function drawHaze(context, width, ground, opacity) {
  const top = ground * .5;
  const haze = context.createLinearGradient(0, top, 0, ground);
  haze.addColorStop(0, alpha('#b2458a', 0));
  haze.addColorStop(1, alpha('#b2458a', opacity));
  context.fillStyle = haze;
  context.fillRect(0, top, width, ground - top);
}

function drawQuay(context, width, height, top, scale) {
  const random = randomSeries(58);
  const wall = '#0f121a';
  for (let x = -30; x < width;) {
    const w = (90 + random() * 170) * scale;
    const roof = top - (4 + random() * 13) * scale;
    context.fillStyle = wall;
    context.fillRect(x, roof, w, top - roof + 2);
    context.fillStyle = alpha(CITY.haze, .22);
    context.fillRect(x, roof, w, 1);
    x += w + (random() < .4 ? 26 * scale : 0);
  }
  const front = context.createLinearGradient(0, top, 0, height);
  front.addColorStop(0, wall);
  front.addColorStop(1, CITY.night);
  context.fillStyle = front;
  context.fillRect(0, top, width, height - top);
  context.fillStyle = '#232b41';
  context.fillRect(0, height - 4, width, 1.5);
  context.fillStyle = CITY.amber;
  for (let x = 18 * scale; x < width; x += 46 * scale) context.fillRect(x, height - 6.5, 3, 3);
}


/* Train */

const TRAIN_SECONDS = .8;
const TRAIN_HUES = [CITY.paper, CITY.amber, CITY.paper, CITY.aqua, CITY.paper, CITY.amber, CITY.rose];

/** Where the train is, in seconds after it sets off, or null when it isn't in the scene. */
function trainAt(seconds, width, scale) {
  if (seconds <= 0 || seconds >= TRAIN_SECONDS) return null;
  const length = 520 * scale;
  const tail = 620 * scale;
  const progress = seconds / TRAIN_SECONDS;
  const head = -40 + (width + length + tail + 80) * progress;
  const lights = [];
  for (let x = head - length + 6 * scale; x < head - 16 * scale; x += 21 * scale) {
    lights.push({ x, hue: TRAIN_HUES[lights.length % TRAIN_HUES.length] });
  }
  return { end: head - length, length, tail, lights, light: Math.min(1, progress * 8, (1 - progress) * 5) };
}

function drawTrack(context, width, y, ground, scale) {
  context.fillStyle = '#10141f';
  for (let x = 40 * scale; x < width; x += 132 * scale) context.fillRect(x, y, 6 * scale, ground - y);
  context.fillRect(0, y, width, 5 * scale);
  context.fillStyle = alpha(CITY.haze, .35);
  context.fillRect(0, y, width, 1);
}

function drawTrain(context, train, y, scale) {
  if (!train) return;
  const height = 12 * scale;
  context.save();
  context.globalAlpha = train.light;
  drawTrail(context, train, y - height * .62, 2.4 * scale, .75);
  context.fillStyle = '#39456b';
  context.beginPath();
  context.roundRect(train.end, y - height - 3 * scale, train.length, height + 3 * scale, 4 * scale);
  context.fill();
  for (const { x, hue } of train.lights) {
    context.fillStyle = hue;
    context.fillRect(x, y - height, 18 * scale, 7 * scale);
  }
  context.restore();
}

/** waterline: its y in the mirrored scene. depth: how far down the lights reach. */
function drawTrainInWater(context, train, waterline, depth, scale) {
  if (!train) return;
  context.save();
  context.globalAlpha = train.light;
  drawTrail(context, train, waterline - depth * .34, depth * .05, .4);
  train.lights.forEach(({ x, hue }, index) => {
    const reach = depth * (.8 + .2 * Math.sin(index * 2.4));
    context.globalAlpha = train.light * Math.min(1, (index + 1) / 6, (train.lights.length - index) / 4);
    for (const [left, width, shine, tint] of [[0, 21, .34, CITY.amber], [5, 11, .55, hue]]) {
      const glow = context.createLinearGradient(0, waterline, 0, waterline - reach);
      glow.addColorStop(0, alpha(tint, .05));
      glow.addColorStop(.35, alpha(tint, shine));
      glow.addColorStop(1, alpha(tint, 0));
      context.fillStyle = glow;
      context.fillRect(x + left * scale, waterline - reach, width * scale, reach);
    }
  });
  context.restore();
}

function drawTrail(context, { end, tail }, y, height, opacity) {
  const trail = context.createLinearGradient(end - tail, 0, end, 0);
  trail.addColorStop(0, alpha(CITY.rose, 0));
  trail.addColorStop(1, alpha(CITY.rose, opacity));
  context.fillStyle = trail;
  context.fillRect(end - tail, y, tail, height);
}

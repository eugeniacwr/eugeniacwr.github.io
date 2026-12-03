/*
  HeroScene: the skyline, its reflection and the opening
  CanvasWater: the simpler water
  dismissPrompt: when "Get to know me" leaves
*/

const OPENING = { windowsAt: .05, trainAt: .12, ends: 1.9 };
const REFLECTION = {
  reach: 1.45,
  trainDepth: .62,
  halvings: 3,
  signLights: [CITY.rose, '#ffc493'],
  signBlur: .36,
  signCoats: 4,
};
const SWELLS = { count: 30, speed: .8, shadows: [[18, .16], [11, .16], [5, .14]] };
const STILL_WATER_SECONDS = 2;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pageSeconds = () => performance.now() / 1000;

function newContext(width, height, dpr = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const context = canvas.getContext('2d');
  context.scale(dpr, dpr);
  return context;
}


class HeroScene {
  constructor(hero) {
    this.hero = hero;
    this.name = hero.querySelector('.hero-name');
    this.skyline = hero.querySelector('.skyline');
    this.fallback = new CanvasWater(hero.querySelector('.water'));
    this.water = this.fallback;
    this.startedAt = Infinity;
    this.onScreen = true;
  }

  start() {
    this.rebuild();
    this.playOpening();
    if (!reducedMotion.matches) this.useGpuWater();

    const signFont = document.fonts.load(getComputedStyle(this.name).font);
    Promise.allSettled([signFont]).then(() => this.rebuild());
    reducedMotion.addEventListener('change', () => this.rebuild());
    new ResizeObserver(() => {
      const { clientWidth, clientHeight } = this.skyline;
      if (clientWidth !== this.layout.width || clientHeight !== this.layout.height) this.rebuild();
    }).observe(this.skyline);
    new IntersectionObserver((entries) => {
      this.onScreen = entries.at(-1).isIntersecting;
      this.requestFrame();
    }).observe(this.hero);
  }

  playOpening() {
    const nameIsDark = this.name.getAnimations({ subtree: true }).length > 0;
    if (nameIsDark) {
      this.hero.dataset.opening = '';
      for (const animation of this.hero.getAnimations({ subtree: true })) animation.currentTime = 0;
    }
    this.startedAt = pageSeconds();
  }

  async useGpuWater() {
    try {
      const water = await GpuWater.open(this.hero.querySelector('.water-gpu'));
      water.reflect(this.picture.canvas, this.layout);
      water.draw(pageSeconds());
      this.water = water;
      this.hero.dataset.water = 'gpu';
      await water.lost;
    } catch (error) {
      console.info('The hero uses its simpler water:', error.message);
    }
    this.water = this.fallback;
    this.water.reflect(this.picture.canvas, this.layout);
    delete this.hero.dataset.water;
  }

  rebuild() {
    const hiddenForPrint = this.skyline.clientWidth === 0;
    if (hiddenForPrint) return;
    this.layout = this.measure();
    const { width, height, dpr, scale, ground } = this.layout;
    const composed = width <= 1120 ? Math.max(286, width * .4) : Math.min(width * .298, 480);

    this.layers = planCity(width, scale, Math.round(composed) - (height - ground), ground);
    for (const layer of this.layers) {
      layer.context = newContext(width, height, dpr);
      if (layer.name === 'far') drawSky(layer.context, width, height, ground);
      drawBuildings(layer.context, layer, ground);
    }
    this.signs = this.measureSigns();
    this.halves = Array.from({ length: REFLECTION.halvings }, (_, index) => {
      const size = 2 ** (index + 1);
      return newContext(width / size, height / size);
    });
    this.picture = newContext(width, height);
    this.pictureTime = -1;
    this.skyline.width = Math.round(width * dpr);
    this.skyline.height = Math.round(height * dpr);

    this.draw();
    this.requestFrame();
  }

  measure() {
    const { clientWidth: width, clientHeight: height } = this.skyline;
    const waterHeight = this.fallback.canvas.clientHeight;
    const scale = Math.max(.6, Math.min(1.15, width / 1440));
    const ledge = this.name.offsetTop - 12 * scale;
    return {
      width,
      height,
      waterHeight,
      dpr: Math.min(2, devicePixelRatio),
      scale,
      ledge,
      ground: Math.min(height, ledge + 30 * scale),
      reflected: Math.min(1, waterHeight * REFLECTION.reach / height),
    };
  }

  measureSigns() {
    const { width, height } = this.layout;
    return [...this.name.querySelectorAll('.sign')].map((letters, index) => {
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(letters);
      const glow = newContext(width, height);
      glow.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      glow.fillStyle = glow.shadowColor = REFLECTION.signLights[index];
      glow.shadowBlur = REFLECTION.signBlur * parseFloat(fontSize);

      const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = glow.measureText(letters.textContent);
      const x = this.name.offsetLeft + letters.offsetLeft;
      const y = this.name.offsetTop + letters.offsetTop + (letters.offsetHeight + ascent - descent) / 2;
      const outOfSight = 2 * width;
      glow.shadowOffsetX = outOfSight;
      for (let coat = 0; coat < REFLECTION.signCoats; coat++) {
        glow.fillText(letters.textContent, x - outOfSight, y);
      }
      return { letters, glow };
    });
  }

  requestFrame() {
    if (this.frame || !this.onScreen || reducedMotion.matches) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.requestFrame();
      this.draw();
    });
  }

  draw() {
    const seconds = reducedMotion.matches ? Infinity : pageSeconds() - this.startedAt;
    const brightness = this.signs.map(({ letters }) => {
      return Number(getComputedStyle(letters).getPropertyValue('--lit') || 1);
    });
    const flickered = String(brightness) !== String(this.brightness);
    if (flickered || this.pictureTime < OPENING.ends) {
      const train = trainAt(seconds - OPENING.trainAt, this.layout.width, this.layout.scale);
      this.drawSkyline(seconds, train);
      this.drawPicture(train, brightness);
      this.water.reflect(this.picture.canvas, this.layout);
      this.brightness = brightness;
      this.pictureTime = seconds;
    }
    this.water.draw(reducedMotion.matches ? STILL_WATER_SECONDS : pageSeconds());
  }

  drawSkyline(seconds, train) {
    const { width, height, dpr, scale, ledge, ground } = this.layout;
    const context = this.skyline.getContext('2d');
    const trackTop = ground - 84 * scale;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const layer of this.layers) {
      const { windowsAt } = OPENING;
      lightWindows(layer.context, layer, ground, this.pictureTime - windowsAt, seconds - windowsAt);
      if (layer.name === 'near') {
        drawTrack(context, width, trackTop, ground, scale);
        drawTrain(context, train, trackTop, scale);
      }
      context.drawImage(layer.context.canvas, 0, 0, width, height);
      if (layer.name !== 'near') drawHaze(context, width, ground, layer.name === 'far' ? .3 : .2);
    }
    drawQuay(context, width, height, ledge, scale);
  }

  drawPicture(train, brightness) {
    const { width, height, scale, reflected } = this.layout;
    let source = this.skyline;
    for (const context of [...this.halves, ...this.halves.slice(0, -1).reverse(), this.picture]) {
      const { canvas } = context;
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      source = canvas;
    }
    drawTrainInWater(this.picture, train, height, REFLECTION.trainDepth * reflected * height, scale);
    this.signs.forEach(({ glow }, index) => {
      this.picture.globalAlpha = brightness[index];
      this.picture.drawImage(glow.canvas, 0, 0, width, height);
    });
    this.picture.globalAlpha = 1;
  }
}


class CanvasWater {
  constructor(canvas) {
    this.canvas = canvas;
  }

  reflect(picture, layout) {
    this.picture = picture;
    if (layout === this.layout) return;
    this.layout = layout;
    this.canvas.width = layout.width;
    this.canvas.height = layout.waterHeight;
  }

  draw(seconds) {
    const context = this.canvas.getContext('2d');
    context.fillStyle = CITY.night;
    context.fillRect(0, 0, this.layout.width, this.layout.waterHeight);
    this.drawReflection(context, seconds);
    this.drawLights(context, seconds);
    this.drawSwells(context, seconds);
  }

  drawReflection(context, seconds) {
    const { width, height, waterHeight, reflected } = this.layout;
    for (let y = 0; y < waterHeight; y += 2) {
      const depth = y / waterHeight;
      const row = 1 / (depth + .16);
      const slow = Math.sin(row * 13 + seconds * 1.15);
      const quick = Math.sin(row * 29 - seconds * 1.7);
      const fine = Math.sin(depth * 70 - seconds * 2.1 + slow);
      const across = (slow * .5 + quick * .35 + fine * .45) * (1 + 10 * depth);
      const up = (fine * .6 + quick * .4) * (1 + 3 * depth);
      const from = height - depth * reflected * height - 3 + up;
      context.globalAlpha = .92 * (1 - Math.min(1, Math.max(0, (depth - .3) / .68)) ** 1.5);
      context.drawImage(this.picture, 0, Math.max(0, Math.min(height - 3, from)), width, 3, across - 16, y, width + 32, 2);
    }
  }

  drawLights(context, seconds) {
    const { width, waterHeight, ledge } = this.layout;
    context.globalCompositeOperation = 'lighter';
    for (let y = 0; y < waterHeight; y += 2) {
      const depth = y / waterHeight;
      const across = Math.sin(13 / (depth + .16) + seconds * 1.15) * (2 + 8 * depth);
      context.globalAlpha = .5 * (1 - depth) ** .8;
      context.drawImage(this.picture, 0, ledge * (.97 - depth * .8), width, 6, across - 12, y, width + 24, 2);
    }
    context.globalCompositeOperation = 'source-over';
  }

  drawSwells(context, seconds) {
    const { width, waterHeight } = this.layout;
    const turn = 2 * Math.PI;
    const bend = (x) => Math.sin(x * 4.2 + seconds * .4) * 1.1 + Math.sin(x * 9.7 - seconds * .3) * .6 + x * 1.4;
    context.strokeStyle = CITY.night;
    for (let swell = -2; swell < SWELLS.count / 6; swell++) {
      const phase = swell * turn + (seconds * SWELLS.speed) % turn;
      context.beginPath();
      for (let x = -20; x <= width + 40; x += 20) {
        context.lineTo(x, waterHeight * (phase - bend(x / 900)) / SWELLS.count);
      }
      for (const [thickness, opacity] of SWELLS.shadows) {
        context.globalAlpha = opacity;
        context.lineWidth = thickness * waterHeight / 153;
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  }
}


function dismissPrompt(hero) {
  const prompt = hero.querySelector('.hero-prompt');
  const leave = () => { prompt.dataset.gone = ''; };
  prompt.addEventListener('click', leave);
  new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting) leave();
  }, { rootMargin: '-60% 0px 0px' }).observe(hero);
}


dismissPrompt(document.querySelector('.hero'));
new HeroScene(document.querySelector('.hero')).start();

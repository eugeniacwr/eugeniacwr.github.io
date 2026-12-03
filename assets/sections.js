/*
  FX: times in seconds, distances in px
  animateSections, playInView: the [data-fx] elements' animations
  holdFx, playFx, endFx: first frame, animation, final state
  takeDrawingTurn: seconds until the next "Outside work" drawing may start
  playRipple, addRippleFilter, setRipple: the About heading
*/

const FX = {
  delayInGroup: { sign: 0.2, row: 0.1, skills: 0.24 },
  longestGroupDelay: 0.5,
  drawings: ['beat', 'keys', 'trail', 'dive', 'golf', 'archery'],
  delayBetweenDrawings: 0.2,
  longestAnimation: 1.4,
  ripple: { seconds: 0.95, reach: 30 },
  startAboveBottom: { share: 0.12, atMost: 200 },
};

let nextDrawingAt = 0;

function animateSections() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const { share, atMost } = FX.startAboveBottom;
  const startLine = Math.round(Math.min(innerHeight * share, atMost));
  playInView(document.querySelectorAll('[data-fx=sign]'), 0);
  playInView(document.querySelectorAll('[data-fx]:not([data-fx=sign])'), startLine);

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    const target = link && document.getElementById(link.hash.slice(1));
    const waiting = target?.closest('section')?.querySelectorAll('[data-fx-on=wait]') ?? [];
    for (const element of waiting) element.dataset.fxJump = '';
  });
}

function playInView(elements, startLine) {
  const observer = new IntersectionObserver((entries) => {
    const inView = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target);
    for (const element of inView) observer.unobserve(element);
    playFx(inView);
  }, { rootMargin: `0px 0px -${startLine}px`, threshold: 0.01 });

  const firstLook = new IntersectionObserver((entries) => {
    firstLook.disconnect();
    for (const { target, boundingClientRect } of entries) {
      if (boundingClientRect.top < innerHeight) continue;
      holdFx(target);
      observer.observe(target);
    }
  });
  for (const element of elements) firstLook.observe(element);
}

function holdFx(element) {
  element.dataset.fxOn = 'wait';
  if (element.dataset.fx === 'ripple') {
    addRippleFilter();
    setRipple(0);
  }
}

function playFx(group) {
  let groupDelay = 0;
  for (const element of group) {
    const kind = element.dataset.fx;
    const delay = FX.drawings.includes(kind) ? takeDrawingTurn() : Math.min(groupDelay, FX.longestGroupDelay);
    groupDelay += FX.delayInGroup[kind] ?? 0;
    element.style.setProperty('--d', `${delay.toFixed(2)}s`);
    element.dataset.fxOn = 'play';
    if (kind === 'ripple') playRipple(element);
    else setTimeout(endFx, (delay + FX.longestAnimation) * 1000, element);
  }
}

function endFx(element) {
  element.style.removeProperty('--d');
  delete element.dataset.fxOn;
  delete element.dataset.fxJump;
}

function takeDrawingTurn() {
  const now = performance.now() / 1000;
  const start = Math.max(now, nextDrawingAt);
  nextDrawingAt = start + FX.delayBetweenDrawings;
  return start - now;
}

function playRipple(heading) {
  const start = performance.now();
  requestAnimationFrame(function draw(now) {
    const progress = Math.max(0, (now - start) / 1000 / FX.ripple.seconds);
    setRipple(progress);
    if (progress < 1) requestAnimationFrame(draw);
    else endFx(heading);
  });
}

function addRippleFilter() {
  document.body.insertAdjacentHTML('beforeend', `
    <svg aria-hidden="true" width="0" height="0" style="position: absolute">
      <filter id="night-ripple" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" numOctaves="1" seed="4"/>
        <feColorMatrix values="1 0 0 0 0  0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 1" result="sideways"/>
        <feDisplacementMap in="SourceGraphic" in2="sideways" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </svg>`);
}

function setRipple(progress) {
  const left = (1 - Math.min(1, progress)) ** 2;
  const filter = document.getElementById('night-ripple');
  filter.querySelector('feTurbulence').setAttribute('baseFrequency', `0.004 ${0.06 + 0.04 * left}`);
  filter.querySelector('feDisplacementMap').setAttribute('scale', FX.ripple.reach * left);
}

animateSections();

'use strict';

const EMAIL = 'AnonbysDetailing@gmail.com';
const FORM_ENDPOINT = `https://formsubmit.co/ajax/${EMAIL}`;
const SEND_TIMEOUT_MS = 20000;
const OUTSIDE = ['Paint', 'Headlights', 'Windows', 'Wheels and tires'];
const INSIDE = ['Dash and console', 'Front seats', 'Back seats', 'Floors and mats', 'Doors and trim'];

const $ = (id) => document.getElementById(id);
const form = $('quote');
const isCalm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- menu: one button that turns into its own X ---------- */
const root = document.documentElement;
const menu = $('menu');
const burger = $('burger');
const isMenuOpen = () => root.classList.contains('menu-open');
function setMenu(isOpen) {
  root.classList.toggle('menu-open', isOpen);
  root.classList.toggle('locked', isOpen);
  burger.setAttribute('aria-expanded', String(isOpen));
  burger.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
}
burger.addEventListener('click', () => setMenu(!isMenuOpen()));
$('nav').querySelector('.mark').addEventListener('click', () => setMenu(false));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (!isMenuOpen()) return;
  if (e.key === 'Escape') { setMenu(false); burger.focus({ preventScroll: true }); }
  if (e.key !== 'Tab') return;
  const stops = [burger, ...menu.querySelectorAll('a')];
  const at = stops.indexOf(document.activeElement);
  e.preventDefault();
  stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
});
matchMedia('(min-width:961px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

/* ---------- scroll: nav, phone bar, hero drift, service photo ---------- */
const isWide = matchMedia('(min-width:761px)');
const hero = $('top');
const contact = $('contact');
const services = [...document.querySelectorAll('.svc')];
const frames = [...document.querySelectorAll('.svc-frame img')];
let isQueued = false;
function onFrame() {
  isQueued = false;
  const vh = innerHeight;
  const heroBottom = hero.getBoundingClientRect().bottom;
  const isPastHero = heroBottom < vh * 0.3;
  $('nav').classList.toggle('show', isPastHero);
  // The bar steps aside at the contact section so it never covers the form or the keyboard.
  $('bar').classList.toggle('show', isPastHero && contact.getBoundingClientRect().top > vh * 0.75);
  if (!isWide.matches) return;
  if (!isCalm && heroBottom > 0) $('hero-photo').style.transform = `translate3d(0,${Math.max(0, scrollY) * 0.18}px,0)`;
  const passed = services.filter((s) => {
    const box = s.getBoundingClientRect();
    return box.top + box.height / 2 < vh * 0.8;
  }).length;
  const current = Math.max(0, passed - 1);
  // Earlier photos stay underneath, so each new one wipes up over the last.
  frames.forEach((img, i) => img.classList.toggle('on', i <= current));
}
function queueFrame() {
  if (isQueued) return;
  isQueued = true;
  requestAnimationFrame(onFrame);
}
addEventListener('scroll', queueFrame, { passive: true });
addEventListener('resize', queueFrame);
isWide.addEventListener('change', () => { $('hero-photo').style.transform = ''; queueFrame(); });
onFrame();

// Watch the wrapper, never the clipped image: a clipped element reports no intersection.
const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    target.classList.add('in');
    seen.unobserve(target);
  }
}, { threshold: 0.2 });
document.querySelectorAll('.reveal').forEach((el) => seen.observe(el));

/* ---------- mark your car ---------- */
let marked = [];
const shapes = [...document.querySelectorAll('#car [data-part]')];
const chips = [...OUTSIDE, ...INSIDE].map((part) => {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.textContent = part;
  chip.setAttribute('aria-pressed', 'false');
  chip.addEventListener('click', () => toggle(part));
  const shape = shapes.find((s) => s.dataset.part === part);
  chip.addEventListener('pointerenter', (e) => shape.classList.toggle('hot', e.pointerType === 'mouse'));
  chip.addEventListener('pointerleave', () => shape.classList.remove('hot'));
  $('chips').append(chip);
  return chip;
});
shapes.forEach((s) => s.addEventListener('click', () => toggle(s.dataset.part)));

function suggestedService() {
  const isOut = marked.some((p) => OUTSIDE.includes(p));
  const isIn = marked.some((p) => INSIDE.includes(p));
  if (isOut && isIn) return 'Full Detail';
  if (isOut) return 'Exterior Detail';
  return isIn ? 'Interior Detail' : 'Not sure yet';
}
function pickService(name) {
  const radio = [...form.elements.service].find((r) => r.value === name);
  if (radio) radio.checked = true;
}
function toggle(part) {
  marked = marked.includes(part) ? marked.filter((p) => p !== part) : [...marked, part];
  renderMarks();
  pickService(suggestedService());
  refreshMailLinks();
}
function renderMarks() {
  chips.forEach((c) => c.setAttribute('aria-pressed', String(marked.includes(c.textContent))));
  shapes.forEach((s) => s.classList.toggle('on', marked.includes(s.dataset.part)));
  $('verdict').textContent = marked.length
    ? `${marked.length} marked. Sounds like ${{ 'Full Detail': 'a full detail', 'Exterior Detail': 'an exterior detail', 'Interior Detail': 'an interior detail' }[suggestedService()]}.`
    : 'Nothing marked yet.';
  $('spots-go').textContent = marked.length ? 'Get a quote for this' : 'Get a quote';
  $('marked').hidden = marked.length === 0;
  $('marked-list').textContent = marked.join(', ');
}
document.querySelectorAll('[data-pick]').forEach((a) => {
  a.addEventListener('click', () => { pickService(a.dataset.pick); refreshMailLinks(); });
});

/* ---------- email links carry whatever is filled in so far ---------- */
function answers() {
  const value = (name) => form.elements[name].value.trim();
  return {
    name: value('name'), vehicle: value('vehicle'), phone: value('phone'), email: value('email'),
    service: form.elements.service.value, marked: marked.join(', '), notes: value('notes'),
  };
}
function mailtoHref() {
  const a = answers();
  const subject = a.service === 'Not sure yet' ? 'Detailing quote' : `${a.service} quote`;
  const lines = [
    'Hi Cameron,', '', "I'd like a quote.", '',
    `Service: ${a.service}`,
    ...(a.marked ? [`Needs work: ${a.marked}`] : []),
    `Vehicle (year, make, model): ${a.vehicle}`,
    `Condition and days that work: ${a.notes}`,
    `Phone: ${a.phone}`, '', a.name,
  ];
  return `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\r\n'))}`;
}
function refreshMailLinks() {
  const href = mailtoHref();
  $('email-link').href = href;
  document.querySelectorAll('[data-mail]').forEach((a) => { a.href = href; });
}
form.addEventListener('input', refreshMailLinks);
refreshMailLinks();

$('copy').addEventListener('click', async () => {
  const button = $('copy');
  try {
    await navigator.clipboard.writeText(EMAIL);
    button.textContent = 'Copied';
  } catch {
    button.textContent = EMAIL; // clipboard blocked: show it so it can be selected
  }
  setTimeout(() => { button.textContent = 'Copy email address'; }, 2500);
});

/* ---------- quote form ---------- */
function findErrors(a) {
  const errors = {};
  if (!a.name) errors.name = 'Add your name.';
  if (!a.vehicle) errors.vehicle = 'Add your vehicle, like 2018 F-150.';
  if (!a.phone && !a.email) errors.phone = 'Add a phone number or an email so Cameron can reply.';
  if (a.phone && a.phone.replace(/\D/g, '').length < 10) errors.phone = 'Use a 10-digit phone number.';
  if (a.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) errors.email = 'Check that email address.';
  return errors;
}
function showErrors(errors) {
  for (const name of ['name', 'vehicle', 'phone', 'email']) {
    const input = form.elements[name];
    $(`e-${name}`).textContent = errors[name] ?? '';
    input.setAttribute('aria-invalid', String(Boolean(errors[name])));
    input.setAttribute('aria-describedby', `e-${name}`);
  }
  const first = Object.keys(errors)[0];
  if (first) form.elements[first].focus();
}
function showStatus(title, text, hasMailButton) {
  const box = $('status');
  const heading = document.createElement('strong');
  heading.textContent = title;
  box.replaceChildren(heading, text);
  if (hasMailButton) {
    const link = document.createElement('a');
    link.className = 'btn btn-red';
    link.href = mailtoHref();
    link.textContent = 'Email it instead';
    box.append(document.createElement('br'), link);
  }
  box.hidden = false;
  box.focus({ preventScroll: true });
}
async function send(a) {
  const response = await fetch(FORM_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    body: JSON.stringify({
      _subject: `${a.service === 'Not sure yet' ? 'Detailing' : a.service} quote: ${a.vehicle}`,
      _template: 'table',
      Name: a.name, Vehicle: a.vehicle, Service: a.service, 'Needs work': a.marked || 'Not marked',
      Phone: a.phone || 'Not given', ...(a.email ? { email: a.email } : {}), Notes: a.notes || 'None',
    }),
  });
  const result = await response.json();
  // FormSubmit answers with the word "activate" until the inbox owner confirms the form once.
  const isLive = String(result.success) === 'true' && !/activat/i.test(result.message ?? '');
  if (!response.ok || !isLive) throw new Error(result.message || `Form service returned ${response.status}`);
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (form.elements._honey.value) return;
  const a = answers();
  const errors = findErrors(a);
  showErrors(errors);
  $('status').hidden = true;
  if (Object.keys(errors).length) return;

  const button = $('send');
  button.disabled = true;
  button.textContent = 'Sending';
  try {
    await send(a);
    form.reset();
    marked = [];
    renderMarks();
    refreshMailLinks();
    showStatus('Sent.', 'Cameron has your request and will get back to you about price and availability.', false);
  } catch (error) {
    console.warn('Quote form:', error.message);
    showStatus('That didn’t go through.', 'Your answers are still here. Send them by email, or give Cameron a call.', true);
  } finally {
    button.disabled = false;
    button.textContent = 'Send to Cameron';
  }
});

/* ---------- photo viewer ---------- */
const box = $('box');
const photos = [...document.querySelectorAll('.grid img')];
let photoIndex = 0;
function showPhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  const img = photos[photoIndex];
  $('box-img').src = img.dataset.full ?? img.getAttribute('src');
  $('box-img').alt = img.alt;
}
photos.forEach((img, i) => img.parentElement.addEventListener('click', () => { showPhoto(i); box.showModal(); root.classList.add('locked'); }));
$('box-prev').addEventListener('click', () => showPhoto(photoIndex - 1));
$('box-next').addEventListener('click', () => showPhoto(photoIndex + 1));
$('box-close').addEventListener('click', () => box.close());
box.addEventListener('click', (e) => { if (e.target === box || e.target.id === 'box-img') box.close(); });
box.addEventListener('close', () => root.classList.remove('locked'));
box.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') showPhoto(photoIndex - 1);
  if (e.key === 'ArrowRight') showPhoto(photoIndex + 1);
});

import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4173/index.html';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PHRASES = ['Buongiorno.', 'Un limoncello, per favore.', 'Grazie mille.'];
fs.mkdirSync('preview/interactions', { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const report = [];
let failed = 0;
function assert(name, condition, extra = '') {
  if (!condition) failed += 1;
  const line = (condition ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : '');
  report.push(line);
  console.log(line);
}

const recordSpeech = () => {
  window.__spoken = [];
  const synth = window.speechSynthesis;
  if (!synth) return;
  const speak = synth.speak.bind(synth);
  synth.speak = (utterance) => {
    window.__spoken.push({
      text: utterance.text,
      lang: utterance.lang,
      rate: utterance.rate,
      pitch: utterance.pitch,
      voice: utterance.voice ? utterance.voice.name : null,
      voiceLang: utterance.voice ? utterance.voice.lang : null
    });
    return speak(utterance);
  };
};

async function openPage({ init = null, width = 1440, height = 900, mobile = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile
  });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') logs.push('[console.' + msg.type() + '] ' + msg.text());
  });
  page.on('pageerror', (error) => logs.push('[pageerror] ' + error.message));
  page.on('requestfailed', (request) => logs.push('[requestfailed] ' + request.url()));
  if (init) await page.addInitScript(init);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(550);
  const scrollToPhrases = () => page.evaluate(() => {
    const el = document.querySelector('.phrases');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - (innerWidth <= 900 ? 64 : 82), behavior: 'instant' });
  });
  await scrollToPhrases();
  await page.waitForTimeout(1150);
  await scrollToPhrases();
  await page.waitForTimeout(250);
  return { context, page, logs };
}

async function readState(page) {
  return page.evaluate(() => ({
    buttons: [...document.querySelectorAll('[data-phrase-play]')].map((button) => ({
      label: button.getAttribute('aria-label'),
      title: button.getAttribute('title'),
      speaking: button.classList.contains('is-speaking'),
      hidden: button.hidden
    })),
    status: document.querySelector('#phrases-status')?.textContent || '',
    hint: {
      text: document.querySelector('[data-phrase-hint-text]')?.textContent || '',
      cls: document.querySelector('[data-phrase-hint]')?.className || '',
      hidden: document.querySelector('[data-phrase-hint]')?.hidden
    },
    spoken: window.__spoken ? window.__spoken.slice() : [],
    tries: window.__tries ? window.__tries.slice() : [],
    speaking: window.speechSynthesis?.speaking ?? false,
    pending: window.speechSynthesis?.pending ?? false
  }));
}

async function waitIdle(page, timeout = 8000) {
  await page.waitForFunction(() => document.querySelectorAll('.phrase__play.is-speaking').length === 0, null, { timeout });
  await page.waitForTimeout(120);
}

// ---------------------------------------------------------------------------
// 1. Real speech: play, rapid switch, stop toggle, keyboard.
// ---------------------------------------------------------------------------
{
  const { context, page, logs } = await openPage({ init: recordSpeech });
  await page.waitForFunction(() => window.speechSynthesis.getVoices().some((voice) => /^it/i.test(voice.lang)), null, { timeout: 3000 }).catch(() => {});

  let state = await readState(page);
  assert('three phrase buttons are visible', state.buttons.length === 3 && state.buttons.every((button) => !button.hidden));
  assert('every button is labelled with its phrase', state.buttons.every((button, index) => button.label === '朗读意大利语：' + PHRASES[index]), JSON.stringify(state.buttons.map((button) => button.label)));
  assert('hint explains the speaker buttons', state.hint.hidden === false && state.hint.text === '点小喇叭，听听怎么读。' && !state.hint.cls.includes('is-error'));
  assert('status starts empty', state.status === '');

  const buttons = page.locator('[data-phrase-play]');
  await buttons.nth(0).click();
  await page.waitForFunction(() => window.__spoken.length >= 1, null, { timeout: 3000 });
  await page.waitForTimeout(180);
  state = await readState(page);
  const first = state.spoken[0];
  assert('first click marks only the active button', state.buttons[0].speaking && !state.buttons[1].speaking && !state.buttons[2].speaking);
  assert('active button label and tooltip become stop', state.buttons[0].label === '停止朗读：Buongiorno.' && state.buttons[0].title === '再点一次停止');
  assert('status announces the phrase being read', state.status === '正在朗读：Buongiorno.', state.status);
  assert('utterance uses Italian, learner rate and Italian voice', first.text === 'Buongiorno.' && first.lang === 'it-IT' && Math.abs(first.rate - 0.85) < 0.001 && /^it/i.test(first.voiceLang || ''), JSON.stringify(first));
  assert('speech engine is actually speaking', state.speaking === true);
  await page.screenshot({ path: 'preview/interactions/phrases-speaking.png' });

  await waitIdle(page);
  state = await readState(page);
  assert('button resets after natural end', state.buttons.every((button) => !button.speaking && button.label.startsWith('朗读意大利语：')));
  assert('status reports completion', state.status === '朗读结束。', state.status);
  assert('hint stays neutral after playback', !state.hint.cls.includes('is-error') && state.hint.text === '点小喇叭，听听怎么读。');

  // Rapid switch while the second phrase is still playing.
  await buttons.nth(1).click();
  await page.waitForTimeout(120);
  await buttons.nth(2).click();
  await page.waitForTimeout(220);
  state = await readState(page);
  assert('switching cancels the previous phrase and starts the new one', state.buttons[2].speaking && !state.buttons[0].speaking && !state.buttons[1].speaking && state.buttons[2].label === '停止朗读：Grazie mille.', JSON.stringify(state.buttons));
  assert('rapid switch issues both utterances', state.spoken.map((item) => item.text).slice(-2).join('|') === 'Un limoncello, per favore.|Grazie mille.', JSON.stringify(state.spoken.map((item) => item.text)));
  await waitIdle(page);
  state = await readState(page);
  assert('rapid switch settles back to idle', state.buttons.every((button) => !button.speaking && !button.label.startsWith('停止朗读')) && state.status === '朗读结束。', state.status);

  // Click the active button again to stop.
  await buttons.nth(0).click();
  await page.waitForFunction(() => window.__spoken.length >= 4, null, { timeout: 3000 });
  await page.waitForTimeout(200);
  await buttons.nth(0).click();
  await waitIdle(page, 3000);
  state = await readState(page);
  assert('clicking the active button stops speech', !state.speaking && state.status === '已停止朗读。' && state.buttons.every((button) => !button.speaking), JSON.stringify({ status: state.status, speaking: state.speaking }));

  // A burst of rapid clicks must still settle on the final phrase.
  for (let i = 0; i < 8; i += 1) {
    await buttons.nth(i % 3).click();
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(250);
  state = await readState(page);
  assert('burst of rapid clicks leaves only the last phrase active', state.buttons[1].speaking && state.buttons.filter((button) => button.speaking).length === 1 && state.status === '正在朗读：Un limoncello, per favore.', state.status);
  await waitIdle(page, 9000);
  state = await readState(page);
  assert('burst of rapid clicks settles back to idle', state.buttons.every((button) => !button.speaking) && state.status === '朗读结束。', state.status);

  // Keyboard activation.
  const spokenBeforeKeyboard = state.spoken.length;
  await buttons.nth(1).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction((count) => window.__spoken.length >= count, spokenBeforeKeyboard + 1, { timeout: 3000 });
  await page.waitForTimeout(180);
  state = await readState(page);
  assert('Enter activates the focused button', state.buttons[1].speaking && state.status === '正在朗读：Un limoncello, per favore.', state.status);
  await page.keyboard.press('Enter');
  await waitIdle(page, 3000);
  state = await readState(page);
  assert('Enter again stops speech', !state.speaking && state.status === '已停止朗读。' && state.buttons.every((button) => !button.speaking));

  assert('no console or page errors during speech tests', logs.length === 0, logs.slice(0, 8).join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// 2. No Italian voice available: refuse to read Italian with an English voice.
// ---------------------------------------------------------------------------
{
  const init = () => {
    window.__spoken = [];
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.getVoices = () => [{ name: 'Samantha', lang: 'en-US', localService: true, default: true }];
    synth.speak = (utterance) => {
      window.__spoken.push(utterance.text);
    };
  };
  const { context, page, logs } = await openPage({ init });
  await page.locator('[data-phrase-play]').nth(2).click();
  await page.waitForTimeout(300);
  const state = await readState(page);
  assert('missing Italian voice shows a graceful error', state.hint.cls.includes('is-error') && state.hint.text === '没有找到意大利语语音，请检查系统的语音设置。' && state.status.includes('朗读失败'), JSON.stringify(state.hint));
  assert('missing Italian voice does not speak with the wrong voice', state.spoken.length === 0 && state.buttons.every((button) => !button.speaking) && !state.speaking);
  assert('missing voice path has no console errors', logs.length === 0, logs.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// 3. Silent engine (no start/end/error events): watchdog recovers.
// ---------------------------------------------------------------------------
{
  const init = () => {
    window.__tries = [];
    const synth = window.speechSynthesis;
    if (synth) {
      synth.speak = (utterance) => {
        window.__tries.push(utterance.text);
      };
    }
  };
  const { context, page, logs } = await openPage({ init });
  await page.locator('[data-phrase-play]').nth(1).click();
  await page.waitForTimeout(400);
  let state = await readState(page);
  assert('silent engine shows pending state first', state.buttons[1].speaking);
  await waitIdle(page, 6000);
  state = await readState(page);
  assert('silent engine is retried once before giving up', state.tries.length === 2 && state.tries.every((text) => text === PHRASES[1]), JSON.stringify(state.tries));
  assert('watchdog releases buttons after a silent start', state.buttons.every((button) => !button.speaking && button.label.startsWith('朗读意大利语：')));
  assert('watchdog reports no response', state.hint.cls.includes('is-error') && state.hint.text === '语音没有响应，请再点一次试试。' && state.status === '朗读没有开始，请再试一次。', JSON.stringify({ hint: state.hint.text, status: state.status }));
  assert('watchdog path has no console errors', logs.length === 0, logs.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// 4. Replacement utterance silently dropped once: retry recovers.
// ---------------------------------------------------------------------------
{
  const init = () => {
    window.__tries = [];
    const synth = window.speechSynthesis;
    if (!synth) return;
    const speak = synth.speak.bind(synth);
    let dropped = false;
    synth.speak = (utterance) => {
      window.__tries.push(utterance.text);
      if (utterance.text === 'Grazie mille.' && !dropped) {
        dropped = true;
        return;
      }
      return speak(utterance);
    };
  };
  const { context, page, logs } = await openPage({ init });
  await page.locator('[data-phrase-play]').nth(2).click();
  await page.waitForTimeout(450);
  let state = await readState(page);
  assert('dropped utterance stays pending instead of erroring immediately', state.buttons[2].speaking && !state.hint.cls.includes('is-error'));
  await waitIdle(page, 7000);
  state = await readState(page);
  assert('dropped utterance is retried automatically', state.tries.filter((text) => text === 'Grazie mille.').length >= 2, JSON.stringify(state.tries));
  assert('retry recovers playback without showing an error', state.buttons.every((button, index) => !button.speaking && button.label === '朗读意大利语：' + PHRASES[index]) && state.status === '朗读结束。' && !state.hint.cls.includes('is-error') && state.hint.text === '点小喇叭，听听怎么读。', JSON.stringify({ status: state.status, hint: state.hint }));
  assert('retry rescue path has no console errors', logs.length === 0, logs.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// 5. Missing end event (known Chrome quirk): fallback releases the UI.
// ---------------------------------------------------------------------------
{
  const init = () => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const speak = synth.speak.bind(synth);
    synth.speak = (utterance) => {
      window.setTimeout(() => {
        utterance.onend = null;
      }, 0);
      return speak(utterance);
    };
  };
  const { context, page, logs } = await openPage({ init });
  const started = Date.now();
  await page.locator('[data-phrase-play]').nth(0).click();
  await page.waitForTimeout(450);
  let state = await readState(page);
  assert('missing-end simulation starts speaking', state.buttons[0].speaking);
  await waitIdle(page, 9000);
  const elapsed = Date.now() - started;
  state = await readState(page);
  assert('fallback releases the button when the end event is missing', state.buttons.every((button, index) => !button.speaking && button.label === '朗读意大利语：' + PHRASES[index]), JSON.stringify(state.buttons));
  assert('fallback treats playback as finished, not failed', state.status === '朗读结束。' && !state.hint.cls.includes('is-error') && state.hint.text === '点小喇叭，听听怎么读。', JSON.stringify({ status: state.status, hint: state.hint }));
  assert('fallback only runs after the expected speech duration', elapsed >= 4000, 'elapsed=' + elapsed + 'ms');
  assert('missing-end path has no console errors', logs.length === 0, logs.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------------------
// 6. Unsupported browser and JavaScript disabled: no dead controls.
// ---------------------------------------------------------------------------
{
  const init = () => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
  };
  const { context, page, logs } = await openPage({ init });
  const state = await readState(page);
  assert('unsupported browser keeps buttons hidden', state.buttons.length === 3 && state.buttons.every((button) => button.hidden));
  assert('unsupported browser explains why', state.hint.hidden === false && state.hint.text === '当前浏览器不支持语音朗读。' && !state.hint.cls.includes('is-error'));
  assert('unsupported browser path has no console errors', logs.length === 0, logs.join(' | '));
  await context.close();
}

{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const buttons = page.locator('[data-phrase-play]');
  assert('no-JS: speaker buttons stay hidden', (await buttons.count()) === 3 && (await buttons.nth(0).isVisible()) === false && (await buttons.nth(2).isVisible()) === false);
  assert('no-JS: hint stays hidden', (await page.locator('[data-phrase-hint]').isVisible()) === false);
  assert('no-JS: Italian phrases remain readable', (await page.locator('.phrase__it').first().innerText()).includes('Buongiorno.'));
  await context.close();
}

// ---------------------------------------------------------------------------
// 7. Responsive layout: controls stay visible, inside their column, no overflow.
// ---------------------------------------------------------------------------
for (const [width, height, mobile, expectSingleLine] of [
  [1440, 900, false, true],
  [390, 844, true, false],
  [320, 700, true, false]
]) {
  const { context, page, logs } = await openPage({ width, height, mobile });
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
    hintVisible: !document.querySelector('[data-phrase-hint]').hidden,
    phrases: [...document.querySelectorAll('.phrase')].map((phrase) => {
      const text = phrase.querySelector('.phrase__it');
      const button = phrase.querySelector('.phrase__play');
      const textRect = text.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      const phraseRect = phrase.getBoundingClientRect();
      return {
        lines: Math.round(textRect.height / parseFloat(getComputedStyle(text).lineHeight)),
        width: buttonRect.width,
        height: buttonRect.height,
        inColumn: buttonRect.left >= phraseRect.left - 0.5 && buttonRect.right <= phraseRect.right + 0.5,
        inViewport: buttonRect.left >= 0 && buttonRect.right <= innerWidth && buttonRect.top >= 0 && buttonRect.bottom <= innerHeight,
        hidden: button.hidden
      };
    })
  }));
  assert(`${width}px: no horizontal overflow`, layout.scrollWidth <= layout.innerWidth, layout.scrollWidth + ' > ' + layout.innerWidth);
  assert(`${width}px: all three speaker buttons are visible and inside their columns`, layout.phrases.length === 3 && layout.phrases.every((item) => !item.hidden && item.inColumn && item.inViewport && item.width >= 40 && item.height >= 40), JSON.stringify(layout.phrases));
  assert(`${width}px: hint is visible`, layout.hintVisible === true);
  if (expectSingleLine) assert(`${width}px: phrases stay on one line`, layout.phrases.every((item) => item.lines === 1), JSON.stringify(layout.phrases.map((item) => item.lines)));
  assert(`${width}px: no console errors`, logs.length === 0, logs.join(' | '));
  await context.close();
}

console.log('\nSUMMARY (' + (report.length - failed) + '/' + report.length + ' passed)');
if (failed) console.log(report.filter((line) => line.startsWith('FAIL ')).join('\n'));
if (failed) process.exitCode = 1;
await browser.close();

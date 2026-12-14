import { STOPS } from "./data.js";
import { initLemon } from "./lemon.js";
import { initGrotto } from "./grotto.js";
import { initPostcard } from "./postcard.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function initChrome() {
  const header = $("[data-header]");
  const progress = $(".scroll-progress");
  const menu = $("#mobile-menu");
  const toggle = $(".menu-toggle");
  const desktopMq = window.matchMedia("(min-width: 901px)");
  let menuOpen = false;
  let scrollRaf = 0;

  function updateScroll() {
    scrollRaf = 0;
    const y = window.scrollY || window.pageYOffset || 0;
    header?.classList.toggle("is-scrolled", y > 24);
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    progress?.style.setProperty("--progress", (Math.min(1, Math.max(0, y / max))).toFixed(4));
  }

  function requestScrollUpdate() {
    if (!scrollRaf) scrollRaf = requestAnimationFrame(updateScroll);
  }

  window.addEventListener("scroll", requestScrollUpdate, { passive: true });
  window.addEventListener("resize", requestScrollUpdate);
  updateScroll();

  if (!menu || !toggle) return;

  function setMenu(open, restoreFocus = true) {
    if (menuOpen === open) return;
    menuOpen = open;
    menu.hidden = !open;
    document.body.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    if (open) {
      requestAnimationFrame(() => {
        const first = menu.querySelector("a");
        first?.focus({ preventScroll: true });
      });
    } else if (restoreFocus) {
      toggle.focus({ preventScroll: true });
    }
  }

  toggle.addEventListener("click", () => setMenu(!menuOpen));

  menu.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (link) setMenu(false, false);
  });

  document.addEventListener("keydown", (event) => {
    if (!menuOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenu(false);
      return;
    }
    if (event.key !== "Tab") return;

    const items = [toggle, ...$$("a, button", menu)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    if (event.shiftKey && (current <= 0 || current === -1)) {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (!event.shiftKey && current === items.length - 1) {
      event.preventDefault();
      items[0].focus();
    }
  });

  desktopMq.addEventListener("change", (event) => {
    if (event.matches && menuOpen) setMenu(false, false);
  });

  window.addEventListener("hashchange", () => {
    if (menuOpen) setMenu(false, false);
  });
}

function initReveal() {
  const items = $$("[data-reveal]");
  if (!items.length) return;

  if (reducedMotion.matches || !("IntersectionObserver" in window)) {
    items.forEach((item) => item.classList.add("is-in"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -7% 0px", threshold: 0.08 }
  );

  for (const item of items) {
    item.classList.add("will-reveal");
    observer.observe(item);
  }
}

function initRoute() {
  const route = $("#route");
  if (!route) return;

  const panel = $("#stop-panel");
  const scroller = $("#atlas-scroller");
  const pins = $$(".pin", route);
  const tabs = $$(".stop-tab", route);
  const images = $$("[data-stop-img]", route);
  const copy = $(".stop-copy", route);

  const fields = {
    name: $("#stop-name"),
    it: $("#stop-it"),
    italian: $("#stop-italian"),
    count: $("#stop-count"),
    coord: $("#stop-coord"),
    lede: $("#stop-lede"),
    desc: $("#stop-desc"),
    todo: $("#stop-do"),
    caption: $("#stop-caption")
  };

  const narrowMq = window.matchMedia("(max-width: 900px)");
  let current = 0;

  function ensurePinVisible(index) {
    if (!scroller) return;
    if (!narrowMq.matches || scroller.scrollWidth <= scroller.clientWidth + 1) return;
    const pin = pins[index];
    const stage = scroller.querySelector(".atlas__stage");
    if (!pin || !stage) return;
    const x = (parseFloat(pin.style.getPropertyValue("--x")) / 100) * stage.clientWidth;
    const left = Math.max(0, x - scroller.clientWidth / 2);
    scroller.scrollTo({
      left,
      top: 0,
      behavior: reducedMotion.matches ? "auto" : "smooth"
    });
  }

  function setStop(rawIndex, options = {}) {
    const total = STOPS.length;
    const index = ((rawIndex % total) + total) % total;
    const stop = STOPS[index];
    current = index;

    pins.forEach((pin, i) => pin.setAttribute("aria-pressed", String(i === index)));
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));

    images.forEach((img, i) => {
      const active = i === index;
      img.classList.toggle("is-active", active);
      img.setAttribute("aria-hidden", String(!active));
    });

    if (fields.name) fields.name.textContent = stop.name;
    if (fields.it) fields.it.textContent = stop.it;
    if (fields.italian) fields.italian.textContent = stop.it;
    if (fields.count) fields.count.textContent = "第 " + (index + 1) + " 站 / " + total;
    if (fields.coord) fields.coord.textContent = stop.coord;
    if (fields.lede) fields.lede.textContent = stop.lede;
    if (fields.desc) fields.desc.textContent = stop.desc;
    if (fields.todo) fields.todo.textContent = stop.todo;
    if (fields.caption) fields.caption.textContent = stop.caption;
    panel?.setAttribute("aria-label", "当前站点：" + stop.name + " " + stop.it + "。" + stop.lede);

    if (options.animate !== false && !reducedMotion.matches && copy?.animate) {
      copy.animate(
        [
          { opacity: 0.45, translate: "0 7px" },
          { opacity: 1, translate: "0 0" }
        ],
        { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }

    if (options.scroll !== false) ensurePinVisible(index);
  }

  pins.forEach((pin) => {
    pin.addEventListener("click", () => setStop(Number(pin.dataset.stop), { scroll: false }));
  });

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => setStop(Number(tab.dataset.stop)));
  });

  $("#stop-prev")?.addEventListener("click", () => setStop(current - 1));
  $("#stop-next")?.addEventListener("click", () => setStop(current + 1));

  route.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.target.closest("input, textarea, select")) return;
    event.preventDefault();
    setStop(current + (event.key === "ArrowRight" ? 1 : -1));
  });

  setStop(0, { animate: false, scroll: false });
}

function initPacking() {
  const form = $("#packing-form");
  if (!form) return;

  const boxes = $$("input[type=checkbox]", form);
  const countEl = $("#packing-count");
  const barEl = $("#packing-bar");
  const statusEl = $("#packing-status");
  const reset = $("#packing-reset");
  const storageKey = "costa-limone-packing-v1";

  const messages = [
    "行李还空着。慢慢来。",
    "第一点夏天，已经装进去了。",
    "第一点夏天，已经装进去了。",
    "第一点夏天，已经装进去了。",
    "装到一半了。鞋子记得要舒服。",
    "装到一半了。鞋子记得要舒服。",
    "装到一半了。鞋子记得要舒服。",
    "只差最后一件了。",
    "装满了。可以出发了。"
  ];

  function save() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(boxes.filter((box) => box.checked).map((box) => box.value))
      );
    } catch (error) {
      /* Storage may be disabled in private windows. The list still works. */
    }
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) {
        for (const box of boxes) box.checked = saved.includes(box.value);
      }
    } catch (error) {
      /* Ignore malformed or unavailable storage. */
    }
  }

  function update() {
    const count = boxes.filter((box) => box.checked).length;
    const total = boxes.length;
    if (countEl) countEl.textContent = String(count);
    if (barEl) barEl.style.transform = "scaleX(" + (count / total).toFixed(3) + ")";
    if (statusEl) statusEl.textContent = messages[count] || messages[total];
  }

  form.addEventListener("change", () => {
    save();
    update();
  });

  reset?.addEventListener("click", () => {
    boxes.forEach((box) => {
      box.checked = false;
    });
    save();
    update();
    boxes[0]?.focus({ preventScroll: true });
  });

  load();
  update();
}

function initPhrases() {
  const root = $(".phrases");
  if (!root) return;

  const buttons = $$("[data-phrase-play]", root);
  const hint = $("[data-phrase-hint]", root);
  const hintText = $("[data-phrase-hint-text]", root);
  const status = $("#phrases-status");
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const Utterance = "SpeechSynthesisUtterance" in window ? window.SpeechSynthesisUtterance : null;
  const defaultHint = hintText?.textContent.trim() || "点小喇叭，听听怎么读。";
  // Blink can silently drop an utterance when speak() follows cancel() in the
  // same task. WebKit/iOS requires speak() inside the user gesture, so only
  // Chromium gets the short settle delay and the silent-start retry.
  const chromiumEngine =
    /Chrome|Chromium|Edg\//.test(navigator.userAgent) && !/iPhone|iPad|iPod/.test(navigator.userAgent);

  if (!buttons.length) return;

  if (!synth || !Utterance || typeof synth.speak !== "function") {
    if (hint && hintText) {
      hintText.textContent = "当前浏览器不支持语音朗读。";
      hint.hidden = false;
    }
    return;
  }

  let active = null;
  let italianVoice = null;
  let statusSeq = 0;

  function pickVoice() {
    const voices = synth.getVoices();
    if (!voices || !voices.length) return null;

    const italian = voices.filter((voice) => /^it(?:[-_]|$)/i.test(voice.lang || ""));
    if (!italian.length) return null;

    const preferred = [
      "Alice",
      "Google italiano",
      "Microsoft Elsa",
      "Elsa",
      "Federica",
      "Lucia",
      "Cristina",
      "Paola",
      "Paolo",
      "Marco",
      "Luca",
      "Sofia",
      "Giulia"
    ];
    for (const name of preferred) {
      const match = italian.find((voice) => voice.name.toLowerCase().includes(name.toLowerCase()));
      if (match) return match;
    }

    // Prefer a natural-sounding fallback over macOS novelty voices.
    const natural = italian.filter(
      (voice) => !/^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i.test(voice.name)
    );
    const pool = natural.length ? natural : italian;
    return (
      pool.find((voice) => /^it[-_]IT$/i.test(voice.lang) && voice.localService) ||
      pool.find((voice) => /^it[-_]IT$/i.test(voice.lang)) ||
      pool[0]
    );
  }

  function refreshVoice() {
    const voice = pickVoice();
    if (voice) italianVoice = voice;
    return italianVoice;
  }

  function setStatus(message) {
    if (!status) return;
    const seq = ++statusSeq;
    status.textContent = "";
    if (!message) return;
    // Clear first so repeated messages are announced again by assistive tech.
    window.requestAnimationFrame(() => {
      if (seq === statusSeq) status.textContent = message;
    });
  }

  function setHint(message, isError = false) {
    if (!hint || !hintText) return;
    hintText.textContent = message;
    hint.classList.toggle("is-error", isError);
    hint.hidden = false;
  }

  function resetHint() {
    if (!hint || !hintText) return;
    hintText.textContent = defaultHint;
    hint.classList.remove("is-error");
  }

  function buttonPhrase(button) {
    const phraseEl = button.closest(".phrase")?.querySelector(".phrase__it");
    return phraseEl ? phraseEl.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function setButtonState(button, playing) {
    const phrase = buttonPhrase(button);
    button.classList.toggle("is-speaking", playing);
    button.setAttribute("aria-label", (playing ? "停止朗读：" : "朗读意大利语：") + phrase);
    button.setAttribute("title", playing ? "再点一次停止" : "点击朗读");
  }

  function stopActive() {
    if (!active) return false;
    const { button, startTimer, endTimer, speakTimer, retryTimer } = active;
    window.clearTimeout(startTimer);
    window.clearTimeout(endTimer);
    window.clearTimeout(speakTimer);
    window.clearTimeout(retryTimer);
    active = null;
    setButtonState(button, false);
    return true;
  }

  function stopSpeech(message) {
    const wasActive = stopActive();
    if (synth.speaking || synth.pending || synth.paused) synth.cancel();
    if (wasActive && message) setStatus(message);
  }

  function startPhrase(button, options = {}) {
    const phrase = buttonPhrase(button);
    if (!phrase) return;
    const canRetry = chromiumEngine && !options.retry;

    const hadSpeech = Boolean(active) || synth.speaking || synth.pending || synth.paused;
    stopActive();
    if (synth.speaking || synth.pending || synth.paused) synth.cancel();
    resetHint();

    if (!italianVoice) refreshVoice();
    if (!italianVoice && synth.getVoices().length) {
      setHint("没有找到意大利语语音，请检查系统的语音设置。", true);
      setStatus("朗读失败：这里没有可用的意大利语语音。");
      return;
    }

    const utterance = new Utterance(phrase);
    utterance.lang = "it-IT";
    utterance.rate = 0.85;
    utterance.pitch = 1;
    if (italianVoice) utterance.voice = italianVoice;

    const state = { button, utterance, startTimer: 0, endTimer: 0, speakTimer: 0, retryTimer: 0, started: false };
    active = state;
    setButtonState(button, true);
    setStatus("正在朗读：" + phrase);

    utterance.onstart = () => {
      if (active !== state) return;
      state.started = true;
      window.clearTimeout(state.startTimer);
      window.clearTimeout(state.retryTimer);
      // Chrome occasionally drops the end event after a quick cancel/switch. If
      // the audio has clearly finished, release the button and the engine anyway.
      const fallbackMs = Math.max(4500, 1200 + phrase.length * 140);
      state.endTimer = window.setTimeout(() => {
        if (active !== state) return;
        if (synth.speaking || synth.pending) synth.cancel();
        stopActive();
        setStatus("朗读结束。");
      }, fallbackMs);
    };

    utterance.onend = () => {
      if (active !== state) return;
      stopActive();
      setStatus("朗读结束。");
    };

    utterance.onerror = (event) => {
      if (active !== state) return;
      const reason = event?.error || "";
      if (reason === "canceled" || reason === "interrupted") {
        stopActive();
        setStatus("朗读已停止。");
        return;
      }

      const missingVoice = reason === "voice-unavailable" || reason === "language-unavailable";
      stopActive();
      setHint(
        missingVoice
          ? "没有找到意大利语语音，请检查系统的语音设置。"
          : "语音没能播放，请再点一次试试。",
        true
      );
      setStatus(
        missingVoice
          ? "朗读失败：这里没有可用的意大利语语音。"
          : "朗读失败，请检查浏览器的声音与语音设置。"
      );
    };

    function launch() {
      if (active !== state) return;
      state.speakTimer = 0;
      state.startTimer = window.setTimeout(() => {
        if (active !== state) return;
        // Some engines silently drop an utterance without firing start or error.
        stopActive();
        if (synth.speaking || synth.pending) synth.cancel();
        setHint("语音没有响应，请再点一次试试。", true);
        setStatus("朗读没有开始，请再试一次。");
      }, 2500);
      if (canRetry) {
        state.retryTimer = window.setTimeout(() => {
          if (active !== state || state.started) return;
          startPhrase(button, { retry: true });
        }, 900);
      }
      try {
        if (synth.paused) synth.resume();
        synth.speak(utterance);
      } catch (error) {
        stopActive();
        setHint("语音没能播放，请再点一次试试。", true);
        setStatus("朗读失败，请检查浏览器的声音与语音设置。");
      }
    }

    if (hadSpeech && chromiumEngine) {
      // Chrome can drop the replacement utterance when speak() follows cancel()
      // in the same task; let the cancellation settle first.
      state.speakTimer = window.setTimeout(launch, 80);
    } else {
      launch();
    }
  }

  function togglePhrase(button) {
    if (active?.button === button) {
      stopSpeech("已停止朗读。");
      return;
    }
    startPhrase(button);
  }

  for (const button of buttons) {
    setButtonState(button, false);
    button.hidden = false;
    button.addEventListener("click", () => togglePhrase(button));
  }
  if (hint) hint.hidden = false;

  refreshVoice();
  if (typeof synth.addEventListener === "function") {
    synth.addEventListener("voiceschanged", refreshVoice);
  } else {
    synth.onvoiceschanged = refreshVoice;
  }

  window.addEventListener("pagehide", () => {
    stopActive();
    if (synth.speaking || synth.pending) synth.cancel();
  });
}

function initParallax() {
  if (reducedMotion.matches) return;

  const hero = $(".hero");
  const heroImg = $(".hero__bg img");
  const trailImg = $(".trail__frame img");
  let raf = 0;

  function update() {
    raf = 0;
    const vh = window.innerHeight || 1;
    const y = window.scrollY || 0;

    if (hero && heroImg && y < hero.offsetHeight + vh) {
      const progress = Math.min(1, Math.max(0, y / Math.max(1, hero.offsetHeight)));
      heroImg.style.transform =
        "translate3d(0, " + (progress * 58).toFixed(1) + "px, 0) scale(1.06)";
    }

    if (trailImg) {
      const frame = trailImg.parentElement;
      const rect = frame?.getBoundingClientRect();
      if (rect && rect.bottom > 0 && rect.top < vh) {
        const progress = (rect.top + rect.height / 2 - vh / 2) / vh;
        trailImg.style.setProperty("--parallax", (-progress * 2.4).toFixed(2) + "%");
      }
    }
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(update);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  update();
}

function initMedia() {
  try {
    initLemon();
  } catch (error) {
    console.error("[Costa Limone] lemon scene", error);
    $("#lemon-stage")?.classList.add("is-fallback");
  }

  try {
    initGrotto();
  } catch (error) {
    console.error("[Costa Limone] grotto scene", error);
    $(".feature--grotto")?.classList.add("is-fallback");
  }

  try {
    initPostcard();
  } catch (error) {
    console.error("[Costa Limone] postcard studio", error);
  }
}

function init() {
  initChrome();
  initReveal();
  initRoute();
  initPacking();
  initPhrases();
  initParallax();
  initMedia();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}

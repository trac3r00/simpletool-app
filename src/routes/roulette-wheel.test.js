import { runInNewContext } from "node:vm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as GameUtils from "../utils/game-utils.js";
import { t } from "../utils/i18n.js";
import { setRuntimeEnvironment } from "../utils/tool-registry.js";
import { handleRouletteWheelRoutes } from "./roulette-wheel.js";

async function renderPage(lang = "en") {
  const url = new URL(`https://simpletool.app/roulette-wheel?lang=${lang}`);
  const response = await handleRouletteWheelRoutes(new Request(url), url);
  return response.text();
}

function fakeElement() {
  const listeners = {};
  const classes = new Set();
  const attributes = {};
  return {
    textContent: "",
    innerHTML: "",
    value: "",
    disabled: false,
    style: {},
    dataset: {},
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
    setAttribute: (name, value) => {
      attributes[name] = String(value);
    },
    getAttribute: (name) => attributes[name] ?? null,
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
    dispatch: (event) => (listeners[event.type] ?? []).forEach((fn) => fn(event)),
    getBoundingClientRect: () => ({ width: 400, height: 400 }),
    getContext: () =>
      new Proxy(
        {},
        { get: (target, key) => target[key] ?? (() => ({ addColorStop() {} })) },
      ),
    querySelector: () => null,
  };
}

const isAnimationJitter = (range) => range === 1500 || range === 3;

async function mountWheel({ pick = () => 0, fraction = () => 0, lang = "en" } = {}) {
  const html = await renderPage(lang);
  const inlineScripts = [
    ...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g),
  ].map((match) => match[1]);
  const scriptContaining = (marker) =>
    inlineScripts.find((body) => body.includes(marker));

  let now = 0;
  let nextId = 0;
  const jobs = new Map();
  const schedule = (run, delay = 0) => {
    jobs.set(++nextId, { run, at: now + delay });
    return nextId;
  };
  const advance = (ms) => {
    const end = now + ms;
    for (;;) {
      const [id, job] =
        [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0] ??
        [];
      if (!job) break;
      jobs.delete(id);
      now = job.at;
      job.run();
    }
    now = end;
  };

  const elements = new Map();
  const $ = (id) => {
    if (!elements.has(id)) elements.set(id, fakeElement());
    return elements.get(id);
  };
  const window = {
    GameUtils: {
      ...GameUtils,
      randInt: (n) => (isAnimationJitter(n) ? 0 : pick(n)),
      randFloat: () => fraction(),
    },
    crypto: globalThis.crypto,
    document: {
      getElementById: $,
      querySelector: () => null,
      querySelectorAll: () => [],
      documentElement: fakeElement(),
      body: fakeElement(),
      addEventListener() {},
    },
    location: new URL(`https://simpletool.app/roulette-wheel?lang=${lang}`),
    navigator: { language: lang },
    URL,
    URLSearchParams,
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false }),
    MutationObserver: class {
      observe() {}
    },
    addEventListener() {},
    performance: { now: () => now },
    requestAnimationFrame: (run) => schedule(() => run(now), 16),
    cancelAnimationFrame: (id) => jobs.delete(id),
    setTimeout: schedule,
    clearTimeout: (id) => jobs.delete(id),
  };
  window.window = window;
  runInNewContext(scriptContaining("window._t = function"), window);
  runInNewContext(scriptContaining("function pickWinnerIndex"), window);

  const click = (id, detail = 1) => {
    if (!$(id).disabled) $(id).dispatch({ type: "click", detail });
  };
  const pressEnterOnNativeButton = (repeat = false) => {
    const event = {
      type: "keydown",
      key: "Enter",
      repeat,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    $("spin-button").dispatch(event);
    const clickDetailForKeyboard = 0;
    if (!event.defaultPrevented) click("spin-button", clickDetailForKeyboard);
  };

  return {
    $,
    advance,
    click,
    enter: pressEnterOnNativeButton,
    doubleClickTail: () => click("spin-button", 2),
    spin: () => click("spin-button"),
    draws: () => Number($("stat-total").textContent),
    status: () => $("spin-status").textContent,
    label: () => $("spin-button").textContent,
    busy: () => $("spin-button").getAttribute("aria-disabled") === "true",
  };
}

const ANIMATION_MS = 5500;
const SPIN_MS = ANIMATION_MS + 100;

function startSeries(wheel, rounds) {
  wheel.$("series-count").value = String(rounds);
  wheel.click("start-series-btn");
}

describe("roulette spin feedback", () => {
  beforeAll(() => setRuntimeEnvironment(true));
  afterAll(() => setRuntimeEnvironment(false));

  it("shows ready, spinning, then a result and waits for the next round", async () => {
    const wheel = await mountWheel();
    expect(wheel.status()).toBe("Ready to spin.");

    wheel.spin();
    expect(wheel.status()).toBe("Spinning…");
    expect(wheel.busy()).toBe(true);
    expect(wheel.$("spin-button").disabled, "keeps keyboard focus").toBe(false);

    wheel.advance(SPIN_MS);
    expect(wheel.status()).toBe("Winner: Option 1. Spin again when you are ready.");
    expect(wheel.label()).toBe("SPIN AGAIN");
    expect(wheel.busy()).toBe(false);

    wheel.advance(60_000);
    expect(wheel.draws()).toBe(1);

    wheel.spin();
    expect(wheel.status()).toBe("Spinning…");
    expect(wheel.label()).toBe("SPIN");

    wheel.advance(SPIN_MS);
    wheel.click("clear-stats-btn");
    expect(wheel.status()).toBe("Ready to spin.");
    expect(wheel.label()).toBe("SPIN");
  });

  it("keeps a fixed RNG draw: the same winner and one history entry", async () => {
    const cases = [
      { mode: "equal", rng: { pick: (n) => n - 2 }, winner: "Option 3" },
      { mode: "weighted", rng: { fraction: () => 0.6 }, winner: "Option 3" },
      { mode: "progressive", rng: { fraction: () => 0.99 }, winner: "Option 4" },
    ];
    for (const { mode, rng, winner } of cases) {
      const wheel = await mountWheel(rng);
      wheel.click(`mode-${mode}-btn`);
      wheel.spin();
      wheel.spin();
      wheel.advance(SPIN_MS);
      expect(wheel.$("result-text").textContent, mode).toBe(winner);
      expect(wheel.draws(), mode).toBe(1);
      expect(wheel.$("history-list").innerHTML.match(/rw-history-item/g), mode).toHaveLength(1);
    }
  });

  it("ignores clicks and Enter while a spin is running", async () => {
    const wheel = await mountWheel();
    wheel.enter();
    wheel.enter();
    wheel.spin();
    wheel.click("mode-timed-btn");
    wheel.spin();
    wheel.advance(SPIN_MS);
    expect(wheel.draws()).toBe(1);
  });

  it("does not let a held Enter start another round", async () => {
    const wheel = await mountWheel();
    wheel.enter();
    wheel.advance(SPIN_MS);
    wheel.enter(true);
    wheel.advance(SPIN_MS);
    expect(wheel.draws()).toBe(1);
  });

  it("draws once per deliberate stop in timed mode", async () => {
    const wheel = await mountWheel();
    wheel.click("mode-timed-btn");
    wheel.enter();
    expect(wheel.status()).toBe("Spinning. Press STOP to pick the winner.");
    expect(wheel.label()).toBe("STOP");
    wheel.enter(true);
    wheel.enter(true);
    wheel.doubleClickTail();
    expect(wheel.draws()).toBe(0);
    wheel.enter();
    expect(wheel.draws()).toBe(1);
    expect(wheel.label()).toBe("SPIN AGAIN");
  });

  it("is pending between series rounds and takes no extra start", async () => {
    const wheel = await mountWheel();
    startSeries(wheel, 3);
    expect(wheel.$("start-tournament-btn").disabled).toBe(true);
    wheel.advance(SPIN_MS);
    expect(wheel.status()).toBe("Winner: Option 1. Next round starting…");
    expect(wheel.busy()).toBe(true);

    wheel.spin();
    wheel.enter();
    wheel.click("start-tournament-btn");
    expect(wheel.status()).toBe("Winner: Option 1. Next round starting…");
    wheel.advance(60_000);

    expect(wheel.draws()).toBe(3);
    expect(wheel.busy()).toBe(false);
    expect(wheel.$("start-series-btn").disabled).toBe(false);
    expect(wheel.$("stop-series-btn").disabled).toBe(true);
    expect(wheel.$("start-tournament-btn").disabled).toBe(false);
  });

  it.each(["series", "tournament"])(
    "Stop cancels the queued %s round",
    async (kind) => {
      const wheel = await mountWheel();
      if (kind === "series") startSeries(wheel, 3);
      else wheel.click("start-tournament-btn");
      wheel.advance(SPIN_MS);
      wheel.click(`stop-${kind}-btn`);
      wheel.advance(60_000);
      expect(wheel.draws()).toBe(1);
      expect(wheel.busy()).toBe(false);
      expect(wheel.status()).toBe("Winner: Option 1. Spin again when you are ready.");
    },
  );

  it("does not promise a round that cannot start", async () => {
    const wheel = await mountWheel();
    wheel.click("start-tournament-btn");
    wheel.advance(60_000);
    const drawsUntilOneEntryIsLeft = 3;
    expect(wheel.draws()).toBe(drawsUntilOneEntryIsLeft);
    expect(wheel.status()).toBe("Winner: Option 3.");
  });

  it("keeps the newest result popup up for its full time", async () => {
    const wheel = await mountWheel();
    wheel.spin();
    wheel.advance(SPIN_MS);
    wheel.advance(1000);
    wheel.click("mode-timed-btn");
    wheel.spin();
    wheel.spin();
    wheel.advance(3000);
    expect(wheel.$("result-popup").classList.contains("show")).toBe(true);
    wheel.advance(600);
    expect(wheel.$("result-popup").classList.contains("show")).toBe(false);
  });

  it("speaks the page language from ready to result", async () => {
    const wheel = await mountWheel({ lang: "ko" });
    const say = (key) => t(`tools.roulette-wheel.${key}`, "ko");
    expect(wheel.status()).toBe(say("js.statusReady"));
    wheel.spin();
    expect(wheel.status()).toBe(say("js.statusSpinning"));
    wheel.advance(SPIN_MS);
    expect(wheel.status()).toBe(
      say("js.statusResult").replace("{name}", wheel.$("result-text").textContent),
    );
    expect(wheel.label()).toBe(say("ui.btnSpinAgain"));
  });

  it("announces through one status region outside any image role", async () => {
    const html = await renderPage();
    expect(html).toMatch(/class="rw-wheel-stage" id="wheel-stage" role="group"/);
    expect(html).toMatch(/id="spin-status"[^>]*role="status"/);
    expect(html).toMatch(/id="result-popup"[^>]*aria-hidden="true"/);
  });

  it("has every new spin string in all ten languages", async () => {
    const keys = [
      "ui.btnSpinAgain",
      "js.statusReady",
      "js.statusSpinning",
      "js.statusTimed",
      "js.statusPending",
      "js.statusResult",
      "js.statusWinner",
    ].map((key) => `tools.roulette-wheel.${key}`);
    for (const lang of ["ko", "ja", "es", "zh-CN", "zh-TW", "fr", "de", "pt", "vi"]) {
      for (const key of keys) {
        expect(t(key, lang), `${lang} ${key}`).not.toBe(t(key, "en"));
        expect(t(key, lang), `${lang} ${key}`).not.toBe(key);
      }
    }
    expect(await renderPage("ko")).toContain(t("tools.roulette-wheel.js.statusReady", "ko"));
  });
});

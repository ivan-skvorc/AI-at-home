// Runs inside the SolidCraft editor's page, before the editor (default.conf
// injects it). The page has an origin of its own, so DeerFlow's Designs page
// cannot call `window.solidcraft`; it posts a message here and gets one back.
//
// Request:  {type: "deerflow-solidcraft", id, method, params}
// Reply:    {type: "deerflow-solidcraft", id, result} or {..., id, error}
//
// Only the page that frames the editor is answered, only for the methods below,
// and `frame-ancestors 'self'` lets only DeerFlow frame it. The reply goes to
// "*" because a sandboxed page cannot name its parent's origin.
(() => {
  const TYPE = "deerflow-solidcraft";
  const METHODS = new Set(["document.import", "document.export", "document.saved", "document.revision"]);
  // Long enough for its 110 MB over a slow link; a failure is told apart below.
  const START_TIMEOUT_MS = 600_000;

  // What stopped the editor from starting: a download that broke off, or a
  // browser that cannot run it. An error before the page is parsed is not one:
  // the page asks for a service worker, which the sandbox refuses.
  let failed = null;
  const stop = (error) => {
    failed ??= String(error?.message ?? error);
  };
  const missing = (event) => {
    if (event.target?.tagName === "SCRIPT") stop("a script did not load");
  };
  addEventListener("error", missing, true);
  addEventListener("DOMContentLoaded", () => {
    addEventListener("error", (event) => stop(event.error ?? event.message));
    addEventListener("unhandledrejection", (event) => stop(event.reason));
  });

  // A touch screen gets SolidCraft's own switches for one, before the first
  // answer: a finger turns the view, two zoom it. On a phone the Browser panel
  // goes too: it takes two thirds of the width, and pushes a sketch's panel off
  // the screen. Not "Ribbon Tabs Only": a tap closes the tools it has opened.
  // The sandboxed page can keep no preference, so each start sets them anew;
  // they change the window, never the design.
  async function fit(solidcraft) {
    if (!matchMedia("(pointer: coarse)").matches) return;
    const phone = matchMedia("(max-width: 600px), (max-height: 480px)").matches;
    try {
      await solidcraft.request("ui.prefs", { touchscreen_navigation: true, ...(phone && { ribbon_labels: false }) });
      if (phone) await solidcraft.execute("view.browser", { visible: false });
    } catch (error) {
      console.warn("The editor keeps its desktop layout:", error);
    }
  }

  async function start() {
    const until = Date.now() + START_TIMEOUT_MS;
    while (!window.solidcraft) {
      if (failed) throw new Error(failed);
      if (Date.now() > until) throw new Error("the editor did not start");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await fit(window.solidcraft);
    return window.solidcraft;
  }
  let started = null;
  const editor = () => (started ??= start());

  addEventListener("message", async (event) => {
    if (event.source !== window.parent || window.parent === window) return;
    const { type, id, method, params } = event.data ?? {};
    if (type !== TYPE) return;
    const reply = (body) => window.parent.postMessage({ type: TYPE, id, ...body }, "*");
    try {
      if (!METHODS.has(method)) throw new Error(`the editor takes no ${String(method)}`);
      reply({ result: await (await editor()).request(method, params ?? {}) });
    } catch (error) {
      reply({ error: error instanceof Error ? error.message : String(error) });
    }
  });
})();

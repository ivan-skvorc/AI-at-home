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
  const START_TIMEOUT_MS = 180_000;

  async function editor() {
    const until = Date.now() + START_TIMEOUT_MS;
    while (!window.solidcraft) {
      if (Date.now() > until) throw new Error("the editor did not start");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return window.solidcraft;
  }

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

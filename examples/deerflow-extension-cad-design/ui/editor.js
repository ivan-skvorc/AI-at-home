/**
 * The Edit tab: SolidCraft's web editor, framed, on the shown version's
 * model.json.
 *
 * The editor is another project's program. nginx serves it at /solidcraft/ with
 * a sandbox header, and the iframe sets the same sandbox, so it runs in an
 * origin of its own: it reaches no cookie and no DeerFlow page, and this page
 * reaches nothing of it. They exchange messages, which docker/solidcraft/relay.js
 * answers inside the editor. Never add allow-same-origin to either.
 *
 * The browser keeps no copy of a page with an origin of its own, so each frame
 * downloads the editor again (about 110 MB). One frame therefore lives as long
 * as the design is open, hidden rather than removed when another tab shows. It
 * is hidden with `opacity` (style.js): the editor answers only while the browser
 * draws it, which stops under `display: none` and `visibility: hidden`.
 */

export const EDITOR = "/solidcraft/";
export const SANDBOX = "allow-scripts allow-downloads";
/** The file a version keeps its design in, and the most the page hands over. */
export const DESIGN_FILE = "model.json";
export const MAX_DESIGN_BYTES = 32 * 1024 * 1024;
const TYPE = "deerflow-solidcraft";
/** The relay itself waits up to 600 s for the editor to load and start. */
const START_MS = 610_000;
const ANSWER_MS = 60_000;
const POLL_MS = 1500;

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Whether this DeerFlow serves the editor: "served", or what is in the way.
 * "absent": nginx knows the path and finds no editor behind it. "stale": the
 * path leads to another page, so nginx runs the settings of a version from
 * before the editor, and starting the editor would not help.
 */
export async function findEditor(get, signal) {
  let answer;
  try {
    answer = await get(`${EDITOR}build.json`, {
      signal,
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    return "absent";
  }
  if (answer.status >= 500) return "absent";
  if (!answer.ok) return "stale";
  try {
    const { version } = await answer.json();
    return typeof version === "string" ? "served" : "stale";
  } catch {
    return "stale";
  }
}

/** A SolidCraft design's text with the name it carries, or null for anything else. */
export function designOf(text) {
  if (typeof text !== "string" || text.length > MAX_DESIGN_BYTES) return null;
  try {
    const design = JSON.parse(text);
    if (!/^solidcraft\/\d+$/.test(design?.format)) return null;
    return {
      text,
      name:
        typeof design.name === "string" && design.name ? design.name : "design",
    };
  } catch {
    return null;
  }
}

/** The name a changed design is uploaded under; the host numbers a taken one. */
export const editedName = (version) =>
  version === null ? "edited.json" : `edited-v${version}.json`;

/** Where the editor's document stands: it moves with each change, not with the camera. */
function markOf(answer) {
  if (
    !isRecord(answer) ||
    typeof answer.document_id !== "string" ||
    !Number.isFinite(answer.revision)
  )
    throw new Error("the editor sent no revision");
  return `${answer.document_id}:${answer.revision}`;
}

/** Ask the framed editor, and match each answer to its question. */
export function createRelay(frame, host = window) {
  const waiting = new Map();
  let last = 0;
  const receive = ({ source, data }) => {
    // Any window may post a message here; only the framed one is answered to.
    if (source !== frame.contentWindow || data?.type !== TYPE) return;
    const asked = waiting.get(data.id);
    if (!asked) return;
    waiting.delete(data.id);
    host.clearTimeout(asked.timer);
    if ("error" in data)
      asked.reject(new Error(String(data.error).slice(0, 300)));
    else asked.resolve(data.result);
  };
  host.addEventListener("message", receive);
  return {
    request(method, params = {}, ms = ANSWER_MS) {
      return new Promise((resolve, reject) => {
        const id = ++last;
        const expire = () => {
          // In a browser tab in the background nothing is drawn, so nothing
          // is answered: the wait goes on until the user is back.
          if (host.document?.hidden) {
            asked.timer = host.setTimeout(expire, ms);
            return;
          }
          waiting.delete(id);
          reject(new Error("the editor did not answer"));
        };
        const asked = { resolve, reject, timer: host.setTimeout(expire, ms) };
        waiting.set(id, asked);
        // "*": an origin of its own has no name to send to. The design is the
        // editor's to have, and nothing else is ever sent.
        frame.contentWindow.postMessage(
          { type: TYPE, id, method, params },
          "*",
        );
      });
    },
    dispose() {
      host.removeEventListener("message", receive);
      for (const { reject, timer } of waiting.values()) {
        host.clearTimeout(timer);
        reject(new Error("closed"));
      }
      waiting.clear();
    },
  };
}

/**
 * Which version the editor's document is, and whether the user changed it.
 *
 * `ask` is a relay's request, `read(n)` resolves to a version's design text.
 * A version is opened only over a document that holds nothing unsaved: when a
 * newer one arrives meanwhile, the user's changes stay and `behind` says so.
 */
export function createDocument({ ask, read, onChange = () => {} }) {
  // The version the document is, null for one drawn from nothing.
  let from = null;
  // Where the document stood when it was last saved, and where it stands now.
  let clean = null;
  let now = null;
  // The version the page shows, null while the design has none.
  let shown = null;
  // `{ text, over }`: the text on its way to being the next version, and the
  // newest version when it left. Until then nothing older replaces it.
  let sent = null;
  // The version that could not be opened, with why; not tried again by itself.
  let failed = null;
  let opening = null;

  const edited = () => clean !== null && now !== clean;
  const look = async () => {
    now = markOf(await ask("document.revision"));
  };
  /** Whether the shown version may take the document's place. */
  const mayOpen = () =>
    clean !== null &&
    shown !== null &&
    shown !== from &&
    shown !== failed?.version &&
    (sent ? shown > sent.over : !edited());

  async function openVersion(n) {
    const design = designOf(await read(n));
    if (!design) throw new Error(`no readable ${DESIGN_FILE}`);
    if (sent?.text === design.text) {
      // The document is this version already, and may have changed since.
      from = n;
      sent = null;
      return;
    }
    // The user may have drawn since the last look.
    await look();
    if (n !== shown) return;
    sent = null;
    if (edited()) return;
    // A design with failing features opens too, and the editor marks them.
    await ask("document.import", design);
    await look();
    clean = now;
    from = n;
  }

  async function follow() {
    while (mayOpen()) {
      const n = shown;
      try {
        await openVersion(n);
        failed = null;
      } catch (error) {
        failed = { version: n, reason: String(error?.message ?? error) };
      }
    }
  }
  function settle() {
    if (!opening) {
      opening = follow().finally(() => {
        opening = null;
        onChange();
      });
      onChange();
    }
    return opening;
  }

  return {
    get state() {
      return {
        ready: clean !== null,
        opening: opening !== null && mayOpen() ? shown : null,
        from,
        shown,
        edited: edited(),
        sent: sent !== null,
        // Changes to another version than the one shown: no message carries them.
        behind: edited() && !sent && from !== shown,
        failed: failed?.version === shown ? failed : null,
      };
    },
    /** The editor runs: its empty document is what there is to change. */
    async start() {
      now = markOf(await ask("document.revision", {}, START_MS));
      clean = now;
      await settle();
    },
    /** The page shows version `n` now, null for none. */
    async show(n) {
      if (n === shown) return;
      shown = n;
      failed = null;
      if (opening) await opening;
      await settle();
    },
    /** Open the shown version again, over the user's changes when `drop` is set. */
    async open({ drop = false } = {}) {
      while (opening) await opening;
      failed = null;
      try {
        if (drop) {
          await look();
          clean = now;
          from = null;
        }
      } catch (error) {
        failed = { version: shown, reason: String(error?.message ?? error) };
        onChange();
        return;
      }
      await settle();
    },
    async poll() {
      if (clean === null || opening) return;
      const before = now;
      await look();
      if (now !== before) onChange();
    },
    /**
     * The changed design, to send with a message, or null when there is none.
     * Changes to another version than the one shown go only when `behind` is set.
     */
    async take({ behind = false } = {}) {
      if (clean === null) return null;
      while (opening) await opening;
      const answer = await ask("document.export");
      now = markOf(answer);
      if (!edited() || (from !== shown && !behind)) return null;
      const design = designOf(answer.text);
      if (!design) throw new Error("the editor sent no design");
      return { text: design.text, from, mark: now, revision: answer.revision };
    },
    /** The message that carries `taken` went out while `newest` was the newest version. */
    async keep(taken, newest) {
      clean = taken.mark;
      sent = { text: taken.text, over: newest };
      onChange();
      // Only clears the editor's own unsaved mark; nothing here depends on it.
      await ask("document.saved", { revision: taken.revision }).catch(() => {});
    },
    /** The run ended: changes that became no version are unsaved again. */
    async ended() {
      while (opening) await opening;
      if (!sent) return;
      sent = null;
      clean = "";
      onChange();
    },
  };
}

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (label, onClick, className) => {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
};

/**
 * Draw the Edit tab into `panel` for one open design. `text` is the page's
 * strings, `read(n)` a version's design text, `onSave` the page's save and
 * `onChange` is called whenever `state` may read differently. `full` is whether
 * the editor takes the whole window, and `onFull` hears the user's choice.
 */
export function mountEditor(
  panel,
  {
    text,
    read,
    onSave,
    onChange,
    full = true,
    onFull = () => {},
    signal,
    get = (...args) => fetch(...args),
  },
) {
  const t = text.editor;
  // idle → loading → ready, or missing (not served here) or stopped (it did not start).
  let phase = "idle";
  let reason = "";
  let relay = null;
  let design = null;
  let shown = null;
  let running = false;
  let timer = 0;
  // Now, while `full` is what the user wants of the tab each time it is chosen.
  let filling = full;

  const bar = element("div", "toolbar");
  const status = element("span", "status");
  status.setAttribute("role", "status");
  const again = button(text.retry, () => {
    if (phase === "ready") design.open();
    else open();
  });
  const drop = button("", () => {
    if (window.confirm(t.confirmDrop(design.state.from)))
      design.open({ drop: true });
  });
  const save = button(
    t.save,
    () => {
      // What comes of it shows in the conversation.
      filling = false;
      render();
      onSave();
    },
    "primary",
  );
  save.title = t.saveHelp;
  const size = button("", () => {
    full = filling = !filling;
    onFull(full);
    render();
  });
  bar.append(status, element("span", "grow"), again, drop, save, size);
  const box = element("div", "editor");
  panel.replaceChildren(bar, box);

  // Only a frame fills the window: a line of help does not need one. It grows by
  // style alone (style.js): a frame that moves in the page loads again.
  const isFull = () => filling && box.firstChild?.tagName === "IFRAME";
  const state = () => ({
    ...(design?.state ?? { ready: false, edited: false }),
    full: isFull(),
  });

  function render() {
    if (signal.aborted) return;
    const now = state();
    const ready = phase === "ready";
    status.textContent =
      phase === "loading"
        ? t.starting
        : phase === "stopped"
          ? t.stopped(reason)
          : !ready
            ? ""
            : now.failed
              ? t.notOpened(now.failed.version, now.failed.reason)
              : now.opening !== null
                ? t.opening(now.opening)
                : now.behind
                  ? t.behind(now.from, now.shown)
                  : now.sent
                    ? t.sent
                    : now.edited
                      ? t.edited(now.from)
                      : t.clean(now.from);
    status.classList.toggle("error", phase === "stopped" || !!now.failed);
    again.hidden = !(phase === "stopped" || (ready && now.failed));
    drop.hidden = !(ready && now.behind && now.shown !== null);
    if (!drop.hidden) drop.textContent = t.drop(now.shown);
    panel.classList.toggle("full", now.full);
    size.hidden = box.firstChild?.tagName !== "IFRAME";
    size.className = now.full ? "leave" : "";
    size.textContent = now.full ? t.leaveFull : t.full;
    size.title = size.textContent;
    save.hidden = !ready;
    save.disabled = running || !now.edited || now.opening !== null;
    onChange();
  }

  /** What stands in the frame's place: how to run the editor, or a button to load it. */
  function say(...nodes) {
    const note = element("div", "pad note");
    note.append(...nodes);
    box.replaceChildren(note);
  }

  async function open() {
    if (phase === "loading" || phase === "ready") return;
    phase = "loading";
    render();
    const found = await findEditor(get, signal);
    if (signal.aborted) return;
    if (found !== "served") {
      phase = "missing";
      const { title, help, command } = t.notServed[found];
      say(
        element("strong", "", title),
        element("p", "", help),
        element("pre", "", command),
        button(text.retry, () => open()),
      );
      render();
      return;
    }
    // An editor that did not start never will: another try is another frame.
    relay?.dispose();
    const frame = element("iframe");
    frame.title = t.title;
    frame.setAttribute("sandbox", SANDBOX);
    frame.referrerPolicy = "no-referrer";
    frame.src = `${EDITOR}?embed=editor`;
    const loaded = new Promise((resolve) =>
      frame.addEventListener("load", resolve, { once: true }),
    );
    box.replaceChildren(frame);
    render();
    await loaded;
    if (signal.aborted) return;
    relay = createRelay(frame);
    design = createDocument({ ask: relay.request, read, onChange: render });
    design.show(shown);
    try {
      await design.start();
    } catch (error) {
      phase = "stopped";
      reason = String(error?.message ?? error);
      render();
      return;
    }
    if (signal.aborted) return;
    phase = "ready";
    // A look that fails is repeated by the next one; Save says it when it matters.
    timer ||= setInterval(() => {
      if (!document.hidden) design.poll().catch(() => {});
    }, POLL_MS);
    render();
  }

  signal.addEventListener(
    "abort",
    () => {
      clearInterval(timer);
      relay?.dispose();
      panel.classList.remove("full");
      panel.replaceChildren();
    },
    { once: true },
  );
  render();

  return {
    get state() {
      return state();
    },
    /** The tab was chosen: load the editor, on a phone only once its size was read. */
    show(narrow) {
      filling = full;
      if (phase !== "idle") {
        render();
        return;
      }
      if (narrow)
        say(
          element("p", "", t.size),
          button(t.load, () => open()),
        );
      else open();
    },
    version(n) {
      shown = n;
      design?.show(n);
    },
    /** While a run is on, or a message is on its way, nothing is saved. */
    setRunning(on) {
      running = on;
      render();
    },
    take: async (options) => (phase === "ready" ? design.take(options) : null),
    keep: (taken, newest) => design.keep(taken, newest),
    ended: async () => design?.ended(),
  };
}

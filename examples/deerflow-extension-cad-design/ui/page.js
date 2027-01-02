import { prepareInWorker } from "../../deerflow-extension-cad-preview/ui/worker-client.js";

import {
  MAX_JSON_BYTES,
  MAX_SOURCE_BYTES,
  bodiesOf,
  checkSummary,
  designFolder,
  fileKey,
  filesByName,
  freshUrl,
  hasFolder,
  line,
  newestRender,
  parseJson,
  printSummary,
  renderSummary,
  versionNumbers,
  viewImages,
} from "./files.js";
import { MAX_ATTACHMENTS, addable, prepareImage } from "./attach.js";
import {
  DESIGN_FILE,
  MAX_DESIGN_BYTES,
  editedName,
  mountEditor,
} from "./editor.js";
import {
  choiceOf,
  designKey,
  initialOf,
  recordsNoReasoning,
  stepBounds,
  stepsFrom,
  turnsFor,
} from "./choice.js";
import {
  emptyHistory,
  endedTurnStays,
  isQuestion,
  liveView,
  mergeRows,
  needsOlder,
  newestSeq,
  pageOf,
  rowKey,
  userRows,
} from "./history.js";
import {
  FORMATS,
  SCHEMA,
  answeredOnlyBy,
  answeringModels,
  exportable,
  fileName,
  jsonLine,
  keepRun,
  mapLimit,
  markdownDesign,
  markdownHead,
  markdownRun,
  noLineReason,
  runSummary,
  selectionState,
  toOpenAI,
  toShareGPT,
  toldAs,
  toldNames,
} from "./library.js";
import {
  MAX_RUN_FILES,
  OUTPUTS,
  addedTo,
  endedWithoutVersion,
  filesSince,
  lastRunOutcome,
  pickVersion,
  runEndedLines,
  runSearchSkip,
  runStatusFailure,
  strayRenders,
  timeOf,
  unreportedState,
  walkOutputs,
} from "./outcomes.js";
import {
  askedQuestion,
  assistantMessages,
  createRunState,
  foldRunEvent,
  toolCalls,
} from "./run-stream.js";
import { STYLE } from "./style.js";
import { strings } from "./text.js";
import { VIEWS, createViewer } from "./viewer.js";

const LEFT_DEFAULT = 38;
const POLL_MS = 2000;
/** Tool results arrive in bursts; one listing follows the burst. */
const REFRESH_MS = 400;
const NARROW_PX = 768;
/** Parsed bodies and read JSON kept per design view, oldest dropped first. */
const CACHE_ENTRIES = 48;
const ACTIVE = new Set(["pending", "running"]);
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const TABS = ["preview", "edit", "views", "checks", "code", "files"];
/**
 * List thumbnails fetched at once: each is one to four listings and an image,
 * and the page's other requests share the browser's six connections per host.
 */
const THUMB_CONCURRENCY = 3;
/** A card this close below the list's visible part starts its thumbnail. */
const THUMB_MARGIN = "200px";
/** Messages per page of the conversation (the action's default and its ceiling is 200). */
const HISTORY_PAGE = 100;
/** A reload reads at most this many pages back to meet the rows already shown. */
const WALK_PAGES = 10;
/** While a run streams, the newest page is read again this long after a tool answered. */
const HISTORY_MS = 600;
/** After a run ends, the feed may still hold back its last answer: look again this often. */
const SETTLE_TRIES = 3;
const SETTLE_MS = 1500;
/** Logged runs fetched at once by an export, like the thumbnails. */
const EXPORT_CONCURRENCY = 3;
/** A download's object URL is released this long after the click hands it to the browser. */
const REVOKE_MS = 60_000;

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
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
/** The languages New design offers, each with the working file cadkit copies into every version. */
const WORKING_FILES = {
  openscad: "model.scad",
  cadquery: "model.py",
  solidcraft: DESIGN_FILE,
};
const LANGUAGES = Object.keys(WORKING_FILES);
/** A design's language, kept for life: a design from before the choice has none and is OpenSCAD. */
const languageOf = (design) =>
  LANGUAGES.includes(design?.language) ? design.language : "openscad";
const workingFileOf = (design) => WORKING_FILES[languageOf(design)];
const storage = {
  get(key) {
    try {
      return window.localStorage.getItem(`cad-design:${key}`);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(`cad-design:${key}`, value);
    } catch {
      /* Private mode: preferences are not kept. */
    }
  },
};
/** Keep at most CACHE_ENTRIES values; a Map iterates in insertion order. */
const remember = (cache, key, value) => {
  cache.set(key, value);
  while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  return value;
};

/** Mount the Designs page into `root` (inside the host's shadow root); returns dispose(). */
export function mountPage(root, context) {
  const text = strings(context.locale);
  const { signal } = context;
  const files = context.threadFiles ?? null;
  // Stores attached images in a design's uploads; an older host has none, and
  // the composer offers no attach button.
  const uploads = context.threadUploads ?? null;
  const number = new Intl.NumberFormat(context.locale, {
    maximumFractionDigits: 2,
  });
  const when = new Intl.DateTimeFormat(context.locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const formatTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : when.format(date);
  };
  const fmt = (value) => (value === null ? "?" : number.format(value));
  const triple = (values) => values.map(fmt).join(" × ");
  const bytes = (size) =>
    typeof size !== "number"
      ? ""
      : size < 1024
        ? `${size} B`
        : size < 1024 * 1024
          ? `${number.format(size / 1024)} KiB`
          : `${number.format(size / 1024 / 1024)} MiB`;

  const S = {
    // "designs", "library" or "trash": what the list view shows.
    view: "designs",
    container: true,
    design: null,
    folder: designFolder(null),
    versions: [],
    selected: null,
    // Show the newest version as it appears, until the user picks an older one.
    follow: true,
    loaded: null,
    hidden: new Set(),
    // The open design's conversation: rows shown, the cursor for older ones, where they came from.
    history: emptyHistory(),
    loadingOlder: false,
    // Follow the bottom on the next render (a design opened, a prompt sent).
    stick: false,
    run: null,
    // The run that just ended, shown until the history holds what it streamed.
    finished: null,
    detailed: false,
    // The step range the server offers, from the last list or design it sent.
    steps: stepBounds(null),
    // Images for the next message: {file, url, stored} where stored is
    // {filename, size} once uploaded, so a retry does not upload it again.
    attachments: [],
    // The spot marked in the preview for the next message (pick.js pickOf), or null.
    pick: null,
    uploading: false,
    // The open design's log is full: its calls are counted but no longer stored.
    logFull: false,
    // The Library's designs, and the trashed designs whose logs still take space.
    // `designs` are the listed ones, those of `all` the variant or family filter lets through.
    library: {
      all: [],
      designs: [],
      trash: [],
      selected: new Set(),
      loading: false,
      job: null,
    },
    tab: "preview",
    phone: "preview",
    narrow: false,
    note: null,
    // The design's last prompted run, `{ id, started_at }` (get_design last_run), kept after it ends.
    lastRun: null,
    // What the preview pane says about a last run that made no version (judgeRun), or null.
    outcome: null,
    // The opening run_status of the design's active run is in flight.
    resuming: false,
  };
  // Created with the first design view; released when it closes.
  let viewer = null;
  // The Edit tab of an open SolidCraft design (editor.js); the other languages have none.
  let editor = null;
  // Set when the 3D view could not start (no WebGL); the lists and checks still show.
  let viewerFailed = false;
  // Aborted when the design view closes: listings, reads and parses stop with it.
  let view = null;
  let loadToken = 0;
  const models = new Map();
  const reads = new Map();
  // The list's thumbnails by design id: { stamp: updated_at, value: { n, entry } | null }.
  // Settled values only, so a lookup a newer list aborted is asked again.
  const thumbs = new Map();
  // The current list's thumbnail lookups; each loadList replaces it, and it
  // stops when a design opens, so the design view has the connections.
  let thumbWork = null;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const cancel = (id) => {
    clearTimeout(id);
    timers.delete(id);
  };

  // -- shell -------------------------------------------------------------------

  const style = element("style");
  style.textContent = STYLE;
  const app = element("div", "app");
  root.replaceChildren(style, app);

  const listView = element("div", "design");
  const listBar = element("header", "bar");
  const listTitle = element("h1", "", text.designs);
  // Library and Trash are views of the list; pressing the pressed one goes back to Designs.
  const viewToggle = (key, label) => {
    const node = button(label, () => setView(S.view === key ? "designs" : key));
    node.setAttribute("aria-pressed", "false");
    return node;
  };
  const libraryToggle = viewToggle("library", text.library);
  const trashToggle = viewToggle("trash", text.trash);
  const newButton = button(
    text.newDesign,
    () => showLanguages(languagePicker.hidden),
    "primary",
  );
  // A label with the language's name on its colour, so it reads without the colour too.
  const languageTag = (design) => {
    const language = languageOf(design);
    const name = text.languages[language];
    const tag = element("span", `lang ${language}`, name);
    tag.title = text.languageOf(name);
    return tag;
  };
  // New design asks for the language first: picked once, fixed for the design's life.
  const languagePicker = element("div", "picker");
  languagePicker.id = "cad-language-picker";
  languagePicker.hidden = true;
  languagePicker.setAttribute("role", "group");
  languagePicker.setAttribute("aria-label", text.pickLanguage);
  newButton.setAttribute("aria-expanded", "false");
  newButton.setAttribute("aria-controls", languagePicker.id);
  const languageChoices = LANGUAGES.map((language) => {
    const choice = button("", () => createDesign(language), "choice");
    choice.dataset.language = language;
    choice.append(
      languageTag({ language }),
      element("span", "help", text.languageHelp[language]),
    );
    return choice;
  });
  // The new design's step limit, shown as about how many model turns it buys.
  const newSteps = element("input");
  newSteps.type = "number";
  newSteps.inputMode = "numeric";
  newSteps.step = "1";
  newSteps.id = "cad-new-steps";
  const newStepsHint = element("span", "help");
  const newStepsField = element("label", "steps");
  newStepsField.htmlFor = newSteps.id;
  newStepsField.append(element("span", "", text.steps), newSteps, newStepsHint);
  newSteps.addEventListener("input", () => renderNewSteps(false));
  languagePicker.append(
    element("span", "label muted", text.pickLanguage),
    ...languageChoices,
    newStepsField,
    button(text.cancel, () => showLanguages(false)),
  );
  languagePicker.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    showLanguages(false);
    newButton.focus();
  });
  function showLanguages(open) {
    languagePicker.hidden = !open;
    newButton.setAttribute("aria-expanded", String(open));
    if (open) {
      renderNewSteps(true);
      languageChoices[0].focus();
    }
  }
  /** The new design's step field in the server's range; `reset` puts the default back. */
  function renderNewSteps(reset) {
    const bounds = S.steps;
    newSteps.min = String(bounds.min);
    newSteps.max = String(bounds.max);
    if (reset) newSteps.value = String(bounds.default);
    const steps = stepsFrom(newSteps.value, bounds);
    newSteps.setAttribute("aria-invalid", String(steps === null));
    newStepsHint.textContent =
      steps === null
        ? text.stepsInvalid(bounds.min, bounds.max)
        : text.stepsHelp(turnsFor(steps));
  }
  listBar.append(
    listTitle,
    element("span", "grow"),
    libraryToggle,
    trashToggle,
    newButton,
  );
  const listBanner = element("div");
  const listNotice = element("div", "notice");
  listNotice.hidden = true;
  listNotice.setAttribute("role", "status");

  // The Library's export bar: select all, what is ticked, the format and its options.
  const checkbox = (label, checked) => {
    const node = element("label", "tick");
    const input = element("input");
    input.type = "checkbox";
    input.checked = checked;
    node.append(input, element("span", "", label));
    return { node, input };
  };
  const libraryBar = element("div", "library-bar");
  libraryBar.hidden = true;
  const selectAll = checkbox(text.selectAll, false);
  const selectionLine = element("span", "muted");
  const formatLabel = element("label", "field");
  const formatSelect = element("select");
  // Export formats only: this is not a model picker (MODEL_PICKER.md).
  formatSelect.setAttribute("aria-label", text.format);
  for (const key of Object.keys(FORMATS))
    formatSelect.append(new Option(text.formats[key], key));
  formatLabel.append(element("span", "muted", text.format), formatSelect);
  const reasoningOption = checkbox(text.includeReasoning, true);
  const redactOption = checkbox(text.redactSecrets, true);
  const versionsOption = checkbox(text.onlyVersions, false);
  const finishedOption = checkbox(text.onlyFinished, false);
  // A filter on the models that answered logged runs (renderLibrary fills it),
  // not a model picker (MODEL_PICKER.md): a run passes when that model answered
  // every one of its calls, so a fallback's answers stay out.
  const modelLabel = element("label", "field");
  const modelSelect = element("select");
  modelSelect.setAttribute("aria-label", text.answeredBy);
  modelSelect.append(new Option(text.anyModel, ""));
  modelLabel.append(element("span", "muted", text.answeredBy), modelSelect);
  // Filters the listed designs, and with them the exported runs, by the variant the
  // runs were told or by their model's family (variants.py).
  const toldLabel = element("label", "field");
  const toldSelect = element("select");
  toldSelect.setAttribute("aria-label", text.toldAs);
  toldSelect.append(new Option(text.anyTold, ""));
  toldSelect.addEventListener("change", () => {
    // While the list loads, its answer draws with this choice; drawing now would drop the answer.
    if (!S.library.loading)
      renderLibrary(startThumbs(), S.library.all, S.library.trash);
  });
  toldLabel.append(element("span", "muted", text.toldAs), toldSelect);
  const exportButton = button(text.exportLogs, () => exportLogs(), "primary");
  const cancelExport = button(text.cancel, () => {
    if (S.library.job) S.library.job.cancelled = true;
  });
  cancelExport.hidden = true;
  // Deletes the ticked designs' logged runs for good; their switches stay as they are.
  const clearButton = button(text.clearLogs, () => clearLogs());
  const exportStatus = element("span", "muted status");
  exportStatus.setAttribute("role", "status");
  const libraryRow = element("div", "row");
  libraryRow.append(
    selectAll.node,
    selectionLine,
    element("span", "grow"),
    formatLabel,
    exportButton,
    cancelExport,
    clearButton,
  );
  const optionsRow = element("div", "row");
  optionsRow.append(
    modelLabel,
    toldLabel,
    reasoningOption.node,
    redactOption.node,
    versionsOption.node,
    finishedOption.node,
    exportStatus,
  );
  libraryBar.append(
    element("p", "muted", text.libraryNote),
    libraryRow,
    optionsRow,
  );
  // The Library's checkboxes by design id, so select-all can tick them.
  const libraryBoxes = new Map();
  // The Clear log buttons of trashed designs' logs, disabled while a job runs.
  const trashButtons = new Set();
  selectAll.input.addEventListener("change", () => {
    const { all } = selectionState(S.library.designs, S.library.selected);
    S.library.selected = new Set(
      all ? [] : S.library.designs.filter(exportable).map((d) => d.id),
    );
    renderSelection();
  });

  const list = element("ul", "list");
  listView.append(
    listBar,
    languagePicker,
    listBanner,
    listNotice,
    libraryBar,
    list,
  );

  const designView = element("div", "design");
  designView.hidden = true;
  const designBar = element("header", "bar");
  const back = button(`← ${text.backToDesigns}`, () => {
    if (!editor?.state.edited || window.confirm(text.editor.confirmLeave))
      closeDesign();
  });
  window.addEventListener(
    "beforeunload",
    (event) => {
      if (editor?.state.edited) event.preventDefault();
    },
    { signal },
  );
  const title = element("h1");
  const designLanguage = element("span", "lang");
  const renameButton = button(text.rename, () => renameDesign(S.design, title));
  // The design's detailed log: every model call of its runs, recorded in full for the Library.
  const detailButton = button(text.detailed, () => toggleDetailed());
  detailButton.setAttribute("aria-pressed", "false");
  detailButton.title = text.detailedHelp;
  // The open design's step limit for its next runs (set_steps).
  const designSteps = element("input");
  designSteps.type = "number";
  designSteps.inputMode = "numeric";
  designSteps.step = "1";
  designSteps.id = "cad-design-steps";
  const designStepsField = element("label", "steps");
  designStepsField.htmlFor = designSteps.id;
  designStepsField.append(element("span", "", text.steps), designSteps);
  designSteps.addEventListener("change", () => saveSteps());
  designSteps.addEventListener("keydown", (event) => {
    if (event.key === "Enter") designSteps.blur();
  });
  const runStatus = element("span", "muted");
  runStatus.setAttribute("role", "status");
  // The chat header's token and cost indicator for this design's conversation,
  // drawn by the host; an older host has none, and the bar goes without it.
  const usageSlot = element("span", "usage");
  let usage = null;
  try {
    usage = context.threadUsage?.mount(usageSlot) ?? null;
  } catch {
    usage = null;
  }
  usageSlot.hidden = !usage;
  designBar.append(
    back,
    title,
    designLanguage,
    renameButton,
    element("span", "grow"),
    designStepsField,
    detailButton,
    runStatus,
    usageSlot,
  );
  const designBanner = element("div");
  const designNotice = element("div", "notice");
  designNotice.hidden = true;
  designNotice.setAttribute("role", "status");

  const phoneTabs = element("nav", "phone-tabs");
  phoneTabs.setAttribute("role", "tablist");
  const phoneButtons = {};
  for (const key of ["prompt", "preview"]) {
    const node = button(text.tabs[key], () => setPhone(key));
    node.setAttribute("role", "tab");
    phoneButtons[key] = node;
    phoneTabs.append(node);
  }
  const phoneDot = element("span", "dot");
  phoneDot.hidden = true;
  phoneButtons.preview.append(phoneDot);

  const split = element("div", "split");
  const chat = element("section", "chat");
  chat.setAttribute("aria-label", text.conversation);
  const messages = element("div", "messages");
  messages.setAttribute("role", "log");
  messages.setAttribute("aria-live", "polite");
  // History rows are inserted in place, never rebuilt while the design stays
  // open, so assistive technology announces new turns once; the streaming
  // turn below it is redrawn per frame under aria-busy and announced when
  // the run ends.
  const earlierButton = button(
    text.showEarlier,
    () => loadHistory({ older: true }),
    "earlier",
  );
  earlierButton.hidden = true;
  const historyBox = element("div", "history");
  const liveBox = element("div", "live");
  messages.append(earlierButton, historyBox, liveBox);
  // A failed load keeps what is shown and offers to try again.
  const historyNotice = element("div", "notice");
  historyNotice.hidden = true;
  historyNotice.setAttribute("role", "status");
  const historyRetry = button(text.retry, () => {
    historyNotice.hidden = true;
    loadHistory({ older: historyRetry.dataset.older === "true" });
  });
  historyNotice.append(
    element("span", "", text.errors.history),
    " ",
    historyRetry,
  );
  const composer = element("form", "composer");
  const viewingNote = element("div", "muted viewing");
  viewingNote.hidden = true;
  const detailHint = element("div", "muted viewing");
  detailHint.hidden = true;
  // Whether what the user changed in the Edit tab goes with the next message.
  const editsNote = element("div", "muted viewing");
  editsNote.hidden = true;
  // Said while the design's log is on and full, so a run is not taken as recorded.
  const fullHint = element("div", "viewing error");
  fullHint.hidden = true;
  const promptBox = element("textarea");
  promptBox.placeholder = text.promptPlaceholder;
  promptBox.setAttribute("aria-label", text.promptPlaceholder);
  promptBox.maxLength = 8000;
  // The chat composer's model picker, mode and reasoning effort, drawn by the
  // host for the open design under its own key (mountControls); an older host
  // has none, and the server's default model and mode apply.
  const runControls = element("div", "run-controls");
  runControls.hidden = true;
  let controls = null;
  // The last choice shown or sent, in memory only: a new design starts from it.
  let lastChoice = null;
  const stopButton = button(text.stop, () => stopRun());
  stopButton.hidden = true;
  const sendButton = element("button", "primary", text.send);
  sendButton.type = "submit";
  // A sketch or photo for the next message, stored in the design's uploads on send.
  const attachInput = element("input");
  attachInput.type = "file";
  attachInput.accept = "image/*";
  attachInput.multiple = true;
  attachInput.hidden = true;
  attachInput.addEventListener("change", () => {
    const picked = [...(attachInput.files ?? [])];
    attachInput.value = "";
    attachFiles(picked);
  });
  const attachButton = button(text.attach, () => attachInput.click());
  attachButton.title = text.attachHelp(MAX_ATTACHMENTS);
  attachButton.hidden = !uploads;
  const attachList = element("ul", "attachments");
  attachList.setAttribute("aria-label", text.attachments);
  attachList.hidden = true;
  // The marked spot for the next message (renderPick).
  const pickChip = element("div", "pick");
  pickChip.hidden = true;
  pickChip.setAttribute("role", "status");
  const composerRow = element("div", "row");
  composerRow.append(
    runControls,
    attachButton,
    attachInput,
    element("span", "grow"),
    stopButton,
    sendButton,
  );
  composer.append(
    viewingNote,
    editsNote,
    detailHint,
    fullHint,
    attachList,
    pickChip,
    promptBox,
    composerRow,
  );
  // A pasted or dropped image is attached as a picked one is.
  promptBox.addEventListener("paste", (event) => {
    const pasted = [...(event.clipboardData?.files ?? [])];
    if (!uploads || !pasted.some((file) => file.type.startsWith("image/")))
      return;
    event.preventDefault();
    attachFiles(pasted);
  });
  composer.addEventListener("dragover", (event) => {
    if (uploads && event.dataTransfer?.types?.includes("Files"))
      event.preventDefault();
  });
  composer.addEventListener("drop", (event) => {
    const dropped = [...(event.dataTransfer?.files ?? [])];
    if (!uploads || !dropped.length) return;
    event.preventDefault();
    attachFiles(dropped);
  });
  chat.append(historyNotice, messages, composer);

  const divider = element("button", "divider");
  divider.type = "button";
  divider.setAttribute("role", "separator");
  divider.setAttribute("aria-orientation", "vertical");
  divider.setAttribute("aria-label", text.resize);
  divider.setAttribute("aria-valuemin", "20");
  divider.setAttribute("aria-valuemax", "75");

  const work = element("section", "work");
  work.dataset.tab = "preview";
  const head = element("div", "tabs");
  const versionLabel = element("label", "version");
  const versionSelect = element("select");
  versionSelect.setAttribute("aria-label", text.version);
  versionLabel.append(element("span", "muted", text.version), versionSelect);
  versionSelect.addEventListener("change", () => {
    const n = Number(versionSelect.value);
    if (!S.versions.includes(n)) return;
    S.follow = n === newest();
    S.selected = n;
    renderViewing();
    showVersion(n);
  });
  const tabs = element("div", "tablist");
  tabs.setAttribute("role", "tablist");
  const tabButtons = {};
  for (const key of TABS) {
    const node = button(text.tabs[key], () => setTab(key));
    node.setAttribute("role", "tab");
    tabButtons[key] = node;
    tabs.append(node);
  }
  head.append(versionLabel, tabs);
  // Above the panels, so it shows on every tab and in the phone's Preview pane.
  const outcomeBox = element("div", "notice outcome");
  outcomeBox.hidden = true;
  outcomeBox.setAttribute("role", "status");

  // Preview panel
  const previewPanel = element("div", "panel preview");
  const toolbar = element("div", "toolbar");
  const viewButton = (label, direction) => {
    const node = button(label, () => viewer?.fit(direction));
    node.setAttribute("aria-label", text.viewLabel(label));
    return node;
  };
  toolbar.append(
    button(text.fit, () => viewer?.fit()),
    viewButton(text.top, VIEWS.top),
    viewButton(text.front, VIEWS.front),
    viewButton(text.iso, VIEWS.iso),
  );
  const stage = element("div", "stage");
  const viewport = element("div", "viewport");
  const placeholder = element("div", "placeholder", text.noVersion);
  const overlay = element("div", "overlay");
  overlay.hidden = true;
  overlay.setAttribute("role", "status");
  viewport.append(placeholder, overlay);
  const bodyList = element("ul", "bodies");
  bodyList.setAttribute("aria-label", text.bodies);
  stage.append(viewport, bodyList);
  const info = element("div", "info");
  previewPanel.append(toolbar, stage, info);

  const editPanel = element("div", "panel edit");
  const viewsPanel = element("div", "panel views");
  const checksPanel = element("div", "panel checks");
  const codePanel = element("div", "panel code");
  const codeBox = element("pre", "source");
  codeBox.tabIndex = 0;
  codeBox.setAttribute("aria-label", text.tabs.code);
  codePanel.append(codeBox);
  const filesPanel = element("div", "panel files");

  work.append(
    head,
    outcomeBox,
    previewPanel,
    editPanel,
    viewsPanel,
    checksPanel,
    codePanel,
    filesPanel,
  );
  split.append(chat, divider, work);
  designView.append(designBar, designBanner, designNotice, phoneTabs, split);
  app.append(listView, designView);

  const storedLeft = Number(storage.get("left"));
  const leftWidth =
    storedLeft >= 20 && storedLeft <= 75 ? storedLeft : LEFT_DEFAULT;
  if (leftWidth !== LEFT_DEFAULT)
    split.style.setProperty("--left", `${leftWidth}%`);
  divider.setAttribute("aria-valuenow", String(Math.round(leftWidth)));

  // -- small view helpers --------------------------------------------------------

  /**
   * A notice of one line, or of several (`message` an array): the first, then
   * each other as a paragraph under it. Every line is text, never markup: a
   * run's error comes from the host and may hold anything.
   */
  const setNotice = (node, message, kind = "error") => {
    const lines = (Array.isArray(message) ? message : [message]).filter(
      (line) => typeof line === "string" && line,
    );
    node.hidden = !lines.length;
    node.className = kind === "info" ? "notice info" : "notice";
    node.textContent = lines[0] ?? "";
    for (const line of lines.slice(1)) node.append(element("p", "line", line));
  };
  const busy = (error) => /\(409\)/.test(String(error?.message ?? ""));
  /**
   * A failed run_status: null when asking again may succeed (runStatusFailure
   * "retry"), else `{ notice }`, the page's line asking for a reload (another
   * account), or null for a run the host refuses or does not know.
   */
  const gone = (error) => {
    const failure = runStatusFailure(error);
    if (failure === "retry") return null;
    return { notice: failure === "gone" ? null : text.errors[failure] };
  };
  const call = async (action, payload) => {
    const result = await context.callBackend(action, payload);
    if (signal.aborted) throw new DOMException("closed", "AbortError");
    return result;
  };
  const failNotice = (node, error) => {
    if (signal.aborted) return;
    setNotice(node, busy(error) ? text.errors.busy : text.errors.action);
  };
  const newest = () => S.versions[S.versions.length - 1] ?? 0;

  /** The setup commands, shown while the host runs no sandbox containers. */
  function renderBanner() {
    listBanner.replaceChildren();
    designBanner.replaceChildren();
    if (S.container) return;
    const banner = element("div", "notice info banner");
    banner.setAttribute("role", "status");
    const commands = element("pre");
    commands.textContent = text.container.commands.join("\n");
    banner.append(
      element("strong", "", text.container.title),
      element("p", "", text.container.body),
      commands,
      element("p", "", text.container.after),
    );
    // Only in the view on screen, so the page holds one copy of the commands.
    (S.design ? designBanner : listBanner).append(banner);
  }

  function setOverlay(message, isError = false) {
    // A browser without WebGL keeps saying so once nothing else is to be said.
    if (!message && viewerFailed) {
      message = text.errors.webgl;
      isError = true;
    }
    overlay.hidden = !message;
    overlay.textContent = message ?? "";
    overlay.classList.toggle("error", isError);
  }

  function setTab(key) {
    S.tab = key;
    work.dataset.tab = key;
    for (const [name, node] of Object.entries(tabButtons))
      node.setAttribute("aria-selected", String(name === key));
    // Behind another tab the editor is drawn but not seen (style.js): no key or screen reader goes there.
    editPanel.inert = key !== "edit";
    if (key === "preview") viewer?.resize();
    if (key === "code") renderCode();
    if (key === "edit") editor?.show(S.narrow);
    renderEdits();
  }
  function setPhone(key) {
    S.phone = key;
    app.dataset.phone = key;
    for (const [name, node] of Object.entries(phoneButtons))
      node.setAttribute("aria-selected", String(name === key));
    work.inert = key === "prompt";
    renderPick();
    if (key === "preview") {
      phoneDot.hidden = true;
      if (S.tab === "preview") viewer?.resize();
    }
  }
  setTab("preview");
  setPhone("preview");

  function viewerReady() {
    if (viewer) return viewer;
    if (viewerFailed) return null;
    try {
      viewer = createViewer(viewport, {
        label: text.viewport,
        // No WebGL, or the context was lost: the viewer stays empty from here on.
        onLost: () => {
          viewerFailed = true;
          setOverlay(text.errors.webgl, true);
          renderPlaceholder();
          renderInfo();
        },
        // A body still on screen from the version before is no spot of this one.
        onPick: (pick) => {
          if (pick.version === S.selected) setPick(pick);
        },
      });
    } catch {
      viewerFailed = true;
      setOverlay(text.errors.webgl, true);
      return null;
    }
    return viewer;
  }

  // -- divider and width ----------------------------------------------------------

  const setLeft = (percent) => {
    const clamped = Math.min(75, Math.max(20, percent));
    split.style.setProperty("--left", `${clamped}%`);
    divider.setAttribute("aria-valuenow", String(Math.round(clamped)));
    storage.set("left", String(Math.round(clamped)));
    viewer?.resize();
  };
  divider.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    divider.setPointerCapture(event.pointerId);
    const move = (moved) => {
      const rect = split.getBoundingClientRect();
      if (rect.width > 0)
        setLeft(((moved.clientX - rect.left) / rect.width) * 100);
    };
    const up = () => {
      divider.removeEventListener("pointermove", move);
      divider.removeEventListener("pointerup", up);
      divider.removeEventListener("pointercancel", up);
    };
    divider.addEventListener("pointermove", move);
    divider.addEventListener("pointerup", up);
    divider.addEventListener("pointercancel", up);
  });
  divider.addEventListener("keydown", (event) => {
    const current =
      Number(divider.getAttribute("aria-valuenow")) || LEFT_DEFAULT;
    if (event.key === "ArrowLeft") setLeft(current - 2);
    else if (event.key === "ArrowRight") setLeft(current + 2);
    else return;
    event.preventDefault();
  });

  const widthObserver = new ResizeObserver(() => {
    const narrow = app.clientWidth > 0 && app.clientWidth <= NARROW_PX;
    if (narrow === S.narrow) return;
    S.narrow = narrow;
    app.classList.toggle("narrow", narrow);
    setPhone(narrow ? S.phone : "preview");
    viewer?.resize();
  });
  widthObserver.observe(app);

  // -- run options ------------------------------------------------------------------

  /** What the main chat would send for the chosen model and mode, as the run's context. */
  const runOptions = () => {
    let runContext;
    try {
      runContext = controls?.runContext();
    } catch {
      return {};
    }
    return runContext &&
      typeof runContext === "object" &&
      !Array.isArray(runContext)
      ? { context: runContext }
      : {};
  };

  // -- list view ---------------------------------------------------------------------

  function setView(next) {
    // Leaving the Library stops its export between two requests.
    if (S.library.job && next !== "library") S.library.job.cancelled = true;
    S.view = next;
    libraryToggle.setAttribute("aria-pressed", String(next === "library"));
    trashToggle.setAttribute("aria-pressed", String(next === "trash"));
    listTitle.textContent = next === "library" ? text.library : text.designs;
    loadList();
  }

  async function loadList() {
    // A newer list (or an opened design) replaces this one's work: a slow
    // answer never draws over a newer one, whichever view asked.
    const work = startThumbs();
    const shown = S.view;
    S.library.loading = shown === "library";
    setNotice(listNotice, null);
    libraryBar.hidden = shown !== "library";
    list.replaceChildren(element("li", "empty", text.loading));
    let loaded;
    try {
      loaded =
        shown === "library"
          ? await call("library", {})
          : await call("list_designs", { trash: shown === "trash" });
    } catch (error) {
      if (work !== thumbWork) return;
      stopThumbs();
      list.replaceChildren();
      failNotice(listNotice, error);
      if (shown === "library") renderLibrary(work, []);
      return;
    }
    if (work !== thumbWork) return;
    if (shown === "library") {
      renderLibrary(work, loaded?.designs, loaded?.trash);
      return;
    }
    S.container = loaded?.container !== false;
    S.steps = stepBounds(loaded);
    if (!languagePicker.hidden) renderNewSteps(false);
    renderBanner();
    const designs = loaded?.designs;
    const trash = shown === "trash";
    list.replaceChildren();
    if (!Array.isArray(designs) || !designs.length) {
      list.append(
        element("li", "empty", trash ? text.emptyTrash : text.emptyList),
      );
      return;
    }
    for (const design of designs) {
      if (!design || !ID.test(design.id ?? "")) continue;
      const card = element("li", "card");
      const name = element("span", "name", design.title || text.untitled);
      const time = formatTime(design.deleted_at ?? design.updated_at);
      const meta = element("span", "meta", time);
      // The newest render, decorative: the name and meta line carry the text.
      // A span, because a button holds phrasing content only.
      const thumb =
        files && ID.test(design.thread_id ?? "")
          ? element("span", "thumb")
          : null;
      thumb?.setAttribute("aria-hidden", "true");
      const shown = [thumb, name, languageTag(design), meta].filter(Boolean);
      const actions = element("div", "actions");
      if (trash) {
        card.append(...shown);
        actions.append(
          button(text.restore, () => designAction("restore_design", design)),
          button(text.purge, () => {
            if (
              window.confirm(text.confirmPurge(design.title || text.untitled))
            )
              designAction("purge_design", design);
          }),
        );
      } else {
        const open = element("button", "open");
        open.type = "button";
        open.append(...shown);
        open.addEventListener("click", () => openDesign(design.id));
        card.append(open);
        actions.append(
          button(text.rename, () => renameDesign(design, name)),
          button(text.delete, () => designAction("delete_design", design)),
        );
      }
      card.append(actions);
      list.append(card);
      if (thumb) watchThumb(work, thumb, meta, time, design);
    }
  }

  /** A card's thumbnail: the cached one for this updated_at, else looked up once in view. */
  function watchThumb(work, thumb, meta, time, design) {
    const cached = thumbs.get(design.id);
    if (cached && cached.stamp === design.updated_at)
      showThumb(thumb, meta, time, design, cached.value);
    else
      work.watch(thumb, async () => {
        let value;
        try {
          value = await thumbOf(design, work.signal);
        } catch {
          // Aborted, or the folder could not be listed: a blank box, no notice.
          return;
        }
        if (work === thumbWork) showThumb(thumb, meta, time, design, value);
      });
  }

  // -- the Library ----------------------------------------------------------------------

  /**
   * The Library's cards: a tick box per design with a log, its thumbnail and
   * its log's size, and whether the log is full. Then the trashed designs
   * whose logs still count toward the owner's space, each with Clear log.
   */
  function renderLibrary(work, designs, trash = []) {
    S.library.loading = false;
    S.library.all = (Array.isArray(designs) ? designs : []).filter(
      (design) => isRecord(design) && ID.test(design.id ?? ""),
    );
    // The filters offer what the logged runs hold; a choice still offered stays.
    const told = toldSelect.value;
    const offered = toldNames(S.library.all);
    toldSelect.replaceChildren(
      new Option(text.anyTold, ""),
      ...Object.entries(offered)
        .filter(([, names]) => names.length)
        .map(([kind, names]) => {
          const group = element("optgroup");
          group.label = text.told[kind];
          group.append(...names.map((name) => new Option(name, name)));
          return group;
        }),
    );
    toldSelect.value = Object.values(offered).flat().includes(told) ? told : "";
    S.library.designs = S.library.all.filter((design) =>
      toldAs(design, toldSelect.value),
    );
    S.library.trash = (Array.isArray(trash) ? trash : []).filter(
      (design) => isRecord(design) && ID.test(design.id ?? ""),
    );
    const kept = new Set(
      S.library.designs.filter(exportable).map((design) => design.id),
    );
    S.library.selected = new Set(
      [...S.library.selected].filter((id) => kept.has(id)),
    );
    const chosen = modelSelect.value;
    const names = answeringModels(S.library.all);
    modelSelect.replaceChildren(
      new Option(text.anyModel, ""),
      ...names.map((name) => new Option(name, name)),
    );
    modelSelect.value = names.includes(chosen) ? chosen : "";
    libraryBoxes.clear();
    trashButtons.clear();
    list.replaceChildren();
    if (!S.library.designs.length)
      list.append(element("li", "empty", text.emptyLibrary));
    for (const design of S.library.designs) {
      const ok = exportable(design);
      const card = element("li", ok ? "card" : "card off");
      // The label names the box with the title: the thumbnail is decorative.
      const pick = element("label", "open");
      const box = element("input");
      box.type = "checkbox";
      box.disabled = !ok;
      box.checked = S.library.selected.has(design.id);
      box.addEventListener("change", () => {
        if (box.checked) S.library.selected.add(design.id);
        else S.library.selected.delete(design.id);
        renderSelection();
      });
      libraryBoxes.set(design.id, box);
      const thumb =
        files && ID.test(design.thread_id ?? "")
          ? element("span", "thumb")
          : null;
      thumb?.setAttribute("aria-hidden", "true");
      const row = element("span", "pick");
      row.append(box, element("span", "name", design.title || text.untitled));
      pick.append(...[thumb, row].filter(Boolean));
      const time = formatTime(design.last_at ?? design.updated_at);
      const meta = element("span", "meta", time);
      const names = (value) =>
        (Array.isArray(value) ? value : [])
          .filter((name) => typeof name === "string")
          .join(", ");
      const stats = element(
        "span",
        ok ? "meta stats" : "meta stats muted",
        ok
          ? text.logStats(
              design.runs,
              bytes(design.bytes) || "0 B",
              names(design.provider_models),
              names(design.variants),
              names(design.families),
            )
          : design.detailed === true
            ? text.logOnNoRuns
            : text.noLog,
      );
      // Outside the label, which names the box with the title alone.
      card.append(pick, languageTag(design), meta, stats);
      // Its calls are counted but no longer stored: the export would miss them.
      if (design.full === true)
        card.append(element("span", "meta stats error", text.logFull));
      list.append(card);
      if (thumb) watchThumb(work, thumb, meta, time, design);
    }
    if (S.library.trash.length) {
      const head = element("li", "section");
      head.append(
        element("h2", "", text.trashLogs),
        element("p", "muted", text.trashLogsNote),
      );
      list.append(head);
    }
    for (const design of S.library.trash) {
      const card = element("li", "card off trashed");
      const clear = button(text.clearLog, () => clearTrashedLog(design));
      trashButtons.add(clear);
      const actions = element("div", "actions");
      actions.append(clear);
      card.append(
        element("span", "name", design.title || text.untitled),
        element(
          "span",
          "meta stats",
          text.logStats(design.runs, bytes(design.bytes) || "0 B"),
        ),
        actions,
      );
      list.append(card);
    }
    renderSelection();
  }

  /** Clear a trashed design's log after a confirm; it frees the owner's log space. */
  async function clearTrashedLog(design) {
    if (S.library.job) return;
    if (!window.confirm(text.confirmClear(1, design.title || text.untitled)))
      return;
    const job = { cancelled: false, clearing: true };
    S.library.job = job;
    renderSelection();
    setExportStatus(text.clearing);
    let failed = false;
    try {
      await call("clear_trace", { design_id: design.id });
    } catch {
      failed = true;
    } finally {
      if (S.library.job === job) S.library.job = null;
    }
    if (signal.aborted) return;
    setExportStatus(failed ? text.errors.clear : text.cleared(1), failed);
    if (S.view === "library") loadList();
    else renderSelection();
  }

  /** The select-all box, the count and size line, and what the export bar allows now. */
  function renderSelection() {
    const state = selectionState(S.library.designs, S.library.selected);
    const busy = !!S.library.job;
    selectAll.input.checked = state.all;
    selectAll.input.indeterminate = state.some;
    selectAll.input.disabled = busy || !state.exportable;
    selectionLine.textContent = text.selection(state.count, bytes(state.bytes));
    for (const [id, box] of libraryBoxes) {
      box.checked = S.library.selected.has(id);
      const design = S.library.designs.find((d) => d.id === id);
      box.disabled = busy || !exportable(design);
    }
    exportButton.disabled = busy || !state.count;
    clearButton.disabled = busy || !state.count;
    for (const clear of trashButtons) clear.disabled = busy;
    // Clearing is a few short requests; only an export can be cancelled.
    cancelExport.hidden = !busy || S.library.job.clearing === true;
    for (const input of [
      formatSelect,
      modelSelect,
      toldSelect,
      reasoningOption.input,
      redactOption.input,
      versionsOption.input,
      finishedOption.input,
    ])
      input.disabled = busy;
  }

  const setExportStatus = (message, isError = false) => {
    exportStatus.textContent = message ?? "";
    exportStatus.classList.toggle("error", isError);
  };

  // Object URLs of downloads still being handed over; released on dispose.
  const downloads = new Set();
  /** Hand a file to the browser: a link in the shadow root, clicked once. */
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    downloads.add(url);
    const link = element("a");
    link.href = url;
    link.download = name;
    link.hidden = true;
    app.append(link);
    link.click();
    link.remove();
    later(() => {
      URL.revokeObjectURL(url);
      downloads.delete(url);
    }, REVOKE_MS);
  }

  /**
   * Export the ticked designs' logs: list each design's logged runs, fetch
   * each run's record (EXPORT_CONCURRENCY at a time), turn it into the
   * format's text at once so no record stays in memory, then hand one file
   * to the browser. Cancel stops between two requests.
   */
  async function exportLogs() {
    if (S.library.job) return;
    const designs = S.library.designs.filter(
      (design) => S.library.selected.has(design.id) && exportable(design),
    );
    if (!designs.length) return;
    const format = Object.hasOwn(FORMATS, formatSelect.value)
      ? formatSelect.value
      : "markdown";
    const reasoning = reasoningOption.input.checked;
    const redact = redactOption.input.checked;
    const filters = {
      model: modelSelect.value,
      told: toldSelect.value,
      finished: finishedOption.input.checked,
      versions: versionsOption.input.checked,
    };
    const job = { cancelled: false };
    S.library.job = job;
    const stopped = () => job.cancelled || signal.aborted;
    renderSelection();
    setExportStatus(text.listingRuns);
    try {
      const logged = await mapLimit(
        designs,
        EXPORT_CONCURRENCY,
        async (design) => {
          const answer = await call("trace_runs", { design_id: design.id });
          // A run another model answered, or told otherwise, is not fetched at all.
          return (Array.isArray(answer?.runs) ? answer.runs : []).filter(
            (run) =>
              isRecord(run) &&
              ID.test(run.run_id ?? "") &&
              toldAs(run, filters.told) &&
              (!filters.model ||
                answeredOnlyBy(run.provider_models, filters.model)),
          );
        },
        stopped,
      );
      if (stopped()) return;
      const tasks = designs.flatMap((design, d) =>
        logged[d].map((run, index) => ({ design, run, index: index + 1 })),
      );
      let done = 0;
      // Matching runs that add no line: the log was full during them, or they hold no answer to train on.
      const lineless = { capped: 0, unanswered: 0 };
      setExportStatus(text.exporting(0, tasks.length));
      const converted = await mapLimit(
        tasks,
        EXPORT_CONCURRENCY,
        async ({ design, run, index }) => {
          let answer;
          try {
            answer = await call("export_run", {
              design_id: design.id,
              run_id: run.run_id,
              redact,
            });
          } catch (error) {
            // A run cleared since it was listed has no log any more.
            if (!/\(404\)/.test(String(error?.message ?? ""))) throw error;
          }
          done += 1;
          if (!stopped()) setExportStatus(text.exporting(done, tasks.length));
          const rec = answer?.record;
          if (!isRecord(rec) || rec.schema !== SCHEMA) return null;
          const summary = runSummary(rec);
          if (!keepRun(summary, filters)) return null;
          const parts =
            format === "markdown"
              ? [markdownRun(rec, { reasoning, index })]
              : (format === "openai"
                  ? toOpenAI(rec, { reasoning })
                  : toShareGPT(rec, { reasoning })
                ).map(jsonLine);
          // A run with no usable segment adds no line; say why (noLineReason).
          if (!parts.length) lineless[noLineReason(rec)] += 1;
          return parts.length ? { summary, parts } : null;
        },
        stopped,
      );
      if (stopped()) return;
      const used = [];
      const body = [];
      let runs = 0;
      for (const design of designs) {
        const own = converted.filter(
          (entry, i) => entry && tasks[i].design === design,
        );
        if (!own.length) continue;
        used.push(design);
        runs += own.length;
        if (format === "markdown")
          body.push(
            markdownDesign(
              design,
              own.map((entry) => entry.summary),
            ),
          );
        for (const entry of own) body.push(...entry.parts);
      }
      if (!runs) {
        setExportStatus(
          lineless.capped || lineless.unanswered
            ? text.exportUnstored(lineless.capped, lineless.unanswered)
            : text.exportEmpty,
        );
        return;
      }
      const parts =
        format === "markdown"
          ? [
              markdownHead({
                designs: used.length,
                runs,
                exportedAt: new Date().toISOString(),
              }),
              ...body,
            ]
          : body;
      const name = fileName(format, used, new Date());
      download(new Blob(parts, { type: FORMATS[format].type }), name);
      // Handed to the browser, which may still ask where to save it.
      setExportStatus(
        text.exported(name, runs, lineless.capped, lineless.unanswered),
      );
    } catch {
      if (!signal.aborted) setExportStatus(text.errors.export, true);
    } finally {
      if (job.cancelled && !signal.aborted)
        setExportStatus(text.exportCancelled);
      if (S.library.job === job) S.library.job = null;
      if (!signal.aborted) renderSelection();
    }
  }

  /**
   * Clear the ticked designs' logs after a confirm: every logged run goes,
   * each design's Detailed log switch stays as it is. The Library reloads,
   * so the sizes and tick boxes show what is left.
   */
  async function clearLogs() {
    if (S.library.job) return;
    const designs = S.library.designs.filter(
      (design) => S.library.selected.has(design.id) && exportable(design),
    );
    if (!designs.length) return;
    const only =
      designs.length === 1 ? designs[0].title || text.untitled : null;
    if (!window.confirm(text.confirmClear(designs.length, only))) return;
    const job = { cancelled: false, clearing: true };
    S.library.job = job;
    renderSelection();
    setExportStatus(text.clearing);
    let failed = false;
    try {
      await mapLimit(
        designs,
        EXPORT_CONCURRENCY,
        (design) => call("clear_trace", { design_id: design.id }),
        () => signal.aborted,
      );
    } catch {
      failed = true;
    } finally {
      if (S.library.job === job) S.library.job = null;
    }
    if (signal.aborted) return;
    setExportStatus(
      failed ? text.errors.clear : text.cleared(designs.length),
      failed,
    );
    // Even a partial failure cleared some: show what is left.
    if (S.view === "library") loadList();
    else renderSelection();
  }

  // -- list thumbnails -----------------------------------------------------------------

  function stopThumbs() {
    if (!thumbWork) return;
    thumbWork.controller.abort();
    thumbWork.observer?.disconnect();
    thumbWork = null;
  }

  /**
   * New thumbnail work for one list: a card's lookup starts when the card
   * nears the list's visible part (the list is the scroll container), at most
   * THUMB_CONCURRENCY at a time.
   */
  function startThumbs() {
    stopThumbs();
    const controller = new AbortController();
    const queue = [];
    const starts = new WeakMap();
    let active = 0;
    const work = {
      controller,
      signal: AbortSignal.any([signal, controller.signal]),
      observer: null,
    };
    const pump = () => {
      while (thumbWork === work && active < THUMB_CONCURRENCY && queue.length) {
        const start = queue.shift();
        active += 1;
        start().finally(() => {
          active -= 1;
          pump();
        });
      }
    };
    const enqueue = (node) => {
      const start = starts.get(node);
      if (!start) return;
      starts.delete(node);
      queue.push(start);
      pump();
    };
    if (typeof IntersectionObserver === "function")
      work.observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            work.observer.unobserve(entry.target);
            enqueue(entry.target);
          }
        },
        { root: list, rootMargin: THUMB_MARGIN },
      );
    work.watch = (node, start) => {
      starts.set(node, start);
      if (work.observer) work.observer.observe(node);
      else enqueue(node);
    };
    thumbWork = work;
    return work;
  }

  /** A design's newest render, looked up once per updated_at. */
  async function thumbOf(design, workSignal) {
    const value = await newestRender(async (path) => {
      try {
        return await files.list(design.thread_id, path, { signal: workSignal });
      } catch (error) {
        if (error?.status === 404) return null;
        throw error;
      }
    });
    if (!workSignal.aborted)
      thumbs.set(design.id, { stamp: design.updated_at, value });
    return value;
  }

  function showThumb(thumb, meta, time, design, value) {
    if (!value) {
      thumb.classList.add("none");
      thumb.textContent = text.noRender;
      return;
    }
    let url;
    try {
      url = files.url(design.thread_id, value.entry.path);
    } catch {
      return;
    }
    const image = element("img");
    image.alt = "";
    image.decoding = "async";
    // An image that does not load leaves the blank box.
    image.addEventListener("error", () => image.remove(), { once: true });
    image.src = freshUrl(url, value.entry);
    thumb.replaceChildren(image);
    // The render may be an older version's: the line says which.
    const label = text.versionLabel(value.n, false);
    meta.textContent = time ? `${label} · ${time}` : label;
  }

  async function designAction(action, design) {
    try {
      await call(action, { design_id: design.id });
    } catch (error) {
      failNotice(listNotice, error);
      return;
    }
    loadList();
  }

  /** Swap a title for an input; Enter or leaving saves, Escape cancels. */
  function renameDesign(design, label) {
    if (!design || label.querySelector("input")) return;
    const previous = label.textContent;
    const input = element("input");
    input.type = "text";
    input.value = design.title || "";
    input.maxLength = 200;
    input.setAttribute("aria-label", text.renamePrompt);
    label.replaceChildren(input);
    input.focus();
    input.select();
    let done = false;
    const finish = async (commit) => {
      if (done) return;
      done = true;
      const value = input.value.trim();
      label.textContent = commit && value ? value : previous;
      if (!commit || !value || value === design.title) return;
      try {
        const { design: updated } = await call("rename_design", {
          design_id: design.id,
          title: value,
        });
        design.title = updated?.title ?? value;
        label.textContent = design.title;
      } catch (error) {
        label.textContent = previous;
        failNotice(S.design ? designNotice : listNotice, error);
      }
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") finish(true);
      else if (event.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
  }

  async function createDesign(language) {
    const steps = stepsFrom(newSteps.value, S.steps);
    if (steps === null) {
      renderNewSteps(false);
      newSteps.focus();
      return;
    }
    const controls = [newButton, ...languageChoices, newSteps];
    for (const node of controls) node.disabled = true;
    try {
      // The new design starts from the last choice; the server stores it as the design's.
      // The default step limit is not stored, so the design follows the server's default.
      const { design } = await call("create_design", {
        ...(lastChoice ? { choice: lastChoice } : {}),
        language,
        ...(steps === S.steps.default ? {} : { steps }),
      });
      showLanguages(false);
      if (design?.id) await openDesign(design.id);
    } catch (error) {
      failNotice(listNotice, error);
    } finally {
      for (const node of controls) node.disabled = false;
    }
  }

  // -- run controls ----------------------------------------------------------------------

  /**
   * Mount the host's controls for `design` under its own key, showing
   * `initial` (the design's last prompt's choice from get_design) while this
   * browser stores nothing for the key. Called with the S.design switch, so
   * runOptions() never reads another design's selection.
   */
  function mountControls(design, initial) {
    disposeControls();
    try {
      controls =
        context.composerControls?.mount(runControls, {
          storageKey: designKey(design.id),
          initial: initialOf(initial),
          onChange: (runContext) => {
            if (S.design !== design) return;
            lastChoice = choiceOf(runContext) ?? lastChoice;
            renderDetailed();
          },
        }) ?? null;
    } catch {
      controls = null;
    }
    runControls.hidden = !controls;
  }

  /** Release the controls, keeping what they showed as the last choice. */
  function disposeControls() {
    if (controls) {
      let runContext = null;
      try {
        runContext = controls.runContext();
      } catch {
        runContext = null;
      }
      lastChoice = choiceOf(runContext) ?? lastChoice;
      try {
        controls.dispose();
      } catch {
        /* Already gone with the host. */
      }
    }
    controls = null;
    runControls.hidden = true;
  }

  // -- the detailed log -------------------------------------------------------------------

  async function toggleDetailed() {
    const design = S.design;
    if (!design) return;
    detailButton.disabled = true;
    try {
      const answer = await call("set_detailed", {
        design_id: design.id,
        on: !S.detailed,
      });
      if (S.design === design) S.detailed = answer?.detailed === true;
    } catch (error) {
      if (S.design === design) failNotice(designNotice, error);
    } finally {
      if (S.design === design) {
        detailButton.disabled = false;
        renderDetailed();
      }
    }
  }

  /** The switch's state, and the hint when the chosen mode records no reasoning. */
  function renderDetailed() {
    detailButton.setAttribute("aria-pressed", String(S.detailed));
    let runContext = null;
    try {
      runContext = controls?.runContext() ?? null;
    } catch {
      runContext = null;
    }
    const hint = S.detailed && recordsNoReasoning(runContext);
    detailHint.hidden = !hint;
    detailHint.textContent = hint ? text.flashHint : "";
    const full = S.detailed && S.logFull;
    fullHint.hidden = !full;
    fullHint.textContent = full ? text.logFullHint : "";
  }

  // -- design view ---------------------------------------------------------------------

  // Each design's conversation as last shown, so reopening it is instant and loses nothing.
  const histories = new Map();

  async function openDesign(designId) {
    setNotice(listNotice, null);
    let loaded;
    try {
      loaded = await call("get_design", { design_id: designId });
    } catch (error) {
      failNotice(listNotice, error);
      return;
    }
    if (!ID.test(loaded?.design?.id ?? "")) {
      setNotice(listNotice, text.errors.action);
      return;
    }
    // Here, not before get_design: a failed open stays on the list, whose
    // thumbnails keep loading.
    stopThumbs();
    listView.hidden = true;
    designView.hidden = false;
    setNotice(designNotice, null);
    view?.abort();
    view = new AbortController();
    S.design = loaded.design;
    S.steps = stepBounds(loaded);
    clearAttachments();
    setPick(null);
    renderSteps();
    mountControls(S.design, loaded.choice);
    S.detailed = loaded.detailed === true;
    S.logFull = loaded.log_full === true;
    detailButton.disabled = false;
    S.folder = designFolder(loaded.folder);
    S.container = loaded.container !== false;
    S.versions = [];
    S.selected = null;
    S.follow = true;
    S.loaded = null;
    S.hidden = new Set();
    S.note = null;
    S.lastRun = lastRunOf(loaded.last_run);
    // Set before the first listing renders: a version without report.json is
    // not called stopped while the design's run may still be rendering it.
    S.resuming = ID.test(S.design.run_id ?? "");
    clearOutcome();
    S.history = histories.get(S.design.id) ?? emptyHistory();
    S.finished = null;
    S.loadingOlder = false;
    S.stick = true;
    historyNotice.hidden = true;
    resetHistoryView();
    models.clear();
    reads.clear();
    title.textContent = S.design.title || text.untitled;
    const language = languageOf(S.design);
    designLanguage.className = `lang ${language}`;
    designLanguage.textContent = text.languages[language];
    designLanguage.title = text.languageOf(text.languages[language]);
    usage?.setThread(
      ID.test(S.design.thread_id ?? "") ? S.design.thread_id : null,
    );
    viewer?.reset();
    openEditor(S.design);
    setOverlay(null);
    renderBanner();
    renderPicker();
    renderViewing();
    renderVersion();
    renderRunState();
    renderDetailed();
    renderMessages();
    loadHistory();
    refresh().catch(() => {});
    resumeRun();
  }

  function closeDesign() {
    stopFollowing();
    cancel(historyTimer);
    disposeControls();
    view?.abort();
    view = null;
    loadToken += 1;
    if (S.design) {
      // A run may have rendered while the design was open: look again.
      thumbs.delete(S.design.id);
      remember(histories, S.design.id, S.history);
    }
    S.design = null;
    editor = null;
    clearAttachments();
    setPick(null);
    S.lastRun = null;
    S.resuming = false;
    clearOutcome();
    S.history = emptyHistory();
    S.finished = null;
    resetHistoryView();
    S.loaded = null;
    usage?.setThread(null);
    models.clear();
    reads.clear();
    designView.hidden = true;
    listView.hidden = false;
    viewer?.dispose();
    viewer = null;
    viewerFailed = false;
    setOverlay(null);
    loadList();
  }

  // -- the Edit tab ---------------------------------------------------------------------

  /** A SolidCraft design gets the Edit tab; its editor loads once the tab is chosen. */
  function openEditor(design) {
    editor = null;
    const editable = languageOf(design) === "solidcraft" && files && uploads;
    tabButtons.edit.hidden = !editable;
    work.classList.toggle("editing", !!editable);
    if (S.tab === "edit") setTab("preview");
    if (editable)
      editor = mountEditor(editPanel, {
        text,
        signal: viewSignal(),
        read: readDesign,
        onSave: () => {
          if (S.narrow) setPhone("prompt");
          return saveEdits();
        },
        onChange: renderEdits,
        full: storage.get("editor-size") !== "split",
        onFull: (full) => storage.set("editor-size", full ? "full" : "split"),
      });
    renderEdits();
  }

  /** The design file of the version on screen, as text. */
  async function readDesign(n) {
    const entry = S.loaded?.n === n ? S.loaded.top.get(DESIGN_FILE) : null;
    if (!entry) throw new Error(text.noCode(DESIGN_FILE));
    const data = await files.read(S.design.thread_id, entry.path, {
      signal: viewSignal(),
      maxBytes: MAX_DESIGN_BYTES,
    });
    return new TextDecoder().decode(data);
  }

  function renderEdits() {
    const edits = editor?.state;
    editsNote.hidden = !edits?.edited;
    editsNote.textContent = !edits?.edited
      ? ""
      : edits.behind
        ? text.editor.staysBehind(edits.from)
        : text.editor.goesAlong;
    // No key or screen reader goes to what a full-window editor covers.
    const covered = S.tab === "edit" && !!edits?.full;
    for (const node of [
      designBar,
      designBanner,
      designNotice,
      phoneTabs,
      chat,
      divider,
      head,
      outcomeBox,
    ])
      node.inert = covered;
  }

  /**
   * The design as the user changed it, stored in its uploads for a message to
   * name; null when the message has no change to carry. A failure throws: a
   * message sent without the change would build on the version before it.
   */
  async function storeEdits(design, options) {
    if (!editor?.state.ready) return null;
    S.uploading = true;
    renderRunState();
    try {
      const taken = await editor.take(options);
      if (!taken) return null;
      const [stored] = await uploads.put(design.thread_id, [
        new File([taken.text], editedName(taken.from), {
          type: "application/json",
        }),
      ]);
      const { filename, size } = stored ?? {};
      if (typeof filename !== "string" || !Number.isInteger(size))
        throw new Error("upload");
      const version = taken.from === null ? {} : { version: taken.from };
      return { taken, edited: { filename, size, ...version } };
    } finally {
      S.uploading = false;
      renderRunState();
    }
  }

  /** Make what the user drew the next version: the container copies, renders and checks it. */
  async function saveEdits() {
    const design = S.design;
    if (S.run || S.uploading || !design) return;
    S.note = null;
    const over = newest();
    let edits;
    try {
      edits = await storeEdits(design, { behind: true });
    } catch {
      if (S.design === design) setNotice(designNotice, text.errors.edits);
      return;
    }
    if (!edits || S.design !== design) return;
    const message = text.editor.saveMessage;
    const started = await startRun(
      {
        design_id: design.id,
        text: message,
        edited: edits.edited,
        ...runOptions(),
      },
      message,
    );
    if (started) editor?.keep(edits.taken, over);
  }

  // -- version folders ------------------------------------------------------------------

  const viewSignal = () => AbortSignal.any([signal, view.signal]);

  /** One folder of the design's outputs, or null when it does not exist (yet). */
  async function listFolder(path) {
    try {
      return await files.list(S.design.thread_id, path, {
        signal: viewSignal(),
      });
    } catch (error) {
      if (error?.status === 404) return null;
      throw error;
    }
  }

  /**
   * A file's URL, or null when the host refuses its path. Names come from
   * model-run code, so one the host will not link is left out rather than
   * stopping the rest of the version from showing.
   */
  function fileUrl(entry, options) {
    try {
      return files.url(S.design.thread_id, entry.path, options);
    } catch {
      return null;
    }
  }

  /** A JSON report as an object; undefined when absent, null when unreadable. */
  function readJson(entry) {
    if (!entry) return Promise.resolve(undefined);
    if (typeof entry.size === "number" && entry.size > MAX_JSON_BYTES)
      return Promise.resolve(null);
    const key = fileKey(entry);
    const cached = reads.get(key);
    if (cached) return cached;
    const pending = files
      .read(S.design.thread_id, entry.path, {
        signal: viewSignal(),
        maxBytes: MAX_JSON_BYTES,
      })
      .then(parseJson)
      .catch(() => {
        reads.delete(key);
        return null;
      });
    return remember(reads, key, pending);
  }

  /** A body's STL, parsed in its own Worker by cad-preview's capped parser. */
  function modelOf(entry) {
    const key = fileKey(entry);
    const cached = models.get(key);
    if (cached) return cached;
    const own = viewSignal();
    const pending = files
      .read(S.design.thread_id, entry.path, { signal: own })
      .then((data) => prepareInWorker(data, "stl", own));
    pending.catch(() => models.delete(key));
    return remember(models, key, pending);
  }

  // The run whose final listing is in flight: it may still bring the first new version.
  let settling = null;
  let refreshTimer = 0;
  let refreshing = null;
  let refreshAgain = false;
  const scheduleRefresh = (ms = REFRESH_MS) => {
    cancel(refreshTimer);
    // A failure must not become an unhandled rejection: the next tool result,
    // poll or settle lists the folder again.
    refreshTimer = later(() => refresh().catch(() => {}), ms);
  };

  /** List the design folder and show the chosen version; one listing at a time. */
  function refresh() {
    if (refreshing) {
      refreshAgain = true;
      return refreshing;
    }
    refreshing = (async () => {
      do {
        refreshAgain = false;
        await refreshOnce();
      } while (refreshAgain && S.design && !signal.aborted);
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function refreshOnce() {
    const design = S.design;
    if (!design || !ID.test(design.thread_id ?? "")) return;
    // Each listing follows a step of the run (a tool result, a poll, its end),
    // so the cost in the bar is read again with it.
    usage?.refresh();
    if (!files) {
      setNotice(designNotice, text.errors.noFiles, "info");
      return;
    }
    let entries;
    try {
      entries = await listFolder(S.folder);
    } catch {
      if (S.design === design && !signal.aborted)
        setNotice(designNotice, text.errors.list);
      return;
    }
    if (S.design !== design) return;
    const before = newest();
    S.versions = versionNumbers(entries ?? []);
    if (newest() > before && S.narrow && S.phone !== "preview")
      phoneDot.hidden = false;
    // A run's first new version is shown even when the user was looking at an
    // older one: that is the answer to what they just asked.
    const run = S.run ?? settling;
    if (run && !run.jumped && newest() > run.newestBefore) {
      run.jumped = true;
      S.follow = true;
    }
    const n = pickVersion(S.versions, {
      selected: S.selected,
      follow: S.follow,
    });
    renderPicker(n);
    renderViewing();
    renderPlaceholder();
    await showVersion(n);
  }

  /** Read version `n`'s folder and show it; a newer request supersedes this one. */
  async function showVersion(n) {
    const token = ++loadToken;
    const design = S.design;
    S.selected = n;
    if (S.pick && S.pick.version !== n) setPick(null);
    renderPicker(n);
    // The banner names the version on screen.
    if (S.outcome) renderOutcome();
    if (n === null) {
      S.loaded = null;
      viewer?.keep([]);
      renderVersion();
      return;
    }
    const base = `${S.folder}/v${n}`;
    if (S.loaded?.n !== n) setOverlay(text.loadingVersion(n));
    let entries;
    let views = [];
    let print = [];
    try {
      entries = (await listFolder(base)) ?? [];
      if (hasFolder(entries, "views"))
        views = (await listFolder(`${base}/views`)) ?? [];
      if (hasFolder(entries, "print"))
        print = (await listFolder(`${base}/print`)) ?? [];
    } catch {
      if (token === loadToken && !signal.aborted) {
        setOverlay(null);
        setNotice(designNotice, text.errors.list);
      }
      return;
    }
    if (token !== loadToken || S.design !== design) return;
    const top = filesByName(entries);
    const printFiles = filesByName(print);
    const [report, check, printReport] = await Promise.all([
      readJson(top.get("report.json")),
      readJson(top.get("check.json")),
      readJson(printFiles.get("print.json") ?? top.get("print.json")),
    ]);
    if (token !== loadToken || S.design !== design) return;
    S.loaded = {
      n,
      base,
      top,
      viewFiles: filesByName(views),
      printFiles,
      report,
      check,
      print: printReport,
      bodies: bodiesOf(report, top),
      failed: new Set(),
    };
    renderVersion();
    await drawBodies(token);
  }

  /** Each body's mesh in its colour; a body keeps its mesh until the new one is ready. */
  async function drawBodies(token) {
    const loaded = S.loaded;
    const shown = loaded.bodies.filter((body) => body.file);
    viewer?.keep(shown.map((body) => body.name));
    for (const body of shown) {
      let model;
      try {
        model = await modelOf(loaded.top.get(body.file));
      } catch {
        if (token !== loadToken || signal.aborted) return;
        loaded.failed.add(body.name);
        // An older version's mesh of the same name must not stand in for it.
        viewer?.keep(
          shown
            .filter((other) => !loaded.failed.has(other.name))
            .map((other) => other.name),
        );
        renderBodies();
        continue;
      }
      if (token !== loadToken) return;
      const target = viewerReady();
      if (!target) continue;
      try {
        target.setBody(body.name, model, {
          color: body.color,
          visible: !S.hidden.has(body.name),
          version: loaded.n,
        });
      } catch {
        viewerFailed = true;
      }
    }
    if (token !== loadToken) return;
    setOverlay(null);
    renderPlaceholder();
  }

  function renderPicker(selected = S.selected) {
    const top = newest();
    versionSelect.replaceChildren(
      ...[...S.versions]
        .reverse()
        .map((n) => new Option(text.versionLabel(n, n === top), String(n))),
    );
    versionSelect.value = selected === null ? "" : String(selected);
    versionSelect.disabled = S.versions.length < 2;
    versionLabel.hidden = !S.versions.length;
  }

  function renderViewing() {
    const older = S.selected !== null && S.selected < newest() && !S.follow;
    viewingNote.hidden = !older;
    viewingNote.textContent = older ? text.viewingOlder(S.selected) : "";
  }

  function renderPlaceholder() {
    placeholder.hidden = S.versions.length > 0 || viewerFailed;
  }

  /** A version without report.json: cadkit may be rendering it while a run is active; after, its render stopped. */
  function unreported(n) {
    return unreportedState(!!S.run || S.resuming) === "rendering"
      ? text.rendering(n)
      : text.renderStopped(n);
  }

  /** Say it again when a run starts or ends while such a version is shown. */
  function renderUnreported() {
    if (!S.loaded || S.loaded.report !== undefined) return;
    renderInfo();
    renderChecks();
  }

  function renderVersion() {
    renderBodies();
    renderInfo();
    renderViews();
    renderChecks();
    renderFiles();
    if (S.tab === "code") renderCode();
    editor?.version(S.loaded?.n ?? null);
    renderPlaceholder();
    if (!S.loaded) setOverlay(null);
  }

  function renderBodies() {
    bodyList.replaceChildren();
    const loaded = S.loaded;
    bodyList.hidden = !loaded?.bodies.length;
    if (!loaded) return;
    for (const body of loaded.bodies) {
      const item = element("li", "body");
      const label = element("label");
      const toggle = element("input");
      toggle.type = "checkbox";
      toggle.checked = !S.hidden.has(body.name);
      toggle.disabled = !body.file;
      toggle.setAttribute("aria-label", text.showBody(body.name));
      toggle.addEventListener("change", () => {
        if (toggle.checked) S.hidden.delete(body.name);
        else S.hidden.add(body.name);
        viewer?.setVisible(body.name, toggle.checked);
      });
      const swatch = element("span", "swatch");
      swatch.style.background = body.color;
      label.append(toggle, swatch, element("span", "name", body.name));
      item.append(label);
      const facts = [];
      if (body.size) facts.push(text.size(...body.size.map(fmt)));
      if (body.volume !== null) facts.push(text.volume(fmt(body.volume)));
      if (body.mass !== null) facts.push(text.mass(fmt(body.mass)));
      if (facts.length) item.append(element("span", "meta", facts.join(" · ")));
      if (body.watertight === false && !body.error)
        item.append(element("span", "meta error", text.open));
      if (body.error)
        item.append(element("span", "meta error", text.bodyFailed(body.error)));
      else if (!body.file)
        item.append(element("span", "meta error", text.noStl));
      else if (loaded.failed.has(body.name))
        item.append(element("span", "meta error", text.bodyUnreadable));
      bodyList.append(item);
    }
  }

  function renderInfo() {
    info.replaceChildren();
    const loaded = S.loaded;
    if (!loaded) return;
    const summary = renderSummary(loaded.report);
    info.append(
      element(
        "span",
        "",
        text.summary(loaded.n, loaded.bodies.length, summary?.seconds ?? null),
      ),
    );
    if (loaded.report === undefined)
      info.append(element("span", "muted", unreported(loaded.n)));
    if (!viewerFailed && loaded.bodies.some((body) => body.file))
      info.append(element("span", "muted", text.markHint));
  }

  function renderViews() {
    viewsPanel.replaceChildren();
    const loaded = S.loaded;
    const names = loaded ? viewImages(loaded.viewFiles) : [];
    if (!names.length) {
      viewsPanel.append(element("p", "muted pad", text.noViews));
      return;
    }
    const grid = element("div", "gallery");
    for (const name of names) {
      const entry = loaded.viewFiles.get(name);
      const url = fileUrl(entry);
      if (!url) continue;
      // A rewritten image (views run again) has a new time: the browser fetches it anew.
      const src = freshUrl(url, entry);
      const figure = element("figure");
      const link = element("a");
      link.href = src;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const image = element("img");
      image.src = src;
      image.alt = text.viewAlt(name);
      image.loading = "lazy";
      image.decoding = "async";
      link.append(image);
      figure.append(link, element("figcaption", "", name));
      grid.append(figure);
    }
    viewsPanel.append(
      grid.childElementCount ? grid : element("p", "muted pad", text.noViews),
    );
  }

  function section(heading) {
    const node = element("section", "check");
    node.append(element("h3", "", heading));
    checksPanel.append(node);
    return node;
  }
  const bullets = (items) => {
    const ul = element("ul");
    for (const item of items) ul.append(element("li", "", item));
    return ul;
  };

  function renderChecks() {
    checksPanel.replaceChildren();
    const loaded = S.loaded;
    if (!loaded) {
      checksPanel.append(element("p", "muted pad", text.noChecks));
      return;
    }
    const c = text.checks;
    const render = section(c.render);
    const summary = renderSummary(loaded.report);
    if (loaded.report === undefined)
      render.append(element("p", "muted", unreported(loaded.n)));
    else if (!summary)
      render.append(element("p", "error", c.unreadable("report.json")));
    else {
      if (summary.seconds !== null)
        render.append(element("p", "", c.seconds(fmt(summary.seconds))));
      if (loaded.bodies.length > 1)
        render.append(
          summary.clashes.length
            ? element("p", "error", c.asModelled)
            : element("p", "", c.noOverlap),
        );
      if (summary.clashes.length)
        render.append(
          bullets(
            summary.clashes.map((clash) =>
              c.clash(clash.pair, fmt(clash.volume), clash.where),
            ),
          ),
        );
      if (summary.warnings.length) {
        render.append(
          element("p", "", c.warnings(text.languages[languageOf(S.design)])),
        );
        render.append(bullets(summary.warnings));
      }
      if (summary.echo)
        render.append(element("p", "muted", c.echo(summary.echo)));
    }

    const collisions = section(c.collisions);
    const check = checkSummary(loaded.check);
    if (loaded.check === undefined)
      collisions.append(element("p", "muted", c.notRun("check")));
    else if (!check)
      collisions.append(element("p", "error", c.unreadable("check.json")));
    else {
      collisions.append(
        element(
          "p",
          check.clashes ? "error" : "",
          c.states(fmt(check.states), fmt(check.clashes), check.clearance),
        ),
      );
      if (check.findings.length)
        collisions.append(
          bullets(
            check.findings.map((f) =>
              c.stateClash(f.pose, f.state, f.pair, fmt(f.volume)),
            ),
          ),
        );
      if (check.more)
        collisions.append(element("p", "muted", c.more(check.more)));
    }

    const printing = section(c.print);
    const print = printSummary(loaded.print);
    if (loaded.print === undefined)
      printing.append(element("p", "muted", c.notRun("print")));
    else if (!print)
      printing.append(element("p", "error", c.unreadable("print.json")));
    else {
      if (print.layout && print.bed)
        printing.append(
          element("p", "", c.layout(triple(print.layout), triple(print.bed))),
        );
      if (print.problems.length) {
        printing.append(element("p", "error", c.problems));
        printing.append(bullets(print.problems));
        if (print.more)
          printing.append(element("p", "muted", c.more(print.more)));
      } else printing.append(element("p", "", c.noProblems));
      const slicer = print.slicer;
      printing.append(
        element(
          "p",
          slicer.error ? "error" : "",
          `${c.slicer}: ${
            slicer.error ??
            slicer.skipped ??
            c.sliced(slicer.filament, slicer.time, slicer.settings)
          }`,
        ),
      );
    }
  }

  let codeKey = null;
  async function renderCode() {
    const loaded = S.loaded;
    const file = workingFileOf(S.design);
    const entry = loaded?.top.get(file);
    if (!entry) {
      codeKey = null;
      codeBox.textContent = loaded ? text.noCode(file) : "";
      return;
    }
    if (typeof entry.size === "number" && entry.size > MAX_SOURCE_BYTES) {
      codeKey = null;
      codeBox.textContent = text.codeTooLarge(file);
      return;
    }
    const key = fileKey(entry);
    if (codeKey === key) return;
    codeKey = key;
    codeBox.textContent = text.loading;
    let source;
    try {
      const data = await files.read(S.design.thread_id, entry.path, {
        signal: viewSignal(),
        maxBytes: MAX_SOURCE_BYTES,
      });
      source = new TextDecoder().decode(data);
    } catch {
      source = null;
    }
    if (codeKey !== key) return;
    if (source === null) codeKey = null;
    codeBox.textContent = source ?? text.codeTooLarge(file);
  }

  function renderFiles() {
    filesPanel.replaceChildren();
    const loaded = S.loaded;
    const groups = loaded
      ? [
          ["", loaded.top],
          ["views/", loaded.viewFiles],
          ["print/", loaded.printFiles],
        ].filter(([, group]) => group.size)
      : [];
    if (!groups.length) {
      filesPanel.append(element("p", "muted pad", text.noFiles));
      return;
    }
    const ul = element("ul", "file-list");
    for (const [prefix, group] of groups)
      for (const name of [...group.keys()].sort()) {
        const entry = group.get(name);
        const href = fileUrl(entry, { download: true });
        if (!href) continue;
        const li = element("li");
        const link = element("a", "", `${prefix}${name}`);
        link.href = href;
        link.download = name;
        link.setAttribute("aria-label", text.download(`${prefix}${name}`));
        li.append(link, element("span", "muted", bytes(entry.size)));
        ul.append(li);
      }
    filesPanel.append(
      ul.childElementCount ? ul : element("p", "muted pad", text.noFiles),
    );
  }

  // -- conversation ---------------------------------------------------------------------------

  // Per design and kind ("newest", "older"): only the latest request of each may apply.
  const historyTokens = new Map();
  let historyTimer = 0;

  /** One page of the design's conversation; `before` is the host's cursor, or null for the newest. */
  async function fetchPage(design, before) {
    const payload = { design_id: design.id, limit: HISTORY_PAGE };
    if (before !== null) payload.before_seq = before;
    return pageOf(await call("messages", payload));
  }

  /**
   * Load the design's conversation and merge it into what is shown. The
   * newest load reads back until it meets the rows already shown, so a reload
   * leaves no hole; `older` reads the page before the oldest row shown. A
   * failure keeps every row and offers Retry, unless `quiet` (a refresh while
   * a run streams, which the next one repeats). Resolves true when it merged.
   */
  async function loadHistory({ older = false, quiet = false } = {}) {
    const design = S.design;
    if (!design) return false;
    if (older && (S.loadingOlder || !S.history.hasMore)) return false;
    const key = `${design.id}:${older ? "older" : "newest"}`;
    const token = (historyTokens.get(key) ?? 0) + 1;
    historyTokens.set(key, token);
    const current = () =>
      S.design === design && historyTokens.get(key) === token;
    if (older) {
      S.loadingOlder = true;
      renderMessages();
    }
    try {
      const pages = [];
      if (older) pages.push(await fetchPage(design, S.history.before));
      else {
        const shownNewest =
          S.history.source === "feed" ? newestSeq(S.history.rows) : null;
        let page = await fetchPage(design, null);
        pages.push(page);
        let visible = page.messages.length;
        while (
          current() &&
          pages.length < WALK_PAGES &&
          needsOlder(page, shownNewest, visible)
        ) {
          page = await fetchPage(design, page.next_before_seq);
          pages.push(page);
          visible += page.messages.length;
        }
      }
      if (!current()) return false;
      applyPages(pages, older);
      historyNotice.hidden = true;
      return true;
    } catch {
      if (!current() || signal.aborted) return false;
      if (!quiet) {
        historyRetry.dataset.older = String(older);
        historyNotice.hidden = false;
      }
      return false;
    } finally {
      if (older && S.design === design) {
        S.loadingOlder = false;
        renderMessages();
      }
    }
  }

  /** Merge pages into the history and take the cursor for older rows where it belongs. */
  function applyPages(pages, older) {
    const wasFeed = S.history.source === "feed";
    let rows = S.history.rows;
    for (const page of pages) rows = mergeRows(rows, page.messages).rows;
    const last = pages[pages.length - 1];
    const feed = newestSeq(rows) !== null;
    const history = {
      ...S.history,
      rows,
      source: feed ? "feed" : "checkpoint",
    };
    // An older page moves the cursor; a newest load only sets it when the feed
    // is new here: otherwise the cursor below the oldest row shown stays.
    if (older || (feed && !wasFeed)) {
      history.hasMore = last.source === "feed" && last.has_more;
      history.before = history.hasMore ? last.next_before_seq : null;
    } else if (!feed) {
      history.hasMore = false;
      history.before = null;
    }
    S.history = history;
    settleFinished();
    renderMessages();
  }

  /** While a run streams, read the newest page again once its tool results settle. */
  function scheduleHistory() {
    cancel(historyTimer);
    historyTimer = later(() => loadHistory({ quiet: true }), HISTORY_MS);
  }

  /** What a followed run streamed that the history does not hold yet. */
  const liveOf = (run) =>
    liveView(
      run,
      assistantMessages(run.state),
      toolCalls(run.state),
      S.history.rows,
    );

  /** The ended run leaves the screen once the history holds what it streamed (endedTurnStays). */
  function settleFinished() {
    const run = S.finished;
    if (!run) return;
    if (
      !endedTurnStays(
        run,
        [...run.state.messages.keys()],
        assistantMessages(run.state),
        toolCalls(run.state),
        S.history.rows,
      )
    )
      S.finished = null;
  }

  let messagesFrame = 0;
  function scheduleMessages() {
    if (messagesFrame) return;
    messagesFrame = requestAnimationFrame(() => {
      messagesFrame = 0;
      renderMessages();
    });
  }

  /** A marked spot in a few words: its body and place. */
  const markedText = ({ body, point }) =>
    text.marked(String(body), ...point.map(fmt));

  const callLabel = (name, summary) =>
    summary ? `${name}: ${summary}` : String(name);

  function messageNode(
    role,
    body,
    calls = [],
    { model = "", cut = false } = {},
  ) {
    const node = element("div", `msg ${role}`);
    const who = role === "user" ? text.you : text.assistant;
    // The model that answered, as the feed recorded it.
    node.append(element("div", "who", model ? `${who} · ${model}` : who));
    if (body) node.append(element("div", "text", body));
    if (cut) node.append(element("div", "muted cut", text.shortened));
    for (const label of calls) node.append(element("span", "chip", label));
    return node;
  }

  function historyNode(message) {
    // A question ends the run and waits for the user: shown open, as the
    // assistant's, with its context and numbered options (the middleware's text).
    if (isQuestion(message)) {
      const body = String(message.text ?? "");
      if (!body.trim()) return null;
      const node = element("div", "msg assistant question");
      node.append(element("div", "who", text.asks));
      node.append(element("div", "text", body));
      if (message.truncated === true)
        node.append(element("div", "muted cut", text.shortened));
      return node;
    }
    if (message.role === "tool") {
      const body = String(message.text ?? "");
      if (!body.trim()) return null;
      const node = element("details", "msg tool");
      node.append(
        element(
          "summary",
          "",
          text.toolResult(String(message.tool_name ?? "")),
        ),
        element("pre", "", body),
      );
      return node;
    }
    const calls = (
      Array.isArray(message.tool_calls) ? message.tool_calls : []
    ).map((c) => callLabel(String(c?.name ?? ""), String(c?.summary ?? "")));
    if (message.role === "user" && Array.isArray(message.files))
      for (const name of message.files)
        if (typeof name === "string" && name) calls.push(text.attached(name));
    if (message.role === "user" && isRecord(message.pick))
      calls.push(markedText(message.pick));
    if (!message.text && !calls.length) return null;
    return messageNode(message.role, String(message.text ?? ""), calls, {
      model:
        message.role === "assistant" && typeof message.model === "string"
          ? message.model
          : "",
      cut: message.truncated === true,
    });
  }

  // The history's nodes by row key (null for a row that shows nothing), in row order.
  const historyNodes = new Map();
  let historyKeys = [];

  function resetHistoryView() {
    historyBox.replaceChildren();
    historyNodes.clear();
    historyKeys = [];
  }

  /**
   * Bring the history's DOM in line with S.history.rows: new rows are
   * inserted in place (before the next shown row), so earlier rows appear
   * above without rebuilding what is shown and a run's rows below it.
   */
  function renderHistory() {
    const rows = S.history.rows;
    const keys = rows.map(rowKey);
    if (
      keys.length === historyKeys.length &&
      keys.every((key, i) => key === historyKeys[i])
    )
      return;
    const kept = new Set(keys);
    for (const key of historyKeys)
      if (!kept.has(key)) {
        historyNodes.get(key)?.remove();
        historyNodes.delete(key);
      }
    let next = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      const key = keys[i];
      if (historyNodes.has(key)) {
        next = historyNodes.get(key) ?? next;
        continue;
      }
      const node = historyNode(rows[i]);
      historyNodes.set(key, node);
      if (!node) continue;
      historyBox.insertBefore(node, next);
      next = node;
    }
    historyKeys = keys;
  }

  /** The first history node the reader can see: it stays put when rows arrive above it. */
  function visibleAnchor() {
    for (const node of historyBox.children)
      if (node.offsetTop + node.offsetHeight > messages.scrollTop) return node;
    return null;
  }

  function renderLive() {
    const live = [];
    const run = S.run ?? S.finished;
    if (run) {
      const view = liveOf(run);
      if (view.prompt) live.push(messageNode("user", view.prompt));
      for (const entry of view.assistant)
        live.push(messageNode("assistant", entry.text));
      for (const item of view.calls)
        live.push(
          element(
            "span",
            item.done ? "chip done" : "chip",
            callLabel(item.name, item.summary),
          ),
        );
      if (S.run) live.push(element("div", "working", text.working));
    }
    if (S.note) live.push(element("div", "working note", S.note));
    if (!historyBox.childElementCount && !live.length)
      live.push(
        element(
          "p",
          "muted",
          [
            text.noMessages(text.languages[languageOf(S.design)]),
            editor ? text.editor.orDraw : "",
          ].join(" "),
        ),
      );
    liveBox.replaceChildren(...live);
  }

  function renderMessages() {
    // Follow the bottom only when the reader is there: someone reading
    // earlier messages while a run streams stays where they are.
    const atBottom =
      S.stick ||
      messages.scrollHeight - messages.scrollTop - messages.clientHeight < 40;
    S.stick = false;
    const anchor = atBottom ? null : visibleAnchor();
    const anchorTop = anchor?.offsetTop ?? 0;
    earlierButton.hidden = !S.history.hasMore;
    earlierButton.disabled = S.loadingOlder;
    earlierButton.textContent = S.loadingOlder
      ? text.loadingEarlier
      : text.showEarlier;
    messages.setAttribute("aria-busy", String(!!S.run || S.loadingOlder));
    renderHistory();
    renderLive();
    if (atBottom) messages.scrollTop = messages.scrollHeight;
    else if (anchor?.isConnected)
      messages.scrollTop += anchor.offsetTop - anchorTop;
  }

  composer.addEventListener("submit", (event) => {
    event.preventDefault();
    sendPrompt();
  });
  promptBox.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendPrompt();
    }
  });

  async function sendPrompt() {
    const typed = promptBox.value.trim();
    const attached = S.attachments;
    if ((!typed && !attached.length) || S.run || S.uploading || !S.design)
      return;
    // An image alone is a message too: it asks for a design from it.
    const value = typed || text.attachedOnly;
    const design = S.design;
    S.note = null;
    const stored = await uploadAttachments(design, attached);
    if (!stored || S.design !== design) return;
    // The version on screen rides along: the model is told when it is not the newest.
    const viewing =
      S.selected !== null ? { viewing: S.selected, newest: newest() } : {};
    const pick = S.pick;
    const options = runOptions();
    const carried = stored.map((item) => text.attached(item.filename));
    if (pick) carried.push(markedText(pick));
    const over = newest();
    let edits;
    try {
      edits = await storeEdits(design);
    } catch {
      if (S.design === design) setNotice(designNotice, text.errors.edits);
      return;
    }
    if (S.design !== design) return;
    const started = await startRun(
      {
        design_id: design.id,
        text: value,
        ...viewing,
        ...options,
        ...(stored.length ? { files: stored } : {}),
        ...(pick ? { pick } : {}),
        ...(edits ? { edited: edits.edited } : {}),
      },
      carried.length ? `${value}\n\n${carried.join("  ")}` : value,
    );
    if (started) {
      if (edits) editor?.keep(edits.taken, over);
      promptBox.value = "";
      clearAttachments();
      // A spot marked while the message was on its way is for the one after it.
      if (S.pick === pick) setPick(null);
      // The design ran with this choice: a new design starts from it.
      lastChoice = choiceOf(options.context) ?? lastChoice;
    }
  }

  // -- the marked spot ---------------------------------------------------------------------------

  /** Mark `pick` for the next message in place of the last one; null takes the mark away. */
  function setPick(pick) {
    S.pick = pick;
    viewer?.mark(pick);
    renderPick();
  }

  /** One chip: above the prompt, or over the preview while a phone shows only that. */
  function renderPick() {
    if (S.narrow && S.phone === "preview") viewport.append(pickChip);
    else composer.insertBefore(pickChip, promptBox);
    pickChip.hidden = !S.pick;
    if (!S.pick) {
      pickChip.replaceChildren();
      return;
    }
    const remove = button(
      "×",
      () => {
        setPick(null);
        // The prompt takes no focus while its tab is hidden or a run is going.
        const hidden = S.narrow && S.phone === "preview";
        (hidden || promptBox.disabled ? viewport : promptBox).focus();
      },
      "icon",
    );
    remove.setAttribute("aria-label", text.removeMark(S.pick.body));
    pickChip.replaceChildren(
      element("span", "target"),
      element("span", "name", markedText(S.pick)),
      remove,
    );
  }

  // -- attachments and the step limit -----------------------------------------------------------

  /** Decode in the browser; a photo's orientation is applied before it is redrawn. */
  const imageTools = {
    decode: (file) =>
      createImageBitmap(file, { imageOrientation: "from-image" }),
    async encode(bitmap, width, height) {
      const canvas =
        typeof OffscreenCanvas === "function"
          ? new OffscreenCanvas(width, height)
          : Object.assign(document.createElement("canvas"), { width, height });
      const draw = canvas.getContext("2d");
      // JPEG has no transparency: a sketch on a clear background stays readable on white.
      draw.fillStyle = "#fff";
      draw.fillRect(0, 0, width, height);
      draw.drawImage(bitmap, 0, 0, width, height);
      if (canvas.convertToBlob)
        return canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
      return new Promise((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("encode"))),
          "image/jpeg",
          0.85,
        ),
      );
    },
  };

  async function attachFiles(picked) {
    if (!uploads || !S.design) return;
    const design = S.design;
    const { files: accepted, refused } = addable(
      S.attachments.map((item) => item.source),
      picked,
    );
    setNotice(
      designNotice,
      refused ? text.errors.attachRefused(MAX_ATTACHMENTS) : null,
    );
    for (const source of accepted) {
      let file;
      try {
        file = await prepareImage(source, imageTools);
      } catch {
        if (S.design === design)
          setNotice(designNotice, text.errors.unreadable(source.name));
        continue;
      }
      if (signal.aborted || S.design !== design) return;
      if (S.attachments.length >= MAX_ATTACHMENTS) break;
      S.attachments.push({
        source,
        file,
        url: URL.createObjectURL(file),
        stored: null,
      });
    }
    renderAttachments();
  }

  function removeAttachment(item) {
    URL.revokeObjectURL(item.url);
    S.attachments = S.attachments.filter((other) => other !== item);
    renderAttachments();
    promptBox.focus();
  }

  function clearAttachments() {
    for (const item of S.attachments) URL.revokeObjectURL(item.url);
    S.attachments = [];
    renderAttachments();
  }

  function renderAttachments() {
    attachList.replaceChildren(
      ...S.attachments.map((item) => {
        const row = element("li", "attachment");
        const thumb = element("img");
        thumb.src = item.url;
        thumb.alt = "";
        const remove = button("×", () => removeAttachment(item), "icon");
        remove.setAttribute(
          "aria-label",
          text.removeAttachment(item.file.name),
        );
        remove.disabled = S.uploading || !!S.run;
        row.append(
          thumb,
          element("span", "name", item.file.name),
          element("span", "muted", bytes(item.file.size)),
          remove,
        );
        return row;
      }),
    );
    attachList.hidden = !S.attachments.length;
    attachButton.disabled =
      S.uploading || !!S.run || S.attachments.length >= MAX_ATTACHMENTS;
  }

  /**
   * Store the message's images in the design's uploads, those not stored yet,
   * in one request; the names the host stored them under, or null on failure.
   */
  async function uploadAttachments(design, attached) {
    const pending = attached.filter((item) => !item.stored);
    if (pending.length) {
      if (!uploads || !ID.test(design.thread_id ?? "")) {
        setNotice(designNotice, text.errors.attach);
        return null;
      }
      S.uploading = true;
      renderRunState();
      try {
        const stored = await uploads.put(
          design.thread_id,
          pending.map((item) => item.file),
        );
        if (!Array.isArray(stored) || stored.length !== pending.length)
          throw new Error("upload");
        pending.forEach((item, i) => {
          const { filename, size } = stored[i] ?? {};
          if (typeof filename !== "string" || !Number.isInteger(size))
            throw new Error("upload");
          item.stored = { filename, size };
        });
      } catch {
        if (!signal.aborted && S.design === design)
          setNotice(designNotice, text.errors.attach);
        return null;
      } finally {
        S.uploading = false;
        renderRunState();
      }
    }
    return attached.map((item) => item.stored);
  }

  /** The open design's step limit as the bar shows it: its own, else the default. */
  function renderSteps() {
    const bounds = S.steps;
    const steps = Number.isInteger(S.design?.steps)
      ? S.design.steps
      : bounds.default;
    designSteps.min = String(bounds.min);
    designSteps.max = String(bounds.max);
    designSteps.value = String(steps);
    designSteps.removeAttribute("aria-invalid");
    designStepsField.title = text.stepsHelp(turnsFor(steps));
  }

  async function saveSteps() {
    const design = S.design;
    if (!design) return;
    const steps = stepsFrom(designSteps.value, S.steps);
    if (steps === null) {
      designSteps.setAttribute("aria-invalid", "true");
      setNotice(designNotice, text.stepsInvalid(S.steps.min, S.steps.max));
      return;
    }
    const current = Number.isInteger(design.steps)
      ? design.steps
      : S.steps.default;
    if (steps === current) {
      renderSteps();
      return;
    }
    designSteps.disabled = true;
    try {
      const saved = await call("set_steps", {
        design_id: design.id,
        steps: steps === S.steps.default ? null : steps,
      });
      if (S.design !== design) return;
      if (saved?.design) S.design = { ...design, steps: saved.design.steps };
      setNotice(designNotice, null);
    } catch (error) {
      if (S.design === design) failNotice(designNotice, error);
    } finally {
      designSteps.disabled = false;
      if (S.design === design) renderSteps();
    }
  }

  // -- runs ------------------------------------------------------------------------------------

  function renderRunState() {
    const running = !!S.run;
    sendButton.disabled = running || S.uploading || !S.design;
    stopButton.hidden = !running;
    promptBox.disabled = running || S.uploading;
    runStatus.textContent = S.uploading
      ? text.uploading
      : running
        ? text.working
        : "";
    editor?.setRunning(running || S.uploading);
    renderAttachments();
    renderUnreported();
  }

  async function startRun(payload, prompt) {
    if (S.run) return false;
    setNotice(designNotice, null);
    let started;
    try {
      started = await call("prompt", payload);
    } catch (error) {
      failNotice(designNotice, error);
      return false;
    }
    if (!ID.test(started?.run_id ?? "") || !ID.test(started?.thread_id ?? "")) {
      setNotice(designNotice, text.errors.action);
      return false;
    }
    S.stick = true;
    follow(started.run_id, started.thread_id, "prompt", prompt);
    return true;
  }

  function stopFollowing() {
    if (!S.run) return;
    S.run.controller.abort();
    S.run = null;
  }

  async function stopRun() {
    const run = S.run;
    if (!run) return;
    run.stopped = true;
    try {
      await call("cancel", { design_id: S.design.id, run_id: run.id });
    } catch (error) {
      failNotice(designNotice, error);
    }
  }

  /**
   * On opening a design: follow its active run, or, when it has none, say
   * whether its last run made a version (judgeRun), as after a run the page
   * followed itself.
   */
  async function resumeRun() {
    const design = S.design;
    const runId = design?.run_id;
    if (!design || S.run) return;
    if (!runId || !ID.test(runId)) {
      const last = S.lastRun;
      if (!last) return;
      // run_status of the last run says why the host stopped it, when it did.
      let ended = null;
      let lost = null;
      try {
        ended = await call("run_status", {
          design_id: design.id,
          run_id: last.id,
        });
      } catch (error) {
        // Judged without the host's reason, unless the page must be reloaded first.
        lost = signal.aborted ? null : gone(error)?.notice;
      }
      if (S.design !== design || S.run) return;
      if (lost) {
        setNotice(designNotice, lost);
        return;
      }
      if (isRecord(ended) && ACTIVE.has(ended.status)) return;
      judgeRun({
        id: last.id,
        startedAt: isRecord(ended) ? ended.started_at : null,
        stopReason: isRecord(ended) ? ended.stop_reason : null,
      }).catch(() => {});
      return;
    }
    let answer = null;
    let transient = false;
    let lost = null;
    try {
      answer = await call("run_status", {
        design_id: design.id,
        run_id: runId,
      });
    } catch (error) {
      // A run the host refuses or does not know is not followed, nor one
      // asked for by another account. Any other failure is passing: follow
      // the run, whose polling asks again.
      const failure = signal.aborted ? { notice: null } : gone(error);
      transient = !failure;
      lost = failure?.notice ?? null;
    }
    if (S.design !== design) return;
    S.resuming = false;
    if (S.run) return;
    if (transient || (answer && ACTIVE.has(answer.status))) {
      follow(runId, design.thread_id, "resume");
      return;
    }
    renderUnreported();
    if (lost) setNotice(designNotice, lost);
    if (!isRecord(answer)) return;
    judgeRun({
      id: runId,
      startedAt: answer.started_at,
      stopReason: answer.stop_reason,
    }).catch(() => {});
  }

  /** Follow a run: stream it (or poll), re-list the versions as tools answer, then settle. */
  async function follow(runId, threadId, kind, prompt = null) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    const run = {
      id: runId,
      kind,
      prompt,
      designId: S.design.id,
      controller,
      state: createRunState(),
      // The prompt counts as arrived in a checkpoint history once it holds more user rows.
      usersBefore: userRows(S.history.rows),
      newestBefore: newest(),
      results: 0,
      streamed: false,
      stopped: false,
      // From run_status: when the run started (the design's last run only) and why the host stopped it.
      startedAt: null,
      stopReason: null,
      // Set when run_status answered for another account: the page's line
      // asking for a reload. Whether the run ended is then unknown.
      lostNotice: null,
      // How run_status said the run ended, `{ status, error, stopReason }`;
      // settle turns it into the notice's lines (runEndedLines).
      ended: null,
    };
    S.run = run;
    S.finished = null;
    clearOutcome();
    renderRunState();
    renderMessages();
    if (context.joinRunStream) {
      try {
        for await (const event of context.joinRunStream(threadId, runId, {
          signal: controller.signal,
        })) {
          run.streamed = true;
          foldRunEvent(run.state, event);
          progress(run);
          if (run.state.ended) break;
        }
      } catch {
        if (controller.signal.aborted) return;
        if (run.streamed) setNotice(designNotice, text.errors.stream, "info");
      }
    }
    if (controller.signal.aborted) return;
    // Also after a stream that ended: run_status is where the server clears the design's run.
    await poll(run);
    if (controller.signal.aborted) return;
    signal.removeEventListener("abort", abort);
    await settle(run);
  }

  /** One folded event: redraw the turn, and list the folder again when a tool answered. */
  function progress(run) {
    if (S.run !== run) return;
    scheduleMessages();
    const answered = run.state.results.size;
    if (answered !== run.results) {
      run.results = answered;
      scheduleRefresh();
      // Finished steps move from the live turn into the history.
      scheduleHistory();
    }
  }

  /**
   * Ask run_status until the run ends. A failed ask (the network, a Gateway
   * restarting, a timeout) is asked again on the next poll; a 4xx stops
   * following it: a run the host refuses or does not know, or another
   * account (409), which says to reload. On a 401 the host itself leaves
   * the page for its sign-in.
   */
  async function poll(run) {
    while (!run.controller.signal.aborted) {
      let answer = null;
      try {
        answer = await call("run_status", {
          design_id: run.designId,
          run_id: run.id,
        });
      } catch (error) {
        if (signal.aborted) return;
        const failure = gone(error);
        if (failure) {
          run.lostNotice = failure.notice;
          return;
        }
      }
      if (isRecord(answer)) {
        noteStatus(run, answer);
        if (!ACTIVE.has(answer.status)) {
          // The run may have filled the design's log: say so beside the switch.
          const full = answer.log_full;
          if (typeof full === "boolean" && S.design?.id === run.designId) {
            S.logFull = full;
            renderDetailed();
          }
          // How it ended: a failed run says why under "The run failed.", in
          // the host's words (run_status.error).
          run.ended = {
            status: answer.status,
            error: answer.error,
            stopReason: answer.stop_reason,
          };
          if (answer.status === "error" || answer.status === "interrupted")
            run.state.error = answer.status;
          return;
        }
      }
      // Without a stream, or after it dropped, no tool result says when to
      // look: list on each poll.
      if (!run.streamed || !run.state.ended) scheduleRefresh(0);
      await new Promise((resolve) => later(resolve, POLL_MS));
    }
  }

  /** What run_status says beside the status: the run's start, and why the host stopped it. */
  function noteStatus(run, answer) {
    if (timeOf(answer.started_at) !== null) {
      run.startedAt = answer.started_at;
      if (S.design?.id === run.designId)
        S.lastRun = { id: run.id, started_at: answer.started_at };
    }
    run.stopReason = line(answer.stop_reason) || null;
  }

  async function settle(run) {
    if (S.run !== run) return;
    S.run = null;
    // The turn stays on screen until the history holds it (settleFinished).
    S.finished = run;
    run.controller.abort();
    cancel(refreshTimer);
    cancel(historyTimer);
    renderRunState();
    renderMessages();
    // The history does not wait on the folder listing.
    const history = settleHistory(run, 0);
    settling = run;
    try {
      await refresh();
    } catch {
      // The history is reloaded even when the last version could not be shown.
    } finally {
      settling = null;
    }
    // A version made from the user's changes is open by now; without one they are unsaved again.
    if (S.design?.id === run.designId) editor?.ended();
    if (S.design?.id !== run.designId) {
      await history;
      return;
    }
    // A run whose end the page could not learn may still be working: it is not judged.
    if (run.lostNotice) {
      setNotice(designNotice, run.lostNotice);
      renderMessages();
      await history;
      return;
    }
    // After the listing, so a step-limit stop says "kept" only when it made a version.
    const ended = run.ended
      ? runEndedLines(
          { ...run.ended, made: newest() > (run.newestBefore ?? 0) },
          text.runEnded,
        )
      : [];
    if (ended.length) setNotice(designNotice, ended);
    else if (run.state.error)
      setNotice(
        designNotice,
        run.state.error === "error"
          ? text.runEnded.error
          : String(run.state.error),
      );
    // A run that ended on a question waits for the answer: say that, not
    // that it made no version. A turn that made no version leaves the
    // preview as it was: say so, not nothing.
    if (!run.state.error && askedQuestion(toolCalls(run.state)))
      S.note = text.waitingForAnswer;
    else if (endedWithoutVersion(run, newest())) S.note = text.noNewVersion;
    renderMessages();
    // Every run, prompted or resumed, failed or not: the preview pane says
    // when it made no version, whatever its answer says.
    judgeRun({
      id: run.id,
      startedAt: run.startedAt,
      stopReason: run.stopReason,
    }).catch(() => {});
    await history;
  }

  // -- a run that made no version -----------------------------------------------------------

  // Only the latest judgement applies; a run starting or the design closing drops the others.
  let outcomeToken = 0;

  /** get_design's last_run, or null for anything else. */
  function lastRunOf(value) {
    return isRecord(value) &&
      ID.test(value.id ?? "") &&
      timeOf(value.started_at) !== null
      ? { id: value.id, started_at: value.started_at }
      : null;
  }

  function clearOutcome() {
    outcomeToken += 1;
    S.outcome = null;
    renderOutcome();
  }

  /**
   * Whether the ended run `{ id, startedAt, stopReason }` made a version, from
   * the files alone, so a reload or a reopen says the same as the end of a run
   * the page followed. When it made none, list what it wrote anywhere under
   * the outputs (a bounded search) for the preview pane's banner. Without a
   * start time (a run that is not the design's last, an older backend) it
   * says nothing.
   */
  async function judgeRun(ended) {
    const token = ++outcomeToken;
    S.outcome = null;
    renderOutcome();
    const design = S.design;
    const startedAt =
      ended.startedAt ??
      (S.lastRun?.id === ended.id ? S.lastRun.started_at : null);
    if (!design || !files || S.run || !ID.test(design.thread_id ?? "")) return;
    if (timeOf(startedAt) === null) return;
    const current = () =>
      token === outcomeToken &&
      S.design === design &&
      !S.run &&
      !signal.aborted;
    let numbers = [];
    let newestN = null;
    let newestEntries = null;
    try {
      numbers = versionNumbers((await listFolder(S.folder)) ?? []);
      newestN = numbers.length ? numbers[numbers.length - 1] : null;
      if (newestN !== null)
        newestEntries = (await listFolder(`${S.folder}/v${newestN}`)) ?? [];
    } catch {
      return;
    }
    if (!current()) return;
    if (lastRunOutcome({ newestEntries, startedAt }) !== "none") return;
    const outcome = {
      newest: newestN,
      stopReason: line(ended.stopReason) || null,
      files: [],
      strays: [],
      // The versions every file of the run went into (addedTo), or null.
      added: null,
      truncated: false,
      failed: false,
    };
    try {
      const walked = await walkOutputs(listFolder, {
        // The version on screen is searched too: the run was told it is the one the user means.
        skip: runSearchSkip({
          folder: S.folder,
          newest: newestN,
          shown: S.selected,
          startedAt,
        }),
      });
      outcome.files = filesSince(walked.entries, startedAt);
      outcome.strays = strayRenders(outcome.files, S.folder);
      outcome.truncated = walked.truncated;
      // Only a whole search can say that nothing went anywhere else.
      if (!outcome.truncated && !outcome.strays.length)
        outcome.added = addedTo(outcome.files, S.folder, numbers);
    } catch {
      outcome.failed = true;
    }
    if (!current()) return;
    S.outcome = outcome;
    renderOutcome();
    // On a phone reading the conversation, the Preview tab has news.
    if (S.narrow && S.phone !== "preview") phoneDot.hidden = false;
  }

  /** The banner: no version, why the host stopped the run, where it rendered instead, what it wrote. */
  function renderOutcome() {
    const outcome = S.outcome;
    outcomeBox.replaceChildren();
    outcomeBox.hidden = !outcome;
    if (!outcome) return;
    const t = text.lastRun;
    // An export, check, views or print of existing versions is no warning.
    outcomeBox.className = outcome.added
      ? "notice outcome added"
      : "notice outcome";
    // The version on screen: the one the user picked, else the newest.
    const shown = S.selected ?? outcome.newest;
    outcomeBox.append(
      element(
        "strong",
        "",
        outcome.added ? t.added(outcome.added) : t.none(S.folder, shown),
      ),
    );
    if (outcome.stopReason)
      outcomeBox.append(element("p", "", t.stopped(outcome.stopReason)));
    for (const stray of outcome.strays)
      outcomeBox.append(element("p", "", t.stray(stray.folder, stray.n)));
    if (outcome.failed) {
      outcomeBox.append(element("p", "", t.unlisted));
      return;
    }
    if (!outcome.files.length)
      outcomeBox.append(element("p", "", t.wroteNothing));
    else {
      if (!outcome.added) outcomeBox.append(element("p", "", t.wrote));
      const ul = element("ul");
      for (const entry of outcome.files.slice(0, MAX_RUN_FILES)) {
        const name = entry.path.slice(OUTPUTS.length + 1);
        const li = element("li");
        const href = fileUrl(entry, { download: true });
        if (href) {
          const link = element("a", "", name);
          link.href = href;
          link.download = entry.name;
          link.setAttribute("aria-label", text.download(name));
          li.append(link);
        } else li.append(name);
        if (typeof entry.size === "number")
          li.append(" ", element("span", "muted", bytes(entry.size)));
        ul.append(li);
      }
      if (outcome.files.length > MAX_RUN_FILES)
        ul.append(
          element("li", "muted", t.more(outcome.files.length - MAX_RUN_FILES)),
        );
      outcomeBox.append(ul);
    }
    if (outcome.truncated) outcomeBox.append(element("p", "muted", t.partial));
  }

  /**
   * Merge the newest page after a run; the feed may hold the run's last
   * answer back for its token counts, so look again a few times while the
   * ended turn still shows something the history lacks.
   */
  async function settleHistory(run, tries) {
    const merged = await loadHistory();
    if (!merged || S.finished !== run || tries + 1 >= SETTLE_TRIES) return;
    await new Promise((resolve) => later(resolve, SETTLE_MS));
    if (S.finished === run && S.design?.id === run.designId)
      await settleHistory(run, tries + 1);
  }

  // -- start --------------------------------------------------------------------------------------

  loadList();

  return function dispose() {
    stopFollowing();
    stopThumbs();
    thumbs.clear();
    view?.abort();
    if (S.library.job) S.library.job.cancelled = true;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const url of downloads) URL.revokeObjectURL(url);
    downloads.clear();
    for (const item of S.attachments) URL.revokeObjectURL(item.url);
    S.attachments = [];
    if (messagesFrame) cancelAnimationFrame(messagesFrame);
    widthObserver.disconnect();
    viewer?.dispose();
    viewer = null;
    try {
      controls?.dispose();
    } catch {
      /* Already gone with the host. */
    }
    controls = null;
    histories.clear();
    usage?.dispose();
    usage = null;
    models.clear();
    reads.clear();
    root.replaceChildren();
  };
}

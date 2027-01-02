const SETUP = ["make sandbox-enable MODE=container"];

/**
 * Why the host stopped a run (`AgentRun.stop_reason`), by code. A code not
 * listed reads as the generic line, never as the code itself.
 */
export const STOPPED_EN = {
  loop_capped: "The host stopped it: it kept repeating the same tool calls.",
  token_capped: "The host stopped it: it used up its token budget.",
  recursion_capped: "The host stopped it: it reached its step limit.",
  model_length_capped:
    "The host stopped it: the model's answer reached the model's output length limit.",
  spend_capped: "The host stopped it: it reached a spending cap.",
  safety_capped:
    "The host stopped it: the model's provider ended the answer for safety reasons.",
  deviation_stopped:
    "The host stopped it: the work drifted away from what was asked.",
  subagent_limit_capped:
    "The host stopped it: it started more subagents than allowed.",
  orphan_recovered: "The Gateway restarted during the run, which ended it.",
};
const STOPPED_EN_OTHER = "The host stopped it before it finished.";

export const STOPPED_ZH = {
  loop_capped: "主机停止了它：它一直重复同样的工具调用。",
  token_capped: "主机停止了它：它用完了 token 预算。",
  recursion_capped: "主机停止了它：它达到了步数上限。",
  model_length_capped: "主机停止了它：模型的回答达到了模型的输出长度上限。",
  spend_capped: "主机停止了它：它达到了花费上限。",
  safety_capped: "主机停止了它：模型提供方出于安全原因终止了回答。",
  deviation_stopped: "主机停止了它：工作偏离了请求。",
  subagent_limit_capped: "主机停止了它：它启动的子代理超过了上限。",
  orphan_recovered: "运行期间 Gateway 重启，运行因此结束。",
};
const STOPPED_ZH_OTHER = "主机在它完成之前停止了它。";

/** The line for a stop reason; an unknown code (or a name of Object's own) gets the generic one. */
function stopText(lines, reason) {
  if (typeof reason === "string" && Object.hasOwn(lines, reason))
    return lines[reason];
  return lines === STOPPED_ZH ? STOPPED_ZH_OTHER : STOPPED_EN_OTHER;
}

/** "1 matching run has" or "2 matching runs have", for why a run adds no line. */
const matching = (n) =>
  n === 1 ? "1 matching run has" : `${n} matching runs have`;

const EN = {
  designs: "Designs",
  newDesign: "New design",
  // A design's language, picked on New design and fixed for its life.
  pickLanguage: "Write the new design in",
  languages: {
    openscad: "OpenSCAD",
    cadquery: "CadQuery",
    solidcraft: "SolidCraft",
  },
  languageHelp: {
    openscad: "OpenSCAD with BOSL2: renders fast and makes meshes.",
    cadquery: "CadQuery: true fillets and an editable STEP; renders slower.",
    solidcraft:
      "SolidCraft: exact solids and STEP, and you can change the design by hand in the browser.",
  },
  languageOf: (name) => `Written in ${name}`,
  untitled: "Untitled design",
  trash: "Trash",
  library: "Library",
  libraryNote:
    "Designs whose Detailed log is on record every model call of their runs in full. Tick designs and export their logs, for example to fine-tune a smaller model on a larger one's runs. The file is built in this browser.",
  emptyLibrary: "No designs yet.",
  selectAll: "Select all",
  selection: (count, size) =>
    count ? `${count} selected · ≈ ${size} of logs` : "None selected",
  logStats: (runs, size, models, variants, families) =>
    [
      runs === 1 ? "1 run" : `${runs} runs`,
      size,
      models,
      variants && `variant: ${variants}`,
      families && `family: ${families}`,
    ]
      .filter(Boolean)
      .join(" · "),
  noLog: "No detailed log",
  logOnNoRuns: "Detailed log on · no run recorded yet",
  logFull:
    "Log full: new calls are counted but not stored. Clear logs, those in the Trash too, to record again.",
  trashLogs: "Logs of designs in the Trash",
  trashLogsNote:
    "These logs still count toward your log space until you clear them or delete the design forever.",
  clearLog: "Clear log",
  format: "Format",
  formats: {
    markdown: "Markdown (.md)",
    openai: "OpenAI chat JSONL",
    sharegpt: "ShareGPT JSONL (LLaMA-Factory)",
  },
  includeReasoning: "Include reasoning",
  redactSecrets: "Redact secrets",
  onlyVersions: "Only runs that made a version",
  onlyFinished: "Only finished runs",
  answeredBy: "Answered by",
  anyModel: "Any model",
  toldAs: "Variant or family",
  anyTold: "Any",
  told: { variants: "Variant", families: "Family" },
  exportLogs: "Export",
  cancel: "Cancel",
  listingRuns: "Listing the logged runs…",
  exporting: (done, total) => `Exporting run ${done} of ${total}…`,
  exported: (name, runs, unstored = 0, unanswered = 0) =>
    `Download started: ${name} (${runs === 1 ? "1 run" : `${runs} runs`}).${unstored ? ` ${matching(unstored)} no call stored in full (the detailed log was full) and ${unstored === 1 ? "adds" : "add"} no line.` : ""}${unanswered ? ` ${matching(unanswered)} no model answer to train on and ${unanswered === 1 ? "adds" : "add"} no line.` : ""}`,
  exportEmpty: "No run matched the options; nothing was exported.",
  // Why every matching run adds no line: the log was full during it, or it holds no answer.
  exportUnstored: (unstored, unanswered = 0) => {
    const why = [
      unstored &&
        `${matching(unstored)} no call stored in full, because the detailed log was full`,
      unanswered && `${matching(unanswered)} no model answer to train on`,
    ].filter(Boolean);
    const total = unstored + unanswered;
    return `Nothing was exported: ${why.length === 1 ? "the " : ""}${why.join("; ")}. Markdown still lists ${total === 1 ? "it" : "them"}.`;
  },
  exportCancelled: "Export cancelled.",
  clearLogs: "Clear logs",
  confirmClear: (count, title) =>
    `Delete the detailed log${title ? ` of “${title}”` : `s of ${count} designs`} for good? Every logged run goes; Detailed log stays on or off as it is.`,
  clearing: "Clearing the logs…",
  cleared: (count) =>
    count === 1 ? "Log cleared." : `Logs of ${count} designs cleared.`,
  detailed: "Detailed log",
  detailedHelp:
    "Record every model call of this design's runs in full (prompts, reasoning, tool calls and results), for export from the Library.",
  flashHint: "Flash records no reasoning; pick Reasoning or Pro",
  logFullHint:
    "The detailed log is full: new calls are not recorded. Clear logs in the Library to record again.",
  showEarlier: "Show earlier messages",
  loadingEarlier: "Loading earlier messages…",
  retry: "Retry",
  shortened: "Shortened here.",
  backToDesigns: "Designs",
  rename: "Rename",
  renamePrompt: "Design name",
  delete: "Delete",
  restore: "Restore",
  purge: "Delete forever",
  confirmPurge: (title) => `Delete “${title}” and all its versions for good?`,
  emptyList: "No designs yet. Start one and describe the part you need.",
  emptyTrash: "The trash is empty.",
  noRender: "No render yet",
  loading: "Loading…",
  conversation: "Conversation",
  promptPlaceholder: "Describe the part, or the change you want…",
  send: "Send",
  // The step limit of a design's runs, chosen on New design and changed in its bar.
  steps: "Step limit",
  stepsHelp: (turns) =>
    `About ${turns} model turns per message. Double Plus Ultracode has no limit.`,
  stepsInvalid: (min, max) =>
    `The step limit is a whole number from ${min} to ${max}.`,
  attach: "Attach image",
  attachHelp: (most) =>
    `Attach a sketch or photo, up to ${most} per message. You can also paste or drop one here.`,
  attachments: "Attached images",
  attached: (name) => `📎 ${name}`,
  removeAttachment: (name) => `Remove ${name}`,
  // Sent as the message when the user attaches an image and types nothing.
  attachedOnly: "Design from the attached image.",
  // A spot of the part clicked in the preview, which goes with the next message (pick.js).
  markHint: "Click or tap the part to mark a spot for your next message.",
  marked: (body, x, y, z) => `Marked: ${body} at X ${x}, Y ${y}, Z ${z} mm`,
  removeMark: (body) => `Remove the mark on ${body}`,
  uploading: "Uploading…",
  stop: "Stop",
  you: "You",
  assistant: "Assistant",
  // An ask_clarification result, shown open: the run waits for the answer.
  asks: "The assistant asks",
  toolResult: (name) => `${name || "tool"} result`,
  working: "Working…",
  noMessages: (name) =>
    `Describe a part to start. The model writes it in ${name}, renders and checks each version in this design's container, and the preview shows the newest one.`,
  resize: "Resize panes",
  tabs: {
    prompt: "Prompt",
    preview: "Preview",
    edit: "Edit",
    views: "Views",
    checks: "Checks",
    code: "Code",
    files: "Files",
  },
  version: "Version",
  versionLabel: (n, newest) => (newest ? `v${n} (newest)` : `v${n}`),
  viewingOlder: (n) =>
    `You are looking at v${n}; your next message tells the model so.`,
  fit: "Fit",
  top: "Top",
  front: "Front",
  iso: "Iso",
  viewLabel: (name) => `${name} view`,
  viewport: "3D preview. Drag to rotate, scroll to zoom; arrow keys rotate.",
  bodies: "Bodies",
  showBody: (name) => `Show ${name}`,
  noVersion:
    "No version yet. Each render the model makes appears here as the next version.",
  loadingVersion: (n) => `Loading v${n}…`,
  rendering: (n) =>
    `v${n} has no report.json yet: cadkit is still rendering it, or the render stopped. Showing the STL files it holds.`,
  renderStopped: (n) =>
    `v${n} has no report.json: its render stopped before it finished (an error, or the command's time limit). Showing the STL files it holds; ask the model to render again.`,
  size: (x, y, z) => `${x} × ${y} × ${z} mm`,
  volume: (v) => `${v} mm³`,
  mass: (g) => `≈ ${g} g PLA`,
  open: "not a closed solid",
  bodyFailed: (error) => `did not render: ${error}`,
  bodyUnreadable: "could not be shown",
  noStl: "no STL file",
  summary: (n, bodies, seconds) =>
    `v${n} · ${bodies === 1 ? "1 body" : `${bodies} bodies`}${seconds === null ? "" : ` · rendered in ${seconds} s`}`,
  noViews:
    "No view images for this version. The model writes them with cadkit views.",
  noChecks: "No checks yet: they belong to a version.",
  viewAlt: (name) => `Rendered view ${name}`,
  checks: {
    render: "Render",
    collisions: "Collisions",
    print: "Print",
    seconds: (s) => `Rendered in ${s} s.`,
    warnings: (name) => `${name} warnings`,
    echo: (n) => `${n} echo lines in report.json.`,
    asModelled: "Overlaps as modelled",
    noOverlap: "No overlap between the bodies as modelled.",
    clash: (pair, volume, where) =>
      `${pair}: ${volume} mm³${where ? ` at ${where}` : ""}`,
    states: (states, clashes, clearance) =>
      `${states} states checked, ${clashes === "1" ? "1 overlap" : `${clashes} overlaps`}${clearance === null ? "" : `, clearance ${clearance} mm`}.`,
    stateClash: (pose, state, pair, volume) =>
      `${pose} [${state}]: ${pair} ${volume} mm³`,
    more: (n) => `… ${n} more in the file.`,
    notRun: (command) => `Not run for this version (cadkit ${command}).`,
    unreadable: (name) =>
      `${name} could not be read (missing, malformed or over the size limit); open it from Files.`,
    layout: (size, bed) => `Layout ${size} mm on a ${bed} mm bed.`,
    noProblems: "No print problems: prints without supports on this layout.",
    problems: "Problems",
    slicer: "Slicer",
    sliced: (grams, time, settings) =>
      `${grams ?? "?"} g, ${time ?? "?"}${settings ? ` (${settings})` : ""}`,
  },
  // The Edit tab of a SolidCraft design (editor.js).
  editor: {
    title: "SolidCraft editor",
    orDraw: "Or draw it yourself in the Edit tab.",
    size: "The editor downloads about 110 MB each time it opens. One finger turns the view and two zoom it; drawing is easier on a larger screen.",
    load: "Open the editor",
    full: "Full window",
    leaveFull: "Exit full window",
    starting: "Starting the editor: it downloads about 110 MB…",
    stopped: (reason) => `The editor did not start: ${reason}.`,
    // Shown in the editor's place, by what is in its way (editor.js findEditor).
    notServed: {
      absent: {
        title: "The SolidCraft editor is not running.",
        help: "The assistant can still work on this design. To change it by hand, run this on the host, then try again:",
        command: "make solidcraft",
      },
      stale: {
        title: "DeerFlow was updated, but its web server was not restarted.",
        help: "It does not know the editor yet. Start DeerFlow again on the host the way you usually do, for example with this, then try again:",
        command: "make up",
      },
    },
    opening: (n) => `Opening v${n}…`,
    notOpened: (n, reason) => `v${n} could not be opened here: ${reason}`,
    clean: (n) => (n === null ? "An empty design" : `v${n}`),
    edited: (n) =>
      n === null ? "Your drawing is not saved" : `v${n} with unsaved changes`,
    sent: "On its way to being the next version",
    behind: (from, shown) =>
      `${from === null ? "Your drawing is not saved" : `v${from} with unsaved changes`}; the other tabs show ${shown === null ? "no version" : `v${shown}`}`,
    drop: (n) => `Open v${n} instead`,
    confirmDrop: (from) =>
      `Drop your unsaved ${from === null ? "drawing" : `changes to v${from}`} for good?`,
    save: "Save as next version",
    saveHelp:
      "The design's container renders and checks your changes as the next version. Changes you do not save go with your next message.",
    // Sent as the message, so the model reads it.
    saveMessage:
      "I changed the design by hand in the Edit tab. Make it the next version as it is and tell me what the checks say; change nothing else.",
    goesAlong: "Your changes in the Edit tab go with your next message.",
    staysBehind: (n) =>
      `The Edit tab holds ${n === null ? "an unsaved drawing" : `unsaved changes to v${n}`}, which your next message does not carry.`,
    confirmLeave: "Leave without saving your changes in the Edit tab?",
  },
  noCode: (file) => `This version has no ${file}.`,
  codeTooLarge: (file) =>
    `${file} is too large to show here; download it from Files.`,
  noFiles: "No files yet.",
  download: (name) => `Download ${name}`,
  noNewVersion:
    "The model answered without making a new version, so the preview did not change.",
  waitingForAnswer: "The assistant asked a question; answer it below.",
  // The preview pane's banner when the last run made no version (outcomes.js lastRunOutcome).
  lastRun: {
    none: (folder, shown) =>
      `The last run made no new version: nothing was rendered into ${folder}, so ${shown === null ? "there is nothing to preview" : `the preview still shows v${shown}`}, whatever its answer says.`,
    // Every file the run wrote went into versions it did not make: an export, a check, views or a print layout.
    added: (versions) =>
      `The last run made no new version; it added these files to ${versions.map((n) => `v${n}`).join(", ")}:`,
    stopped: (reason) => stopText(STOPPED_EN, reason),
    stray: (folder, n) =>
      `It rendered into ${folder}/v${n}, which this page does not show.`,
    wrote: "Files it wrote under /mnt/user-data/outputs:",
    more: (n) => `… and ${n} more.`,
    wroteNothing:
      "It wrote no file under /mnt/user-data/outputs; its commands are under “bash result” in the conversation.",
    partial: "Only part of /mnt/user-data/outputs was searched.",
    unlisted: "The files under /mnt/user-data/outputs could not be listed.",
  },
  container: {
    title: "The Designs page needs the CAD container.",
    body: "Each design runs OpenSCAD, the checks and the slicer in its own sandbox container, and this DeerFlow does not run sandbox containers. On the host, run:",
    commands: SETUP,
    after:
      "then restart the Gateway. The CAD image builds itself on that start, in the background.",
  },
  errors: {
    busy: "A run is active on this design. Wait for it or stop it.",
    action: "The request failed. Try again.",
    attach: "The images could not be attached. Try again.",
    edits:
      "Your changes in the Edit tab could not be sent, so nothing was. Try again.",
    attachRefused: (most) =>
      `Only images can be attached, up to ${most} per message.`,
    unreadable: (name) => `${name} could not be read as an image.`,
    webgl: "This browser could not start the 3D preview.",
    stream: "Lost the live stream; the result appears when the run ends.",
    history: "Some messages could not be loaded. Nothing shown was lost.",
    export: "The export failed. Try again.",
    clear: "Some logs could not be cleared. Try again.",
    list: "The design's files could not be listed.",
    noFiles:
      "This DeerFlow version cannot show a design's files. Update DeerFlow to see the versions.",
    // run_status answered 409: no request succeeds until the page is reloaded.
    accountChanged:
      "Another account signed in on this browser, so this page no longer follows the run. Reload the page.",
  },
  // A failed run's notice: this line, then the host's reason under it. A
  // step-limit stop (recursion_capped) is not a failure: `cappedAt` with the
  // limit the host's reason names (else `capped`), the rest of that reason,
  // then `kept` when the run made a version, else `continue`
  // (outcomes.js runEndedLines).
  runEnded: {
    error: "The run failed.",
    interrupted: "The run was stopped.",
    capped: "The run reached its step limit before it finished.",
    cappedAt: (steps) =>
      `The run reached its step limit (${steps} steps) before it finished.`,
    kept: "What it rendered so far is kept. Send a message to continue where it stopped.",
    continue: "Send a message to continue where it stopped.",
  },
};

const ZH = {
  ...EN,
  designs: "设计",
  newDesign: "新建设计",
  pickLanguage: "新设计使用的语言",
  languageHelp: {
    openscad: "OpenSCAD 与 BOSL2：渲染快，生成网格。",
    cadquery: "CadQuery：真正的圆角和可编辑的 STEP；渲染较慢。",
    solidcraft: "SolidCraft：精确实体和 STEP，并可在浏览器中手动修改设计。",
  },
  languageOf: (name) => `使用 ${name} 编写`,
  untitled: "未命名设计",
  trash: "回收站",
  library: "资料库",
  libraryNote:
    "开启了“详细日志”的设计会完整记录其运行中的每次模型调用。勾选设计并导出日志，例如用较大模型的运行来微调较小的模型。文件在此浏览器中生成。",
  emptyLibrary: "还没有设计。",
  selectAll: "全选",
  selection: (count, size) =>
    count ? `已选 ${count} 个 · 日志约 ${size}` : "未选择",
  logStats: (runs, size, models, variants, families) =>
    [
      `${runs} 次运行`,
      size,
      models,
      variants && `变体：${variants}`,
      families && `系列：${families}`,
    ]
      .filter(Boolean)
      .join(" · "),
  noLog: "没有详细日志",
  logOnNoRuns: "详细日志已开启 · 尚无运行记录",
  logFull:
    "日志已满：新的调用只计数、不保存。清除日志（包括回收站中的）后可继续记录。",
  trashLogs: "回收站中设计的日志",
  trashLogsNote: "在清除日志或永久删除设计之前，这些日志仍占用你的日志空间。",
  clearLog: "清除日志",
  format: "格式",
  formats: {
    markdown: "Markdown (.md)",
    openai: "OpenAI 对话 JSONL",
    sharegpt: "ShareGPT JSONL（LLaMA-Factory）",
  },
  includeReasoning: "包含推理过程",
  redactSecrets: "隐去密钥",
  onlyVersions: "仅生成了版本的运行",
  onlyFinished: "仅已完成的运行",
  answeredBy: "回答模型",
  anyModel: "任意模型",
  toldAs: "变体或系列",
  anyTold: "任意",
  told: { variants: "变体", families: "系列" },
  exportLogs: "导出",
  cancel: "取消",
  listingRuns: "正在列出记录的运行…",
  exporting: (done, total) => `正在导出第 ${done} / ${total} 次运行…`,
  exported: (name, runs, unstored = 0, unanswered = 0) =>
    `已开始下载：${name}（${runs} 次运行）。${unstored ? `另有 ${unstored} 次符合条件的运行因详细日志已满、没有完整保存的调用，未生成任何行。` : ""}${unanswered ? `另有 ${unanswered} 次符合条件的运行没有可用于训练的模型回答，未生成任何行。` : ""}`,
  exportEmpty: "没有符合选项的运行，未导出任何内容。",
  exportUnstored: (unstored, unanswered = 0) =>
    `未导出任何内容：${[
      unstored &&
        `${unstored} 次符合条件的运行因详细日志已满，没有完整保存的调用`,
      unanswered && `${unanswered} 次符合条件的运行没有可用于训练的模型回答`,
    ]
      .filter(Boolean)
      .join("；")}。Markdown 仍会列出它们。`,
  exportCancelled: "导出已取消。",
  clearLogs: "清除日志",
  confirmClear: (count, title) =>
    `要彻底删除${title ? `“${title}”` : ` ${count} 个设计`}的详细日志吗？所有记录的运行都会被删除；“详细日志”开关保持原样。`,
  clearing: "正在清除日志…",
  cleared: (count) =>
    count === 1 ? "日志已清除。" : `已清除 ${count} 个设计的日志。`,
  detailed: "详细日志",
  detailedHelp:
    "完整记录此设计运行中的每次模型调用（提示、推理、工具调用和结果），以便在资料库中导出。",
  flashHint: "闪速模式不记录推理过程；请选择思考或 Pro",
  logFullHint:
    "详细日志已满：新的调用不会被记录。在资料库中清除日志后可继续记录。",
  showEarlier: "显示更早的消息",
  loadingEarlier: "正在加载更早的消息…",
  retry: "重试",
  shortened: "此处已截断。",
  backToDesigns: "设计",
  rename: "重命名",
  renamePrompt: "设计名称",
  delete: "删除",
  restore: "恢复",
  purge: "永久删除",
  confirmPurge: (title) => `永久删除“${title}”及其所有版本？`,
  emptyList: "还没有设计。新建一个，描述你需要的零件。",
  emptyTrash: "回收站是空的。",
  noRender: "还没有渲染",
  loading: "加载中…",
  conversation: "对话",
  promptPlaceholder: "描述零件，或你想做的修改…",
  send: "发送",
  steps: "步数上限",
  stepsHelp: (turns) =>
    `每条消息约 ${turns} 轮模型调用。Double Plus Ultracode 没有上限。`,
  stepsInvalid: (min, max) => `步数上限须为 ${min} 到 ${max} 之间的整数。`,
  attach: "附加图片",
  attachHelp: (most) =>
    `附加草图或照片，每条消息最多 ${most} 张。也可以粘贴或拖放到这里。`,
  attachments: "已附加的图片",
  attached: (name) => `📎 ${name}`,
  removeAttachment: (name) => `移除 ${name}`,
  attachedOnly: "根据附加的图片设计。",
  markHint: "点击或轻触零件，为你的下一条消息标记一个位置。",
  marked: (body, x, y, z) => `已标记：${body}，X ${x}、Y ${y}、Z ${z} mm`,
  removeMark: (body) => `移除 ${body} 上的标记`,
  uploading: "上传中…",
  stop: "停止",
  you: "你",
  assistant: "助手",
  asks: "助手提问",
  toolResult: (name) => `${name || "工具"} 结果`,
  working: "处理中…",
  noMessages: (name) =>
    `描述一个零件即可开始。模型用 ${name} 编写，在此设计的容器中渲染并检查每个版本，预览显示最新版本。`,
  resize: "调整窗格大小",
  tabs: {
    prompt: "对话",
    preview: "预览",
    edit: "编辑",
    views: "视图",
    checks: "检查",
    code: "代码",
    files: "文件",
  },
  version: "版本",
  versionLabel: (n, newest) => (newest ? `v${n}（最新）` : `v${n}`),
  viewingOlder: (n) => `你正在查看 v${n}；你的下一条消息会告诉模型。`,
  fit: "适应",
  top: "俯视",
  front: "前视",
  iso: "等轴",
  viewLabel: (name) => `${name}视图`,
  viewport: "3D 预览。拖动旋转，滚轮缩放；方向键旋转。",
  bodies: "部件",
  showBody: (name) => `显示 ${name}`,
  noVersion: "还没有版本。模型的每次渲染都会作为下一个版本显示在这里。",
  loadingVersion: (n) => `正在加载 v${n}…`,
  rendering: (n) =>
    `v${n} 还没有 report.json：cadkit 仍在渲染，或渲染已中止。显示其中已有的 STL 文件。`,
  renderStopped: (n) =>
    `v${n} 没有 report.json：渲染在完成前就停止了（出错，或命令超时）。显示其中已有的 STL 文件；请让模型重新渲染。`,
  mass: (g) => `≈ ${g} g PLA`,
  open: "不是封闭实体",
  bodyFailed: (error) => `未能渲染：${error}`,
  bodyUnreadable: "无法显示",
  noStl: "没有 STL 文件",
  summary: (n, bodies, seconds) =>
    `v${n} · ${bodies} 个部件${seconds === null ? "" : ` · 渲染用时 ${seconds} 秒`}`,
  noViews: "此版本没有视图图片。模型用 cadkit views 生成。",
  noChecks: "还没有检查结果：检查属于某个版本。",
  viewAlt: (name) => `渲染视图 ${name}`,
  checks: {
    ...EN.checks,
    render: "渲染",
    collisions: "碰撞",
    print: "打印",
    seconds: (s) => `渲染用时 ${s} 秒。`,
    warnings: (name) => `${name} 警告`,
    echo: (n) => `report.json 中有 ${n} 行 echo 输出。`,
    asModelled: "建模状态下的重叠",
    noOverlap: "建模状态下各部件之间没有重叠。",
    states: (states, clashes, clearance) =>
      `检查了 ${states} 个状态，${clashes} 处重叠${clearance === null ? "" : `，间隙 ${clearance} mm`}。`,
    more: (n) => `… 文件中还有 ${n} 条。`,
    notRun: (command) => `此版本未运行（cadkit ${command}）。`,
    unreadable: (name) =>
      `无法读取 ${name}（缺失、格式错误或超过大小限制）；请从“文件”中打开。`,
    layout: (size, bed) => `布局 ${size} mm，打印床 ${bed} mm。`,
    noProblems: "没有打印问题：此布局无需支撑即可打印。",
    problems: "问题",
    slicer: "切片",
  },
  editor: {
    title: "SolidCraft 编辑器",
    orDraw: "也可以在“编辑”标签中自己绘制。",
    size: "编辑器每次打开都会下载约 110 MB。单指旋转视图，双指缩放；在较大的屏幕上绘制更方便。",
    load: "打开编辑器",
    full: "铺满窗口",
    leaveFull: "退出铺满窗口",
    starting: "正在启动编辑器：需要下载约 110 MB……",
    stopped: (reason) => `编辑器未能启动：${reason}。`,
    notServed: {
      absent: {
        title: "SolidCraft 编辑器没有运行。",
        help: "助手仍可处理此设计。若要手动修改，请在主机上运行以下命令，然后重试：",
        command: "make solidcraft",
      },
      stale: {
        title: "DeerFlow 已更新，但其 Web 服务器尚未重启。",
        help: "它还不认识编辑器。请在主机上按平时的方式重新启动 DeerFlow，例如运行以下命令，然后重试：",
        command: "make up",
      },
    },
    opening: (n) => `正在打开 v${n}……`,
    notOpened: (n, reason) => `无法在此打开 v${n}：${reason}`,
    clean: (n) => (n === null ? "空白设计" : `v${n}`),
    edited: (n) => (n === null ? "绘制内容尚未保存" : `v${n}，有未保存的更改`),
    sent: "正在成为下一个版本",
    behind: (from, shown) =>
      `${from === null ? "绘制内容尚未保存" : `v${from}，有未保存的更改`}；其他标签显示${shown === null ? "尚无版本" : ` v${shown}`}`,
    drop: (n) => `改为打开 v${n}`,
    confirmDrop: (from) =>
      `永久放弃${from === null ? "未保存的绘制内容" : `对 v${from} 的未保存更改`}？`,
    save: "保存为下一个版本",
    saveHelp:
      "设计的容器会渲染并检查你的更改，作为下一个版本。未保存的更改会随下一条消息一起发送。",
    saveMessage:
      "我在“编辑”标签中手动修改了设计。请按原样把它作为下一个版本，并告诉我检查结果；不要改动其他内容。",
    goesAlong: "你在“编辑”标签中的更改会随下一条消息一起发送。",
    staysBehind: (n) =>
      `“编辑”标签中有${n === null ? "未保存的绘制内容" : `对 v${n} 的未保存更改`}，下一条消息不会包含它。`,
    confirmLeave: "离开而不保存“编辑”标签中的更改？",
  },
  noCode: (file) => `此版本没有 ${file}。`,
  codeTooLarge: (file) => `${file} 太大，无法在此显示；请从“文件”下载。`,
  noFiles: "还没有文件。",
  download: (name) => `下载 ${name}`,
  noNewVersion: "模型这次回答没有生成新版本，所以预览没有变化。",
  waitingForAnswer: "助手提了一个问题，请在下方回答。",
  lastRun: {
    none: (folder, shown) =>
      `上次运行没有生成新版本：没有任何渲染结果写入 ${folder}，所以无论回答怎么说，${shown === null ? "都没有可预览的内容" : `预览仍是 v${shown}`}。`,
    added: (versions) =>
      `上次运行没有生成新版本；它向 ${versions.map((n) => `v${n}`).join("、")} 添加了这些文件：`,
    stopped: (reason) => stopText(STOPPED_ZH, reason),
    stray: (folder, n) => `它渲染到了 ${folder}/v${n}，此页面不显示该文件夹。`,
    wrote: "它在 /mnt/user-data/outputs 下写入的文件：",
    more: (n) => `… 还有 ${n} 个。`,
    wroteNothing:
      "它没有在 /mnt/user-data/outputs 下写入任何文件；它运行的命令在对话中的“bash 结果”里。",
    partial: "只搜索了 /mnt/user-data/outputs 的一部分。",
    unlisted: "无法列出 /mnt/user-data/outputs 下的文件。",
  },
  container: {
    title: "设计页面需要 CAD 容器。",
    body: "每个设计在自己的沙箱容器中运行 OpenSCAD、检查和切片，而此 DeerFlow 没有运行沙箱容器。请在主机上运行：",
    commands: SETUP,
    after: "然后重启 Gateway。CAD 镜像会在启动时于后台自动构建。",
  },
  errors: {
    busy: "此设计有正在进行的运行。请等待或停止它。",
    action: "请求失败，请重试。",
    attach: "无法附加图片，请重试。",
    edits: "“编辑”标签中的更改无法发送，因此什么都没有发送。请重试。",
    attachRefused: (most) => `只能附加图片，每条消息最多 ${most} 张。`,
    unreadable: (name) => `无法将 ${name} 读取为图片。`,
    webgl: "此浏览器无法启动 3D 预览。",
    stream: "实时流已断开；运行结束后会显示结果。",
    history: "部分消息无法加载。已显示的内容没有丢失。",
    export: "导出失败，请重试。",
    clear: "部分日志无法清除，请重试。",
    list: "无法列出此设计的文件。",
    noFiles: "此 DeerFlow 版本无法显示设计的文件。请更新 DeerFlow 以查看版本。",
    accountChanged:
      "此浏览器上登录了另一个账号，此页面不再跟踪这次运行。请重新加载页面。",
  },
  runEnded: {
    error: "运行失败。",
    interrupted: "运行已停止。",
    capped: "运行在完成之前达到了步数上限。",
    cappedAt: (steps) => `运行在完成之前达到了步数上限（${steps} 步）。`,
    kept: "它到目前为止渲染的内容都已保留。发送一条消息，让它从停下的地方继续。",
    continue: "发送一条消息，让它从停下的地方继续。",
  },
};

export function strings(locale) {
  return /^zh\b/i.test(locale ?? "") ? ZH : EN;
}

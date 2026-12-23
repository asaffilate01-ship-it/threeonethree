import {
  schools,
  meta,
  materials,
  studentKeys,
  fields,
  outline,
  validate,
  timing,
} from "./course.js";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  org = new URLSearchParams(location.search).get("org"),
  brand = schools[org] || "Project Compass";
$("#brand").textContent = brand;
let role,
  c,
  id,
  v,
  state,
  history,
  dirty = false,
  i = 0,
  j = 0,
  cost,
  busy = false,
  stop = false;
const say = (t) => ($("#status").textContent = t);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const label = (k) =>
  ({
    count: "Slides per class",
    frequency: "Classes per week",
    support: "Support language / recap",
    version: "Syllabus year and version",
    source: "Source URL or document reference",
    rights: "Permission or licence",
    code: "Qualification / module code",
    board: "Awarding body",
    ids: "Outcome numbers, comma separated",
  })[k] ||
  k[0].toUpperCase() +
    k.slice(1).replace(/[A-Z]/g, (x) => " " + x.toLowerCase());
const field = (k, t = "", area = false, num = false) =>
  "<label>" +
  esc(label(k)) +
  (area
    ? '<textarea dir="auto" data-key="' + k + '">' + esc(t) + "</textarea>"
    : '<input data-key="' +
      k +
      '" type="' +
      (num ? "number" : "text") +
      '" value="' +
      esc(t) +
      '">') +
  "</label>";
const btn = (k, t, primary = false) =>
  '<button type="button" data-action="' +
  k +
  '" class="' +
  (primary ? "primary" : "") +
  '">' +
  esc(t) +
  "</button>";
async function run(fn) {
  if (busy) return;
  busy = true;
  say("Working…");
  main.inert = true;
  try {
    await fn();
    if ($("#status").textContent === "Working…") say("");
  } catch (e) {
    say(e.message || "Unable to continue");
  } finally {
    busy = false;
    main.inert = false;
  }
}
async function api(path, data = {}, blob = false) {
  const r = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ org, id, v, i, ...data }),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error ||
        "Request failed (" + r.status + "). Check your access or refresh.",
    );
  return blob ? r.blob() : r.json();
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function discard() {
  return !dirty || confirm("Discard unsaved changes?");
}
window.onbeforeunload = (e) => {
  if (dirty || busy) {
    e.preventDefault();
    e.returnValue = true;
  }
};
async function library() {
  if (recorder || recognition) return say("Stop recording or dictation first.");
  if (!discard()) return;
  const data = await api("list");
  role = data.role;
  cost = data.cost;
  dirty = false;
  c = null;
  id = v = undefined;
  main.innerHTML =
    "<small>" +
    esc(role.toUpperCase()) +
    "</small><h1>" +
    (role === "manager" ? "Generation allowance" : "Course library") +
    "</h1><section>Group reservations this month · $" +
    (data.reserved / 100).toFixed(2) +
    " / $" +
    (data.cap / 100).toFixed(2) +
    " · " +
    (cost ? "$" + (cost / 100).toFixed(2) + " per request" : "AI disabled") +
    "<p>Conservative reservations, including failed requests. Actual provider charges may differ.</p>" +
    (data.usage || [])
      .map(
        (x) =>
          "<p>" +
          esc(schools[x.org]) +
          " · " +
          x.calls +
          " requests · $" +
          (x.cents / 100).toFixed(2) +
          "</p>",
      )
      .join("") +
    "</section>" +
    (role === "author" ? btn("new", "Create course", true) : "") +
    (data.rows.length
      ? data.rows
          .map(
            (r) =>
              "<section><small>" +
              esc(r.state) +
              " · v" +
              r.v +
              "</small><h2>" +
              esc(r.title) +
              "</h2>" +
              btn("open:" + r.id + ":" + r.v, "Open course") +
              "</section>",
          )
          .join("")
      : role === "manager"
        ? ""
        : "<p>No courses available for this role yet.</p>");
}
$("#home").onclick = () => run(library);
function setup() {
  const defaults = {
    school: brand,
    language: org === "traindirekt" ? "German" : "English",
    support: org === "unipathway" ? "Urdu" : "Recap",
    delivery: "Classroom",
    weeks: 4,
    frequency: 2,
    minutes: 60,
    count: 12,
  };
  main.innerHTML =
    '<h1>Plan a course</h1><section><div class="grid">' +
    meta.map((k) => field(k, defaults[k])).join("") +
    '</div><div class="grid">' +
    ["weeks", "frequency", "minutes", "count"]
      .map((k) => field(k, defaults[k], false, true))
      .join("") +
    '</div></section><section><h2>Syllabus outcomes</h2><p>Choose a text PDF or TXT, or paste authorised content. Enter an approved direct document URL in Source above or choose a local file. Extraction runs on this device. Remove personal data and restricted assessment content.</p><input type="file" aria-label="Syllabus" accept=".txt,.pdf" id="file">' +
    btn("fetchSource", "Load approved source URL") +
    "<details><summary>Extracted source text</summary>" +
    field("extract", "", true) +
    "</details><p>Review suggested outcomes and put one distinct outcome per line. Only these lines and course details are saved.</p>" +
    field("outcomes", "", true) +
    btn("create", "Build teaching schedule", true) +
    "</section>";
  $("#file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 15000000) return say("Choose a file under 15 MB");
    say("Reading syllabus…");
    try {
      let raw = "";
      if (file.name.toLowerCase().endsWith(".pdf")) {
        const pdf = await import("/pdf.mjs");
        pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
        const doc = await pdf.getDocument({
          data: await file.arrayBuffer(),
          isEvalSupported: false,
        }).promise;
        try {
          if (doc.numPages > 200)
            throw Error("Split the document into 200-page sections");
          for (let p = 1; p <= doc.numPages; p++) {
            const page = await doc.getPage(p);
            raw +=
              (await page.getTextContent()).items
                .map((t) => (t.str || "") + (t.hasEOL ? "\n" : " "))
                .join("") + "\n";
          }
        } finally {
          await doc.destroy();
        }
      } else raw = await file.text();
      if (!e.target.isConnected) return;
      $("[data-key=extract]").value = raw;
      const suggestions = [
        ...new Set(
          raw
            .split(/\n/)
            .map((l) => l.trim())
            .filter(
              (l) =>
                /\b(describe|explain|identify|analyse|evaluate|calculate|apply|understand|demonstrate|erklären|beschreiben|berechnen)\b|وضاحت|کریں/iu.test(
                  l,
                ) && l.length <= 500,
            ),
        ),
      ];
      if (!$("[data-key=outcomes]").value)
        $("[data-key=outcomes]").value = suggestions.join("\n");
      dirty = true;
      say(
        raw.trim()
          ? "Review the extracted text and check for missing outcomes."
          : "No readable text. Paste the outcomes manually.",
      );
    } catch (e) {
      say(e.message);
    }
  };
}
const current = () => c.classes[i];
const edit = () => role === "author" && ["draft", "returned"].includes(state);
async function open(uid, version) {
  const r = await api("read", { id: uid, v: version });
  ({ course: c, id, v, state, history } = r);
  dirty = false;
  render();
}
function render() {
  const row = current(),
    l = row.content,
    s = l?.slides[j],
    can = edit(),
    approved = state === "approved",
    assigned = new Set(
      c.classes.filter((x) => x.content).flatMap((x) => x.ids),
    );
  main.innerHTML =
    "<small>" +
    esc(state.toUpperCase()) +
    " · VERSION " +
    v +
    " · " +
    esc(c.code) +
    " / " +
    esc(c.version) +
    "</small><h1>" +
    esc(c.title) +
    '</h1><div class="bar">' +
    (can
      ? btn("save", "Save draft", true) +
        btn("all", "Generate missing classes") +
        btn("submit", "Submit for review")
      : approved && role === "author"
        ? btn("revise", "Reopen as draft")
        : "") +
    btn("docx", "Teacher guide") +
    btn("print", "Print / PDF") +
    (approved
      ? btn("book", "Workbook") +
        btn("html", "Interactive course") +
        btn("paper", "Practice paper") +
        btn("key", "Marking guide") +
        btn("json", "Learner JSON") +
        btn("printStudent", "Learner PDF")
      : "") +
    "</div>" +
    "<details><summary>" +
    assigned.size +
    " / " +
    c.outcomes.length +
    " outcomes mapped to prepared classes</summary><p>" +
    meta.map((k) => esc(label(k)) + ": " + esc(c[k])).join(" · ") +
    "</p><ol>" +
    c.outcomes
      .map(
        (o, k) =>
          "<li>" + esc(o) + (assigned.has(k) ? " ✓" : " — gap") + "</li>",
      )
      .join("") +
    "</ol></details>" +
    "<details><summary>Review history · " +
    esc(history[0]?.comment || state) +
    "</summary>" +
    history
      .map(
        (r) =>
          "<p>v" +
          r.v +
          " · " +
          esc(r.created + " " + r.actor + " · " + r.state + " " + r.comment) +
          (role === "author" && r.v < v
            ? btn("compare:" + r.v, "Compare")
            : "") +
          "</p>",
      )
      .join("") +
    "</details>" +
    (role === "reviewer" && state === "submitted"
      ? "<section>" +
        field("feedback", "", true) +
        btn("return", "Request changes") +
        btn("approve", "Approve for teaching", true) +
        "</section>"
      : "") +
    '<div class="split"><aside aria-label="Schedule">' +
    c.classes
      .map(
        (x, k) =>
          '<button data-action="class:' +
          k +
          '" aria-pressed="' +
          (i === k) +
          '">W' +
          (1 + Math.floor(k / c.frequency)) +
          " · " +
          (k + 1) +
          " / " +
          esc(x.content?.title || "Plan class") +
          "</button>",
      )
      .join("") +
    "</aside><div><section><small>CLASS " +
    (i + 1) +
    " · " +
    c.minutes +
    " MIN</small><h2>" +
    esc(l?.title || "Prepare this class") +
    "</h2>" +
    (can
      ? field("focus", row.focus || "") +
        field("ids", row.ids.map((x) => x + 1).join(", "))
      : "") +
    "<p>" +
    row.ids.map((x) => esc(c.outcomes[x])).join(" • ") +
    '</p><div class="bar">' +
    (can
      ? btn("generate", l ? "Regenerate class" : "Generate class", true) +
        (l ? "" : btn("manual", "Write manually"))
      : "") +
    (l
      ? btn("pptx", "Staff PowerPoint") +
        (approved
          ? btn("share", "Class PowerPoint") +
            btn("teach", "Present", true) +
            btn("practice", "Quiz & revision") +
            btn("record", "Record lesson") +
            btn("transcribe", "Dictate transcript")
          : "")
      : "") +
    '</div><div id="media"></div></section>' +
    (l
      ? '<section><div class="bar">' +
        btn("prev", "←") +
        " Slide " +
        (j + 1) +
        " of " +
        c.count +
        " · " +
        timing(c, j) +
        " min " +
        btn("next", "→") +
        (can ? btn("single", "Regenerate slide") : "") +
        '</div><article class="preview" dir="auto"><h2>' +
        esc(s.title) +
        "</h2><p>" +
        esc(s.body) +
        '</p><strong dir="auto">' +
        esc(s.support) +
        "</strong></article>" +
        (can
          ? fields
              .map((k) => field("slide." + k, s[k], k !== "title"))
              .join("")
              .replaceAll("Slide.title", "Slide title")
              .replaceAll("Slide.body", "Slide text")
              .replaceAll("Slide.notes", "Speaker notes")
              .replaceAll("Slide.support", "Translation / recap")
          : "<p>Speaker notes · " + esc(s.notes) + "</p>") +
        "</section><details><summary>Lesson plan, exercises and teacher materials</summary>" +
        ["title", ...materials]
          .map((k) =>
            can
              ? field(k, l[k], k !== "title")
              : "<h3>" + esc(label(k)) + "</h3><p>" + esc(l[k]) + "</p>",
          )
          .join("") +
        "</details>"
      : "") +
    "</div></div>";
}
main.oninput = (e) => {
  const k = e.target.dataset.key;
  if (!k || k === "feedback") return;
  dirty = true;
  if (!c) return;
  const row = current(),
    val = e.target.value;
  if (k === "focus") row.focus = val;
  else if (k === "ids")
    row.ids = val.split(",").map((x) => Number(x.trim()) - 1);
  else if (k.startsWith("slide.")) {
    row.content.slides[j][k.slice(6)] = val;
    const el = $(
      ".preview " +
        ({ title: "h2", body: "p", support: "strong" }[k.slice(6)] ||
          "missing"),
    );
    if (el) el.textContent = val;
  } else if ([...materials, "title"].includes(k)) row.content[k] = val;
};
async function save() {
  validate(c);
  const r = await api("save", { classes: c.classes });
  v = r.v;
  dirty = false;
  state = "draft";
}
async function generate(action) {
  const todo =
    action === "all"
      ? c.classes.flatMap((x, k) => (x.content ? [] : [k]))
      : [i];
  if (!todo.length) return say("All classes already have material.");
  if (!cost) return say("Generation is disabled. Manual editing is available.");
  if (
    !confirm(
      "Send course metadata and selected outcomes to the AI provider? Existing selected material may be replaced. Reserve $" +
        ((cost * todo.length) / 100).toFixed(2) +
        " for " +
        todo.length +
        " request(s).",
    )
  )
    return;
  if (dirty) await save();
  stop = false;
  try {
    for (const k of todo) {
      if (stop) break;
      say(
        "Preparing class " +
          (k + 1) +
          " of " +
          c.classes.length +
          " · Press Escape to stop after this class.",
      );
      const content = await api("generate", {
        i: k,
        slide: action === "single" ? j : null,
      });
      c.classes[k].content = content;
      dirty = true;
      await save();
    }
    say(
      stop
        ? "Stopped. Completed classes saved."
        : "Generated. Review the teaching and assessment material.",
    );
  } finally {
    await open(id, v);
  }
}
const dialog = $("dialog"),
  canvas = $("canvas"),
  stage = $("#stage");
let drawing = false,
  pen = false,
  mode,
  card = false;
function present(kind) {
  mode = kind;
  card = false;
  if (!dialog.open) dialog.showModal();
  const l = current().content,
    s = l.slides[j];
  stage.innerHTML =
    kind === "teach"
      ? "<small>" +
        esc(brand) +
        " · " +
        (j + 1) +
        " / " +
        c.count +
        " · " +
        timing(c, j) +
        ' min</small><h2 dir="auto">' +
        esc(s.title) +
        '</h2><p dir="auto">' +
        esc(s.body) +
        '</p><small dir="auto">' +
        esc(s.support) +
        "</small>"
      : "<small>Independent practice</small><h2>" +
        esc(l.quiz) +
        '</h2><label>Short answer<input id="response" autocomplete="off"></label>' +
        btn("mark", "Check answer") +
        '<p role="status" id="result"></p><p id="revision">' +
        esc(l.title) +
        "</p>" +
        btn("flip", "Flip revision card") +
        "<details><summary>Homework</summary><p>" +
        esc(l.homework) +
        "</p></details>";
  $("footer").innerHTML =
    (kind === "teach"
      ? btn("prev", "Previous") +
        btn("next", "Next") +
        btn("pen", "Whiteboard") +
        btn("clear", "Clear ink") +
        btn("practice", "Quiz")
      : btn("teach", "Slides")) +
    btn("full", "Full screen") +
    btn("close", "End presentation");
  stage.scrollTop = 0;
  pen = false;
  canvas.className = "";
  resize();
}
function resize() {
  if (dialog.open) {
    canvas.width = stage.clientWidth;
    canvas.height = stage.clientHeight;
  }
}
window.addEventListener("resize", resize);
canvas.onpointerdown = (e) => {
  drawing = true;
  canvas.setPointerCapture(e.pointerId);
  const ctx = canvas.getContext("2d");
  ctx.beginPath();
  ctx.moveTo(e.offsetX, e.offsetY);
};
canvas.onpointermove = (e) => {
  if (drawing) {
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffcf57";
    ctx.lineTo(e.offsetX, e.offsetY);
    ctx.stroke();
  }
};
canvas.onlostpointercapture = () => (drawing = false);
dialog.onclose = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  render();
};
window.onkeydown = (e) => {
  if (e.key === "Escape") stop = true;
  if (
    dialog.open &&
    mode === "teach" &&
    ["ArrowRight", "ArrowLeft"].includes(e.key)
  )
    move(e.key === "ArrowRight" ? 1 : -1);
};
function move(d) {
  j = Math.max(0, Math.min(c.count - 1, j + d));
  if (dialog.open) present("teach");
  else render();
}
function printCourse(staff) {
  const root = document.createElement("div");
  root.className = "print";
  root.innerHTML =
    "<h1>" +
    esc(c.title) +
    "</h1>" +
    esc(
      brand +
        " · " +
        state +
        " · " +
        c.version +
        (staff ? " · TEACHER" : " · WORKBOOK"),
    ) +
    c.classes
      .map(
        ({ content: l, ids }, k) =>
          "<div><h2>" +
          (k + 1) +
          " · " +
          esc(l?.title || "Plan") +
          "</h2>" +
          ids.map((x) => esc(c.outcomes[x])).join("<br>") +
          (l
            ? (staff ? materials : studentKeys)
                .map((key) => "<h3>" + esc(label(key)) + "</h3>" + esc(l[key]))
                .join("") +
              l.slides
                .map(
                  (s) =>
                    "<h3>" +
                    esc(s.title) +
                    "</h3>" +
                    esc(
                      s.body + "\n" + s.support + (staff ? "\n" + s.notes : ""),
                    ),
                )
                .join("")
            : "") +
          "</div>",
      )
      .join("");
  document.body.append(root);
  window.print();
  root.remove();
}
let recorder, recognition;
async function media(op) {
  if (
    !confirm(
      "Record only authorised participants with consent. Screen capture may include private information. Speech recognition can process audio externally. Continue?",
    )
  )
    return;
  const panel = $("#media");
  if (op === "record") {
    if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
      throw Error("Recording unavailable in this browser.");
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
    });
    const cleanup = () => stream.getTracks().forEach((t) => t.stop());
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getAudioTracks().forEach((t) => stream.addTrack(t));
      const parts = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => {
        cleanup();
        download(
          new Blob(parts, { type: recorder.mimeType }),
          "lesson." + (recorder.mimeType.includes("mp4") ? "mp4" : "webm"),
        );
        recorder = null;
        panel.replaceChildren();
      };
      stream.getVideoTracks()[0].onended = () => {
        if (recorder?.state === "recording") recorder.stop();
      };
      recorder.start(1000);
      panel.innerHTML = btn("stopRecord", "Stop and download recording");
    } catch (e) {
      cleanup();
      throw e;
    }
  } else {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) throw Error("Browser speech recognition unavailable.");
    recognition = new Speech();
    recognition.lang = /german|deutsch/i.test(c.language)
      ? "de-DE"
      : /urdu/i.test(c.language)
        ? "ur-PK"
        : "en-GB";
    recognition.continuous = true;
    panel.innerHTML =
      '<textarea aria-label="Transcript"></textarea>' +
      btn("stopText", "Stop dictation") +
      btn("downloadText", "Download transcript");
    recognition.onresult = (e) => {
      for (let k = e.resultIndex; k < e.results.length; k++)
        panel.querySelector("textarea").value +=
          e.results[k][0].transcript + " ";
    };
    recognition.onerror = () =>
      say("Speech recognition failed. Check browser permissions.");
    recognition.onend = () => (recognition = null);
    recognition.start();
  }
}
async function act(value) {
  const [a, p, q] = value.split(":");
  if (a === "fetchSource") {
    const file = await api(
      "source",
      { url: $("[data-key=source]").value.trim() },
      true,
    );
    const files = new DataTransfer();
    files.items.add(
      new File(
        [file],
        file.type === "application/pdf" ? "source.pdf" : "source.txt",
      ),
    );
    $("#file").files = files.files;
    return $("#file").onchange({ target: $("#file") });
  }
  if (a === "compare") {
    const { changes } = await api("compare", { previous: Number(p) });
    return say(
      changes.length
        ? "Changed classes since v" + p + ": " + changes.join(", ")
        : "No class material changed since v" + p + ".",
    );
  }
  if (a === "new") return setup();
  if (a === "create") {
    const data = Object.fromEntries(
      [...main.querySelectorAll("[data-key]")].map((x) => [
        x.dataset.key,
        x.type === "number" ? Number(x.value) : x.value.trim(),
      ]),
    );
    data.outcomes = data.outcomes
      .split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    const result = await api("create", { course: outline(data) });
    i = j = 0;
    return open(result.id, 1);
  }
  if (a === "open") {
    i = j = 0;
    return open(p, Number(q));
  }
  if (a === "class") {
    i = Number(p);
    j = 0;
    return render();
  }
  if (a === "manual") {
    current().content = {
      title: "",
      ...Object.fromEntries(materials.map((k) => [k, ""])),
      slides: Array.from({ length: c.count }, () => ({
        title: "",
        body: "",
        support: "",
        notes: "",
      })),
    };
    dirty = true;
    render();
    $("main details:last-child").open = true;
    return;
  }
  if (["single", "all", "generate"].includes(a)) return generate(a);
  if (a === "save") {
    await save();
    return open(id, v);
  }
  if (a === "submit" || a === "revise") {
    if (
      !confirm(
        a === "revise"
          ? "Reopening removes the current version from the teaching library until approved again. Continue?"
          : "Send this course for independent review?",
      )
    )
      return;
    if (a === "submit") {
      validate(c, true);
      if (dirty) await save();
    }
    const r = await api(a);
    return open(id, r.v);
  }
  if (a === "approve" || a === "return") {
    const r = await api("review", {
      approve: a === "approve",
      comment: $("[data-key=feedback]").value,
    });
    return open(id, r.v);
  }
  if (
    ["pptx", "share", "docx", "book", "json", "html", "paper", "key"].includes(
      a,
    )
  ) {
    if (dirty) throw Error("Save changes before exporting.");
    const format =
        { share: "pptx", book: "docx", paper: "practice", key: "practice" }[
          a
        ] || a,
      staff = ["pptx", "docx", "key"].includes(a);
    const blob = await api("export", { format, staff }, true);
    return download(
      blob,
      org +
        "-" +
        id +
        "-v" +
        v +
        "-" +
        (format === "pptx" ? "class-" + (i + 1) + "-" : "") +
        (staff ? "staff" : "learner") +
        "." +
        (format === "practice" ? "docx" : format),
    );
  }
  if (a === "print" || a === "printStudent") return printCourse(a === "print");
  if (a === "record" || a === "transcribe") return media(a);
  if (a === "stopRecord") return recorder.stop();
  if (a === "stopText") return recognition?.stop();
  if (a === "downloadText")
    return download(new Blob([$("#media textarea").value]), "transcript.txt");
  if (a === "next" || a === "prev") return move(a === "next" ? 1 : -1);
  if (a === "teach" || a === "practice") return present(a);
  if (a === "full") return dialog.requestFullscreen();
  if (a === "close") return dialog.close();
  if (a === "pen") {
    pen = !pen;
    canvas.classList.toggle("draw", pen);
    $("[data-action=pen]").setAttribute("aria-pressed", String(pen));
  }
  if (a === "clear") resize();
  if (a === "flip")
    $("#revision").textContent = (card = !card)
      ? current().content.revision
      : current().content.title;
  if (a === "mark") {
    const norm = (x) => x.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    $("#result").textContent =
      norm($("#response").value) === norm(current().content.answer)
        ? "Exact match."
        : "No exact match. Review the explanation with your teacher.";
  }
}
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-action]")?.dataset.action;
  if (!a) return;
  if (
    (recorder || recognition) &&
    ![
      "stopRecord",
      "stopText",
      "downloadText",
      "teach",
      "practice",
      "full",
      "close",
      "next",
      "prev",
      "pen",
      "clear",
      "flip",
      "mark",
    ].includes(a)
  )
    return say("Stop recording or dictation first.");
  run(() => act(a));
});
run(library);

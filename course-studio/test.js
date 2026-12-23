import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { service } from "./server.js";
import { outline, materials, timing, validate, schools } from "./web/course.js";
const zip = createRequire(import.meta.url)("jszip");
export const course = outline({
  title: "Number systems",
  school: "Technology",
  board: "Internal",
  code: "CS1",
  version: "2027",
  source: "Synthetic",
  rights: "Original",
  language: "English",
  support: "Urdu",
  level: "Introductory",
  delivery: "Classroom",
  weeks: 1,
  frequency: 1,
  minutes: 50,
  count: 3,
  outcomes: ["Convert numbers"],
});
export const lesson = {
  ...Object.fromEntries(materials.map((k) => [k, k])),
  title: "Binary numbers",
  answer: "secret solution",
  slides: ["Place values", "Convert 5", "Try 7"].map((title) => ({
    title,
    body: "Use powers of two.",
    notes: "private teacher text",
    support: "اعداد",
  })),
};
export const env = {
  STUDIO_DB: ":memory:",
  STUDIO_ORIGIN: "https://studio.invalid",
  STUDIO_PROXY_KEY: "x".repeat(40),
  STUDIO_MEMBERS: JSON.stringify([
    ...["author", "teacher", "reviewer"].map((role) => ({
      subject: role,
      role,
      org: "unipathway",
    })),
    { subject: "other", role: "author", org: "skillfinch" },
    { subject: "boss", role: "manager", org: "compass" },
  ]),
  STUDIO_MODEL: "synthetic",
  LOVABLE_API_KEY: "synthetic",
  STUDIO_MONTH_CENTS: "20",
  STUDIO_MAX_CALL_CENTS: "10",
};
test("coverage, timing and institution registry", () => {
  assert.equal(Object.keys(schools).length, 8);
  assert.equal(
    [0, 1, 2].reduce((a, i) => a + timing(course, i), 0),
    50,
  );
  assert.throws(() => validate(course, true));
  assert.throws(() =>
    validate(
      {
        ...course,
        outcomes: ["a", "b"],
        classes: [{ content: lesson, ids: [0] }],
      },
      true,
    ),
  );
});
test("author → review → classroom, limits and isolation", async (t) => {
  const server = service(env, async (input) =>
    input.replace ? lesson.slides[0] : lesson,
  );
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  async function call(path, subject, extra = {}, status = 200) {
    const res = await fetch(base + "/" + path, {
      method: "POST",
      headers: {
        origin: env.STUDIO_ORIGIN,
        "content-type": "application/json",
        "x-studio-key": env.STUDIO_PROXY_KEY,
        "x-studio-subject": subject,
      },
      body: JSON.stringify({ org: "unipathway", ...extra }),
    });
    assert.equal(res.status, status, path + " " + subject);
    if (extra.format === "html" && res.ok) return res.text();
    if (res.headers.get("content-type").includes("application/json"))
      return res.json();
    const archive = await zip.loadAsync(await res.arrayBuffer());
    return (
      await Promise.all(
        Object.values(archive.files)
          .filter((f) => f.name.endsWith(".xml"))
          .map((f) => f.async("string")),
      )
    ).join("");
  }
  assert.equal((await fetch(base)).status, 401);
  const { id } = await call("create", "author", { course });
  const b = { id, v: 1, i: 0 };
  await call("read", "teacher", b, 403);
  await call("read", "other", { ...b, org: "skillfinch" }, 403);
  await call("read", "other", b, 403);
  await call("submit", "author", b, 422);
  const content = await call("generate", "author", b);
  await call("save", "author", { ...b, classes: [{ ids: [0], content }] });
  await call("save", "author", b, 409);
  b.v++;
  await call("generate", "author", { ...b, slide: 1 });
  await call("generate", "author", b, 429);
  assert.equal((await call("list", "boss", { org: "compass" })).reserved, 20);
  await call("export", "author", { ...b, format: "pptx" }, 403);
  await call("submit", "author", b);
  b.v++;
  await call("review", "author", b, 403);
  await call("review", "reviewer", { ...b, comment: "Check examples" });
  b.v++;
  await call("submit", "author", b);
  b.v++;
  await call("review", "reviewer", { ...b, comment: "Checked", approve: true });
  b.v++;
  const html = await call("export", "teacher", { ...b, format: "html" });
  assert.doesNotMatch(html, /private teacher text|secret solution/);
  assert.match(html, /Use powers of two/);
  assert.match(
    await call("export", "teacher", { ...b, format: "practice", staff: true }),
    /secret solution/,
  );
  assert.doesNotMatch(
    await call("export", "teacher", { ...b, format: "practice" }),
    /secret solution/,
  );
  for (const format of ["docx", "pptx"]) {
    const staff = await call("export", "teacher", {
      ...b,
      format,
      staff: true,
    });
    assert.match(staff, /private teacher text/);
    const student = await call("export", "teacher", { ...b, format });
    assert.doesNotMatch(student, /private teacher text|secret solution/);
    assert.match(student, /Binary numbers/);
  }
  assert.doesNotMatch(
    JSON.stringify(await call("export", "teacher", { ...b, format: "json" })),
    /secret solution|private teacher text/,
  );
  await call("revise", "author", b);
  b.v++;
  await call("read", "teacher", b, 403);
});

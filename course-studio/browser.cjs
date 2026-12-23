const { chromium } = require("playwright"),
  assert = require("node:assert");
(async () => {
  const { service } = await import(process.cwd() + "/server.js");
  const { env, lesson } = await import(process.cwd() + "/test.js");
  const s = service(env, async () => lesson);
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + s.address().port;
  env.STUDIO_ORIGIN = base;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: [],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(3500);
    page.on("pageerror", console.error);
    page.on("dialog", (d) => d.accept());
    page.on("response", (r) => {
      if (!r.ok()) console.log("status", r.url(), r.status());
    });
    async function login(role) {
      await page.setExtraHTTPHeaders({
        "x-studio-subject": role,
        "x-studio-key": env.STUDIO_PROXY_KEY,
      });
      await page.goto(base + "/?org=unipathway");
    }
    const click = (a) =>
      page
        .locator('[data-action="' + a + '"]')
        .first()
        .click();
    const set = (k, t) => page.locator('[data-key="' + k + '"]').fill(t);
    try {
      await login("author");
      await click("new");
      for (const k of [
        "title",
        "board",
        "code",
        "version",
        "source",
        "rights",
        "level",
      ])
        await set(k, "Synthetic " + k);
      await set("count", "3");
      await set("weeks", "1");
      await set("frequency", "1");
      await page
        .locator("#file")
        .setInputFiles({
          name: "plan.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Explain binary numbers"),
        });
      await page.waitForFunction(
        () => document.querySelector("[data-key=outcomes]").value,
      );
      await click("create");
      await click("generate");
      await page.locator(".preview").waitFor();
      await set("slide.title", "Edited title");
      await click("save");
      await click("submit");
      await page.waitForFunction(() =>
        document.body.innerText.includes("SUBMITTED"),
      );
      await login("reviewer");
      await page.locator('[data-action^="open:"]').click();
      await set("feedback", "Checked");
      await click("approve");
      await page.waitForFunction(() =>
        document.body.innerText.includes("APPROVED"),
      );
      await login("teacher");
      await page.locator('[data-action^="open:"]').click();
      await page.locator(".preview").waitFor();
      assert(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await click("teach");
      await page.keyboard.press("ArrowRight");
      assert((await page.locator("#stage").innerText()).includes("Convert 5"));
      await page.locator("footer [data-action=pen]").click();
      await page.locator("footer [data-action=practice]").click();
      await page.fill("#response", "secret solution");
      await click("mark");
      assert((await page.innerText("#result")).includes("Exact match"));
      await click("close");
      await page.setViewportSize({ width: 1440, height: 940 });
      const download = page.waitForEvent("download");
      await click("share");
      assert((await download).suggestedFilename().endsWith(".pptx"));
      console.log("Browser passed");
    } catch (e) {
      console.log((await page.innerText("body")).slice(0, 400));
      throw e;
    }
  } finally {
    await browser.close();
    s.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

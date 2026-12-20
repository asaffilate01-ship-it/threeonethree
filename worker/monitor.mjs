// All destinations are specified by the operator in the private worker configuration.
export async function inspect({ repository, branch, token }, request = fetch) {
  if (
    !/^[\w.-]+\/[\w.-]+$/.test(repository) ||
    repository.split("/").some((v) => v === "." || v === "..") ||
    !branch ||
    !token
  )
    throw Error("Missing monitor settings");
  const read = async (path) => {
    const response = await request(
      "https://api.github.com/repos/" + repository + "/" + path,
      {
        redirect: "error",
        headers: {
          accept: "application/vnd.github+json",
          authorization: "Bearer " + token,
        },
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw Error("Repository check unavailable");
    return response.json();
  };
  const commit = await read("commits/" + encodeURIComponent(branch));
  if (!/^[0-9a-f]{40}$/.test(commit.sha)) throw Error("Unknown revision");
  const [runs, pulls, tree] = await Promise.all([
    read("actions/runs?head_sha=" + commit.sha + "&per_page=100"),
    read("pulls?state=open&per_page=100"),
    read("git/trees/" + commit.sha + "?recursive=1"),
  ]);
  if (
    tree.truncated ||
    !Array.isArray(tree.tree) ||
    !Array.isArray(runs.workflow_runs) ||
    !Array.isArray(pulls)
  )
    throw Error("Incomplete results");
  const paths = new Set(
    tree.tree.filter((x) => x.type === "blob").map((x) => x.path),
  );
  const has = (re) => Array.from(paths).some((path) => re.test(path));
  const failed = runs.workflow_runs.filter(
    (r) =>
      r.head_sha === commit.sha &&
      ["failure", "timed_out", "action_required", "startup_failure"].includes(
        r.conclusion,
      ),
  );
  return {
    sha: commit.sha,
    openPulls: pulls.length,
    runs: runs.workflow_runs.length,
    failed: failed.length,
    signals: {
      capacitor: has(/(^|\/)capacitor\.config\.(ts|js|json)$/),
      android: has(/(^|\/)android\/app\/src\/main\/AndroidManifest\.xml$/),
      ios: has(/(^|\/)ios\/App\/App\/Info\.plist$/),
      sitemap: has(/(^|\/)sitemap\.xml$/),
      robots: has(/(^|\/)robots\.txt$/),
      manifest: has(/(^|\/)(manifest\.json|[^/]+\.webmanifest)$/),
      migrations: has(/(^|\/)migrations\/.*\.sql$/),
    },
  };
}
export function findings(config, result) {
  const issues = [];
  if (result.failed) issues.push("Review failed CI");
  if (!result.runs) issues.push("Confirm missing CI evidence");
  for (const key of config.expected || []) {
    if (!Object.hasOwn(result.signals, key))
      throw Error("Unknown expected signal");
    if (!result.signals[key]) issues.push("Check missing " + key + " source");
  }
  return issues.map((title) => ({
    project: config.project,
    section: "Work",
    kind: "Task",
    status: "To do",
    topic: title + " " + result.sha,
    title,
    assignee: config.assignee || null,
    body:
      "Check revision " +
      result.sha +
      ". Source indicators only. Review generated assets, deployment evidence and any exception before closing.",
    reference: "",
  }));
}
export async function monitor(config, base, request = fetch) {
  const result = await inspect(
    { ...config, token: process.env[config.tokenEnv] },
    request,
  );
  await writeChecks(config, base, findings(config, result), request);
  return result;
}
export async function writeChecks(config, base, tasks, request = fetch) {
  if (!tasks.length) return;
  const { keyEnv, loginEnv, passwordEnv, identity } = config;
  const key = process.env[keyEnv],
    email = process.env[loginEnv],
    password = process.env[passwordEnv];
  if (
    !identity ||
    !config.project ||
    !key ||
    !email ||
    !password ||
    tasks.some((t) => t.project !== config.project)
  )
    throw Error("Configure restricted monitor account");
  const post = async (path, body, token) => {
    const response = await request(new URL(path, base), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        apikey: key,
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error("Monitor write unavailable");
    return response.json();
  };

  const login = await post("/auth/v1/token?grant_type=password", {
    email,
    password,
  });
  if (login.user?.id !== identity || !login.access_token)
    throw Error("Check monitor identity");
  const token = login.access_token;
  try {
    const desk = await post("/rest/v1/rpc/compass_desk", {}, token);
    if (
      desk.admin ||
      desk.archived?.includes(config.project) ||
      desk.projects.length !== 1 ||
      desk.projects[0].id !== config.project ||
      desk.projects[0].rights.Work !== 4 ||
      Object.keys(desk.projects[0].rights).length !== 1
    )
      throw Error("Single project Work manager required");
    await post("/rest/v1/rpc/compass_pack", { items: tasks }, token);
  } finally {
    await request(new URL("/auth/v1/logout?scope=local", base), {
      method: "POST",
      redirect: "error",
      headers: { apikey: key, authorization: "Bearer " + token },
      signal: AbortSignal.timeout(10000),
    });
  }
}

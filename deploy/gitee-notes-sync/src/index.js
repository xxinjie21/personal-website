const GITEE_REFS_URL =
  "https://gitee.com/xxj0817/obsidian-notes.git/info/refs?service=git-upload-pack";
const GITHUB_DISPATCH_URL =
  "https://api.github.com/repos/xxinjie21/personal-website/dispatches";
const RECENT_RUNS_URL =
  "https://api.github.com/repos/xxinjie21/personal-website/actions/workflows/build.yml/runs?per_page=10";
const LAST_SHA_KEY = "last_dispatched_sha";
const PENDING_SINCE_KEY = "pending_since";
const PENDING_ATTEMPTS_KEY = "pending_attempts";

async function getLatestGiteeSha() {
  const response = await fetch(GITEE_REFS_URL, {
    headers: { "User-Agent": "git/2.45.0" },
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!response.ok) {
    throw new Error(`Gitee refs request failed: ${response.status}`);
  }
  const text = await response.text();
  const match = text.match(/([0-9a-f]{40}) refs\/heads\/master\b/);
  if (!match) {
    throw new Error("Gitee master ref not found in response");
  }
  return match[1];
}

function githubHeaders(env) {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "gitee-notes-sync",
  };
}

async function dispatchBuild(env, sha) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN secret is not configured");
  }
  const response = await fetch(GITHUB_DISPATCH_URL, {
    method: "POST",
    headers: {
      ...githubHeaders(env),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      event_type: "gitee-notes-updated",
      client_payload: { notes_sha: sha },
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub dispatch failed: ${response.status} ${detail}`);
  }
}

async function getBuildStatusSince(env, sinceIso) {
  const sinceMs = Date.parse(sinceIso) - 60_000;
  const response = await fetch(RECENT_RUNS_URL, {
    headers: githubHeaders(env),
  });
  if (!response.ok) {
    throw new Error(`GitHub runs request failed: ${response.status}`);
  }
  const data = await response.json();
  const runs = (data.workflow_runs || []).filter(
    (run) => Date.parse(run.created_at) >= sinceMs,
  );
  if (runs.some((run) => run.conclusion === "success")) return "success";
  if (runs.some((run) => run.status === "queued" || run.status === "in_progress")) {
    return "pending";
  }
  if (runs.length > 0) return "failed";
  return "pending";
}

async function checkAndDispatch(env) {
  const latestSha = await getLatestGiteeSha();
  const lastSha = await env.GITEE_SYNC.get(LAST_SHA_KEY);
  const nowIso = new Date().toISOString();

  if (lastSha === latestSha) {
    const pendingSince = await env.GITEE_SYNC.get(PENDING_SINCE_KEY);
    if (!pendingSince) return { dispatched: false, sha: latestSha };

    const status = await getBuildStatusSince(env, pendingSince);
    if (status === "success") {
      await env.GITEE_SYNC.delete(PENDING_SINCE_KEY);
      await env.GITEE_SYNC.delete(PENDING_ATTEMPTS_KEY);
      return { dispatched: false, sha: latestSha, build: "success" };
    }
    if (status === "pending") {
      return { dispatched: false, sha: latestSha, build: "pending" };
    }

    const attempts = Number((await env.GITEE_SYNC.get(PENDING_ATTEMPTS_KEY)) || "0");
    if (attempts >= 3) {
      await env.GITEE_SYNC.delete(PENDING_SINCE_KEY);
      await env.GITEE_SYNC.delete(PENDING_ATTEMPTS_KEY);
      return { dispatched: false, sha: latestSha, build: "failed-final" };
    }
    const elapsed = Date.now() - Date.parse(pendingSince);
    if (elapsed < 3 * 60 * 1000) {
      return { dispatched: false, sha: latestSha, build: "failed-waiting" };
    }

    await dispatchBuild(env, latestSha);
    await env.GITEE_SYNC.put(PENDING_SINCE_KEY, nowIso);
    await env.GITEE_SYNC.put(PENDING_ATTEMPTS_KEY, String(attempts + 1));
    return { dispatched: true, retry: attempts + 1, sha: latestSha };
  }

  await dispatchBuild(env, latestSha);
  await env.GITEE_SYNC.put(LAST_SHA_KEY, latestSha);
  await env.GITEE_SYNC.put(PENDING_SINCE_KEY, nowIso);
  await env.GITEE_SYNC.put(PENDING_ATTEMPTS_KEY, "0");
  return { dispatched: true, sha: latestSha };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const checkedAt = new Date().toISOString();
        try {
          const result = await checkAndDispatch(env);
          if (result.dispatched) {
            await env.GITEE_SYNC.put("last_result", JSON.stringify({ ok: true, checkedAt, ...result }), {
              expirationTtl: 86400,
            });
          }
        } catch (error) {
          await env.GITEE_SYNC.put(
            "last_result",
            JSON.stringify({ ok: false, checkedAt, error: String(error) }),
            { expirationTtl: 86400 },
          );
          console.error("[gitee-notes-sync]", error);
          throw error;
        }
      })(),
    );
  },

  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/health") {
      return new Response("ok");
    }

    try {
      const latestSha = await getLatestGiteeSha();
      const lastSha = await env.GITEE_SYNC.get(LAST_SHA_KEY);
      return Response.json({
        ok: true,
        latestGiteeSha: latestSha,
        lastDispatchedSha: lastSha,
        upToDate: lastSha === latestSha,
        hasGithubToken: Boolean(env.GITHUB_TOKEN),
      });
    } catch (error) {
      return Response.json({ ok: false, error: String(error) }, { status: 500 });
    }
  },
};
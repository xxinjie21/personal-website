const GITEE_REFS_URL =
  "https://gitee.com/xxj0817/obsidian-notes.git/info/refs?service=git-upload-pack";
const GITHUB_DISPATCH_URL =
  "https://api.github.com/repos/xxinjie21/personal-website/dispatches";
const LAST_SHA_KEY = "last_dispatched_sha";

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

async function checkAndDispatch(env) {
  const latestSha = await getLatestGiteeSha();
  const lastSha = await env.GITEE_SYNC.get(LAST_SHA_KEY);
  if (lastSha === latestSha) {
    return { dispatched: false, sha: latestSha };
  }
  if (!env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN secret is not configured");
  }

  const response = await fetch(GITHUB_DISPATCH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "gitee-notes-sync",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      event_type: "gitee-notes-updated",
      client_payload: { notes_sha: latestSha },
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub dispatch failed: ${response.status} ${detail}`);
  }

  await env.GITEE_SYNC.put(LAST_SHA_KEY, latestSha);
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
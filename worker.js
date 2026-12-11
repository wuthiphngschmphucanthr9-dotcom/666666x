export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (!env.SCRIPTS_KV) {
      return new Response(JSON.stringify({ error: "Missing SCRIPTS_KV binding" }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" }
      });
    }

    if (url.pathname === "/api/lock" && request.method === "POST") {
      try {
        const body = await request.json();
        if (!body || !body.payload) {
          return new Response(JSON.stringify({ error: "Missing payload" }), {
            status: 400,
            headers: { ...cors, "Content-Type": "application/json" }
          });
        }

        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
        await env.SCRIPTS_KV.put(id, JSON.stringify({
          payload: body.payload,
          name: body.name || "666x Script",
          hasKey: Boolean(body.hasKey),
          key: body.key || ""
        }));

        return new Response(JSON.stringify({
          id,
          url: `${url.origin}/s/${id}`
        }), {
          headers: { ...cors, "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" }
        });
      }
    }

    if (url.pathname.startsWith("/s/")) {
      const id = url.pathname.replace("/s/", "").replace(/\.lua$/, "");
      const raw = await env.SCRIPTS_KV.get(id);

      if (!raw) {
        return new Response('warn("[666x] Script Not Found")', {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }

      const data = JSON.parse(raw);
      const accept = (request.headers.get("accept") || "").toLowerCase();
      const ua = (request.headers.get("user-agent") || "").toLowerCase();

      const fromBrowser = accept.includes("text/html") && (
        ua.includes("mozilla/") || ua.includes("chrome/") || ua.includes("safari/") || ua.includes("edg/")
      );

      if (fromBrowser) {
        const cmd = data.hasKey
          ? `_G.Key = ${JSON.stringify(data.key || "YOUR_KEY")}\nloadstring(game:HttpGet(${JSON.stringify(`${url.origin}/s/${id}`)}))()`
          : `loadstring(game:HttpGet(${JSON.stringify(`${url.origin}/s/${id}`)}))()`;

        const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>666x SECURITY ALERT</title>
<style>
  body{margin:0;background:#05050a;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:14px}
  .box{max-width:420px;width:100%;background:#120b16;border:1px solid #ff1e42;border-radius:16px;padding:20px;text-align:center;box-shadow:0 0 32px rgba(255,30,66,.28)}
  h1{margin:0 0 8px;color:#ff385c;font-size:20px}
  p{margin:0 0 14px;color:#a1a1b8;font-size:12.5px;line-height:1.5}
  pre{background:#08080f;border:1px solid #28283e;padding:11px;border-radius:10px;color:#00f0ff;font-size:11.5px;text-align:left;white-space:pre-wrap;word-break:break-all}
  button{margin-top:10px;width:100%;padding:11px;border:none;border-radius:10px;background:#ff1e42;color:#fff;font-weight:700;cursor:pointer}
</style></head>
<body><div class="box">
  <h1>⚠️ 666x SECURITY ALERT</h1>
  <p>ไม่อนุญาตให้เปิดดูซอร์สโค้ดบนเบราว์เซอร์<br>กรุณานำคำสั่งไปรันในตัวเกมเท่านั้น</p>
  <pre id="cmd">${cmd.replace(/</g, "&lt;")}</pre>
  <button onclick="navigator.clipboard.writeText(document.getElementById('cmd').innerText);this.innerText='คัดลอกแล้ว!'">คัดลอกคำสั่งรัน</button>
</div></body></html>`;

        return new Response(html, {
          status: 403,
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      }

      return new Response(data.payload, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return new Response("666x Lua Shield Ultimate Ready", { headers: cors });
  }
};

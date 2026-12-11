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

    // 1. รับโค้ดที่เข้ารหัสแล้วมาบันทึกใน KV
    if (url.pathname === "/api/lock" && request.method === "POST") {
      try {
        const { payload, name, keyHint } = await request.json();
        if (!payload) return new Response(JSON.stringify({ error: "No payload" }), { status: 400, headers: cors });

        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
        await env.SCRIPTS_KV.put(id, JSON.stringify({
          payload,
          name: name || "666x Protected Script",
          hasKey: Boolean(keyHint),
          created: Date.now()
        }));

        return new Response(JSON.stringify({
          id,
          url: `${url.origin}/s/${id}`
        }), { headers: { ...cors, "Content-Type": "application/json" } });
      } catch (e) {
        return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: cors });
      }
    }

    // 2. Endpoint สำหรับลิงก์สคริปต์ (/s/รหัสสคริปต์)
    if (url.pathname.startsWith("/s/")) {
      const id = url.pathname.replace("/s/", "").replace(/\.lua$/, "");
      const raw = await env.SCRIPTS_KV.get(id);

      if (!raw) {
        return new Response('warn("[666x] Script not found or expired")', {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }

      const data = JSON.parse(raw);
      const accept = (request.headers.get("accept") || "").toLowerCase();
      const ua = (request.headers.get("user-agent") || "").toLowerCase();

      // ตรวจจับว่าเปิดจาก Web Browser (Chrome/Safari/Edge/มือถือ)
      const isBrowser = accept.includes("text/html") && (
        ua.includes("mozilla/") || ua.includes("chrome/") || ua.includes("safari/") || ua.includes("edg/")
      );

      if (isBrowser) {
        const loaderCmd = data.hasKey
          ? `_G.Key = "ใส่รหัสผ่านที่นี่"\nloadstring(game:HttpGet("${url.origin}/s/${id}"))()`
          : `loadstring(game:HttpGet("${url.origin}/s/${id}"))()`;

        const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>666x SECURITY ALERT</title>
<style>
  body{margin:0;background:#07070c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:16px}
  .box{max-width:420px;width:100%;background:#11111a;border:1px solid #ff1e42;border-radius:16px;padding:24px;text-align:center;box-shadow:0 0 30px rgba(255,30,66,.25)}
  h1{color:#ff1e42;margin:0 0 8px;font-size:22px;letter-spacing:1px}
  p{color:#a1a1aa;font-size:13px;line-height:1.5;margin:0 0 16px}
  pre{background:#050508;border:1px solid #27273a;padding:12px;border-radius:10px;color:#00f0ff;font-size:12px;overflow-x:auto;text-align:left}
  button{margin-top:12px;width:100%;padding:12px;border:none;border-radius:10px;background:#ff1e42;color:#fff;font-weight:700;cursor:pointer}
</style></head>
<body><div class="box">
  <h1>⚠️ 666x SECURITY ALERT</h1>
  <p>ไม่อนุญาตให้เปิดดูซอร์สโค้ดผ่านเบราว์เซอร์<br>กรุณานำคำสั่งด้านล่างไปรันในตัวเกมเท่านั้น</p>
  <pre id="cmd">${loaderCmd}</pre>
  <button onclick="navigator.clipboard.writeText(document.getElementById('cmd').innerText);this.innerText='คัดลอกคำสั่งแล้ว!'">คัดลอกคำสั่งรัน (Loadstring)</button>
</div></body></html>`;

        return new Response(html, {
          status: 403,
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      }

      // ถ้าเรียกจาก game:HttpGet() ให้ส่งโค้ด Lua ที่เข้ารหัสแล้วออกไปตรงๆ
      return new Response(data.payload, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return new Response("666x Lua Shield API Active", { headers: cors });
  }
};

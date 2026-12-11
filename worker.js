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

    // บันทึกสคริปต์ลง KV (รองรับตั้งชื่อไฟล์/slug เอง)
    if (url.pathname === "/api/lock" && request.method === "POST") {
      try {
        if (!env.SCRIPTS_KV) {
          return new Response(JSON.stringify({ error: "ยังไม่ได้ผูก KV ชื่อ SCRIPTS_KV" }), {
            status: 500,
            headers: { ...cors, "Content-Type": "application/json" }
          });
        }

        const body = await request.json();
        if (!body || !body.payload) {
          return new Response(JSON.stringify({ error: "ไม่มีโค้ดที่เข้ารหัส (payload ว่าง)" }), {
            status: 400,
            headers: { ...cors, "Content-Type": "application/json" }
          });
        }

        // ทำความสะอาดชื่อไฟล์ที่ผู้ใช้ตั้งเอง เช่น "vip-hub.lua" -> "vip-hub"
        const rawSlug = String(body.fileName || body.slug || "")
          .trim()
          .toLowerCase()
          .replace(/\.lua$/i, "")
          .replace(/[^a-z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "");

        const id = rawSlug || crypto.randomUUID().replace(/-/g, "").slice(0, 10);

        await env.SCRIPTS_KV.put(id, JSON.stringify({
          payload: String(body.payload),
          fileName: `${id}.lua`,
          name: body.name || id,
          hasKey: Boolean(body.hasKey),
          key: body.key || ""
        }));

        return new Response(JSON.stringify({
          id,
          fileName: `${id}.lua`,
          url: `${url.origin}/s/${id}.lua`
        }), {
          headers: { ...cors, "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "Save failed" }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" }
        });
      }
    }

    // เรียกลิงก์สคริปต์ /s/<ชื่อไฟล์>.lua
    if (url.pathname.startsWith("/s/")) {
      const id = url.pathname
        .replace(/^\/s\//, "")
        .replace(/\.lua$/i, "")
        .trim();

      if (!env.SCRIPTS_KV) {
        return new Response('warn("[666x] SCRIPTS_KV not bound")', {
          status: 500,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }

      const raw = await env.SCRIPTS_KV.get(id);
      if (!raw) {
        return new Response(`warn("[666x] ไม่พบสคริปต์ชื่อ: ${id}")`, {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }

      const data = JSON.parse(raw);
      const accept = (request.headers.get("accept") || "").toLowerCase();
      const ua = (request.headers.get("user-agent") || "").toLowerCase();

      // ถ้าเปิดจากเบราว์เซอร์ ให้แสดงหน้าเตือน 666x และซ่อนซอร์สโค้ด
      const isBrowser = accept.includes("text/html") && (
        ua.includes("mozilla/") || ua.includes("chrome/") || ua.includes("safari/") || ua.includes("edg/")
      );

      if (isBrowser) {
        const scriptUrl = `${url.origin}/s/${id}.lua`;
        const loader = data.hasKey
          ? `_G.Key = ${JSON.stringify(data.key || "YOUR_KEY")}\nloadstring(game:HttpGet(${JSON.stringify(scriptUrl)}))()`
          : `loadstring(game:HttpGet(${JSON.stringify(scriptUrl)}))()`;

        const html = `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>666x SECURITY ALERT - ${id}.lua</title>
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
  <p>ไฟล์ <strong>${id}.lua</strong> ป้องกันการเปิดดูโค้ดผ่านเบราว์เซอร์<br>กรุณานำคำสั่งด้านล่างไปรันในตัวเกมเท่านั้น</p>
  <pre id="cmd">${loader.replace(/</g, "&lt;")}</pre>
  <button onclick="navigator.clipboard.writeText(document.getElementById('cmd').innerText);this.innerText='คัดลอกแล้ว!'">คัดลอกคำสั่งรัน</button>
</div></body></html>`;

        return new Response(html, {
          status: 403,
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      }

      // ถ้าเรียกจากตัวรันในเกม (game:HttpGet) ส่งโค้ด Lua จริงออกไปทันที
      const luaBody = data.payload && data.payload.trim()
        ? data.payload
        : 'warn("[666x] โค้ดในฐานข้อมูลว่างเปล่า กรุณาล็อกใหม่อีกครั้ง")';

      return new Response(luaBody, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    return new Response("666x Lua Shield API Ready", { headers: cors });
  }
};

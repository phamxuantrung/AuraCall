import { cookies } from "next/headers";
import { libraryQuery, voiceId, sampleBody } from "../../voices";
import { issue, verify, ttl } from "../../session";
import { buildAgent, editor, callVariables, needsAgentUpdate } from "../../agent";
import { readPrefs, storePrefs } from "../../prefs";
import { training, checkVoice, legacy, modelId } from "../../models";
import { brain, deep } from "../../brain";
import { books } from "../../book-store";
import { unanswered } from "../../call-result";
import { validate } from "../../options";
import { createClient } from "@supabase/supabase-js";
import { customerFields, customerNote, deletionIds } from "../../customers.js";
import { readFolders, writeFolders } from "../../customer-folders.js";
import { dialTarget, extensionSettings } from "../../callio-phone.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { phone, classify, statuses } from "../../core";
const e = process.env,
  json = (v, status = 200) => Response.json(v, { status });
function same(a, b) {
  return (
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
async function q(x) {
  const { data, error } = await x;
  if (error) throw Error("CRM: kiểm tra dữ liệu và khóa cuộc gọi");
  return data;
}
async function el(path, body, method = body ? "POST" : "GET", version = "v1") {
  const form = body instanceof FormData;
  const r = await fetch("https://api.elevenlabs.io/" + version + "/" + path, {
    method,
    headers: {
      "xi-api-key": e.ELEVENLABS_API_KEY,
      ...(!form && { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
    cache: "no-store",
  });
  if (!r.ok) {
    const detail = (await r.json().catch(() => null))?.detail;
    if (r.status === 402) {
      const reason = detail?.code || detail?.status;
      const hint = reason === "subscription_required" || /paid (plan|subscription|tier)/i.test(detail?.message || "")
        ? "Tính năng này yêu cầu gói trả phí."
        : reason === "quota_exceeded" || /insufficient credits|not enough credits/i.test(detail?.message || "")
          ? "Không đủ credit cho yêu cầu này."
          : "Kiểm tra credit còn lại và quyền sử dụng tính năng trong gói ElevenLabs.";
      throw Error("ElevenLabs 402 · " + hint);
    }
    const field = Array.isArray(detail)
      ? detail[0]?.loc?.join(".")
      : detail?.status ?? detail?.code;
    if (path.startsWith("text-to-speech/")) {
      if (field === "missing_permissions")
        throw Error("CRM: kiểm tra quyền Text to Speech → Access của khóa ElevenLabs.");
      if (field === "quota_exceeded")
        throw Error("CRM: ElevenLabs báo hết hạn mức đọc thử.");
      if (["model_not_found", "invalid_model_id", "invalid_model", "model_not_supported"].includes(field))
        throw Error("CRM: ElevenLabs không cho đọc mẫu với model này. Bạn có thể thử hội thoại bằng micro ở bước 3.");
    }
    throw Error("ElevenLabs " + r.status + (field ? " · " + field : ""));
  }
  return path.endsWith("/audio") || path.startsWith("text-to-speech/")
    ? new Response(r.body, {
        headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
      })
    : r.json();
}
export async function POST(req, { params }) {
  try {
    const { op } = await params,
      auth = req.headers.get("authorization") || "";
    const db = createClient(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });
    const deny = () => json({ error: "Không có quyền truy cập" }, 401);
    if (op === "webhook" || op === "callio") {
      const raw = await req.text();
      if (op === "webhook") {
        const parts = (req.headers.get("elevenlabs-signature") || "")
          .split(",")
          .map((v) => v.trim());
        const t = parts.find((v) => v.startsWith("t="))?.slice(2);
        if (
          !e.WEBHOOK_SECRET ||
          !/^\d+$/.test(t) ||
          Math.abs(Date.now() / 1000 - Number(t)) > 300
        )
          return deny();
        const sig = createHmac("sha256", e.WEBHOOK_SECRET)
          .update(t + "." + raw)
          .digest("hex");
        if (!parts.some((v) => same(v, "v0=" + sig))) return deny();
      } else if (
        !e.CALLIO_WEBHOOK_TOKEN ||
        !same(auth, "Bearer " + e.CALLIO_WEBHOOK_TOKEN)
      )
        return deny();
      const event = JSON.parse(raw),
        d = event.data;
      if (
        op === "webhook" &&
        (!["post_call_transcription", "call_initiation_failure"].includes(
          event.type,
        ) ||
          !d.agent_id ||
          d.agent_id !== (await readPrefs(db, e)).agent)
      )
        return json({});
      if (
        op === "webhook" &&
        d.conversation_initiation_client_data?.dynamic_variables?.aura_test ===
          "yes"
      )
        return json({ ok: true });
      const id = d.conversation_id;
      if (!id) throw Error();
      const sid = op === "callio" ? "direct-" + id : id;
      const ok = await q(
        db.rpc("finish_call", {
          sid,
          ...classify(d),
          audio:
            op === "callio"
              ? /^https:\/\//.test(d.recording_url)
                ? d.recording_url
                : null
              : "/audio/" + id,
        }),
      );
      return json({ ok }, ok ? 200 : 503);
    }
    const jar = await cookies();
    const name = "auracall_session";
    const trusted =
      req.headers.get("x-auracall") === "1" &&
      (!req.headers.get("origin") ||
        new URL(req.headers.get("origin")).host === req.headers.get("host"));
    const flags = {
      httpOnly: true,
      sameSite: "strict",
      secure: !["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(req.url).hostname,
      ),
      path: "/",
    };
    if (op === "logout" && trusted) {
      jar.set(name, "", { ...flags, maxAge: 0 });
      return json(true);
    }
    if (!e.APP_PASSWORD || e.APP_PASSWORD.length < 6) return deny();
    if (op === "login") {
      if (
        !trusted ||
        !same(String((await req.json()).password || ""), e.APP_PASSWORD)
      )
        return deny();
      jar.set(name, issue(e), { ...flags, maxAge: ttl });
      return json(true);
    }
    if (
      !(trusted && verify(jar.get(name)?.value, e)) &&
      !same(auth, "Bearer " + e.APP_PASSWORD)
    )
      return deny();
    const upload = ["clone", "document"].includes(op),
      b = upload ? await req.formData() : await req.json();
    if (op === "playbooks") return json(await books(db, b));
    if (op === "dial-extension" || op === "extension-log") {
      if (!trusted || !verify(jar.get(name)?.value, e)) return deny();
      const c = await q(db.from("customers").select("id,phone,consent,lead_status,call_count")
        .eq("id", b.id).single());
      if (op === "dial-extension") {
        const prefs = await readPrefs(db, e);
        const number = dialTarget(c, b.phone, prefs.enabled);
        if ((await q(db.from("call_logs").select("id").is("call_outcome", null).limit(1))).length)
          throw Error("CRM: Đang có cuộc gọi khác.");
        return json({ ...extensionSettings(e), number });
      }
      if (!Number.isInteger(b.seconds) || b.seconds < 0 || b.seconds > 86400 ||
          !/^[a-f0-9-]{36}$/.test(b.eventId) || typeof b.connected !== "boolean" || c.phone !== b.phone)
        throw Error("CRM: Thông tin cuộc gọi không hợp lệ.");
      const recorded = await q(db.from("call_logs").upsert({
        id: b.eventId, customer_id: c.id, call_sid: "manual-" + b.eventId,
        duration: b.seconds, call_outcome: b.connected ? "Callio · Đã kết nối" : "Callio · Chưa kết nối",
      }, { onConflict: "id", ignoreDuplicates: true }).select("id"));
      if (recorded.length) await q(db.from("customers").update({
        call_count: c.call_count + 1, last_call_at: new Date().toISOString(),
      }).eq("id", c.id).eq("call_count", c.call_count));
      return json(true);
    }
    if (op === "customer-folders") return json({ id: await writeFolders(db, b) });
    if (op === "voice-library") {
      const d = await el("shared-voices?" + libraryQuery(b));
      return json({
        more: d.has_more,
        total: d.total_count,
        items: d.voices.map((v) => ({
          id: v.voice_id,
          owner: v.public_owner_id,
          name: v.name,
          preview: v.preview_url,
          accent: v.accent,
          gender: v.gender,
          age: v.age,
          descriptives: v.descriptive,
          use_cases: v.use_case,
          added: v.is_added_by_user,
          blocked: !!v.add_blocked_reason,
          rate: v.rate,
        })),
      });
    }
    if (op === "voice-add" && b.confirm === true) {
      const r = await el(
        "voices/add/" + voiceId(b.owner) + "/" + voiceId(b.id),
        { new_name: String(b.name).slice(0, 100) },
      );
      return json({ id: voiceId(r.voice_id) });
    }
    if (op === "voice-training")
      return json(training(await el("voices/" + voiceId(b.id))));
    if (op === "voice-sample") {
      const sample = sampleBody(b);
      checkVoice(await el("voices/" + voiceId(b.id)), sample.model_id);
      return await el(
        "text-to-speech/" + voiceId(b.id) + "?output_format=mp3_44100_128",
        sample,
      );
    }
    if (op === "create" || op === "agents") return deny();
    const prefs = [
      "practice",
      "try-pbx",
      "try-phone",
      "list",
      "settings",
      "select",
      "token",
      "save",
      "call",
      "direct",
    ].includes(op)
      ? await readPrefs(db, e)
      : null;
    if (op === "practice") {
      if (!prefs.agent || prefs.agent !== b.agent || b.confirm !== true ||
          typeof b.text !== "string" || !b.text.trim() || b.text.length > 350)
        throw Error("CRM: kiểm tra trợ lý và câu thử.");
      const path = "convai/agents/" + prefs.agent;
      const agent = (await el(path)).conversation_config.agent;
      if (agent.prompt.llm !== b.llm) throw Error("CRM: hãy đồng bộ mô hình trước khi thử.");
      const start = Date.now();
      const result = await el(path + "/simulate-conversation", {
        new_turns_limit: 1,
        simulation_specification: {
          simulated_user_config: { language: "vi", prompt: { prompt: "Đóng vai phụ huynh đang nghe điện thoại." } },
          dynamic_variables: callVariables("Minh", "Thử tình huống"),
          partial_conversation_history: [
            { role: "agent", message: agent.first_message.replace(/{{\s*(sip_)?customer_name\s*}}/g, "Minh"), time_in_call_secs: 0 },
            { role: "user", message: b.text.trim(), time_in_call_secs: 5 },
          ],
        },
      });
      const last = result.simulated_conversation?.at(-1);
      if (last?.role !== "agent" || !last.message) throw Error("CRM: mô phỏng kết thúc mà không có lời đáp.");
      return json({ text: last.message, ms: Date.now() - start });
    }
    if (op === "settings") {
      const next = validate({ ...b, agent: prefs.agent, model_id: prefs.model_id, llm: prefs.llm });
      if (next.agent !== prefs.agent || next.duration !== prefs.duration) {
        const pending = await q(
          db.from("call_logs").select("id").is("call_outcome", null).limit(1),
        );
        if (pending.length)
          throw Error(
            "CRM: hãy chờ cuộc gọi kết thúc trước khi đổi agent hoặc thời lượng",
          );
        await q(db.from("ai_configs").update({ is_active: false }).eq("id", 1));
      }
      return json(await storePrefs(db, next));
    }
    if (
      ["token", "save"].includes(op) &&
      (!prefs.agent || !e.ELEVENLABS_API_KEY)
    )
      throw Error(
        "CRM: bổ sung Agent ID trong Cài đặt và khóa ElevenLabs trên máy chủ",
      );
    const config = () => q(db.from("ai_configs").select().maybeSingle());
    async function checkAgentAvailability(remote) {
      const agent = remote ?? await el("convai/agents/" + prefs.agent);
      const safety = agent.platform_settings?.safety;
      if (safety?.is_blocked_ivc && safety.is_blocked_non_ivc)
        throw Error("CRM: ElevenLabs đang chặn trợ lý " + agent.name +
          " theo kiểm tra an toàn. Kiểm tra trong ElevenLabs → Agents hoặc liên hệ hỗ trợ ElevenLabs để yêu cầu xem xét.");
    }
    if (op === "try-pbx") {
      if (
        process.platform !== "win32" ||
        !trusted ||
        !verify(jar.get(name)?.value, e) ||
        !["http://127.0.0.1:3018", "http://localhost:3018"].includes(
          req.headers.get("origin"),
        ) ||
        b.confirm !== true
      )
        return deny();
      const number = phone(b.number);
      if (
        !number ||
        b.agent !== prefs.agent ||
        !prefs.agent ||
        !(await config())?.is_active
      )
        throw Error("CRM: kiểm tra số nhận và trợ lý");
      await checkAgentAvailability();
      const trunk = await el(
        "convai/phone-numbers/" + (e.PBX_PHONE_ID || prefs.phone),
      );
      if (
        trunk.assigned_agent?.agent_id !== prefs.agent ||
        !trunk.inbound_trunk?.has_auth_credentials
      )
        throw Error("CRM: kiểm tra trợ lý và xác thực chiều vào ElevenLabs");
      if (
        (
          await q(
            db.from("call_logs").select("id").is("call_outcome", null).limit(1),
          )
        ).length
      )
        throw Error("CRM: đang có cuộc gọi");
      if (
        typeof b.password !== "string" ||
        !/^[a-zA-Z0-9_@.!%+=-]{1,128}$/.test(b.password)
      )
        throw Error("CRM: kiểm tra mật khẩu nhánh và khoảng trắng");
      const { spawn } = await import("node:child_process");
      const message = await new Promise((resolve, reject) => {
        const job = spawn(
          "C:\\Windows\\System32\\wsl.exe",
          [
            "-d",
            "AuraCallPBX",
            "-u",
            "root",
            "--exec",
            "bash",
            process.cwd().replaceAll("\\", "/").replace(/^([A-Za-z]):/, (_, drive) => "/mnt/" + drive.toLowerCase()) + "/asterisk/check.sh",
            "bridge",
          ],
          { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
        );
        let output = "";
        job.stdin.on("error", () => {});
        job.on("error", () => reject(Error("CRM: không mở được WSL")));
        job.stdout.on("data", (s) => (output += s));
        job.on("close", (code) => {
          const markers = output.split(/\r?\n/);
          const error = markers.find((x) =>
            /^(SIP-\d{3}|Rejected|AuthError|TransportError|Timeout|ConfigError)$/.test(
              x,
            ),
          );
          resolve(
            code === 3
              ? "Đang có cuộc thử khác."
              : error
                ? "Đăng ký Callio thất bại · " + error
                : markers.includes("Bridged")
                  ? "Hai kênh đã kết nối và cuộc thử đã kết thúc. Hãy xác nhận âm thanh hai chiều."
                  : markers.includes("AURA_CALLIO_ANSWERED")
                    ? "Callio báo đã bắt máy. Chưa xác nhận nối được với " + (trunk.assigned_agent?.agent_name || "trợ lý") + "."
                    : markers.includes("Registered")
                      ? unanswered(markers)
                      : "Không khởi động được tuyến thử Asterisk.",
          );
        });
        job.stdin.end(number.replace("+84", "0") + "\n" + b.password + "\n");
      });
      return json({ message });
    }
    if (op === "test-status") {
      if (!/^conv_[a-zA-Z0-9_-]+$/.test(b.id))
        throw Error("CRM: mã cuộc gọi không hợp lệ");
      const d = await el("convai/conversations/" + b.id);
      const code = Number(d.metadata?.error?.code) || null;
      return json({
        status: d.status,
        code,
        seconds: d.metadata?.call_duration_secs || 0,
      });
    }
    if (op === "sip-lines" || op === "try-phone") {
      if (op === "try-phone" && b.route !== "direct")
        throw Error(
          "CRM: hãy tải lại trang bằng Ctrl + F5 rồi chọn Gọi thử qua Asterisk.",
        );
      if (!trusted || !verify(jar.get(name)?.value, e)) return deny();
      const lines = (await el("convai/phone-numbers?provider=sip_trunk"))
        .filter((x) => x.provider === "sip_trunk")
        .map((x) => ({
          id: x.phone_number_id,
          label: x.label,
          number: x.phone_number,
        }));
      if (op === "sip-lines") return json(lines);
      const to = phone(b.number),
        line = lines.find((x) => x.id === b.line);
      if (
        !line ||
        !to ||
        !prefs.agent ||
        b.agent !== prefs.agent ||
        b.confirm !== true ||
        !(await config())?.is_active
      )
        throw Error(
          "CRM: kiểm tra số nhận, đường SIP và đồng bộ trợ lý trước khi gọi thử.",
        );
      if (
        (
          await q(
            db.from("call_logs").select("id").is("call_outcome", null).limit(1),
          )
        ).length
      )
        throw Error("CRM: đang có cuộc gọi");
      await checkAgentAvailability();
      const result = await el("convai/sip-trunk/outbound-call", {
        agent_id: prefs.agent,
        agent_phone_number_id: line.id,
        to_number: to,
        async: true,
        conversation_initiation_client_data: {
          dynamic_variables: {
            ...callVariables("Minh", "Cuộc gọi thử cá nhân"),
            aura_test: "yes",
          },
        },
      });
      if (!result.success || !result.conversation_id)
        throw Error(
          "CRM: chưa xác nhận được cuộc gọi. Kiểm tra lịch sử ElevenLabs trước khi thử lại.",
        );
      return json({ accepted: true, id: result.conversation_id });
    }
    if (op === "list") {
      const { folders, members } = await readFolders(db);
      let rows = [];
      for (;;) {
        const page = await q(
          db
            .from("customers")
            .select()
            .order("created_at", { ascending: false })
            .order("id")
            .range(rows.length, rows.length + 499),
        );
        rows.push(...page);
        if (page.length < 500) break;
      }
      return json({
        folders,
        rows: rows.map(row => ({ ...customerFields(row), folder: members[row.id] || "" })),
        config: await config().then(c => c && ({ ...c, model_id: prefs.model_id || legacy, llm: prefs.llm || deep })),
        prefs,
        extension: { ext: e.PBX_EXTENSION, domain: e.PBX_HOST },
        connections: {
          "Khóa ElevenLabs": !!e.ELEVENLABS_API_KEY,
          "Chữ ký webhook ElevenLabs": !!e.WEBHOOK_SECRET,
          "Địa chỉ API Callio": !!e.CALLIO_URL,
          "Token webhook Callio": !!e.CALLIO_WEBHOOK_TOKEN,
        },
        logs: await q(
          db
            .from("call_logs")
            .select(
              "customer_id,call_sid,ai_summary,next_action,call_outcome,created_at,duration,recording_url",
            )
            .order("created_at", { ascending: false })
            .limit(200),
        ),
      });
    }
    if (op === "history")
      return json(
        await q(
          db
            .from("call_logs")
            .select()
            .eq("customer_id", b.id)
            .order("created_at", { ascending: false }),
        ),
      );
    if (op === "delete-customers") {
      const ids = deletionIds(b);
      const candidates = await q(db.from("customers").select("id,call_count")
        .in("id", ids).neq("lead_status", statuses[1]));
      const safe = candidates.filter(c => c.call_count === b.historyCounts?.[c.id]).map(c => c.id);
      if (!safe.length) return json(0);
      if (safe.some(id => b.historyCounts[id] > 0)) {
        const pending = await q(db.from("call_logs").select("id")
          .in("customer_id", safe).is("call_outcome", null).limit(1));
        if (pending.length) throw Error("CRM: chờ cuộc gọi kết thúc trước khi xóa.");
        await q(db.from("call_logs").delete().in("customer_id", safe).not("call_outcome", "is", null));
      }
      const removed = await q(db.from("customers").delete().in("id", safe)
        .neq("lead_status", statuses[1]).select("id"));
      if (removed.length && b.hasFolders)
        await writeFolders(db, { action: "move", id: "", ids: removed.map(c => c.id) });
      return json(removed.length);
    }
    if (op === "import") {
      const rows = b.rows
        .filter((r) => phone(r.phone))
        .map((r) => ({
          phone: phone(r.phone),
          name: String(r.name || "Anh/chị"),
          age_group: r.age_group,
          family_status: r.family_status,
          note: customerNote(r),
          consent: String(r.consent).toLowerCase() === "true",
        }));
      if (!rows.length) return json(0);
      if (b.folder && !(await readFolders(db)).folders.some(f => f.id === b.folder))
        throw Error("CRM: Không tìm thấy thư mục để nhập.");
      const added = await q(db.from("customers")
        .upsert(rows, { onConflict: "phone", ignoreDuplicates: true }).select("id"));
      if (b.folder && added.length) {
        try {
          await writeFolders(db, { action: "move", id: b.folder, ids: added.map(c => c.id) });
        } catch {
          throw Error("CRM: Đã thêm khách nhưng chưa lưu được thư mục. Kiểm tra Chưa phân loại.");
        }
      }
      return json(added.length);
    }
    if (op === "edit" && b.status !== statuses[1])
      return json(
        await q(
          db
            .from("customers")
            .update({
              note: customerNote(b),
              consent: b.consent && b.status !== statuses[5],
              lead_status: b.status,
            })
            .eq("id", b.id)
            .neq("lead_status", statuses[1])
            .neq("lead_status", statuses[5])
            .select()
            .single(),
        ),
      );
    if (op === "audio" && /^[\w-]+$/.test(b.id))
      return await el("convai/conversations/" + b.id + "/audio");
    if (op === "token") {
      if (b.agent !== prefs.agent)
        throw Error("CRM: trợ lý đã thay đổi. Tải lại trang trước khi thử micro.");
      await checkAgentAvailability();
      return json(
        await el("convai/conversation/token?agent_id=" + prefs.agent),
      );
    }
    if (upload) {
      const f = b.get("file"),
        clone = op === "clone";
      if (
        !f ||
        f.size > 4000000 ||
        !(clone ? /\.(wav|mp3|m4a)$/i : /\.(pdf|txt)$/i).test(f.name)
      )
        throw Error("CRM: kiểm tra tệp");
      await q(
        db.storage
          .from("training-files")
          .upload(crypto.randomUUID() + "." + f.name.split(".").pop(), f),
      );
      const form = new FormData();
      form.append("name", f.name);
      form.append(clone ? "files" : "file", f);
      return json(
        await el(clone ? "voices/add" : "convai/knowledge-base/file", form),
      );
    }
    if (op === "voices") {
      const params = new URLSearchParams({ page_size: "50" });
      if (b.cursor) params.set("next_page_token", b.cursor);
      const page = await el(
        "voices" + "?" + params,
        undefined,
        "GET",
        "v2",
      );
      return json({
        items: page.voices.map((v) => ({
                id: v.voice_id,
                name: v.name,
                preview: v.preview_url,
                language: v.labels?.language,
                training: training(v),
              })),
        cursor: page.has_more ? page.next_page_token || page.next_cursor : null,
      });
    }
    if (["select", "save"].includes(op)) {
      if (!e.ELEVENLABS_API_KEY) throw Error("CRM: thiếu khóa ElevenLabs");
      if ((b.current || "") !== prefs.agent)
        throw Error("CRM: Agent đã thay đổi, hãy tải lại trang");
      if (
        (
          await q(
            db.from("call_logs").select("id").is("call_outcome", null).limit(1),
          )
        ).length
      )
        throw Error("CRM: chờ cuộc gọi kết thúc");
      let id = prefs.agent,
        c = b;
      if (op === "select") {
        if (b.id !== prefs.agent || !/^[a-zA-Z0-9_-]{1,150}$/.test(b.id))
          throw Error("CRM: ID không hợp lệ");
        id = b.id;
        c = editor(await el("convai/agents/" + id));
      } else {
        checkVoice(await el("voices/" + voiceId(c.voice_id.trim())), c.model_id);
        const path = "convai/agents/" + id;
        let remote = await el(path);
        if (needsAgentUpdate(remote, c, prefs.duration)) {
          await el(path, buildAgent(c, prefs.duration, false), "PATCH");
          remote = await el(path);
        }
        await checkAgentAvailability(remote);
        const synced = remote.conversation_config;
        const live = synced.tts;
        const expected = brain(c.llm);
        if (synced.agent.prompt.llm !== expected.llm ||
          synced.agent.prompt.backup_llm_config?.order?.[0] !== expected.backup_llm_config.order[0]) {
          await q(db.from("ai_configs").update({ is_active: false }).eq("id", 1));
          throw Error("CRM: chưa xác nhận được mô hình chính và dự phòng trên ElevenLabs.");
        }
        if (live.model_id !== modelId(c.model_id) || live.voice_id !== c.voice_id.trim()) {
          await q(db.from("ai_configs").update({ is_active: false }).eq("id", 1));
          throw Error("CRM: ElevenLabs chưa xác nhận đúng giọng và model. Kiểm tra lại trợ lý " + id);
        }
      }
      if (!id) throw Error("CRM: không nhận được Agent ID");
      const {
        agent_name,
        voice_id,
        first_message,
        system_prompt,
        stability,
        similarity_boost,
        speed,
        documents,
      } = c;
      const row = {
        id: 1,
        agent_name,
        voice_id,
        first_message,
        system_prompt,
        stability,
        similarity_boost,
        speed,
        documents,
        is_active: op !== "select",
      };
      if (op !== "save") {
        await q(
          db.from("ai_configs").update({ is_active: false }).eq("id", 1),
        );
      }
      await storePrefs(db, { ...prefs, agent: id, enabled: op === "save" && prefs.enabled, model_id: modelId(c.model_id), llm: brain(c.llm).llm });
      await q(db.from("ai_configs").upsert(row));
      return json({ id, config: { ...row, model_id: modelId(c.model_id), llm: brain(c.llm).llm } });
    }
    if (op === "call" || op === "direct") {
      const direct = op === "direct";
      if (
        !prefs.enabled ||
        (direct
          ? !e.CALLIO_URL?.startsWith("https://") ||
            !e.CALLIO_WEBHOOK_TOKEN ||
            !(prefs.body || e.CALLIO_BODY)?.includes("{{phone}}")
          : !prefs.agent ||
            !prefs.phone ||
            !e.WEBHOOK_SECRET ||
            !e.ELEVENLABS_API_KEY ||
            !(await config())?.is_active)
      )
        throw Error("CRM: chưa bật gọi hoặc thiếu cấu hình");
      const c = await q(db.from("customers").select().eq("id", b.id).single());
      if (!direct) await checkAgentAvailability();
      const lid = await q(db.rpc("begin_call", { cid: b.id, manual: direct }));
      let sid;
      if (direct) {
        const r = await fetch(e.CALLIO_URL, {
          redirect: "error",
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...JSON.parse(e.CALLIO_HEADERS || "{}"),
          },
          body: (prefs.body || e.CALLIO_BODY).replaceAll("{{phone}}", c.phone),
        });
        if (r.ok) {
          const id = prefs.path
            .split(".")
            .reduce((v, k) => v?.[k], await r.json());
          if (id) sid = "direct-" + id;
        }
      } else {
        const r = await el("convai/sip-trunk/outbound-call", {
          agent_id: prefs.agent,
          agent_phone_number_id: prefs.phone,
          to_number: c.phone,
          async: true,
          conversation_initiation_client_data: {
            dynamic_variables: callVariables(c.name, customerFields(c).note || "Không có"),
          },
        });
        sid = r.conversation_id;
      }
      if (!sid) throw Error("CRM: thiếu mã cuộc gọi, cần đối soát");
      await q(db.from("call_logs").update({ call_sid: sid }).eq("id", lid));
      return json({ sid });
    }
    throw Error();
  } catch (err) {
    return json(
      {
        error: /^(ElevenLabs|CRM:)/.test(err.message)
          ? err.message
          : "Kiểm tra cấu hình và kết nối máy chủ",
      },
      400,
    );
  }
}

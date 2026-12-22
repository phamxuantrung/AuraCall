"use client";
import { readResponse } from "./response";
import Toast from "./toast";
import { callVariables } from "./agent";
import Studio from "./studio";
import { Settings } from "lucide-react";
import Preferences from "./preferences";
import { base } from "./options";
import { Brand, Coast, sample } from "./visual";
import {
  Users,
  Flame,
  Clock3,
  Phone,
  PhoneOutgoing,
  AudioLines,
  LogOut,
  Upload,
  Download,
  Search,
  ArrowRight,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { useState as state, useRef, useEffect } from "react";
import { defaults, statuses as S } from "./core";
const eligible = (c) => c.consent && [S[0], S[4]].includes(c.lead_status);
export default function Home() {
  const [checking, check] = state(true);
  const [show, toggle] = state(false);
  const [data, set] = state(null),
    [studio, tab] = state(false),
    [filter, F] = state("Tất cả"),
    [search, Q] = state(""),
    [message, M] = state(""),
    [config, C] = state(defaults),
    [selected, D] = state(null),
    [running, R] = state(false),
    [session, T] = state(null);
  const password = useRef(""),
    stop = useRef(false),
    last = useRef(0);
  async function api(op, b = {}) {
    if (data?.demo) {
      if (op === "history")
        return data.logs.filter((l) => l.customer_id === b.id);
      throw Error("Bản xem thử chỉ dùng để xem dữ liệu mẫu.");
    }
    const r = await fetch("/api/" + op, {
      method: "POST",
      headers: { "X-AuraCall": "1" },
      body: b instanceof FormData ? b : JSON.stringify(b),
    });
    if (r.status === 401) {
      if (op === "login") throw Error("Mật khẩu chưa đúng. Vui lòng nhập lại.");
      if (data && !data.demo) location.reload();
      throw Error("AUTH");
    }
    return readResponse(r, op);
  }
  async function run(fn) {
    M("");
    try {
      await fn();
    } catch (e) {
      M(e.message || "Có lỗi");
    }
  }
  async function refresh() {
    const d = await api("list");
    set(d);
    return d;
  }
  useEffect(() => {
    if (!data || data.demo) return;
    const id = setInterval(
      () => refresh().catch((e) => M(e.message)),
      (data.prefs?.refresh || 15) * 1000,
    );
    return () => clearInterval(id);
  }, [!!data, data?.prefs?.refresh]);
  function navigate(value) {
    M("");
    tab(value);
    if (!data?.demo) sessionStorage.setItem("aura.view", JSON.stringify(value));
  }
  async function restore() {
    const d = await refresh();
    C(d.config || defaults);
    const view = sessionStorage.getItem("aura.view");
    tab(view === "true" ? true : view === '"settings"' ? "settings" : false);
  }
  useEffect(() => {
    restore()
      .catch((e) => {
        if (e.message !== "AUTH") M(e.message);
      })
      .finally(() => check(false));
  }, []);
  async function logout() {
    if (!data.demo) await api("logout");
    sessionStorage.removeItem("aura.view");
    sessionStorage.removeItem("aura.step");
    location.reload();
  }
  if (checking)
    return (
      <main className="min-h-screen grid place-items-center">
        <Brand />
      </main>
    );
  if (!data)
    return (
      <main className="login">
        <div className="poster">
          <Coast />
          <Brand />
          <div className="caption">
            Mỗi cuộc gọi,
            <br />
            một kết nối.
          </div>
        </div>
        <div className="access">
          <form
            className="panel grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api("login", { password: password.current });
                password.current = "";
                await restore();
              });
            }}
          >
            <Brand />
            <h1>Chào bạn trở lại</h1>
            <p>Đăng nhập để quản lý khách hàng bảo hiểm.</p>
            <label htmlFor="pwd">Mật khẩu (tối thiểu 6 ký tự)</label>
            <div className="pwd">
              <LockKeyhole />
              <input
                required
                id="pwd"
                minLength={6}
                autoComplete="current-password"
                type={show ? "text" : "password"}
                placeholder="Mật khẩu cá nhân"
                onChange={(e) => (password.current = e.target.value)}
              />
              <button
                type="button"
                aria-label="Hiện hoặc ẩn mật khẩu"
                onClick={() => toggle(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <button>
              Đăng nhập <ArrowRight />
            </button>
            <button
              type="button"
              className="light"
              onClick={() => {
                M("");
                set(sample());
              }}
            >
              Xem thử với dữ liệu mẫu
            </button>
            {message}
          </form>
        </div>
      </main>
    );
  const prefs = data.prefs || base;
  const rows = data.rows,
    matches = (c, s) => s === "Tất cả" || c.lead_status.startsWith(s);
  const visible = rows.filter(
    (c) =>
      matches(c, filter) &&
      (c.name + c.phone.replace("+84", "0") + c.phone)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const queue = visible.filter(eligible).slice(0, prefs.limit);
  async function detail(c) {
    D({ ...c, history: await api("history", { id: c.id }) });
  }
  async function campaign(list, op = "call") {
    if (data.demo) throw Error("Bản xem thử không gọi điện.");
    if (
      !confirm(
        "Gọi " +
          list.length +
          " khách bằng " +
          (op === "call" ? "AI" : "Callio") +
          "?",
      )
    )
      return;
    R(true);
    stop.current = false;
    try {
      for (const [index, c] of list.entries()) {
        if (index && prefs.pause && !stop.current)
          await new Promise((r) => setTimeout(r, prefs.pause * 1000));
        if (stop.current) break;
        M("Đang gọi " + c.name);
        const { sid } = await api(op, { id: c.id });
        for (let i = 0; ; i++) {
          const d = await refresh();
          if (
            stop.current ||
            d.logs.some((l) => l.call_sid === sid && l.call_outcome)
          )
            break;
          if (i >= (prefs.duration + 100) / 4)
            throw Error("Thiếu webhook, hãy đối soát cuộc gọi");
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
      M("Đã kết thúc danh sách");
    } finally {
      R(false);
    }
  }
  async function file(op, f) {
    if (!f) return;
    if (op === "import") {
      let rows;
      if (/csv$/i.test(f.name))
        rows = (await import("papaparse")).default.parse(await f.text(), {
          header: true,
          skipEmptyLines: true,
        }).data;
      else {
        const w = new (await import("exceljs")).default.Workbook();
        await w.xlsx.load(await f.arrayBuffer());
        const [, keys, ...values] = w.worksheets[0].getSheetValues();
        rows = values
          .filter(Boolean)
          .map((v) =>
            Object.fromEntries(
              keys.slice(1).map((k, i) => [k, v[i + 1] ?? ""]),
            ),
          );
      }
      if (!rows[0] || !("phone" in rows[0])) throw Error("Thiếu cột phone");
      let n = 0;
      for (let i = 0; i < rows.length; i += 300)
        n += await api(op, { rows: rows.slice(i, i + 300) });
      await refresh();
      M(
        "Đã thêm " +
          n +
          " khách · Bỏ qua " +
          (rows.length - n) +
          " dòng trùng hoặc sai số",
      );
      return;
    }
    if (op === "clone") {
      if (!confirm("Bạn có quyền nhân bản giọng nói này?")) return;
      const a = new Audio(URL.createObjectURL(f));
      await new Promise((resolve, reject) => {
        a.onloadedmetadata = resolve;
        a.onerror = reject;
      });
      if (!(a.duration >= 60 && a.duration <= 300))
        throw Error("Cần mẫu 1–5 phút");
    }
    const form = new FormData();
    form.append("file", f);
    const r = await api(op, form);
    C({
      ...config,
      ...(op === "clone"
        ? { voice_id: r.voice_id }
        : {
            documents: [
              ...config.documents,
              { type: "file", id: r.id, name: f.name },
            ],
          }),
    });
    M(
      r.requires_verification
        ? "Xác minh giọng trên ElevenLabs trước khi dùng."
        : "Đã tải lên. Lưu để áp dụng cho agent.",
    );
  }
  function upload(op, label, accept) {
    return (
      <label className="btn">
        <Upload />
        {label}
        <input
          type="file"
          hidden
          accept={accept}
          onChange={(e) => {
            const f = e.target.files[0];
            e.target.value = "";
            run(() => file(op, f));
          }}
        />
      </label>
    );
  }
  async function report() {
    const w = new (await import("exceljs")).default.Workbook(),
      s = w.addWorksheet("Khách hàng");
    const keys = [
      "name",
      "phone",
      "age_group",
      "family_status",
      "note",
      "consent",
      "lead_status",
      "call_count",
      "last_call_at",
    ];
    s.addRow([...keys, "ai_summary", "next_action", "duration"]);
    for (const c of visible) {
      const l =
        data.logs.find((x) => x.customer_id === c.id) ||
        (c.call_count ? (await api("history", { id: c.id }))[0] : null);
      s.addRow([
        ...keys.map((k) => c[k]),
        l?.ai_summary,
        l?.next_action,
        l?.duration,
      ]);
    }
    s.columns.forEach((c) => (c.width = 24));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await w.xlsx.writeBuffer()]));
    a.download = "AuraCall.xlsx";
    a.click();
  }
  async function test() {
    if (session) {
      await session.endSession();
      T(null);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error(
        "Hãy mở AuraCall bằng Chrome hoặc Edge trên localhost hoặc HTTPS để dùng micro.",
      );
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch (err) {
      const reasons = {
        NotFoundError:
          "Không tìm thấy micro. Kết nối micro hoặc tai nghe có mic, rồi kiểm tra Windows → Hệ thống → Âm thanh → Đầu vào và bấm Gọi thử lại.",
        NotAllowedError:
          "Chưa có quyền dùng micro. Cho phép micro trong cài đặt trang web và quyền riêng tư của Windows.",
        NotReadableError:
          "Không thể mở micro. Đóng ứng dụng đang giữ micro rồi thử lại.",
      };
      throw Error(
        reasons[err.name] ||
          "Không mở được micro. Hãy kiểm tra thiết bị đầu vào.",
      );
    }
    const { Conversation } = await import("@elevenlabs/client");
    const { token } = await api("token");
    T(
      await Conversation.startSession({
        conversationToken: token,
        connectionType: "webrtc",
        dynamicVariables: callVariables("Minh", "Gọi thử"),
        onDisconnect: () => T(null),
        onError: (m) => M(String(m)),
        onModeChange: ({ mode }) => {
          if (mode === "listening") last.current = performance.now();
          else if (last.current)
            M(
              "Từ lúc bắt đầu nghe đến lúc nói (gồm cả lời bạn): " +
                Math.round(performance.now() - last.current) +
                " ms",
            );
        },
      }),
    );
  }
  const field = (k, label, Tag = "input") => (
    <label>
      {label}
      <Tag
        value={config[k]}
        onChange={(e) => C({ ...config, [k]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <header>
        <Brand /> {data.demo && <small>Dữ liệu mẫu</small>}
        <button
          className={studio ? "light" : ""}
          onClick={() => navigate(false)}
        >
          <Users />
          Khách hàng
        </button>
        <button
          className={studio === true ? "" : "light"}
          onClick={() => navigate(true)}
        >
          <AudioLines />
          AI Studio
        </button>
        <button
          className={studio === "settings" ? "" : "light"}
          onClick={() => navigate("settings")}
        >
          <Settings />
          Cài đặt
        </button>
        <button className="light ml-auto" onClick={() => run(logout)}>
          <LogOut /> Thoát
        </button>
      </header>
      <main className="max-w-7xl mx-auto p-5 md:p-9">
        <Toast message={message} clear={M} />
        {running && (
          <button onClick={() => (stop.current = true)}>
            Dừng sau số hiện tại
          </button>
        )}
        {studio === "settings" ? (
          <Preferences
            data={data}
            save={async (values) => {
              if (data.demo) {
                set({ ...data, prefs: values });
                M("Chỉ áp dụng trong bản xem thử");
                return;
              }
              const prefs = await api("settings", values);
              set({ ...data, prefs });
              M("Đã lưu cài đặt");
              await refresh();
            }}
          />
        ) : studio ? (
          <>
            <Studio
              {...{
                api,
                data,
                config,
                C,
                refresh,
                M,
                test,
                session,
                running,
                upload,
                field,
              }}
            />
          </>
        ) : (
          <>
            <footer>
              <h1 className="mr-auto">Khách hàng</h1>
              {upload("import", "Nhập dữ liệu", ".xlsx,.csv")}
              <button className="light" onClick={() => run(report)}>
                <Download />
                Xuất Excel
              </button>
              <button
                disabled={running || !queue.length}
                onClick={() => run(() => campaign(queue))}
              >
                <PhoneOutgoing />
                Gọi nối tiếp ({queue.length})
              </button>
            </footer>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {["Tất cả", "Khách nóng", S[4], S[0]].map((s, i) => (
                <button
                  key={s}
                  className={"card " + (filter === s ? "active" : "")}
                  onClick={() => F(s)}
                >
                  <span>
                    {
                      [
                        <Users key="u" />,
                        <Flame key="f" />,
                        <Clock3 key="c" />,
                        <Phone key="p" />,
                      ][i]
                    }
                    {i ? s : "Tổng khách hàng"}
                  </span>
                  <b>{rows.filter((c) => matches(c, s)).length}</b>
                </button>
              ))}
            </div>
            <h2 className="mt-7">
              <Flame />
              Khách nóng mới nhất
            </h2>
            <div className="flex gap-3 overflow-auto">
              {rows
                .filter((c) => matches(c, "Khách nóng"))
                .sort((a, b) =>
                  String(b.last_call_at).localeCompare(String(a.last_call_at)),
                )
                .slice(0, 5)
                .map((c) => (
                  <button
                    key={c.id}
                    className="hot"
                    onClick={() => run(() => detail(c))}
                  >
                    {c.name} · {c.lead_status.split(" - ")[1]}
                    <pre>
                      {data.logs.find((l) => l.customer_id === c.id)
                        ?.ai_summary || "Xem lịch sử"}
                    </pre>
                  </button>
                ))}
              {!rows.some((c) => matches(c, "Khách nóng")) && (
                <p>Chưa có khách đồng ý hẹn hoặc nhận thông tin qua Zalo.</p>
              )}
            </div>
            <section className="panel ledger mt-6 overflow-auto">
              <footer>
                <Search />
                <input
                  className="max-w-sm mr-auto"
                  placeholder="Tìm tên hoặc số điện thoại"
                  value={search}
                  onChange={(e) => Q(e.target.value)}
                />
                <select value={filter} onChange={(e) => F(e.target.value)}>
                  {["Tất cả", "Khách nóng", ...S].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </footer>
              <table>
                <thead>
                  <tr>
                    {["Khách hàng", "Trạng thái", "Số lượt", "Thao tác"].map(
                      (s) => (
                        <th key={s}>{s}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <i className="avatar">
                          {c.name.trim().split(/\s+/).at(-1)?.[0]}
                        </i>
                        <button
                          className="link"
                          onClick={() => run(() => detail(c))}
                        >
                          {c.name}
                        </button>
                        <div className="number">{c.phone}</div>
                      </td>
                      <td>
                        <span className={"status s" + S.indexOf(c.lead_status)}>
                          {c.lead_status.replace("Khách nóng - ", "")}
                        </span>{" "}
                        {!c.consent && " · Khóa"}
                      </td>
                      <td>{c.call_count}</td>
                      <td>
                        {["call", "direct"].map((op) => (
                          <button
                            key={op}
                            disabled={
                              running ||
                              !(
                                eligible(c) ||
                                (op === "direct" &&
                                  c.consent &&
                                  matches(c, "Khách nóng"))
                              )
                            }
                            className={op === "call" ? "" : "light"}
                            onClick={() => run(() => campaign([c], op))}
                          >
                            {op === "call" ? (
                              <>
                                <AudioLines />
                                Gọi AI
                              </>
                            ) : (
                              <>
                                <Phone />
                                Gọi trực tiếp
                              </>
                            )}
                          </button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && (
                <p>
                  Không có dữ liệu. Nhập bảng có cột name, phone, age_group,
                  family_status, note, consent.
                </p>
              )}
            </section>
          </>
        )}
        {selected && (
          <div className="drawer fixed inset-0 bg-black/30 flex justify-end">
            <section className="panel w-full max-w-lg overflow-auto">
              <button className="float-right light" onClick={() => D(null)}>
                Đóng
              </button>
              <h2>{selected.name}</h2>
              {selected.phone} · {selected.age_group} · {selected.family_status}
              <textarea
                value={selected.note || ""}
                onChange={(e) => D({ ...selected, note: e.target.value })}
              />
              <label>
                <input
                  type="checkbox"
                  checked={selected.consent}
                  onChange={(e) =>
                    D({ ...selected, consent: e.target.checked })
                  }
                />{" "}
                Đã đồng ý nhận cuộc gọi
              </label>
              <footer>
                <select
                  value={selected.lead_status}
                  onChange={(e) =>
                    D({ ...selected, lead_status: e.target.value })
                  }
                >
                  {S.map((s) => (
                    <option key={s} disabled={s === S[1]}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    run(async () => {
                      await api("edit", {
                        ...selected,
                        history: undefined,
                        status: selected.lead_status,
                      });
                      D(null);
                      await refresh();
                    })
                  }
                >
                  Lưu
                </button>
              </footer>
              {selected.history.map((l) => (
                <article className="border-t py-5" key={l.id}>
                  {new Date(l.created_at).toLocaleString("vi")} · {l.duration}s
                  <h2>{l.call_outcome}</h2>
                  <pre>{l.ai_summary}</pre>
                  {l.next_action}
                  {l.recording_url && (
                    <button
                      className="light"
                      onClick={() =>
                        run(async () => {
                          const src = l.recording_url.startsWith("/")
                            ? await api("audio", { id: l.call_sid })
                            : l.recording_url;
                          D({ ...selected, src });
                        })
                      }
                    >
                      Nghe lại
                    </button>
                  )}
                  <details>
                    <summary>Bản chép lời</summary>
                    <pre>{l.transcript}</pre>
                  </details>
                </article>
              ))}
              {selected.src && <audio controls autoPlay src={selected.src} />}
            </section>
          </div>
        )}
      </main>
    </>
  );
}

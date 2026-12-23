"use client";
import CustomerTable from "./customer-table";
import ExtensionCall from "./extension-call";
import PbxDialog from "./pbx-dialog";
import { listCustomers } from "./customer-list";
import { readResponse } from "./response";
import { customerKey, customerTemplate, prepareImport } from "./customers";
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
  ArrowLeft, ChevronRight, Folder, FolderPlus,
  FolderOpen,
  ArrowRight,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { useState as state, useRef, useEffect } from "react";
import { defaults, phone, statuses as S } from "./core";
const eligible = (c) => c.consent && [S[0], S[4], S[6]].includes(c.lead_status);
export default function Home() {
  const [checking, check] = state(true);
  const [show, toggle] = state(false);
  const [data, set] = state(null),
    [studio, tab] = state(false),
    [filter, updateFilter] = state("Tất cả"),
    [search, updateSearch] = state(""),
    [message, M] = state(""),
    [config, C] = state(defaults),
    [selected, D] = state(null),
    [running, R] = state(false),
    [session, T] = state(null);
  const password = useRef(""),
    importBox = useRef(null),
    importFile = useRef(null),
    stop = useRef(false),
    last = useRef(0);
  const [checked, setChecked] = state(new Set());
  const [batch,setBatch] = state([]);
  const [dialing, dial] = state(null);
  const [deleting, setDeleting] = state(false);
  const [importing, setImporting] = state(false);
  const [sort, updateSort] = state("new");
  const [page, go] = state(0);
  const [limit, updateLimit] = state(25);
  const [dense, compact] = state(false);
  function F(value) { updateFilter(value); go(0); }
  function Q(value) { updateSearch(value); go(0); }
  function setSort(value) { updateSort(value); go(0); }
  function size(value) { updateLimit(value); go(0); }
  const [folder, setFolder] = state(null);
  const [destination, setDestination] = state("");
  const [importLocked, setImportLocked] = state(false);
  const [organizing, setOrganizing] = state(false);
  useEffect(() => { setChecked(new Set()); }, [search, filter, folder]);
  useEffect(() => {
    if (!data || checking) return;
    sessionStorage.setItem(data.demo ? "aura.demoList" : "aura.customerList",
      JSON.stringify({ folder, search, filter, sort, page, limit, dense }));
  }, [!!data, data?.demo, checking, folder, search, filter, sort, page, limit, dense]);
  function restoreList(d) {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(d.demo ? "aura.demoList" : "aura.customerList"));
    } catch { return; }
    if (!saved || !["all", ""].includes(saved.folder) &&
        !d.folders?.some(f => f.id === saved.folder)) return;
    setFolder(saved.folder);
    if (typeof saved.search === "string") updateSearch(saved.search);
    if (["Tất cả", "Khách nóng", ...S].includes(saved.filter)) updateFilter(saved.filter);
    if (["new", "old", "name", "calls", "last"].includes(saved.sort)) updateSort(saved.sort);
    if ([10, 25, 50, 100].includes(saved.limit)) updateLimit(saved.limit);
    if (Number.isSafeInteger(saved.page) && saved.page >= 0) go(saved.page);
    compact(saved.dense === true);
  }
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
    if (d.syncWarning && !running) M(d.syncWarning);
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
    restoreList(d);
    C(d.config || defaults);
    const view = sessionStorage.getItem("aura.view");
    tab(view === "true" ? true : view === '"settings"' ? "settings" : false);
  }
  useEffect(() => {
    restore()
      .catch((e) => {
        if (e.message !== "AUTH") M(e.message);
        else if (sessionStorage.getItem("aura.demoList")) {
          const demo = sample();
          restoreList(demo);
          set(demo);
        }
      })
      .finally(() => check(false));
  }, []);
  async function logout() {
    if (!data.demo) await api("logout");
    sessionStorage.removeItem("aura.view");
    sessionStorage.removeItem("aura.step");
    sessionStorage.removeItem("aura.customerList");
    sessionStorage.removeItem("aura.demoList");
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
  const folders = data.folders || [];
  const activeFolder = folders.find(f => f.id === folder);
  const atHome = folder === null || (folder !== "" && folder !== "all" && !activeFolder);
  function openFolder(id) {
    setFolder(id); F("Tất cả"); Q(""); setChecked(new Set());
  }
  const folderName = id => folders.find(f => f.id === id)?.name || "Chưa phân loại";
  const folderOptions = <>
    <option value="">Chưa phân loại</option>
    {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
  </>;
  const counts = new Map();
  for (const c of data.rows) counts.set(c.folder || "", (counts.get(c.folder || "") || 0) + 1);
  const rows = atHome || folder === "all" ? data.rows : data.rows.filter(c => (c.folder || "") === folder),
    matches = (c, s) => s === "Tất cả" || c.lead_status.startsWith(s);
  const visible = listCustomers(rows, filter, search, sort);
  const selectable = visible.filter(c => c.lead_status !== S[1]);
  const picked = selectable.filter(c => checked.has(c.id));
  const allChecked = picked.length > 0 && picked.length === selectable.length;
  const folderLock = running || importing || deleting || organizing || data.demo;
  async function organize(action, id = folder) {
    if (folderLock) return;
    let name;
    if (action === "rename" || action === "create") {
      name = prompt("Tên thư mục khách hàng", action === "rename" ? activeFolder?.name : "")?.trim();
      if (!name) return;
    }
    if (action === "remove" && !confirm("Xóa thư mục “" + activeFolder.name + "”? Khách bên trong sẽ chuyển về Chưa phân loại.")) return;
    const ids = action === "move" ? picked.map(c => c.id) : undefined;
    setOrganizing(true);
    try {
      const result = await api("customer-folders", { action, id: action === "create" ? undefined : id, name, ids });
      await refresh();
      setChecked(new Set());
      if (action === "create" || action === "remove") {
        openFolder(action === "remove" ? null : result.id);
      }
      if (action === "move") M("Đã chuyển " + ids.length + " khách vào " + folderName(id));
    } finally { setOrganizing(false); }
  }
  const queue = (checked.size ? picked : visible).filter(eligible).slice(0, prefs.limit);
  async function removeCustomers() {
    if (!picked.length || deleting || running) return;
    const history = picked.filter(c => c.call_count > 0).length;
    const warning = history ? "\n" + history + " khách có lịch sử gọi. Lịch sử này cũng sẽ bị xóa khỏi CRM." : "";
    if (!confirm("Xóa vĩnh viễn " + (picked.length === 1 ? picked[0].name + " (" + picked[0].phone + ")" : picked.length + " khách đã chọn") + "?" + warning + "\nKhông thể hoàn tác.")) return;
    setDeleting(true);
    let count = 0;
    try {
      for (let i = 0; i < picked.length; i += 80) {
        count += await api("delete-customers", {
          ids: picked.slice(i, i+80).map(c => c.id),
          confirm: true,
          hasFolders: folders.length > 0,
          historyCounts: Object.fromEntries(picked.slice(i, i+80).map(c => [c.id, c.call_count])),
        });
      }
      M("Đã xóa " + count + " khách · Bỏ qua " + (picked.length-count) + " khách.");
    } catch (err) {
      throw Error("Đã xác nhận xóa " + count + " khách. " + err.message);
    } finally {
      setDeleting(false);
      setChecked(new Set());
      await refresh();
    }
  }
  async function detail(c) {
    D({ ...c, originalPhone:c.phone, previous:c.lead_status, history: await api("history", { id: c.id }) });
  }
  function campaign(list) {
    if (data.demo) throw Error("Bản xem thử không gọi điện.");
    if (!list.length || running) return;
    setBatch(list);
    M("");
  }
  async function callBatch(list,auth,report) {
    R(true);
    stop.current = false;
    let failed=0, completed=0, outcome="";
    try {
      for (const [index, c] of list.entries()) {
        if (index && prefs.pause && !stop.current)
          await new Promise((r) => setTimeout(r, prefs.pause * 1000));
        if (stop.current) break;
        report(index,"Đang gọi qua Asterisk","Giữ cửa sổ này mở đến khi cuộc gọi kết thúc.");
        const { sid, failure } = await api("call", { id:c.id,phone:c.phone,...auth,confirm:true });
        if (failure) {
          failed++;
          report(index,"Chưa kết nối được",failure);
          await refresh();
          if (list.length===1 || !/SIP (480|486|603)|không nghe|không bắt máy/i.test(failure)) throw Error(failure);
          continue;
        }
        report(index,"Đang lấy kết quả","Đang đối chiếu hội thoại với ElevenLabs.");
        for (let i = 0; ; i++) {
          const d = await refresh();
          if(d.syncWarning) report(index,"Đang chờ kết quả",d.syncWarning);
          const log = d.logs.find(l=>l.call_sid===sid);
          if (log?.ai_summary?.includes("đối soát")) throw Error("Kiểm tra lịch sử ElevenLabs trước khi tiếp tục.");
          if (/^SIP (401|403|407)\b/.test(log?.ai_summary || ""))
            throw Error(log.ai_summary+" Kiểm tra xác thực SIP chiều ra của ElevenLabs.");
          if (list.length===1 && log?.call_outcome===S[6])
            throw Error(log.ai_summary?.startsWith("SIP ") ? log.ai_summary : "Cuộc gọi thất bại. Kiểm tra lịch sử ElevenLabs.");
          if (log?.call_outcome) {
            outcome=log.call_outcome;
            if(outcome===S[6]) failed++; else completed++;
            report(index,"Đã cập nhật kết quả",outcome);
            break;
          }
          if (i >= (prefs.duration + 100) / 4)
            throw Error("Chưa có kết quả. Kiểm tra lịch sử ElevenLabs trước khi gọi lại.");
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
      return {title:list.length===1?"Đã cập nhật kết quả":stop.current?"Đã dừng chiến dịch":"Đã kết thúc chiến dịch",
        text:list.length===1?outcome:completed+" đã xử lý · "+failed+" thất bại · "+(list.length-completed-failed)+" chưa gọi"};
    } finally {
      R(false);
    }
  }
  async function file(op, f, approved = false) {
    if (!f) return;
    if (op === "import") {
      let rows, hasConsent = false;
      if (/csv$/i.test(f.name)) {
        const parsed = (await import("papaparse")).default.parse(await f.text(), {
          header: true,
          transformHeader: customerKey,
          skipEmptyLines: true,
        });
        rows = parsed.data;
        hasConsent = parsed.meta.fields?.includes("consent");
      } else {
        const w = new (await import("exceljs")).default.Workbook();
        await w.xlsx.load(await f.arrayBuffer());
        const [, keys, ...values] = w.worksheets[0].getSheetValues();
        rows = values
          .filter(Boolean)
          .map((v) =>
            Object.fromEntries(
              Array.from(keys.slice(1), (k, i) => [customerKey(k), v[i + 1] ?? ""]),
            ),
          );
      }
      if (!rows[0]) throw Error("Chưa có khách hàng. Nhập dữ liệu từ dòng 2.");
      if (!("phone" in rows[0])) throw Error("Thiếu cột SĐT hoặc phone.");
      rows = prepareImport(rows, approved, hasConsent);
      let n = 0;
      try {
        for (let i = 0; i < rows.length; i += 300)
          n += await api(op, { rows: rows.slice(i, i + 300), folder: destination });
      } finally { await refresh(); }
      openFolder(destination);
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
  async function template() {
    const book = new (await import("exceljs")).default.Workbook();
    customerTemplate(book);
    await downloadExcel(book, "AuraCall-Mau-khach-hang.xlsx");
  }
  async function report() {
    const w = new (await import("exceljs")).default.Workbook(),
      s = w.addWorksheet("Khách hàng");
    const keys = [
      "name",
      "phone",
      "address",
      "age_group",
      "family_status",
      "note",
      "consent",
      "lead_status",
      "call_count",
      "last_call_at",
    ];
    s.addRow([...keys, "Thư mục", "ai_summary", "next_action", "duration"]);
    for (const c of visible) {
      const l =
        data.logs.find((x) => x.customer_id === c.id) ||
        (c.call_count ? (await api("history", { id: c.id }))[0] : null);
      s.addRow([
        ...keys.map((k) => c[k]),
        folderName(c.folder),
        l?.ai_summary,
        l?.next_action,
        l?.duration,
      ]);
    }
    s.columns.forEach((c) => (c.width = 24));
    await downloadExcel(w, "AuraCall.xlsx");
  }
  async function downloadExcel(w, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await w.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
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
    const { token } = await api("token", { agent: data.prefs.agent });
    let disconnected = false, spoke = false, conversationId;
    last.current = 0;
    const active = await Conversation.startSession({
        conversationToken: token,
        connectionType: "webrtc",
        dynamicVariables: callVariables("Minh", "Gọi thử"),
        onConnect: (info) => { conversationId = info.conversationId; },
        onDisconnect: async (details) => {
          disconnected = true;
          T(null);
          if (details?.reason === "user") return;
          if (spoke && details?.reason !== "error") return;
          const label = config.agent_name || "Trợ lý";
          M(label + (spoke ? " bị ngắt kết nối." : " chưa phát lời chào. Phiên ElevenLabs đã ngắt."));
          if (!conversationId || spoke) return;
          const result = await api("test-status", { id: conversationId }).catch(() => null);
          if (result?.code === 3000)
            M("ElevenLabs không khởi tạo được phiên cho " + label + " (3000). Kiểm tra Conversations trên ElevenLabs.");
        },
        onError: (m) => M(String(m)),
        onModeChange: ({ mode }) => {
          if (mode === "speaking") spoke = true;
          if (mode === "listening") last.current = performance.now();
          else if (last.current)
            M(
              "Từ lúc bắt đầu nghe đến lúc nói (gồm cả lời bạn): " +
                Math.round(performance.now() - last.current) +
                " ms",
            );
        },
      });
    if (!disconnected) T(active);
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
      <header className="appNav">
        <Brand /> {data.demo && <small>Dữ liệu mẫu</small>}
        <button
          className={studio ? "light" : ""}
          onClick={() => { openFolder(null); navigate(false); }}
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
      <main className={studio ? "max-w-7xl mx-auto p-5 md:p-9" : "crm"}>
        {batch.length ? <PbxDialog list={batch} extension={data.extension} agent={data.config?.agent_name}
          duration={prefs.duration} start={callBatch} stop={()=>{stop.current=true;}}
          close={()=>{setBatch([]);M("");}} settings={()=>navigate("settings")}/>
          : <Toast message={message} clear={M} />}
        {studio === "settings" ? (
          <Preferences
            data={data}
            save={async (values) => {
              if (data.demo) {
                set({ ...data, prefs: values });
                M("Chỉ áp dụng trong bản xem thử");
                return;
              }
              try {
                await api("settings", values);
              } catch (error) {
                await refresh().catch(() => {});
                throw error;
              }
              const saved = await refresh();
              M(saved.config?.is_active
                ? "Đã lưu · " + saved.config.agent_name + " · Tối đa " + saved.prefs.duration + " giây"
                : "Đã lưu cài đặt. Kiểm tra cấu hình trợ lý trong AI Studio.");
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
            <footer className="crmTitle">
              {!atHome && <button className="light backFolder" aria-label="Quay lại thư mục" title="Quay lại thư mục" onClick={() => openFolder(null)}>
                <ArrowLeft/>
              </button>}
              <div className={"mr-auto folderTitle"+(atHome?"":" folderHeading")}>
                <h1>{atHome ? "Thư mục khách hàng" : folder === "all" ? "Tất cả khách hàng" : folderName(folder)}</h1>
                <p>{atHome && folders.length + " thư mục riêng · "}{rows.length} khách hàng</p>
              </div>
              <button className="light" disabled={importing || deleting || organizing} onClick={() => {
                setDestination(activeFolder?.id || "");
                setImportLocked(false);
                importBox.current.showModal();
              }}>
                <Upload /> {importing ? "Đang nhập…" : "Nhập Excel"}
              </button>
              <dialog ref={importBox} className="importCustomers" aria-labelledby="importTitle">
                <button className="light float-right" onClick={() => importBox.current.close()}>Đóng</button>
                <h2 id="importTitle">Nhập khách hàng</h2>
                <p>Điền Tên, SĐT và Địa chỉ từ dòng 2 của trang tính đầu tiên. Số trùng hoặc sai định dạng sẽ được bỏ qua.</p>
                <button className="light" onClick={() => run(template)}><Download /> Tải mẫu Excel</button>
                <label className="mt-4">Nhập vào thư mục
                  <select value={destination} onChange={e => setDestination(e.target.value)}>{folderOptions}</select>
                </label>
                <p>Với danh sách đã đồng ý, mẫu 3 cột tự mở gọi AI. Nếu có cột “Đã đồng ý gọi AI” hoặc “consent”, quyền gọi theo từng dòng. Số trùng giữ nguyên.</p>
                <label className="flex gap-2 items-center my-3">
                  <input className="size-5" type="checkbox" checked={importLocked} onChange={e=>setImportLocked(e.target.checked)} />
                  Danh sách chưa xác nhận đồng ý, chỉ nhập để quản lý
                </label>
                <input ref={importFile} hidden type="file" accept=".xlsx,.csv" onChange={e => {
                  const f = e.target.files[0];
                  if (!f) return;
                  e.target.value = "";
                  importBox.current.close();
                  setImporting(true);
                  run(() => file("import", f, !importLocked)).finally(() => setImporting(false));
                }} />
                <button onClick={() => importFile.current.click()}><Upload /> {importLocked ? "Nhập để quản lý" : "Nhập khách đã đồng ý gọi AI"}</button>
              </dialog>
              {atHome ? <button disabled={folderLock} onClick={() => run(() => organize("create"))}><FolderPlus/> Tạo thư mục</button> : <>
              <button className="light" onClick={() => run(report)}>
                <Download />
                Xuất Excel
              </button>
              <button
                disabled={running || deleting || !queue.length}
                onClick={() => run(() => campaign(queue))}
              >
                <PhoneOutgoing />
                Gọi nối tiếp ({queue.length})
              </button>
              </>}
            </footer>
            {atHome ? <section className="folderIndex" aria-label="Mở thư mục khách hàng">
              {[{id:"all",name:"Tất cả khách hàng"},{id:"",name:"Chưa phân loại"},...folders].map(f =>
                <button key={f.id} disabled={organizing || deleting || importing} onClick={() => openFolder(f.id)}>
                  <i>{f.id === "all" ? <Users/> : f.id ? <Folder/> : <FolderOpen/>}</i>
                  <span>{f.name}</span>
                  <b>{f.id === "all" ? data.rows.length : counts.get(f.id) || 0} khách</b>
                  <ChevronRight/>
                </button>)}
            </section> : <>
            {activeFolder && <div className="folderActions">
              <button disabled={folderLock} onClick={() => run(() => organize("rename"))}>Đổi tên</button>
              <button disabled={folderLock} onClick={() => run(() => organize("remove"))}>Xóa thư mục</button>
            </div>}
            <div className="crmStats">
              {["Tất cả", "Khách nóng", S[4], S[0]].map((s, i) => (
                <button
                  key={s}
                  aria-pressed={filter === s} className={"card " + (filter === s ? "active" : "")}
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
            <CustomerTable {...{
              page, go, limit, size, dense, compact,
              visible, rows, search, Q, filter, F, sort, setSort, checked, setChecked,
              picked, selectable, allChecked, running, deleting, folderLock, folderOptions,
              organize, run, removeCustomers, detail, campaign, eligible, folder,
              changeStatus: async (c,status) => {
                await api("status",{id:c.id,status,previous:c.lead_status,count:c.call_count});
                await refresh();
                M("Đã cập nhật · "+status);
              },
              folderName, M, queue, dial
            }} />
            <details className="panel crmHot folderHot"><summary>Khách nóng mới nhất</summary>
            <div className="hotList">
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
                    {c.name}<span>{c.lead_status.split(" - ")[1]}</span>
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
            </details>
            </>}
          </>
        )}
        {dialing && <ExtensionCall customer={dialing} data={data} api={api} refresh={refresh}
          close={() => dial(null)}
          review={() => {
            const customer = dialing;
            dial(null);
            if (selected?.id !== customer.id) run(() => detail(customer));
          }}
          settings={() => { dial(null); D(null); navigate("settings"); }} />}
        {selected && (
          <div className="drawer fixed inset-0 bg-black/30 flex justify-end">
            <section className="panel w-full max-w-lg overflow-auto">
              <button className="float-right light" onClick={() => D(null)}>
                Đóng
              </button>
              <h2>{selected.name}</h2>
              {[selected.age_group, selected.family_status].filter(Boolean).join(" · ")}
              <label>Số điện thoại
                <input type="tel" autoComplete="off" value={selected.phone}
                  disabled={selected.previous===S[1] || running || deleting}
                  aria-invalid={!phone(selected.phone)}
                  onChange={e => D({...selected, phone:e.target.value})}/>
              </label>
              {!phone(selected.phone) ? <small role="alert">Nhập số di động hợp lệ, ví dụ 0912 345 678.</small>
                : phone(selected.phone)!==selected.originalPhone && <small>Lưu số mới trước khi gọi.</small>}
              <div className="my-3"><button disabled={running || deleting || phone(selected.phone)!==selected.originalPhone} onClick={() => {
                const c = data.rows.find(row => row.id === selected.id);
                if (c) dial(c);
              }}><Phone/> Gọi qua Callio</button></div>
              <label>Địa chỉ
                <input value={selected.address || ""}
                  onChange={e => D({ ...selected, address: e.target.value })} />
              </label>
              <textarea
                value={selected.note || ""}
                onChange={(e) => D({ ...selected, note: e.target.value })}
              />
              <label>
                <input
                  type="checkbox"
                  disabled={[S[5],S[7]].includes(selected.lead_status)}
                  checked={selected.consent && ![S[5],S[7]].includes(selected.lead_status)}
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
                <button disabled={!phone(selected.phone) || selected.previous===S[1] || running || deleting}
                  onClick={() =>
                    run(async () => {
                      await api("edit", {
                        ...selected,
                        history: undefined,
                        status: selected.lead_status,
                      });
                      D(null);
                      await refresh();
                      M("Đã lưu thông tin khách hàng");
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

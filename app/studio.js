import { splitScript } from "./playbooks";
import PhoneTest from "./phone-preview";
import "./atelier.css";
import Toast from "./toast";
import Coaching from "./coaching";
import { brains } from "./brain";
import Library from "./library";
import { useEffect, useState } from "react";
import {
  Plus,
  RefreshCw,
  Phone,
  Save,
  Mic,
  BookOpen, AudioLines, MessagesSquare, FolderOpen, PhoneCall, SlidersHorizontal, Sparkles, Clock3, Cpu, CircleCheck,
  Headphones,
  ArrowRight,
  Check,
  FileText,
} from "lucide-react";
import { models, legacy } from "./models";
function VoicePreview({ api, config, run }) {
  const label = models[config.model_id || legacy];
  const [url, setUrl] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  function preview() {
    const text = config.first_message.replaceAll("{{customer_name}}", "Minh").replaceAll("{{note}}", "Gọi thử");
    if (!confirm("Dùng credit ElevenLabs để đọc bằng " + label + "?\n\n" + text)) return;
    run(async () => setUrl(await api("voice-sample", {
      id: config.voice_id, model_id: config.model_id, text, confirm: true, speed: config.speed,
      similarity_boost: config.similarity_boost, stability: config.stability,
    })));
  }
  return url ? <audio controls className="w-full" src={url} /> :
    <button type="button" className="listenPreview" onClick={preview} disabled={!config.first_message?.trim()}>
      <Headphones /> Nghe lời chào · {label}
    </button>;
}

export default function Studio({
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
}) {
  const [library, openLibrary] = useState(false);
  const [step, go] = useState(
    () => Number(sessionStorage.getItem("aura.step")) || 0,
  );
  function move(i) {
    go(i);
    document.querySelector(".studio")?.scrollIntoView({block:"start"});
    sessionStorage.setItem("aura.step", String(i));
  }
  const [lists, L] = useState({ voices: [], agents: [] }),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [bound, A] = useState(data.prefs?.agent || "");
  const current = data.prefs?.agent || "";
  async function load(op) {
    let items = [],
      cursor;
    do {
      const page = await api(op, { cursor });
      items.push(...page.items);
      cursor = page.cursor;
    } while (cursor && items.length < 2000);
    L((old) => ({ ...old, [op]: items }));
  }
  async function run(fn) {
    E("");
    M("");
    B(true);
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  function reload() {
    return run(() => Promise.all([load("agents"), load("voices")]));
  }
  useEffect(() => {
    if (!data.demo) reload();
  }, []);
  const voice = lists.voices.find((x) => x.id === config.voice_id);
  const model = config.model_id || legacy;
  const [extra, setExtra] = useState(null);
  useEffect(() => {
    const id = config.voice_id;
    if (data.demo || voice?.training || !id || !/^\w[\w-]{1,99}$/.test(id)) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const states = await api("voice-training", { id });
        if (active) setExtra({ id, states });
      } catch { if (active) setExtra(null); }
    }, 600);
    return () => { active = false; clearTimeout(timer); };
  }, [config.voice_id, voice?.training, data.demo]);
  const states = voice?.training || (extra?.id === config.voice_id && extra?.states) || {};
  const recommended = Object.keys(models).find(id => states[id] === "fine_tuned");
  const failed = states[model] === "failed";
  const warning = failed && (
    <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
      <strong>{voice?.name || "Giọng này"}</strong> đã lỗi huấn luyện trên {models[model]}.
      {recommended ? <button type="button" disabled={busy || !!session} className="mt-2"
        onClick={() => { C({ ...config, model_id: recommended }); move(0); }}>
        Dùng {models[recommended]}
      </button> : " Chọn model hoặc giọng khác ở bước 1."}
    </div>
  );
  function sync(op, id) {
    if (
      op === "select" &&
      !confirm(
        "Tải cấu hình Agent này và thay bản đang soạn? Gọi thật sẽ được tắt.",
      )
    )
      return;
    if (
      op === "create" &&
      !confirm(
        "Tạo Agent riêng tư trên ElevenLabs từ bản đang soạn và chọn làm Agent hiện tại? Gọi thật sẽ được tắt.",
      )
    )
      return;
    if (
      op === "save" &&
      !confirm(
        "Đồng bộ kịch bản, giọng, tài liệu, thời lượng và các trường phân loại lên Agent hiện tại?",
      )
    )
      return;
    run(async () => {
      const r = await api(op, { ...config, current, id });
      A(r.id);
      C(r.config);
      M(
        op === "select"
          ? "Đã tải Agent. Kiểm tra và lưu đồng bộ trước khi gọi thật."
          : op === "create"
            ? "Đã tạo Agent tiếng Việt và lưu ID. Bạn có thể gọi thử."
            : "Đã đồng bộ",
      );
      await refresh();
      if (op === "create") await load("agents");
      if (op === "select") move(0);
      else if (step !== 1) move(2);
    });
  }
  const lock = busy || running || !!session || data.demo;
  const dirty = [
    "llm",
    "model_id",
    "voice_id",
    "agent_name",
    "stability",
    "similarity_boost",
    "speed",
    "first_message",
    "system_prompt",
    "documents",
  ].some((k) => JSON.stringify(config[k]) !== JSON.stringify(data.config?.[k]));
  const ready =
    !failed && current && bound === current && data.config?.is_active && !dirty;
  const voices = lists.voices
    .slice()
    .sort((a, b) => Number(b.language === "vi") - Number(a.language === "vi"));
  const names = ["Giọng nói", "Kịch bản", "Gọi thử", "Tình huống", "Tài liệu"];
  const icons = [AudioLines, BookOpen, PhoneCall, MessagesSquare, FolderOpen];
  const order = [0,1,3,4,2];
  const index = order.indexOf(step);
  const count = splitScript(config.system_prompt).rows.length;
  const complete = !failed && [
    "agent_name",
    "voice_id",
    "first_message",
    "system_prompt",
  ].every((k) => config[k]?.trim());
  return (
    <div className="studio atelier">
      {library && (
        <Library
          api={api}
          config={config}
          voices={voices}
          onClose={() => openLibrary(false)}
          apply={(voice_id) => {
            C({ ...config, voice_id });
            M("Đã chọn giọng cho bản soạn. Bấm Lưu & đồng bộ để áp dụng.");
          }}
          update={(voice) =>
            L((old) => ({
              ...old,
              voices: [voice, ...old.voices.filter((v) => v.id !== voice.id)],
            }))
          }
        />
      )}
      <footer>
        <div className="studioTitle mr-auto"><h1>AI Studio</h1><p>Thiết lập, huấn luyện và thử giọng trợ lý</p></div>
        <select
          aria-label="Chọn trợ lý"
          value={current}
          disabled={lock}
          onChange={(e) => sync("select", e.target.value)}
        >
          <option disabled value="">
            Chọn trợ lý có sẵn
          </option>
          {current && !lists.agents.some((a) => a.id === current) && (
            <option value={current}>
              {config.agent_name || "Trợ lý hiện tại"}
            </option>
          )}
          {lists.agents.map((a) => (
            <option value={a.id} key={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <button
          className="light"
          title="Làm mới danh sách"
          aria-label="Làm mới danh sách"
          onClick={reload}
          disabled={lock}
        >
          <RefreshCw />
        </button>
        {current && (
          <button
            className="light"
            disabled={lock || !complete}
            onClick={() => sync("create")}
          >
            <Plus />
            Nhân bản
          </button>
        )}
      </footer>
      <Toast message={error} clear={E} error />
      <nav className="studioTabs" aria-label="Không gian AI Studio">
        {order.map(i => {
          const Icon = icons[i];
          return <button key={i} disabled={!!session && i!==2} aria-pressed={step===i} onClick={()=>move(i)}>
            <Icon /> {names[i]}{(i===3||i===4) && <small>{i===3 ? count : config.documents.length}</small>}
          </button>;
        })}
      </nav>
      {!ready && !data.demo && <div className="mobileSync">
        <span>{busy ? "Đang xử lý…" : "Chưa đồng bộ"}</span>
        <button disabled={lock || !complete || bound !== current} onClick={() => sync(current ? "save" : "create")}>
          <Save />{current ? "Lưu & đồng bộ" : "Tạo trợ lý"}
        </button>
      </div>}
      <div className="workbench">
        <div className="editor panel">
          <fieldset disabled={busy || !!session}>
            {step === 0 ? (
              <>
                <div className="sectionLine"><div><h2>Giọng của trợ lý</h2><p>Chọn giọng và nghe mẫu trước khi tinh chỉnh.</p></div>
                <button
                  className="light" disabled={lock}
                  onClick={() => {
                    document.querySelector(".listen audio")?.pause();
                    openLibrary(true);
                  }}
                >
                  <Headphones />
                  Thư viện giọng
                </button></div>
                <div className="voiceFields">{field("agent_name", "Tên trợ lý")}
                <label>
                  Giọng đọc
                  <select
                    value={voice?.id || ""}
                    onChange={(e) => C({ ...config, voice_id: e.target.value })}
                  >
                    <option disabled value="">
                      {config.voice_id
                        ? "Giọng từ Voice ID"
                        : busy
                          ? "Đang tải giọng…"
                          : "Chọn một giọng nói"}
                    </option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.language === "vi" ? "Tiếng Việt · " : ""}
                        {v.name}{v.training?.[model] === "failed" ? " · Lỗi trên model này" : v.training?.[model] === "fine_tuned" ? " · ✓" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                </div><label>Model giọng nói
                  <select value={model} onChange={e => C({ ...config, model_id: e.target.value })}>
                    {Object.entries(models).map(([id, title]) => (
                      <option key={id} value={id} disabled={states[id] === "failed"}>
                        {title} · {states[id] === "failed" ? "Lỗi huấn luyện" :
                          states[id] === "fine_tuned" ? (id === recommended ? "✓ Đề xuất" : "✓ Đã huấn luyện") : "Chưa xác minh"}
                      </option>
                    ))}
                  </select>
                </label>
                {warning}
                {voice?.preview?.startsWith("https://") && (
                  <div className="listen"><div className="sampleLabel">
                    <Headphones />
                    Mẫu thư viện</div>
                    <audio controls preload="none" src={voice.preview} />
                  </div>
                )}
                {!failed && !data.demo && config.voice_id && <VoicePreview
                  key={JSON.stringify([model, config.voice_id, config.first_message, config.speed, config.similarity_boost, config.stability])}
                  {...{ api, config, run }}
                />}
                <section className="tunePanel">
                  <h2><SlidersHorizontal /> Tinh chỉnh giọng</h2><div className="knobs">
                  {["speed", "stability", "similarity_boost"].map((k, i) => (
                    <label key={k}>
                      {["Tốc độ nói", "Độ ổn định", "Độ tương đồng"][i]}
                      <b className="float-right">
                        {i
                          ? Math.round(config[k] * 100) + "%"
                          : config[k] + "×"}
                      </b>
                      <input
                        style={{"--percent": ((config[k]-(i?0:.7))/(i?1:.5))*100+"%"}}
                        type="range"
                        min={i ? 0 : 0.7}
                        max={i ? 1 : 1.2}
                        step=".01"
                        value={config[k]}
                        onChange={(e) => C({ ...config, [k]: +e.target.value })}
                      />
                    </label>
                  ))}</div>
                </section>
                <details>
                  <summary>Nhân bản giọng hoặc nhập Voice ID</summary>
                  {upload(
                    "clone",
                    "Chọn bản ghi 1–5 phút · tối đa 4 MB",
                    ".mp3,.wav,.m4a",
                  )}
                  {field("voice_id", "Voice ID")}
                </details>
              </>
            ) : step === 1 || step === 3 ? (
              <>
                <Coaching situations={step===3} {...{ config, C, M, api, run, ready, current, lock }} />
                </>
            ) : step === 4 ? (
              <>
                <div className="sectionLine"><div><h2>Tài liệu sản phẩm</h2><p>Trợ lý tra cứu các tệp này khi trả lời khách.</p></div></div>
                <section className="docShelf">
                  {!config.documents.length && <div className="emptyDocs"><FolderOpen/><h2>Chưa có tài liệu</h2><p>Thêm quy tắc, biểu phí hoặc bảng quyền lợi cho kịch bản này.</p></div>}
                  {config.documents.map((d) => (
                    <div className="flex items-center gap-2" key={d.id}>
                      <FileText />
                      {d.name}
                      <button
                        className="light ml-auto"
                        onClick={() =>
                          C({
                            ...config,
                            documents: config.documents.filter(
                              (x) => x.id !== d.id,
                            ),
                          })
                        }
                      >
                        Gỡ
                      </button>
                    </div>
                  ))}
                  {upload(
                    "document",
                    "Thêm PDF hoặc TXT · tối đa 4 MB",
                    ".pdf,.txt",
                  )}
                </section>
              </>
            ) : (
              <>
                <h2>
                  <Headphones />
                  Thử nói chuyện với {config.agent_name || "trợ lý"}
                </h2>
                {warning || <p>{voice?.name || config.voice_id} · {models[model]}</p>}
                <PhoneTest {...{ api, data, ready, lock, run, M, current }} />
                <div className="micHeading"><Mic/><h2>Thử bằng micro</h2></div>
                <p>Trò chuyện trên máy tính, không gọi đến khách hàng. Có thể tốn credit ElevenLabs.</p>
                <div className="quote">
                  {(config.first_message || "").replaceAll(
                    "{{customer_name}}",
                    "Minh",
                  )}
                </div>
                <p>
                  Thử ngắt lời bằng câu “Anh đang bận” hoặc hẹn “Chiều mai gọi
                  lại lúc 3 giờ” để kiểm tra cách trợ lý trả lời.
                </p>
              </>
            )}
          </fieldset>
          <footer>
            {index > 0 && !session && (
              <button className="light" onClick={() => move(order[index - 1])}>
                Quay lại
              </button>
            )}
            {index < order.length - 1 && (
              <button className="ml-auto" onClick={() => move(order[index + 1])}>
                {names[order[index + 1]]}
                <ArrowRight />
              </button>
            )}
            {step === 2 && (
              <button
                className="ml-auto"
                disabled={!session && (lock || !ready)}
                onClick={() => run(test)}
              >
                <Phone />
                {session ? "Kết thúc" : "Thử bằng micro"}
              </button>
            )}
          </footer>
        </div>
        <div className="studioSide">
          <section className="identity">
            <div className="signature">
              <svg viewBox="0 0 360 140" preserveAspectRatio="none" aria-hidden="true">
                {Array.from({length:31},(_,i)=><path key={i} fill="none" stroke={i<17?"#83d9ba":"#ffd0a2"} strokeWidth=".93" opacity=".7"
                  d={`M-8 ${66+i*1.7} C70 ${-24+i*5}, 114 ${170-i*4}, 188 ${76+i*.5} S280 ${-36+i*6}, 380 ${77-i*.9}`}/>)}
              </svg>
              <span><AudioLines/> Trợ lý giọng nói</span>
              <h2>{config.agent_name || "Trợ lý mới"}</h2>
            </div>
            <dl>{[[AudioLines,"Giọng đọc",voice?.name?.split(" - ")[0] || (config.voice_id?"Tùy chỉnh":"Chưa chọn")],[Sparkles,"Giọng AI",models[model]],[Cpu,"Hội thoại",brains[config.llm]],[Clock3,"Thời lượng",(data.prefs?.duration || 60)+" giây"]].map(([Icon,title,value])=>
              <div key={title}><dt><Icon/>{title}</dt><dd>{value}</dd></div>)}</dl>
          </section>
          <div className="panel grid gap-4 syncBox">
            <h2>
              {ready ? (
                <>
                  <CircleCheck />
                  Đã đồng bộ
                </>
              ) : current ? (
                "Chưa đồng bộ"
              ) : (
                "Thiết lập trợ lý"
              )}
            </h2>
            <p>
              {data.demo
                ? "Bản xem thử dùng dữ liệu mẫu. Đăng nhập để lưu và gọi thử."
                : busy
                  ? "Đang kết nối ElevenLabs…"
                  : !config.voice_id
                    ? "Chọn giọng ở bước 1 để tiếp tục."
                    : failed ? "Chọn model tương thích ở bước Giọng nói."
                    : !complete
                      ? "Điền đủ tên, lời chào và kịch bản."
                      : ready
                        ? "Bạn có thể gọi thử ngay bằng micro."
                        : current
                          ? "Lưu thay đổi lên ElevenLabs trước khi gọi thử."
                          : "Tạo trợ lý để lưu giọng và kịch bản trên ElevenLabs."}
            </p>
            {!ready && (
              <button
                disabled={lock || !complete || bound !== current}
                onClick={() => sync(current ? "save" : "create")}
              >
                <Save />
                {current ? "Lưu & đồng bộ" : "Tạo trợ lý"}
              </button>
            )}
            {ready && step !== 2 && (
              <button onClick={() => move(2)}>
                <Phone />
                Gọi thử ngay
              </button>
            )}
            {current && (
              <details>
                <summary>Quản lý trợ lý</summary>
                <p className="break-all">{current}</p>
                <button
                  className="light"
                  disabled={lock}
                  onClick={() => sync("select", current)}
                >
                  Nạp lại từ ElevenLabs
                </button>
              </details>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

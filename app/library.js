import { useEffect, useRef, useState } from "react";
import { models, legacy, supportsSpeed } from "./models";
import {
  X,
  Search,
  Check,
  Plus,
  AudioLines,
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
} from "lucide-react";
import { filters } from "./voices";
const initial = { search: "", use_cases: "conversational", page: 0 };
export default function Library({
  api,
  config,
  voices,
  onClose,
  apply,
  update,
}) {
  const dialog = useRef(),
    player = useRef(),
    urls = useRef(new Map()),
    seq = useRef(0);
  const [q, Q] = useState(initial),
    [page, P] = useState({ items: [] }),
    [loading, L] = useState(true),
    [error, E] = useState(""),
    [busy, B] = useState(""),
    [playing, H] = useState(""),
    [picks, S] = useState([]),
    [added, A] = useState({}),
    [compare, V] = useState(false);
  const [text, T] = useState(
    config.first_message
      .replaceAll("{{customer_name}}", "Minh")
      .replaceAll("{{note}}", "Gọi thử")
      .slice(0, 400),
  );
  const { speed, stability, similarity_boost } = config;
  const key = (v) =>
    JSON.stringify([v.id, config.model_id, text, speed, stability, similarity_boost]);
  const id = (v) =>
    added[v.id] ||
    voices.find((x) => x.id === v.id)?.id ||
    (v.added ? v.id : null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => {
      el.close();
      for (const url of urls.current.values()) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    let live = true;
    L(true);
    E("");
    const timer = setTimeout(
      () =>
        api("voice-library", q)
          .then((d) => {
            if (live) P(d);
          })
          .catch((e) => {
            if (live) {
              P({ items: [] });
              E(e.message);
            }
          })
          .finally(() => {
            if (live) L(false);
          }),
      300,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);
  function filter(k, v) {
    Q({ ...q, page: 0, [k]: v });
  }
  function stop() {
    seq.current++;
    player.current?.pause();
    H("");
  }
  async function listen(url, tag) {
    const pause = playing === tag;
    stop();
    if (pause) return;
    const n = seq.current;
    try {
      const audio = player.current;
      audio.src = url;
      await audio.play();
      if (n === seq.current) H(tag);
    } catch {
      if (n === seq.current)
        E("Không phát được mẫu. Hãy thử lại hoặc chọn giọng khác.");
    }
  }
  function audioBtn(v, custom = false) {
    const tag = (custom ? "read" : "sample") + v.id;
    const url = custom ? urls.current.get(key(v)) : v.preview;
    if (!url || (!custom && !url.startsWith("https://"))) return null;
    return (
      <button className="light" onClick={() => listen(url, tag)}>
        {playing === tag ? <Pause /> : <Play />}
        {playing === tag ? "Tạm dừng" : custom ? "Nghe lời chào" : "Nghe mẫu"}
      </button>
    );
  }
  async function run(v, fn) {
    B(v.id);
    E("");
    stop();
    try {
      await fn();
    } catch (e) {
      E(
        e.message.includes("missing_permissions") ||
          e.message.includes("401") ||
          e.message.includes("403")
          ? "Kiểm tra quyền của khóa ElevenLabs. Tạo lời đọc cần Text to Speech → Access. Thêm giọng cần Voices → Write."
          : e.message,
      );
    } finally {
      B("");
    }
  }
  async function add(v) {
    if (id(v)) return id(v);
    if (v.blocked) throw Error("ElevenLabs chưa cho phép thêm giọng này.");
    const r = await api("voice-add", {
      owner: v.owner,
      id: v.id,
      name: v.name,
      confirm: true,
    });
    A((old) => ({ ...old, [v.id]: r.id }));
    update({ ...v, id: r.id, language: "vi" });
    return r.id;
  }
  function read(v) {
    if (
      !confirm(
        (id(v)
          ? ""
          : "Thêm giọng vào tài khoản ElevenLabs và sử dụng một vị trí trong thư viện. ") +
          "Tạo lời đọc " +
          text.trim().length +
          " ký tự bằng " +
          v.name +
          "? Có thể tốn credit ElevenLabs.",
      )
    )
      return;
    run(v, async () => {
      const voice = await add(v);
      const url = await api("voice-sample", {
        model_id: config.model_id,
        id: voice,
        text,
        stability,
        similarity_boost,
        speed,
        confirm: true,
      });
      urls.current.set(key(v), url);
      await listen(url, "read" + v.id);
    });
  }
  function select(v) {
    if (
      !confirm(
        (id(v)
          ? ""
          : "Thêm giọng vào tài khoản ElevenLabs, có thể dùng một vị trí trong thư viện. ") +
          "Chọn " +
          v.name +
          " cho bản soạn? Chỉ áp dụng lên trợ lý khi bạn bấm Lưu & đồng bộ.",
      )
    )
      return;
    run(v, async () => {
      const voice = await add(v);
      apply(voice);
      onClose();
    });
  }
  function card(v) {
    const picked = picks.some((x) => x.id === v.id);
    return (
      <article key={v.id} className={picked ? "picked" : ""}>
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <b>{v.name}</b>
            <p>
              {Object.entries(filters)
                .map(([k, [, opts]]) => opts[v[k]])
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button
            className="light"
            aria-pressed={picked}
            disabled={!picked && picks.length >= 3}
            onClick={() => {
              stop();
              const next = picked
                ? picks.filter((x) => x.id !== v.id)
                : [...picks, v];
              S(next);
              if (!next.length) V(false);
            }}
          >
            {picked ? <Check /> : <Plus />}
            {picked ? "Bỏ ghim" : "So sánh"}
          </button>
        </div>
        <div className="flex gap-2 flex-wrap mt-3">
          {audioBtn(v)}
          {urls.current.has(key(v))
            ? audioBtn(v, true)
            : compare && (
                <button
                  className="light"
                  disabled={
                    !text.trim() || text.includes("{{") || (!id(v) && v.blocked)
                  }
                  onClick={() => read(v)}
                >
                  <AudioLines />
                  Tạo lời đọc
                </button>
              )}
          <button
            disabled={(!id(v) && v.blocked) || id(v) === config.voice_id}
            onClick={() => select(v)}
          >
            {busy === v.id
              ? "Đang xử lý…"
              : id(v) === config.voice_id
                ? "Đang chọn"
                : v.blocked && !id(v)
                  ? "Chưa thể thêm"
                  : id(v)
                    ? "Chọn giọng"
                    : "Thêm và chọn"}
          </button>
        </div>
      </article>
    );
  }
  return (
    <dialog
      className="library"
      ref={dialog}
      aria-label="Thư viện giọng Việt"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <audio ref={player} onEnded={() => H("")} />
      <div className="libTop">
        <h2>
          <AudioLines />
          Thư viện giọng Việt
        </h2>
        <button
          disabled={!!busy}
          className="light"
          aria-label="Đóng thư viện"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <fieldset disabled={!!busy}>
        <div className="libActions">
          <button
            className="light"
            onClick={() => {
              stop();
              V(!compare);
            }}
            disabled={!picks.length}
          >
            {compare ? (
              <>
                <ArrowLeft />
                Thư viện
              </>
            ) : (
              "So sánh (" + picks.length + "/3)"
            )}
          </button>
          <p>
            {compare
              ? "Cùng lời chào và thông số, dễ so sánh hơn."
              : "Ghim tối đa 3 giọng để đọc thử cùng một lời chào."}
          </p>
        </div>
        {compare ? (
          <div className="scriptBox">
            <label>
              Lời đọc thử · {text.length}/400
              <textarea
                maxLength={400}
                value={text}
                onChange={(e) => {
                  stop();
                  T(e.target.value);
                }}
              />
            </label>
            <p>
              {models[config.model_id || legacy]} · {supportsSpeed(config.model_id || legacy) && `Tốc độ ${speed}× · `}Ổn định{" "}
              {Math.round(stability * 100)}% · Tương đồng{" "}
              {Math.round(similarity_boost * 100)}%
            </p>
            <p>
              Mẫu có sẵn không dùng credit tạo giọng. Tạo lời đọc có thể tốn
              credit và cần thêm giọng vào tài khoản. Chỉ dùng dữ liệu giả lập.
            </p>
          </div>
        ) : (
          <>
            <div className="libFilters">
              <label>
                <Search />
                <input
                  aria-label="Tìm theo tên"
                  placeholder="Tìm tên giọng…"
                  value={q.search}
                  onChange={(e) => filter("search", e.target.value)}
                />
              </label>
              {Object.entries(filters).map(([k, [title, items]]) => (
                <select
                  key={k}
                  aria-label={title}
                  value={q[k] || ""}
                  onChange={(e) => filter(k, e.target.value)}
                >
                  <option value="">{title}</option>
                  {Object.entries(items).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <div className="libActions">
              <button
                className="light"
                onClick={() => Q({ page: 0, search: "" })}
              >
                Xóa bộ lọc
              </button>
              <p>
                {loading
                  ? "Đang tìm giọng…"
                  : page.items.length
                    ? "Trang " + (q.page + 1)
                    : "Không tìm thấy giọng phù hợp."}
              </p>
            </div>
          </>
        )}
        {error && <aside role="alert">{error}</aside>}
        <div className="voiceGrid">
          {(compare ? picks : loading ? [] : page.items).map(card)}
        </div>
        {!compare && (
          <div className="libActions">
            <button
              className="light"
              disabled={loading || !q.page}
              onClick={() => {
                stop();
                filter("page", q.page - 1);
              }}
            >
              <ArrowLeft />
              Trước
            </button>
            <button
              className="light"
              disabled={loading || !page.more}
              onClick={() => {
                stop();
                filter("page", q.page + 1);
              }}
            >
              Tiếp
              <ArrowRight />
            </button>
          </div>
        )}
      </fieldset>
    </dialog>
  );
}

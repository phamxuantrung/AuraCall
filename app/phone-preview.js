import { useState, useEffect } from "react";
import { phone } from "./core";
import { readLogin } from "./extension-login";
export default function PhoneTest({ api, data, ready, lock, run, M, current }) {
  const agentName = data.config?.agent_name || "trợ lý";
  const [lines, L] = useState(null),
    [line, S] = useState(""),
    [number, N] = useState(""),
    [sent, T] = useState(false);
  const [result, report] = useState("");
  const [pbx, choose] = useState(true);
  const local = ["http://127.0.0.1:3018", "http://localhost:3018"].includes(
    location.origin,
  );
  useEffect(() => {
    if (typeof sent !== "string") return;
    let live = true,
      timer,
      tries = 0;
    async function poll() {
      try {
        const { status, code, seconds } = await api("test-status", {
          id: sent,
        });
        if (!live) return;
        if (status === "failed" || code) {
          report(
            code === 407
              ? "SIP 407 · Tổng đài chưa xác thực được cuộc gọi. Kiểm tra tài khoản SIP ở Outbound Authentication trước khi thử lại."
              : "Cuộc gọi thất bại" +
                  (code ? " · Mã " + code : "") +
                  ". Xem lịch sử ElevenLabs để biết chi tiết.",
          );
          T(false);
          return;
        }
        if (status === "done") {
          report("Đã kết thúc · " + seconds + " giây.");
          T(false);
          return;
        }
        report(
          status === "processing"
            ? "Đang tổng hợp kết quả…"
            : "Đang chờ kết quả kết nối từ ElevenLabs…",
        );
      } catch {
        if (!live) return;
      }
      if (++tries >= 40) {
        report(
          "Chưa xác định kết quả. Kiểm tra lịch sử ElevenLabs trước khi gọi lại.",
        );
        T(false);
        return;
      }
      timer = setTimeout(poll, 3000);
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sent]);
  async function load() {
    const list = await api("sip-lines");
    L(list);
    S(list.find((x) => x.id === data.prefs.phone)?.id || list[0]?.id || "");
  }
  useEffect(() => {
    if (!data.demo && !pbx) load().catch(() => L(false));
  }, [pbx]);
  function call() {
    const to = phone(number);
    if (
      !to ||
      !line ||
      !confirm(
        "Xác nhận gọi 1 lần đến số của bạn " +
          to +
          " qua " +
          lines.find((x) => x.id === line).number +
          "? Có cước Callio và ElevenLabs.",
      )
    )
      return;
    T(true);
    run(async () => {
      report("Đang gửi yêu cầu…");
      try {
        const result = await api("try-phone", {
          route: "direct",
          number: to,
          line,
          agent: current,
          confirm: true,
        });
        T(result.id);
        report("Đang kiểm tra kết quả…");
      } catch (e) {
        report("Hãy kiểm tra lịch sử trước khi thử lại.");
        T(false);
        throw e;
      }
    });
  }
  const [pass, P] = useState("");
  const ha1 = !data.demo && readLogin(data.extension);
  function tryPbx() {
    if (
      !confirm(
        "Gọi một lần tới " +
          phone(number) +
          " qua máy nhánh Callio, nối " + agentName + " khi bắt máy? Có cước Callio và ElevenLabs.",
      )
    )
      return;
    run(async () => {
      report(
        "Đang gọi qua Asterisk. Hãy giữ trang mở và nghe điện thoại. Kết quả hiện khi cuộc gọi kết thúc.",
      );
      P("");
      try {
        report(
          (
            await api("try-pbx", {
              number,
              ...(ha1 ? {ha1} : {password:pass.trim()}),
              agent: current,
              confirm: true,
            })
          ).message,
        );
      } catch (e) {
        report(
          "Chưa xác nhận được kết quả. Kiểm tra lịch sử trước khi thử lại.",
        );
        throw e;
      }
    });
  }
  return (
    <section className="panel grid gap-3">
      <b>Gọi vào điện thoại của tôi</b>
      {result && (
        <div className="quote" role="status">
          {result}
        </div>
      )}
      <label>
        Số di động nhận cuộc gọi
        <input
          type="tel"
          placeholder="09… hoặc +84…"
          value={number}
          onChange={(e) => N(e.target.value)}
        />
      </label>
      {
        <label>
          Tuyến gọi
          <select
            value={pbx ? "local" : "direct"}
            disabled={!!sent}
            onChange={(e) => {
              choose(e.target.value === "local");
              P("");
              report("");
            }}
          >
            <option value="local">Asterisk trên máy này → Callio → {agentName}</option>
            <option value="direct">ElevenLabs trực tiếp</option>
          </select>
        </label>
      }
      {pbx && !local ? (
        <p>
          Mở{" "}
          <a className="underline" href="http://127.0.0.1:3018/">
            AuraCall trên máy cài Asterisk
          </a>{" "}
          để thử qua Callio.
        </p>
      ) : pbx && ha1 ? (
        <p>Đang dùng máy nhánh {data.extension.ext} đã lưu trong Cài đặt.</p>
      ) : pbx ? (
        <label>
          Mật khẩu nhánh Callio
          <input
            autoComplete="off"
            type="password"
            value={pass}
            onChange={(e) => P(e.target.value)}
            placeholder="Chỉ dùng cho lần thử này"
          />
        </label>
      ) : lines?.length ? (
        <label>
          Hotline SIP
          <select value={line} onChange={(e) => S(e.target.value)}>
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label} · {l.number}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>
          {data.demo
            ? "Cần đăng nhập"
            : lines === null
              ? "Đang tìm hotline…"
              : lines === false
                ? "Không tải được hotline."
                : "Chưa có hotline SIP. Thêm số Callio trong ElevenLabs → Phone Numbers, rồi tải lại."}
        </p>
      )}
      <p>
        Gọi một lần có tính phí, độc lập với công tắc gọi khách hàng. Số thử
        không được thêm vào CRM.
      </p>
      <div className="flex gap-2 flex-wrap">
        {pbx ? (
          <button
            disabled={!local || lock || !ready || !phone(number) || !(ha1 || pass.trim())}
            onClick={tryPbx}
          >
            Gọi thử qua Asterisk
          </button>
        ) : (
          <>
            <button
              disabled={lock || !ready || !line || !phone(number) || sent}
              onClick={call}
            >
              {sent ? "Đang kiểm tra…" : "Gọi trực tiếp qua ElevenLabs"}
            </button>
            <button className="light" disabled={lock} onClick={() => run(load)}>
              Tải lại hotline
            </button>
          </>
        )}
      </div>
    </section>
  );
}

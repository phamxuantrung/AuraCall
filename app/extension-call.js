import { useEffect, useRef, useState } from "react";
import { Phone, PhoneOff, Mic, MicOff, X } from "lucide-react";
import { canDial, earlyAudioRoute } from "./callio-phone";
import { statuses } from "./core";
import { readLogin } from "./extension-login";
import { ringback } from "./ringback";

export default function ExtensionCall({
  customer,
  data,
  api,
  close,
  review,
  settings,
  refresh,
}) {
  const dialog = useRef(null),
    audio = useRef(null),
    active = useRef(null);
  const { ext, domain } = data.extension || {};
  const key = ext + "@" + domain;
  const ha1 = readLogin(data.extension);
  const [phase, phaseTo] = useState("idle");
  const [notice, tell] = useState("");
  const [muted, mute] = useState(false);
  const [seconds, elapsed] = useState(0);
  const [silent, playback] = useState(false);
  const busy = phase !== "idle";
  const permitted =
    canDial(customer) &&
    !data.demo &&
    data.prefs?.enabled &&
    ext &&
    domain &&
    ha1;
  useEffect(() => {
    const box = dialog.current;
    box.showModal();
    import("jssip").catch(() => {});
    const leave = () => active.current?.stop("Đã ngắt cuộc gọi.");
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
      box.close();
    };
  }, []);
  async function play() {
    try {
      await audio.current.play();
      playback(false);
    } catch {
      playback(true);
    }
  }
  async function dial(e) {
    e.preventDefault();
    if (!permitted || active.current) return;
    const job = { id: crypto.randomUUID() };
    const tone = ringback();
    const current = () => active.current === job;
    job.stop = async (reason) => {
      if (!current()) return;
      active.current = null;
      job.cancelRegistration?.();
      tone.stop();
      clearTimeout(job.timer);
      clearInterval(job.clock);
      try {
        if (job.session && !job.session.isEnded()) job.session.terminate();
      } catch {}
      try {
        job.ua?.stop();
      } catch {}
      job.stream?.getTracks().forEach((t) => t.stop());
      if (audio.current) audio.current.srcObject = null;
      const duration = job.start
        ? Math.floor((Date.now() - job.start) / 1000)
        : 0;
      tell(reason);
      mute(false);
      playback(false);
      if (job.sent) {
        phaseTo("saving");
        try {
          await api("extension-log", {
            id: customer.id,
            phone: customer.phone,
            eventId: job.id,
            connected: !!job.start,
            seconds: duration,
          });
          await refresh();
        } catch {
          tell(reason + " Kiểm tra lại lịch sử CRM, chưa xác nhận lưu được.");
        }
      }
      phaseTo("idle");
    };
    active.current = job;
    phaseTo("connecting");
    tell("Đang mở micro và kiểm tra máy nhánh…");
    elapsed(0);
    job.timer = setTimeout(
      () => job.stop("Hết thời gian kết nối. Kiểm tra mạng và máy nhánh."),
      30000,
    );
    try {
      const [stream, target, ua] = await Promise.all([
        navigator.mediaDevices
          .getUserMedia({ audio: true, video: false })
          .then((stream) => {
            if (current()) job.stream = stream;
            else stream.getTracks().forEach((track) => track.stop());
            return stream;
          }),
        api("dial-extension", { id: customer.id, phone: customer.phone }),
        (async () => {
          const lib = await import("jssip");
          if (!current()) throw Error("cancelled");
          const sip = lib.default || lib;
          const uri = "sip:" + key;
          const ua = (job.ua = new sip.UA({
            sockets: [new sip.WebSocketInterface("wss://" + domain)],
            uri,
            realm: domain,
            ha1,
            contact_uri: uri + ";transport=ws",
          }));
          ua.on("registrationFailed", () => {
            if (current()) {
              job.stop(
                "Không đăng ký được máy nhánh. Kiểm tra kết nối và mật khẩu trong Cài đặt.",
              );
            }
          });
          ua.on("disconnected", () => job.stop("Mất kết nối với Callio."));
          ua.on("newRTCSession", ({ session }) => {
            if (session.direction === "incoming") {
              session.terminate({ status_code: 486 });
              return;
            }
            job.session = session;
            session.on("icecandidate", earlyAudioRoute);
            session.once("sending", () => {
              if (!current()) return;
              job.sent = true;
              clearTimeout(job.timer);
              tell("Đã gửi yêu cầu · Chờ Callio phản hồi…");
              job.timer = setTimeout(
                () => job.stop("Callio chưa phản hồi sau 30 giây."),
                30000,
              );
            });
            const bind = (pc) =>
              pc.addEventListener("track", (event) => {
                if (!current() || event.track.kind !== "audio") return;
                audio.current.srcObject =
                  event.streams[0] || new MediaStream([event.track]);
                tone.listen(audio.current.srcObject);
                play();
              });
            if (session.connection) bind(session.connection);
            else session.on("peerconnection", (e) => bind(e.peerconnection));
            session.on("progress", ({ response }) => {
              if (!current() || job.start) return;
              if (!job.progress) {
                job.progress = true;
                clearTimeout(job.timer);
                job.timer = setTimeout(
                  () => job.stop("Không có người nghe."),
                  90000,
                );
              }
              tone.start();
              tell(
                response?.status_code === 180
                  ? "Đang đổ chuông…"
                  : "Đang nối máy…",
              );
            });
            session.on("accepted", () => {
              if (!current()) return;
              tone.stop();
              clearTimeout(job.timer);
              job.start = Date.now();
              phaseTo("talk");
              tell("Đã kết nối");
              job.clock = setInterval(
                () => elapsed(Math.floor((Date.now() - job.start) / 1000)),
                1000,
              );
            });
            session.on("ended", () => job.stop("Đã kết thúc cuộc gọi."));
            session.on("failed", (ev) =>
              job.stop(
                "Không kết nối được cuộc gọi · " + (ev.cause || "Callio"),
              ),
            );
          });
          return new Promise((resolve, reject) => {
            job.cancelRegistration = () => reject(Error("cancelled"));
            ua.once("registered", () => resolve(ua));
            ua.start();
          });
        })(),
      ]);
      if (!current()) return;
      job.cancelRegistration = null;
      if (target.ext !== ext || target.domain !== domain)
        return job.stop("Máy nhánh đã đổi. Tải lại trang.");
      tell("Đang thiết lập đường âm thanh…");
      try {
        ua.call(target.number, {
          mediaStream: stream,
          mediaConstraints: { audio: true, video: false },
          pcConfig: {
            iceCandidatePoolSize: 1,
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
          },
        });
      } catch {
        job.stop("Không khởi tạo được cuộc gọi.");
      }
    } catch (err) {
      job.stop(
        err.message?.startsWith("CRM:")
          ? err.message
          : err.name === "NotAllowedError"
            ? "Hãy cho phép AuraCall dùng micro."
            : "Không mở được cuộc gọi. Kiểm tra micro và mạng.",
      );
    }
  }
  return (
    <dialog
      className="importCustomers extensionCall"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-label="Gọi trực tiếp qua Callio"
    >
      <button
        className="light float-right"
        disabled={busy}
        onClick={close}
        aria-label="Đóng"
      >
        <X />
      </button>
      <h2>
        <Phone /> Gọi qua Callio
      </h2>
      <section>
        <b>{customer.name}</b>
        <div>{customer.phone.replace(/^\+84/, "0")}</div>
      </section>
      <audio ref={audio} autoPlay />
      {!canDial(customer) ? (
        <>
          <p role="status">
            {customer.lead_status === statuses[5]
              ? "Khách đã từ chối hoặc số điện thoại sai. CRM đã khóa gọi."
              : customer.lead_status === statuses[1]
                ? "Khách đang có cuộc gọi. Vui lòng chờ cuộc gọi kết thúc."
                : "Trạng thái hiện tại không cho phép gọi."}
          </p>
          <button className="light" disabled={busy} onClick={review}>
            Mở hồ sơ khách hàng
          </button>
        </>
      ) : data.demo ? (
        <p>Bản xem thử không thực hiện cuộc gọi.</p>
      ) : !data.prefs?.enabled ? (
        <>
          <p>
            Bật “Cho phép gọi khách hàng trong CRM” trong Cài đặt để sử dụng máy
            nhánh.
          </p>
          <button onClick={settings}>Mở Cài đặt</button>
        </>
      ) : !ext || !domain ? (
        <p>Chưa cấu hình máy nhánh Callio.</p>
      ) : !ha1 ? (
        <button onClick={settings}>Cài đặt mật khẩu Callio</button>
      ) : (
        <form onSubmit={dial}>
          <p>
            Máy nhánh {ext} · {domain}
          </p>
          <p role="status">
            {notice}{" "}
            {seconds > 0 &&
              new Date(seconds * 1000).toISOString().slice(11, 19)}
          </p>
          {silent && (
            <button type="button" onClick={play}>
              Bật âm thanh
            </button>
          )}
          {!busy ? (
            <>
              <p>Dùng micro trên máy này. Có cước Callio.</p>
              <button type="submit">
                <Phone /> Gọi ngay
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              {phase === "talk" && (
                <button
                  type="button"
                  className="light"
                  onClick={() => {
                    const call = active.current?.session;
                    if (!call) return;
                    if (muted) call.unmute();
                    else call.mute();
                    mute(!muted);
                  }}
                >
                  {muted ? <MicOff /> : <Mic />}
                  {muted ? "Bật micro" : "Tắt micro"}
                </button>
              )}
              <button
                type="button"
                disabled={phase === "saving"}
                className="endCall"
                onClick={() => active.current?.stop("Đã kết thúc cuộc gọi.")}
              >
                <PhoneOff />
                {phase === "saving" ? "Đang lưu…" : "Ngắt cuộc gọi"}
              </button>
            </div>
          )}
        </form>
      )}
    </dialog>
  );
}

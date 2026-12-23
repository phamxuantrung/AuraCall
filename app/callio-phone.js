import { phone, statuses } from "./core.js";

// Let JsSIP send the audio offer once STUN has found a usable public route.
// For host-only candidates leave gathering to the browser.
export function earlyAudioRoute({candidate, ready}) {
  if (candidate?.protocol !== "udp" || !["srflx","relay"].includes(candidate.type)) return;
  if (candidate.component && candidate.component !== "rtp") return;
  ready();
}

export function canDial(c) {
  return (
    [0, 2, 3, 4, 6].some((i) => statuses[i] === c?.lead_status)
  );
}
export function dialTarget(c, requested, enabled) {
  if (!enabled) throw Error("CRM: Chưa bật gọi khách hàng trong Cài đặt.");
  if (!canDial(c) || !phone(c.phone) || c.phone !== requested)
    throw Error(
      "CRM: Số điện thoại hoặc quyền liên hệ đã thay đổi. Vui lòng tải lại.",
    );
  return phone(c.phone).replace(/^\+84/, "0");
}

export function extensionSettings(env) {
  const domain = env.PBX_HOST,
    ext = env.PBX_EXTENSION;
  if (!/^[a-z0-9-]+\.phonenet\.io$/i.test(domain) || !/^\d+$/.test(ext))
    throw Error("CRM: Kiểm tra tên miền Callio và số máy nhánh.");
  return { domain, ext };
}

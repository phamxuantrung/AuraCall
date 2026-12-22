import { useState } from "react";
import { readLogin, saveLogin } from "./extension-login";
import {
  Phone,
  AudioLines,
  ShieldCheck,
  SlidersHorizontal,
  Save,
} from "lucide-react";
import { base, validate } from "./options";
export default function Preferences({ data, save }) {
  const original = data.prefs || base;
  const [saved, markSaved] = useState(() => !!readLogin(data.extension));
  function updateLogin(input, remove = false) {
    try {
      saveLogin(data.extension, remove ? "" : input.value);
      input.value = "";
      markSaved(!remove);
      E("");
    } catch {
      E("Không thể lưu thông tin Callio trên trình duyệt này.");
    }
  }
  const [v, set] = useState(original),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  function field(k, name, min, max) {
    const numeric = min !== undefined;
    return (
      <label>
        {name}
        <input
          type={numeric ? "number" : "text"}
          min={min}
          max={max}
          required={numeric || k === "path"}
          value={v[k]}
          onChange={(e) =>
            set({
              ...v,
              [k]:
                numeric && e.target.value !== ""
                  ? Number(e.target.value)
                  : e.target.value,
            })
          }
        />
      </label>
    );
  }
  async function submit(e) {
    e.preventDefault();
    const input = e.currentTarget.elements.extensionPassword;
    E("");
    try {
      const values = validate(v);
      if (
        !data.demo &&
        values.enabled &&
        !original.enabled &&
        !confirm(
          "Cho phép gọi khách hàng trong CRM và phát sinh cước khi bạn bấm gọi?",
        )
      )
        return;
      B(true);
      await save(values);
      if (input?.value) updateLogin(input);
      set(values);
    } catch (err) {
      E(err.message);
    } finally {
      B(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <footer>
        <h1 className="mr-auto">Cài đặt</h1>
        <button
          type="button"
          className="light"
          onClick={() => {
            set(original);
            E("");
          }}
        >
          Hoàn tác
        </button>
        <button disabled={busy}>
          <Save />
          {busy ? "Đang lưu…" : "Lưu cài đặt"}
        </button>
      </footer>
      {error && <aside role="alert">{error}</aside>}
      <div className="grid md:grid-cols-2 gap-5">
        <section className="panel grid gap-4 content-start">
          <h2>
            <SlidersHorizontal />
            Vận hành
          </h2>
          <label className="flex gap-3 items-center">
            <input
              type="checkbox"
              className="size-5 accent-orange-800"
              checked={v.enabled}
              onChange={(e) => set({ ...v, enabled: e.target.checked })}
            />
            Cho phép gọi khách hàng trong CRM
          </label>
          <p>
            Không ảnh hưởng cuộc gọi thử cá nhân. Tắt để chặn lượt gọi mới. Cuộc
            gọi đang diễn ra vẫn tiếp tục.
          </p>
          {field("limit", "Số khách tối đa mỗi chiến dịch", 1, 500)}
          {field("pause", "Nghỉ giữa hai cuộc gọi (giây)", 0, 300)}
          {field("refresh", "Làm mới danh sách sau (giây)", 10, 300)}
        </section>
        <section className="panel grid gap-4 content-start">
          <h2>
            <AudioLines />
            ElevenLabs
          </h2>
          <p>Trợ lý duy nhất · Trung</p>
          {field("phone", "Phone Number ID")}
          {field("duration", "Thời lượng tối đa (giây)", 30, 300)}
          <p>
            Sau khi đổi Agent ID hoặc thời lượng, vào AI Studio để cập nhật kịch
            bản và lưu đồng bộ.
          </p>
          {!data.config?.is_active && <small>Chưa đồng bộ agent</small>}
        </section>
        <section className="panel grid gap-4 content-start">
          <h2>
            <Phone />
            Callio · Máy nhánh
          </h2>
          <p>{data.extension?.ext ? "Máy nhánh " + data.extension.ext + " · " + data.extension.domain : "Chưa cấu hình máy nhánh."}</p>
          {!data.demo && data.extension?.ext && data.extension.domain && (
            <>
              <label>Mật khẩu máy nhánh Callio
                <input type="password" name="extensionPassword" autoComplete="off"
                  placeholder={saved ? "Đã lưu · Nhập để thay đổi" : "Nhập một lần rồi lưu cài đặt"} />
              </label>
              <small>Trình duyệt này lưu mã có thể dùng để gọi. Chỉ lưu trên máy cá nhân.</small>
              {saved && <button type="button" className="light" disabled={busy}
                onClick={e => updateLogin(e.currentTarget.form.elements.extensionPassword, true)}>
                Xóa thông tin Callio trên máy này
              </button>}
            </>
          )}
          <details><summary>API Callio riêng (không cần cho máy nhánh)</summary>
          {field("path", "Đường dẫn ID trong phản hồi")}
          <label>
            Mẫu JSON gửi đi
            <textarea
              value={v.body}
              placeholder={'{"phone":"{{phone}}"}'}
              onChange={(e) => set({ ...v, body: e.target.value })}
            />
          </label>
          <p>
            Dùng {"{{phone}}"} cho số khách. Để trống nếu chưa dùng Callio. Chỉ
            điền trường nghiệp vụ theo mẫu nhà cung cấp, không nhập khóa hoặc
            mật khẩu.
          </p>
          </details>
        </section>
        <section className="panel grid gap-4 content-start">
          <h2>
            <ShieldCheck />
            Máy chủ
          </h2>
          {data.demo ? (
            <p>Dữ liệu mẫu chỉ lưu trong phiên xem thử.</p>
          ) : (
            Object.entries({ Supabase: true, ...data.connections }).map(
              ([key, val]) => (
                <div key={key} className="flex justify-between">
                  {key}
                  <small className={val ? "s1" : ""}>
                    {val ? "Đã khai báo" : "Còn thiếu"}
                  </small>
                </div>
              ),
            )
          )}
          <p>
            Khóa bảo mật được quản lý trong biến môi trường. Trạng thái chỉ cho
            biết đã nhập giá trị, chưa kiểm tra hiệu lực.
          </p>
          {["webhook", "callio"].map((op) => (
            <label key={op}>
              Webhook {op === "callio" ? "Callio" : "ElevenLabs"}
              <input
                readOnly
                onClick={(e) => e.target.select()}
                value={location.origin + "/api/" + op}
              />
            </label>
          ))}
          <p>Khi triển khai, dùng địa chỉ HTTPS công khai.</p>
        </section>
      </div>
    </form>
  );
}

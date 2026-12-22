import { useRef, useState, useEffect } from "react";
import {
  Search,
  X,
  AudioLines,
  Phone,
  LockKeyhole,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ListFilter,
  Trash2,
  Users,
  ChevronRight as Open,
  Rows3,
} from "lucide-react";
import { statuses as S } from "./core";
import { canDial } from "./callio-phone";

export default function CustomerTable({
  page, go, limit, size, dense, compact,
  visible,
  rows,
  search,
  Q,
  filter,
  F,
  sort,
  setSort,
  checked,
  setChecked,
  picked,
  selectable,
  allChecked,
  running,
  deleting,
  folderLock,
  folderOptions,
  organize,
  run,
  removeCustomers,
  detail,
  campaign,
  dial,
  eligible,
  folder,
  folderName,
  M,
  queue,
}) {
  const [copied, copiedId] = useState(null);
  const scroller = useRef(null);
  const pages = Math.max(1, Math.ceil(visible.length / limit));
  const current = Math.min(page, pages - 1);
  const start = current * limit;
  const batch = visible.slice(start, start + limit);
  const locked = deleting || running;
  const address = rows.some((c) => c.address);
  useEffect(() => {
    if (page !== current) go(current);
  }, [page, current, go]);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [current, search, filter, folder, sort, limit]);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => copiedId(null), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  function toggle(c) {
    const next = new Set(checked);
    if (next.has(c.id)) next.delete(c.id);
    else next.add(c.id);
    setChecked(next);
  }
  async function copy(c) {
    try {
      await navigator.clipboard.writeText(c.phone.replace(/^\+84/, "0"));
      copiedId(c.id);
    } catch {
      M(
        "Trình duyệt chưa cho phép sao chép. Bạn có thể chọn số để sao chép thủ công.",
      );
    }
  }
  const pageIds = batch.filter((c) => c.lead_status !== S[1]).map((c) => c.id);
  const selectedHere = pageIds.filter((id) => checked.has(id)).length;
  const all = (
    <input
      type="checkbox"
      aria-label="Chọn khách trên trang này"
      ref={(el) => {
        if (el)
          el.indeterminate = selectedHere > 0 && selectedHere < pageIds.length;
      }}
      disabled={!pageIds.length || locked}
      checked={selectedHere > 0 && selectedHere === pageIds.length}
      onChange={(e) => {
        const next = new Set(checked);
        for (const id of pageIds) {
          if (e.target.checked) next.add(id);
          else next.delete(id);
        }
        setChecked(next);
      }}
    />
  );
  return (
    <section
      className={
        "directory" + (dense ? " dense" : "") + (address ? " withAddress" : "")
      }
      aria-label="Danh sách khách hàng"
    >
      <div className="directoryTools">
        <label className="findClient">
          <Search />
          <input
            type="search"
            placeholder="Tìm tên, SĐT, địa chỉ…"
            aria-label="Tìm khách hàng"
            value={search}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <label className="listChoice">
          <ListFilter />
          <select
            aria-label="Lọc trạng thái"
            value={filter}
            onChange={(e) => F(e.target.value)}
          >
            {["Tất cả", "Khách nóng", ...S].map((s) => (
              <option key={s} value={s}>
                {s === "Tất cả" ? "Mọi trạng thái" : s}
              </option>
            ))}
          </select>
        </label>
        <label className="listChoice">
          <ArrowUpDown />
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="new">Mới nhất</option>
            <option value="old">Cũ nhất</option>
            <option value="name">Tên A–Z</option>
            <option value="last">Vừa gọi</option>
            <option value="calls">Gọi nhiều</option>
          </select>
        </label>
        <button
          className="iconOnly"
          aria-pressed={dense}
          title={dense ? "Hàng tiêu chuẩn" : "Thu gọn hàng"}
          onClick={() => compact(!dense)}
        >
          <Rows3 />
        </button>
      </div>
      {picked.length > 0 && (
        <div className="selectionBar">
          <b>
            Đã chọn {picked.length} / {selectable.length}
          </b>
          {!allChecked && pages > 1 && (
            <button
              disabled={locked}
              onClick={() => setChecked(new Set(selectable.map((c) => c.id)))}
            >
              Chọn cả {selectable.length} khách
            </button>
          )}
          <button disabled={locked} onClick={() => setChecked(new Set())}>
            <X />
            Bỏ chọn
          </button>
          <select
            aria-label="Chuyển khách vào thư mục"
            value="choose"
            disabled={folderLock}
            onChange={(e) => {
              const id = e.target.value;
              run(() => organize("move", id));
            }}
          >
            <option value="choose" disabled>
              Chuyển thư mục…
            </option>
            {folderOptions}
          </select>
          <button
            disabled={locked || !queue.length}
            onClick={() => run(() => campaign(queue))}
          >
            <Phone />
            Gọi ({queue.length})
          </button>
          <button
            className="danger"
            disabled={folderLock}
            onClick={() => run(removeCustomers)}
          >
            <Trash2 />
            {deleting ? "Đang xóa…" : "Xóa"}
          </button>
        </div>
      )}
      <div className="recordScroll" ref={scroller}>
        <div className="record recordHead">
          <label title="Chọn khách trên trang này">{all}</label>
          <span>Khách hàng</span>
          <span>Điện thoại</span>
          {address && <span className="street">Địa chỉ</span>}
          <span>Trạng thái</span>
          <span className="times">Lượt gọi</span>
          <span>Thao tác</span>
        </div>
        {batch.map((c) => {
          const chosen = checked.has(c.id) && c.lead_status !== S[1];
          const open = () => run(() => detail(c));
          const number = c.phone
            .replace(/^\+84/, "0")
            .replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
          const last = c.last_call_at
            ? new Date(c.last_call_at).toLocaleDateString("vi-VN")
            : "";
          return (
            <div
              className={"record clientRow" + (chosen ? " chosen" : "")}
              key={c.id}
            >
              <label className="tickCell">
                <input
                  type="checkbox"
                  checked={chosen}
                  disabled={locked || c.lead_status === S[1]}
                  aria-label={"Chọn " + c.name + " " + c.phone}
                  onChange={() => toggle(c)}
                />
              </label>
              <button className="clientName" onClick={open} title={c.name}>
                <i className="avatar">
                  {c.name.trim().split(/\s+/).at(-1)?.[0]}
                </i>
                <span>
                  {c.name}
                  {folder === "all" && c.folder && (
                    <em>{folderName(c.folder)}</em>
                  )}
                </span>
              </button>
              <div className="clientPhone">
                <button className="dialNumber" disabled={locked}
                  title={canDial(c) ? "Gọi bằng máy nhánh Callio" : "Xem lý do khóa gọi"}
                  onClick={() => dial(c)}>{number}</button>
                <button className="copyNumber" title="Sao chép số điện thoại"
                  aria-label={"Sao chép số " + c.name} onClick={() => copy(c)}>
                {copied === c.id ? <Check /> : <Copy />}
                </button>
              </div>
              {address && (
                <span className="street" title={c.address}>
                  {c.address || "—"}
                </span>
              )}
              <div className="clientState">
                <span className={"status s" + S.indexOf(c.lead_status)}>
                  {c.lead_status.replace("Khách nóng - ", "")}
                </span>
                {!c.consent && (
                  <span title="Chưa đồng ý nhận cuộc gọi AI">
                    <LockKeyhole aria-label="Khóa gọi AI" />
                  </span>
                )}
              </div>
              <span className="times" title={last && "Gần nhất " + last}>
                {c.call_count}
              </span>
              <div className="clientActions">
                <button
                  title="Gọi AI"
                  disabled={locked || !eligible(c)}
                  onClick={() => run(() => campaign([c], "call"))}
                >
                  <AudioLines />
                  AI
                </button>
                <button
                  title={canDial(c) ? "Gọi trực tiếp" : "Xem lý do khóa gọi"}
                  aria-label={"Gọi trực tiếp " + c.name}
                  disabled={locked}
                  onClick={() => dial(c)}
                >
                  <Phone />
                </button>
                <button
                  title="Xem chi tiết"
                  aria-label={"Chi tiết " + c.name}
                  onClick={open}
                >
                  <Open />
                </button>
              </div>
            </div>
          );
        })}
        {!batch.length && (
          <div className="emptyRecords">
            <Users />
            <h2>
              {rows.length ? "Không tìm thấy khách hàng" : "Chưa có khách hàng"}
            </h2>
            {rows.length ? (
              <button
                className="light"
                onClick={() => {
                  Q("");
                  F("Tất cả");
                }}
              >
                Xóa bộ lọc
              </button>
            ) : (
              <p>Chọn Nhập Excel để thêm danh sách vào thư mục này.</p>
            )}
          </div>
        )}
      </div>
      <div className="pageStrip">
        <span>
          {visible.length ? start + 1 : 0}–{start + batch.length} /{" "}
          {visible.length} khách
        </span>
        <select
          aria-label="Số dòng mỗi trang"
          value={limit}
          onChange={(e) => size(+e.target.value)}
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} dòng
            </option>
          ))}
        </select>
        <button
          className="iconOnly"
          aria-label="Trang trước"
          disabled={!current}
          onClick={() => go(current - 1)}
        >
          <ChevronLeft />
        </button>
        <b>
          {current + 1} / {pages}
        </b>
        <button
          className="iconOnly"
          aria-label="Trang sau"
          disabled={current + 1 >= pages}
          onClick={() => go(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}

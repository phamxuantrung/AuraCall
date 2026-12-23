import { useId, useRef, useState, useEffect } from "react";
import {
  Search,
  X,
  AudioLines,
  Phone,
  LockKeyhole,
  Copy,
  Check,
  ChevronLeft,
  ChevronDown,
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

const sortLabels = {new:"Mới nhất",old:"Cũ nhất",name:"Tên A–Z",last:"Vừa gọi",calls:"Gọi nhiều"};
const filterValues = ["Tất cả","Khách nóng",...S];
function StatusPicker({ customer, disabled, change, value, kind }) {
  const id = useId(), trigger = useRef(null);
  const cleanup = useRef(null);
  useEffect(()=>()=>cleanup.current?.(),[]);
  const current = customer?.lead_status ?? value;
  const sorting = kind === "sort";
  const choices = sorting ? Object.keys(sortLabels) : customer ? S : filterValues;
  const title = customer ? "Trạng thái của "+customer.name : sorting ? "Sắp xếp" : "Lọc trạng thái";
  const Icon = sorting ? ArrowUpDown : ListFilter;
  const label = s => sorting ? sortLabels[s] : s==="Tất cả" ? "Mọi trạng thái" : s.replace("Khách nóng - ", "");
  function place(menu) {
    const box = trigger.current.getBoundingClientRect();
    const below = window.innerHeight - box.bottom;
    const above = below < menu.scrollHeight + 16 && box.top > below;
    Object.assign(menu.style, {
      left: Math.max(8, Math.min(box.left, window.innerWidth - menu.offsetWidth - 8)) + "px",
      top: above ? "auto" : box.bottom + 6 + "px",
      bottom: above ? window.innerHeight - box.top + 6 + "px" : "auto",
      maxHeight: Math.max(50, (above ? box.top : below) - 14) + "px",
    });
  }
  function navigate(e) {
    const items = [...e.currentTarget.querySelectorAll("button:enabled")];
    const i = items.indexOf(document.activeElement);
    const next = {ArrowDown:i+1, ArrowUp:i-1, Home:0, End:items.length-1}[e.key];
    if (next == null) return;
    e.preventDefault();
    items[(next + items.length) % items.length].focus();
  }
  return <>
    <button ref={trigger} type="button" popoverTarget={id} aria-haspopup="menu"
      className={customer ? "status stateToggle s"+S.indexOf(current) : "choiceTrigger"}
      aria-label={title+": "+label(current)} title={label(current)} disabled={disabled}>
      {!customer && <Icon/>}<span>{current===S[6] ? "Máy bận" : label(current)}</span> <ChevronDown size={13}/>
    </button>
    <div id={id} role="menu" aria-label={title} popover="auto" className={"stateMenu "+(kind||"")}
      onKeyDown={navigate} onToggle={e=>{
        const menu=e.currentTarget;
        if (!menu.matches(":popover-open")) return;
        place(menu);
        menu.querySelector('[aria-checked="true"]')?.focus({preventScroll:true});
        const close = event => {
          if (event.target !== menu) menu.hidePopover();
        };
        window.addEventListener("scroll", close, true);
        window.addEventListener("resize", close);
        cleanup.current=()=>{
          window.removeEventListener("scroll", close, true);
          window.removeEventListener("resize", close);
        };
        menu.addEventListener("beforetoggle",cleanup.current,{once:true});
      }}>
      {choices.map(s=><button type="button" key={s} role="menuitemradio" aria-checked={current===s}
        disabled={!!customer && s===S[1]} onClick={e=>{
          e.currentTarget.parentElement.hidePopover();
          trigger.current.focus({preventScroll:true});
          if(s!==current) change(s);
        }}>
        {!sorting && <i style={{background:["#81949f","#15aa81","#e67837","#2587df","#c09223","#cf5656","#df922f","#9472c6"][S.indexOf(s)] || (s==="Khách nóng"?"#f37243":"#16856d")}}/>}
        {label(s)}{current===s && <Check size={15}/>}
      </button>)}
    </div>
  </>;
}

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
  detail, changeStatus,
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
        <div className="listChoice">
          <StatusPicker kind="filterStatus" value={filter} change={F}/>
        </div>
        <div className="listChoice">
          <StatusPicker kind="sort" value={sort} change={setSort}/>
        </div>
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
                <StatusPicker customer={c} disabled={locked || c.lead_status===S[1]}
                  change={next=>run(()=>changeStatus(c,next))}/>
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

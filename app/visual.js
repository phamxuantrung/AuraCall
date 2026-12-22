import { AudioLines } from "lucide-react";
import { statuses as S } from "./core";
export function Brand() {
  return (
    <strong>
      <i>
        <AudioLines />
      </i>
      AuraCall
    </strong>
  );
}
export function Coast() {
  return (
    <svg
      className="coast"
      viewBox="0 0 600 760"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#e4dccc" />
          <stop offset=".6" stopColor="#ffe2b9" />
        </linearGradient>
        <filter id="paper">
          <feTurbulence
            baseFrequency=".65"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <path
          id="pine"
          d="M0 0l-1-40-11 1 6-6-4 1 7-9-5 2 5-9-3 1 6-21 5 20-3-1 6 10-4-1 6 8-5-2 7 8-11-2L2 0Z"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0h600v760H0z" />
      <circle cx="373" cy="308" r="108" fill="#f76336" />
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          transform={
            "translate(" +
            (80 + i * 38) +
            " " +
            Math.round(246 - Math.sin(i) * 29) +
            ")"
          }
          d="M0 0q10 0 14 7Q19-2 30-4Q18 1 14 11Z"
          fill="#332f25"
        />
      ))}
      <path
        fill="#e29a68"
        d="M0 298L77 335 133 323 217 372 271 358 312 370 450 325 493 336 600 292V520H0Z"
      />
      <path
        fill="#c56642"
        d="M0 310Q140 377 251 400L354 391 419 375 539 340 600 351V510H0Z"
      />
      <path fill="#ffe6bf" d="M0 431H600V760H0Z" />
      {Array.from({ length: 90 }, (_, i) => (
        <rect
          key={i}
          x={(i * 127) % 600}
          y={433 + i * 1.9}
          width={10 + (i % 8) * 8}
          height="2"
          fill="#f3bc89"
        />
      ))}
      <path fill="#853f2e" d="M600 350Q493 364 446 410L284 441H600Z" />
      <path fill="#4b4334" d="M0 338L152 405 182 439 361 490 0 483Z" />
      <path fill="#333c31" d="M600 459L451 490 390 533 121 603H600Z" />
      <path fill="#182e29" d="M0 484Q150 565 287 600T600 698V760H0Z" />
      {Array.from({ length: 64 }, (_, i) => (
        <use
          key={i}
          href="#pine"
          fill="#182e29"
          transform={
            "translate(" +
            i * 8 +
            " " +
            (515 + i * 3.1) +
            ") scale(" +
            ((1.1 + Math.sin(i * 73) * 0.88) * (1 - i / 70)).toFixed(4) +
            ")"
          }
        />
      ))}
      <rect
        width="100%"
        height="100%"
        filter="url(#paper)"
        opacity=".24"
        style={{ mixBlendMode: "multiply" }}
      />
    </svg>
  );
}
export function Wave() {
  return (
    <div className="wave">
      {Array.from({ length: 82 }, (_, i) => (
        <i
          key={i}
          style={{
            height:
              6 +
              Math.round(
                58 * Math.abs(Math.sin(i * 0.17) * Math.cos(i * 0.42)),
              ),
          }}
        />
      ))}
    </div>
  );
}
export function sample() {
  const rows = [
    "Nguyễn Minh Anh",
    "Trần Hoàng Nam",
    "Lê Ngọc Hà",
    "Phạm Gia Bảo",
    "Đỗ Thùy Linh",
    "Bùi Hải Đăng",
    "Lý Thanh Mai",
    "Vũ Anh Tú",
    "Trương Hà My",
    "Phan Kim Oanh",
    "Ngô Quốc Huy",
    "Mai Minh Tâm",
  ].map((name, id) => ({
    name,
    id,
    phone: "09•• ••• " + (120 + id),
    address: ["Cầu Giấy, Hà Nội", "Hải Châu, Đà Nẵng", "Thủ Đức, TP.HCM", "Hồng Bàng, Hải Phòng"][id % 4],
    consent: true,
    lead_status: S[[2, 4, 3, 0, 0, 4, 0, 5, 0, 0, 4, 0][id]],
    call_count: [1, 2, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0][id],
  }));
  return {
    demo: true,
    rows,
    logs: rows
      .filter((c) => c.call_count)
      .map((c) => ({
        id: c.id,
        customer_id: c.id,
        call_outcome: c.lead_status,
        created_at: Date.now(),
        duration: 48,
        ai_summary:
          c.id === 0
            ? "Bảo hiểm sức khỏe cho bé\nGia đình có con nhỏ\nHẹn tư vấn lúc 15:30"
            : c.id === 2
              ? "Quyền lợi nội trú\nGia đình hai người\nGửi minh họa qua Zalo"
              : "Chưa có thêm thông tin",
      })),
  };
}

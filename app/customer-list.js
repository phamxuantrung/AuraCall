export function foldSearch(value) {
  return String(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .replace(/\s+/g, " ")
    .trim();
}
const names = new Intl.Collator("vi", { sensitivity: "base", numeric: true });
export function listCustomers(rows, filter, query, sort) {
  const keyword = foldSearch(query);
  const number = keyword.replace(/[ ().-]/g, "");
  const list = rows.filter((c) => {
    if (filter !== "Tất cả" && !c.lead_status.startsWith(filter)) return false;
    if (!keyword) return true;
    return (
      foldSearch(c.name + " " + (c.address || "")).includes(keyword) ||
      (!!number &&
        [c.phone, c.phone.replace(/^\+84/, "0")].some((p) =>
          p.replace(/\s/g, "").includes(number),
        ))
    );
  });
  if (sort === "name") list.sort((a, b) => names.compare(a.name, b.name));
  if (sort === "calls") list.sort((a, b) => b.call_count - a.call_count);
  if (sort === "last")
    list.sort((a, b) =>
      (b.last_call_at || "").localeCompare(a.last_call_at || ""),
    );
  if (sort === "old") list.reverse();
  return list;
}

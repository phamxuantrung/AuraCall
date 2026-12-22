export function unanswered(markers) {
  const code = markers.filter(s => /^INVITE-[0-9]{3}$/.test(s)).at(-1)?.slice(7);
  if (code && +code >= 400 && code !== "487") {
    if (code === "480") {
      const cause = markers.findLast(s => /^Q850-[0-9]{1,3}$/.test(s));
      const rang = markers.includes("INVITE-180") || markers.includes("CallioRinging");
      return "Callio · SIP 480" + (cause ? " · Q.850 " + cause.slice(5) : "") +
        (rang ? " · Có báo chuông nhưng chưa kết nối." : " · Chưa xác nhận đổ chuông.") +
        " Cuộc gọi dừng trước khi nối AI. Thử gọi từ Callio bằng cùng đầu số để đối chiếu.";
    }
    const issue = {
      403: "Tổng đài từ chối quyền gọi ra.",
      404: "Không tìm thấy số hoặc tuyến gọi.",
      408: "Hết thời gian chờ phản hồi.",
      486: "Máy bận.",
      503: "Tuyến gọi tạm thời không khả dụng.",
      603: "Cuộc gọi bị từ chối.",
    }[code];
    return "Callio · SIP " + code + " · " + (issue || "Chưa kết nối. Kiểm tra lịch sử gọi ra trên Callio.");
  }
  const end = markers.includes("WaitLimit") ? "Đã chờ khoảng 45 giây." : "Chưa ghi nhận bắt máy.";
  if (markers.includes("CallioRinging") || markers.includes("INVITE-180"))
    return "Callio báo đang đổ chuông. " + end + " Nếu máy không reo, kiểm tra chặn cuộc gọi và lịch sử Callio.";
  if (markers.includes("INVITE-183"))
    return "Callio báo đang xử lý (SIP 183), chưa xác nhận đổ chuông. " + end + " Kiểm tra lịch sử Callio.";
  return end + " Callio đã đăng ký nhưng chưa xác nhận đổ chuông. Kiểm tra lịch sử gọi ra trên Callio.";
}

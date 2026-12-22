import { useEffect } from "react";
import { Bell, CircleAlert, X } from "lucide-react";

export default function Toast({ message, clear, error = false }) {
  useEffect(() => {
    if (!message || error) return;
    const timer = setTimeout(() => clear(""), 6000);
    return () => clearTimeout(timer);
  }, [message, clear, error]);
  if (!message) return null;
  return <div className="auraToast" role={error ? "alert" : "status"}>
    {error ? <CircleAlert /> : <Bell />}
    <span>{message}</span>
    <button type="button" aria-label="Đóng thông báo" onClick={() => clear("")}><X /></button>
  </div>;
}

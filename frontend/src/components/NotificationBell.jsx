import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import api, { WS_BASE } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);

  const load = async () => {
    try {
      const res = await api.get("/notifications/");
      setItems(res.data.items || []);
      setUnread(res.data.unread_count || 0);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (!user) return;
    load();
    let ws;
    try {
      ws = new WebSocket(`${WS_BASE}/ws/notifications/${user.id}/`);
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.event === "notification") {
          setItems((prev) => [msg.data, ...prev].slice(0, 20));
          setUnread((c) => c + 1);
        }
      };
    } catch {
      // WebSocket optional when behind static proxy
    }
    return () => ws && ws.close();
  }, [user]);

  const markAllRead = async () => {
    await api.post("/notifications/mark-read/");
    setUnread(0);
    setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
        title="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-sm font-bold text-slate-800">Notifications</span>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-xs font-semibold text-brand-600 hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {items.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">No notifications yet.</p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    n.is_read ? "border-slate-100 bg-slate-50" : "border-brand-100 bg-brand-50/70"
                  }`}
                >
                  <div className="font-semibold text-slate-800">{n.title}</div>
                  <div className="mt-0.5 text-slate-600">{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

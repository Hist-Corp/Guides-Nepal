import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { getApiUrl } from '../../config/api';
import { useAuthStore } from '../../store/authStore';

interface Notification {
  id: number;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export const NotificationBell: React.FC = () => {
  const { accessToken } = useAuthStore();
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  const load = async () => {
    if (!accessToken) return;
    try {
      const res = await fetch(getApiUrl('/notifications'), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data) ? data : data.items || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [accessToken]);

  const unread = items.filter((n) => !n.is_read).length;

  if (!accessToken) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-full p-2 hover:bg-gray-100"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-auto rounded-xl border border-gray-200 bg-white shadow-lg z-50">
          {items.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">No notifications.</p>
          ) : (
            items.slice(0, 20).map((n) => (
              <div key={n.id} className="border-b border-gray-100 p-3 last:border-0">
                <p className="text-sm font-semibold text-gray-900">{n.title}</p>
                <p className="text-xs text-gray-600">{n.body}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
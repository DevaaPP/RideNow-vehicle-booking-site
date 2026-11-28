import { io } from "socket.io-client";
import { fetchSocketToken } from "@/lib/socket";

export const RIDER_TRACKING_TERMINAL = new Set([
  "completed", "cancelled", "rejected", "expired", "payment_failed", "no_drivers_available", "disputed",
]);

export function subscribeRiderLive(
  bookingId: string,
  handlers: {
    onSnapshot: (snapshot: { bookingId: string; status: string; driverLocation?: unknown }) => void;
    onPosition: (position: { latitude: number; longitude: number; timestamp: number }) => void;
    onWaiting: () => void;
    onEnded: () => void;
  },
) {
  const base = (process.env.NEXT_PUBLIC_SOCKET_SERVER || process.env.NEXT_PUBLIC_SOCKET_SERVER_URL ||
    "http://localhost:5000").replace(/\/$/, "");
  const socket = io(`${base}/rider-live`, {
    transports: ["websocket"],
    forceNew: true,
    autoConnect: false,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 10_000,
    randomizationFactor: 0.5,
    timeout: 10_000,
    auth: (send) => void fetchSocketToken().then((token) => send({ bookingId, token })),
  });
  let established = false;
  let disposed = false;
  let delay: ReturnType<typeof setTimeout> | undefined;

  const waiting = () => {
    established = false;
    if (!disposed) handlers.onWaiting();
  };
  const connect = () => { if (!disposed && !socket.connected && !socket.active) socket.connect(); };
  const retry = () => {
    waiting();
    clearTimeout(delay);
    // Transport failures are handled by Socket.IO. Namespace denial (for
    // example during a rolling release) does not auto-reconnect by itself.
    if (!socket.active) delay = setTimeout(connect, 8_000 + Math.random() * 6_000);
  };

  socket.on("ride-feed-waiting", waiting);
  socket.on("disconnect", retry);
  socket.on("connect_error", retry);
  socket.on("ride-snapshot", (data) => {
    if (disposed || data?.bookingId !== bookingId || typeof data?.status !== "string") return;
    established = true;
    handlers.onSnapshot(data);
  });
  socket.on("ride-driver-position", (data) => {
    if (!disposed && established && data?.bookingId === bookingId &&
      Number.isFinite(data.latitude) && Number.isFinite(data.longitude) && Number.isFinite(data.timestamp)) {
      handlers.onPosition(data);
    }
  });
  socket.on("ride-feed-ended", () => {
    if (disposed) return;
    handlers.onEnded();
    disposed = true;
    socket.disconnect();
  });
  window.addEventListener("online", connect);
  connect();
  return () => {
    disposed = true;
    clearTimeout(delay);
    window.removeEventListener("online", connect);
    socket.removeAllListeners();
    socket.disconnect();
  };
}

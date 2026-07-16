import { io } from "socket.io-client";

let socket = null;

// In production VITE_API_URL points to the Render backend (e.g. https://proconnect-api.onrender.com).
// In development it is undefined so Socket.IO connects to localhost:5000 via the Vite proxy.
const SOCKET_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const getSocket = () => {
  if (!socket) {
    const token = localStorage.getItem("token");
    if (token) {
      socket = io(SOCKET_URL, {
        auth: {
          token: token
        },
        autoConnect: false
      });
    }
  }
  return socket;
};

export const connectSocket = () => {
  const s = getSocket();
  if (s && !s.connected) {
    s.connect();
  }
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

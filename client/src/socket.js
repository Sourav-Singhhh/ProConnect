import { io } from "socket.io-client";

let socket = null;

export const getSocket = () => {
  if (!socket) {
    const token = localStorage.getItem("token");
    if (token) {
      const socketUrl = window.location.hostname === "localhost" ? "http://localhost:5000" : window.location.origin;
      socket = io(socketUrl, {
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

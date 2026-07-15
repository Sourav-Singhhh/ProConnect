import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Feed from "./pages/Feed";
import Profile from "./pages/Profile";
import Network from "./pages/Network";
import PublicProfile from "./pages/PublicProfile";
import Messages from "./pages/Messages";
import Jobs from "./pages/Jobs";
import Projects from "./pages/Projects";
import ProjectDetails from "./pages/ProjectDetails";
import SearchResults from "./pages/SearchResults";
import SavedItems from "./pages/SavedItems";
import Analytics from "./pages/Analytics";
import AdminDashboard from "./pages/AdminDashboard";
import { connectSocket } from "./socket";

function Protected({ children }) {
  return localStorage.getItem("token") ? children : <Navigate to="/login" replace />;
}

function Shell({ children }) {
  useEffect(() => {
    connectSocket();
  }, []);

  return (
    <Protected>
      <Navbar />
      <main className="page">{children}</main>
    </Protected>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/" element={<Shell><Feed /></Shell>} />
      <Route path="/profile" element={<Shell><Profile /></Shell>} />
      <Route path="/profile/:userId" element={<Shell><PublicProfile /></Shell>} />
      <Route path="/analytics" element={<Shell><Analytics /></Shell>} />
      <Route path="/admin" element={<Shell><AdminDashboard /></Shell>} />
      <Route path="/network" element={<Shell><Network /></Shell>} />
      <Route path="/messages" element={<Shell><Messages /></Shell>} />
      <Route path="/jobs" element={<Shell><Jobs /></Shell>} />
      <Route path="/projects" element={<Shell><Projects /></Shell>} />
      <Route path="/projects/:projectId" element={<Shell><ProjectDetails /></Shell>} />
      <Route path="/search" element={<Shell><SearchResults /></Shell>} />
      <Route path="/saved" element={<Shell><SavedItems /></Shell>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

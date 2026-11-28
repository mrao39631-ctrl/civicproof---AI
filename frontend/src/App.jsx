import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { RequireAuth } from "./components/RequireAuth";
import { AuthProvider } from "./hooks/AuthContext";
import { CaptureProvider } from "./hooks/CaptureContext";
import Analysing from "./pages/Analysing";
import CameraPage from "./pages/Camera";
import ComplaintDetail from "./pages/ComplaintDetail";
import Fallback from "./pages/Fallback";
import History from "./pages/History";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Result from "./pages/Result";
import Rewards from "./pages/Rewards";
import VerifyReport from "./pages/VerifyReport";

const guarded = (element) => <RequireAuth>{element}</RequireAuth>;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CaptureProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/" element={guarded(<Home />)} />
            <Route path="/camera" element={guarded(<CameraPage />)} />
            <Route path="/analysing" element={guarded(<Analysing />)} />
            <Route path="/fallback" element={guarded(<Fallback />)} />
            <Route path="/result" element={guarded(<Result />)} />
            <Route path="/history" element={guarded(<History />)} />
            <Route path="/history/:id" element={guarded(<ComplaintDetail />)} />
            <Route path="/verify" element={guarded(<VerifyReport />)} />
            <Route path="/rewards" element={guarded(<Rewards />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </CaptureProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

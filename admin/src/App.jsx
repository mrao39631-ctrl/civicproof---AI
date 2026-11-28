import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { RequireAdmin } from "./components/RequireAdmin";
import { Shell } from "./components/Shell";
import { AdminAuthProvider } from "./hooks/AdminAuthContext";
import Alerts from "./pages/Alerts";
import CompleteComplaint from "./pages/CompleteComplaint";
import ComplaintDetail from "./pages/ComplaintDetail";
import Department from "./pages/Department";
import Login from "./pages/Login";
import Overview from "./pages/Overview";

const guarded = (element) => (
  <RequireAdmin>
    <Shell>{element}</Shell>
  </RequireAdmin>
);

export default function App() {
  return (
    <BrowserRouter>
      <AdminAuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={guarded(<Overview />)} />
          <Route path="/department/:slug" element={guarded(<Department />)} />
          <Route path="/complaints/:id" element={guarded(<ComplaintDetail />)} />
          <Route path="/complaints/:id/complete" element={guarded(<CompleteComplaint />)} />
          <Route path="/alerts" element={guarded(<Alerts />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AdminAuthProvider>
    </BrowserRouter>
  );
}

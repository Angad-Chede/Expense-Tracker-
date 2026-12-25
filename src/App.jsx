import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import Dashboard from "./components/Dashboard.jsx";
import Sync, { SyncStatus } from "./components/Sync.jsx";
import Review from "./components/Review";
import { lazy, Suspense } from "react";
import "./assets/css/style.css";
import "./assets/css/responsive.css";
const StatementImport = lazy(() => import("./components/StatementImport"));
function App() {
  return (
    <BrowserRouter>
      <SyncStatus />
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/login" element={<Navigate to="/sync" replace />} />
        <Route path="/signup" element={<Navigate to="/sync" replace />} />
        <Route path="/sync" element={<Sync />} />
        <Route path="/review" element={<Review />} />
        <Route path="/daily" element={<Navigate to="/" replace />} />
        <Route path="/import" element={<Suspense fallback={<p>Opening importer…</p>}><StatementImport /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
export default App;

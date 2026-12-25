import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import Dashboard from "./components/Dashboard.jsx";
import Sync, { SyncStatus } from "./components/Sync.jsx";
import CurrencyExchanger from "./components/CurrencyExchanger";
import Profile from "./components/Profile";
import Review from "./components/Review";
import DailyReport from "./components/DailyReport";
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
        <Route path="/daily" element={<DailyReport />} />
        <Route path="/import" element={<Suspense fallback={<p>Opening importer…</p>}><StatementImport /></Suspense>} />
        <Route path="/currency" element={<CurrencyExchanger />} />

        <Route path="/profile" element={<Profile />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

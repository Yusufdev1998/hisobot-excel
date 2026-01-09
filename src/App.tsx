import { Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "./layout/DashboardLayout";
import DashboardPage from "./pages/Dashboard";
import SettingsPage from "./pages/Settings";
import NotFoundPage from "./pages/NotFound";
import { CsvDataProvider } from "./state/csv-data";

function App() {
  return (
    <CsvDataProvider>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="home" element={<Navigate to="/" replace />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </CsvDataProvider>
  );
}

export default App;

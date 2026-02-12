import { Routes, Route, Navigate } from "react-router-dom";
import MargotDashboard from "./pages/MargotDashboard";
import SubmittedRequests from "./pages/SubmittedRequests";
import NewRequest from "./pages/NewRequest";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MargotDashboard />} />
      <Route path="/submitted" element={<SubmittedRequests />} />
      <Route path="/new-request" element={<NewRequest />} />

      {/* optional: if someone goes to a bad URL, send them home */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}


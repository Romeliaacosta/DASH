import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider, theme } from "antd";
import AuthProvider from "./contexts/AuthContext";
import App from "./App";
import "./index.css";

const dashTheme = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: "#3b82f6",
    colorBgContainer: "#1a1f2e",
    colorBgLayout: "#0b1120",
    colorBgElevated: "#1a1f2e",
    colorBorder: "#334155",
    colorBorderSecondary: "#334155",
    colorText: "#f1f5f9",
    colorTextSecondary: "#94a3b8",
    colorTextTertiary: "#64748b",
    fontFamily: "'DM Sans', sans-serif",
    borderRadius: 8,
  },
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ConfigProvider theme={dashTheme}>
          <App />
        </ConfigProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);


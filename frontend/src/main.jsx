/* eslint-disable react-refresh/only-export-components -- entry point, never hot-reloaded in isolation */
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import AuthProvider from "./contexts/AuthContext";
import ThemeProvider, { useThemeMode } from "./contexts/ThemeContext";
import App from "./App";
import "./index.css";

// Inner component so useThemeMode() can read from ThemeProvider above
const ThemedApp = () => {
  const { themeConfig } = useThemeMode();
  return (
    <ConfigProvider theme={themeConfig}>
      <App />
    </ConfigProvider>
  );
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ThemedApp />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);


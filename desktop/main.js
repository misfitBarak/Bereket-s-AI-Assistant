const { app, BrowserWindow, shell } = require("electron");
const path = require("path");

const GSD_URL = process.env.GSD_APP_URL || "https://bereketsaiassistant.vercel.app";

function createWindow() {
  const win = new BrowserWindow({
    width: 1120,
    height: 780,
    minWidth: 390,
    minHeight: 620,
    title: "GSD",
    icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#0b0d14",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.loadURL(GSD_URL);

  // Open external links (e.g. Google Calendar event links) in default browser,
  // while keeping GSD and Google OAuth sign-in inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(GSD_URL) || url.includes("accounts.google.com") || url.includes("vercel.com")) {
      return { action: "allow" };
    }
    shell.openExternal(url);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

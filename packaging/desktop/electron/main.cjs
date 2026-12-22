const path = require("node:path");
const fs = require("node:fs");
const {
  app,
  BrowserWindow,
  Menu,
  nativeTheme,
  session,
  shell,
} = require("electron");

// Enable Web Audio autoplay without requiring extra gesture friction in the DAW
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

app.setName("SONARA Studio");

const ALLOWED_PERMISSIONS = new Set([
  "media",
  "audioCapture",
  "midi",
  "midiSysex",
  "clipboard-read",
  "clipboard-sanitized-write",
]);

let mainWindow = null;

function buildMenu() {
  const isMac = process.platform === "darwin";

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        ...(isMac
          ? [
              { role: "pasteAndMatchStyle" },
              { role: "delete" },
              { role: "selectAll" },
            ]
          : [{ role: "delete" }, { type: "separator" }, { role: "selectAll" }]),
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        ...(isMac
          ? [
              { type: "separator" },
              { role: "front" },
            ]
          : [{ role: "close" }]),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function configureSession() {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(ALLOWED_PERMISSIONS.has(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    return ALLOWED_PERMISSIONS.has(permission);
  });

  // Seamless native save dialog for WAV audio exports & project file downloads
  ses.on("will-download", (_event, item) => {
    const filename = item.getFilename() || "sonara-export.wav";
    const ext = path.extname(filename).replace(".", "").toLowerCase();
    const filters = [];

    if (ext === "wav") {
      filters.push({ name: "WAV Audio", extensions: ["wav"] });
    } else if (ext === "json") {
      filters.push({ name: "SONARA Project", extensions: ["json"] });
    }
    filters.push({ name: "All Files", extensions: ["*"] });

    item.setSaveDialogOptions({
      title: ext === "wav" ? "Export Audio" : "Save File",
      defaultPath: path.join(app.getPath("downloads"), filename),
      filters,
    });
  });
}

function createWindow() {
  nativeTheme.themeSource = "dark";

  const iconCandidate = path.resolve(
    __dirname,
    "..",
    "..",
    "..",
    "build-assets",
    "icon.png"
  );
  const windowIcon = fs.existsSync(iconCandidate) ? iconCandidate : undefined;

  mainWindow = new BrowserWindow({
    title: "SONARA Studio",
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: "#121318",
    show: false,
    autoHideMenuBar: false,
    icon: windowIcon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) mainWindow.show();
  });

  mainWindow.on("page-title-updated", (event) => {
    event.preventDefault();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https:") || url.startsWith("http:")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  const indexPath = path.join(__dirname, "..", "app", "index.html");
  mainWindow.loadFile(indexPath);
}

app.whenReady().then(() => {
  if (process.platform === "darwin" && app.dock) {
    const devIcon = path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "build-assets",
      "icon.png"
    );
    if (fs.existsSync(devIcon)) {
      app.dock.setIcon(devIcon);
    }
  }

  buildMenu();
  configureSession();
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

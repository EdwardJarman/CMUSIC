const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("sonaraDesktop", {
  isElectron: true,
  platform: process.platform,
});

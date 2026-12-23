const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Open external links in the default browser; deny in-app windows.
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    // Block navigation away from the app (only allow the local file).
    const appIndex = path.resolve(__dirname, '..', 'dist', 'index.html');
    const fileUrl = new URL(`file:///${appIndex.replace(/\\/g, '/')}`).href;
    if (url !== fileUrl) event.preventDefault();
  });

  // Show a save dialog for downloads (equation .txt / photo .png).
  win.webContents.session.on('will-download', async (_event, item) => {
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      defaultPath: item.getFilename(),
    });
    if (canceled || !filePath) {
      item.cancel();
      return;
    }
    item.setSavePath(filePath);
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

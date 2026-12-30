const { app, BrowserWindow, dialog, shell } = require('electron');
const { server } = require('./server');

function open(url) {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 900, minHeight: 760,
    backgroundColor: '#0d0f17', titleBarStyle: 'hiddenInset', title: 'Agent team',
  });
  // Model text is shown in this window, so it never navigates away; web links open in the normal browser.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url: link }) => {
    if (/^https?:\/\//.test(link)) shell.openExternal(link);
    return { action: 'deny' };
  });
  win.loadURL(url);
}

app.whenReady().then(() => {
  server.on('error', (e) => { dialog.showErrorBox('Agent team could not start', e.message); app.quit(); });
  server.listen(0, '127.0.0.1', () => open(`http://127.0.0.1:${server.address().port}`));
});
app.on('window-all-closed', () => app.quit());

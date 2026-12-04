const http = require('http');

module.exports = function(mainWindow) {

const commands = {

  "up": (channel) => {
    mainWindow.webContents.executeJavaScript(`

      var v = gApp.appdata.datastore.ds.kiMixFader.v[${channel}];

      gApp.appdata.datastore.setV(
        "kiMixFader",
        ${channel},
        Math.min(1, v + 0.05)
      );
    `);
  },

  "down": (channel) => {
    mainWindow.webContents.executeJavaScript(`

      var v = gApp.appdata.datastore.ds.kiMixFader.v[${channel}];

      gApp.appdata.datastore.setV(
        "kiMixFader",
        ${channel},
        Math.max(0, v - 0.05)
      );
    `);
  },

  "mute": (channel) => {
  mainWindow.webContents.executeJavaScript(`
    var mute = gApp.appdata.datastore.ds.kiMixMute.v[${channel}];
    gApp.appdata.datastore.setV("kiMixMute", ${channel}, mute==1?0:1);
`);
  },
  

};

http.createServer((req, res) => {

  if (req.url.startsWith('/cmd/')) {

    const parts = req.url.substring(5).split("/");
    const cmd = parts[0];
    const channel = +parts[1];

    if (commands[cmd]) {

      console.log("Executing:",cmd, channel);

      commands[cmd](channel);

      res.writeHead(200);
      res.end('OK');
    }
    else {
      res.writeHead(404);
      res.end('Unknown command');
    }

    return;
  }

  res.writeHead(404);
  res.end('Unknown route');

}).listen(9000);

};
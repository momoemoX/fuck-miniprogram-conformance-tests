const { WebSocketServer } = require("ws");
const server = new WebSocketServer({
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 8124),
  maxPayload: 65536,
});
server.on("connection", (connection) => {
  connection.on("error", () => connection.terminate());
  connection.on("message", (data, binary) => {
    // a text message "suite-close:<code>:<reason>" asks the server to close
    // the link itself, so SocketTask.onClose can be observed with server-provided
    // code/reason. The plain echo path never closes a connection on its own, and
    // existing echo payloads never start with this prefix.
    if (!binary) {
      const text = data.toString();
      if (text.indexOf("suite-close:") === 0) {
        const parts = text.split(":");
        const timer = setTimeout(() => connection.close(Number(parts[1]) || 1000, parts[2] || ""), 30);
        timer.unref();
        return;
      }
    }
    connection.send(data, { binary });
  });
});

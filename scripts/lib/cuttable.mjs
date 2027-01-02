import { createServer } from "node:http";
import { connect, createServer as createProxy } from "node:net";

const listening = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));

export const startCuttable = async (port) => {
  const sockets = new Set();
  let down = false;
  const cut = () => {
    down = true;
    for (const socket of sockets) socket.destroy();
  };
  const proxy = createProxy((near) => {
    if (down) return void near.destroy();
    const far = connect(port, "127.0.0.1");
    for (const [socket, other] of [[near, far], [far, near]]) {
      sockets.add(socket);
      socket.on("error", () => other.destroy());
      socket.on("close", () => {
        sockets.delete(socket);
        other.destroy();
      });
      socket.pipe(other);
    }
  });
  const actions = { "/cut": cut, "/mend": () => void (down = false) };
  const control = createServer((req, res) => {
    const action = actions[req.url];
    action?.();
    res.writeHead(action ? 200 : 404).end();
  });
  const [proxied, controlled] = await Promise.all([listening(proxy), listening(control)]);
  return {
    url: `http://127.0.0.1:${proxied}`,
    control: `http://127.0.0.1:${controlled}`,
    mend: actions["/mend"],
    close: () => {
      cut();
      proxy.close();
      control.close();
    },
  };
};

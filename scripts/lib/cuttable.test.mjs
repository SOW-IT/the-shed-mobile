import { createServer } from "node:http";
import { expect, test } from "vitest";
import { startCuttable } from "./cuttable.mjs";

test("the app's connection can be cut and mended, and carries everything in between", async () => {
  const backend = createServer((req, res) => res.end(`hello ${req.url}`));
  await new Promise((resolve) => backend.listen(0, "127.0.0.1", resolve));
  const line = await startCuttable(backend.address().port);
  const ask = async () => (await fetch(`${line.url}/there`, { headers: { connection: "close" } })).text();
  expect(await ask()).toBe("hello /there");
  expect((await fetch(`${line.control}/cut`)).status).toBe(200);
  await expect(ask()).rejects.toThrow();
  expect((await fetch(`${line.control}/other`)).status).toBe(404);
  await fetch(`${line.control}/mend`);
  expect(await ask()).toBe("hello /there");
  await fetch(`${line.control}/cut`);
  line.mend();
  expect(await ask()).toBe("hello /there");
  line.close();
  backend.close();
});

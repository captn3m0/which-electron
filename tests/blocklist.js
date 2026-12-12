const test = require("node:test").test;
const blocklist = require("../src/blocklist");
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const A = "11".repeat(32);
const B = "22".repeat(32);
const LISTS = { demo: { spki_sha256: [A, B] } };

function withDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "we-bl-test-"));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("reports nothing found in a binary without the hashes", () => {
  withDir((dir) => {
    fs.writeFileSync(path.join(dir, "bin"), Buffer.alloc(4096, 0x55));
    assert.deepStrictEqual(blocklist.scan(dir, LISTS), { demo: { found: 0, of: 2 } });
  });
});

test("finds every hash across nested files", () => {
  withDir((dir) => {
    fs.mkdirSync(path.join(dir, "sub"));
    fs.writeFileSync(path.join(dir, "a"), Buffer.from("00" + A + "00", "hex"));
    fs.writeFileSync(path.join(dir, "sub", "b"), Buffer.from(B, "hex"));
    assert.deepStrictEqual(blocklist.scan(dir, LISTS), { demo: { found: 2, of: 2 } });
  });
});

test("finds a hash split across a read-chunk boundary", () => {
  withDir((dir) => {
    const pad = Buffer.alloc(16 * 1024 * 1024 - 10, 0x55);
    fs.writeFileSync(path.join(dir, "bin"), Buffer.concat([pad, Buffer.from(A, "hex")]));
    assert.deepStrictEqual(blocklist.scan(dir, LISTS), { demo: { found: 1, of: 2 } });
  });
});

test("ships the eMudhra G3 list by default", () => {
  withDir((dir) => {
    fs.writeFileSync(path.join(dir, "bin"), "nothing here");
    assert.deepStrictEqual(blocklist.scan(dir)["emudhra-g3"], { found: 0, of: 8 });
  });
});

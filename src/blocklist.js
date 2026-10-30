const fs = require("fs");
const path = require("path");

const LISTS = require("./blocklists.json");
const CHUNK = 16 * 1024 * 1024;

function* walk(target) {
  const st = fs.lstatSync(target);
  if (st.isFile()) yield target;
  else if (st.isDirectory()) {
    for (const name of fs.readdirSync(target)) yield* walk(path.join(target, name));
  }
}

// Count, per named list, how many SPKI SHA-256 hashes are compiled into any file under target.
module.exports.scan = function (target, lists = LISTS) {
  const wanted = Object.entries(lists).map(([name, l]) => ({
    name,
    hashes: l.spki_sha256.map((h) => Buffer.from(h, "hex")),
    found: new Set(),
  }));
  const overlap = Math.max(0, ...wanted.flatMap((w) => w.hashes.map((h) => h.length - 1)));
  const buf = Buffer.alloc(CHUNK + overlap);

  for (const file of walk(target)) {
    const fd = fs.openSync(file, "r");
    try {
      let carry = 0;
      let n;
      while ((n = fs.readSync(fd, buf, carry, CHUNK, null)) > 0) {
        const view = buf.subarray(0, carry + n);
        for (const w of wanted) {
          w.hashes.forEach((h, i) => {
            if (!w.found.has(i) && view.indexOf(h) !== -1) w.found.add(i);
          });
        }
        carry = Math.min(overlap, view.length);
        buf.copyWithin(0, view.length - carry, view.length);
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  return Object.fromEntries(
    wanted.map((w) => [w.name, { found: w.found.size, of: w.hashes.length }])
  );
};

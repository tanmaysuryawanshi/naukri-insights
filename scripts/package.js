// Builds the store upload ZIP from only the files the extension ships.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const root = path.join(__dirname, "..");
const { version } = require(path.join(root, "manifest.json"));
const files = ["manifest.json"];
for (const dir of ["icons", "src"]) {
  for (const name of fs.readdirSync(path.join(root, dir)).sort()) files.push(`${dir}/${name}`);
}

const parts = [];
const index = [];
let offset = 0;
for (const name of files) {
  const data = fs.readFileSync(path.join(root, name));
  const packed = zlib.deflateRawSync(data);
  // Fields shared by the file header and the index entry.
  const info = Buffer.alloc(26);
  info.writeUInt16LE(20, 0);
  info.writeUInt16LE(8, 4); // deflate
  info.writeUInt32LE(0x00210000, 6); // fixed date, 1 Jan 1980
  info.writeUInt32LE(zlib.crc32(data), 10);
  info.writeUInt32LE(packed.length, 14);
  info.writeUInt32LE(data.length, 18);
  info.writeUInt16LE(Buffer.byteLength(name), 22);

  const local = Buffer.concat([Buffer.from("504b0304", "hex"), info, Buffer.from(name), packed]);
  const entry = Buffer.alloc(46);
  entry.write("PK\x01\x02", 0, "latin1");
  entry.writeUInt16LE(20, 4);
  info.copy(entry, 6);
  entry.writeUInt32LE(offset, 42);
  index.push(Buffer.concat([entry, Buffer.from(name)]));
  parts.push(local);
  offset += local.length;
}

const directory = Buffer.concat(index);
const end = Buffer.alloc(22);
end.write("PK\x05\x06", 0, "latin1");
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(directory.length, 12);
end.writeUInt32LE(offset, 16);

fs.mkdirSync(path.join(root, "dist"), { recursive: true });
const out = path.join(root, "dist", `job-insights-for-naukri-${version}.zip`);
fs.writeFileSync(out, Buffer.concat([...parts, directory, end]));
console.log(`${out}\n  ${files.join("\n  ")}`);

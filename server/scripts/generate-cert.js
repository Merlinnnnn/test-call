const fs = require("fs");
const path = require("path");
const selfsigned = require("selfsigned");

const outDir = path.resolve(__dirname, "..", "..", "certs");
const keyPath = path.join(outDir, "localhost.key");
const certPath = path.join(outDir, "localhost.crt");

const extraHosts = process.env.CERT_HOSTS
  ? process.env.CERT_HOSTS.split(",").map((item) => item.trim()).filter(Boolean)
  : [];

const altNames = [
  { type: 2, value: "localhost" },
  { type: 2, value: "local" },
  { type: 7, ip: "127.0.0.1" },
  { type: 7, ip: "::1" },
];

extraHosts.forEach((host) => {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    altNames.push({ type: 7, ip: host });
  } else {
    altNames.push({ type: 2, value: host });
  }
});

const attrs = [{ name: "commonName", value: "local-call" }];

const run = async () => {
  const pems = await selfsigned.generate(attrs, {
    days: 365,
    keySize: 2048,
    extensions: [{ name: "subjectAltName", altNames }],
  });

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(keyPath, pems.private, "utf8");
  fs.writeFileSync(certPath, pems.cert, "utf8");

  console.log("Generated certs:", keyPath, certPath);
  if (extraHosts.length) {
    console.log("Included SAN hosts:", extraHosts.join(", "));
  }
};

run().catch((error) => {
  console.error("Failed to generate certs:", error);
  process.exitCode = 1;
});

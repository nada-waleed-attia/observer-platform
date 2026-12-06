import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { typescriptLoader } from "./helpers/typescript-loader.mjs";
const require = createRequire(import.meta.url);
const { NextRequest } = require("next/server");

test("repair photos require ownership, validate image bytes and remain private to the ticket account", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "observer-repair-photo-"));
  const tokens = [];
  let session;
  try {
    const load = typescriptLoader(directory, { ...process.env, NODE_ENV: "development", NEXT_PUBLIC_OBSERVER_DATA_PROVIDER: "development-json" });
    session = load("src/lib/development-customer-session.ts");
    const users = JSON.parse(await readFile(new URL("../integration/json/fixture-auth-users.json", import.meta.url), "utf8")).users;
    const admin = users.find(user => user.email === "admin@gmail.com"), customer = users.find(user => user.email === "nada@gmail.com"), other = users.find(user => user.role === "customer" && user.accountId !== customer.accountId);
    const token = user => { const value = session.createDevelopmentSession(user.id).token; tokens.push(value); return value; };
    const adminToken = token(admin), customerToken = token(customer), otherToken = token(other);
    const jsonDir = path.join(directory, "integration/json"); await mkdir(jsonDir, { recursive: true });
    await writeFile(path.join(jsonDir, "fixture-support-ticket-submissions.json"), JSON.stringify({ dataClassification: "synthetic", tickets: [{ id: "SYN-TICKET-990", ticketNumber: "PHOTO-990", createdAt: new Date().toISOString(), unitIds: ["SYN-UNIT-PHOTO"], accountId: customer.accountId, status: "onsite_request", priority: "medium", title: "Photo test", description: "Evidence upload", activity: [], ownerId: admin.id, customerUserId: customer.id, createdByUserId: customer.id }] }));
    const route = load("src/app/api/development/support-tickets/photo/route.ts");
    const origin = "http://127.0.0.1:3001";
    const request = (url, token, init = {}) => new NextRequest(origin + url, { ...init, headers: { cookie: `${session.developmentSessionCookieName}=${token}`, origin, host: "127.0.0.1:3001", ...init.headers } });
    const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2sAAAAASUVORK5CYII=", "base64");
    const upload = (bytes = image) => { const form = new FormData(); form.set("ticketId", "SYN-TICKET-990"); form.set("photo", new File([bytes], "photo.png", { type: "image/png" })); return form; };
    const endpoint = "/api/development/support-tickets/photo";
    assert.equal((await route.POST(request(endpoint, customerToken, { method: "POST", body: upload() }))).status, 403);
    assert.equal((await route.POST(request(endpoint, adminToken, { method: "POST", headers: { origin: "https://other.example" }, body: upload() }))).status, 403);
    assert.equal((await route.POST(request(endpoint, adminToken, { method: "POST", body: upload(Buffer.from("Not an image at all")) }))).status, 400);
    const saved = await route.POST(request(endpoint, adminToken, { method: "POST", body: upload() }));
    assert.equal(saved.status, 200);
    const { photoUrl } = await saved.json(); assert.match(photoUrl, /file=[a-f0-9-]+\.png$/);
    const photo = await route.GET(request(photoUrl, customerToken));
    assert.equal(photo.status, 200); assert.equal(photo.headers.get("content-type"), "image/png");
    assert.equal(photo.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(Buffer.from(await photo.arrayBuffer()), image);
    assert.equal((await route.GET(request(photoUrl, otherToken))).status, 403);
    assert.equal((await route.GET(request(photoUrl.replace(/file=.*/, "file=../../secret"), adminToken))).status, 404);
  } finally {
    for (const token of tokens) session?.revokeDevelopmentSession(token);
    await rm(directory, { recursive: true, force: true });
  }
});

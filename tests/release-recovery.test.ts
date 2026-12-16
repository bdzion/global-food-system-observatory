import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRelease, readVerified } from "../src/lib/data";
import { SCHEMA, type Manifest } from "../src/lib/types";

afterEach(() => { vi.unstubAllGlobals(); });

describe("loading a release", () => {
  it("retries a gateway failure only once before reporting an outage", async () => {
    const read = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", read);
    await expect(loadRelease()).rejects.toThrow("manifest.json could not be loaded (503)");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("does not retry a missing file", async () => {
    const read = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", read);
    await expect(loadRelease()).rejects.toThrow("manifest.json could not be loaded (404)");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("does not accept or retry content with the wrong checksum", async () => {
    const read = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", read);
    const manifest: Manifest = {
      release_id: "recovery-test", generated_at_utc: "", schema_version: SCHEMA,
      sources: [], coverage: {}, files: [{name: "world.json", bytes: 2, sha256: "0".repeat(64)}]
    };
    await expect(readVerified(manifest, "world.json")).rejects.toThrow("checksum mismatch");
    expect(read).toHaveBeenCalledTimes(1);
  });
});

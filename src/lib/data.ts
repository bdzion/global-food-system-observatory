/* Loading a release.
 *
 * The manifest is read first and its schema version checked, so an old page
 * cannot render a newer release and quietly show the wrong thing. If anything
 * is wrong the site says so on the page rather than failing silently, because
 * a blank panel reads as "nothing is happening" and that is exactly the
 * misunderstanding this project exists to avoid. */

import { SCHEMA, type Release } from "./types";

const BASE = `${import.meta.env.BASE_URL}data`;

export type LoadState =
  | { status: "loading" }
  | { status: "ready"; release: Release }
  | { status: "failed"; reason: string };

// A Pages deployment may briefly return a gateway error. Retry the read
// once, before parsing. Failed schema, size and hash checks remain final.
async function fetchFile(name: string): Promise<Response> {
  const read = () => fetch(`${BASE}/${name}`, { cache: "no-cache" });
  let response: Response | undefined;
  try {
    response = await read();
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  if (!response || [408, 500, 502, 503, 504].includes(response.status)) {
    await new Promise(resolve => setTimeout(resolve, 700));
    response = await read();
  }
  if (!response.ok) throw new Error(`${name} could not be loaded (${response.status})`);
  return response;
}

async function readJson<T>(name: string): Promise<T> {
  const response = await fetchFile(name);
  return (await response.json()) as T;
}

// A single manifest identity governs every read, including lazy files.
const verified = new Map<string, Promise<unknown>>();
export async function readVerified<T>(manifest: Release["manifest"], name: string): Promise<T> {
  const entry = manifest.files.find(f => f.name === name);
  if (!entry) throw Error(name+" is not listed in this release");
  const key = manifest.release_id+":"+name+":"+entry.sha256;
  let pending = verified.get(key);
  if (!pending) {
    pending = (async()=>{
      const response = await fetchFile(name);
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength!==entry.bytes)throw Error(name+" has a different size from the manifest");
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(v=>v.toString(16).padStart(2,"0")).join("");
      if(hash!==entry.sha256)throw Error(name+" checksum mismatch; reload the current release");
      const result=JSON.parse(new TextDecoder().decode(bytes));
      if(result.schema_version!==manifest.schema_version)throw Error(name+" schema mismatch");
      return result;
    })();
    verified.set(key,pending);
    pending.catch(()=>verified.delete(key));
  }
  return pending as Promise<T>;
}
export function hasFile(manifest: Release["manifest"], name:string) {
  return manifest.files.some(f=>f.name===name);
}

export async function loadRelease(): Promise<Release> {
  const manifest = await readJson<Release["manifest"]>("manifest.json");
  if (manifest.schema_version !== SCHEMA) {
    throw new Error(
      `This page expects release format ${SCHEMA} and the published release is ` +
        `format ${manifest.schema_version}. Reload the page to pick up the ` +
        `current version of the site.`,
    );
  }
  const [world, countries, ledger, pairs, scenario, sources] = await Promise.all([
    readVerified<Release["world"]>(manifest,"world.json"),
    readVerified<Release["countries"]>(manifest,"countries.json"),
    readVerified<Release["ledger"]>(manifest,"ledger.json"),
    readVerified<Release["pairs"]>(manifest,"pairs.json"),
    readVerified<Release["scenario"]>(manifest,"scenario.json"),
    readVerified<Release["sources"]>(manifest,"sources.json"),
  ]);
  return { manifest, world, countries, ledger, pairs, scenario, sources };
}

/* What the reader saw last time they were here, so the site can show them what
 * has changed since. Kept in their own browser and nowhere else. It is a
 * convenience, so every read and write is wrapped: a browser with storage
 * turned off should still get a working site. */
const VISIT_KEY = "gfso.last-release";

export function lastSeenRelease(): string | null {
  try {
    return window.localStorage.getItem(VISIT_KEY);
  } catch {
    return null;
  }
}

export function rememberRelease(releaseId: string): void {
  try {
    window.localStorage.setItem(VISIT_KEY, releaseId);
  } catch {
    /* Storage is unavailable or full. Nothing here is worth an error. */
  }
}

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Keep the browser on a real clock until its own probe posts a receipt. */
export function chromeReceipt() {
  let deliver;
  const receipt = new Promise((resolve) => { deliver = resolve; });

  function receive(req, res) {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) {
        deliver({ error: "The probe's receipt exceeds 16 MB." });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        res.writeHead(204).end();
        deliver(result);
      } catch (error) {
        res.writeHead(400).end();
        deliver({ error: `Malformed probe receipt: ${error.message}` });
      }
    });
  }

  async function measure({ chrome, url, timeout }) {
    const profile = mkdtempSync(join(tmpdir(), "constitution-probe-"));
    const grouped = process.platform !== "win32";
    const browser = spawn(chrome, [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      `--user-data-dir=${profile}`,
      url,
    ], { detached: grouped, stdio: "ignore" });
    let watchdog;
    const flight = new Promise((_, reject) => {
      browser.once("error", reject);
      browser.once("exit", (code, signal) => {
        reject(new Error(`Chrome exited before reporting (${signal ?? code}).`));
      });
      watchdog = setTimeout(() => reject(new Error("The probe did not report within the real-time budget.")), timeout);
    });
    const stop = () => {
      if (browser.pid) {
        try {
          if (grouped) process.kill(-browser.pid, "SIGKILL");
          else browser.kill();
        } catch {
          // The browser may have already exited.
        }
      }
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        // Chrome can still be closing open files as its profile is removed.
      }
    };
    const interrupt = () => { stop(); process.exit(130); };
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
    try {
      const result = await Promise.race([receipt, flight]);
      if (result?.error) throw new Error(result.error);
      if (!Array.isArray(result)) throw new Error("Chrome reported no measurements.");
      return result;
    } finally {
      clearTimeout(watchdog);
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
      stop();
    }
  }

  return { receive, measure };
}

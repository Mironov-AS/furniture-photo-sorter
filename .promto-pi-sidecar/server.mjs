
import http from "node:http";
import { createHash } from "node:crypto";
import { execFileSync, execSync } from "node:child_process";
import { extname } from "node:path";
	import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const port = Number(process.env.PROMTO_PI_SIDECAR_PORT || "18765");
			const version = "prompt-context-v15";
	const token = process.env.PROMTO_PI_SIDECAR_TOKEN || "";
	const defaultCwd = process.env.PROMTO_PI_CWD || "/home/user";
	const agentDirBase = process.env.PROMTO_PI_AGENT_DIR_BASE || "/home/user/.pi-promto-sidecar";
	const sharedExtensionAgentDir = process.env.PROMTO_PI_EXTENSION_AGENT_DIR || `${agentDirBase}/preinstalled`;
	const idleExitMs = Number(process.env.PROMTO_PI_IDLE_EXIT_MS || "600000");
	const sessionIdleTtlMs = Number(process.env.PROMTO_PI_SESSION_IDLE_TTL_MS || "120000");

process.env.PI_VISION_PROXY_TOOL ??= "on";
process.env.PI_VISION_PROXY_MODE ??= "always";

const packageRoots = [];
if (process.env.PROMTO_PI_PACKAGE_ROOT) {
  packageRoots.push(process.env.PROMTO_PI_PACKAGE_ROOT);
}
try {
  packageRoots.push(execSync("npm root -g", { encoding: "utf8" }).trim());
} catch {}

let pi;
let piLoadError;
for (const root of packageRoots) {
  try {
    pi = await import(pathToFileURL(`${root}/@earendil-works/pi-coding-agent/dist/index.js`).href);
    break;
  } catch (error) {
    piLoadError = error;
  }
}
if (!pi) {
  throw piLoadError || new Error("Pi sidecar package is not installed");
}

const {
  AuthStorage,
  createAgentSession,
  defineTool,
  DefaultResourceLoader,
  DefaultPackageManager,
  ModelRegistry,
  SessionManager,
  SettingsManager,
} = pi;

	const sessions = new Map();
	const activeRuns = new Map();
	const inflight = new Set();
	let lastActivityAt = Date.now();
	const visionProxySource = process.env.PROMTO_PI_VISION_PROXY_SOURCE || "npm:pi-vision-proxy";
	const defaultExtensionSources = "npm:pi-simplify,npm:pi-lens,npm:pi-mono-figma";
	const extensionPathsPromises = new Map();

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(data),
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 10_000_000) {
        reject(new Error("request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

	function authOk(req) {
	  if (!token) return true;
	  return req.headers.authorization === `Bearer ${token}`;
	}

	function readNumberFile(path) {
	  try {
	    const raw = readFileSync(path, "utf8").trim();
	    if (!raw || raw === "max") return null;
	    const value = Number(raw);
	    return Number.isFinite(value) ? value : null;
	  } catch {
	    return null;
	  }
	}

	function memoryInfo() {
	  const current = readNumberFile("/sys/fs/cgroup/memory.current")
	    ?? readNumberFile("/sys/fs/cgroup/memory/memory.usage_in_bytes");
	  const limit = readNumberFile("/sys/fs/cgroup/memory.max")
	    ?? readNumberFile("/sys/fs/cgroup/memory/memory.limit_in_bytes");
	  const processMemory = process.memoryUsage();
	  const available = typeof current === "number" && typeof limit === "number" && limit > 0
	    ? Math.max(0, limit - current)
	    : null;
	  return {
	    current,
	    limit,
	    available,
	    process: processMemory,
	  };
	}

function sha256Text(text) {
  return createHash("sha256").update(String(text || "")).digest("hex");
}

function requestCwd(input) {
  const candidate = typeof input.cwd === "string" ? input.cwd : defaultCwd;
  return candidate && candidate.startsWith("/home/user") ? candidate : defaultCwd;
}

function systemPromptHash(input) {
  return input.systemPromptHash || sha256Text(input.systemPrompt || "");
}

function commandAuthHash(input) {
  const auth = input.commandEnvs?.PI_AUTH_JSON_B64;
  return typeof auth === "string" && auth ? sha256Text(auth) : "";
}

function requestedToolNames(input) {
  const raw = input.tools || input.allowedTools;
  if (!Array.isArray(raw)) return null;
  const cleaned = raw
    .map((name) => typeof name === "string" ? name.trim() : "")
    .filter(Boolean);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : null;
}

const PROMTO_HANDOFF_TARGETS = {
  developer: { mode: "develop", label: "Agent Developer" },
  develop: { mode: "develop", label: "Agent Developer" },
  designer: { mode: "design", label: "Agent Designer" },
  design: { mode: "design", label: "Agent Designer" },
  devops: { mode: "publish", label: "Agent DevOps" },
  publish: { mode: "publish", label: "Agent DevOps" },
  publisher: { mode: "publish", label: "Agent DevOps" },
};

function normalizeHandoffTarget(value) {
  const key = String(value || "").trim().toLowerCase();
  return PROMTO_HANDOFF_TARGETS[key] || null;
}

function makeHandoffMarker(target, task) {
  return "SwitchAgent: " + target.mode + "\nSwitchTask: " + task;
}

const promtoSwitchToAgentToolDefinition = {
  name: "switch_to_agent",
  label: "Switch to Agent",
  description: "Switch the user to Agent Developer, Agent Designer, or Agent DevOps and provide the ready task for that target agent.",
  promptSnippet: "switch_to_agent target_agent task — hand off out-of-scope work to Agent Developer, Agent Designer, or Agent DevOps.",
  promptGuidelines: [
    "Use switch_to_agent when the user's request belongs to another Promto agent mode instead of doing the out-of-scope work yourself.",
    "Use switch_to_agent with target_agent set to developer for runnable apps, code, dev servers, Preview, debugging, and tests.",
    "Use switch_to_agent with target_agent set to designer for Canvas-only designs, mockups, visual concepts, and *_design.html artefacts.",
    "Use switch_to_agent with target_agent set to devops for broken publish/deploy state, publish logs, domains, env drift, infra, and hosting repair.",
    "The switch_to_agent task must be a standalone user-facing assignment for the target agent with concrete files, errors, constraints, and expected result when known."
  ],
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["target_agent", "task"],
    properties: {
      target_agent: { type: "string", enum: ["developer", "designer", "devops"], description: "Target Promto agent." },
      task: { type: "string", minLength: 1, description: "Standalone assignment to send to the target agent. Do not mention reading the current chat." },
    },
  },
  prepareArguments(args) {
    if (!args || typeof args !== "object") return args;
    const target = args.target_agent ?? args.agent ?? args.target ?? args.mode;
    return { ...args, target_agent: target };
  },
  async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
    const target = normalizeHandoffTarget(params.target_agent);
    if (!target) {
      throw new Error("target_agent must be one of developer, designer, devops");
    }
    const task = String(params.task || "").replace(/\s+/g, " ").trim();
    if (!task) {
      throw new Error("task is required");
    }
    const marker = makeHandoffMarker(target, task);
    try {
      if (ctx && typeof ctx.abort === "function") {
        setTimeout(() => {
          try { ctx.abort("promto_switch_to_agent"); } catch {}
        }, 0).unref?.();
      }
    } catch {}
    return {
      content: [{ type: "text", text: marker }],
      details: {
        target_agent: params.target_agent,
        target_mode: target.mode,
        target_label: target.label,
        task,
      },
      terminate: true,
    };
  },
};

const promtoSwitchToAgentTool = typeof defineTool === "function"
  ? defineTool(promtoSwitchToAgentToolDefinition)
  : promtoSwitchToAgentToolDefinition;

function normalizeInteger(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isInteger(number) ? number : fallback;
}

function normalizePort(value, label = "port") {
  const port = normalizeInteger(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${label} must be an integer between 1 and 65535`);
  }
  return port;
}

function runPromtoHelper(binary, args, options = {}) {
  try {
    const stdout = execFileSync(binary, args, {
      cwd: options.cwd || defaultCwd,
      encoding: "utf8",
      env: { ...process.env, ...(options.env || {}) },
      maxBuffer: options.maxBuffer || 1024 * 1024,
      timeout: options.timeoutMs || 120000,
    });
    return {
      ok: true,
      exit_code: 0,
      stdout: String(stdout || "").trim(),
      stderr: "",
    };
  } catch (error) {
    return {
      ok: false,
      exit_code: Number.isInteger(error?.status) ? error.status : null,
      stdout: String(error?.stdout || "").trim(),
      stderr: String(error?.stderr || "").trim(),
      error: String(error?.message || error),
    };
  }
}

function ensurePromtoPreviewHelper() {
  const helperB64 = process.env.PROMTO_PREVIEW_HELPER_B64 || "";
  if (!helperB64) {
    return "/usr/local/bin/promto-preview";
  }
  const safeBin = "/home/user/.promto-safe-bin";
  const helperPath = `${safeBin}/promto-preview`;
  try {
    mkdirSync(safeBin, { recursive: true });
    writeFileSync(helperPath, Buffer.from(helperB64, "base64"));
    execFileSync("chmod", ["755", helperPath], { timeout: 3000 });
    try {
      execFileSync("ln", ["-sf", helperPath, `${safeBin}/prompt-preview`], { timeout: 3000 });
    } catch {}
    try {
      execFileSync("cp", [helperPath, "/usr/local/bin/promto-preview"], { timeout: 3000 });
      execFileSync("chmod", ["755", "/usr/local/bin/promto-preview"], { timeout: 3000 });
      execFileSync("ln", ["-sf", "/usr/local/bin/promto-preview", "/usr/local/bin/prompt-preview"], { timeout: 3000 });
    } catch {}
    return helperPath;
  } catch (error) {
    return "/usr/local/bin/promto-preview";
  }
}

const promtoPortToolDefinition = {
  name: "promto_port",
  label: "Promto Port",
  description: "Inspect, free, kill, or list sandbox TCP preview ports using the privileged Promto port helper.",
  promptSnippet: "promto_port command port start_port — use for dev-server port owner/kill/free/list checks instead of shelling out to promto-port.",
  promptGuidelines: [
    "Use promto_port before starting user-facing dev servers to check or allocate ports.",
    "Use promto_port with command=free to choose a free frontend/backend port.",
    "Use promto_port with command=owner to inspect a specific listener.",
    "Use promto_port with command=kill only for the exact port needed for the current task.",
    "Do not ask the user to run promto-port commands."
  ],
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["command"],
    properties: {
      command: { type: "string", enum: ["owner", "kill", "list", "free"], description: "Port helper command." },
      port: { type: "integer", minimum: 1, maximum: 65535, description: "Port for owner/kill commands." },
      start_port: { type: "integer", minimum: 1, maximum: 65535, description: "First port to try for free command. Defaults to 3001." },
    },
  },
  async execute(_toolCallId, params) {
    const command = String(params.command || "").trim();
    let args;
    if (command === "owner" || command === "kill") {
      args = [command, String(normalizePort(params.port))];
    } else if (command === "free") {
      args = ["free", String(normalizePort(params.start_port ?? 3001, "start_port"))];
    } else if (command === "list") {
      args = ["list"];
    } else {
      throw new Error("command must be one of owner, kill, list, free");
    }
    const result = runPromtoHelper("/usr/local/bin/promto-port", args, {
      timeoutMs: command === "kill" ? 15000 : 8000,
      maxBuffer: 512 * 1024,
    });
    const text = result.ok
      ? (result.stdout || `${command}: ok`)
      : `promto_port failed (${result.exit_code ?? "unknown"}): ${result.stderr || result.error || result.stdout || "unknown error"}`;
    return {
      content: [{ type: "text", text }],
      details: {
        command,
        args,
        ...result,
      },
    };
  },
};

const promtoPreviewToolDefinition = {
  name: "promto_preview",
  label: "Promto Preview",
  description: "Request a screenshot of the current user Preview tab or an explicit sandbox preview port through the Promto preview screenshot service.",
  promptSnippet: "promto_preview action=screenshot_current port timeout_seconds — capture the current Preview tab, or pass port when the dev server port is known.",
  promptGuidelines: [
    "Use promto_preview after launching or changing a user-facing UI to capture the current Preview tab.",
    "Pass port when you know the dev server port, especially when the user may not have PreviewTab open.",
    "Read browser console logs returned by the tool when include_console is enabled.",
    "Use the screenshot result to inspect layout/runtime issues and iterate before the final answer.",
    "Do not ask the user to run promto-preview commands."
  ],
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      action: { type: "string", enum: ["screenshot_current"], description: "Preview action. Defaults to screenshot_current." },
      port: { type: "integer", minimum: 1, maximum: 65535, description: "Optional sandbox preview port to screenshot if PreviewTab is not open or does not respond." },
      path: { type: "string", description: "Optional path on the preview server. Defaults to /." },
      include_console: { type: "boolean", description: "Include browser console/runtime logs from PreviewTab when available. Defaults to true." },
      timeout_seconds: { type: "integer", minimum: 5, maximum: 180, description: "Maximum wait time for browser capture. Defaults to 90." },
    },
  },
  async execute(_toolCallId, params) {
    const action = String(params.action || "screenshot_current").trim();
    if (action !== "screenshot_current") {
      throw new Error("action must be screenshot_current");
    }
    const timeoutSeconds = normalizeInteger(params.timeout_seconds, 90);
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 5 || timeoutSeconds > 180) {
      throw new Error("timeout_seconds must be an integer between 5 and 180");
    }
    const args = ["screenshot", "--current"];
    const port = normalizeInteger(params.port, 0);
    if (port) {
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("port must be an integer between 1 and 65535");
      }
      args.push("--port", String(port));
    }
    const path = typeof params.path === "string" ? params.path.trim() : "";
    if (path) {
      args.push("--path", path);
    }
    const includeConsole = params.include_console !== false;
    if (!includeConsole) {
      args.push("--no-console");
    }
    const helperPath = ensurePromtoPreviewHelper();
    const result = runPromtoHelper(helperPath, args, {
      env: { PROMTO_PREVIEW_SCREENSHOT_TIMEOUT: String(timeoutSeconds) },
      timeoutMs: (timeoutSeconds + 15) * 1000,
      maxBuffer: 256 * 1024,
    });
    const resultPathMatch = result.ok ? result.stdout.match(/\/home\/user\/screenshots\/[^\s]+/) : null;
    const resultPath = resultPathMatch ? resultPathMatch[0] : "";
    const text = result.ok
      ? `preview screenshot captured: ${resultPath || result.stdout}\n${result.stdout || ""}`.trim()
      : `promto_preview failed (${result.exit_code ?? "unknown"}): ${result.stderr || result.error || result.stdout || "unknown error"}`;
    return {
      content: [{ type: "text", text }],
      details: {
        action,
        port: port || null,
        path: path || null,
        include_console: includeConsole,
        helper_path: helperPath,
        timeout_seconds: timeoutSeconds,
        result_path: resultPath,
        ...result,
      },
    };
  },
};

const promtoPortTool = typeof defineTool === "function"
  ? defineTool(promtoPortToolDefinition)
  : promtoPortToolDefinition;

const promtoPreviewTool = typeof defineTool === "function"
  ? defineTool(promtoPreviewToolDefinition)
  : promtoPreviewToolDefinition;

function nestedRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
}

function eventToolName(event) {
  return String(event?.tool_name || event?.toolName || event?.name || event?.tool?.name || event?.tool_input?.name || "").trim();
}

function eventTypeName(event) {
  return String(event?.event_type || event?.eventType || event?.type || "").trim().toLowerCase().replaceAll("-", "_");
}

function handoffMarkerFromEvent(event) {
  if (eventToolName(event).toLowerCase() !== "switch_to_agent") return "";
  const input = nestedRecord(event?.tool_input) || nestedRecord(event?.toolInput) || nestedRecord(event?.input) || {};
  const nestedInput = nestedRecord(input.input) || {};
  const target = normalizeHandoffTarget(input.target_agent ?? input.target ?? input.agent ?? input.mode ?? nestedInput.target_agent ?? nestedInput.target ?? nestedInput.agent ?? nestedInput.mode);
  if (!target) return "";
  const task = String(input.task ?? input.prompt ?? nestedInput.task ?? nestedInput.prompt ?? "").replace(/\s+/g, " ").trim();
  if (!task) return "";
  return makeHandoffMarker(target, task);
}

function sessionKey(input) {
  const toolsHash = sha256Text((requestedToolNames(input) || []).join(","));
  return `${input.sessionId || "default"}:${input.provider || ""}:${input.model || ""}:${systemPromptHash(input)}:${requestCwd(input)}:${commandAuthHash(input)}:${toolsHash}`;
}

function applyCommandEnvs(input) {
  if (input.commandEnvs && typeof input.commandEnvs === "object") {
    for (const [key, value] of Object.entries(input.commandEnvs)) {
      if (typeof key === "string" && typeof value === "string") {
        process.env[key] = value;
      }
    }
  }
}

function hasSessionFiles(sessionDir) {
  try {
    return existsSync(sessionDir) && readdirSync(sessionDir).some((name) => name.endsWith(".jsonl"));
  } catch {
    return false;
  }
}

function createSessionManager(sessionCwd, sessionDir) {
  mkdirSync(sessionDir, { recursive: true });
  return hasSessionFiles(sessionDir)
    ? SessionManager.continueRecent(sessionCwd, sessionDir)
    : SessionManager.create(sessionCwd, sessionDir);
}

function getEnabledExtensionSources() {
  const sources = [];
  if ((process.env.PROMTO_PI_VISION_PROXY_ENABLED || "1").toLowerCase() !== "0") {
    sources.push(visionProxySource);
  }
  const configuredExtraSources = process.env.PROMTO_PI_EXTENSION_SOURCES === undefined
    ? defaultExtensionSources
    : process.env.PROMTO_PI_EXTENSION_SOURCES;
  const extraExtensionSources = configuredExtraSources
    .split(",")
    .map((source) => source.trim())
    .filter(Boolean);
  for (const source of extraExtensionSources) {
    if (!sources.includes(source)) sources.push(source);
  }
  return sources;
}

function isVisionProxyEnabled() {
  return (process.env.PROMTO_PI_VISION_PROXY_ENABLED || "1").toLowerCase() !== "0";
}

function extensionEntryMatchesSource(entry, source) {
  const haystack = [
    entry?.source,
    entry?.name,
    entry?.packageName,
    entry?.id,
    entry?.path,
  ].filter(Boolean).join(" ");
  const packageName = String(source || "").replace(/^npm:/, "");
  return haystack.includes(source) || (!!packageName && haystack.includes(packageName));
}

async function getExtensionLoadResult(sessionCwd, settingsManager) {
  const sources = getEnabledExtensionSources();
  const cacheKey = `${sessionCwd}\n${sources.join("\n")}`;
  if (!extensionPathsPromises.has(cacheKey)) {
    extensionPathsPromises.set(cacheKey, (async () => {
      mkdirSync(sharedExtensionAgentDir, { recursive: true });
      const packageManager = new DefaultPackageManager({ cwd: sessionCwd, agentDir: sharedExtensionAgentDir, settingsManager });
      if (sources.length === 0) {
        return { paths: [], sources, errors: [], visionReady: !isVisionProxyEnabled() };
      }
      try {
        for (const source of sources) {
          if (!packageManager.getInstalledPath(source, "user")) {
            await packageManager.install(source);
          }
        }
        const installedVisionPath = isVisionProxyEnabled()
          ? packageManager.getInstalledPath(visionProxySource, "user")
          : null;
        const resolved = await packageManager.resolveExtensionSources(sources);
        const entries = resolved.extensions || [];
        const errors = (resolved.errors || []).map((entry) => ({
          path: entry?.path,
          source: entry?.source,
          error: String(entry?.error || ""),
        }));
        const paths = entries
          .filter((entry) => entry && entry.enabled !== false && entry.path)
          .map((entry) => entry.path);
        const visionReady = !isVisionProxyEnabled()
          || !!installedVisionPath
          || entries.some((entry) => entry && entry.enabled !== false && extensionEntryMatchesSource(entry, visionProxySource));
        return { paths: Array.from(new Set(paths)), sources, errors, visionReady, installedVisionPath };
      } catch (error) {
        const errorText = String(error?.stack || error?.message || error);
        console.error(JSON.stringify({
          type: "promto_pi_extension_load_error",
          sources,
          extensionAgentDir: sharedExtensionAgentDir,
          error: errorText,
        }));
        return { paths: [], sources, errors: [{ error: errorText }], visionReady: !isVisionProxyEnabled() };
      }
    })());
  }
  return extensionPathsPromises.get(cacheKey);
}

const startupSettingsManager = SettingsManager.inMemory({
  compaction: {
    enabled: true,
    reserveTokens: 16384,
    keepRecentTokens: 20000,
  },
  retry: { enabled: true, maxRetries: 2 },
});
void getExtensionLoadResult(defaultCwd, startupSettingsManager)
  .then((startupExtensionLoad) => {
    try {
      console.log(JSON.stringify({
        type: "promto_pi_extensions_ready",
        extensionAgentDir: sharedExtensionAgentDir,
        extensionSources: startupExtensionLoad.sources,
        visionReady: startupExtensionLoad.visionReady,
        installedVisionPath: startupExtensionLoad.installedVisionPath || null,
        extensionErrors: startupExtensionLoad.errors || [],
      }));
    } catch {}
  })
  .catch((error) => {
    console.error(JSON.stringify({
      type: "promto_pi_startup_extension_warmup_error",
      error: String(error?.stack || error?.message || error),
    }));
  });

async function getSession(input) {
  const key = sessionKey(input);
  applyCommandEnvs(input);
	  const existing = sessions.get(key);
	  if (existing) {
	    existing.lastUsedAt = Date.now();
	    return existing.session;
	  }

  const sessionCwd = requestCwd(input);
  const promptHash = systemPromptHash(input);
  const authHash = commandAuthHash(input);
  const agentDir = `${agentDirBase}/${encodeURIComponent(input.sessionId || "default")}`;
  mkdirSync(agentDir, { recursive: true });
  if (typeof input.commandEnvs?.PI_AUTH_JSON_B64 === "string" && input.commandEnvs.PI_AUTH_JSON_B64) {
    writeFileSync(`${agentDir}/auth.json`, Buffer.from(input.commandEnvs.PI_AUTH_JSON_B64, "base64"));
  }
  const sessionDir = `${agentDir}/sessions`;
  const authStorage = AuthStorage.create(`${agentDir}/auth.json`);
  const modelRegistry = ModelRegistry.create(authStorage);
  const model = input.provider && input.model ? modelRegistry.find(input.provider, input.model) : undefined;
  const settingsManager = SettingsManager.inMemory({
    compaction: {
      enabled: true,
      reserveTokens: 16384,
      keepRecentTokens: 20000,
    },
    retry: { enabled: true, maxRetries: 2 },
  });
  const extensionLoad = await getExtensionLoadResult(sessionCwd, settingsManager);
  if (isVisionProxyEnabled() && !extensionLoad.visionReady) {
    throw new Error(`pi-vision-proxy is not ready; sources=${extensionLoad.sources.join(",")}; errors=${JSON.stringify(extensionLoad.errors)}`);
  }
  const extensionPaths = extensionLoad.paths;
  const resourceLoader = new DefaultResourceLoader({
    cwd: sessionCwd,
    agentDir,
    settingsManager,
    additionalExtensionPaths: extensionPaths,
    systemPromptOverride: () => input.systemPrompt || "You are a coding agent.",
  });
  await resourceLoader.reload();
  const created = await createAgentSession({
    cwd: sessionCwd,
    agentDir,
    authStorage,
    customTools: [promtoSwitchToAgentTool, promtoPortTool, promtoPreviewTool],
    modelRegistry,
    ...(model ? { model } : {}),
    resourceLoader,
    settingsManager,
    sessionManager: createSessionManager(sessionCwd, sessionDir),
  });
	  await created.session.bindExtensions({});
	  try {
	    const requestedTools = requestedToolNames(input);
	    const currentTools = created.session.getActiveToolNames();
	    // Extension-provided tools that should bypass the work-mode whitelist:
	    //   • switch_to_agent — Promto handoff tool, needed by all work modes
	    //   • promto_port / promto_preview — Promto runtime helpers, enabled by
	    //                     work-mode whitelist (port for Developer/DevOps,
	    //                     preview screenshots only for Developer)
	    //   • analyze_image — pi-vision-proxy, always needed when images attach
	    //   • figma_*       — pi-mono-figma's 21 native figma_get/parse/render tools.
	    //                     Without this union, the work-mode whitelist (read/bash/
	    //                     edit/write/grep/find/ls) would deactivate them right
	    //                     after bindExtensions registers them, and the agent
	    //                     would never see figma tools in its tool list.
	    const extensionAlwaysOn = (name) =>
	      name === "switch_to_agent" || name === "analyze_image" || (typeof name === "string" && name.startsWith("figma_"));
	    const toolSet = requestedTools
	      ? Array.from(new Set([
	          ...requestedTools,
	          ...currentTools.filter(extensionAlwaysOn),
	        ]))
	      : [
	      ...currentTools,
	      "grep",
	      "find",
	      "ls",
	    ];
	    created.session.setActiveToolsByName(toolSet);
	    const activeAfterSet = created.session.getActiveToolNames();
	    if (!activeAfterSet.includes("switch_to_agent")) {
	      console.error(JSON.stringify({
	        type: "promto_tool_activation_warning",
	        tool: "switch_to_agent",
	        activeTools: activeAfterSet,
	      }));
	    }
	    for (const name of requestedTools || []) {
	      if ((name === "promto_port" || name === "promto_preview") && !activeAfterSet.includes(name)) {
	        console.error(JSON.stringify({
	          type: "promto_tool_activation_warning",
	          tool: name,
	          activeTools: activeAfterSet,
	        }));
	      }
	    }
	  } catch (error) {
	    console.error(JSON.stringify({
	      type: "promto_tool_activation_error",
	      error: String(error?.stack || error?.message || error),
	    }));
	  }
	  try {
	    console.log(JSON.stringify({
	      type: "promto_pi_tools_ready",
	      activeTools: created.session.getActiveToolNames(),
	      extensionAgentDir: sharedExtensionAgentDir,
	      extensionSources: extensionLoad.sources,
	      visionReady: extensionLoad.visionReady,
	      installedVisionPath: extensionLoad.installedVisionPath || null,
	      extensionErrors: (created.extensionsResult?.errors || []).map((entry) => ({
	        path: entry?.path,
	        error: String(entry?.error || ""),
	      })).concat(extensionLoad.errors || []),
	    }));
	  } catch {}
	  if (
	    isVisionProxyEnabled() &&
	    extensionPaths.length > 0 &&
	    (process.env.PROMTO_PI_VISION_PROXY_AUTO_CONSENT || "1").toLowerCase() !== "0"
	  ) {
	    try {
	      await created.session.prompt("/vision-proxy consent yes");
	    } catch (error) {
	      console.error(JSON.stringify({
	        type: "promto_vision_proxy_consent_error",
	        error: String(error?.stack || error?.message || error),
	      }));
	    }
	  }
	  sessions.set(key, {
	    session: created.session,
	    lastUsedAt: Date.now(),
	    systemPromptHash: promptHash,
	    authHash,
	    systemPromptLength: String(input.systemPrompt || "").length,
	    cwd: sessionCwd,
	    provider: input.provider || "",
	    model: input.model || "",
	    sessionId: input.sessionId || "default",
	    activeTools: created.session.getActiveToolNames(),
	    requestedTools: requestedToolNames(input) || null,
	  });
	  return created.session;
	}

	function evictIdleSessions({ keepKey } = {}) {
	  const now = Date.now();
	  for (const [key, entry] of sessions.entries()) {
	    if (key === keepKey) continue;
	    if (now - entry.lastUsedAt >= sessionIdleTtlMs) {
	      sessions.delete(key);
	    }
	  }
	  const targetMaxSessions = 3;
	  while (sessions.size > targetMaxSessions) {
	    let oldestKey = null;
	    let oldestAt = Infinity;
	    for (const [key, entry] of sessions.entries()) {
	      if (key === keepKey) continue;
	      if (entry.lastUsedAt < oldestAt) {
	        oldestAt = entry.lastUsedAt;
	        oldestKey = key;
	      }
	    }
	    if (!oldestKey) break;
	    sessions.delete(oldestKey);
	  }
	  if (globalThis.gc) {
	    try { globalThis.gc(); } catch {}
	  }
	}

function messageText(message) {
  if (!message || !Array.isArray(message.content)) return "";
  return message.content
    .filter(part => part && part.type === "text" && part.text)
    .map(part => part.text)
    .join("")
    .trim();
}

function hasToolUseContent(message) {
  if (!message || !Array.isArray(message.content)) return false;
  return message.content.some((part) => {
    if (!part || typeof part !== "object") return false;
    const type = String(part.type || "").toLowerCase().replaceAll("-", "_");
    return type === "tool_use" || type === "tool_call" || type === "tool_calls";
  });
}

function latestAssistantResult(messages) {
  if (!Array.isArray(messages)) return { text: "", stopReason: "", errorMessage: "", hasToolUse: false };
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message && message.role === "assistant") {
      return {
        text: messageText(message),
        stopReason: message.stopReason || message.stop_reason || "",
        errorMessage: message.errorMessage || message.error || "",
        hasToolUse: hasToolUseContent(message),
      };
    }
  }
  return { text: "", stopReason: "", errorMessage: "", hasToolUse: false };
}

const imageMimeTypes = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".bmp", "image/bmp"],
]);

function imageFromPath(filePath) {
  if (typeof filePath !== "string" || !filePath.startsWith("/home/user/")) return null;
  const mimeType = imageMimeTypes.get(extname(filePath).toLowerCase());
  if (!mimeType || !existsSync(filePath)) return null;
  try {
    const stat = statSync(filePath);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) return null;
    return {
      type: "image",
      mimeType,
      data: readFileSync(filePath).toString("base64"),
    };
  } catch {
    return null;
  }
}

function imagesFromPaths(paths) {
  if (!Array.isArray(paths)) return [];
  return paths
    .map(imageFromPath)
    .filter(Boolean)
    .slice(0, 8);
}

function sessionDiagnostics() {
  return Array.from(sessions.entries()).map(([key, entry]) => ({
    key,
    sessionId: entry.sessionId,
    provider: entry.provider,
    model: entry.model,
    cwd: entry.cwd,
    systemPromptHash: entry.systemPromptHash,
    authHash: entry.authHash || "",
    systemPromptLength: entry.systemPromptLength,
    activeTools: entry.activeTools || [],
    requestedTools: entry.requestedTools || null,
    lastUsedAt: entry.lastUsedAt,
  }));
}

async function cancelRunsForKey(key, exceptRunId, reason) {
  const matches = [];
  for (const [activeRunId, active] of activeRuns.entries()) {
    if (activeRunId !== exceptRunId && active?.key === key) matches.push([activeRunId, active]);
  }
  for (const [activeRunId, active] of matches) {
    activeRuns.delete(activeRunId);
    try {
      if (typeof active.session.clearQueue === "function") active.session.clearQueue();
    } catch {}
    try {
      await active.session.abort();
      console.error(JSON.stringify({ type: "promto_pi_prompt_preempted", runId: activeRunId, reason }));
    } catch (error) {
      console.error(JSON.stringify({
        type: "promto_pi_prompt_preempt_error",
        runId: activeRunId,
        reason,
        error: String(error?.stack || error?.message || error),
      }));
    }
  }
  return matches.length;
}

function isAlreadyProcessingError(error) {
  return String(error?.stack || error?.message || error).includes("Agent is already processing");
}

async function handlePrompt(req, res) {
  if (!authOk(req)) return sendJson(res, 401, { error: "unauthorized" });
  let input;
  try {
    input = JSON.parse(await readBody(req));
	  } catch (err) {
	    return sendJson(res, 400, { error: String(err?.message || err) });
	  }
	  if (!input.message) return sendJson(res, 400, { error: "message is required" });

  res.writeHead(200, {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-cache",
    "connection": "keep-alive",
    "x-accel-buffering": "no",
  });

	  const runId = input.runId || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	  const key = sessionKey(input);
	  inflight.add(runId);
	  lastActivityAt = Date.now();
		  let finished = false;
		  let session = undefined;
		  let handoffFinalText = "";
		  const write = (event) => {
		    if (res.destroyed || finished) return;
		    res.write(JSON.stringify(event) + "\n");
		  };
		  const abortActiveRun = async (reason) => {
		    const active = activeRuns.get(runId);
		    if (!active) return;
		    activeRuns.delete(runId);
		    try {
		      if (typeof active.session.clearQueue === "function") active.session.clearQueue();
		    } catch {}
		    try {
		      await active.session.abort();
		      console.error(JSON.stringify({ type: "promto_pi_prompt_aborted", runId, reason }));
		    } catch (error) {
		      console.error(JSON.stringify({
		        type: "promto_pi_prompt_abort_error",
		        runId,
		        reason,
		        error: String(error?.stack || error?.message || error),
		      }));
		    }
		  };
		  res.on("close", () => {
		    if (!finished) void abortActiveRun("response_closed");
		  });
		  let unsubscribe = undefined;
		  try {
		    session = await getSession(input);
		    const preempted = await cancelRunsForKey(key, runId, "superseded_by_new_prompt");
		    if (preempted > 0) {
		      console.error(JSON.stringify({ type: "promto_pi_prompt_preempted_count", runId, key, preempted }));
		    }
		    unsubscribe = session.subscribe((event) => {
		      write(event);
		      const marker = handoffMarkerFromEvent(event);
		      if (!marker || handoffFinalText) return;
		      handoffFinalText = marker;
		      activeRuns.delete(runId);
		      setTimeout(async () => {
		        try {
		          if (typeof session.clearQueue === "function") session.clearQueue();
		        } catch {}
		        try {
		          await session.abort();
		        } catch {}
		      }, 0).unref?.();
		    });
		    activeRuns.set(runId, { session, key });
		    const images = imagesFromPaths(input.imagePaths);
		    if (images.length > 0 && !session.getActiveToolNames().includes("analyze_image")) {
		      throw new Error("pi-vision-proxy did not register analyze_image; check extension load errors");
		    }
		    const runtimeContext = typeof input.runtimeContext === "string" && input.runtimeContext.trim()
		      ? `\n\n${input.runtimeContext.trim()}`
		      : "";
		    try {
		      await session.prompt(`${input.message}${runtimeContext}`, images.length > 0 ? { images } : undefined);
		    } catch (error) {
		      if (handoffFinalText) {
		        activeRuns.delete(runId);
		        write({ type: "promto_response", success: true, finalText: handoffFinalText });
		        return;
		      }
		      if (!isAlreadyProcessingError(error)) throw error;
		      console.error(JSON.stringify({
		        type: "promto_pi_prompt_busy_recover",
		        runId,
		        key,
		        error: String(error?.message || error),
		      }));
		      try {
		        if (typeof session.clearQueue === "function") session.clearQueue();
		      } catch {}
		      try {
		        await session.abort();
		      } catch {}
		      await new Promise((resolve) => setTimeout(resolve, 500));
		      await session.prompt(`${input.message}${runtimeContext}`, images.length > 0 ? { images } : undefined);
		    }
		    activeRuns.delete(runId);
		    if (handoffFinalText) {
		      write({ type: "promto_response", success: true, finalText: handoffFinalText });
		      return;
		    }
		    const finalResult = latestAssistantResult(session.messages);
		    if (finalResult.stopReason === "error" || finalResult.stopReason === "aborted" || finalResult.errorMessage) {
		      const reason = finalResult.stopReason || "error";
		      throw new Error(finalResult.errorMessage || `Pi turn failed: ${reason}`);
		    }
		    const normalizedStopReason = String(finalResult.stopReason || "").toLowerCase().replaceAll("-", "_");
		    if (["tooluse", "tool_use", "toolcall", "tool_call", "toolcalls", "tool_calls"].includes(normalizedStopReason) || finalResult.hasToolUse) {
		      throw new Error(`Pi incomplete turn: stopped at ${finalResult.stopReason || "tool_use"}`);
		    }
		    const finalText = finalResult.text || "";
		    if (!finalText.trim()) {
		      throw new Error("Pi incomplete turn: empty final response");
		    }
		    write({ type: "promto_response", success: true, finalText });
		  } catch (err) {
		    activeRuns.delete(runId);
		    write({ type: "promto_response", success: false, error: String(err?.stack || err?.message || err) });
		  } finally {
		    finished = true;
		    if (unsubscribe) unsubscribe();
	    inflight.delete(runId);
	    const entry = sessions.get(key);
	    if (entry) entry.lastUsedAt = Date.now();
	    lastActivityAt = Date.now();
	    evictIdleSessions({ keepKey: key });
	    res.end();
		  }
		}

async function handleCancel(req, res) {
  if (!authOk(req)) return sendJson(res, 401, { success: false, error: "unauthorized" });
  const input = await readJsonInput(req, res);
  if (!input) return;
  const runId = typeof input.runId === "string" ? input.runId : "";
  const key = sessionKey(input);
  const matches = [];
  if (runId && activeRuns.has(runId)) matches.push([runId, activeRuns.get(runId)]);
  for (const [activeRunId, active] of activeRuns.entries()) {
    if (activeRunId !== runId && active?.key === key) matches.push([activeRunId, active]);
  }
  for (const [activeRunId, active] of matches) {
    activeRuns.delete(activeRunId);
    try {
      if (typeof active.session.clearQueue === "function") active.session.clearQueue();
    } catch {}
    try {
      await active.session.abort();
    } catch (error) {
      console.error(JSON.stringify({
        type: "promto_pi_cancel_error",
        runId: activeRunId,
        error: String(error?.stack || error?.message || error),
      }));
    }
  }
  return sendJson(res, 200, { success: true, cancelled: matches.length });
}

async function readJsonInput(req, res) {
  try {
    return JSON.parse(await readBody(req));
  } catch (err) {
    sendJson(res, 400, { success: false, error: String(err?.message || err) });
    return undefined;
  }
}

async function handleStats(req, res) {
  if (!authOk(req)) return sendJson(res, 401, { success: false, error: "unauthorized" });
  const input = await readJsonInput(req, res);
  if (!input) return;
	  try {
	    const session = await getSession(input);
	    const key = sessionKey(input);
	    const entry = sessions.get(key);
	    if (entry) entry.lastUsedAt = Date.now();
	    return sendJson(res, 200, {
	      success: true,
	      stats: session.getSessionStats(),
	      memory: memoryInfo(),
	      diagnostics: sessionDiagnostics(),
	    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: String(err?.stack || err?.message || err) });
  }
}

async function handleCompact(req, res) {
  if (!authOk(req)) return sendJson(res, 401, { success: false, error: "unauthorized" });
  const input = await readJsonInput(req, res);
  if (!input) return;
	  try {
	    const session = await getSession(input);
	    const key = sessionKey(input);
	    const compact = await session.compact(input.customInstructions || undefined);
	    const entry = sessions.get(key);
	    if (entry) entry.lastUsedAt = Date.now();
	    evictIdleSessions({ keepKey: key });
	    return sendJson(res, 200, {
	      success: true,
	      compact,
	      summary: compact?.summary || null,
	      stats: session.getSessionStats(),
	      memory: memoryInfo(),
	      diagnostics: sessionDiagnostics(),
	    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: String(err?.stack || err?.message || err) });
  }
}

	const server = http.createServer((req, res) => {
	  if (req.method === "GET" && req.url === "/health") {
	    if (!authOk(req)) return sendJson(res, 401, { error: "unauthorized" });
	    return sendJson(res, 200, { ok: true, version, piVersion: pi.VERSION || null, sessions: sessions.size, inflight: inflight.size, memory: memoryInfo(), lastActivityAt, diagnostics: sessionDiagnostics() });
	  }
	  if (req.method === "POST" && req.url === "/prompt") return void handlePrompt(req, res);
	  if (req.method === "POST" && req.url === "/cancel") return void handleCancel(req, res);
	  if (req.method === "POST" && req.url === "/stats") return void handleStats(req, res);
  if (req.method === "POST" && req.url === "/compact") return void handleCompact(req, res);
  sendJson(res, 404, { error: "not found" });
});

	server.listen(port, "0.0.0.0", () => {
	  console.log(JSON.stringify({ type: "promto_sidecar_ready", port }));
	});

	setInterval(() => {
	  evictIdleSessions();
	  if (inflight.size === 0 && Date.now() - lastActivityAt > idleExitMs) {
	    process.exit(0);
	  }
	}, 30000).unref();
	
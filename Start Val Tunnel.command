#!/usr/bin/env python3
"""Run Horizon's private OpenAI tunnel for one interactive session."""
import getpass
import os
from pathlib import Path
import re
import sys

private = Path(__file__).resolve().parent / ".horizon-private"
runtime = private / "bin" / "tunnel-client-runtime"
header = private / "val-mcp.header"
if not runtime.is_file() or not header.is_file():
    sys.exit("Horizon tunnel runtime or credential missing.")
if header.stat().st_mode & 0o077:
    sys.exit("The Horizon credential must be readable only by its owner.")

print("Use the private Horizon tunnel in Benji’s personal workspace.")
tunnel = (private / "val-tunnel.id").read_text().strip()
if not re.fullmatch(r"tunnel_[a-zA-Z0-9_-]+", tunnel):
    sys.exit("Expected an OpenAI tunnel ID beginning with tunnel_.")
key = os.environ.pop("OPENAI_API_KEY", "").strip()
if not key:
    if not sys.stdin.isatty():
        sys.exit("OPENAI_API_KEY unavailable. Open this launcher in a local terminal.")
    key = getpass.getpass("OpenAI tunnel runtime API key (hidden): ").strip()
if not key.startswith("sk-"):
    sys.exit("Expected an OpenAI Platform key with Tunnels Read and Use.")
print("Keep this window open during the test. Press Control-C to disconnect.",flush=True)
os.execve(runtime, [
    str(runtime), "run",
    "--control-plane.tunnel-id", tunnel,
    "--control-plane.api-key", "env:CONTROL_PLANE_API_KEY",
    "--mcp.server-url", "url=http://127.0.0.1:8787/mcp",
    "--mcp.extra-headers", "Authorization: file:" + str(header),
    "--mcp.oauth-discovery", "disabled",
    "--health.listen-addr", "127.0.0.1:0",
], {"CONTROL_PLANE_API_KEY":key,"PATH":"/usr/bin:/bin"})

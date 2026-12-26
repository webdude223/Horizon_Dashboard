import { agentEnabled, issue, revoke, scopes } from "./store.mjs";
const [, , command, name, ...permissions] = process.argv;
if (!/^[a-z][a-z0-9-]{0,31}$/.test(name ?? "")) throw Error("Invalid name");
if (command === "revoke") revoke(name);
else if (command === "briefing-test" && name === "val") {
  if (agentEnabled()) throw Error("Val already has a credential. Revoke it first.");
  console.log(issue(name, ["read", "content", "briefing-only"]));
}
else if (
  command === "issue" &&
  permissions.every((scope) => scopes.includes(scope))
) {
  console.log(issue(name, ["read", ...permissions]));
} else
  throw Error(
    "Use issue <name> [content presentation placement] or revoke <name>",
  );

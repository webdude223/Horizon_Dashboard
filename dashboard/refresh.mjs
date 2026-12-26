export const units = { seconds: 1, minutes: 60, hours: 3600 };
export const awakeFor = 300000;
export function isPresent(status, now = Date.now()) {
  const p = status?.presence;
  return Boolean(
    status?.connected &&
    p?.mode &&
    p.mode !== "sleeping" &&
    now - p.at < awakeFor,
  );
}
export function intervalFor(settings, mode) {
  const value = settings?.refresh?.[mode];
  if (
    value &&
    Object.hasOwn(units, value.unit) &&
    Number.isInteger(value.amount) &&
    value.amount >= 1 &&
    value.amount * units[value.unit] <= 86400
  )
    return value;
  const legacy = settings?.refreshSeconds;
  return mode === "present"
    ? {
        amount:
          Number.isInteger(legacy) && legacy >= 1 && legacy <= 3600
            ? legacy
            : 2,
        unit: "seconds",
      }
    : { amount: 10, unit: "minutes" };
}
export function refreshDelay(settings, present) {
  const { amount, unit } = intervalFor(settings, present ? "present" : "away");
  return amount * units[unit] * 1000;
}
let present = false;
export function setPresence(next) {
  if (present === next) return;
  present = next;
  window.dispatchEvent(new Event("refresh-settings"));
}
export function pollDashboard(refresh) {
  let timer;
  function reset() {
    clearInterval(timer);
    timer = setInterval(
      refresh,
      refreshDelay(JSON.parse(localStorage.getItem("horizon-global")), present),
    );
  }
  function storage(e) {
    if (e.key === "horizon-global") reset();
  }
  reset();
  window.addEventListener("refresh-settings", reset);
  window.addEventListener("storage", storage);
  return () => {
    clearInterval(timer);
    window.removeEventListener("refresh-settings", reset);
    window.removeEventListener("storage", storage);
  };
}

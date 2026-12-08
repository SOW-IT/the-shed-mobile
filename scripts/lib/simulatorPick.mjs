export const DEFAULT_DEVICE = "iPhone 17 Pro";

const isBooted = (device) => device.state === "Booted";

export const pickSimulator = (devices, requested) => {
  if (requested) {
    const named = devices.filter((device) => device.name === requested);
    const device = named.find(isBooted) ?? named[0];
    if (!device) throw new Error(`no simulator named "${requested}" (from --device or VERIFY_DEVICE)`);
    return { ...device, why: "asked for" };
  }
  const defaults = devices.filter((device) => device.name === DEFAULT_DEVICE);
  const bootedDefault = defaults.find(isBooted);
  if (bootedDefault) return { ...bootedDefault, why: "the default, already booted" };
  const bootedPhone = devices
    .filter((device) => isBooted(device) && device.name.startsWith("iPhone"))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))[0];
  if (bootedPhone) return { ...bootedPhone, why: `already booted; "${DEFAULT_DEVICE}" isn't` };
  if (defaults[0]) return { ...defaults[0], why: "the default" };
  throw new Error(`no simulator named "${DEFAULT_DEVICE}" and no booted iPhone; boot one, or pass --device <name> or VERIFY_DEVICE`);
};

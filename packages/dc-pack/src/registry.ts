import type { DcComponentDef, DcComponentRegistry } from "@platformcosmo/core";
import { deviceDefs } from "./components/devices.js";
import { equipmentDefs } from "./components/equipment.js";
import { rackDef } from "./components/rack.js";
import { hardwareModels } from "./models/index.js";

/** Rack first, then the 15 slot types and 7 equipment types, in schema enum order. */
const bareDefs: readonly DcComponentDef[] = [rackDef, ...deviceDefs, ...equipmentDefs];

/**
 * A slot or equipment def whose `build` returns the hardware model at `near` inside the same
 * bounds, with today's ports: `dc:` shapes and assembly-mode racks then draw the same machine
 * as a scene object.
 */
function withModel(def: DcComponentDef): DcComponentDef {
  if (!hardwareModels.dcTypes.includes(def.type)) return def;
  return {
    ...def,
    build(params, ctx) {
      const built = def.build(params, ctx);
      const parts = hardwareModels.build({
        type: def.type,
        box: built.bounds,
        turned: false,
        lod: "near",
        state: ctx.state,
      });
      return parts === undefined ? built : { ...built, parts };
    },
  };
}

function registryOf(defs: readonly DcComponentDef[]): DcComponentRegistry {
  const byType: ReadonlyMap<string, DcComponentDef> = new Map(defs.map((d) => [d.type, d]));
  return {
    get(type: string): DcComponentDef | undefined {
      return byType.get(type);
    },
    list(): readonly DcComponentDef[] {
      return defs;
    },
  };
}

/** The component registry: slot devices and equipment build their hardware model. */
export const registry: DcComponentRegistry = registryOf(bareDefs.map(withModel));

/** The same defs with the pre-model `build` (ports and bounds only matter): the scene draws models itself. */
export const bareRegistry: DcComponentRegistry = registryOf(bareDefs);

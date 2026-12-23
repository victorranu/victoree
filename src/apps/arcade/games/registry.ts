import { definition as dendriteDodge }   from "./dendrite-dodge/definition";
import { definition as lithiumPlating }  from "./lithium-plating/definition";
import { definition as fastCharger }     from "./fast-charger/definition";
import { definition as electrolyteFlow } from "./electrolyte-flow/definition";

export const GAMES = [dendriteDodge, lithiumPlating, fastCharger, electrolyteFlow] as const;
export const byId = new Map(GAMES.map((g) => [g.id, g]));

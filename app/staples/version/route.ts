import { stapleList } from "@/lib/staples";

/** All a device asks for when its foods are up to date. */
export const GET = () => Response.json({ version: stapleList().version });

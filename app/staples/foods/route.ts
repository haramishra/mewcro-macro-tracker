import { stapleList } from "@/lib/staples";

/** The whole list, for a device that has another version. */
export const GET = () => Response.json(stapleList());

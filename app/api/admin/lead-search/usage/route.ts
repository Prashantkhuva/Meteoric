import type { NextRequest } from "next/server";
import { getUsage } from "@/lib/lead-hunter/api";
import { leadSearchAccess, send } from "../_lib/access";

export async function GET(request: NextRequest): Promise<Response> {
  const access = await leadSearchAccess(request);
  if (access.response) return access.response;
  return send(await getUsage(access.supabase));
}

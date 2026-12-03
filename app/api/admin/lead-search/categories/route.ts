import type { NextRequest } from "next/server";
import { searchCategoriesApi } from "@/lib/lead-hunter/api";
import businessTypes from "@/lib/lead-hunter/data/business-types.json";
import { leadSearchAccess, send } from "../_lib/access";

export async function GET(request: NextRequest): Promise<Response> {
  const access = await leadSearchAccess(request);
  if (access.response) return access.response;
  const q = request.nextUrl.searchParams.get("q") ?? "";
  return send(searchCategoriesApi(q, businessTypes));
}

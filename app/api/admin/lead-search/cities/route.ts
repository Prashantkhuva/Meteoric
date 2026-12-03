import type { NextRequest } from "next/server";
import { searchCitiesApi } from "@/lib/lead-hunter/api";
import worldCities from "@/lib/lead-hunter/data/world-cities.json";
import { leadSearchAccess, send } from "../_lib/access";

export async function GET(request: NextRequest): Promise<Response> {
  const access = await leadSearchAccess(request);
  if (access.response) return access.response;
  const q = request.nextUrl.searchParams.get("q") ?? "";
  return send(searchCitiesApi(q, worldCities));
}

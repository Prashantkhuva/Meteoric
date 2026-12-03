import type { NextRequest } from "next/server";
import { createJob, listJobs } from "@/lib/lead-hunter/api";
import { leadSearchAccess, send } from "../_lib/access";

export async function GET(request: NextRequest): Promise<Response> {
  const access = await leadSearchAccess(request);
  if (access.response) return access.response;
  return send(await listJobs(access.supabase));
}

export async function POST(request: NextRequest): Promise<Response> {
  const access = await leadSearchAccess(request);
  if (access.response) return access.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return send({ status: 400, body: { error: "Invalid JSON body." } });
  }
  return send(await createJob(access.supabase, body));
}

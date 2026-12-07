import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { fetchCalBookings } from "@/lib/cal-bookings"

export async function GET(): Promise<Response> {
  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: "Auth client unavailable" }, { status: 500 })
  }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const key = process.env.CALCOM_API_KEY
  if (!key) {
    return NextResponse.json({ error: "CALCOM_API_KEY not set" }, { status: 500 })
  }

  try {
    const result = await fetchCalBookings(key)

    if (!result.ok) {
      return NextResponse.json({ error: `Cal.com API error: ${result.status}` }, { status: result.status })
    }

    return NextResponse.json({ bookings: result.bookings })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}

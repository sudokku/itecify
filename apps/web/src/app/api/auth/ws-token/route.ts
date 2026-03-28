import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { SignJWT } from "jose"

export const GET = auth(async (req) => {
  if (!req.auth?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)

  const token = await new SignJWT({ sub: req.auth.user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret)

  return NextResponse.json({ token })
})

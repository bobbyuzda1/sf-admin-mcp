import { jwtVerify, SignJWT } from "jose";

const secretBytes = () =>
  new TextEncoder().encode(process.env.SF_ADMIN_JWT_SECRET ?? "");

export type AdminJwtClaims = {
  sub: string;
  sf: { accessToken: string; instanceUrl: string; apiVersion: string };
  gh?: { token: string; defaultRepo?: string; defaultBranch?: string };
  iat: number;
  exp: number;
};

export async function verifyAdminJwt(token: string): Promise<AdminJwtClaims> {
  const { payload } = await jwtVerify(token, secretBytes(), {
    algorithms: ["HS256"]
  });
  return payload as unknown as AdminJwtClaims;
}

export async function signTestJwt(claims: Omit<AdminJwtClaims, "iat" | "exp">) {
  return new SignJWT(claims as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secretBytes());
}

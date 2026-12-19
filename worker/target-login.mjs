// For a target application's server, never imported by the frontend.
import * as oidc from "openid-client";
import { randomUUID } from "node:crypto";
export async function begin(config, request, callback) {
  if (!/^[0-9a-f-]{36}$/i.test(request) || !callback.startsWith("https://"))
    throw Error("Bad launch");
  const verifier = oidc.randomPKCECodeVerifier(),
    state = oidc.randomState(),
    nonce = randomUUID();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callback,
    scope: "openid",
    state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
  });
  return {
    url,
    session: { request, verifier, state, nonce, callback, issued: Date.now() },
  };
}
// The target must atomically pop a browser-bound server session before calling.
export async function complete(config, session, callbackUrl, adapters) {
  if (!session || Date.now() - session.issued > 120000)
    throw Error("Launch expired");
  const actual = new URL(callbackUrl),
    expected = new URL(session.callback);
  if (
    actual.origin !== expected.origin ||
    actual.pathname !== expected.pathname
  )
    throw Error("Incorrect callback");
  const token = await oidc.authorizationCodeGrant(config, actual, {
    pkceCodeVerifier: session.verifier,
    expectedState: session.state,
    expectedNonce: session.nonce,
    idTokenExpected: true,
  });
  const claims = token.claims();
  if (!claims?.sub || !claims.iss) throw Error("Invalid identity");
  const local = await adapters.lookup(claims.iss, claims.sub);
  if (!local?.active || !local.superAdmin)
    throw Error("Local administrator required");
  const { data, error } = await adapters.compass.rpc("compass_consume", {
    p: adapters.project,
    ticket: session.request,
    issuer_id: claims.iss,
    subject_id: claims.sub,
  });
  if (error || !data || data !== local.compassId)
    throw Error("Compass approval unavailable");
  return adapters.rotateSession(local.id, {
    compassActor: data,
    maximumSeconds: 900,
  });
}

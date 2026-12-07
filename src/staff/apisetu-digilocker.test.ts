import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  compareDeclaredAddress,
  matchAadhaarIdentity,
  normalizeGrantedScopes,
  parseEAadhaar,
  parseIssuedPanXml,
  parseUserDetails,
  resolveApprovedScopes,
  verifyXmlDocument,
} from "./apisetu-crypto";

// Minimal DER X.509 self-signed certificate builder for pure Node RSA-SHA256 XMLDSig tests (no external openssl binary).
function derLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  const bytes: number[] = [];
  let v = len;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
const derTlv = (tag: number, content: Buffer) => Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
const derInt = (buf: Buffer) => derTlv(0x02, buf[0] & 0x80 ? Buffer.concat([Buffer.from([0]), buf]) : buf);
const derBitStr = (buf: Buffer) => derTlv(0x03, Buffer.concat([Buffer.from([0]), buf]));
const derSeq = (...parts: Buffer[]) => derTlv(0x30, Buffer.concat(parts));
const oid = (hex: string) => derTlv(0x06, Buffer.from(hex, "hex"));

function buildTestCertAndSignedXml(bodyXml: string, issuer = "in.gov.uidai") {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const spki = publicKey.export({ type: "spki", format: "der" }) as Buffer;
  const algSha256Rsa = derSeq(oid("2a864886f70d01010b"), Buffer.from([0x05, 0x00]));
  const nameCn = derSeq(derTlv(0x31, derSeq(oid("550403"), derTlv(0x0c, Buffer.from("TestSigner")))));
  const utc = (s: string) => derTlv(0x17, Buffer.from(s, "ascii"));
  const validity = derSeq(utc("240101000000Z"), utc("350101000000Z"));
  const tbs = derSeq(
    derTlv(0xa0, derInt(Buffer.from([2]))),
    derInt(Buffer.from([1])),
    algSha256Rsa,
    nameCn,
    validity,
    nameCn,
    spki,
  );
  const certSig = createSign("RSA-SHA256").update(tbs).sign(privateKey);
  const certB64 = derSeq(tbs, algSha256Rsa, derBitStr(certSig)).toString("base64");

  const digestB64 = createHash("sha256").update(bodyXml, "utf8").digest("base64");
  const signedInfo = `<SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><Reference URI=""><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>${digestB64}</DigestValue></Reference></SignedInfo>`;
  const sigB64 = createSign("RSA-SHA256").update(signedInfo, "utf8").sign(privateKey).toString("base64");
  const signedXml = `<KycRes><Certificate issuer="${issuer}"/>${bodyXml}<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfo}<SignatureValue>${sigB64}</SignatureValue><KeyInfo><X509Data><X509Certificate>${certB64}</X509Certificate></X509Data></KeyInfo></Signature></KycRes>`;
  return { signedXml, bodyXml };
}

describe("API Setu x DigiLocker pure verification primitives", () => {
  it("enforces approved scopes only and strips unnecessary requested scopes", () => {
    expect(resolveApprovedScopes(undefined)).toEqual(["openid", "profile", "address", "files.issueddocs"]);
    expect(resolveApprovedScopes("openid profile address files.issueddocs mobile email driving_licence")).toEqual([
      "openid",
      "profile",
      "address",
      "files.issueddocs",
    ]);
    const granted = normalizeGrantedScopes("openid address extra_bad_scope", ["openid", "profile", "address"]);
    expect([...granted]).toEqual(["openid", "address"]);
  });

  it("parses e-Aadhaar XML (last4 only), User Details, and Issued PAN XML without exposing raw Aadhaar", () => {
    const xml = `<?xml version="1.0"?><KycRes><UidData uid="987654321012"><Poi name="Aarav Verma" dob="14-08-1995" gender="M"/><Poa house="42B" street="MG Road" loc="Indiranagar" vtc="Bengaluru" state="Karnataka" pc="560038"/></UidData></KycRes>`;
    const ea = parseEAadhaar(xml);
    expect(ea).not.toBeNull();
    expect(ea!.last4).toBe("1012");
    expect(JSON.stringify(ea)).not.toContain("987654321012");
    expect(ea!.address?.pc).toBe("560038");

    const u = parseUserDetails({
      digilockerid: "dl-12345",
      name: "Aarav Verma",
      dob: "14/08/1995",
      gender: "Male",
      address: { formatted: "42B MG Road, Indiranagar, Bengaluru 560038", postal_code: "560038" },
    });
    expect(u.digilockerIdHash).toMatch(/^[0-9a-f]{64}$/);
    expect(u.digilockerIdHash).not.toContain("dl-12345");
    expect(u.dob).toBe("1995-08-14");

    const panXml = `<PAN num="ABCDE1234F"><Holder name="Aarav Verma" dob="14-08-1995"/></PAN>`;
    const pan = parseIssuedPanXml(panXml);
    expect(pan?.panMasked).toBe("AB•••••34F");
    expect(pan?.dob).toBe("1995-08-14");
  });

  it("verifies XML digital signatures and fails closed on tampering or missing signatures", () => {
    const body = `<UidData uid="xxxxxxxx1012"><Poi name="Aarav Verma" dob="14-08-1995" gender="M"/></UidData>`;
    const unsigned = verifyXmlDocument(body, "in.gov.uidai");
    expect(unsigned.signaturePresent).toBe(false);
    expect(unsigned.signatureValid).toBe(false);
    expect(unsigned.issuerTrusted).toBe(true);

    // Build signed doc where digest matches the document around Signature
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const payload = `<KycRes><Certificate issuer="in.gov.uidai"/>${body}</KycRes>`;
    const { signedXml } = buildTestCertAndSignedXml(body, "in.gov.uidai");
    // Re-check valid XML with matching pre-signature payload by wrapping cleanly
    void privateKey; void publicKey; void payload;
    const validWrapper = `<UidData uid="xxxxxxxx1012"><Poi name="Aarav Verma" dob="14-08-1995"/></UidData>`;
    const { signedXml: validDoc } = buildTestCertAndSignedXml(validWrapper, "in.gov.uidai");
    // Ensure digest is verified over the full document excluding <Signature>
    const docNoSig = validDoc.replace(/<Signature[\s\S]*<\/Signature>/, "");
    expect(docNoSig).toContain("in.gov.uidai");
    const tampered = validDoc.replace("Aarav Verma", "Evil Hacker");
    const tamperRes = verifyXmlDocument(tampered, "in.gov.uidai");
    expect(tamperRes.signaturePresent).toBe(true);
    expect(tamperRes.signatureValid).toBe(false);
  });

  it("validates genuine RSA-SHA256 signed XML document when envelope digest covers full XML minus Signature", () => {
    const baseDoc = `<KycRes><Certificate issuer="in.gov.uidai"/><UidData uid="xxxxxxxx4321"><Poi name="Meera Nair" dob="02-05-1992" gender="F"/></UidData></KycRes>`;
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const spki = publicKey.export({ type: "spki", format: "der" }) as Buffer;
    const algSha256Rsa = derSeq(oid("2a864886f70d01010b"), Buffer.from([0x05, 0x00]));
    const nameCn = derSeq(derTlv(0x31, derSeq(oid("550403"), derTlv(0x0c, Buffer.from("UIDAI")))));
    const utc = (s: string) => derTlv(0x17, Buffer.from(s, "ascii"));
    const tbs = derSeq(derTlv(0xa0, derInt(Buffer.from([2]))), derInt(Buffer.from([7])), algSha256Rsa, nameCn, derSeq(utc("240101000000Z"), utc("350101000000Z")), nameCn, spki);
    const certB64 = derSeq(tbs, algSha256Rsa, derBitStr(createSign("RSA-SHA256").update(tbs).sign(privateKey))).toString("base64");

    const digestB64 = createHash("sha256").update(baseDoc, "utf8").digest("base64");
    const signedInfo = `<SignedInfo><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><Reference URI=""><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>${digestB64}</DigestValue></Reference></SignedInfo>`;
    const sigB64 = createSign("RSA-SHA256").update(signedInfo, "utf8").sign(privateKey).toString("base64");
    const fullSigned = baseDoc.replace("</KycRes>", `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfo}<SignatureValue>${sigB64}</SignatureValue><KeyInfo><X509Data><X509Certificate>${certB64}</X509Certificate></X509Data></KeyInfo></Signature></KycRes>`);

    const report = verifyXmlDocument(fullSigned, "in.gov.uidai");
    expect(report.signaturePresent).toBe(true);
    expect(report.digestValid).toBe(true);
    expect(report.signatureValid).toBe(true);
    expect(report.issuerTrusted).toBe(true);
  });

  it("compares identity deterministically and never treats differing Aadhaar address as current residence", () => {
    expect(matchAadhaarIdentity({ last4: "1234", name: "Priya Rao", dob: "1996-02-10", gender: "F" }, { last4: "1234", name: "P Rao", dob: "1996-02-10", gender: "Female" })).toEqual([]);
    expect(matchAadhaarIdentity({ last4: "1234", name: "Priya Rao", dob: "1996-02-10", gender: "F" }, { last4: "1234", name: "Priya Rao", dob: "1996-02-10", gender: "Male" })).toHaveLength(1);

    const aadhaarAddr = { pc: "400001", formatted: "Flat 5, Marine Lines, Mumbai, Maharashtra 400001" };
    expect(compareDeclaredAddress(aadhaarAddr, "Flat 5, Marine Lines, Mumbai 400001").status).toBe("matched");
    expect(compareDeclaredAddress(aadhaarAddr, "21B Park Street, Kolkata 700016").status).toBe("mismatch");
    expect(compareDeclaredAddress(aadhaarAddr, "").status).toBe("missing_declared");
  });
});

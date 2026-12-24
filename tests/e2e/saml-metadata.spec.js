import { expect, test } from "@playwright/test";

test("an indexed or default ACS needs metadata even without an expected URL", async ({ page }) => {
  await page.goto("/saml-decoder");
  const request = (attribute) => `<p:AuthnRequest
    xmlns:p="urn:oasis:names:tc:SAML:2.0:protocol"
    xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"
    ID="_testRequest" Version="2.0" IssueInstant="2025-01-01T00:00:00Z"
    Destination="https://idp.example.org/sso" ${attribute}>
    <saml:Issuer>urn:example:sp</saml:Issuer>
  </p:AuthnRequest>`;
  const warning = page.locator('[data-diagnostic="acs-unavailable"]');
  for (const [attribute, expected] of [
    ['AssertionConsumerServiceIndex="0"', "index 0"],
    ["", "default ACS"],
    ['AssertionConsumerServiceURL="https://sp.example.org/acs"', null],
  ]) {
    await page.locator("#saml-input").fill(request(attribute));
    await page.locator("#decode-btn").click();
    await expect(page.locator("#key-fields")).toContainText("urn:example:sp");
    if (expected) await expect(warning).toContainText(expected);
    else await expect(warning).toHaveCount(0);
  }
});

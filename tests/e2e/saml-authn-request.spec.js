import { test, expect } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`AuthnRequest checks the SP callback, not the IdP destination (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/saml-decoder");
    const acs = "https://sp.example.org/acs";
    const idp = "https://idp.example.org/sso";
    const request = `<p:AuthnRequest xmlns:p="urn:oasis:names:tc:SAML:2.0:protocol" Destination="${idp}" AssertionConsumerServiceURL="${acs}"><Issuer>urn:example:sp</Issuer></p:AuthnRequest>`;
    const decode = async (xml) => {
      await page.locator("#saml-input").fill(xml);
      await page.locator("#decode-btn").click();
      await expect(page.locator("#key-fields")).toBeVisible();
    };
    await page.locator("#expected-acs-url").fill(acs);
    await page.locator("#expected-entity-id").fill("urn:example:sp");
    await decode(`SAMLRequest=${encodeURIComponent(btoa(request))}`);
    const findings = page.locator("#diagnostics-list");
    await expect(findings).not.toContainText("Destination / Recipient mismatch");
    await expect(findings.locator('[data-diagnostic="request-scope"]')).toBeVisible();
    await expect(findings.locator('[data-diagnostic$="-mismatch"]')).toHaveCount(0);
    await expect(page.locator("#key-fields")).toContainText(acs);
    await expect(page.locator("#key-fields")).toContainText(idp);
    await page.locator("#expected-acs-url").fill(idp);
    await expect(findings.locator('[data-diagnostic="acs-mismatch"]')).toBeVisible();
    await page.locator("#expected-entity-id").fill("urn:other");
    await expect(findings.locator('[data-diagnostic="issuer-mismatch"]')).toBeVisible();
    await decode(request.replace(`AssertionConsumerServiceURL="${acs}"`, 'AssertionConsumerServiceIndex="0"'));
    await expect(findings.locator('[data-diagnostic="acs-unavailable"]')).toBeVisible();
    await decode(`<Response Destination="${acs}"/>`);
    await expect(findings.locator('[data-diagnostic="destination-mismatch"]')).toBeVisible();
  });
}

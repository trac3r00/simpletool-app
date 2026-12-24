import { expect, test } from "@playwright/test";

test("ACS guidance is visible and conflicting selectors take precedence over URL comparison", async ({ page }) => {
  await page.goto("/saml-decoder");
  const diagnostic = id => page.locator(`[data-diagnostic="${id}"]`);
  const decode = async attributes => {
    await page.locator("#saml-input").fill(
      `<p:AuthnRequest xmlns:p="urn:oasis:names:tc:SAML:2.0:protocol" ${attributes}/>`,
    );
    await page.locator("#decode-btn").click();
  };
  const index = 'AssertionConsumerServiceIndex="0"';
  const warning = diagnostic("acs-unavailable");
  for (const [attributes, text] of [[index, "index 0"], ["", "default ACS"]]) {
    await decode(attributes);
    await expect(warning).toBeVisible();
    await expect(warning).toContainText(text);
  }
  await page.locator("#expected-acs-url").fill("https://sp.example.org/acs");
  for (const path of ["acs", "other"]) {
    await decode(`${index} AssertionConsumerServiceURL="https://sp.example.org/${path}"`);
    await expect(diagnostic("acs-conflict")).toBeVisible();
    await expect(diagnostic("acs-mismatch")).toHaveCount(0);
    await expect(warning).toHaveCount(0);
  }
  await decode('AssertionConsumerServiceURL="https://sp.example.org/other"');
  await expect(diagnostic("acs-mismatch")).toBeVisible();
  await expect(diagnostic("acs-conflict")).toHaveCount(0);
});

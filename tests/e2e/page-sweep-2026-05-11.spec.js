import { test, expect } from "@playwright/test";

test.describe("Page sweep 2026-05-11 regressions", () => {
  for (const path of ["/", "/qr-code"]) {
    test(`${path} loads local Material Symbols font`, async ({ page }) => {
      const fontResponses = [];
      page.on("response", (response) => {
        if (response.url().includes("/fonts/material-symbols.woff2")) {
          fontResponses.push(response);
        }
      });

      await page.goto(path);
      await page.evaluate(() =>
        document.fonts.load('24px "Material Symbols Rounded"'),
      );
      await page.waitForFunction(() =>
        document.fonts.check('24px "Material Symbols Rounded"'),
      );

      expect(fontResponses.length).toBeGreaterThan(0);
      expect(fontResponses.some((response) => response.status() === 404)).toBe(
        false,
      );
      await expect
        .poll(() =>
          page.evaluate(() =>
            document.fonts.check('24px "Material Symbols Rounded"'),
          ),
        )
        .toBe(true);
    });
  }

  test("ssh-key-generator: default Ed25519 produces OpenSSH wire format", async ({
    page,
  }) => {
    await page.goto("/ssh-key-generator");
    await page.locator("#generate-btn").click();
    await expect(page.locator("#results")).toBeVisible();

    const publicKey = page.locator("#public-key");
    await expect(publicKey).toHaveValue(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA/);
  });

  test("ssh-key-generator: ECDSA produces OpenSSH wire format", async ({
    page,
  }) => {
    await page.goto("/ssh-key-generator");
    await page.locator('input[name="keyType"][value="ecdsa"]').check();
    await page.locator("#generate-btn").click();
    await expect(page.locator("#results")).toBeVisible();

    const publicKey = page.locator("#public-key");
    await expect(publicKey).toHaveValue(
      /^ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAA/,
    );
    await expect(publicKey).not.toHaveValue(/MFkwEwYHKoZIzj0CAQYI/);
  });

  test("ssh-key-generator: RSA produces OpenSSH wire format", async ({
    page,
  }) => {
    await page.goto("/ssh-key-generator");
    await page.locator('input[name="keyType"][value="rsa"]').check();
    await page.locator("#rsa-size").selectOption("2048");
    await page.locator("#generate-btn").click();
    await expect(page.locator("#results")).toBeVisible();
    await expect(page.locator("#public-key")).toHaveValue(
      /^ssh-rsa AAAAB3NzaC1yc2E/,
    );
  });

  test("/pipe was retired: it 301s to the JSON formatter", async ({
    page,
    request,
  }) => {
    const redirect = await request.get("/pipe?src=e2e", { maxRedirects: 0 });
    expect(redirect.status()).toBe(301);
    const location = new URL(redirect.headers().location);
    expect(location.pathname).toBe("/json-formatter");
    expect(location.searchParams.get("src")).toBe("e2e");

    const response = await page.goto("/pipe?src=e2e", {
      waitUntil: "domcontentloaded",
    });
    expect(response.status()).toBe(200);
    const redirectedFrom = response.request().redirectedFrom();
    expect(redirectedFrom).not.toBeNull();
    const origin = new URL(redirectedFrom.url());
    expect(origin.pathname).toBe("/pipe");
    expect(origin.searchParams.get("src")).toBe("e2e");
    const landed = new URL(page.url());
    expect(landed.pathname).toBe("/json-formatter");
    expect(landed.searchParams.get("src")).toBe("e2e");
    await expect(page.locator("h1").first()).toContainText("JSON");
    await expect(page.locator("#json-empty-state")).toBeVisible();
  });

  test("htpasswd-generator: Generate entry produces bcrypt output", async ({
    page,
  }) => {
    await page.goto("/htpasswd-generator");
    await page.fill(
      'input[name="username"], #username, #username-input, input[placeholder*="username" i]',
      "admin",
    );

    const strongBtn = page.locator(
      'button:has-text("Generate strong"), button:has-text("Generate password")',
    );
    if ((await strongBtn.count()) > 0) {
      await strongBtn.first().click();
    }

    await page.waitForTimeout(500);
    await page.locator("#generate-btn").click();
    await page.waitForTimeout(5000);

    await expect(page.locator("#entry-output")).toContainText(
      /admin:\$2[aby]\$/,
    );
    await expect(page.locator("#entry-output")).not.toContainText(
      "No entry yet.",
    );
    await expect(page.locator("#history-body")).toContainText("admin");
  });

  test("catalog search: json query filters cards correctly", async ({ page }) => {
    await page.goto("/tools");
    const search = page.locator("#tool-search");
    await expect(search).toBeVisible();

    await search.fill("json");
    await page.waitForTimeout(300);

    const jsonCard = page.locator('[data-tool-id="json-formatter"]');
    await expect(jsonCard).toBeVisible();

    const irrelevantIds = [
      "ladder-game",
      "token-studio",
      "caffeniate",
      "bandwidth",
    ];
    for (const id of irrelevantIds) {
      const card = page.locator(`[data-tool-id="${id}"]`);
      if ((await card.count()) > 0) {
        await expect(card).toBeHidden();
      }
    }

    await search.fill("");
    await page.waitForTimeout(300);
    await expect(jsonCard).toBeVisible();
  });

  test("catalog search: empty state shows when no tools match", async ({
    page,
  }) => {
    await page.goto("/tools");
    const search = page.locator("#tool-search");
    await search.fill("xyznomatch12345");
    await page.waitForTimeout(300);

    const emptyState = page.locator("#search-empty-state");
    await expect(emptyState).toBeVisible();

    await search.fill("");
    await page.waitForTimeout(300);
    await expect(emptyState).toBeHidden();
  });

  test("home: Cmd+K focuses hero search", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const heroSearch = page.locator("#tool-search");
    await expect(heroSearch).toBeVisible();

    await heroSearch.evaluate((el) => el.blur());
    await page.keyboard.press("Meta+k");

    const focused = await page.evaluate(
      () => document.activeElement && document.activeElement.id,
    );
    expect(focused).toBe("tool-search");
  });
});

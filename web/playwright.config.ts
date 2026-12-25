import { defineConfig, devices } from "@playwright/test";

/* Testa o site construído (npm run build antes). Firefox e WebKit rodam os mesmos fluxos do Chromium. */
const PORTA = Number(process.env.PORTA ?? 3210);
export default defineConfig({
  testDir: "testes",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://127.0.0.1:${PORTA}`, locale: "pt-BR", trace: "retain-on-failure" },
  webServer: { command: `npx next start -p ${PORTA} -H 127.0.0.1`, url: `http://127.0.0.1:${PORTA}`, reuseExistingServer: !process.env.CI },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } } },
    { name: "celular", use: { ...devices["Pixel 7"], launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});

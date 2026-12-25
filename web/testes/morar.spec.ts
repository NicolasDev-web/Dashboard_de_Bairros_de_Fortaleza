import type { Page } from "@playwright/test";
import { expect, test } from "./base";

const atual = ".passo:not([inert])";
/** responde do trajeto ao comércio pelo teclado: 1 no trajeto e 3 nos sete critérios */
async function responderTudo(page: Page) {
  await page.keyboard.press("1");
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press("Enter");
    await page.keyboard.press("3");
    expect(await page.locator("#passos > *").count()).toBeLessThanOrEqual(2);
  }
  await page.keyboard.press("Enter");
  await expect(page.locator(`${atual} .passo-kicker`)).toContainText("10 de 10");
}
async function ateAUltima(page: Page) {
  await page.goto("/onde-morar");
  await page.locator("#avancar").click();
  await expect(page.locator(".passo-renda")).toBeVisible();
  await page.locator("#avancar").click();
  await expect(page.locator("#avancar")).toBeDisabled(); // o trajeto pede resposta
  await responderTudo(page);
}

test("responder depressa não empilha perguntas nem repete o resultado", async ({ page }) => {
  await ateAUltima(page);
  await page.evaluate(() => {
    const w = window as unknown as { vezes: number };
    w.vezes = 0;
    new MutationObserver((l) => { if (l.some((m) => m.addedNodes.length)) w.vezes++; }).observe(document.getElementById("cards")!, { childList: true });
  });
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#cards .card")).toHaveCount(10);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { vezes: number }).vezes)).toBe(1);
  expect(await page.evaluate(() => location.hash)).toContain("n=2222222");
});

test("o resultado aparece completo logo depois do clique", async ({ page }) => {
  await ateAUltima(page);
  await page.keyboard.press("2");
  await expect(page.locator("#avancar-texto")).toHaveText("Ver meus bairros");
  const demorou = await page.evaluate(() => new Promise<number>((pronto) => {
    const inicio = performance.now(), v = document.getElementById("vencedor")!, primeiro = () => document.querySelector<HTMLElement>("#cards .card");
    const olhar = () => {
      const filhos = [...v.children], nota = v.querySelector(".vencedor-match b")?.textContent;
      const certo = !v.hidden && filhos.length > 0 && nota === primeiro()?.dataset.match && filhos.every((n) => getComputedStyle(n).opacity === "1");
      if (certo || performance.now() - inicio > 8000) pronto(performance.now() - inicio); else requestAnimationFrame(olhar);
    };
    document.getElementById("avancar")!.click();
    olhar();
  }));
  // a meta é 1200 ms numa máquina livre; a folga cobre os testes em paralelo
  expect(demorou).toBeLessThan(2500);
  await expect(page.locator("#res-titulo")).toBeInViewport();
});

test("a resposta muda o placar: o orçamento tira bairros e as notas mostram quem está na frente", async ({ page }) => {
  await page.goto("/onde-morar");
  await page.locator("#avancar").click();
  const cabem = async () => Number(await page.locator("#placar-numero").textContent());
  await expect(page.locator("#placar-rotulo")).toContainText("R$ 235 mil");
  const com6 = await cabem();
  await page.locator("#renda-campo").fill("20000");
  await expect.poll(cabem).toBeGreaterThan(com6);
  await page.locator("#avancar").click();
  // sem destino, só dá para dizer que não vai todo dia
  await expect(page.locator(`${atual} .opcao`).nth(3)).toBeDisabled();
  await page.locator('.destino[data-d="p_centro"]').click();
  await expect(page.locator("#placar-nota")).toContainText("45 min de ônibus");
  await page.locator(`${atual} .opcao`).nth(3).click();
  await expect(page.locator("#placar-chave")).toContainText("os 10 da frente");
  await expect(page.locator(`${atual} .passo-kicker`)).toContainText("3 de 10"); // avança sozinho
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(`${atual} .opcao`).nth(3)).toHaveAttribute("aria-checked", "true");
});

test("link compartilhado abre o mesmo resultado, e os ajustes mudam o link", async ({ page }) => {
  await page.goto("/onde-morar#r=9000&e=50000&q=2&n=3211230&m=0&d=p_centro&dn=3");
  await expect(page.locator("#cards .card")).toHaveCount(10);
  // o resultado deste link antes do redesenho do quiz
  await expect(page.locator("#res-titulo")).toHaveText("Benfica");
  await expect(page.locator(".vencedor-match b")).toHaveText("84");
  await expect(page.locator("#cards h3").nth(1)).toHaveText("Fátima");
  await expect(page.locator("#res-resumo")).toContainText("Trajeto até Centro · essencial");
  const antes = await page.evaluate(() => location.hash);
  await page.locator("#ajustar").click();
  await page.locator('#ajustes [aria-label="Saúde"] button').first().click();
  await expect.poll(() => page.evaluate(() => location.hash)).not.toBe(antes);
  await page.locator("#refazer").click();
  await expect(page.locator(".passo-renda")).toBeVisible();
  await expect(page.locator("#vencedor")).toBeHidden();
  await expect(page.locator("#renda-campo")).toHaveValue("9.000"); // quem refaz encontra o que já respondeu
});

test("quando nenhum bairro cabe, o resultado diz quem chega mais perto e mostra saídas", async ({ page }) => {
  await page.goto("/onde-morar#r=1200&e=0&q=3&n=2222222&m=0");
  await expect(page.locator("#res-titulo")).toContainText("Nenhum bairro cabe");
  await expect(page.locator("#vencedor")).toContainText("caberia numa renda de");
  await expect(page.locator("#cards .card")).toHaveCount(0);
  await page.getByRole("button", { name: "Ver quem combina" }).click();
  await expect(page.locator("#cards .card")).toHaveCount(10);
  await expect(page.locator("#vencedor")).toContainText("Fora do orçamento");
});

test("a página inicial responde a primeira pergunta e leva a resposta para o quiz", async ({ page }) => {
  await page.goto("/");
  const chamada = page.locator(".chamada");
  await expect(chamada.locator(".azulejos i")).toHaveCount(121);
  const cabem = async () => Number(await chamada.locator(".chamada-conta b").textContent());
  expect(await chamada.locator("i.cabe").count()).toBe((await cabem()) + 1); // o quadrado a mais é o da legenda
  const antes = await cabem();
  await expect(async () => { // espera o React ligar o controle
    await chamada.locator("#chamada-renda").fill("14000");
    await expect(chamada.locator(".chamada-renda")).toContainText("14.000", { timeout: 500 });
  }).toPass();
  await chamada.getByRole("button", { name: "3", exact: true }).click();
  const depois = await cabem();
  expect(depois).not.toBe(antes);
  await chamada.getByRole("link", { name: "Continuar o quiz" }).click();
  await page.waitForURL("**/onde-morar#r=14000&e=30000&q=3");
  await expect(page.locator(".passo-kicker")).toContainText("2 de 10");
  await page.locator("#voltar").click();
  await expect(page.locator("#renda-campo")).toHaveValue("14.000");
  await expect(page.locator("#placar-numero")).toHaveText(String(depois)); // a mesma conta nas duas páginas
});

test("com movimento reduzido, tudo chega pronto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ateAUltima(page);
  await page.keyboard.press("2");
  await page.locator("#avancar").click();
  await expect(page.locator("#res-titulo")).toBeVisible();
  const vivas = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && Number(a.effect?.getComputedTiming().duration) > 1).length);
  expect(vivas).toBe(0);
  expect(await page.locator(".vencedor-match b").textContent()).toBe(await page.locator("#cards .card").first().getAttribute("data-match"));
});

for (const largura of [390, 768, 1440]) {
  test(`sem rolagem lateral em ${largura}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.goto("/");
    expect(await sobra()).toBeLessThanOrEqual(0);
    await page.goto("/onde-morar");
    await page.locator("#avancar").click();
    await expect(page.locator(".passo-renda")).toBeVisible();
    expect(await sobra()).toBeLessThanOrEqual(0);
    await page.goto("/onde-morar#r=9000&e=50000&q=2&n=3211230&m=0&d=p_centro&dn=3");
    await page.reload();
    await expect(page.locator("#cards .card")).toHaveCount(10);
    expect(await sobra()).toBeLessThanOrEqual(0);
  });
}

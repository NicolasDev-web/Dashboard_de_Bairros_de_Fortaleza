import type { Page } from "@playwright/test";
import { expect, test } from "./base";

/** um ponto da tela dentro do bairro, longe da borda (bairro em forma de "C" não tem o meio dentro dele) */
const ponto = (page: Page, slug: string) => page.evaluate((s) => {
  const no = document.querySelector<SVGPathElement>(`.bairros [data-b="${s}"]`)!, c = no.getBBox(), m = no.getScreenCTM()!;
  let melhor = { x: 0, y: 0, d: -1 };
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const p = new DOMPoint(c.x + (c.width * i) / 12, c.y + (c.height * j) / 12);
    if (!no.isPointInFill(p)) continue;
    const t = p.matrixTransform(m), livre = document.elementFromPoint(t.x, t.y) === no;
    const d = livre ? Math.min(i, 12 - i) * Math.min(j, 12 - j) : 0;
    if (d > melhor.d) melhor = { x: t.x, y: t.y, d };
  }
  return melhor;
}, slug);
/** espera o mapa parar de se ajeitar */
async function parado(page: Page) {
  const g = page.locator(".cmp-mapa .olhar"), onde = () => g.evaluate((n) => JSON.stringify(n.getBoundingClientRect()));
  let antes = "";
  await expect.poll(async () => { const agora = await onde(), ok = agora === antes; antes = agora; return ok; }, { intervals: [120] }).toBe(true);
}
/** escolhe no mapa como a pessoa faria: no celular, o primeiro toque pode só chegar perto, e o segundo escolhe */
async function escolherNoMapa(page: Page, slug: string, dedo: boolean, pronto: () => Promise<boolean>) {
  for (let i = 0; i < 3 && !(await pronto()); i++) {
    await page.locator(".cmp-mapa").scrollIntoViewIfNeeded();
    await parado(page);
    const { x, y } = await ponto(page, slug);
    if (dedo) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await page.waitForTimeout(250);
  }
}
const lugar = (page: Page, lado: "a" | "b") => page.locator(`.cmp-lugar.lado-${lado} input`);
const endereco = (page: Page, busca: string) => expect.poll(() => new URL(page.url()).search).toBe(busca);
const pronta = (page: Page) => expect(page.locator(".cmp-resumo")).toBeVisible();

test("escolhe os dois bairros tocando no mapa, e o resultado abre com a distância e as diferenças", async ({ page, hasTouch }) => {
  await page.goto("/comparar");
  await expect(page.locator(".cmp-dica")).toContainText("primeiro");
  await escolherNoMapa(page, "messejana", !!hasTouch, async () => page.url().includes("a=messejana"));
  await endereco(page, "?a=messejana");
  await expect(page.locator(".cmp-dica")).toContainText("segundo");
  await escolherNoMapa(page, "pici", !!hasTouch, async () => page.url().includes("b=pici"));
  await endereco(page, "?a=messejana&b=pici");
  await expect(page.locator(".cmp-placa")).toHaveText(["Messejana", "Pici"]);
  await expect(page.locator(".cmp-formas .entre")).toContainText(/\d,\d km/);
  expect(await page.locator(".cmp-resumo li").count()).toBeGreaterThan(0);
});

test("com os dois escolhidos, tocar num terceiro pergunta quem sai", async ({ page, hasTouch }) => {
  await page.goto("/comparar?a=messejana&b=pici");
  await pronta(page);
  await escolherNoMapa(page, "passare", !!hasTouch, async () => (await page.locator(".cmp-proposta").count()) > 0);
  await expect(page.locator(".cmp-proposta")).toContainText("Passaré entra no lugar de");
  await page.locator(".cmp-proposta").getByRole("button", { name: "Pici" }).click();
  await endereco(page, "?a=messejana&b=passare");
  await expect(page.locator(".cmp-proposta")).toHaveCount(0);
});

test("arrastar a placa para outro bairro troca só aquele lado", async ({ page, hasTouch }) => {
  test.skip(!!hasTouch, "o Playwright não arrasta com o dedo; o gesto usa os mesmos eventos de ponteiro");
  await page.goto("/comparar?a=messejana&b=pici");
  await pronta(page); await parado(page);
  const ancora = (await page.locator(".cmp-placa.lado-a").boundingBox())!, placa = (await page.locator(".cmp-placa.lado-a span").boundingBox())!, ate = await ponto(page, "passare");
  const [x, y] = [placa.x + placa.width / 2, placa.y + placa.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + ate.x - ancora.x, y + ate.y - ancora.y, { steps: 8 });
  await expect(page.locator(".cmp-placa.lado-a")).toHaveText("Passaré");
  await page.mouse.up();
  await endereco(page, "?a=passare&b=pici");
});

test("escolhe digitando, sem acento, e troca só um lado", async ({ page }) => {
  await page.goto("/comparar");
  await lugar(page, "a").click();
  await lugar(page, "a").fill("coco");
  await expect(page.getByRole("option").first()).toContainText("Cocó");
  await page.getByRole("option").first().click();
  await endereco(page, "?a=coco");
  await lugar(page, "b").click();
  await expect(page.getByRole("option", { name: "Cocó" })).toHaveAttribute("aria-disabled", "true");
  await lugar(page, "b").fill("são ger");
  await page.getByRole("option", { name: "São Gerardo" }).click();
  await endereco(page, "?a=coco&b=sao-gerardo");
  await lugar(page, "a").click();
  await lugar(page, "a").fill("xyz");
  await expect(page.locator(".cmp-lista")).toContainText("Nenhum bairro");
  await lugar(page, "a").fill("aldeota");
  await page.getByRole("option").first().click();
  await endereco(page, "?a=aldeota&b=sao-gerardo");
});

test("só com o teclado: digita, escolhe, passa ao segundo, muda o assunto", async ({ page, browserName }) => {
  await page.goto("/comparar");
  await lugar(page, "a").focus();
  await page.keyboard.type("messe");
  await expect(page.getByRole("option").first()).toContainText("Messejana"); // ninguém desce por uma lista que ainda não apareceu
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".cmp-mapa .foco")).toHaveCount(1); // a opção da vez acende no mapa
  await page.keyboard.press("Enter");
  await expect(lugar(page, "b")).toBeFocused();
  await page.keyboard.type("benfica");
  await page.keyboard.press("Enter");
  await endereco(page, "?a=messejana&b=benfica");
  await pronta(page);
  await page.keyboard.press("Escape");
  if (browserName !== "webkit") { // no Safari, o Tab só passa por botões se a pessoa ligar isso nos ajustes
    // entre a busca e a resposta só há o botão de zoom do mapa
    await expect(page.locator(".cmp-zoom")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.locator(".cmp-zoom")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator(".cmp-resumo button").first()).toBeFocused();
  }
  await page.getByRole("button", { name: "O bairro", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cmp-linha").first()).toContainText("Índice");
});

for (const lado of ["a", "b"] as const) test(`quem digita no lugar ${lado} antes de a página ligar não perde o texto nem o mapa`, async ({ page }) => {
  let soltar = () => {};
  const solto = new Promise<void>((r) => { soltar = r; });
  await page.route("**/_next/static/**/*.js*", async (r) => { await solto; await r.continue(); });
  await page.goto("/comparar", { waitUntil: "commit" });
  await lugar(page, lado).click();
  await page.keyboard.type("messe");
  await page.locator(".cmp-mapa").evaluate((n) => { (n as HTMLElement).dataset.mesmo = "sim"; });
  await expect(page.getByRole("option")).toHaveCount(0); // ainda sem JavaScript
  soltar();
  await expect(page.getByRole("option").first()).toContainText("Messejana");
  await expect(lugar(page, lado)).toHaveValue("messe");
  await expect(lugar(page, lado)).toBeFocused();
  await expect(page.locator(".cmp-mapa")).toHaveAttribute("data-mesmo", "sim");
  await page.keyboard.type("j");
  await page.keyboard.press("Enter");
  await endereco(page, `?${lado}=messejana`);
});

test("trocar o indicador pinta a cidade e muda a legenda", async ({ page }) => {
  await page.goto("/comparar?a=meireles&b=bom-jardim");
  await pronta(page);
  const cor = () => page.locator('.bairros [data-b="messejana"]').evaluate((n) => (n as SVGPathElement).style.fill);
  await page.getByRole("button", { name: "Dinheiro", exact: true }).click();
  await expect(page.locator(".cmp-linha")).toHaveCount(2);
  await expect(page.locator(".cmp-legenda")).toContainText("Renda por mês");
  expect(await cor()).toMatch(/--n\d/);
  await page.locator(".cmp-linha", { hasText: "Preço do m²" }).click();
  await expect(page.locator(".cmp-legenda")).toContainText("Preço do m²");
  await expect(page.locator(".cmp-linha", { hasText: "Preço do m²" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Segurança", exact: true }).click();
  expect(await cor()).toMatch(/--v\d/); // violência é sempre vinho
  // a frase da resposta também leva ao mapa
  await page.locator(".cmp-resumo button", { hasText: "A renda em" }).click();
  await expect(page.locator(".cmp-legenda")).toContainText("Renda por mês");
});

test("inverter troca os lados; voltar e avançar refazem o caminho", async ({ page }) => {
  await page.goto("/comparar?a=messejana&b=parangaba");
  await pronta(page);
  await page.getByRole("button", { name: "Trocar os dois de lado" }).click();
  await endereco(page, "?a=parangaba&b=messejana");
  await expect(lugar(page, "a")).toHaveValue("Parangaba");
  await page.goBack();
  await endereco(page, "?a=messejana&b=parangaba");
  await expect(lugar(page, "a")).toHaveValue("Messejana");
  await expect(page.locator(".cmp-placa.lado-a")).toHaveText("Messejana");
  await page.goForward();
  await expect(lugar(page, "a")).toHaveValue("Parangaba");
  await page.reload();
  await expect(lugar(page, "a")).toHaveValue("Parangaba");
  await page.getByRole("button", { name: "Recomeçar" }).click();
  await endereco(page, "");
  await expect(page.locator(".cmp-atalhos")).toBeVisible();
});

test("link com um bairro oferece vizinhos e parecidos; link inválido não quebra", async ({ page }) => {
  await page.goto("/comparar?a=messejana");
  await expect(lugar(page, "a")).toHaveValue("Messejana");
  await page.locator(".cmp-sugestoes").getByRole("button", { name: "Cambeba" }).click();
  await endereco(page, "?a=messejana&b=cambeba");
  await expect(page.locator(".cmp-formas .entre")).toContainText("fazem divisa");
  for (const busca of ["?a=nao-existe&b=messejana", "?b=messejana", "?a=messejana&b=messejana", "?a=%3Cb%3E"]) {
    await page.goto(`/comparar${busca}`);
    await expect(page.locator(".cmp-lugares")).toBeVisible();
    await expect(page.locator(".cmp-placa")).toHaveCount(busca.includes("messejana") ? 1 : 0);
    await expect(page.locator(".cmp-resumo")).toHaveCount(0);
  }
});

test("trocar um lado pelos vizinhos do fim da página volta à resposta", async ({ page }) => {
  await page.goto("/comparar?a=messejana&b=pici");
  await pronta(page);
  await page.locator(".cmp-trocas .lado-b button").first().click();
  await expect.poll(() => new URL(page.url()).search).toMatch(/^\?a=messejana&b=(?!pici)/);
  await expect(page.locator(".cmp-formas")).toBeInViewport();
  await expect(lugar(page, "a")).toHaveValue("Messejana");
});

test("os atalhos do começo saem dos dados e abrem o par", async ({ page }) => {
  await page.goto("/comparar");
  const atalho = page.locator(".cmp-atalhos button", { hasText: "A maior e a menor renda" });
  await atalho.click();
  await pronta(page);
  await page.getByRole("button", { name: "Dinheiro", exact: true }).click();
  await expect(page.locator(".cmp-linha").first()).toContainText("o maior da cidade");
  await expect(page.locator(".cmp-linha").first()).toContainText("o menor da cidade");
});

test("mesma área de segurança: ninguém leva vantagem na violência", async ({ page }) => {
  await page.goto("/comparar?a=aldeota&b=meireles");
  await expect(page.locator(".cmp-resumo")).toContainText("a taxa de violência é a mesma");
  await page.getByRole("button", { name: "Segurança", exact: true }).click();
  await expect(page.locator(".cmp-linha.violencia")).toHaveCount(2);
  await expect(page.locator(".cmp-linha.violencia .melhor")).toHaveCount(0);
  await expect(page.locator(".cmp-linha.violencia").first()).toContainText("área de segurança (AIS) inteira");
  await expect(page.locator(".cmp-numeros")).toContainText("nenhum leva vantagem");
  await page.getByRole("button", { name: "O bairro", exact: true }).click();
  for (const nome of ["Moradores", "Moradores por km²"]) await expect(page.locator(".cmp-linha").filter({ has: page.getByText(nome, { exact: true }) }).locator(".melhor")).toHaveCount(0);
});

test("bairro sem preço diz por quê, e o outro lado não ganha destaque", async ({ page }) => {
  await page.goto("/comparar?a=pedras&b=aldeota");
  await pronta(page);
  await page.getByRole("button", { name: "Dinheiro", exact: true }).click();
  const linha = page.locator(".cmp-linha", { hasText: "Preço do m²" });
  await expect(linha.locator(".falta")).toContainText("anúncio");
  await expect(linha.locator(".melhor")).toHaveCount(0);
  await expect(page.locator(".cmp-resumo")).not.toContainText("O m² em");
});

test("a tabela traz os 12 números com cabeçalho de linha e coluna", async ({ page }) => {
  await page.goto("/comparar?a=meireles&b=bom-jardim");
  await pronta(page);
  await page.getByText("numa tabela").click();
  await expect(page.locator(".cmp tbody th[scope=row]")).toHaveCount(12);
  await expect(page.getByRole("columnheader", { name: "Bom Jardim" })).toBeVisible();
  await expect(page.locator(".cmp tbody tr", { hasText: "Renda por mês" }).locator(".melhor")).toContainText("(melhor)");
});

test("sem os números, dá para escolher, o aviso aparece e tentar de novo resolve", async ({ page }) => {
  let cair = true;
  await page.route("**/resumo.json", (r) => (cair ? r.abort() : r.continue()));
  await page.goto("/comparar?a=messejana");
  await lugar(page, "b").click();
  await lugar(page, "b").fill("pici");
  await page.getByRole("option").first().click();
  await expect(page.locator(".cmp-aviso[role=alert]")).toContainText("Não deu para baixar");
  await expect(page.locator(".cmp-placa")).toHaveCount(2);
  cair = false;
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await pronta(page);
  await expect(page.locator(".cmp-aviso")).toHaveCount(0);
});

test("com movimento reduzido, a troca é direta", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/comparar?a=messejana&b=pici");
  await pronta(page);
  await page.getByRole("button", { name: "Segurança", exact: true }).click();
  expect(await page.evaluate(() => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().endTime) > 50).length)).toBe(0);
});

test("no celular, o mapa acompanha os números sem prender a rolagem, e nada passa da largura", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/comparar?a=engenheiro-luciano-cavalcante&b=parque-presidente-vargas");
  await pronta(page);
  expect((await page.locator(".cmp-resumo").boundingBox())!.y).toBeLessThan(700); // a resposta cabe na primeira tela
  await page.locator(".cmp-linhas").evaluate((n) => scrollTo({ top: n.getBoundingClientRect().top + scrollY - 380, behavior: "instant" }));
  const mapa = (await page.locator(".cmp-mapa").boundingBox())!;
  expect(mapa.y).toBeGreaterThan(50);
  expect(mapa.height).toBeLessThan(844 * 0.35);
  expect(await page.locator(".cmp-mapa svg").first().evaluate((n) => getComputedStyle(n).touchAction)).toBe("auto");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const baixos = await page.locator(".cmp-quadro button:visible, .cmp-quadro a:visible, .cmp-quadro input:visible").evaluateAll((l) => l.filter((n) => !n.closest("table") && n.getBoundingClientRect().height < 43.5).map((n) => n.textContent));
  expect(baixos).toEqual([]);
});

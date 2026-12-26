import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { abrirFicha, expect, test } from "./base";

test("escolher um bairro abre a ficha e mexer nos pesos não a recria", async ({ page }) => {
  await page.goto("/#b=20");
  const titulo = page.locator("#ficha h3").first();
  await expect(titulo).toBeVisible();
  await titulo.evaluate((n) => { (window as unknown as { titulo: Node }).titulo = n; });
  const indice = page.locator("#ranking-lista");
  const antes = await indice.innerText();
  await page.locator('#pesos input[data-eixo="seguranca"]').fill("0");
  await expect.poll(() => indice.innerText()).not.toBe(antes);
  expect(await titulo.evaluate((n) => n === (window as unknown as { titulo: Node }).titulo)).toBe(true);
});

test("o ranking mantém o foco do teclado", async ({ page }) => {
  await page.goto("/");
  const item = page.locator("#ranking-lista button").nth(4);
  const nome = await item.innerText();
  await item.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#ficha h3").first()).toBeVisible();
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).innerText)).toBe(nome);
});

test("trocar o indicador muda a legenda", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#legenda")).toContainText("Índice"); // a página já está ligada
  await page.locator('#ctl-indicador button[data-v="saneamento"]').click();
  await expect(page.locator("#legenda")).toContainText("esgoto");
});

test("link de rota de ônibus mostra tempo e passo a passo", async ({ page }) => {
  await page.goto("/#rota=12:p_centro");
  await expect(page.locator("#tj-resultado .tj-tempo")).toContainText(/\d/);
  await expect(page.locator("#tj-resultado .tj-passos li").first()).toBeVisible();
});

test("sem rede para as rotas, o tempo continua e a página avisa", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "o WebKit do Playwright não aborta fetch do mesmo jeito");
  await page.route("**/dados/rotas/**", (r) => r.abort());
  await page.goto("/#rota=12:p_centro");
  await expect(page.locator("#tj-resultado")).toContainText("Não deu para baixar o passo a passo");
  await expect(page.locator("#tj-resultado .tj-tempo")).toContainText(/\d/);
});

test("o ranking desliza até a ordem nova, e a ordem está certa no fim", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#legenda")).toContainText("Índice");
  const lista = page.locator("#ranking-lista");
  await lista.scrollIntoViewIfNeeded();
  const deslizando = await page.evaluate(() => {
    document.querySelector<HTMLElement>('#ctl-indicador button[data-v="renda"]')!.click();
    return [...document.querySelectorAll("#ranking-lista li")].filter((li) => li.getAnimations().length).length;
  });
  expect(deslizando).toBeGreaterThan(3);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#ranking-lista li")].filter((li) => li.getAnimations().length).length)).toBe(0);
  const posicoes = await lista.locator(".rk-pos").allInnerTexts();
  expect(posicoes.slice(0, 5)).toEqual(["1", "2", "3", "4", "5"]);
});

test("de um bairro para outro a ficha não pisca: fica aberta como estava e com o foco dentro", async ({ page }) => {
  const ficha = await abrirFicha(page, 57);
  await expect(ficha.locator("h3")).toHaveText("Edson Queiroz");
  await ficha.evaluate((n) => { n.querySelector<HTMLDetailsElement>(".ficha-mais")!.open = true; });
  const parecido = ficha.locator(".ficha-chips button").first(), nome = (await parecido.textContent())!;
  await parecido.focus();
  await parecido.press("Enter");
  await expect(ficha.locator("h3").first()).toHaveText(nome);
  await expect(ficha).not.toHaveClass(/entrando/);
  await expect(ficha.locator("h3").first()).toBeFocused();
  expect(await ficha.evaluate((n) => n.querySelector<HTMLDetailsElement>(".ficha-mais")!.open)).toBe(true);
});

test("na evolução, as barras chegam ao lugar da medida nova", async ({ page }) => {
  await page.goto("/");
  await page.locator("#linhas").scrollIntoViewIfNeeded();
  const xs = () => page.evaluate(() => [...document.querySelectorAll("#linhas .barra-evo")].map((r) => +r.getAttribute("x")!));
  await page.waitForTimeout(400);
  const antes = await xs();
  await page.locator('#ctl-evo button[data-v="var_saneamento_pp"]').click();
  // no fim do deslize, as barras estão de novo em fila, da esquerda para a direita
  await expect.poll(async () => { const v = await xs(); return v.every((x, i) => Math.abs(x - antes[i]) < 0.5); }).toBe(true);
});

// ---------- camadas ----------
const ler = (nome: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../data/${nome}.json`, import.meta.url)), "utf8"));
const linhas = ler("linhas") as { bairros: Record<string, { linhas: number[]; paradas: number }> };
const pracas = ler("pracas") as { cidade: { n: number }; bairros: Record<string, { n: number }> };
const PARADAS = Object.values(linhas.bairros).reduce((a, b) => a + b.paradas, 0).toLocaleString("pt-BR");
const pronta = (page: Page) => expect(page.locator("#legenda")).toContainText("Índice"); // a página já está ligada
/** a chave fica escondida atrás do desenho dela: o clique vai pelo teclado, como faria quem não usa o mouse */
async function chave(page: Page, nome: string) {
  if (await page.locator("#camadas-painel").isHidden()) await page.locator("#camadas-botao").click();
  await page.locator(`#ctl-${nome}`).press("Space");
}
const forca = (page: Page) => page.locator("#mapa-leaflet .bairro-forma").first().evaluate((n) => Number(n.getAttribute("fill-opacity")));

test("com uma camada ligada o fundo recua, e volta quando ela sai", async ({ page }) => {
  await page.goto("/");
  await pronta(page);
  const antes = await forca(page);
  await chave(page, "paradas");
  await expect(page.locator(".grade-paradas")).toBeVisible(); // de longe, a grade
  expect(await forca(page)).toBeLessThan(antes / 2);
  await expect(page.locator("#legenda")).toContainText("quadrado de 400 m");
  await chave(page, "paradas");
  await expect(page.locator(".grade-paradas")).toHaveCount(0);
  expect(await forca(page)).toBe(antes);
});

test("o painel de camadas diz o total da cidade e quantos há no bairro", async ({ page }) => {
  await abrirFicha(page, 10);
  await page.locator("#camadas-botao").click();
  await expect(page.locator("#paradas-sub")).toHaveText(`${PARADAS} na cidadeCentro: ${linhas.bairros["10"].paradas}`);
  await expect(page.locator("#pracas-sub")).toHaveText(`${pracas.cidade.n} na cidadeCentro: ${pracas.bairros["10"].n}`);
  await expect(page.locator("#hospitais-sub")).toHaveText(/^87 na cidadeCentro: [1-9]\d*$/);
  await expect(page.locator("#marcos-sub")).toHaveText(/^31 na cidadeCentro: [1-9]\d*$/);
});

test("de perto a grade vira pontos, e clicar numa parada mostra as linhas dela", async ({ page }) => {
  const paradas = JSON.parse(readFileSync(fileURLToPath(new URL("../public/dados/paradas.json", import.meta.url)), "utf8")) as [number, number, string, number[]][];
  const marcos = Object.values(JSON.parse(readFileSync(fileURLToPath(new URL("../content/marcos.json", import.meta.url)), "utf8"))) as { nome: string; lat: number; lng: number }[];
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await pronta(page);
  await chave(page, "paradas");
  await page.keyboard.press("Escape"); // fecha o painel, que cobre o mapa
  await expect(page.locator(".grade-paradas")).toBeVisible();
  for (let i = 0; i < 4 && (await page.locator(".grade-paradas").count()); i++) { await page.locator("#mapa .leaflet-control-zoom-in").click(); await page.waitForTimeout(400); }
  await expect(page.locator(".grade-paradas")).toHaveCount(0);
  await expect(page.locator("#legenda")).toContainText("clique para ver as linhas");
  await page.locator("#mapa-leaflet").evaluate((n) => n.scrollIntoView({ block: "center", behavior: "instant" }));
  // dois monumentos de lugar conhecido dizem onde cada parada cai na tela
  const pinos = await page.locator(".marco-pin").evaluateAll((ns) => ns.map((n) => { const q = n.getBoundingClientRect(); return { titulo: (n as HTMLElement).title, x: q.x + q.width / 2, y: q.y + q.height / 2 }; }));
  const merc = (la: number) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360));
  const achados = marcos.flatMap((m) => { const p = pinos.find((q) => q.titulo.startsWith(m.nome)); return p ? [{ ...m, ...p }] : []; }).sort((a, b) => a.lat - b.lat || a.lng - b.lng);
  const a = achados[0], b = achados.reduce((c, m) => (Math.abs(m.lng - a.lng) * Math.abs(m.lat - a.lat) > Math.abs(c.lng - a.lng) * Math.abs(c.lat - a.lat) ? m : c));
  const naTela = paradas.map(([la, lo, nome, ls]) => ({ nome, n: ls.length, x: a.x + ((lo - a.lng) * (b.x - a.x)) / (b.lng - a.lng), y: a.y + ((merc(la) - merc(a.lat)) * (b.y - a.y)) / (merc(b.lat) - merc(a.lat)) }));
  const caixa = (await page.locator("#mapa-leaflet").boundingBox())!, cx = caixa.x + caixa.width / 2, cy = caixa.y + caixa.height / 2;
  const longe = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  const alvo = naTela.filter((p) => p.nome && naTela.every((q) => q === p || longe(p, q) > 6) && pinos.every((q) => longe(p, q) > 70))
    .sort((p, q) => longe(p, { x: cx, y: cy }) - longe(q, { x: cx, y: cy }))[0];
  await page.mouse.click(alvo.x, alvo.y);
  await expect(page.locator(".popup-parada b")).toHaveText(alvo.nome);
  await expect(page.locator(".popup-parada .selos > *")).toHaveCount(alvo.n);
  await expect(page.locator("#ficha .ficha-corpo")).toHaveCount(0); // o clique é da parada, não do bairro embaixo dela
});

test("de perto a praça tem nome e o monumento vira retrato, sem nome por cima de nome", async ({ page }) => {
  const fotos: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/marcos/retratos/")) fotos.push(r.url()); });
  await page.goto("/");
  await pronta(page);
  await page.waitForTimeout(500);
  expect(fotos).toEqual([]); // na cidade inteira, nenhuma foto é baixada
  await page.goto("/#tela=passear");
  await expect(page.locator(".marco-pin.perto.com-foto").first()).toBeVisible();
  expect(fotos.length).toBeGreaterThan(0);
  await expect(page.locator(".nome-pracas").first()).toBeAttached();
  // nenhum nome de lugar encosta em outro
  const batidas = await page.locator(".nome-lugar span").evaluateAll((ns) => {
    const rs = ns.map((n) => n.getBoundingClientRect());
    return rs.flatMap((a, i) => rs.slice(i + 1).filter((b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1)).length;
  });
  expect(batidas).toBe(0);
});

// ---------- tela cheia ----------
const secao = (page: Page) => page.locator("#mapa");
const botaoTela = (page: Page) => page.locator("#tela-botao");
const endereco = (page: Page) => page.evaluate(() => location.hash);
const nativa = (page: Page) => page.evaluate(() => !!document.fullscreenElement);
async function abrirTela(page: Page) {
  await page.goto("/");
  await pronta(page);
  await botaoTela(page).scrollIntoViewIfNeeded();
  await botaoTela(page).click();
  await telaPronta(page);
}
async function telaPronta(page: Page) {
  await expect(secao(page)).toHaveClass(/\btela\b/);
  await expect(secao(page)).not.toHaveClass(/chegando/);
  await expect(page.locator("#vistas")).toBeVisible();
}
async function telaFechada(page: Page) {
  await expect(secao(page)).not.toHaveClass(/\btela\b/);
  await expect(page.locator("#vistas")).toHaveCount(0);
}
const vista = (page: Page, nome: string) => page.locator("#vistas").getByRole("button", { name: nome });

for (const [saida, sair] of [
  ["botão", (page: Page) => botaoTela(page).click()],
  ["Esc", (page: Page) => page.keyboard.press("Escape")],
  ["voltar do navegador", (page: Page) => page.goBack()],
] as const) {
  test(`a tela cheia ocupa a janela e sai por ${saida}`, async ({ page }) => {
    await page.goto("/");
    await pronta(page);
    await botaoTela(page).scrollIntoViewIfNeeded();
    const mapa = page.locator("#mapa-leaflet"), antes = (await mapa.boundingBox())!, rolagem = await page.evaluate(() => scrollY);
    await botaoTela(page).click();
    await telaPronta(page);
    expect(await endereco(page)).toBe("#tela=livre");
    const cheia = (await mapa.boundingBox())!, janela = await page.evaluate(() => [innerWidth, innerHeight]);
    expect([cheia.x, cheia.y, Math.round(cheia.width), Math.round(cheia.height)]).toEqual([0, 0, ...janela]);
    expect(await page.evaluate(() => document.getElementById("mapa")!.contains(document.activeElement))).toBe(true);
    await sair(page);
    await telaFechada(page);
    expect(await endereco(page)).toBe("");
    expect(await nativa(page)).toBe(false);
    await expect(botaoTela(page)).toBeFocused();
    await expect(botaoTela(page)).toHaveAccessibleName("Ver o mapa em tela cheia");
    await expect(page.locator("[inert]")).toHaveCount(0);
    await expect.poll(async () => { const d = (await mapa.boundingBox())!; return [d.width, d.height].map(Math.round); }).toEqual([antes.width, antes.height].map(Math.round));
    expect(Math.abs((await page.evaluate(() => scrollY)) - rolagem)).toBeLessThan(2);
  });
}

test("as quatro vistas ligam as camadas delas e dizem um número dos dados", async ({ page }) => {
  await abrirTela(page);
  const ligadas = () => page.locator("#camadas-painel input:checked").evaluateAll((ns) => ns.map((n) => n.id.slice(4)).sort());
  const frase = page.locator(".vistas-frase"), escolher = async (nome: string) => {
    await vista(page, nome).click();
    await expect(vista(page, nome)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('#vistas [aria-pressed="true"]')).toHaveCount(1);
    expect(await endereco(page)).toBe(`#tela=${nome.toLowerCase()}`);
  };
  await expect(frase).toHaveAttribute("aria-live", "polite"); // a troca é anunciada
  await escolher("Morar");
  expect(await ligadas()).toEqual(["hospitais", "pracas"]);
  await expect(frase).toContainText(/\d+ dos 20 bairros/);
  await expect(page.locator(".hosp-pin").first()).toBeAttached();
  await escolher("Circular");
  expect(await ligadas()).toEqual(["paradas"]);
  await expect(frase).toContainText(`${PARADAS} paradas`);
  await expect(page.locator(".grade-paradas")).toBeVisible();
  await escolher("Passear");
  expect(await ligadas()).toEqual(["marcos", "pracas"]);
  await expect(frase).toContainText(`${pracas.cidade.n} praças`);
  await expect(page.locator(".marco-pin.perto").first()).toBeAttached(); // o mapa se aproximou
  await escolher("Correr");
  expect(await ligadas()).toEqual(["strava"]);
  await expect(frase).toContainText(/\d+ km é a soma das 10 rotas/);
  await expect(secao(page)).toHaveClass(/noite/);
  await expect(page.locator(".rota-num")).toHaveCount(10);
  await expect(page.locator(".leaflet-control-attribution").first()).toContainText("Strava Global Heatmap");
});

test("mexer numa camada sai da vista sem apagar o que está no mapa", async ({ page }) => {
  await page.goto("/#tela=morar");
  await telaPronta(page);
  await expect(vista(page, "Morar")).toHaveAttribute("aria-pressed", "true");
  await chave(page, "pracas");
  await expect(page.locator('#vistas [aria-pressed="true"]')).toHaveCount(0);
  expect(await endereco(page)).toBe("#tela=livre");
  await expect(page.locator("#ctl-hospitais")).toBeChecked();
  await expect(page.locator(".hosp-pin").first()).toBeAttached();
});

test("na tela cheia, busca, ficha e tour abrem, e o Esc fecha um de cada vez", async ({ page }) => {
  await abrirTela(page);
  await page.keyboard.press("/");
  await expect(page.locator("#busca")).toBeFocused();
  await page.locator("#busca").fill("edson");
  await page.locator("#ranking-lista button").first().click();
  const ficha = page.locator("#ficha");
  await expect(ficha.locator("h3").first()).toHaveText("Edson Queiroz");
  await expect(page.locator("#ranking-lista")).toBeHidden();
  await expect.poll(() => endereco(page)).toBe("#tela=livre&b=57");
  await ficha.locator(".ficha-3d").press("Enter");
  const tour = page.locator("#b3d");
  await expect(tour).toHaveAttribute("open", "");
  await expect(tour).not.toHaveClass(/b3d-voando/, { timeout: 20_000 });
  await expect(page.locator(".b3d-capa-nome")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).not.toHaveAttribute("open", "", { timeout: 15_000 });
  await expect(secao(page)).toHaveClass(/\btela\b/);
  await expect.poll(() => endereco(page)).toBe("#tela=livre&b=57"); // o endereço volta a ser o da tela cheia
  await page.locator("#camadas-botao").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#camadas-painel")).toBeHidden();
  await expect(ficha.locator(".ficha-corpo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(ficha.locator(".ficha-corpo")).toHaveCount(0);
  await expect(secao(page)).toHaveClass(/\btela\b/);
  await page.keyboard.press("Escape");
  await telaFechada(page);
});

test("voltar do navegador com o tour aberto fecha só o tour", async ({ page }) => {
  await abrirTela(page);
  await page.locator("#busca").fill("papicu");
  await page.locator("#ranking-lista button").first().click();
  await page.locator(".ficha-3d").press("Enter");
  const tour = page.locator("#b3d");
  await expect(tour).toHaveAttribute("open", "");
  await expect(tour).not.toHaveClass(/b3d-voando/, { timeout: 20_000 });
  await page.evaluate(() => history.back());
  await expect(tour).not.toHaveAttribute("open", "", { timeout: 15_000 });
  await expect(secao(page)).toHaveClass(/\btela\b/);
  await expect.poll(() => endereco(page)).toBe("#tela=livre&b=27");
});

test("o link da tela cheia abre a vista e o bairro", async ({ page }) => {
  await page.goto("/#tela=circular&b=22");
  await telaPronta(page);
  await expect(vista(page, "Circular")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#ficha h3").first()).toHaveText("Joaquim Távora");
  await expect(page.locator(".vistas-dono")).toHaveText("Joaquim Távora");
  await expect(page.locator(".vistas-frase b")).toHaveText(String(linhas.bairros["22"].linhas.length));
  await expect(page.locator(".leaflet-linhasBairro-pane path").first()).toBeAttached(); // as linhas do bairro no mapa
  await botaoTela(page).click();
  await telaFechada(page);
  expect(await endereco(page)).toBe("");
});

test("endereço com vista ou bairro que não existe abre o mapa livre", async ({ page }) => {
  await page.goto("/#tela=nadar&b=999");
  await telaPronta(page);
  await expect(page.locator('#vistas [aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator("#ficha .ficha-corpo")).toHaveCount(0);
  await expect(page.locator(".vistas-dono")).toHaveText("Mapa livre");
  expect(await endereco(page)).toBe("#tela=livre"); // o endereço se corrige
});

for (const caso of ["não existe", "é recusada"]) {
  test(`quando a tela cheia do navegador ${caso}, o mapa ocupa a página do mesmo jeito`, async ({ page }) => {
    await page.addInitScript((recusa) => {
      if (recusa) Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("recusado"));
      else Object.defineProperty(Document.prototype, "fullscreenEnabled", { get: () => undefined });
    }, caso === "é recusada");
    await abrirTela(page);
    expect(await nativa(page)).toBe(false);
    const caixa = (await page.locator("#mapa-leaflet").boundingBox())!;
    expect([Math.round(caixa.width), Math.round(caixa.height)]).toEqual(await page.evaluate(() => [innerWidth, innerHeight]));
    await page.keyboard.press("Escape");
    await telaFechada(page);
  });
}

test("sair da tela cheia pelo navegador também sai da nossa", async ({ page }) => {
  await abrirTela(page);
  test.skip(!(await nativa(page)), "este navegador de teste não abre a tela cheia nativa");
  await page.evaluate(() => document.exitFullscreen());
  await telaFechada(page);
  expect(await endereco(page)).toBe("");
});

test("com movimento reduzido, a tela cheia troca direto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const w = window as unknown as { cortes: number }; w.cortes = 0;
    const original = Element.prototype.animate;
    Element.prototype.animate = function (q, o) { if (this.id === "mapa") w.cortes++; return original.call(this, q, o); };
  });
  await abrirTela(page);
  await page.keyboard.press("Escape");
  await telaFechada(page);
  expect(await page.evaluate(() => (window as unknown as { cortes: number }).cortes)).toBe(0);
});

test("sem o movimento reduzido, a caixa cresce e encolhe", async ({ page }) => {
  await page.goto("/");
  await pronta(page);
  await botaoTela(page).scrollIntoViewIfNeeded();
  const cortes = () => page.evaluate(() => new Promise<string[]>((ok) => {
    const s = document.getElementById("mapa")!;
    const olhar = () => { const a = s.getAnimations().find((x) => x instanceof Animation && !(x instanceof CSSTransition)); if (a) ok((a.effect as KeyframeEffect).getKeyframes().map((k) => String(k.clipPath))); else requestAnimationFrame(olhar); };
    olhar();
    document.getElementById("tela-botao")!.click();
  }));
  const [de, ate] = await cortes();
  expect(de).not.toBe(ate);
  expect(ate).toMatch(/^inset\(0px/);
  await telaPronta(page);
  expect((await cortes())[0]).toMatch(/^inset\(0px/); // a saída faz o caminho inverso
  await telaFechada(page);
});

test("só com o teclado: entra, escolhe vista, anda sem sair do mapa e volta ao botão", async ({ page }) => {
  await page.goto("/");
  await pronta(page);
  await botaoTela(page).focus();
  await page.keyboard.press("Enter");
  await telaPronta(page);
  await expect(vista(page, "Morar")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(vista(page, "Circular")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(vista(page, "Circular")).toHaveAttribute("aria-pressed", "true");
  const fora = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, summary")]
    .filter((n) => !n.closest("#mapa, [inert], dialog") && n.checkVisibility()).length);
  expect(fora).toBe(0); // o resto da página não recebe foco
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest("#mapa"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  if (await secao(page).evaluate((n) => n.classList.contains("tela") && !n.classList.contains("saindo"))) await page.keyboard.press("Escape"); // o primeiro fechou a busca
  await telaFechada(page);
  await expect(botaoTela(page)).toBeFocused();
});

test("no celular, nada da tela cheia fica com menos de 44 px nem rola para o lado", async ({ page, isMobile }) => {
  test.skip(!isMobile, "medida de toque");
  await page.goto("/#tela=morar&b=57");
  await telaPronta(page);
  const pequenos = await page.locator("#mapa").locator("#tela-botao, #camadas-botao, #vistas button, .leaflet-control-zoom a, #busca, #ctl-indicador button").evaluateAll((ns) =>
    ns.map((n) => [n.id || n.textContent, Math.round(n.getBoundingClientRect().height)] as const).filter(([, h]) => h < 44));
  expect(pequenos).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

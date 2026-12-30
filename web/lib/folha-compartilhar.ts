import { el } from "./dom";
import { plural } from "./formato";

/* A folha de compartilhar um bairro: a imagem do story, que o celular entrega ao Instagram, e o link. Um site não consegue
   pôr a figurinha de link no story; por isso o link vai copiado junto, e a folha diz onde colar. */

export interface BairroNaFolha { nome: string; /** endereço da página, sem o domínio */ caminho: string; /** quantos marcos a imagem mostra */ marcos: number }

const toque = () => matchMedia("(pointer: coarse)").matches;
const desistiu = (e: unknown) => (e as DOMException)?.name === "AbortError";
const podeEnviar = (dados: ShareData) => { try { return !!navigator.canShare?.(dados); } catch { return false; } };

export function abrirFolhaCompartilhar({ nome, caminho, marcos }: BairroNaFolha): void {
  const url = location.origin + caminho, endereco = `${caminho}/story.jpg`, titulo = `${nome}, Fortaleza`;
  let imagem: File | null = null;

  const foto = el("img", { alt: `Imagem para o story: a maquete de ${nome}${marcos ? ` com ${marcos} ${plural(marcos, "monumento")}` : ""}, o nome e uma frase sobre o bairro` });
  const aviso = el("div", { class: "story-aviso", role: "status" });
  const botao = (texto: string, classe: string) => el("button", { type: "button", class: `botao ${classe}`, texto });
  const postar = botao("Postar no Instagram", "botao-cheio"), enviar = botao("Enviar no WhatsApp ou Direct", "botao-contorno"), copiar = botao("Copiar o link", "botao-contorno");
  const baixar = el("a", { class: "botao botao-contorno", href: endereco, download: `${caminho.split("/").pop()}-fortaleza.jpg`, texto: "Baixar a imagem" });
  const fechar = el("button", { type: "button", class: "folha-fechar", "aria-label": "Fechar", texto: "×" });
  const recado = el("p", { role: "status" }), passos = el("ol");
  const ajuda = el("div", { class: "story-ajuda" }, [recado, passos, el("p", { texto: "No WhatsApp e no Direct, o link já vai pronto para tocar." })]);
  const folha = el("dialog", { class: "folha-menu folha-story", "aria-label": `Compartilhar ${nome}` }, el("div", { class: "folha-story-caixa" }, [
    el("div", { class: "story-quadro" }, [foto, aviso]),
    el("div", { class: "story-lado" }, [
      el("div", { class: "story-topo" }, [el("h2", { texto: `Compartilhar ${nome}` }), fechar]),
      el("div", { class: "story-botoes" }, [postar, baixar, enviar, copiar]), ajuda,
    ]),
  ]));

  enviar.hidden = !(toque() && typeof navigator.share === "function");
  postar.hidden = !toque() || !podeEnviar({ files: [new File([], "story.jpg", { type: "image/jpeg" })] });
  if (postar.hidden) baixar.className = "botao botao-cheio";
  recado.textContent = "O Instagram só aceita o link colado à mão, na figurinha:";
  passos.replaceChildren(...[
    postar.hidden ? `${toque() ? "Baixe a imagem (ou segure o dedo nela), copie o link" : "Baixe a imagem, copie o link"} e poste no story` : "Escolha o Instagram e depois Story. O link vai copiado",
    "Toque em Figurinhas e em Link", "Cole e ponha a figurinha embaixo da seta",
  ].map((texto) => el("li", { texto })));

  // a imagem desce ao abrir: o Safari só deixa compartilhar logo depois do toque, sem espera no meio
  async function carregar() {
    postar.disabled = true;
    aviso.textContent = "Preparando a imagem…";
    try {
      if (!postar.hidden) {
        const r = await fetch(endereco);
        if (!r.ok) throw new Error(`${endereco}: ${r.status}`);
        imagem = new File([await r.blob()], "story.jpg", { type: "image/jpeg" });
      }
      // o endereço de verdade, e não um blob, para dar para salvar segurando o dedo
      foto.src = endereco;
      await foto.decode();
      foto.className = "pronta";
      aviso.textContent = "";
      postar.disabled = false;
    } catch {
      foto.removeAttribute("src");
      const denovo = botao("Tentar de novo", "botao-contorno-claro");
      denovo.addEventListener("click", carregar);
      aviso.replaceChildren("A imagem não baixou. O link funciona mesmo assim.", denovo);
    }
  }
  const copiarLink = async () => { try { await navigator.clipboard.writeText(url); return true; } catch { return false; } };

  postar.addEventListener("click", async () => {
    if (!imagem) return;
    // os dois pedidos saem no mesmo toque, sem esperar um pelo outro
    const copiou = copiarLink();
    // só a imagem e o título vazio: com texto ou endereço, o Instagram pode oferecer só o Reels
    const envio = navigator.share({ files: [imagem], title: "" });
    copiou.then((sim) => {
      recado.textContent = sim ? "O link foi copiado. Agora, no Instagram:" : "O link não foi copiado. Toque em “Copiar o link” antes de colar no story:";
    });
    try { await envio; }
    catch (e) { if (!desistiu(e)) recado.textContent = "O celular não abriu a lista de apps. Baixe a imagem e poste pelo Instagram."; }
  });
  enviar.addEventListener("click", async () => {
    try { await navigator.share({ title: titulo, url }); }
    catch (e) { if (!desistiu(e)) recado.textContent = "O celular não abriu a lista de apps. Copie o link."; }
  });
  copiar.addEventListener("click", async () => {
    const sim = await copiarLink();
    copiar.textContent = sim ? "Link copiado" : "Não deu para copiar";
    if (!sim) recado.textContent = url; // para copiar à mão
    setTimeout(() => { copiar.textContent = "Copiar o link"; }, 2200);
  });

  fechar.addEventListener("click", () => folha.close());
  folha.addEventListener("click", (e) => { if (e.target === folha) folha.close(); });
  const sair = () => folha.close();
  addEventListener("popstate", sair); // voltar de página com a folha aberta
  folha.addEventListener("close", () => { removeEventListener("popstate", sair); folha.remove(); });
  document.body.append(folha);
  folha.showModal();
  void carregar();
}

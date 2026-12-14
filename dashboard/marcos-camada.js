/* Bairros de Fortaleza — camada "Monumentos 3D" sobre o mapa principal (Leaflet).
   Lê window.MARCOS e window.HISTORIAS (historias.js) e plota os monumentos disponíveis.
   Clicar num monumento seleciona o bairro e abre o tour 3D direto no capítulo dele. */
"use strict";

window.CamadaMarcos = function CamadaMarcos(mapa, marcos, historias, opts = {}) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pane = mapa.getPane("marcos3d") || mapa.createPane("marcos3d");
  pane.style.zIndex = 470;

  // Mapeia cada marco ao bairro principal onde ele aparece (preferindo o capítulo sem lat/lng sobrescrita)
  const bairroDoMarco = new Map();
  for (const [bid, h] of Object.entries(historias || {})) {
    for (const c of (h && h.capitulos) || []) {
      if (c.tipo !== "marco" || !c.marco) continue;
      if (!bairroDoMarco.has(c.marco) || c.lat == null) bairroDoMarco.set(c.marco, +bid);
    }
  }

  const itens = Object.entries(marcos || {}).filter(([id, m]) => !m.revisao && bairroDoMarco.has(id));
  const icone = L.divIcon({
    className: "marco-pin",
    html: '<span aria-hidden="true">3D</span>',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });

  const grupo = L.layerGroup(itens.map(([id, m]) => {
    const bid = bairroDoMarco.get(id);
    const bairro = opts.nomeBairro ? opts.nomeBairro(bid) : "";
    const titulo = m.rotulo || m.nome;
    const mk = L.marker([m.lat, m.lng], {
      icon: icone,
      pane: "marcos3d",
      riseOnHover: true,
      title: `${m.nome}${bairro ? ` (${bairro})` : ""} — abrir em 3D`,
    });
    mk.bindTooltip(
      `<b>${esc(titulo)}</b>${bairro ? `<em>${esc(bairro)}</em>` : ""}<small>monumento 3D · clique para abrir</small>`,
      { direction: "top", offset: [0, -12], className: "dica-mapa dica-praca" },
    );
    mk.on("click", (e) => {
      L.DomEvent.stopPropagation(e);
      if (opts.aoAbrir) opts.aoAbrir(bid, id);
    });
    return mk;
  }));

  let ligada = false;
  return {
    ligar(sim) {
      ligada = !!sim;
      if (ligada) grupo.addTo(mapa);
      else mapa.removeLayer(grupo);
    },
    get ligada() { return ligada; },
    total: itens.length,
    emRevisao: Object.values(marcos || {}).filter((m) => m.revisao).length,
  };
};

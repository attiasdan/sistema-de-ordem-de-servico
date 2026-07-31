(function () {
  "use strict";

  var OS_KEY = "os_rebobinagem_ordens";
  var CFG_KEY = "os_rebobinagem_config";
  var nextNumKey = "os_rebobinagem_next_num";

  var STATUS = {
    aberto: { label: "Aberto", badge: "st-aberto" },
    em_andamento: { label: "Em andamento", badge: "st-em_andamento" },
    aguardando_peca: { label: "Aguardando peça", badge: "st-aguardando_peca" },
    concluido: { label: "Concluído", badge: "st-concluido" },
    entregue: { label: "Entregue", badge: "st-entregue" },
    cancelado: { label: "Cancelado", badge: "st-cancelado" }
  };

  var state = {
    ordens: [],
    config: {},
    filters: { search: "", status: "" },
    editingId: null,
    pendingPrint: false,
    confirmCallback: null
  };

  var $ = function (id) { return document.getElementById(id); };

  function load() {
    try { state.ordens = JSON.parse(localStorage.getItem(OS_KEY)) || []; } catch (e) { state.ordens = []; }
    try { state.config = JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { state.config = {}; }
  }

  function save() { localStorage.setItem(OS_KEY, JSON.stringify(state.ordens)); }

  function nextNum() {
    var n = parseInt(localStorage.getItem(nextNumKey) || "1", 10);
    localStorage.setItem(nextNumKey, String(n + 1));
    return n;
  }

  function fmtMoney(v) {
    return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function fmtDate(d) {
    if (!d) return "—";
    var parts = d.split("-");
    if (parts.length !== 3) return d;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + dd;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function badge(status) {
    var s = STATUS[status] || STATUS.aberto;
    return '<span class="badge ' + s.badge + '">' + s.label + "</span>";
  }

  function showView(name) {
    $("viewList").classList.toggle("hidden", name !== "list");
    $("viewForm").classList.toggle("hidden", name !== "form");
  }

  /* ---------- List ---------- */

  function renderList() {
    var tbody = $("osTbody");
    var term = state.filters.search.toLowerCase().trim();
    var st = state.filters.status;

    var rows = state.ordens.filter(function (os) {
      if (st && os.status !== st) return false;
      if (!term) return true;
      var hay = [os.id, os.numero, os.cliente.nome, os.cliente.telefone, os.equipamento.fabricante,
        os.equipamento.modelo, os.equipamento.tipo, os.equipamento.serie].join(" ").toLowerCase();
      return hay.indexOf(term) !== -1;
    }).sort(function (a, b) { return b.numero - a.numero; });

    $("resultCount").textContent = rows.length + " ordem(ns)";
    $("emptyMsg").classList.toggle("hidden", rows.length > 0);
    tbody.innerHTML = rows.map(function (os) {
      var equip = [os.equipamento.tipo, os.equipamento.fabricante, os.equipamento.modelo]
        .filter(Boolean).join(" ") || "—";
      return '<tr>' +
        '<td><strong>' + esc(os.id) + "</strong></td>" +
        '<td>' + esc(os.cliente.nome || "—") + "</td>" +
        '<td>' + esc(equip) + "</td>" +
        '<td class="num">' + fmtDate(os.dataEntrada) + "</td>" +
        '<td class="num">' + fmtDate(os.dataEntrega) + "</td>" +
        '<td class="num"><strong>' + fmtMoney(totalOs(os)) + "</strong></td>" +
        "<td>" + badge(os.status) + "</td>" +
        '<td><div class="actions">' +
        '<button class="btn-icon" title="Editar" data-act="edit" data-id="' + os.id + '">✏️</button>' +
        '<button class="btn-icon" title="Gerar PDF" data-act="print" data-id="' + os.id + '">🖨️</button>' +
        '<button class="btn-icon" title="Duplicar" data-act="dup" data-id="' + os.id + '">📋</button>' +
        '<button class="btn-icon del" title="Excluir" data-act="del" data-id="' + os.id + '">🗑️</button>' +
        "</div></td></tr>";
    }).join("");

    tbody.querySelectorAll("button[data-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var act = btn.getAttribute("data-act");
        var id = btn.getAttribute("data-id");
        if (act === "edit") openForm(id);
        else if (act === "print") printOs(id);
        else if (act === "dup") duplicateOs(id);
        else if (act === "del") confirmDelete(id);
      });
    });
  }

  function totalOs(os) {
    var st = sumItems(os.servicos);
    var pc = sumItems(os.pecas);
    return st + pc - (os.desconto || 0);
  }

  function sumItems(items) {
    return (items || []).reduce(function (acc, it) {
      return acc + (parseFloat(it.quantidade) || 0) * (parseFloat(it.valor) || 0);
    }, 0);
  }

  /* ---------- Form ---------- */

  var itemContainers = { servicos: "servicosList", pecas: "pecasList" };

  function emptyOs() {
    return {
      id: "",
      numero: 0,
      status: "aberto",
      dataEntrada: today(),
      dataEntrega: "",
      garantia: "",
      tecnico: "",
      pagamento: "A combinar",
      defeito: "",
      observacoes: "",
      desconto: 0,
      cliente: { nome: "", telefone: "", cpf: "", endereco: "" },
      equipamento: { tipo: "Motor elétrico (indução)", fabricante: "", modelo: "", serie: "", potencia: "", tensao: "", fases: "", rotacao: "", ano: "" },
      servicos: [],
      pecas: [],
      criadoEm: new Date().toISOString(),
      atualizadoEm: null
    };
  }

  function itemRow(it, sub) {
    it = it || {};
    return '<div class="item-row">' +
      '<input class="it-desc" type="text" placeholder="Descrição" value="' + esc(it.descricao) + '">' +
      '<input class="it-qty" type="number" min="1" step="1" value="' + (it.quantidade || 1) + '">' +
      '<input class="it-val" type="number" min="0" step="0.01" value="' + (it.valor != null ? it.valor : "") + '">' +
      '<span class="it-total' + (sub ? " sub" : "") + '">' + fmtMoney(0) + "</span>" +
      '<button class="btn-icon del" title="Remover">✕</button>' +
      "</div>";
  }

  function addRow(container, it) {
    var div = document.createElement("div");
    div.innerHTML = itemRow(it, container === "servicos");
    containerEl(container).appendChild(div.firstChild);
  }

  function containerEl(name) { return $(itemContainers[name]); }

  function recompute() {
    Object.keys(itemContainers).forEach(function (name) {
      var rows = containerEl(name).querySelectorAll(".item-row");
      var sub = 0;
      rows.forEach(function (row) {
        var qty = parseFloat(row.querySelector(".it-qty").value) || 0;
        var val = parseFloat(row.querySelector(".it-val").value) || 0;
        var tot = qty * val;
        sub += tot;
        row.querySelector(".it-total").textContent = fmtMoney(tot);
      });
      var label = name === "servicos" ? "totalServicos" : "totalPecas";
      $(label).textContent = fmtMoney(sub);
    });
    recomputeTotal();
  }

  function recomputeTotal() {
    var serv = parseMoney($("totalServicos").textContent);
    var pec = parseMoney($("totalPecas").textContent);
    var desc = parseFloat($("osDesconto").value) || 0;
    $("osTotal").textContent = fmtMoney(serv + pec - desc);
  }

  function parseMoney(txt) {
    var n = txt.replace(/[^\d,-]/g, "").replace(/\./g, "").replace(",", ".");
    return parseFloat(n) || 0;
  }

  function collectItems(name) {
    return Array.prototype.map.call(containerEl(name).querySelectorAll(".item-row"), function (row) {
      return {
        descricao: row.querySelector(".it-desc").value.trim(),
        quantidade: parseFloat(row.querySelector(".it-qty").value) || 1,
        valor: parseFloat(row.querySelector(".it-val").value) || 0
      };
    }).filter(function (it) { return it.descricao || it.valor; });
  }

  function openForm(id) {
    var os;
    if (id) {
      os = state.ordens.find(function (o) { return o.id === id; });
      if (!os) { toast("Ordem não encontrada"); return; }
      os = JSON.parse(JSON.stringify(os));
      state.editingId = id;
      $("formTitle").textContent = "Editar " + os.id;
    } else {
      os = emptyOs();
      state.editingId = null;
      $("formTitle").textContent = "Nova Ordem de Serviço";
    }

    $("cliNome").value = os.cliente.nome || "";
    $("cliTelefone").value = os.cliente.telefone || "";
    $("cliCpf").value = os.cliente.cpf || "";
    $("cliEndereco").value = os.cliente.endereco || "";

    $("eqTipo").value = os.equipamento.tipo || "Motor elétrico (indução)";
    $("eqFabricante").value = os.equipamento.fabricante || "";
    $("eqModelo").value = os.equipamento.modelo || "";
    $("eqSerie").value = os.equipamento.serie || "";
    $("eqPotencia").value = os.equipamento.potencia || "";
    $("eqTensao").value = os.equipamento.tensao || "";
    $("eqFases").value = os.equipamento.fases || "";
    $("eqRotacao").value = os.equipamento.rotacao || "";
    $("eqAno").value = os.equipamento.ano || "";

    $("osDefeito").value = os.defeito || "";
    $("osDataEntrada").value = os.dataEntrada || today();
    $("osDataEntrega").value = os.dataEntrega || "";
    $("osGarantia").value = os.garantia || "";
    $("osTecnico").value = os.tecnico || "";
    $("osStatus").value = os.status || "aberto";
    $("osPagamento").value = os.pagamento || "A combinar";
    $("osDesconto").value = os.desconto || 0;
    $("osObservacoes").value = os.observacoes || "";

    $("servicosList").innerHTML = "";
    $("pecasList").innerHTML = "";
    (os.servicos.length ? os.servicos : [{}]).forEach(function (it) { addRow("servicos", it); });
    (os.pecas.length ? os.pecas : [{}]).forEach(function (it) { addRow("pecas", it); });
    recompute();

    showView("form");
    window.scrollTo(0, 0);
  }

  function readForm() {
    return {
      status: $("osStatus").value,
      dataEntrada: $("osDataEntrada").value || today(),
      dataEntrega: $("osDataEntrega").value,
      garantia: $("osGarantia").value.trim(),
      tecnico: $("osTecnico").value.trim(),
      pagamento: $("osPagamento").value,
      defeito: $("osDefeito").value.trim(),
      observacoes: $("osObservacoes").value.trim(),
      desconto: parseFloat($("osDesconto").value) || 0,
      cliente: {
        nome: $("cliNome").value.trim(),
        telefone: $("cliTelefone").value.trim(),
        cpf: $("cliCpf").value.trim(),
        endereco: $("cliEndereco").value.trim()
      },
      equipamento: {
        tipo: $("eqTipo").value,
        fabricante: $("eqFabricante").value.trim(),
        modelo: $("eqModelo").value.trim(),
        serie: $("eqSerie").value.trim(),
        potencia: $("eqPotencia").value.trim(),
        tensao: $("eqTensao").value.trim(),
        fases: $("eqFases").value,
        rotacao: $("eqRotacao").value.trim(),
        ano: $("eqAno").value.trim()
      },
      servicos: collectItems("servicos"),
      pecas: collectItems("pecas")
    };
  }

  function saveForm(withPrint) {
    var data = readForm();
    if (!data.cliente.nome) { toast("Informe o nome do cliente"); return; }
    if (!data.servicos.length && !data.pecas.length) { toast("Adicione ao menos um serviço ou peça"); return; }

    var savedId;
    var now = new Date().toISOString();
    if (state.editingId) {
      var os = state.ordens.find(function (o) { return o.id === state.editingId; });
      Object.assign(os, data);
      os.atualizadoEm = now;
      savedId = os.id;
      toast("Ordem " + os.id + " atualizada");
    } else {
      var n = nextNum();
      var os2 = emptyOs();
      Object.assign(os2, data);
      os2.id = "OS-" + String(n).padStart(4, "0");
      os2.numero = n;
      state.ordens.push(os2);
      savedId = os2.id;
      toast("Ordem " + os2.id + " criada");
    }
    save();
    state.editingId = null;
    renderList();
    showView("list");

    if (withPrint) {
      setTimeout(function () { printOs(savedId); }, 200);
    }
  }

  /* ---------- Delete / duplicate ---------- */

  function confirmDelete(id) {
    var os = state.ordens.find(function (o) { return o.id === id; });
    if (!os) return;
    state.confirmCallback = function () {
      state.ordens = state.ordens.filter(function (o) { return o.id !== id; });
      save();
      renderList();
      toast("Ordem " + id + " excluída");
    };
    $("confirmTitle").textContent = "Excluir ordem";
    $("confirmMsg").textContent = "Deseja realmente excluir a ordem " + id + " do cliente " + (os.cliente.nome || "") + "?";
    $("confirmModal").classList.remove("hidden");
  }

  function duplicateOs(id) {
    var os = state.ordens.find(function (o) { return o.id === id; });
    if (!os) return;
    var copy = JSON.parse(JSON.stringify(os));
    var n = nextNum();
    copy.id = "OS-" + String(n).padStart(4, "0");
    copy.numero = n;
    copy.status = "aberto";
    copy.dataEntrada = today();
    copy.dataEntrega = "";
    copy.criadoEm = new Date().toISOString();
    copy.atualizadoEm = null;
    state.ordens.push(copy);
    save();
    renderList();
    toast("Ordem duplicada como " + copy.id);
  }

  /* ---------- Print / PDF ---------- */

  function printOs(id) {
    var os = state.ordens.find(function (o) { return o.id === id; });
    if (!os) { toast("Ordem não encontrada"); return; }
    var cfg = state.config;

    var servRows = os.servicos.map(function (it) {
      return "<tr><td>" + esc(it.descricao) + "</td><td class='num'>" + it.quantidade + "</td><td class='num'>" +
        fmtMoney(it.valor) + "</td><td class='num'>" + fmtMoney(it.quantidade * it.valor) + "</td></tr>";
    }).join("");

    var pecRows = os.pecas.map(function (it) {
      return "<tr><td>" + esc(it.descricao) + "</td><td class='num'>" + it.quantidade + "</td><td class='num'>" +
        fmtMoney(it.valor) + "</td><td class='num'>" + fmtMoney(it.quantidade * it.valor) + "</td></tr>";
    }).join("");

    var eq = os.equipamento;
    var eqFields = [
      ["Tipo", eq.tipo], ["Fabricante", eq.fabricante], ["Modelo", eq.modelo], ["Nº série", eq.serie],
      ["Potência", eq.potencia], ["Tensão", eq.tensao], ["Fases", eq.fases], ["Rotação", eq.rotacao], ["Ano", eq.ano]
    ].filter(function (f) { return f[1]; });

    var logo = cfg.logo ? '<img src="' + cfg.logo + '" class="logo">' : "";

    var statusInfo = STATUS[os.status] || STATUS.aberto;

    var html = "<!DOCTYPE html><html lang='pt-BR'><head><meta charset='UTF-8'>" +
      "<title>" + esc(os.id) + " - Ordem de Serviço</title>" +
      "<style>" +
      "*{box-sizing:border-box;margin:0;padding:0}" +
      "body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;padding:18mm 16mm}" +
      ".head{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1e293b;padding-bottom:12px;margin-bottom:6px}" +
      ".head .left{display:flex;align-items:center;gap:12px}" +
      ".logo{max-height:64px;max-width:64px;object-fit:contain}" +
      ".brand-name{font-size:17px;font-weight:800;color:#1e293b}" +
      ".office{margin-top:3px;font-size:10px;color:#555;line-height:1.5}" +
      ".os-title{font-size:15px;font-weight:800;color:#1e293b;text-align:right;line-height:1.5}" +
      ".os-id{font-size:20px}" +
      ".status{display:inline-block;margin-top:4px;padding:3px 10px;border-radius:999px;background:#e2e8f0;font-size:10px;font-weight:700}" +
      ".meta{display:flex;gap:18px;flex-wrap:wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;margin:10px 0}" +
      ".meta span{font-size:11px}" +
      ".meta b{display:block;font-size:12px}" +
      "h3{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#1e293b;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:14px 0 8px}" +
      ".info-grid{display:flex;gap:12px}" +
      ".info-grid>div{flex:1}" +
      ".kv{display:flex;gap:4px;margin-bottom:3px;font-size:11px}" +
      ".kv .k{color:#555;font-weight:700;white-space:nowrap}" +
      "p.defeito{margin:0;font-size:11px;white-space:pre-wrap}" +
      "table{width:100%;border-collapse:collapse;margin-top:4px}" +
      "th{background:#f1f5f9;font-size:10px;text-transform:uppercase;color:#334155;padding:6px 8px;border:1px solid #e2e8f0;text-align:left}" +
      "td{padding:6px 8px;border:1px solid #e2e8f0;font-size:11px;vertical-align:top}" +
      "td.num,th.num{text-align:right;white-space:nowrap}" +
      "tr:last-child td{border-bottom:1px solid #e2e8f0}" +
      ".totals{width:230px;margin-left:auto;margin-top:10px}" +
      ".totals .row{display:flex;justify-content:space-between;padding:4px 6px;font-size:11px}" +
      ".totals .grand{font-size:14px;font-weight:800;border-top:2px solid #1e293b;margin-top:4px;padding-top:6px;color:#1e293b}" +
      ".signs{display:flex;gap:40px;margin-top:44px}" +
      ".sign{flex:1;text-align:center}" +
      ".sign .line{border-top:1px solid #111;margin-top:44px;padding-top:4px;font-size:10px;color:#555}" +
      ".foot{margin-top:36px;border-top:1px solid #e2e8f0;padding-top:8px;font-size:9px;color:#777;text-align:center;line-height:1.6}" +
      "@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}" +
      "</style></head><body>" +

      "<div class='head'>" +
      "<div class='left'>" + logo +
      "<div><div class='brand-name'>" + esc(cfg.nome || "Oficina de Motores & Rebobinagem") + "</div>" +
      "<div class='office'>" + esc(cfg.endereco || "") + (cfg.endereco && cfg.telefone ? " — " : "") + esc(cfg.telefone || "") +
      (cfg.whatsapp ? "<br>WhatsApp: " + esc(cfg.whatsapp) : "") +
      (cfg.cnpj ? "<br>CNPJ: " + esc(cfg.cnpj) : "") +
      (cfg.email ? "<br>" + esc(cfg.email) : "") + "</div></div></div>" +
      "<div class='os-title'>ORDEM DE SERVIÇO<br><span class='os-id'>" + esc(os.id) + "</span><br>" +
      "<span class='status'>" + statusInfo.label + "</span></div>" +
      "</div>" +

      "<div class='meta'>" +
      "<span><b>Data de entrada</b>" + fmtDate(os.dataEntrada) + "</span>" +
      "<span><b>Previsão de entrega</b>" + fmtDate(os.dataEntrega) + "</span>" +
      "<span><b>Técnico</b>" + esc(os.tecnico || "—") + "</span>" +
      "<span><b>Forma de pagamento</b>" + esc(os.pagamento || "—") + "</span>" +
      "<span><b>Garantia</b>" + esc(os.garantia || "—") + "</span>" +
      "</div>" +

      "<h3>Cliente</h3>" +
      "<div class='kv'><span class='k'>Nome:</span><span>" + esc(os.cliente.nome) + "</span></div>" +
      "<div class='info-grid'>" +
      "<div class='kv'><span class='k'>Telefone:</span><span>" + esc(os.cliente.telefone || "—") + "</span></div>" +
      "<div class='kv'><span class='k'>CPF/CNPJ:</span><span>" + esc(os.cliente.cpf || "—") + "</span></div>" +
      "</div>" +
      "<div class='kv'><span class='k'>Endereço:</span><span>" + esc(os.cliente.endereco || "—") + "</span></div>" +

      "<h3>Equipamento / Motor</h3>" +
      "<div class='info-grid'>" +
      "<div>" + eqFields.slice(0, 5).map(kv).join("") + "</div>" +
      "<div>" + eqFields.slice(5).map(kv).join("") + "</div>" +
      "</div>" +

      "<h3>Defeito relatado / Diagnóstico</h3>" +
      "<p class='defeito'>" + esc(os.defeito || "—") + "</p>" +

      "<h3>Serviços de reparo</h3>" +
      (servRows ? "<table><thead><tr><th>Descrição</th><th class='num'>Qtd</th><th class='num'>Valor unit.</th><th class='num'>Total</th></tr></thead><tbody>" + servRows + "</tbody></table>"
        : "<p class='defeito'>Nenhum serviço.</p>") +

      "<h3>Peças e materiais</h3>" +
      (pecRows ? "<table><thead><tr><th>Descrição</th><th class='num'>Qtd</th><th class='num'>Valor unit.</th><th class='num'>Total</th></tr></thead><tbody>" + pecRows + "</tbody></table>"
        : "<p class='defeito'>Nenhuma peça.</p>") +

      "<div class='totals'>" +
      "<div class='row'><span>Subtotal serviços</span><span>" + fmtMoney(sumItems(os.servicos)) + "</span></div>" +
      "<div class='row'><span>Subtotal peças</span><span>" + fmtMoney(sumItems(os.pecas)) + "</span></div>" +
      "<div class='row'><span>Desconto</span><span>" + fmtMoney(os.desconto || 0) + "</span></div>" +
      "<div class='row grand'><span>TOTAL</span><span>" + fmtMoney(totalOs(os)) + "</span></div>" +
      "</div>" +

      (os.observacoes ? "<h3>Observações</h3><p class='defeito'>" + esc(os.observacoes) + "</p>" : "") +

      "<div class='signs'>" +
      "<div class='sign'><div class='line'>Cliente / Responsável</div></div>" +
      "<div class='sign'><div class='line'>Oficina / Responsável</div></div>" +
      "</div>" +

      "<div class='foot'>Emitido em " + fmtDate(today()) + (cfg.nome ? " — " + esc(cfg.nome) : "") +
      (cfg.cnpj ? " — CNPJ " + esc(cfg.cnpj) : "") + "</div>" +

      "</body></html>";

    var w = window.open("", "_blank");
    if (!w) { toast("Permita pop-ups para gerar o PDF"); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(function () { w.focus(); w.print(); }, 400);
  }

  function kv(f) {
    if (!f[1]) return "";
    return "<div class='kv'><span class='k'>" + f[0] + ":</span><span>" + esc(f[1]) + "</span></div>";
  }

  /* ---------- Export SQLite ---------- */

  function wasmBinaryFromB64() {
    var bin = atob(SQL_JS_WASM_B64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function exportSQLite() {
    if (typeof initSqlJs === "undefined") { toast("Biblioteca SQLite não carregada"); return; }
    toast("Gerando arquivo SQLite...");

    initSqlJs({ wasmBinary: wasmBinaryFromB64() }).then(function (SQL) {
      var db = new SQL.Database();
      db.run("PRAGMA foreign_keys = ON;");
      db.run(
        "CREATE TABLE oficina (" +
        "id INTEGER PRIMARY KEY, nome TEXT, endereco TEXT, telefone TEXT, whatsapp TEXT, " +
        "cnpj TEXT, email TEXT, logo TEXT);"
      );
      db.run(
        "CREATE TABLE ordem_servico (" +
        "id TEXT PRIMARY KEY, numero INTEGER UNIQUE, status TEXT, data_entrada TEXT, data_entrega TEXT, " +
        "garantia TEXT, tecnico TEXT, pagamento TEXT, desconto REAL, defeito TEXT, observacoes TEXT, " +
        "criado_em TEXT, atualizado_em TEXT, cliente_nome TEXT, cliente_telefone TEXT, cliente_cpf TEXT, " +
        "cliente_endereco TEXT, equip_tipo TEXT, equip_fabricante TEXT, equip_modelo TEXT, equip_serie TEXT, " +
        "equip_potencia TEXT, equip_tensao TEXT, equip_fases TEXT, equip_rotacao TEXT, equip_ano TEXT);"
      );
      db.run(
        "CREATE TABLE servico (" +
        "id INTEGER PRIMARY KEY AUTOINCREMENT, os_id TEXT NOT NULL, descricao TEXT, quantidade REAL, valor REAL, " +
        "FOREIGN KEY(os_id) REFERENCES ordem_servico(id) ON DELETE CASCADE);"
      );
      db.run(
        "CREATE TABLE peca (" +
        "id INTEGER PRIMARY KEY AUTOINCREMENT, os_id TEXT NOT NULL, descricao TEXT, quantidade REAL, valor REAL, " +
        "FOREIGN KEY(os_id) REFERENCES ordem_servico(id) ON DELETE CASCADE);"
      );

      var c = state.config;
      var cfgStmt = db.prepare(
        "INSERT INTO oficina (id, nome, endereco, telefone, whatsapp, cnpj, email, logo) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      );
      cfgStmt.run([1, c.nome || "", c.endereco || "", c.telefone || "", c.whatsapp || "", c.cnpj || "", c.email || "", c.logo || null]);
      cfgStmt.free();

      var osStmt = db.prepare(
        "INSERT INTO ordem_servico (id, numero, status, data_entrada, data_entrega, garantia, tecnico, pagamento, " +
        "desconto, defeito, observacoes, criado_em, atualizado_em, cliente_nome, cliente_telefone, cliente_cpf, " +
        "cliente_endereco, equip_tipo, equip_fabricante, equip_modelo, equip_serie, equip_potencia, equip_tensao, " +
        "equip_fases, equip_rotacao, equip_ano) VALUES (" +
        "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      var srvStmt = db.prepare("INSERT INTO servico (os_id, descricao, quantidade, valor) VALUES (?, ?, ?, ?)");
      var pecStmt = db.prepare("INSERT INTO peca (os_id, descricao, quantidade, valor) VALUES (?, ?, ?, ?)");

      state.ordens.forEach(function (os) {
        osStmt.run([
          os.id, os.numero, os.status, os.dataEntrada, os.dataEntrega, os.garantia, os.tecnico, os.pagamento,
          os.desconto || 0, os.defeito, os.observacoes, os.criadoEm, os.atualizadoEm,
          os.cliente.nome, os.cliente.telefone, os.cliente.cpf, os.cliente.endereco,
          os.equipamento.tipo, os.equipamento.fabricante, os.equipamento.modelo, os.equipamento.serie,
          os.equipamento.potencia, os.equipamento.tensao, os.equipamento.fases, os.equipamento.rotacao,
          os.equipamento.ano
        ]);
        (os.servicos || []).forEach(function (it) { srvStmt.run([os.id, it.descricao, it.quantidade, it.valor]); });
        (os.pecas || []).forEach(function (it) { pecStmt.run([os.id, it.descricao, it.quantidade, it.valor]); });
      });

      osStmt.free();
      srvStmt.free();
      pecStmt.free();

      var data = db.export();
      db.close();

      var blob = new Blob([data], { type: "application/x-sqlite3" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "ordens-de-servico.sqlite";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast("SQLite exportado: " + state.ordens.length + " ordem(ns)");
    }).catch(function (err) {
      console.error(err);
      toast("Erro ao gerar SQLite");
    });
  }

  /* ---------- Config ---------- */

  function openConfig() {
    var c = state.config;
    $("cfgNome").value = c.nome || "";
    $("cfgEndereco").value = c.endereco || "";
    $("cfgTelefone").value = c.telefone || "";
    $("cfgWhatsapp").value = c.whatsapp || "";
    $("cfgCnpj").value = c.cnpj || "";
    $("cfgEmail").value = c.email || "";
    updateLogoPreview(c.logo);
    $("configModal").classList.remove("hidden");
  }

  function saveConfig() {
    state.config = {
      nome: $("cfgNome").value.trim(),
      endereco: $("cfgEndereco").value.trim(),
      telefone: $("cfgTelefone").value.trim(),
      whatsapp: $("cfgWhatsapp").value.trim(),
      cnpj: $("cfgCnpj").value.trim(),
      email: $("cfgEmail").value.trim(),
      logo: state.config.logo || ""
    };
    localStorage.setItem(CFG_KEY, JSON.stringify(state.config));
    applyConfigHeader();
    $("configModal").classList.add("hidden");
    toast("Configurações salvas");
  }

  function updateLogoPreview(logo) {
    $("cfgLogoPreview").src = logo || "";
    $("cfgLogoPreview").hidden = !logo;
  }

  function applyConfigHeader() {
    var c = state.config;
    $("oficinaNome").textContent = c.nome || "Oficina de Conserto de Motores & Rebobinagem";
    if (c.logo) {
      $("logoHeader").src = c.logo;
      $("logoHeader").hidden = false;
      $("brandEmoji").hidden = true;
    } else {
      $("logoHeader").hidden = true;
      $("brandEmoji").hidden = false;
    }
  }

  /* ---------- Events ---------- */

  function bind() {
    $("btnNovaOs").addEventListener("click", function () { openForm(null); });
    $("btnConfig").addEventListener("click", openConfig);
    $("btnCancelForm").addEventListener("click", function () { showView("list"); state.editingId = null; });

    $("searchInput").addEventListener("input", function () {
      state.filters.search = this.value;
      renderList();
    });
    $("statusFilter").addEventListener("change", function () {
      state.filters.status = this.value;
      renderList();
    });

    $("btnExportDb").addEventListener("click", exportSQLite);

    $("btnAddServico").addEventListener("click", function () { addRow("servicos", {}); recompute(); });
    $("btnAddPeca").addEventListener("click", function () { addRow("pecas", {}); recompute(); });

    Object.keys(itemContainers).forEach(function (name) {
      containerEl(name).addEventListener("input", recompute);
      containerEl(name).addEventListener("click", function (e) {
        var btn = e.target.closest(".it-del");
        if (btn && btn.parentElement.classList.contains("item-row")) {
          btn.parentElement.remove();
          recompute();
        }
      });
    });

    $("osDesconto").addEventListener("input", recomputeTotal);

    $("btnSaveOs").addEventListener("click", function () { saveForm(false); });
    $("btnSavePrint").addEventListener("click", function () { saveForm(true); });

    $("btnSaveConfig").addEventListener("click", saveConfig);
    $("btnCfgLogo").addEventListener("click", function () { $("cfgLogoInput").click(); });
    $("cfgLogoInput").addEventListener("change", function () {
      var file = this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        state.config.logo = ev.target.result;
        updateLogoPreview(ev.target.result);
      };
      reader.readAsDataURL(file);
    });
    $("btnRemoveLogo").addEventListener("click", function () {
      state.config.logo = "";
      $("cfgLogoInput").value = "";
      updateLogoPreview("");
    });

    $("btnConfirmOk").addEventListener("click", function () {
      if (state.confirmCallback) state.confirmCallback();
      state.confirmCallback = null;
      $("confirmModal").classList.add("hidden");
    });

    document.querySelectorAll(".modal-close, [data-close]").forEach(function (el) {
      el.addEventListener("click", function () {
        var modal = el.closest(".modal");
        if (modal) modal.classList.add("hidden");
      });
    });
    document.querySelectorAll(".modal").forEach(function (m) {
      m.addEventListener("click", function (e) {
        if (e.target === m) m.classList.add("hidden");
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal:not(.hidden)").forEach(function (m) { m.classList.add("hidden"); });
      }
    });
  }

  /* ---------- Init ---------- */

  load();
  applyConfigHeader();
  renderList();
  showView("list");
  bind();
})();

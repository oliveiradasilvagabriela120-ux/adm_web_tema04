(function () {
  var CHAVE = "passoleve_analytics";
  var inicioSessao = Date.now();
  var sessaoId = "sessao-" + inicioSessao;
  var scrollMax = 0;
  var formIniciado = false;
  var formEnviado = false;
  var formsEnviados = 0;
  var secaoAtual = null;
  var inicioSecao = null;
  var tempoPorSecao = {};

  function lerEventos() {
    try {
      return JSON.parse(localStorage.getItem(CHAVE) || "[]");
    } catch (e) {
      return [];
    }
  }

  function salvarEventos(arr) {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(arr));
    } catch (e) {
      console.log("Não foi possível salvar os dados.");
    }
  }

  function registrar(tipo, dados) {
    var arr = lerEventos();

    var evento = {
      tipo: tipo,
      data: new Date().toISOString(),
      sessao: sessaoId,
      pagina: window.location.href,
      viewport: {
        w: window.innerWidth,
        h: window.innerHeight,
      },
      scrollY: window.scrollY,
      dados: dados || {},
    };

    arr.push(evento);
    salvarEventos(arr);
    atualizarPainel();
  }

  registrar("page_view", { titulo: document.title });

  window.addEventListener(
    "scroll",
    function () {
      var doc = document.documentElement;
      var altura = doc.scrollHeight - window.innerHeight;
      var pct = altura > 0 ? Math.round((window.scrollY / altura) * 100) : 0;

      if (pct > scrollMax) {
        scrollMax = pct;

        if (pct % 25 === 0) {
          registrar("scroll", { profundidade: pct });
        }
      }
    },
    { passive: true },
  );

  document.addEventListener("click", function (e) {
    var alvo = e.target.closest("[data-track]");

    if (alvo) {
      registrar("cta_click", {
        track: alvo.getAttribute("data-track"),
        texto: (alvo.textContent || "").trim().slice(0, 60),
        x: e.clientX,
        y: e.clientY,
      });
    }
  });

  document.addEventListener("click", function (e) {
    if (e.target.closest(".debug-panel") || e.target.closest(".debug-fab"))
      return;

    registrar("click", {
      x: e.clientX,
      y: e.clientY,
      scrollY: window.scrollY,
      seletor:
        e.target.tagName.toLowerCase() +
        (e.target.id ? "#" + e.target.id : "") +
        (e.target.className && typeof e.target.className === "string"
          ? "." + e.target.className.split(" ")[0]
          : ""),
    });
  });

  var secoes = document.querySelectorAll("[data-section]");

  if ("IntersectionObserver" in window && secoes.length) {
    var observer = new IntersectionObserver(
      function (entradas) {
        entradas.forEach(function (entrada) {
          var nome = entrada.target.getAttribute("data-section");

          if (entrada.isIntersecting) {
            if (secaoAtual && inicioSecao) {
              var dur = Math.round((Date.now() - inicioSecao) / 1000);
              tempoPorSecao[secaoAtual] =
                (tempoPorSecao[secaoAtual] || 0) + dur;
              registrar("time_on_section", {
                secao: secaoAtual,
                duracao_s: dur,
              });
            }

            secaoAtual = nome;
            inicioSecao = Date.now();
          } else if (secaoAtual === nome && inicioSecao) {
            var dur2 = Math.round((Date.now() - inicioSecao) / 1000);

            tempoPorSecao[nome] = (tempoPorSecao[nome] || 0) + dur2;

            registrar("time_on_section", {
              secao: nome,
              duracao_s: dur2,
            });

            secaoAtual = null;
            inicioSecao = null;
          }
        });
      },
      { threshold: 0.5 },
    );

    secoes.forEach(function (s) {
      observer.observe(s);
    });
  }

  function mascararEmail(e) {
    if (!e || e.indexOf("@") === -1) return "***";

    var partes = e.split("@");
    var usuario = partes[0];
    var dominio = partes[1];
    var visivel = usuario.slice(0, 2);

    return visivel + "***@" + dominio;
  }

  function mascararTelefone(t) {
    var nums = t.replace(/\D/g, "");

    if (nums.length < 10) return "***";

    return (
      "(" +
      nums.slice(0, 2) +
      ") " +
      nums.slice(2, 3) +
      "****-" +
      nums.slice(-4)
    );
  }

  var form = document.getElementById("formOrcamento");

  if (form) {
    form.addEventListener("input", function () {
      if (!formIniciado) {
        formIniciado = true;
        registrar("form_start", {});
      }
    });

    form.addEventListener("submit", function () {
      formEnviado = true;
      formsEnviados++;

      var nome = document.getElementById("nome").value.trim();
      var email = document.getElementById("email").value.trim();
      var telefone = document.getElementById("telefone").value.trim();
      var servico = document.getElementById("servico").value;
      var mensagem = document.getElementById("mensagem").value.trim();

      var personaHint = document.getElementById("personaHint")
        ? document.getElementById("personaHint").value
        : "";

      registrar("form_submit", {
        nome_mascarado: nome ? nome.split(" ")[0] + " ***" : "***",
        email_mascarado: mascararEmail(email),
        telefone_mascarado: mascararTelefone(telefone),
        servico: servico || "(não selecionado)",
        tamanho_mensagem: mensagem.length,
        persona_hint: personaHint || "(não informado)",
        tem_mensagem: mensagem.length > 0,
      });
    });
  }

  var personaHintEl = document.getElementById("personaHint");

  if (personaHintEl) {
    personaHintEl.addEventListener("change", function () {
      if (this.value) {
        registrar("persona_declared", {
          persona: this.value,
        });
      }
    });
  }

  window.addEventListener("beforeunload", function () {
    if (formIniciado && !formEnviado) {
      registrar("form_abandon", {});
    }

    if (secaoAtual && inicioSecao) {
      var durFim = Math.round((Date.now() - inicioSecao) / 1000);
      tempoPorSecao[secaoAtual] = (tempoPorSecao[secaoAtual] || 0) + durFim;
    }

    var total = Math.round((Date.now() - inicioSessao) / 1000);

    registrar("exit", {
      duracao_total_s: total,
      scroll_max: scrollMax,
      tempo_por_secao: tempoPorSecao,
      form_iniciado: formIniciado,
      form_enviado: formEnviado,
    });
  });

  var fab = document.getElementById("debugFab");
  var painel = document.getElementById("debugPanel");
  var btnExportar = document.getElementById("btnExportar");
  var btnAtualizar = document.getElementById("btnAtualizar");
  var btnVerJSON = document.getElementById("btnVerJSON");
  var btnLimpar = document.getElementById("btnLimpar");
  var jsonPreview = document.getElementById("jsonPreview");

  fab.addEventListener("click", function () {
    painel.classList.toggle("show");
    atualizarPainel();
  });

  btnAtualizar.addEventListener("click", atualizarPainel);

  btnVerJSON.addEventListener("click", function () {
    var arr = lerEventos();
    jsonPreview.value = JSON.stringify(arr, null, 2);
  });

  btnExportar.addEventListener("click", function () {
    var arr = lerEventos();

    var blob = new Blob([JSON.stringify(arr, null, 2)], {
      type: "application/json",
    });

    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");

    a.href = url;
    a.download = "passoleve-analytics-" + sessaoId + ".json";

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
  });

  btnLimpar.addEventListener("click", function () {
    if (
      confirm(
        "Apagar todos os eventos registrados? Essa ação não pode ser desfeita.",
      )
    ) {
      localStorage.removeItem(CHAVE);
      jsonPreview.value = "";
      atualizarPainel();
    }
  });

  function atualizarPainel() {
    var arr = lerEventos();

    document.getElementById("statEventos").textContent = arr.length;
    document.getElementById("statSessao").textContent = sessaoId.slice(-8);

    var total = Math.round((Date.now() - inicioSessao) / 1000);
    document.getElementById("statTempo").textContent = total + "s";

    document.getElementById("statScroll").textContent = scrollMax + "%";

    var maxSecao = "—";
    var maxTempo = 0;

    Object.keys(tempoPorSecao).forEach(function (k) {
      if (tempoPorSecao[k] > maxTempo) {
        maxTempo = tempoPorSecao[k];
        maxSecao = k;
      }
    });

    document.getElementById("statSecao").textContent =
      maxSecao + (maxTempo ? " (" + maxTempo + "s)" : "");

    var forms = arr.filter(function (e) {
      return e.tipo === "form_submit";
    }).length;

    document.getElementById("statForms").textContent = forms;
  }

  setInterval(atualizarPainel, 2000);
})();

/* Menu para celular */

var menuToggle = document.getElementById("menuToggle");
var navPrincipal = document.getElementById("navPrincipal");

menuToggle.addEventListener("click", function () {
  var aberto = navPrincipal.classList.toggle("aberto");

  menuToggle.setAttribute("aria-expanded", aberto ? "true" : "false");
  menuToggle.textContent = aberto ? "✕" : "☰";
});

navPrincipal.querySelectorAll("a").forEach(function (link) {
  link.addEventListener("click", function () {
    if (window.innerWidth <= 640) {
      navPrincipal.classList.remove("aberto");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.textContent = "☰";
    }
  });
});

/* Validação do formulário */

var form = document.getElementById("formOrcamento");
var formSucesso = document.getElementById("formSucesso");

function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validarTelefone(tel) {
  var nums = tel.replace(/\D/g, "");
  return nums.length >= 10 && nums.length <= 11;
}

form.addEventListener("submit", function (e) {
  e.preventDefault();

  var nome = document.getElementById("nome").value.trim();
  var email = document.getElementById("email").value.trim();
  var telefone = document.getElementById("telefone").value.trim();

  var valido = true;

  document.querySelectorAll(".campo").forEach(function (c) {
    c.classList.remove("invalido");
  });

  if (nome.length < 2) {
    document.getElementById("campoNome").classList.add("invalido");
    valido = false;
  }

  if (!validarEmail(email)) {
    document.getElementById("campoEmail").classList.add("invalido");
    valido = false;
  }

  if (!validarTelefone(telefone)) {
    document.getElementById("campoTelefone").classList.add("invalido");
    valido = false;
  }

  if (valido) {
    formSucesso.classList.add("show");

    setTimeout(function () {
      form.reset();
    }, 100);

    setTimeout(function () {
      formSucesso.classList.remove("show");
    }, 6000);
  } else {
    var primeiro = document.querySelector(
      ".campo.invalido input, .campo.invalido select, .campo.invalido textarea",
    );

    if (primeiro) primeiro.focus();
  }
});

document
  .querySelectorAll(".campo input, .campo select, .campo textarea")
  .forEach(function (input) {
    input.addEventListener("input", function () {
      var campo = input.closest(".campo");

      if (campo) {
        campo.classList.remove("invalido");
      }
    });
  });

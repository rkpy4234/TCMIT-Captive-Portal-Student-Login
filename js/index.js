function loadConfig(data) {
  IndexObj.init(data);
}

const IndexObj = {
  currentOption: "fixaccount",

  init: function (data) {
    // Keep the controller's configured language while exposing account login only.
    I18nObj.init(data);
    if (I18nObj.activedObj) I18nObj.renderHtmlLang();
    this.initEvent();
    this.initTheme();
    setTimeout(function () { $("#body_loading").addClass("hide"); }, 350);
    this.updateSubmitState();
  },

  initEvent: function () {
    const self = this;
    $("#login_form").on("submit", function (event) {
      event.preventDefault();
      self.onLogin();
    });
    $("#account_input, #account_password, #terms_accept").on("input change", function () {
      self.updateSubmitState();
      if ($(this).attr("id") !== "terms_accept") $("#login_msg").text("");
    });
    $("#toggle_password").on("click", function () {
      const input = $("#account_password");
      const visible = input.attr("type") === "password";
      input.attr("type", visible ? "text" : "password");
      $(this).text(visible ? "Hide" : "Show").attr("aria-label", visible ? "Hide password" : "Show password").attr("aria-pressed", visible ? "true" : "false");
    });
    $("#open_terms").on("click", function () { document.getElementById("terms_dialog").showModal(); });
    $("#close_terms").on("click", function () { document.getElementById("terms_dialog").close(); });
    $("#accept_terms").on("click", function () {
      $("#terms_accept").prop("checked", true).trigger("change");
      document.getElementById("terms_dialog").close();
    });
    $(".theme-option").on("click", function () {
      self.setTheme($(this).data("theme"), true);
    });
  },

  initTheme: function () {
    let preference = "system";
    try {
      const saved = window.localStorage.getItem("tcmit-theme");
      if (saved === "light" || saved === "dark") preference = saved;
    } catch (e) {}
    this.setTheme(preference, false);
    if (window.matchMedia) {
      const media = window.matchMedia("(prefers-color-scheme: light)");
      const self = this;
      if (media.addEventListener) media.addEventListener("change", function () { self.applyTheme(); });
      else if (media.addListener) media.addListener(function () { self.applyTheme(); });
    }
  },

  setTheme: function (theme, persist) {
    const selected = theme === "light" || theme === "dark" ? theme : "system";
    if (selected === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", selected);
    $(".theme-option").attr("aria-pressed", "false").filter('[data-theme="' + selected + '"]').attr("aria-pressed", "true");
    if (persist) {
      try {
        if (selected === "system") window.localStorage.removeItem("tcmit-theme");
        else window.localStorage.setItem("tcmit-theme", selected);
      } catch (e) {}
    }
    this.applyTheme();
  },

  applyTheme: function () {
    const explicit = document.documentElement.getAttribute("data-theme");
    const light = explicit ? explicit === "light" : (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
    document.documentElement.style.colorScheme = light ? "light" : "dark";
  },

  updateSubmitState: function () {
    const valid = $("#account_input").val().trim().length > 0 && $("#account_password").val().length > 0 && $("#terms_accept").prop("checked");
    $("#login_btn").prop("disabled", !valid);
  },

  onLogin: function () {
    const username = $("#account_input").val().trim();
    const password = $("#account_password").val();
    $("#login_msg").text("");
    if (!username || !password) {
      $("#login_msg").text(!username ? "Enter your username." : "Enter your password.");
      this.updateSubmitState();
      return false;
    }
    if (!$("#terms_accept").prop("checked")) {
      $("#login_msg").text("Please accept the Terms and Conditions to continue.");
      this.updateSubmitState();
      return false;
    }

    const loginButton = $("#login_btn");
    loginButton.prop("disabled", true).text("Connecting…");
    const paramObj = {
      lang: I18nObj.currentLang,
      authType: "fixaccount",
      sessionId: this._getParamVal("sessionId"),
      account: username,
      password: password,
    };

    $.post({
      url: "/api/auth/general",
      data: JSON.stringify(paramObj),
      contentType: "application/json",
      success: function (response) {
        if (response && response.success && response.result && response.result.logonUrl) {
          // Follow the controller-generated URL so its authentication handshake completes.
          window.location.href = response.result.logonUrl;
          return;
        }
        $("#login_msg").text((response && response.message) || "Unable to authenticate. Check your details or contact college IT.");
        loginButton.text("Connect").prop("disabled", false);
      },
      error: function (jqXHR) {
        let message = "The authentication service is unavailable. Please try again.";
        if (jqXHR && jqXHR.responseJSON && jqXHR.responseJSON.message) message = jqXHR.responseJSON.message;
        $("#login_msg").text(message);
        loginButton.text("Connect").prop("disabled", false);
      },
    });
    return true;
  },

  _getParamVal: function (name) {
    try {
      const query = new URL(window.top.location.href).searchParams;
      return query.get(name);
    } catch (e) {
      return null;
    }
  },
};

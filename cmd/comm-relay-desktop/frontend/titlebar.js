window.showTitlebar = function (title) {
  const bar = document.getElementById("titlebar");
  const caption = document.getElementById("caption");
  const minimize = document.getElementById("minimize");
  const maximize = document.getElementById("maximize");
  const close = document.getElementById("close");
  const ru = navigator.language.startsWith("ru");
  const host = window.runtime;

  function label(button, text) {
    button.title = text;
    button.setAttribute("aria-label", text);
  }

  function render(maximized) {
    document.body.classList.toggle("maximized", maximized);
    const restore = ru ? "Восстановить" : "Restore";
    const expand = ru ? "Развернуть" : "Maximize";
    label(maximize, maximized ? restore : expand);
  }

  let revision = 0;
  async function refresh() {
    const current = ++revision;
    try {
      const maximized = await host.WindowIsMaximised();
      if (current === revision) render(maximized);
    } catch (error) {
      console.warn("Window state unavailable", error);
    }
  }

  caption.querySelector("img").src = "/appicon.png";
  caption.querySelector("span").textContent = title;
  label(minimize, ru ? "Свернуть" : "Minimize");
  label(close, ru ? "Закрыть" : "Close");
  minimize.onclick = () => host.WindowMinimise();
  maximize.onclick = caption.ondblclick = () => host.WindowToggleMaximise();
  close.onclick = () => host.Quit();
  render(false);
  bar.hidden = false;
  window.addEventListener("resize", refresh);
  refresh();
};

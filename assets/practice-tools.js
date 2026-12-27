(() => { "use strict";
document.querySelectorAll(".practice-panel[data-worksheet]").forEach(panel => {
  const button = panel.querySelector("[data-download-notes]");
  if (!button) return;
  button.hidden = false;
  button.addEventListener("click", () => {
    const lines = [panel.querySelector("h2").textContent.trim(), ""];
    panel.querySelectorAll("textarea").forEach(field => {
      lines.push(field.labels[0].textContent.trim(), field.value || "[Your notes]", "");
    });
    lines.push("Keep your answers truthful. These are your personal practice notes.");
    const url = URL.createObjectURL(new Blob([lines.join("\n")], {type:"text/plain;charset=utf-8"}));
    const link = document.createElement("a"); link.href = url; link.download = "interview-practice-notes.txt";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    panel.querySelector("[role=status]").textContent = "Your notes file is ready. It was created in this browser.";
  });
});
})();
